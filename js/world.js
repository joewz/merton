import * as T from '../vendor/three.min.js';
import * as G from './world.glsl.js';
import { clamp, ease, lerp } from './state.js';

const GATE = new T.Vector3(0, 12, 0), HOLE = 10; // gate centre, radius of the opening
const smooth = (a, b, x) => ease(clamp((x - a) / (b - a)));

const path = a => new T.Vector3(Math.cos(a) * 31 + Math.sin(a * 3) * 3, 15 - Math.sin(a) * 4.5 + Math.sin(a * 2 + .6) * 4.5 + Math.sin(a * 7) * .7, -9 + Math.sin(a) * 24); // mirrors path() in the serpent shader

/** The landing scene: a gate standing in a mirror sea, and the world around it. */
export class World {
  constructor(renderer, small) {
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, span = (a, b) => a + rnd() * (b - a);
    const scene = this.scene = new T.Scene(), shared = this.u = { uT: { value: 0 }, uPulse: { value: 99 }, uGate: { value: GATE }, uGlow: { value: 1 } };
    this.renderer = renderer; this.cam = new T.PerspectiveCamera(42, 1, .3, 900); this.movers = [];
    const mat = (vertexShader, fragmentShader, u = {}, o = {}) => new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...shared, ...Object.fromEntries(Object.entries(u).map(([k, value]) => [k, { value }])) }, ...o });
    const solid = (kind, bob = 0) => mat(G.solidVertex, G.solidFragment, { uKind: kind, uBob: bob });
    const light = (mode, s = 0) => mat(G.lightVertex, G.lightFragment, { uMode: mode, uSeed: s }, { blending: T.AdditiveBlending, transparent: true, depthWrite: false, side: T.DoubleSide });
    const add = (g, m, parent = scene) => { const o = new T.Mesh(g, m); parent.add(o); return o; };
    const M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), P = new T.Vector3(), S = new T.Vector3();
    const many = (geo, material, list, parent = scene) => { // list of [x,y,z, sx,sy,sz, rx,ry,rz]
      const g = geo.clone(), o = new T.InstancedMesh(g, material, list.length);
      g.setAttribute('aSeed', new T.InstancedBufferAttribute(new Float32Array(list.map(() => rnd())), 1));
      list.forEach((l, i) => o.setMatrixAt(i, M.compose(P.set(l[0], l[1], l[2]), Q.setFromEuler(E.set(l[6] || 0, l[7] || 0, l[8] || 0)), S.set(l[3], l[4], l[5]))));
      o.frustumCulled = false; parent.add(o); return o;
    };

    const sky = add(new T.SphereGeometry(10, 48, 24), mat(G.skyVertex, G.skyFragment, {}, { side: T.BackSide, depthWrite: false, depthTest: false })); sky.frustumCulled = false; sky.renderOrder = -10;

    /* The gate */
    const block = new T.BoxGeometry(1, 1, 1), stone = solid(2), ring = [], teeth = [], N = 44;
    for (let i = 0; i < N; i++) {
      const a = (i + .5) / N * Math.PI * 2, key = i % 11 === 5, R = 11.85 + (key ? .7 : 0) + span(-.08, .08), w = 1.62, h = key ? 4.1 : span(2.5, 2.9);
      ring.push([Math.cos(a) * R, GATE.y + Math.sin(a) * R, 0, w, h, key ? 4 : span(2.4, 3.1), 0, 0, a - Math.PI / 2]);
      if (i % 2) teeth.push([Math.cos(a) * 10.45, GATE.y + Math.sin(a) * 10.45, 0, .5, .7, 1.2, 0, 0, a - Math.PI / 2]);
    }
    many(block, stone, ring); many(block, stone, teeth);
    this.halos = [[15.6, .13, .10, .30], [17.6, .07, -.07, -.22], [20.4, .05, .05, .16]].map(([R, r, speed, tilt], n) => { // free-floating armillary rings
      const h = new T.Group(); h.position.copy(GATE); h.userData = { speed, tilt }; add(new T.TorusGeometry(R, r, 6, 160), stone, h);
      many(new T.OctahedronGeometry(1), stone, Array.from({ length: 9 - n * 2 }, (_, i, k = i / (9 - n * 2) * Math.PI * 2) => [Math.cos(k) * R, Math.sin(k) * R, 0, .28, .9, .28, 0, 0, k]), h);
      scene.add(h); return h;
    });
    add(new T.CircleGeometry(HOLE + .3, 64), light(0)).position.copy(GATE);
    const rays = add(new T.PlaneGeometry(96, 96), light(1)); rays.position.set(0, GATE.y, -5);
    const beam = add(new T.PlaneGeometry(9, 120), light(4)); beam.position.set(0, 84, -3);

    /* Spired cities on both shores */
    const tower = T.mergeGeometries([new T.CylinderGeometry(.62, 1, .7, 6, 1).translate(0, .35, 0), new T.CylinderGeometry(.74, .74, .03, 6).translate(0, .7, 0), new T.ConeGeometry(.6, .3, 6).translate(0, .85, 0)]);
    const spires = [];
    const city = (x, z, tall, n, spread) => { for (let i = 0; i < n; i++) { const k = i ? rnd() : 0, a = rnd() * 6.283, h = tall * (i ? span(.22, .72) * (1.15 - k * .5) : 1), w = h * span(.05, .085) + .35; spires.push([x + Math.cos(a) * k * spread, -1, z + Math.sin(a) * k * spread, w, h, w, 0, rnd() * 6, 0]); } };
    [[-33, -24, 21, 15, 11], [34, -20, 27, 14, 10], [-54, -46, 30, 18, 16], [50, -52, 46, 18, 16], [-92, -84, 44, 18, 22], [88, -92, 74, 18, 24], [-30, -98, 46, 14, 14], [29, -112, 54, 14, 14], [-140, -130, 120, 12, 30], [142, -140, 130, 12, 32], [-23, 13, 11, 8, 5], [25, 16, 13, 8, 5]].forEach(c => city(...c));
    many(tower, solid(1), spires);

    /* Floating islands: roots of rock, a small keep on top, water falling off the edge */
    const rock = T.mergeVertices(new T.IcosahedronGeometry(1, 3).deleteAttribute('uv').deleteAttribute('normal'), 1e-3), rp = rock.attributes.position;
    for (let i = 0; i < rp.count; i++) {
      P.fromBufferAttribute(rp, i); const y = P.y, r = Math.hypot(P.x, P.z), j = Math.sin(P.x * 7.1 + P.z * 3.3) * .10 + Math.sin(P.z * 9.7 - P.x * 5.1) * .08;
      if (y > 0) P.set(P.x * (1.05 + j), y * .16 + j * .25, P.z * (1.05 + j)); else P.set(P.x * (1 + j * 1.6), y * (1.05 + (1 - r) * (1 - r) * 1.9) + j, P.z * (1 + j * 1.6));
      rp.setXYZ(i, P.x, P.y, P.z);
    }
    rock.computeVertexNormals(); this.rock = solid(0);
    this.islands = [[-26, 15.5, -4, 4.4], [27, 25, -16, 6.2], [-74, 34, -50, 9.5], [47, 19, -28, 5.4], [-15.5, 7.4, 26, 1.9], [29, 8.5, 24, 2.3], [62, 52, -84, 14], [-52, 47, -60, 7]].map(([x, y, z, s], i) => {
      const g = new T.Group(); g.position.set(x, y, z); g.userData = { y, k: i * 1.7 }; g.rotation.y = rnd() * 6;
      add(rock, this.rock, g).scale.set(s, s * .95, s);
      many(tower, solid(1), Array.from({ length: i === 4 ? 3 : 7 }, (_, n) => { const a = rnd() * 6.283, k = n ? span(.15, .6) : 0, h = s * (n ? span(.35, .9) : 1.55), w = h * .085 + .06; return [Math.cos(a) * k * s, s * .08, Math.sin(a) * k * s, w, h, w, 0, rnd() * 6, 0]; }), g);
      const fall = add(new T.PlaneGeometry(s * .38, s * 3.4), light(2, i)); fall.position.set(x + s * .55, 0, z + s * .72); g.userData.fall = fall; fall.userData.drop = s * 1.68;
      scene.add(g); return g;
    });
    many(rock, solid(0, 1), Array.from({ length: 70 }, () => { const a = rnd() * 6.283, R = span(19, 58), s = Math.pow(rnd(), 2.4) * 1.5 + .14; return [Math.cos(a) * R, span(5, 42), Math.sin(a) * R * .8 - 14, s, s * span(.8, 1.4), s, rnd(), rnd() * 6, rnd()]; }).filter(r => r[2] < -2 || Math.abs(r[0]) > 34));

    /* The serpent */
    const collar = new T.CylinderGeometry(.72, 1, 1, 9, 1, true).rotateX(-Math.PI / 2), fin = new T.ConeGeometry(.16, 1.5, 3).rotateX(-.75).translate(0, 1.75, -.35), n = 380;
    const scale = T.mergeGeometries([collar, fin]); scale.setAttribute('aSeed', new T.InstancedBufferAttribute(new Float32Array(n).map((_, i) => i / n), 1));
    const serpent = new T.InstancedMesh(scale, mat(G.serpentVertex, G.serpentFragment, { uCount: n }, { side: T.DoubleSide }), n); serpent.frustumCulled = false; scene.add(serpent);
    const horn = (x, y, len, w, back) => new T.ConeGeometry(w, len, 5).translate(0, len / 2, 0).rotateX(-back).rotateZ(-x * .55).translate(x, y, -.2);
    const eye = x => { const g = new T.OctahedronGeometry(.13).translate(x, .3, .75); g.attributes.uv.array.fill(2); return g; };
    const bits = [new T.ConeGeometry(.62, 2.7, 6).scale(1, 1, .62).rotateX(Math.PI / 2).translate(0, .1, 1.1), new T.ConeGeometry(.42, 1.7, 5).scale(1, 1, .4).rotateX(Math.PI / 2 + .22).translate(0, -.42, .7),
      horn(.34, .35, 2.6, .15, 1.15), horn(-.34, .35, 2.6, .15, 1.15), horn(.62, .05, 1.5, .11, 1.4), horn(-.62, .05, 1.5, .11, 1.4), eye(.36), eye(-.36)].map(g => g.index ? g.toNonIndexed() : g);
    this.head = add(T.mergeGeometries(bits), mat(G.headVertex, G.serpentFragment, {}, { side: T.DoubleSide })); this.head.frustumCulled = false;

    /* Lantern-bearing agents, streaming home through the gate */
    const count = small ? 1100 : 2600, lg = new T.BufferGeometry(); this.px = { value: 1 };
    lg.setAttribute('position', new T.BufferAttribute(new Float32Array(count * 3), 3)); lg.setAttribute('aR', new T.BufferAttribute(new Float32Array(count * 4).map(rnd), 4));
    const lm = mat(G.lanternVertex, G.lanternFragment, {}, { blending: T.AdditiveBlending, transparent: true, depthWrite: false }); lm.uniforms.uPx = this.px;
    const lanterns = new T.Points(lg, lm); lanterns.frustumCulled = false; lanterns.renderOrder = 3; scene.add(lanterns);

    /* Mist and sea */
    [[0, 5, -30, 150, 12], [-20, 4, -8, 90, 9], [24, 3.2, 10, 70, 6.5], [0, 9, -70, 260, 26]].forEach(([x, y, z, w, h], i) => { const m = add(new T.PlaneGeometry(w, h), light(3, i)); m.position.set(x, h / 2 - .6, z); m.renderOrder = 2; });
    const sea = this.sea = new T.Reflector(new T.PlaneGeometry(1600, 1600), { textureWidth: small ? 384 : 1024, textureHeight: small ? 512 : 640, multisample: 0, clipBias: .003, shader: G.seaShader });
    sea.rotation.x = -Math.PI / 2; Object.assign(sea.material.uniforms, shared); scene.add(sea);

    /* Bloom, then grade */
    this.composer = new T.EffectComposer(renderer, new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: small ? 0 : 4 }));
    this.composer.renderToScreen = false; this.composer.addPass(new T.RenderPass(scene, this.cam));
    this.composer.addPass(this.bloom = new T.UnrealBloomPass(new T.Vector2(4, 4), .34, .62, 1.));
    this.g = { tMap: { value: null }, uHole: { value: new T.Vector3() }, uOpen: { value: 0 }, uAspect: { value: 1 }, uShade: { value: 1 }, uT: shared.uT, uFade: { value: 1 }, uRes: { value: new T.Vector2() } };
    const quad = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ uniforms: this.g, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: G.gradeFragment, transparent: true, depthTest: false, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor }));
    quad.frustumCulled = false; this.out = new T.Scene().add(quad); this.flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }

  /** Place the camera for scroll position p and report where the opening of the gate is on screen. */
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
    if (this.w !== W || this.h !== H) { this.w = W; this.h = H; this.composer.setPixelRatio(1); this.composer.setSize(W, H); this.px.value = H; }
    this.u.uT.value = t; this.u.uPulse.value = pulse; this.g.uOpen.value = open; this.g.uAspect.value = W / H; this.g.uShade.value = 1 - smooth(.08, .4, p); this.g.uFade.value = 1 - smooth(.94, 1, p);
    this.halos.forEach(h => { const { speed, tilt } = h.userData; h.rotation.set(tilt + Math.sin(t * speed * 1.7) * .22, Math.sin(t * speed * 2.3 + tilt * 9) * .34, t * speed); });
    this.islands.forEach(g => { const { y, k, fall } = g.userData; g.position.y = y + Math.sin(t * .3 + k) * .45; fall.position.y = g.position.y - fall.userData.drop; });
    const a = t * .115 - 1; this.head.position.copy(path(a)); this.head.lookAt(path(a + .03)); // the head leads the body along the same path
    this.composer.render(); this.g.tMap.value = this.composer.readBuffer.texture;
    this.renderer.setRenderTarget(null); this.renderer.render(this.out, this.flat);
  }
}
