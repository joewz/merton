import { $, $$ } from './state.js';

const INBOX = 'info@mertoninc.ca';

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

  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (send.disabled) return;
    const d = Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, v.trim()])), label = send.textContent;
    problem.hidden = true; send.disabled = true; send.textContent = 'Sending…';
    const subject = `New project brief: ${d.business || d.name}`, stop = new AbortController(), timer = setTimeout(() => stop.abort(), 20000);
    try {
      const res = await fetch('https://formsubmit.co/ajax/' + INBOX, {
        method: 'POST', signal: stop.signal,
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ ...d, _subject: subject, _template: 'table' })
      });
      const out = await res.json();
      if (!res.ok || String(out.success) !== 'true') throw new Error(out.message || res.status);
      $('.to', sent).textContent = d.email;
      form.reset(); form.hidden = true; sent.hidden = false; $('h3', sent).focus();
    } catch (err) {
      console.warn('Project form:', err.message);
      const body = `Name: ${d.name}\nEmail: ${d.email}\nPhone: ${d.phone}\nBusiness: ${d.business}\nWebsite: ${d.website}\n\n${d.message.slice(0, 1500)}`;
      $('a', problem).href = `mailto:${INBOX}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      problem.hidden = false; problem.scrollIntoView({ block: 'nearest' });
    } finally {
      clearTimeout(timer); send.disabled = false; send.textContent = label;
      if (!problem.hidden) send.focus({ preventScroll: true });
    }
  });
}
