import { $, $$ } from './state.js';

export function setupBrief(onOpen) {
  const root = document.documentElement;
  const brief = $('#brief'), form = $('form', brief), sent = $('.sent', brief), problem = $('.problem', brief), send = $('[type=submit]', form);

  $$('[data-brief]').forEach(a => a.addEventListener('click', e => {
    if (!brief.showModal) return; // very old browsers follow the link instead
    e.preventDefault(); onOpen();
    const b = a.getBoundingClientRect(); // the form opens out of whichever button was pressed
    brief.style.setProperty('--x', b.left + b.width / 2 + 'px'); brief.style.setProperty('--y', b.top + b.height / 2 + 'px');
    if (!sent.hidden) { sent.hidden = true; form.hidden = false; }
    brief.showModal(); brief.scrollTop = 0; root.classList.add('form-open'); $('#f-name').focus({ preventScroll: true });
  }));
  brief.addEventListener('close', () => root.classList.remove('form-open'));
  $('.close', brief).onclick = $('.btn', sent).onclick = () => brief.close();

  let id = crypto.randomUUID?.(); // stays the same until a brief is received, so a retry is never saved twice

  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (send.disabled) return;
    const d = Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, v.trim()])), label = send.textContent;
    problem.hidden = true; send.disabled = true; send.textContent = 'Sending…';
    try {
      await post({ ...d, id });
      id = crypto.randomUUID?.();
      form.reset(); form.hidden = true; sent.hidden = false; $('h3', sent).focus();
    } catch (err) {
      console.warn('Project form:', err.message);
      problem.textContent = `${err.shown || 'Your message wasn’t sent. Please check your connection and try again.'} Everything you typed is still here.`;
      problem.hidden = false; problem.scrollIntoView({ block: 'nearest' });
    } finally {
      send.disabled = false; send.textContent = label;
      if (!problem.hidden) send.focus({ preventScroll: true });
    }
  });
}

// Tries up to three times when the connection or the server fails; an answer about the message itself is final.
async function post(brief) {
  for (let attempt = 1; ; attempt++) {
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 12000);
    let error;
    try {
      const res = await fetch('/api/brief', {
        method: 'POST', signal: stop.signal,
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(brief)
      });
      const out = await res.json().catch(() => ({}));
      if (res.ok && out.ok) return;
      error = Object.assign(new Error(out.error || `status ${res.status}`), { shown: out.error, final: res.status >= 400 && res.status < 500 });
    } catch (err) { error = err; } finally { clearTimeout(timer); }
    if (error.final || attempt === 3) throw error;
    await new Promise(next => setTimeout(next, attempt * 1000));
  }
}
