import { WebGLRenderer } from '../vendor/three.min.js';
import { Field } from './field.js';
import { World } from './world.js';
import { clamp, ease, lerp, reduced, state } from './state.js';

export function start(canvas) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'high-performance' });
  renderer.autoClear = false; renderer.setClearColor(0, 0);
  const small = matchMedia('(pointer:coarse)').matches || innerWidth < 760;
  const field = new Field(), world = new World(renderer, small);

  let count = small ? 90000 : 240000, scale = 1, worldScale = 1;
  let s = -1, hero = -1, t = 14, intro = reduced ? 1 : 0, last = 0, slow = .012, warm = 0, side = 0, pulse = 99, pulseAt = [0, 0];
  const ptr = [9, 9], aim = [9, 9], look = [0, 0], parts = [0, 0, 0, 0, 0, 0], progress = state.progress.map(() => 0);
  const ndc = e => [e.clientX / state.vw * 2 - 1, 1 - e.clientY / state.vh * 2];
  addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; const n = ndc(e); if (aim[0] > 5) { ptr[0] = n[0]; ptr[1] = n[1]; } aim[0] = n[0]; aim[1] = n[1]; }, { passive: true });
  document.addEventListener('pointerleave', () => { aim[0] = ptr[0] = 9; });
  addEventListener('pointerdown', e => { if (!state.paused) { pulse = 0; pulseAt = ndc(e); } }, { passive: true });

  function frame(now) {
    requestAnimationFrame(frame);
    const raw = (now - last) / 1000, dt = Math.min(raw, .05); last = now; warm++;
    const inWorld = hero < .995;
    if (raw < .5 && warm > 90) { // shed detail if this machine can't hold the frame rate
      slow = lerp(slow, raw, .05);
      if (slow > .023) {
        if (inWorld && worldScale > .5) worldScale *= .82; else if (count > 60000) count = Math.floor(count * .75); else if (scale > .6) scale *= .85;
        slow = .012;
      }
    }
    if (!state.paused) t += dt;
    intro = Math.min(1, intro + dt / 3.4); pulse += dt;
    const k = reduced ? 1 : 1 - Math.exp(-dt * 5.5), kp = 1 - Math.exp(-dt * 7);
    s = s < 0 ? state.scene : lerp(s, state.scene, k); hero = hero < 0 ? state.hero : lerp(hero, state.hero, k); if (state.hero === 1 && hero > .99) hero = 1;
    state.progress.forEach((p, i) => progress[i] = lerp(progress[i], p, k));
    for (const i of [0, 1]) { ptr[i] = lerp(ptr[i], aim[i], kp); look[i] = lerp(look[i], aim[0] > 5 || state.paused ? 0 : aim[i], k * .4); }
    side = lerp(side, state.side, k);
    for (let i = 0; i < 6; i++) parts[i] = lerp(parts[i], state.inStage && i === state.part ? 1 : 0, k);

    const dpr = Math.min(devicePixelRatio || 1, small ? 1.6 : hero < .995 ? 1.45 : 1.75) * (hero < .995 ? worldScale : scale);
    const W = Math.round(canvas.clientWidth * dpr), H = Math.round(canvas.clientHeight * dpr);
    if (canvas.width !== W || canvas.height !== H) renderer.setSize(W, H, false);
    renderer.setRenderTarget(null); renderer.clear();

    const open = ease(clamp((hero - .10) / .5)), hole = hero < 1 ? world.aim(hero, intro, look, W, H) : null;
    if (open > 0) field.render(renderer, { s, progress, t, W, H, dpr, count, intro: lerp(.55, 1, clamp((hero - .1) / .8)), hole, through: ease(clamp((hero - .55) / .45)), look, ptr, pulse, pulseAt, side, parts, leaving: state.leaving });
    if (hero < 1) world.render(hero, t, pulse, W, H, open);
  }
  requestAnimationFrame(frame);
}
