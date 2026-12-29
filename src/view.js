// Everything about how it looks on screen: lamps, wet floor with reflections, glow, colour grade, camera.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { clamp, lerp, damp, smooth, noise3, mesh } from './lib.js';
import { floorGeometry, heapsIn, ROOMS, SHEETS, BELTS, PIT, LAST } from './market.js';
import { LAMPS } from './game.js';

const PITCH = 0.92;

/** How each room is lit. They get darker as you go. */
const RIGS = [
  { key: '#fbf7f0', power: 1150, lamp: '#ffe2b8', side: [155, 155, 58], sky: 0.36, back: 0.55, hue: '#8cbfdc', fill: 6.5, mist: '#7fa9bd', fog: 0.075, mood: 0, flick: 0 },
  { key: '#ffe6c8', power: 860, lamp: '#ffab52', side: [190, 190, 80], sky: 0.27, back: 0.5, hue: '#a58fd0', fill: 6.5, mist: '#b98f6a', fog: 0.06, mood: 0.25, flick: 0 },
  { key: '#c9e2ff', power: 520, lamp: '#9fd0ff', side: [135, 95, 50], sky: 0.23, back: 0.65, hue: '#6fb4e8', fill: 8, mist: '#8fc4e0', fog: 0.12, mood: 0.6, flick: 1 },
  { key: '#ffcaa0', power: 780, lamp: '#ff4a2a', side: [190, 190, 60], sky: 0.27, back: 0.6, hue: '#6fbf8f', fill: 8.5, mist: '#6f9a72', fog: 0.1, mood: 0.9, flick: 0.4 },
];
const BOXES = 48;

