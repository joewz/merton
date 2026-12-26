import * as T from '../vendor/three.min.js';
import { pointVertex, pointFragment, glowFragment } from './field.glsl.js';
import { clamp, ease, lerp, reduced, scenes } from './state.js';

const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
/* shape, camera from → to (moves with scroll), look-at, screen shift [landscape],[portrait], alpha, colours, ink 0=light 1=pigment, star, haze */
const V = {
  swarm:  { s: 0, c: [0, 1.5, 6.4],  d: [0, .4, 3.6],   t: [0, 0, 0],    o: [.34, .30],  m: [.1, .46], ma: .7,  a: .62, c1: '#5fb9cf', c2: '#ffd98f', ink: 0, star: 1,   haze: .5, g: '#3f7f9c' },
  dive:   { s: 0, c: [1.4, .5, 2.9], d: [-1.6, -.5, 2], t: [0, 0, 0],    o: [.1, 0],     m: [0, 0], ma: .4,     a: .36, c1: '#5fb9cf', c2: '#ffd98f', ink: 0, star: .6,  haze: .5, g: '#3f7f9c' },
  binary: { s: 1, c: [0, .6, 7.4],   d: [0, .1, 6.2],   t: [0, 0, 0],    o: [0, .14],    m: [0, .13],   a: .62, c1: '#6fe0e4', c2: '#f0bb55', ink: 0, star: 0,   haze: .3, g: '#24506a' },
  hall:   { s: 2, c: [0, 2.6, 7.6],  d: [0, 1.9, 4.6],  t: [0, .7, -2],  o: [0, -.1],    m: [0, -.02],  a: .85, c1: '#4fc3d2', c2: '#ffdf9e', ink: 0, star: 0,   haze: .55, g: '#1f5c70' },
  parts:  { s: 2, c: [-2.2, 5, 7.6], d: [2.2, 5.2, 7.2], t: [0, .2, -1.8], o: [.24, -.02], m: [0, .42], mz: 1.35, a: .85, c1: '#4fc3d2', c2: '#ffd78a', ink: 0, star: 0, haze: .4, g: '#1f5c70' },
  tunnel: { s: 3, c: [.4, .3, 6],    d: [-.4, -.2, 1],  t: [0, 0, -14],  o: [0, 0],      m: [0, 0],     a: .7,  c1: '#5cc7d8', c2: '#ffd07a', ink: 0, star: .55, haze: .45, g: '#3b7f97' },
  terrain:{ s: 4, c: [0, 2.3, 8.5],  d: [0, 2.0, 5.5],  t: [0, 1.0, -4], o: [0, -.46],   m: [0, -.5],   a: 1.7, c1: '#2a1c02', c2: '#0d0800', ink: 1, star: 0,   haze: .9, g: '#ffe3a1' },
  high:   { s: 4, c: [0, 6.5, 8],    d: [2, 8.5, 5],    t: [0, 0, -5],   o: [0, -.1],    m: [0, -.1],   a: .3,  c1: '#5a3f0c', c2: '#2a1c02', ink: 1, star: 0,   haze: .9, g: '#ffe3a1' },
  ridge:  { s: 4, c: [-3, 2.6, 8],   d: [3, 2.6, 5],    t: [0, .8, -5],  o: [0, -.62],   m: [0, -.6],   a: .9, c1: '#3a2806', c2: '#171003', ink: 1, star: 0,   haze: .9, g: '#ffe3a1' },
  lattice:{ s: 5, c: [4, 3, 14],     d: [-5, -1.5, 9.5], t: [0, 0, 0],  o: [.3, 0],     m: [0, 0], ma: .5,     a: .62, c1: '#2f7486', c2: '#00343d', ink: 1, star: 0,   haze: .9, g: '#ffffff' },
  mark:   { s: 6, c: [0, -.4, 9.5],  d: [0, -.6, 7],    t: [0, 0, 0],    o: [0, .30],    m: [0, .42], ma: .8,    a: 1.05, c1: '#5fb9cf', c2: '#ffc65c', ink: 0, star: 0,  haze: .4, g: '#6b4c18' }
};
const L = scenes.map(e => { const v = V[e.dataset.scene]; return { ...v, c1: hex(v.c1), c2: hex(v.c2), g: hex(v.g) }; });
const mix3 = (a, b, t) => a.map((x, i) => lerp(x, b[i], t));
const premultiplied = { transparent: true, depthTest: false, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, glslVersion: T.GLSL3 };
const uniforms = o => Object.fromEntries(Object.entries(o).map(([k, value]) => [k, { value }]));

