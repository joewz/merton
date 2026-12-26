// Shared between the page (which writes it) and the renderer (which reads it).
export const reduced = matchMedia('(prefers-reduced-motion:reduce)').matches;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const ease = x => x * x * (3 - 2 * x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const $ = (s, c = document) => c.querySelector(s);
export const $$ = (s, c = document) => [...c.querySelectorAll(s)];

export const scenes = $$('[data-scene]');
export const state = {
  vw: innerWidth, vh: innerHeight,
  hero: 0,                       // 0 at the shore, 1 through the gate
  scene: 0,                      // continuous index into `scenes`
  progress: scenes.map(() => 0), // travel through each scene
  part: 0, inStage: false,       // which section of the Agents Team is lit
  side: 0,                       // hovered practice: -1, 0, 1
  leaving: 0,                    // footer rising over the last scene
  paused: reduced
};