// Draws one room's floor into two pictures: colour with wetness, and slope with roughness.
const BAKE = /* glsl */`
  precision highp float;
  varying vec2 vUv; uniform vec4 uRegion; uniform int uStyle; uniform vec4 uBox[${BOXES}]; uniform vec2 uRot[${BOXES}]; uniform int uCount; uniform vec3 uHeap[8]; uniform float uPart; uniform vec4 uBelt[2]; uniform vec4 uPit;
  float h1(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  vec2 h2(vec2 p){ float n = h1(p); return vec2(n, h1(p + n + 7.7)); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.-15.)+10.);
    return mix(mix(h1(i), h1(i+vec2(1,0)), f.x), mix(h1(i+vec2(0,1)), h1(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++){ s += a * vn(p); p = mat2(1.6,1.2,-1.2,1.6) * p + 3.1; a *= .5; } return s; }
  vec2 cellId;
  float border(vec2 x){ vec2 n = floor(x), f = fract(x), mr, mg; float md = 8.;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++){ vec2 g = vec2(i,j), r = g + h2(n + g) - f; float d = dot(r,r); if (d < md){ md = d; mr = r; mg = g; } }
    cellId = n + mg;
    md = 8.; for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++){ vec2 g = mg + vec2(i,j), r = g + h2(n + g) - f; if (dot(mr-r, mr-r) > .00001) md = min(md, dot(.5*(mr+r), normalize(r-mr))); }
    return md; }
  float cracks(vec2 p, vec2 id){ float on = step(.56, h1(id + 3.3)) * smoothstep(.36, .56, vn(p * .7 + 4.)); vec2 w = p + (vec2(vn(p*3.), vn(p*3.+9.)) - .5) * .35; return on * smoothstep(.026, .004, border(w * 1.05 + id)); }
  mat2 R45 = mat2(.70711, .70711, -.70711, .70711);
  /** Which tile, brick, slab or flagstone this is, and how far to its edge. */
  vec3 lay(vec2 p){
    float n = vn(p * 9.) * .018 + vn(p * 31.) * .008;
    if (uStyle == 0) { vec2 g = R45 * p / 1.5 + vec2(.13, .37), f = fract(g), e = min(f, 1. - f) * 1.5; return vec3(floor(g), min(e.x, e.y) - n); }
    if (uStyle == 1) { vec2 q = R45 * p / .5, i = floor(q), f = fract(q); float s = mod(i.x - i.y, 4.);
      if (s < 1.5) { float o = step(.5, s); vec2 l = vec2(f.x + o, f.y); return vec3(i - vec2(o, 0.), min(min(l.x, 2. - l.x), min(l.y, 1. - l.y)) * .5 - n * .7); }
      float o = step(s, 2.5); vec2 l = vec2(f.x, f.y + o); return vec3(i - vec2(0., o) + 77., min(min(l.x, 1. - l.x), min(l.y, 2. - l.y)) * .5 - n * .7); }
    if (uStyle == 2) { vec2 g = p / vec2(3.7, 3.1) + vec2(.02, .3), f = fract(g), e = min(f, 1. - f) * vec2(3.7, 3.1); return vec3(floor(g), min(e.x, e.y) - n); }
    float e = border(p * vec2(.6, .72)) / .66; return vec3(cellId, e - n * 2.2 - .02);
  }
  float height(vec2 p){ vec3 t = lay(p); float h = smoothstep(.014, uStyle == 3 ? .12 : .06, t.z); if (uStyle != 1) h -= cracks(p, t.xy) * .55; h += (h1(t.xy) - .5) * (uStyle == 3 ? .3 : .05) + fbm(p * 1.4) * (uStyle == 3 ? .5 : .16) + vn(p * 26.) * (uStyle == 0 ? .012 : .05); return h; }
  float solids(vec2 p){ float b = 9.; for (int i = 0; i < ${BOXES}; i++){ if (i >= uCount) break; vec2 d = p - uBox[i].xy, r = uRot[i]; vec2 l = vec2(d.x*r.x - d.y*r.y, d.x*r.y + d.y*r.x), q = abs(l) - uBox[i].zw; b = min(b, length(max(q, 0.)) + min(max(q.x, q.y), 0.)); } return b; }
  void main(){
    vec2 p = uRegion.xy + vUv * uRegion.zw;
    vec3 t = lay(p); vec2 id = t.xy; float e = t.z, tile = smoothstep(.012, .034, e), cr = uStyle == 1 ? 0. : cracks(p, id), h = h1(id + .7), k = h1(id + 5.1);
    float heap = 0.; for (int i = 0; i < 8; i++) heap = max(heap, 1. - smoothstep(uHeap[i].z * .7, uHeap[i].z * 2.6, distance(p, uHeap[i].xy)));
    float d = solids(p);
    if (uStyle == 3) { vec2 q = abs(p - uPit.xy) - uPit.zw; d = min(d, length(max(q, 0.)) + min(max(q.x, q.y), 0.)); }
    float pool = fbm(p * .3 + vec2(2.7, 8.3)) + heap * .17 + (fbm(p * 1.7) - .5) * .12;
    if (uStyle == 1) pool -= .035; if (uStyle == 2) pool += .01; if (uStyle == 3) pool += .06 + .12 * smoothstep(-1., -5.6, p.y);
    float wet = smoothstep(.535, .60, pool);
    float grime = smoothstep(.45, .75, fbm(p * .8 + 11.)); vec3 c;
    if (uStyle == 0) { vec2 m = mod(id, 4.); bool green = (m.x < .5 || m.y < .5); if (k > .93) green = !green;
      c = green ? mix(vec3(.030, .100, .070), vec3(.066, .172, .118), h) : mix(vec3(.47, .425, .33), vec3(.30, .27, .21), h);
      c *= .8 + .4 * fbm(p * 2.3 + id * 3.); c = mix(c, c * vec3(.6, .53, .43), grime * .8); }
    else if (uStyle == 1) { c = mix(vec3(.042, .056, .078), vec3(.098, .118, .142), h); if (k > .8) c = mix(vec3(.13, .055, .04), vec3(.19, .09, .06), h);
      c *= .75 + .5 * fbm(p * 3.1 + id); c = mix(c, c * vec3(.75, .62, .5), grime * .7);
      for (int i = 0; i < 2; i++) { vec4 b = uBelt[i]; float z = abs(p.y - b.x), worn = smoothstep(.34, .5, fbm(p * 2.6 + 5.) + (h - .5) * .12);
        c = mix(c, vec3(.56, .33, .06) * (.7 + .4 * vn(p * 7.)), smoothstep(.09, .07, abs(z - b.y - .42)) * worn * .85); } }
    else if (uStyle == 2) { c = mix(vec3(.050, .068, .088), vec3(.095, .118, .140), h * .6 + .4 * fbm(p * 1.3));
      float fern = fbm(p * 2.2 + 3. * vec2(fbm(p * 1.1), fbm(p * 1.1 + 5.))), ridge = 1. - abs(fern * 2. - 1.);
      float rime = smoothstep(.5, .95, ridge * .7 + heap * .4 + .5 * exp(-max(d, 0.) * 1.5) + .16 * vn(p * 1.4)); c = mix(c, vec3(.42, .54, .62) * (.7 + .5 * vn(p * 17.)), rime * .78 * (1. - wet));
      c = mix(c, vec3(.022, .045, .066), wet * .8); }
    else { c = mix(vec3(.052, .056, .044), vec3(.125, .118, .088), h); c *= .7 + .6 * fbm(p * 2.7 + id);
      float moss = smoothstep(.48, .66, fbm(p * 1.1 + 21.) + (1. - tile) * .12); c = mix(c, vec3(.030, .068, .022) * (.6 + vn(p * 13.)), moss * .75); c = mix(c, vec3(.020, .034, .022), smoothstep(-3.4, -5.8, p.y) * .6); }
    c = mix(c, c * .55, smoothstep(.16, .0, e) * .55 * vn(p * 5. + 2.));
    c = mix(c, c * .12, cr * .9);
    c = mix((uStyle == 0 ? vec3(.05, .047, .038) : vec3(.016, .017, .017)) * (.7 + .6 * vn(p * 8.)), c, tile);
    float ao = 1. - .66 * exp(-max(d, 0.) * 1.9);
    c *= ao * mix(1., .62, wet);
    float rough = mix(mix(.85, mix(.24, .46, fbm(p * 3.1)) + (uStyle == 0 ? 0. : .16), tile), uStyle == 2 ? .06 : .035, wet); rough = mix(rough, .7, cr * (1. - wet) * .7);
    float E = .011, x0 = height(p - vec2(E, 0)), x1 = height(p + vec2(E, 0)), z0 = height(p - vec2(0, E)), z1 = height(p + vec2(0, E));
    vec2 n = vec2(x0 - x1, z0 - z1) * .62 * (1. - wet * .93);
    n += (vec2(vn(p * 2.6), vn(p * 2.6 + 40.)) - .5) * .035;
    if (uStyle == 1) for (int i = 0; i < 2; i++) { vec4 b = uBelt[i]; float z = abs(p.y - b.x) - b.y, lip = smoothstep(.17, .155, abs(z - .02));      // the steel frame round a belt
      c = mix(c, vec3(.20, .215, .225) * (.7 + .4 * vn(p * vec2(3., 40.))) * (1. - .8 * smoothstep(.05, .03, length(vec2(fract(p.x * .8) - .5, (z - .06) * .8)))), lip); rough = mix(rough, .36, lip); n = mix(n, vec2(0., sign(p.y - b.x) * (smoothstep(.13, .16, z) - smoothstep(-.10, -.13, z)) * .4), lip); wet *= 1. - lip; }
    if (uStyle > 0 && p.x < uRegion.x + 1.1) { c = vec3(.05, .055, .058); rough = .5; wet = 0.; }
    gl_FragColor = uPart < .5 ? vec4(sqrt(c), wet) : vec4(n * .5 + .5, rough, 1.);
  }`;

