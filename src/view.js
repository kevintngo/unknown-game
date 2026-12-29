// Everything about how it looks on screen: lamps, wet floor with reflections, glow, colour grade, camera.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { clamp, lerp, damp, mesh } from './lib.js';
import { floorGeometry, HEAPS } from './market.js';

const REGION = { x: -17, z: -11, w: 34, d: 22.5 };
const PITCH = 0.92;

const BAKE = /* glsl */`
  precision highp float;
  varying vec2 vUv; uniform vec4 uBox[28]; uniform vec2 uRot[28]; uniform int uCount; uniform vec3 uHeap[8]; uniform float uPart;
  float h1(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  vec2 h2(vec2 p){ float n = h1(p); return vec2(n, h1(p + n + 7.7)); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.-15.)+10.);
    return mix(mix(h1(i), h1(i+vec2(1,0)), f.x), mix(h1(i+vec2(0,1)), h1(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++){ s += a * vn(p); p = mat2(1.6,1.2,-1.2,1.6) * p + 3.1; a *= .5; } return s; }
  float border(vec2 x){ vec2 n = floor(x), f = fract(x), mr, mg; float md = 8.;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++){ vec2 g = vec2(i,j), r = g + h2(n + g) - f; float d = dot(r,r); if (d < md){ md = d; mr = r; mg = g; } }
    md = 8.; for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++){ vec2 g = mg + vec2(i,j), r = g + h2(n + g) - f; if (dot(mr-r, mr-r) > .00001) md = min(md, dot(.5*(mr+r), normalize(r-mr))); }
    return md; }
  const float T = 1.5;
  vec2 grid(vec2 p){ return mat2(.70711, .70711, -.70711, .70711) * p / T + vec2(.13, .37); }
  float edgeOf(vec2 g, vec2 p){ vec2 f = fract(g), e = min(f, 1. - f) * T; float n = vn(p * 9.) * .018 + vn(p * 31.) * .008; return min(e.x, e.y) - n; }
  float cracks(vec2 p, vec2 id){ float on = step(.56, h1(id + 3.3)) * smoothstep(.36, .56, vn(p * .7 + 4.)); vec2 w = p + (vec2(vn(p*3.), vn(p*3.+9.)) - .5) * .35; return on * smoothstep(.026, .004, border(w * 1.05 + id)); }
  float height(vec2 p){ vec2 g = grid(p), id = floor(g); float e = edgeOf(g, p);
    float h = smoothstep(.014, .06, e); h -= cracks(p, id) * .55; h += (h1(id) - .5) * .05 + fbm(p * 1.4) * .16 + vn(p * 26.) * .012; return h; }
  float solids(vec2 p){ float b = 9.; for (int i = 0; i < 28; i++){ if (i >= uCount) break; vec2 d = p - uBox[i].xy, r = uRot[i]; vec2 l = vec2(d.x*r.x - d.y*r.y, d.x*r.y + d.y*r.x), q = abs(l) - uBox[i].zw; b = min(b, length(max(q, 0.)) + min(max(q.x, q.y), 0.)); } return b; }
  void main(){
    vec2 p = vec2(${REGION.x.toFixed(1)}, ${REGION.z.toFixed(1)}) + vUv * vec2(${REGION.w.toFixed(1)}, ${REGION.d.toFixed(1)});
    vec2 g = grid(p), id = floor(g); float e = edgeOf(g, p), tile = smoothstep(.012, .034, e), cr = cracks(p, id), h = h1(id + .7), k = h1(id + 5.1);
    float heap = 0.; for (int i = 0; i < 7; i++) heap = max(heap, 1. - smoothstep(uHeap[i].z * .7, uHeap[i].z * 2.6, distance(p, uHeap[i].xy)));
    float pool = fbm(p * .3 + vec2(2.7, 8.3)) + heap * .17 + (fbm(p * 1.7) - .5) * .12;
    float wet = smoothstep(.535, .60, pool);
    vec2 m = mod(id, 4.); bool green = (m.x < .5 || m.y < .5); if (k > .93) green = !green;
    vec3 c = green ? mix(vec3(.040, .105, .074), vec3(.078, .172, .122), h) : mix(vec3(.49, .452, .365), vec3(.345, .318, .256), h);
    c *= .82 + .36 * fbm(p * 2.3 + id * 3.);
    c = mix(c, c * vec3(.62, .56, .46), smoothstep(.45, .75, fbm(p * .8 + 11.)) * .75);
    c = mix(c, c * .55, smoothstep(.16, .0, e) * .55 * vn(p * 5. + 2.));
    c = mix(c, vec3(.028, .027, .023), cr * .9);
    c = mix(vec3(.05, .047, .038) * (.7 + .6 * vn(p * 8.)), c, tile);
    float d = solids(p), ao = 1. - .62 * exp(-max(d, 0.) * 1.9);
    c *= ao * mix(1., .62, wet);
    float rough = mix(mix(.85, mix(.24, .46, fbm(p * 3.1)), tile), .035, wet); rough = mix(rough, .7, cr * (1. - wet) * .7);
    float E = .011, x0 = height(p - vec2(E, 0)), x1 = height(p + vec2(E, 0)), z0 = height(p - vec2(0, E)), z1 = height(p + vec2(0, E));
    vec2 n = vec2(x0 - x1, z0 - z1) * .62 * (1. - wet * .93);
    n += (vec2(vn(p * 2.6), vn(p * 2.6 + 40.)) - .5) * .035;
    gl_FragColor = uPart < .5 ? vec4(sqrt(c), wet) : vec4(n * .5 + .5, rough, 1.);
  }`;

