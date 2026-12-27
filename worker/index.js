// Receives the "Start a project" form: saves the brief first, then emails the inbox about it.
// The visitor's success depends only on the save. If the email fails, the schedule below keeps retrying it.

const INBOX = 'info@mertoninc.ca';
const SENDER = { email: 'website@notify.mertoninc.ca', name: 'Merton website' };
const LIMITS = { name: 120, email: 200, phone: 40, business: 160, website: 300, message: 4000 };
const MAX_BYTES = 40_000;

export default {
  async fetch(request, env, ctx) {
    if (new URL(request.url).pathname !== '/api/brief') return new Response('Not found', { status: 404 });
    if (request.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: { Allow: 'POST' } });
    const asJson = (request.headers.get('content-type') || '').includes('application/json');
    const reply = (status, error) => asJson
      ? Response.json(error ? { ok: false, error } : { ok: true }, { status, headers: { 'Cache-Control': 'no-store' } })
      : page(status, error);
    try {
      return await receive(request, env, ctx, asJson, reply);
    } catch (err) {
      console.error('brief not saved:', err.message);
      return reply(500, 'Something went wrong on our side. Please try again.');
    }
  },

  async scheduled(event, env) {
    const before = new Date(event.scheduledTime - 120_000).toISOString(); // leave briefs that are being sent right now
    const { results } = await env.DB.prepare(
      'SELECT * FROM briefs WHERE notified_at IS NULL AND created_at < ? ORDER BY attempts, created_at LIMIT 20'
    ).bind(before).all();
    for (const brief of results) await notify(brief, env);
  }
};

async function receive(request, env, ctx, asJson, reply) {
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) return reply(403, 'This form only accepts messages from our website.');

  const { success } = await env.LIMITER.limit({ key: request.headers.get('cf-connecting-ip') || 'local' });
  if (!success) return reply(429, 'Too many messages in a short time. Please wait a minute and try again.');

  const raw = await request.arrayBuffer();
  if (raw.byteLength > MAX_BYTES) return reply(413, 'That message is too long.');
  let input;
  try {
    const text = new TextDecoder().decode(raw);
    input = asJson ? JSON.parse(text) : Object.fromEntries(new URLSearchParams(text));
  } catch { /* handled below */ }
  if (!input || typeof input !== 'object') return reply(400, 'We could not read that message.');
  if (input._honey) return reply(200); // only bots fill the hidden field

  const brief = {};
  for (const [field, max] of Object.entries(LIMITS)) {
    const value = typeof input[field] === 'string' ? input[field].replace(/\r\n?/g, '\n').trim() : '';
    if (value.length > max) return reply(400, `Please shorten the ${field} (${max} characters at most).`);
    brief[field] = field === 'message' ? value : value.replace(/[\u0000-\u001f\u007f]+/g, ' ');
  }
  if (!brief.name) return reply(400, 'Please add your name.');
  if (!/^[^\s@]+@[^\s@]+$/.test(brief.email)) return reply(400, 'Please check your email address.');
  if (!brief.message) return reply(400, 'Please tell us what you need delivered.');

  brief.id = /^[\w-]{16,64}$/.test(input.id) ? input.id : crypto.randomUUID();
  brief.created_at = new Date().toISOString();
  const saved = await env.DB.prepare(
    'INSERT OR IGNORE INTO briefs (id, created_at, name, email, phone, business, website, message) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).bind(brief.id, brief.created_at, brief.name, brief.email, brief.phone, brief.business, brief.website, brief.message).run();
  if (saved.meta.changes) ctx.waitUntil(notify(brief, env));
  return reply(200);
}

async function notify(brief, env) {
  const mail = {
    to: INBOX,
    from: SENDER,
    subject: `New project brief: ${brief.business || brief.name}`,
    text: [
      `Name: ${brief.name}`,
      `Email: ${brief.email}`,
      ...(brief.phone ? [`Phone: ${brief.phone}`] : []),
      ...(brief.business ? [`Business: ${brief.business}`] : []),
      ...(brief.website ? [`Website: ${brief.website}`] : []),
      '', brief.message, '', '--',
      `Received ${brief.created_at} from the form on mertoninc.ca. Reply to this email to answer ${brief.name}.`
    ].join('\n')
  };
  try {
    try {
      await env.EMAIL.send({ ...mail, replyTo: { email: brief.email, name: brief.name } });
    } catch (err) {
      if (err.code !== 'E_VALIDATION_ERROR' && !String(err.code).startsWith('E_HEADER')) throw err;
      await env.EMAIL.send(mail); // the visitor's address was not usable as a reply address; it is still in the text
    }
    await env.DB.prepare('UPDATE briefs SET notified_at = ?, attempts = attempts + 1, last_error = NULL WHERE id = ?')
      .bind(new Date().toISOString(), brief.id).run();
  } catch (err) {
    console.error('notification waiting:', brief.id, err.code, err.message);
    await env.DB.prepare('UPDATE briefs SET attempts = attempts + 1, last_error = ? WHERE id = ?')
      .bind(`${err.code || err.name}: ${err.message}`.slice(0, 300), brief.id).run();
  }
}

// Only seen when the page's scripts are off and the browser posts the form itself.
function page(status, error) {
  const [title, text, link] = error
    ? ['Not sent yet', error, '<a href="javascript:history.back()">Go back to the form</a>']
    : ['Brief received', 'Thank you. We’ll contact you soon.', '<a href="/">Back to the site</a>'];
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<body style="font:18px/1.6 system-ui,sans-serif;max-width:34rem;margin:18vh auto;padding:0 24px"><h1>${title}</h1><p>${text}</p><p>${link}</p>`,
    { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}