/** The particle universe behind every chapter: one Points object that morphs between shapes. */
export class Field {
  constructor() {
    this.cam = new T.PerspectiveCamera(); this.cam.matrixAutoUpdate = false;
    this.at = new T.Vector3(); this.eye = new T.Vector3(); this.vp = new T.Matrix4(); this.proj = new T.Matrix4(); this.view = new T.Matrix4();
    this.u = uniforms({ uT: 0, uMix: 0, uIntro: 1, uDpr: 1, uH: 1, uAspect: 1, uFocal: 1, uBokeh: 0, uAlpha: 1, uSide: 0, uPulse: 99, uTurb: reduced ? 0 : 1, uPortrait: 0, uInk: 0, uA: 0, uB: 0,
      uVP: this.vp, uShift: new T.Vector2(), uPtr: new T.Vector2(9, 9), uPulseAt: new T.Vector2(), uPart: [0, 0, 0, 0, 0, 0], uC1: [0, 0, 0], uC2: [0, 0, 0] });
    this.g = uniforms({ uRes: new T.Vector2(), uAt: new T.Vector2(), uG: [0, 0, 0], uStar: 0, uHaze: 0, uInk: 0, uT: 0 });
    const tri = new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const glow = new T.Mesh(tri, new T.RawShaderMaterial({ ...premultiplied, uniforms: this.g, vertexShader: 'in vec3 position;void main(){gl_Position=vec4(position,1.);}', fragmentShader: glowFragment }));
    this.points = new T.Points(new T.BufferGeometry(), new T.RawShaderMaterial({ ...premultiplied, uniforms: this.u, vertexShader: pointVertex, fragmentShader: pointFragment }));
    glow.frustumCulled = this.points.frustumCulled = false; this.points.renderOrder = 1;
    this.scene = new T.Scene().add(glow, this.points);
  }

  /** f: { s, progress, t, W, H, dpr, count, intro, hole:[x,y]|null, through, look, ptr, pulse, pulseAt, side, parts, leaving } */
  render(renderer, f) {
    const i = clamp(Math.floor(f.s), 0, L.length - 1), j = Math.min(i + 1, L.length - 1);
    let m = clamp(f.s - i); if (reduced) m = m > .5 ? 1 : 0;
    const A = L[i], B = L[j], asp = f.W / f.H, port = asp < .8, off = port ? 'm' : 'o', mv = (a, b) => lerp(a, b, m), ec = ease(m);
    const { eye, at, u, g } = this;
    eye.set(...mix3(mix3(A.c, A.d, f.progress[i]), mix3(B.c, B.d, f.progress[j]), ec)); at.set(...mix3(A.t, B.t, ec));
    if (port) eye.sub(at).multiplyScalar(mv(A.mz || 1, B.mz || 1)).add(at);
    const dist = eye.distanceTo(at);
    eye.x += f.look[0] * dist * .06; eye.y += f.look[1] * dist * .04;

    const fl = port ? 1.75 : 2.2, P = this.proj.elements;
    P.fill(0); P[0] = fl / asp; P[5] = fl; P[10] = -1; P[11] = -1; P[14] = -.02;
    this.view.lookAt(eye, at, this.cam.up).setPosition(eye).invert();
    this.vp.multiplyMatrices(this.proj, this.view);
    const e = this.vp.elements, cw = e[15] || 1;

    const sh = u.uShift.value.set(mv(A[off][0], B[off][0]), mv(A[off][1], B[off][1]));
    if (f.hole) sh.set(lerp(f.hole[0], sh.x, f.through), lerp(f.hole[1], sh.y, f.through)); // seen through the gate
    const ink = clamp((m - .3) / .4) * (B.ink - A.ink) + A.ink;

    g.uRes.value.set(f.W, f.H); g.uAt.value.set(clamp(e[12] / cw + sh.x, -2, 2), clamp(e[13] / cw + sh.y, -2, 2));
    g.uG.value = mix3(A.g, B.g, m); g.uStar.value = mv(A.star, B.star) * ease(f.intro); g.uHaze.value = mv(A.haze, B.haze); g.uInk.value = u.uInk.value = ink;

    u.uA.value = A.s; u.uB.value = B.s; u.uT.value = f.t; u.uMix.value = m; u.uIntro.value = f.intro; u.uDpr.value = f.dpr; u.uH.value = f.H; u.uAspect.value = asp;
    u.uFocal.value = dist; u.uBokeh.value = .016 * (1 - ink); u.uSide.value = f.side; u.uPulse.value = f.pulse; u.uPortrait.value = port ? 1 : 0;
    u.uAlpha.value = mv(A.a, B.a) * (port ? mv(A.ma || 1, B.ma || 1) * (1 - .8 * f.leaving) : 1) * Math.sqrt(240000 / f.count);
    u.uPtr.value.set(...f.ptr); u.uPulseAt.value.set(...f.pulseAt); u.uPart.value = f.parts; u.uC1.value = mix3(A.c1, B.c1, m); u.uC2.value = mix3(A.c2, B.c2, m);
    this.points.geometry.setDrawRange(0, f.count);
    renderer.render(this.scene, this.cam);
  }
}