const GRADE = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uHurt: { value: 0 }, uDim: { value: 0 }, uAspect: { value: 1.6 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: /* glsl */`
    varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uTime, uHurt, uDim, uAspect;
    vec3 aces(vec3 v){ const mat3 A = mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777), B = mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
      v = A * v; v = (v * (v + .0245786) - .000090537) / (v * (.983729 * v + .4329510) + .238081); return clamp(B * v, 0., 1.); }
    void main(){
      vec2 q = vUv - .5; float r = dot(q * vec2(mix(1., uAspect, .35), 1.), q * vec2(mix(1., uAspect, .35), 1.));
      vec2 off = q * (.0010 + uHurt * .0035) * smoothstep(.02, .3, r);
      vec3 c = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
      c *= mix(1.32, .62, uDim);
      c *= mix(1., smoothstep(.5, .05, r), .68);
      c = aces(c);
      float l = dot(c, vec3(.2126, .7152, .0722));
      c = mix(vec3(l), c, 1.14);
      c = mix(c + vec3(-.006, .006, .017) * (1. - l), c * vec3(1.005, 1., .985), smoothstep(.12, .7, l));
      c = mix(c, c * vec3(1.15, .72, .7), uHurt * .5 * smoothstep(.05, .35, r));
      c = mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c));
      float n = fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 61., vec2(12.9898, 78.233))) * 43758.5453);
      gl_FragColor = vec4(c + (n - .5) * .014, 1.);
    }`,
};

export class View {
  constructor(game, canvas, { small = false, calm = false } = {}) {
    this.game = game; this.small = small; this.calm = calm;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.shadowMap.autoUpdate = false;
    r.toneMapping = THREE.NoToneMapping;
    r.setClearColor('#02060a');
    this.maxRatio = Math.min(window.devicePixelRatio || 1, small ? 1.5 : 2);
    this.ratio = this.maxRatio;
    game.scene.background = new THREE.Color('#02060a');
    game.scene.fog = new THREE.Fog('#02070c', 26, 46);
    this.camera = new THREE.PerspectiveCamera(34, 1.6, 1, 80);
    this.focus = new THREE.Vector3(0, 0, 0.3);
    this.surroundings();
    this.lights();
    this.floor();
    this.compose();
    this.resize();
    this.slowFrames = 0; this.times = [];
  }

