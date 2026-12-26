import * as T from '../vendor/three.min.js';
import * as G from './world.glsl.js';
import { clamp, ease, lerp } from './state.js';

const GATE = new T.Vector3(0, 12, 0), HOLE = 10; // aperture centre, radius of the opening
const smooth = (a, b, x) => ease(clamp((x - a) / (b - a)));
const TAU = Math.PI * 2;
/** Machine motion: hold, move one increment, hold. Returns a count of increments. */
const index = (t, period, move) => { const k = t / period, n = Math.floor(k); return n + ease(clamp((k - n) * period / move)); };
/** A block bent around the axis: inner and outer radius, depth, start angle and sweep. */
const arc = (r0, r1, depth, from, sweep, segs = 6) => {
  const g = new T.BoxGeometry(1, 1, 1, segs, 1, 1), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const a = from + (.5 - p.getX(i)) * sweep, r = lerp(r0, r1, p.getY(i) + .5); p.setXYZ(i, Math.cos(a) * r, Math.sin(a) * r, p.getZ(i) * depth); }
  g.computeVertexNormals(); return g;
};

/** The landing scene: a machined aperture at the end of a very large hall. */
export class World {
  constructor(renderer, small) {
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const scene = this.scene = new T.Scene(), shared = this.u = { uT: { value: 0 }, uPulse: { value: 99 }, uGate: { value: GATE }, uGlow: { value: 1 } };
    this.renderer = renderer; this.cam = new T.PerspectiveCamera(42, 1, .3, 900);
    const mat = (vertexShader, fragmentShader, u = {}, o = {}) => new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...shared, ...Object.fromEntries(Object.entries(u).map(([k, value]) => [k, { value }])) }, ...o });
    const solid = kind => mat(G.solidVertex, G.solidFragment, { uKind: kind });
    const line = (tint, run = 0) => mat(G.lineVertex, G.lineFragment, { uTint: tint, uRun: run }, { blending: T.AdditiveBlending, transparent: true, depthWrite: false });
    const add = (g, m, parent = scene) => { const o = new T.Mesh(g, m); parent.add(o); return o; };
    const M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), P = new T.Vector3(), S = new T.Vector3();
    const many = (geo, material, list, parent = scene) => { // list of [x,y,z, sx,sy,sz, rz]
      const g = geo.clone(), o = new T.InstancedMesh(g, material, list.length);
      g.setAttribute('aSeed', new T.InstancedBufferAttribute(new Float32Array(list.map(() => rnd())), 1));
      list.forEach((l, i) => o.setMatrixAt(i, M.compose(P.set(l[0], l[1], l[2]), Q.setFromEuler(E.set(0, 0, l[6] || 0)), S.set(l[3], l[4], l[5]))));
      o.frustumCulled = false; parent.add(o); return o;
    };
    const assembly = z => { const g = new T.Group(); g.position.set(0, GATE.y, z); scene.add(g); return g; };
    const box = new T.BoxGeometry(1, 1, 1), metal = solid(0);

    const sky = add(new T.SphereGeometry(10, 32, 16), mat(G.skyVertex, G.skyFragment, {}, { side: T.BackSide, depthWrite: false, depthTest: false })); sky.frustumCulled = false; sky.renderOrder = -10;

    /* The aperture: iris, housing, then rings that index around it */
    this.iris = mat(G.irisVertex, G.irisFragment, { uIris: .6 });
    add(new T.CircleGeometry(HOLE + .15, 96), this.iris).position.copy(GATE);
    const housing = [], N = 36, st = TAU / N;
    housing.push(arc(HOLE, HOLE + .45, 3.4, 0, TAU, 144));
    for (let i = 0; i < N; i++) { const key = i % 3 === 0; housing.push(arc(10.55, key ? 13.7 : 13.1, key ? 3 : 2.3, (i - .5) * st + .008, st - .016, 5)); }
    add(T.mergeGeometries(housing), metal, assembly(0));
    add(new T.TorusGeometry(10.24, .045, 6, 200), line([1.05, 1.2, 1.32]), assembly(1.75));
    const dial = this.dial = assembly(.9), D = 180;
    many(box, line([.30, .40, .47]), Array.from({ length: D }, (_, i) => { const a = i / D * TAU, long = i % 5 === 0, r = long ? 14.55 : 14.4; return [Math.cos(a) * r, Math.sin(a) * r, 0, long ? .8 : .45, .05, .05, a]; }), dial);
    // [z, inner, outer, depth, segments, fill, increments per turn, seconds per move, direction]
    this.rings = [[1.6, 15.5, 16.1, 1.1, 3, .86, 24, 5, 1], [3.6, 17.2, 17.5, .7, 2, .72, 16, 7, -1], [6.4, 19.2, 19.8, .5, 4, .55, 32, 4, 1]].map(([z, r0, r1, depth, n, fill, turns, period, dir]) => {
      const g = assembly(z), sweep = TAU / n * fill; g.userData = { turns, period, dir };
      add(T.mergeGeometries(Array.from({ length: n }, (_, i) => arc(r0, r1, depth, i / n * TAU, sweep, 72))), metal, g); return g;
    });
    // hairline hoops along the axis: the visitor flies through them
    const hoops = [[15, 17.5, .05], [29, 18, -.04]].map(([z, r, run]) => add(new T.TorusGeometry(r, .03, 5, 220), line([.13, .19, .24], run), assembly(z)));

    /* The hall: columns, and a ceiling that moves in a slow wave */
    const columns = [], blocks = [];
    for (let z = 52; z > -210; z -= 14) for (const x of [28, 49, 70, 91, 112]) for (const s of [-1, 1]) columns.push([s * x, 17, z, 1.5, 36, 3.2]);
    many(box, solid(1), columns);
    for (let z = 66; z > -200; z -= 7) for (let x = 17.5; x < 130; x += 7) for (const s of [-1, 1]) blocks.push([s * x, 36, z, 6.7, 5, 6.7]);
    many(box, solid(2), blocks);

    /* Work in transit */
    const count = small ? 80 : 150, bits = box.clone(); bits.setAttribute('aR', new T.InstancedBufferAttribute(new Float32Array(count * 4).map(rnd), 4));
    const routes = new T.InstancedMesh(bits, mat(G.routeVertex, G.routeFragment, {}, { blending: T.AdditiveBlending, transparent: true, depthWrite: false, side: T.DoubleSide }), count); routes.frustumCulled = false; scene.add(routes);

    /* Polished floor */
    const floor = new T.Reflector(new T.PlaneGeometry(1600, 1600), { textureWidth: small ? 512 : 1280, textureHeight: small ? 640 : 800, multisample: small ? 0 : 4, clipBias: .003, shader: G.floorShader });
    floor.rotation.x = -Math.PI / 2; Object.assign(floor.material.uniforms, shared); scene.add(floor);
    const reflect = floor.onBeforeRender, unseen = [routes, ...hoops]; // hairlines would only smear in the reflection
    floor.onBeforeRender = (...a) => { unseen.forEach(o => o.visible = false); reflect.apply(floor, a); unseen.forEach(o => o.visible = true); };

    /* Bloom, then grade */
    this.composer = new T.EffectComposer(renderer, new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: small ? 0 : 4 }));
    this.composer.renderToScreen = false; this.composer.addPass(new T.RenderPass(scene, this.cam));
    this.composer.addPass(new T.UnrealBloomPass(new T.Vector2(4, 4), .20, .5, 1.));
    this.g = { tMap: { value: null }, uHole: { value: new T.Vector3() }, uOpen: { value: 0 }, uAspect: { value: 1 }, uShade: { value: 1 }, uT: shared.uT, uFade: { value: 1 } };
    const quad = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ uniforms: this.g, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: G.gradeFragment, transparent: true, depthTest: false, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor }));
    quad.frustumCulled = false; this.out = new T.Scene().add(quad); this.flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }

  /** Place the camera for scroll position p and report where the aperture is on screen. */
  aim(p, intro, look, W, H) {
    const c = this.cam, asp = W / H, port = asp < .8, near = Math.pow(p, 1.35), i = 1 - Math.pow(1 - intro, 3);
    const start = port ? 100 : lerp(80, 71, clamp((asp - 1.2) / .8));
    c.position.set(look[0] * 2.2 * (1 - near), lerp(4.6, GATE.y, smooth(0, .62, p)) + look[1] * .9 * (1 - near) + (1 - i) * 9, lerp(start, .6, near) + (1 - i) * 26);
    c.rotation.set(0, -look[0] * .02 * (1 - near), 0);
    c.aspect = asp; c.updateProjectionMatrix();
    const shift = (port ? .31 : .13) * (1 - smooth(.05, .6, p)); c.projectionMatrix.elements[9] = -shift; c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); c.updateMatrixWorld();
    const f = c.projectionMatrix.elements[5], d = Math.max(c.position.z, .05), v = new T.Vector3().copy(GATE).project(c);
    this.g.uHole.value.set(v.x, v.y, HOLE * f / d);
    return [v.x, v.y];
  }

  render(p, t, pulse, W, H, open) {
    if (this.w !== W || this.h !== H) { this.w = W; this.h = H; this.composer.setPixelRatio(1); this.composer.setSize(W, H); }
    this.u.uT.value = t; this.u.uPulse.value = pulse; this.g.uOpen.value = open; this.g.uAspect.value = W / H; this.g.uShade.value = 1 - smooth(.08, .4, p); this.g.uFade.value = 1 - smooth(.94, 1, p);
    this.rings.forEach(g => { const { turns, period, dir } = g.userData; g.rotation.z = dir * index(t, period, 1.6) * TAU / turns; });
    this.dial.rotation.z = -index(t, 1, .35) * TAU / 180;
    this.iris.uniforms.uIris.value = lerp(.60 + .07 * Math.sin(index(t, 6, 1.8) * 2.4), 1, smooth(.02, .3, p));
    this.composer.render(); this.g.tMap.value = this.composer.readBuffer.texture;
    this.renderer.setRenderTarget(null); this.renderer.render(this.out, this.flat);
  }
}