const GRADE = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uHurt: { value: 0 }, uDim: { value: 0 }, uAspect: { value: 1.6 }, uMood: { value: 0 }, uPixel: { value: new THREE.Vector2(0.001, 0.001) }, uBlur: { value: 1 }, uFar: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: /* glsl */`
    varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uTime, uHurt, uDim, uAspect, uMood, uBlur, uFar; uniform vec2 uPixel;
    vec3 aces(vec3 v){ const mat3 A = mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777), B = mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
      v = A * v; v = (v * (v + .0245786) - .000090537) / (v * (.983729 * v + .4329510) + .238081); return clamp(B * v, 0., 1.); }
    void main(){
      vec2 q = vUv - .5; float r = dot(q * vec2(mix(1., uAspect, .35), 1.), q * vec2(mix(1., uAspect, .35), 1.));
      vec2 off = q * (.0010 + uHurt * .0035) * smoothstep(.02, .3, r);
      vec3 c = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
      // Everything is mouse-sized, so the lens is close: the near and far edges fall out of focus.
      float soft = (smoothstep(.27, .52, q.y) * 1.25 * uFar + smoothstep(.30, .52, -q.y)) * uBlur;
      if (soft > .02) { vec3 s = min(c, vec3(5.)); float w = 1.; for (int i = 0; i < 14; i++) { float a = float(i) * 2.39996, d = sqrt((float(i) + .5) / 14.); vec3 k = min(texture2D(tDiffuse, vUv + vec2(cos(a), sin(a)) * d * soft * 7.5 * uPixel).rgb, vec3(5.)); float g = 1. + dot(k, vec3(.25)); s += k * g; w += g; } c = s / w; }
      c *= mix(1.32, .62, uDim);
      c *= mix(1., smoothstep(.5 - .09 * uMood, .05 - .03 * uMood, r), .7 + .14 * uMood);
      c = aces(c);
      float l = dot(c, vec3(.2126, .7152, .0722));
      c = mix(vec3(l), c, 1.2 - .06 * uMood);
      c = mix(c, c * c * (3. - 2. * c), .16);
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
    this.haze();
    this.compose();
    this.resize();
    this.warm();
    this.times = [];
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
    const s = this.game.scene, m = this.game.market;
    this.sky = new THREE.HemisphereLight('#5f93b0', '#1c211d', 0.38); s.add(this.sky);
    this.back = new THREE.DirectionalLight('#8cbfdc', 0.55); s.add(this.back, this.back.target);
    const lamp = (angle, size) => {
      const l = new THREE.SpotLight('#ffffff', 0, 40, angle, 0.75, 2);
      l.castShadow = true; l.shadow.mapSize.setScalar(size); l.shadow.bias = -0.0004; l.shadow.normalBias = 0.025; l.shadow.radius = 3; l.shadow.camera.near = 1; l.shadow.camera.far = 24;
      s.add(l, l.target);
      return l;
    };
    this.key = lamp(0.41, this.small ? 1024 : 2048);
    this.key.map = skylight();
    this.sides = m.rooms[0].lamps.map((_, i) => lamp(i === 2 ? 0.62 : 0.82, this.small ? 512 : 1024));
    this.muzzle = new THREE.PointLight('#ff8a2e', 0, 9, 1.6); s.add(this.muzzle);
    this.fill = new THREE.PointLight('#dbe9ff', 6.5, 6.5, 1.4); s.add(this.fill);
    this.maw = new THREE.PointLight('#ff2a1c', 0, 9, 1.5); s.add(this.maw);
    // What shines in through a doorway once its shutter goes up
    this.way = new THREE.SpotLight('#ffb765', 0, 22, 0.52, 0.55, 1.4); s.add(this.way, this.way.target);

    // Faint beams in the damp air under the hanging lamps
    this.beams = m.rooms.flatMap((room) => room.lamps.map((q, i) => {
      const h = q.y - 0.2, u = { uOn: { value: 0 }, uTint: { value: new THREE.Color(RIGS[room.index].lamp) }, uTime: { value: 0 } };
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: u,
        vertexShader: 'varying vec3 vN, vV, vP; varying float vH; void main(){ vH = uv.y; vec4 w = modelMatrix * vec4(position, 1.), p = viewMatrix * w; vP = w.xyz; vN = normalMatrix * normal; vV = -p.xyz; gl_Position = projectionMatrix * p; }',
        fragmentShader: `varying vec3 vN, vV, vP; varying float vH; uniform float uOn, uTime; uniform vec3 uTint;
          void main(){ float f = abs(dot(normalize(vN), normalize(vV))); vec3 q = vP * vec3(1.1, .7, 1.1) + vec3(uTime * .11, -uTime * .16, uTime * .07);
            float n = .5 + .25 * (sin(q.x + 1.7 * sin(q.z * 1.3)) + sin(q.y * 2.1 + 1.3 * sin(q.x * 1.7 + q.z)));
            gl_FragColor = vec4(uTint * pow(f, 2.2) * vH * vH * .12 * (.55 + .8 * n) * uOn, 1.); }`,
      });
      const b = mesh(new THREE.CylinderGeometry(0.85, 3.4, h, 40, 1, true), mat, 'lamp-beam', false);
      b.receiveShadow = false; b.position.set(q.x, h / 2 + 0.05, q.z); room.group.add(b);
      return { u, room: room.index, i, lamp: q };
    }));
  }

  /** Two thin sheets of cold air that lie over the floor and thicken round the ice. */
  haze() {
    this.mists = ROOMS.map((r, i) => {
      const u = { uTime: { value: 0 }, uOn: { value: 0 }, uTint: { value: new THREE.Color(RIGS[i].mist) }, uThick: { value: RIGS[i].fog }, uFlash: { value: new THREE.Vector3() }, uHeap: { value: Array.from({ length: 8 }, (_, k) => { const h = heapsIn(i)[k]; return h ? new THREE.Vector3(h.x, h.z, h.r) : new THREE.Vector3(1e3, 1e3, 0.1); }) } };
      const m = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, uniforms: u,
        vertexShader: 'varying vec3 vP; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `varying vec3 vP; uniform float uTime, uOn, uThick; uniform vec3 uTint, uFlash, uHeap[8];
          float h1(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
          float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h1(i), h1(i+vec2(1,0)), f.x), mix(h1(i+vec2(0,1)), h1(i+vec2(1,1)), f.x), f.y); }
          void main(){ vec2 p = vP.xz; float t = uTime * .16, s = vP.y * 7.; vec2 w = vec2(vn(p * .45 + t), vn(p * .45 - t + 7.)) * 2.4;
            float n = vn(p * .55 + w + s) * .6 + vn(p * 1.5 - w * .7 + t * 1.4 + s) * .4, near = 0.;
            for (int i = 0; i < 8; i++) near = max(near, 1. - smoothstep(uHeap[i].z * .6, uHeap[i].z * 2.9, distance(p, uHeap[i].xy)));
            float a = smoothstep(.36, .82, n) * uThick * (1. + near * 2.4), f = uFlash.z * exp(-distance(p, uFlash.xy) * .9);
            gl_FragColor = vec4(uTint * (.05 + .34 * uOn) + vec3(1., .45, .12) * f * .6, a); }`,
      });
      const g = new THREE.PlaneGeometry(38, 20).rotateX(-Math.PI / 2), layers = [0.16, 0.42].map((y) => { const o = mesh(g, m, 'mist', false); o.receiveShadow = false; o.position.set(r.mid, y, -0.6); this.game.market.rooms[i].group.add(o); return o; });
      return { u, layers };
    });
  }

  /** Draws a room's floor into one of the two sets of pictures. */
  bake(room, slot) {
    const r = this.renderer, S = SHEETS[room], solids = this.game.market.solids.filter((b) => b.kind !== 'drain' && !b.block && !b.door && !b.rail && b.x > S.x - 2 && b.x < S.x + S.w + 2), pit = room === LAST;
    const pad = (n, f) => Array.from({ length: n }, (_, i) => f(i)), heaps = heapsIn(room), u = this.baker.uniforms;
    u.uRegion.value.set(S.x, S.z, S.w, S.d); u.uStyle.value = room; u.uCount.value = Math.min(BOXES, solids.length);
    u.uBox.value = pad(BOXES, (i) => (solids[i] ? new THREE.Vector4(solids[i].x, solids[i].z, solids[i].hw, solids[i].hd) : new THREE.Vector4(1e3, 1e3, 0, 0)));
    u.uRot.value = pad(BOXES, (i) => (solids[i] ? new THREE.Vector2(solids[i].c, solids[i].s) : new THREE.Vector2(1, 0)));
    u.uHeap.value = pad(8, (i) => (heaps[i] ? new THREE.Vector3(heaps[i].x, heaps[i].z, heaps[i].r) : new THREE.Vector3(1e3, 1e3, 0.1)));
    if (pit) u.uPit.value.set(PIT.x, (PIT.z0 + PIT.z1) / 2, PIT.w / 2 + 0.55, (PIT.z1 - PIT.z0) / 2 + 0.55);
    slot.targets.forEach((t, part) => { u.uPart.value = part; r.setRenderTarget(t); r.render(this.bakeScene, this.bakeCamera); });
    r.setRenderTarget(null);
    slot.room = room; slot.region.value.set(S.x, S.z, S.w, S.d); slot.belts.value = room === 1 ? 1 : 0;
  }

  floor() {
    this.baker = new THREE.ShaderMaterial({
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: BAKE,
      uniforms: { uRegion: { value: new THREE.Vector4() }, uStyle: { value: 0 }, uBox: { value: [] }, uRot: { value: [] }, uCount: { value: 0 }, uHeap: { value: [] }, uPart: { value: 0 }, uPit: { value: new THREE.Vector4(1e3, 1e3, 1, 1) }, uBelt: { value: BELTS.map((b) => new THREE.Vector4((b.z0 + b.z1) / 2, (b.z1 - b.z0) / 2, b.v, 0)) } },
    });
    this.bakeScene = new THREE.Scene(); this.bakeScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.baker));
    this.bakeCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.mirror = new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    this.mirrorCamera = new THREE.PerspectiveCamera();
    this.mirrorMatrix = new THREE.Matrix4();
    // Things that change from moment to moment: contact shade under bodies, coloured light from whatever glows, ripples.
    const [D, G, R] = this.count = this.small ? [12, 6, 4] : [26, 14, 8], vec = (n) => Array.from({ length: n }, () => new THREE.Vector4(1e3, 1e3, 0.01, 0));
    this.live = { uDisc: { value: vec(D) }, uGlow: { value: vec(G) }, uHue: { value: Array.from({ length: G }, () => new THREE.Vector3()) }, uRing: { value: vec(R) }, uBeltTime: { value: 0 } };
    const W = this.small ? 2048 : 4096, H = Math.round((W * 22.5) / 36);
    this.slots = [0, 1].map(() => {
      const targets = [0, 1].map(() => new THREE.WebGLRenderTarget(W, H, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, anisotropy: this.small ? 4 : 12 }));
      const slot = { targets, room: -1, region: { value: new THREE.Vector4() }, belts: { value: 0 } }, m = slot.skin = new THREE.MeshStandardMaterial({ roughness: 0.4, envMapIntensity: 0.8 });
      m.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, this.live, { tA: { value: targets[0].texture }, tB: { value: targets[1].texture }, tMirror: { value: this.mirror.texture }, uMirror: { value: this.mirrorMatrix }, uRegion: slot.region, uBelts: slot.belts });
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFloor; varying vec4 vMirror; uniform mat4 uMirror;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFloor = (modelMatrix * vec4(position, 1.)).xyz; vMirror = uMirror * vec4(vFloor, 1.);');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
          varying vec3 vFloor; varying vec4 vMirror; uniform sampler2D tA, tB, tMirror; uniform vec4 uRegion, uDisc[${D}], uGlow[${G}], uRing[${R}]; uniform vec3 uHue[${G}]; uniform float uBelts, uBeltTime; vec4 fa, fb; vec2 fn; vec3 shine;`)
          .replace('#include <map_fragment>', `vec2 fp = vFloor.xz, fuv = (fp - uRegion.xy) / uRegion.zw;
            fa = texture2D(tA, fuv); fb = texture2D(tB, fuv); fn = fb.xy * 2. - 1.; vec3 fc = fa.rgb * fa.rgb;
            if (uBelts > .5) {
              ${BELTS.map((b) => `if (fp.y > ${b.z0.toFixed(2)} && fp.y < ${b.z1.toFixed(2)}) { float u = fp.x - ${b.v.toFixed(2)} * uBeltTime, r = fract(u / .42), w = fwidth(u / .42) + .02, up = smoothstep(.0, w, r) - smoothstep(.36, .36 + w, r), z = fp.y - ${((b.z0 + b.z1) / 2).toFixed(2)}, y = fract((u ${b.v > 0 ? '+' : '-'} abs(z) * .9) / 5.04) * 5.04;
                fc = mix(vec3(.020, .021, .023), vec3(.046, .047, .050), up); fc = mix(fc, vec3(.44, .36, .20), smoothstep(.03, .0, abs(y - 1.) - .13) * smoothstep(.86, .82, abs(z)) * (.45 + .4 * up)); fc *= .6 + .4 * smoothstep(0., .22, ${((b.z1 - b.z0) / 2).toFixed(2)} - abs(z));
                fn = vec2((smoothstep(.0, .06, r) * smoothstep(.12, .06, r) - smoothstep(.30, .36, r) * smoothstep(.42, .36, r)) * -.5, 0.); fb.z = .58; fa.a = 0.; }`).join('\n')}
            }
            float ao = 1.; for (int i = 0; i < ${D}; i++) { vec4 d = uDisc[i]; float l = distance(fp, d.xy) / d.z; if (l < 1.9) ao *= 1. - d.w * smoothstep(1.9, .35, l); }
            for (int i = 0; i < ${R}; i++) { vec4 q = uRing[i]; vec2 v = fp - q.xy; float l = length(v) + 1e-3, o = l - q.z * 2.1; if (abs(o) < .5) fn += v / l * sin(o * 24.) * exp(-o * o * 26.) * q.w * fa.a * .55; }
            shine = vec3(0.); for (int i = 0; i < ${G}; i++) { vec4 g = uGlow[i]; float l = distance(fp, g.xy) / g.z; if (l < 1.) { float k = 1. - l * l; shine += uHue[i] * (g.w * k * k); } }
            diffuseColor.rgb = fc * ao;`)
          .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = fb.z;')
          .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(fn.x, 1., fn.y, 0.)).xyz);')
          .replace('#include <opaque_fragment>', `{ vec2 muv = vMirror.xy / vMirror.w + fn * .05; float lod = mix(4.6, .6, fa.a);
              vec3 ref = min(textureLod(tMirror, muv, lod).rgb, vec3(6.));
              float fr = mix(.12, .46, fa.a) * (1. - smoothstep(.5, .9, fb.z));
              outgoingLight = min(outgoingLight, vec3(1.35)) * (1. - fr * .5) + ref * fr + shine * (fc * 2.2 + .035 + .06 * fa.a) * ao; }
            #include <opaque_fragment>`);
      };
      return slot;
    });
    this.grounds = ROOMS.map((_, i) => { const g = mesh(floorGeometry(i), this.slots[i % 2].skin, 'floor', false); this.game.scene.add(g); return g; });
    this.bake(0, this.slots[0]);
  }

  /** Builds every creature and shader once, so that nothing stutters when it first turns up. */
  warm() {
    const g = this.game, r = this.renderer, zoo = g.zoo();
    this.camera.position.set(0, 14, 10); this.camera.lookAt(0, 0, 0);
    for (const b of g.market.rooms) b.was = b.group.visible, b.group.visible = true;
    r.setRenderTarget(this.composer.renderTarget1); r.compile(g.scene, this.camera); r.setRenderTarget(null);
    for (const b of g.market.rooms) b.group.visible = b.was;
    for (const f of zoo) f.unmount();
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
    const hide = [...this.grounds, ...this.mists.flatMap((q) => q.layers)], was = hide.map((o) => o.visible);
    hide.forEach((o) => { o.visible = false; });
    r.setRenderTarget(this.mirror); r.clear(); r.render(this.game.scene, v); r.setRenderTarget(null);
    hide.forEach((o, i) => { o.visible = was[i]; });
  }

  compose() {
    const t = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: this.small ? 2 : 4 });
    this.composer = new EffectComposer(this.renderer, t);
    this.composer.addPass(new RenderPass(this.game.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.26, 0.55, 1.15);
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
    this.grade.uniforms.uAspect.value = a; this.grade.uniforms.uPixel.value.set(this.ratio * 0.5 / (w * this.ratio) * (h / 450), this.ratio * 0.5 / (h * this.ratio) * (h / 450));
  }

  /** Lowers the drawing resolution on machines that cannot keep up. */
  pace(ms) {
    if (ms > 200 || document.hidden || (this.seen = (this.seen ?? 0) + 1) < 60) return;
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

  /** How bright lamp `i` of the room is, `t` seconds after somebody walked in: it stutters, then catches. */
  spark(t, i, flick) {
    const u = t - LAMPS[i];
    if (u < 0) return 0;
    if (u < 0.42) return Math.sin(u * 61 + i * 2) > 0.1 ? 0.35 + u : 0.04;
    if (!flick || i === 3) return 1;
    // Bad wiring: now and then one of them gives up for a moment.
    const n = noise3(t * 0.55 + i * 9, i * 3.7, 1);
    return n > 0.74 && Math.sin(t * 47 + i) > -0.2 ? 1 - 0.85 * flick : 1;
  }

  update(dt) {
    const g = this.game, m = g.market, p = g.player, f = this.focus, k = damp(4.2, dt), lead = g.over ? 0 : 0.7;
    const wide = clamp((this.camera.aspect - 0.6) / 1.1), zone = m.zone, rig = RIGS[zone], mid = ROOMS[zone].mid, lx = p.pos.x - mid;
    // Follows inside a room, and slides across to the next one through the doorway.
    const at = (room) => { const c = ROOMS[room].mid; return c + clamp((p.pos.x - c) * lerp(0.95, 0.72, wide) + Math.sin(p.aim) * lead, -8.5, 8.5); };
    let tx = at(zone);
    if (lx > 12 && zone < LAST) tx = lerp(tx, at(zone + 1), smooth(12, 25, lx)); else if (lx < -12 && zone > 0) tx = lerp(at(zone - 1), tx, smooth(12, 25, lx + 37));
    const lair = this.lair = lerp(this.lair ?? 0, g.boss ? 1 : 0, damp(1.4, dt));
    let tz = clamp(p.pos.z * lerp(0.68, 0.42, lair) - 1.1 + Math.cos(p.aim) * lead * (1 - lair * 0.6) - lair * 2.5, -5 - lair, 4);
    const end = g.over && g.boardFly ? g.boardFly.spot : null;
    if (end) { tx = (p.pos.x + end.x) / 2; tz = (p.pos.z + end.z) / 2 - 0.4; }      // the mouse and the paddle, side by side
    if (Math.abs(f.x - tx) > 30) { f.x = tx; f.z = tz; }
    f.x = lerp(f.x, tx, k); f.z = lerp(f.z, tz, k);
    this.near = lerp(this.near ?? 1, g.over ? 0.72 : 1 + lair * 0.24, damp(1.6, dt));
    const D = this.distance * this.near, sh = this.calm ? 0 : g.trauma * g.trauma, t = g.time * 41;
    const ox = sh * 0.55 * Math.sin(t * 1.1), oy = sh * 0.45 * Math.sin(t * 1.37 + 2), oz = sh * 0.4 * Math.sin(t * 0.93 + 4);
    const pitch = PITCH - lair * 0.2, up = 0.35 + lair * 0.75;
    this.camera.position.set(f.x + ox, Math.sin(pitch) * D + oy, f.z + Math.cos(pitch) * D + oz);
    this.camera.lookAt(f.x + ox * 0.6, up, f.z + oz * 0.6);

    this.muzzle.intensity = g.flash * [10, 15, 20, 22][zone] * (this.calm ? 0.4 : 1);      // softer on pale tiles, where every shot would light up the floor this.muzzle.position.set(g.hero.muzzle.x + Math.sin(p.aim) * 0.3, 1.1, g.hero.muzzle.z + Math.cos(p.aim) * 0.3);
    this.fill.position.set(p.pos.x, 3.2, p.pos.z + 1.6); this.fill.intensity = rig.fill;
    // At the end one lamp stays on, over the paddle and the mouse.
    this.dim = lerp(this.dim ?? 0, g.over && !g.won ? 1 : 0, damp(g.over ? 1.4 : 5, dt));
    const boss = g.boss, anger = boss ? boss.dim * (0.55 + 0.25 * Math.sin(g.time * 13) * Math.sin(g.time * 31)) : 0, leave = zone < LAST ? 1 - smooth(14.5, 18.2, lx) : 1, day = this.day = lerp(this.day ?? 0, g.won ? 1 : 0, damp(0.8, dt));
    const on = [0, 1, 2, 3].map((i) => this.spark(g.lampT, i, rig.flick) * leave * (1 - anger * 0.7));
    this.key.color.set(rig.key).lerp(DAY, day); this.key.intensity = lerp(rig.power * on[3] * lerp(1, 0.75, this.dim), 560, day);
    if (m.faceTex) m.faceSkin.color.setScalar(1 - 0.55 * day);
    this.key.angle = lerp(0.41, 0.22, this.dim); this.key.position.set(mid - 4.6, 14, -2.4);
    this.key.target.position.set(lerp(mid, end ? (p.pos.x + end.x) / 2 : p.pos.x, this.dim), 0, lerp(0.3, end ? (p.pos.z + end.z) / 2 : p.pos.z, this.dim));
    this.sides.forEach((l, i) => { const q = m.rooms[zone].lamps[i]; l.color.set(rig.lamp).lerp(DAY, day); l.intensity = rig.side[i] * on[i] * (1 - this.dim * 0.8); l.position.set(q.x, q.y + 0.1, q.z); l.target.position.set(q.x + Math.sin(q.g.rotation.z) * 6, 0, q.z + 0.2); });
    this.sky.intensity = rig.sky * lerp(0.7, 1, on[3]) + day * 2.6; this.sky.color.set('#5f93b0').lerp(DAY, day * 0.8);
    this.back.color.set(rig.hue); this.back.color.lerp(DAY, day); this.back.intensity = rig.back * lerp(0.75, 1, on[3]) * (1 + day * 1.5); this.back.position.set(mid - 5, 7, -11); this.back.target.position.set(mid, 0, 0);
    this.maw.intensity = boss ? boss.shine * 34 : 0; if (boss) this.maw.position.set(boss.pos.x, 1.5 + boss.y, -7.4);
    const door = m.doors[zone * 2], next = zone < LAST && door.open > 0 && g.wayOut ? door.open : 0;
    this.way.intensity = next * 210 * (0.94 + 0.06 * Math.sin(g.time * 17)); this.way.color.set(RIGS[Math.min(zone + 1, LAST)].lamp); this.way.position.set(mid + 20, 2.9, 1.7); this.way.target.position.set(mid + 7, 0, 1.7); this.way.angle = 0.52;
    // The last room has no way out, so the same lamp picks the Landlord's face out of the dark.
    if (boss) { const seen = smooth(-5, -1, boss.y) * lair; this.way.intensity = 330 * seen * (1 - anger * 0.5); this.way.color.set('#ffd9ae'); this.way.angle = 0.5; this.way.position.set(mid - 6.5, 9, 2.5); this.way.target.position.set(mid, 1.4 + boss.y, -7); }
    for (const b of this.beams) {
      const v = b.room === zone ? on[b.i] : b.room < zone ? 0.5 : 0; b.u.uOn.value = v; b.u.uTime.value = g.time;
      b.lamp.lit.bulb.color.setRGB(9 * v + 0.05, 7.4 * v + 0.05, 5.2 * v + 0.05).multiply(b.tint ??= new THREE.Color(RIGS[b.room].lamp).lerp(new THREE.Color('#ffffff'), 0.35)); b.lamp.lit.inside.emissiveIntensity = 1.1 * v;
    }
    this.mists.forEach((q, i) => { q.u.uTime.value = g.time; q.u.uOn.value = i === zone ? (on[0] + on[1] + on[3]) / 3 : 0.1; q.u.uFlash.value.set(this.muzzle.position.x, this.muzzle.position.z, g.flash); });
    m.rooms.forEach((r, i) => { this.grounds[i].visible = r.group.visible; if (r.group.visible && this.slots[i % 2].room !== i) this.bake(i, this.slots[i % 2]); });
    m.stare.value.copy(p.pos); m.awake.value = lerp(m.awake.value, zone === 2 ? 0.55 + 0.45 * noise3(g.time * 0.4, 2, 3) : 0, damp(2, dt));
    for (const [i, n] of m.needles.entries()) n.n.rotation.z = n.a + Math.sin(g.time * (1.3 + i * 0.4) + n.t) * 0.12 + Math.sin(g.time * 23 + n.t) * 0.02;
    for (const q of m.pips) q.m.color.copy(q.base).multiplyScalar(Math.sin(g.time * 2.2 + q.t) > 0 ? 3 : 0.25);
    this.touch(g);
    const u = this.grade.uniforms; u.uTime.value = g.time; u.uHurt.value = this.calm ? p.hurt * 0.3 : p.hurt; u.uDim.value = this.dim * 0.35;
    u.uFar.value = 1 - lair;
    u.uMood.value = lerp(u.uMood.value, rig.mood * (1 - day), damp(1, dt)); this.live.uBeltTime.value = g.time;
  }

  /** Tells the floor what stands on it, what glows over it, and where it ripples. */
  touch(g) {
    const [D, G, R] = this.count, L = this.live; let n = 0, k = 0;
    for (const m of g.movers ?? []) { if (n >= D) break; const h = clamp(1 - m.y * 0.8); if (h > 0.02) L.uDisc.value[n++].set(m.x, m.z, Math.max(m.r, 0.12) * (1 + m.y * 0.3), 0.62 * h); }
    for (; n < D; n++) L.uDisc.value[n].set(1e3, 1e3, 0.01, 0);
    const glow = (x, z, r, a, hue) => { if (k < G) { L.uGlow.value[k].set(x, z, r, a); L.uHue.value[k++].copy(hue); } };
    if (g.yarn) glow(g.yarn.x, g.yarn.z, 1.6, 0.8, HUES.wool);
    for (const s of g.shots) glow(s.x, s.z, 2.1, 1.5, HUES.fire);
    for (const f of g.foes) if (!f.gone && f.y > -1) { if (f.kind === 'bouncer') glow(f.pos.x - Math.sin(f.yaw) * 0.6, f.pos.z - Math.cos(f.yaw) * 0.6, 1.7, 0.8, HUES.lime); else if (f.kind === 'stack') glow(f.pos.x, f.pos.z, 1.5, 0.35, HUES.lime); else if (f.kind === 'peeker') glow(f.pos.x + Math.sin(f.yaw) * 0.7, f.pos.z + Math.cos(f.yaw) * 0.7, 1.2, 0.4 * (1 - f.cover), HUES.lime); else if (f.kind === 'boss') for (const h of f.hands) { if (h.mode === 'hover' || h.mode === 'lift' || h.mode === 'aim') glow(h.at.x, h.at.z, 2.3, 0.9 + 0.4 * Math.sin(g.time * 30), HUES.alarm); else glow(h.at.x, h.at.z, 1.9, 0.5, HUES.lime); } }
    for (const b of g.pearls) glow(b.x, b.z, 0.9, 0.6, HUES.pearl);
    for (; k < G; k++) L.uGlow.value[k].set(1e3, 1e3, 0.01, 0);
    for (let i = 0; i < R; i++) { const q = g.rings[g.rings.length - 1 - i], r = L.uRing.value[i]; if (q && q.t > 0) r.set(q.x, q.z, q.t, q.a * (1 - q.t / 1.5)); else r.set(1e3, 1e3, 0, 0); }
  }

  draw() {
    this.renderer.shadowMap.needsUpdate = true;
    this.reflect();
    this.composer.render();
  }
}

const DAY = new THREE.Color('#ffdba4'), hue = (x) => { const c = new THREE.Color(x); return new THREE.Vector3(c.r, c.g, c.b); };
const HUES = { wool: hue('#4fd8e0'), fire: hue('#ff7a22'), lime: hue('#a8f02a'), pearl: hue('#ffb3c8'), alarm: hue('#ff2414') };

/** The main lamp shines through a dirty skylight, so its pool of light has the shadow of the glazing bars in it. */
function skylight() {
  const S = 256, d = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S, a = (u * 4 + 0.15) % 1, b = (v * 3 + 0.3) % 1, bar = Math.min(smooth(0.03, 0.12, Math.min(a, 1 - a)), smooth(0.025, 0.1, Math.min(b, 1 - b)));
    const pane = 0.8 + 0.2 * noise3(Math.floor(u * 4 + 0.15) * 3.3, Math.floor(v * 3 + 0.3) * 5.1, 1), dirt = 0.82 + 0.18 * noise3(u * 14, v * 14, 4);
    const c = Math.round(255 * clamp(lerp(0.5, 1, bar) * pane * dirt)); d.set([c, c, c, 255], (y * S + x) * 4);
  }
  const t = new THREE.DataTexture(d, S, S);
  t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}
