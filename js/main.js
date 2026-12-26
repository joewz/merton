import { $, $$, clamp, ease, lerp, reduced, scenes, state } from './state.js';
import { setupBrief } from './brief.js';

const root = document.documentElement;

/* ---------- Typography ---------- */
const heroB = $('h1 .b');
function fitHero() { // "They deliver." always spans the full measure
  const probe = heroB.cloneNode(true);
  probe.style.cssText = 'position:absolute;visibility:hidden;font-size:100px;font-stretch:150%;font-weight:850;transition:none;display:inline-block;width:auto;margin:0';
  heroB.parentNode.append(probe);
  const w = probe.getBoundingClientRect().width; probe.remove();
  const box = $('.hero-in'), cs = getComputedStyle(box);
  const room = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  heroB.style.fontSize = Math.min(room / w * 100 * .995, state.vh * .34) + 'px';
}
function reveal(el) { // freeze the final line breaks, then let each line expand into place
  if (reduced) { el.classList.add('on'); return; }
  const text = el.textContent, words = text.split(' ');
  el.innerHTML = words.map(w => `<span>${w}</span>`).join(' ');
  const lines = []; let top = null;
  for (const s of el.children) { if (top === null || Math.abs(s.offsetTop - top) > 4) { lines.push([]); top = s.offsetTop; } lines.at(-1).push(s.textContent); }
  el.innerHTML = lines.map((l, i) => `<span class="ln" style="--i:${i}">${l.join(' ')}</span>`).join(' ');
  el.classList.add('on'); el.offsetWidth;
  requestAnimationFrame(() => $$('.ln', el).forEach(l => l.classList.add('go')));
  setTimeout(() => { el.textContent = text; el.classList.remove('stretch'); }, 1500 + lines.length * 90);
}
const io = new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting) return;
  io.unobserve(e.target);
  e.target.classList.contains('stretch') ? reveal(e.target) : e.target.classList.add('on');
}), { threshold: .2, rootMargin: '0px 0px -6% 0px' });

/* ---------- Menu, motion toggle, form ---------- */
const burger = $('.burger'), menu = open => { root.classList.toggle('menu-open', open); burger.setAttribute('aria-expanded', open); };
burger.onclick = () => menu(!root.classList.contains('menu-open'));
$$('.links a').forEach(a => a.addEventListener('click', () => menu(false)));
addEventListener('keydown', e => { if (e.key === 'Escape') { menu(false); burger.blur(); } });
const toggle = $('.motion');
const showMotion = () => { const l = (state.paused ? 'Play' : 'Pause') + ' background motion'; toggle.setAttribute('aria-pressed', state.paused); toggle.setAttribute('aria-label', l); toggle.title = l; };
toggle.onclick = () => { state.paused = !state.paused; showMotion(); }; showMotion();
setupBrief(() => menu(false));

/* ---------- Scroll state ---------- */
const hero = $('.hero'), heroIn = $('.hero-in'), stage = $('.stage'), parts = $$('.part'), words = $$('.stepw h3'), ribbon = $('.ribbon ul'), track = $('.track'), trackItems = $$('.track li'), contact = $('.contact');
let part = 0;
function layout() {
  state.vw = innerWidth; state.vh = innerHeight;
  stage.classList.toggle('pinned', state.vh >= 600);
  fitHero(); read();
}
function read() {
  const { vw, vh } = state;
  let s = 0, theme = 'ink';
  scenes.forEach((el, i) => {
    const b = el.getBoundingClientRect();
    if (i) s += ease(clamp((vh * .92 - b.top) / (vh * .74)));
    if (b.top < vh * .5) theme = el.dataset.theme;
    state.progress[i] = clamp((vh - b.top) / (b.height + vh));
  });
  state.scene = s; state.leaving = clamp((vh - contact.getBoundingClientRect().bottom) / (vh * .25));
  if (root.dataset.theme !== theme) root.dataset.theme = theme;

  const hb = hero.getBoundingClientRect(), h = clamp(-hb.top / Math.max(1, hb.height - vh));
  state.hero = h; root.classList.toggle('at-gate', h < .12); root.classList.toggle('in-flight', h >= .12 && h < .9);
  if (hb.bottom > 0) { heroIn.style.setProperty('--gone', clamp(h * 3.4).toFixed(3)); heroIn.classList.toggle('past', h > .28); }

  const sb = stage.getBoundingClientRect(), pinned = stage.classList.contains('pinned');
  state.inStage = sb.top < vh * .35 && sb.bottom > vh * .5;
  const k = clamp(-sb.top / Math.max(1, sb.height - vh)), n = clamp(Math.floor(k * parts.length), 0, parts.length - 1);
  if (pinned && n !== part) { parts[part].classList.remove('now'); parts[n].classList.add('now'); part = n; }
  state.part = pinned ? n : clamp(Math.floor((vh * .5 - sb.top) / sb.height * 6), 0, 5);

  for (const w of words) {
    const b = w.getBoundingClientRect();
    if (b.bottom > -100 && b.top < vh + 100) w.style.setProperty('--w', reduced ? 130 : (60 + 90 * ease(clamp((vh * 1.02 - b.top) / (vh * .66)))).toFixed(1));
  }
  const rb = ribbon.getBoundingClientRect();
  if (rb.bottom > -50 && rb.top < vh + 50) ribbon.style.transform = `translate3d(${lerp(vw * .16, vw * .96 - ribbon.scrollWidth, clamp((vh - rb.top) / (vh + rb.height)))}px,0,0)`;
  const tb = track.getBoundingClientRect(), tp = clamp((vh * .82 - tb.top) / (vh * .5 + (vw <= 900 ? tb.height * .5 : 0)));
  track.style.setProperty('--p', tp.toFixed(4));
  trackItems.forEach((li, i) => li.classList.toggle('done', tp > (i + .25) / 4));
}
heroIn.addEventListener('focusin', () => { if (state.hero > .2) scrollTo({ top: 0, behavior: 'instant' }); }); // keyboard users tabbing back
parts.forEach((p, i) => $('button', p).onclick = () => {
  if (!stage.classList.contains('pinned')) return;
  scrollTo({ top: scrollY + stage.getBoundingClientRect().top + (i + .5) / parts.length * (stage.offsetHeight - state.vh), behavior: reduced ? 'auto' : 'smooth' });
});
$$('.half').forEach(h => {
  const on = () => state.side = +h.dataset.side, off = () => state.side = 0;
  h.addEventListener('pointerenter', e => e.pointerType === 'mouse' && on()); h.addEventListener('pointerleave', off);
  h.addEventListener('focus', on); h.addEventListener('blur', off);
});
addEventListener('scroll', read, { passive: true });
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(layout, 80); });

document.fonts.ready.then(() => {
  layout(); hero.classList.add('lit');
  $$('.stretch,.rise,.row').forEach(el => io.observe(el));
});

/* ---------- three.js, loaded after the page is usable ---------- */
read();
import('./stage.js').then(m => m.start($('#field'))).catch(err => { console.warn('3D is off:', err.message); root.classList.add('flat'); });