  /** What brass, ice and wet shells see around them. */
  surroundings() {
    const s = new THREE.Scene(), box = new THREE.BoxGeometry(1, 1, 1);
    const add = (hex, k, x, y, z, w, h, d) => { const m = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.scale.set(w, h, d); s.add(m); };
    add('#0d2530', 0.55, 0, 0, 0, 40, 26, 40);
    add('#5a5542', 0.4, 0, -8, 0, 38, 0.5, 38);
    add('#ffedcf', 16, 1, 11, 2, 4, 0.4, 4); add('#ffdfb0', 9, -12, 9, -6, 3, 0.4, 3); add('#ffdfb0', 9, 12, 9, -6, 3, 0.4, 3);
    add('#3f86a8', 1.6, 0, 3, -19, 22, 5, 0.4); add('#2c6b86', 0.9, 19, 2, 4, 0.4, 7, 16); add('#2c6b86', 0.9, -19, 2, 4, 0.4, 7, 16);
    const p = new THREE.PMREMGenerator(this.renderer);
    this.game.scene.environment = p.fromScene(s, 0.03).texture;
    this.game.scene.environmentIntensity = 0.34;
    p.dispose();
  }

  lights() {
    const s = this.game.scene;
    s.add(new THREE.HemisphereLight('#5f93b0', '#1c211d', 0.38));
    const back = new THREE.DirectionalLight('#8cbfdc', 0.55); back.position.set(-5, 7, -11); s.add(back);
    const lamp = (hex, power, x, y, z, tx, tz, angle, size) => {
      const l = new THREE.SpotLight(hex, power, 40, angle, 0.75, 2);
      l.position.set(x, y, z); l.target.position.set(tx, 0, tz);
      l.castShadow = true; l.shadow.mapSize.setScalar(size); l.shadow.bias = -0.0004; l.shadow.normalBias = 0.025; l.shadow.radius = 3; l.shadow.camera.near = 1; l.shadow.camera.far = 24;
      s.add(l, l.target);
      return l;
    };
    this.key = lamp('#fbf7f0', 1180, -4.6, 14, -2.4, 0, 0.2, 0.41, this.small ? 1024 : 2048);
    this.power = this.key.intensity;
    this.sides = this.game.market.lamps.map((m, i) => lamp('#ffe2b8', i === 2 ? 58 : 155, m.x, m.y + 0.1, m.z, m.x, m.z + 0.2, i === 2 ? 0.62 : 0.82, this.small ? 512 : 1024));
    this.muzzle = new THREE.PointLight('#ff8a2e', 0, 9, 1.6); s.add(this.muzzle);
    this.fill = new THREE.PointLight('#dbe9ff', 6.5, 5.5, 1.4); s.add(this.fill);

    // Faint beams in the damp air under the hanging lamps
    const beam = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'varying vec3 vN, vV; varying float vH; void main(){ vH = uv.y; vec4 p = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vV = -p.xyz; gl_Position = projectionMatrix * p; }',
      fragmentShader: 'varying vec3 vN, vV; varying float vH; void main(){ float f = abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(vec3(1., .84, .6) * pow(f, 2.2) * vH * vH * .085, 1.); }',
    });
    for (const m of this.game.market.lamps) {
      const h = m.y - 0.2, g = new THREE.CylinderGeometry(0.85, 3.4, h, 40, 1, true), b = mesh(g, beam, 'lamp-beam', false);
      b.receiveShadow = false; b.position.set(m.x, h / 2 + 0.05, m.z); s.add(b);
    }
  }

  bake() {
    const r = this.renderer, solids = this.game.market.solids.filter((b) => b.kind !== 'drain'), W = this.small ? 2048 : 4096, H = Math.round((W * REGION.d) / REGION.w);
    const pad = (n, f) => Array.from({ length: n }, (_, i) => f(i));
    const m = new THREE.ShaderMaterial({
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: BAKE,
      uniforms: {
        uBox: { value: pad(28, (i) => (solids[i] ? new THREE.Vector4(solids[i].x, solids[i].z, solids[i].hw, solids[i].hd) : new THREE.Vector4(99, 99, 0, 0))) },
        uRot: { value: pad(28, (i) => (solids[i] ? new THREE.Vector2(solids[i].c, solids[i].s) : new THREE.Vector2(1, 0))) },
        uCount: { value: Math.min(28, solids.length) }, uHeap: { value: pad(8, (i) => (HEAPS[i] ? new THREE.Vector3(HEAPS[i].x, HEAPS[i].z, HEAPS[i].r) : new THREE.Vector3(99, 99, 0.1))) }, uPart: { value: 0 },
      },
    });
    const s = new THREE.Scene(), c = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); s.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m));
    const out = [0, 1].map((part) => {
      const t = new THREE.WebGLRenderTarget(W, H, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, anisotropy: this.small ? 4 : 12 });
      m.uniforms.uPart.value = part; r.setRenderTarget(t); r.render(s, c);
      return t.texture;
    });
    r.setRenderTarget(null); m.dispose();
    return out;
  }

  floor() {
    const [tA, tB] = this.bake();
    this.mirror = new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    this.mirrorCamera = new THREE.PerspectiveCamera();
    this.mirrorMatrix = new THREE.Matrix4();
    const m = new THREE.MeshStandardMaterial({ roughness: 0.4, envMapIntensity: 0.8 });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { tA: { value: tA }, tB: { value: tB }, tMirror: { value: this.mirror.texture }, uMirror: { value: this.mirrorMatrix } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFloor; varying vec4 vMirror; uniform mat4 uMirror;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFloor = (modelMatrix * vec4(position, 1.)).xyz; vMirror = uMirror * vec4(vFloor, 1.);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFloor; varying vec4 vMirror; uniform sampler2D tA, tB, tMirror; vec4 fa, fb; vec2 fn;')
        .replace('#include <map_fragment>', `vec2 fuv = (vFloor.xz - vec2(${REGION.x.toFixed(1)}, ${REGION.z.toFixed(1)})) / vec2(${REGION.w.toFixed(1)}, ${REGION.d.toFixed(1)});
          fa = texture2D(tA, fuv); fb = texture2D(tB, fuv); fn = fb.xy * 2. - 1.; diffuseColor.rgb = fa.rgb * fa.rgb;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = fb.z;')
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(fn.x, 1., fn.y, 0.)).xyz);')
        .replace('#include <opaque_fragment>', `{ vec2 muv = vMirror.xy / vMirror.w + fn * .05; float lod = mix(4.6, .6, fa.a);
            vec3 ref = min(textureLod(tMirror, muv, lod).rgb, vec3(6.));
            float fr = mix(.10, .42, fa.a) * (1. - smoothstep(.5, .9, fb.z));
            outgoingLight = min(outgoingLight, vec3(1.7)) * (1. - fr * .5) + ref * fr; }
          #include <opaque_fragment>`);
    };
    this.ground = mesh(floorGeometry(), m, 'floor', false);
    this.game.scene.add(this.ground);
  }

  /** Draws the room upside down, for the wet floor to show. */
  reflect() {
    const c = this.camera, v = this.mirrorCamera, r = this.renderer, e = c.matrixWorld.elements;
    c.updateMatrixWorld();
    v.fov = c.fov; v.aspect = c.aspect; v.near = c.near; v.far = c.far;
    v.position.set(c.position.x, -c.position.y, c.position.z);
    const ahead = new THREE.Vector3(-e[8], e[9], -e[10]);
    v.up.set(e[4], -e[5], e[6]).negate();
    v.lookAt(ahead.add(v.position));
    v.updateMatrixWorld(); v.projectionMatrix.copy(c.projectionMatrix);
    this.mirrorMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);
    // Cut off everything below the floor.
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0).applyMatrix4(v.matrixWorldInverse), k = new THREE.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant), p = v.projectionMatrix.elements;
    const q = new THREE.Vector4((Math.sign(k.x) + p[8]) / p[0], (Math.sign(k.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
    k.multiplyScalar(2 / k.dot(q)); p[2] = k.x; p[6] = k.y; p[10] = k.z + 1 - 0.003; p[14] = k.w;
    this.ground.visible = false;
    r.setRenderTarget(this.mirror); r.clear(); r.render(this.game.scene, v); r.setRenderTarget(null);
    this.ground.visible = true;
  }

  compose() {
    const t = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: this.small ? 2 : 4 });
    this.composer = new EffectComposer(this.renderer, t);
    this.composer.addPass(new RenderPass(this.game.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.22, 0.5, 1.2);
    this.composer.addPass(this.bloom);
    this.grade = new ShaderPass(GRADE);
    this.composer.addPass(this.grade);
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight, a = w / h;
    this.renderer.setPixelRatio(this.ratio); this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(this.ratio); this.composer.setSize(w, h);
    const s = this.small ? 0.4 : 0.5; this.mirror.setSize(Math.round(w * this.ratio * s), Math.round(h * this.ratio * s));
    this.camera.aspect = a;
    const half = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    this.distance = clamp(Math.max(a > 1 ? 17.6 : 0, 11.5 / (2 * half * a)), 17, 29);
    this.camera.updateProjectionMatrix();
    this.grade.uniforms.uAspect.value = a;
  }

  /** Lowers the drawing resolution on machines that cannot keep up. */
  pace(ms) {
    if (ms > 200 || document.hidden || (this.warm = (this.warm ?? 0) + 1) < 60) return;
    this.times.push(ms);
    if (this.times.length < 50) return;
    const mid = [...this.times].sort((a, b) => a - b)[25]; this.times.length = 0;
    if (this.steady) return;
    // If the last step down did not help, resolution is not what is slow: go back and stop trying.
    if (this.before && mid > this.before.mid * 0.92) { this.ratio = this.before.ratio; this.steady = true; this.resize(); return; }
    this.before = null;
    if (mid > 21 && this.ratio > 0.7) { this.before = { mid, ratio: this.ratio }; this.ratio = Math.max(0.7, this.ratio * 0.8); this.resize(); }
  }

  aimPoint(nx, ny, out) {
    const c = this.camera, d = out.set(nx, ny, 0.5).unproject(c).sub(c.position), t = (0.6 - c.position.y) / d.y;
    return out.multiplyScalar(t).add(c.position);
  }

  update(dt) {
    const g = this.game, p = g.player, f = this.focus, k = damp(4.2, dt), lead = g.over ? 0 : 0.7;
    const wide = clamp((this.camera.aspect - 0.6) / 1.1);
    let tx = clamp(p.pos.x * lerp(0.95, 0.72, wide) + Math.sin(p.aim) * lead, -8.5, 8.5), tz = clamp(p.pos.z * 0.68 - 1.1 + Math.cos(p.aim) * lead, -5, 4);
    const end = g.over && g.boardFly ? g.boardFly.spot : null;
    if (end) { tx = (p.pos.x + end.x) / 2; tz = (p.pos.z + end.z) / 2 - 0.4; }      // the mouse and the paddle, side by side
    f.x = lerp(f.x, tx, k); f.z = lerp(f.z, tz, k);
    this.near = lerp(this.near ?? 1, g.over ? 0.72 : 1, damp(1.6, dt));
    const D = this.distance * this.near, sh = this.calm ? 0 : g.trauma * g.trauma, t = g.time * 41;
    const ox = sh * 0.55 * Math.sin(t * 1.1), oy = sh * 0.45 * Math.sin(t * 1.37 + 2), oz = sh * 0.4 * Math.sin(t * 0.93 + 4);
    this.camera.position.set(f.x + ox, Math.sin(PITCH) * D + oy, f.z + Math.cos(PITCH) * D + oz);
    this.camera.lookAt(f.x + ox * 0.6, 0.35, f.z + oz * 0.6);

    this.muzzle.intensity = g.flash * 20; this.muzzle.position.set(g.hero.muzzle.x + Math.sin(p.aim) * 0.3, 1.1, g.hero.muzzle.z + Math.cos(p.aim) * 0.3);
    this.fill.position.set(p.pos.x, 3.2, p.pos.z + 1.6);
    // At the end one lamp stays on, over the paddle and the mouse.
    this.dim = lerp(this.dim ?? 0, g.over ? 1 : 0, damp(g.over ? 1.4 : 5, dt));
    this.key.intensity = this.power * lerp(1, 0.75, this.dim);
    this.key.angle = lerp(0.41, 0.22, this.dim);
    this.key.target.position.set(lerp(0, end ? (p.pos.x + end.x) / 2 : p.pos.x, this.dim), 0, lerp(0.3, end ? (p.pos.z + end.z) / 2 : p.pos.z, this.dim));
    this.sides.forEach((l, i) => { const m = g.market.lamps[i]; l.intensity = (i === 2 ? 58 : 155) * (1 - this.dim * 0.8); l.target.position.x = m.x + Math.sin(m.g.rotation.z) * 6; });
    const u = this.grade.uniforms; u.uTime.value = g.time; u.uHurt.value = this.calm ? p.hurt * 0.3 : p.hurt; u.uDim.value = this.dim * 0.35;
  }

  draw() {
    this.renderer.shadowMap.needsUpdate = true;
    this.reflect();
    this.composer.render();
  }
}
