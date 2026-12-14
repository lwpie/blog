/* Renderer, HDR pipeline, camera, moods, cinematic tour and UI wiring. */
(function () {
'use strict';
if (!window.THREE) return;
const T = THREE, PB = window.PB, G = PB.glsl;
const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));
const Q = new URLSearchParams(location.search);
const canvas = $('#gl');
const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
const val = (x) => ({ value: x });
const clamp = (x, a, b) => Math.min(Math.max(x, a), b);
const smooth = (t) => t * t * (3 - 2 * t);

function fail() { document.body.classList.add('nogl'); }
let renderer;
try {
  renderer = new T.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
} catch (e) { fail(); return; }
if (!renderer.capabilities.isWebGL2) { fail(); return; }
renderer.setPixelRatio(1);
renderer.info.autoReset = false;
const HDR = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
const TEX = HDR ? T.HalfFloatType : T.UnsignedByteType;
const MSAA = renderer.capabilities.maxSamples >= 4 ? 4 : 0;

/* ------------------------------------------------------------------ moods */
const MOODS = {
  eclipse: {
    accent: '#f2c57c', ink: '#1b1205',
    key: [1.0, 0.82, 0.58], fill: [0.55, 0.70, 1.0], rim: [1.0, 0.60, 0.28], ring: [1.0, 0.42, 0.10], hot: [1.0, 0.90, 0.70],
    dome: [0.36, 0.33, 0.30], floor: [1.0, 0.70, 0.34], bgLow: [0.016, 0.010, 0.006], bgHigh: [0.004, 0.004, 0.009],
    plat: [0.90, 0.89, 0.87], gold: [1.0, 0.76, 0.33], goldDeep: [0.92, 0.50, 0.20], copper: [0.98, 0.58, 0.38], irid: 0.0,
    gem: [1.0, 1.0, 1.0], eye: [1.0, 0.10, 0.14], glint: [1.0, 0.95, 0.85], dust: [1.0, 0.82, 0.55], streak: [1.0, 0.75, 0.45], grade: [1.03, 1.0, 0.96]
  },
  polar: {
    accent: '#9bdcff', ink: '#04131d',
    key: [0.70, 0.90, 1.0], fill: [0.50, 1.0, 0.86], rim: [0.45, 0.62, 1.0], ring: [0.10, 0.52, 1.0], hot: [0.82, 0.96, 1.0],
    dome: [0.28, 0.34, 0.42], floor: [0.40, 0.82, 1.0], bgLow: [0.004, 0.010, 0.018], bgHigh: [0.003, 0.004, 0.012],
    plat: [0.88, 0.91, 0.95], gold: [0.86, 0.93, 0.98], goldDeep: [0.34, 0.62, 0.95], copper: [0.62, 0.80, 0.98], irid: 0.55,
    gem: [0.92, 0.98, 1.0], eye: [0.15, 0.55, 1.0], glint: [0.85, 0.95, 1.0], dust: [0.6, 0.85, 1.0], streak: [0.4, 0.7, 1.0], grade: [0.97, 1.0, 1.04]
  },
  dusk: {
    accent: '#ff9db6', ink: '#1d0710',
    key: [1.0, 0.72, 0.78], fill: [0.72, 0.60, 1.0], rim: [1.0, 0.42, 0.58], ring: [1.0, 0.20, 0.40], hot: [1.0, 0.86, 0.90],
    dome: [0.36, 0.30, 0.36], floor: [1.0, 0.48, 0.66], bgLow: [0.016, 0.006, 0.012], bgHigh: [0.006, 0.003, 0.010],
    plat: [0.93, 0.89, 0.90], gold: [1.0, 0.66, 0.56], goldDeep: [0.80, 0.30, 0.42], copper: [0.95, 0.45, 0.55], irid: 0.25,
    gem: [1.0, 0.96, 0.98], eye: [0.55, 0.25, 1.0], glint: [1.0, 0.9, 0.95], dust: [1.0, 0.7, 0.8], streak: [1.0, 0.5, 0.7], grade: [1.03, 0.98, 1.0]
  }
};
const MAP = { key: 'uKeyCol', fill: 'uFillCol', rim: 'uRimCol', ring: 'uRingCol', hot: 'uRingHot', dome: 'uDomeCol', floor: 'uFloorCol', bgLow: 'uBgLow', bgHigh: 'uBgHigh',
  plat: 'uPlat', gold: 'uGold', goldDeep: 'uGoldDeep', copper: 'uCopper', gem: 'uGemTint', eye: 'uEyeTint', glint: 'uGlintCol', dust: 'uDustCol' };

const U = {
  uTime: val(0), uMirror: val(1), uStudio: val(1), uRingPow: val(1), uIrid: val(0), uFlutter: val(1), uTransmit: val(1),
  uScene: val(null), uReflTex: val(null), uReflBlur: val(null), uResInv: val(new T.Vector2(1, 1)), uPx: val(800)
};
for (const k in MAP) U[MAP[k]] = val(new T.Color());

/* ------------------------------------------------------------------ scene */
const scene = new T.Scene();
const model = PB.buildModel(U);
scene.add(model.world);
const shared = () => Object.assign({}, U);
const ADD = { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, depthWrite: false, transparent: true };

const sky = new T.Mesh(new T.SphereGeometry(60, 32, 16), new T.ShaderMaterial({
  uniforms: shared(), vertexShader: G.common + G.posVert, fragmentShader: G.common + G.skyFrag, side: T.BackSide, depthWrite: false, depthTest: false
}));
sky.renderOrder = -10; sky.frustumCulled = false;
model.world.add(sky);

const eclipse = new T.Mesh(new T.PlaneGeometry(6, 6), new T.ShaderMaterial(Object.assign({
  uniforms: shared(), vertexShader: G.common + G.posVert, fragmentShader: G.common + G.eclipseFrag, side: T.DoubleSide
}, ADD)));
eclipse.position.fromArray(PB.ring.c);
eclipse.rotation.y = PB.ring.az;
eclipse.renderOrder = 2; eclipse.frustumCulled = false;
model.world.add(eclipse);

const dust = (() => {
  const n = 800, rnd = PB.geo.rng(7);
  const pos = new Float32Array(n * 3), r4 = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = (rnd() - 0.5) * 8; pos[i * 3 + 1] = 0.03 + rnd() * 3.2; pos[i * 3 + 2] = (rnd() - 0.5) * 6.4;
    for (let k = 0; k < 4; k++) r4[i * 4 + k] = rnd();
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(pos, 3));
  g.setAttribute('aRnd', new T.BufferAttribute(r4, 4));
  const p = new T.Points(g, new T.ShaderMaterial(Object.assign({ uniforms: shared(), vertexShader: G.common + G.dustVert, fragmentShader: G.common + G.dustFrag }, ADD)));
  p.frustumCulled = false; p.renderOrder = 4;
  model.world.add(p);
  return p;
})();

const floor = new T.Mesh(new T.CircleGeometry(8, 96), new T.ShaderMaterial({
  uniforms: shared(), vertexShader: G.common + G.posVert, fragmentShader: G.common + G.floorFrag, transparent: true
}));
floor.rotation.x = -Math.PI / 2;
floor.renderOrder = 1; floor.frustumCulled = false;
scene.add(floor);

/* ------------------------------------------------------------- post chain */
const postScene = new T.Scene(), postCam = new T.Camera();
const tri = new T.BufferGeometry();
tri.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const quad = new T.Mesh(tri, null);
quad.frustumCulled = false;
postScene.add(quad);
const post = (frag, uniforms) => new T.ShaderMaterial({ uniforms, vertexShader: G.postVert, fragmentShader: frag, depthTest: false, depthWrite: false });
const mDown = post(G.downFrag, { tMap: val(null), uTexel: val(new T.Vector2()), uThresh: val(0) });
const mUp = post(G.upFrag, { tMap: val(null), tBase: val(null), uTexel: val(new T.Vector2()), uMix: val(0.62) });
const mStreak = post(G.streakFrag, { tMap: val(null), uStep: val(new T.Vector2()) });
const mFinal = post(G.finalFrag, {
  tScene: val(null), tBloom: val(null), tStreak: val(null), uBloom: val(0.30), uStreak: val(0.10), uStreakTint: val(new T.Color(1, 1, 1)),
  uExposure: val(1.0), uFade: val(1), uTime: U.uTime, uCA: val(0.004), uGrade: val(new T.Color(1, 1, 1))
});
function blit(mat, target) { quad.material = mat; renderer.setRenderTarget(target); renderer.render(postScene, postCam); }

let W = 0, H = 0, quality = clamp(+(Q.get('q') || 1), 0.3, 1);
let rtMain, rtRefl, rtReflB, rtOpaque, mips = [], ups = [], rtSA, rtSB;
function makeRT(w, h, o) {
  return new T.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), Object.assign({
    type: TEX, format: T.RGBAFormat, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false
  }, o || {}));
}
const cam = new T.PerspectiveCamera(30, 1, 0.05, 200);
const layout = { sx: 1, sy: 0, fit: 1, cw: 1, ch: 1 };
function resize() {
  const cw = canvas.clientWidth || window.innerWidth, ch = canvas.clientHeight || window.innerHeight;
  let pr = Math.min(window.devicePixelRatio || 1, 2);
  pr *= Math.min(1, Math.sqrt(3.4e6 / (cw * ch * pr * pr))) * quality;   // cap the beauty pass near 3.4 megapixels
  const w = Math.max(2, Math.round(cw * pr)), h = Math.max(2, Math.round(ch * pr));
  layout.cw = cw; layout.ch = ch;
  const aspect = cw / ch;
  const wide = cw >= 900 && aspect > 1.15;
  layout.sx = wide ? 1 : 0;
  layout.sy = wide ? 0 : -0.06;
  layout.fit = Math.max(1, (wide ? 1.25 : 0.80) / aspect);
  document.body.classList.toggle('narrow', !wide);
  if (w === W && h === H) return;
  W = w; H = h;
  renderer.setSize(W, H, false);
  for (const rt of [rtMain, rtRefl, rtReflB, rtOpaque, rtSA, rtSB].concat(mips, ups)) if (rt) rt.dispose();
  rtMain = makeRT(W, H, { depthBuffer: true, samples: MSAA });
  rtRefl = makeRT(W >> 1, H >> 1, { depthBuffer: true });
  rtReflB = makeRT(W >> 2, H >> 2);
  rtOpaque = makeRT(W >> 1, H >> 1, { depthBuffer: true });
  mips = []; ups = [];
  let mw = W >> 1, mh = H >> 1;
  for (let i = 0; i < 6; i++) { mips.push(makeRT(mw, mh)); mw = Math.max(1, mw >> 1); mh = Math.max(1, mh >> 1); }
  for (let i = 0; i < 5; i++) ups.push(makeRT(mips[i].width, mips[i].height));
  rtSA = makeRT(mips[2].width, mips[2].height); rtSB = makeRT(mips[2].width, mips[2].height);
  cam.aspect = W / H;
  cam.updateProjectionMatrix();
}

/* ----------------------------------------------------------------- camera */
const VIEWS = {
  hero: { az: 0.42, el: 0.085, r: 5.3, tx: 0.03, ty: 0.98, tz: 0, sx: 0.36, sy: -0.02 },
  profile: { az: 0.0, el: 0.035, r: 5.5, tx: 0.03, ty: 0.97, tz: 0, sx: 0.36, sy: 0 },
  bill: { az: 0.66, el: 0.05, r: 2.0, tx: 0.42, ty: 1.62, tz: 0, sx: 0.30, sy: 0 },
  plumage: { az: -0.95, el: 0.44, r: 2.9, tx: -0.05, ty: 1.02, tz: 0.08, sx: 0.30, sy: 0 },
  drive: { az: 0.24, el: 0.11, r: 1.75, tx: -0.24, ty: 0.36, tz: 0.05, sx: 0.30, sy: 0 },
  wheel: { az: 1.02, el: 0.07, r: 1.85, tx: 0.44, ty: 0.44, tz: 0, sx: 0.30, sy: 0 }
};
const KEYS = ['az', 'el', 'r', 'tx', 'ty', 'tz', 'sx', 'sy'];
const cur = Object.assign({}, VIEWS.hero);
let tween = null, orbit = false, dragging = false, idle = 0, activeView = 'hero', mode = 'free';
const wrap = (a) => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
function goView(name, dur) {
  const to = Object.assign({}, VIEWS[name]);
  to.az = cur.az + wrap(to.az - cur.az);
  tween = { from: Object.assign({}, cur), to, t: 0, dur: dur || 1.7 };
  activeView = name;
  $$('.view').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === name)));
}
function applyCam(time) {
  const k = mode === 'free' && !reduce ? smooth(clamp(idle - 1, 0, 1)) : 0;
  const az = cur.az + 0.035 * Math.sin(time * 0.31) * k, el = clamp(cur.el + 0.010 * Math.sin(time * 0.23 + 1) * k, 0.012, 1.45);
  const r = cur.r * layout.fit, ce = Math.cos(el);
  cam.position.set(cur.tx + r * Math.sin(az) * ce, cur.ty + r * Math.sin(el), cur.tz + r * Math.cos(az) * ce);
  cam.lookAt(cur.tx, cur.ty, cur.tz);
  cam.updateMatrixWorld();
  cam.projectionMatrix.elements[8] = -cur.sx * layout.sx;
  cam.projectionMatrix.elements[9] = -(cur.sy + (mode === 'free' ? layout.sy : 0));
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
}

/* ------------------------------------------------------------------- tour */
const TOUR = [
  { zh: '环中骑手', en: 'The rider in the ring', dur: 6.5, a: { az: 0.08, el: 0.04, r: 6.9, tx: 0, ty: 1.0, tz: 0 }, b: { az: 0.44, el: 0.09, r: 5.2, tx: 0.02, ty: 1.02, tz: 0 } },
  { zh: '鎏金长喙', en: 'Gilded bill, hammered pouch', dur: 6, a: { az: 1.0, el: 0.10, r: 1.85, tx: 0.36, ty: 1.66, tz: 0 }, b: { az: 0.48, el: 0.02, r: 1.6, tx: 0.46, ty: 1.61, tz: 0 } },
  { zh: '飞羽', en: 'Two hundred plumes in the wind', dur: 6, a: { az: -1.3, el: 0.6, r: 2.7, tx: -0.05, ty: 1.02, tz: 0.2 }, b: { az: -0.62, el: 0.34, r: 2.2, tx: 0.0, ty: 1.02, tz: 0.2 } },
  { zh: '金链与钻盘', en: 'Chain on a rose-cut chainring', dur: 6, a: { az: 0.02, el: 0.05, r: 1.35, tx: -0.34, ty: 0.34, tz: 0.05 }, b: { az: 0.46, el: 0.15, r: 1.12, tx: -0.15, ty: 0.33, tz: 0.05 } },
  { zh: '钻石车架', en: 'A frame cut like a stone', dur: 6, a: { az: 1.28, el: 0.04, r: 2.0, tx: 0.42, ty: 0.52, tz: 0 }, b: { az: 0.86, el: 0.17, r: 1.7, tx: 0.30, ty: 0.64, tz: 0 } },
  { zh: '骑过日蚀', en: 'Past the eclipse', dur: 6.5, a: { az: 0.36, el: 0.02, r: 4.4, tx: 0, ty: 1.05, tz: 0 }, b: { az: 0.30, el: 0.15, r: 7.8, tx: 0, ty: 1.12, tz: 0 } }
];
const TOUR_LEN = TOUR.reduce((s, x) => s + x.dur, 0);
const NUM = ['一', '二', '三', '四', '五', '六'];
let tourT = 0, tourIdx = -1;
const tourBar = $('#tourBar');
TOUR.forEach((s) => { const i = document.createElement('i'); i.style.flexGrow = s.dur; i.appendChild(document.createElement('b')); tourBar.appendChild(i); });
const mmss = (t) => '00:' + String(Math.floor(t)).padStart(2, '0');
$('#tourLen').textContent = Math.round(TOUR_LEN) + ' 秒 · 六幕';
function startTour(at) {
  mode = 'tour'; tourT = at || 0; tourIdx = -1; tween = null;
  setOrbit(false);
  document.body.classList.add('touring');
  $('#btnNext').focus({ preventScroll: true });
}
function stopTour() {
  if (mode !== 'tour') return;
  mode = 'free';
  mFinal.uniforms.uFade.value = 1;
  document.body.classList.remove('touring');
  cur.sx = 0; cur.sy = 0;
  goView('hero', 2.2);
  $('#btnTour').focus({ preventScroll: true });
}
function nextAct() {
  let acc = 0;
  for (let i = 0; i < TOUR.length; i++) { acc += TOUR[i].dur; if (tourT < acc) { if (i === TOUR.length - 1) stopTour(); else tourT = acc; return; } }
}
function tourStep(dt) {
  tourT += dt;
  if (tourT >= TOUR_LEN) { stopTour(); return; }
  let acc = 0, i = 0;
  while (i < TOUR.length - 1 && tourT >= acc + TOUR[i].dur) { acc += TOUR[i].dur; i++; }
  const s = TOUR[i], local = tourT - acc, u = local / s.dur;
  const e = 0.55 * u + 0.45 * smooth(u);
  for (const k of ['az', 'el', 'r', 'tx', 'ty', 'tz']) cur[k] = s.a[k] + (s.b[k] - s.a[k]) * e;
  cur.sx = 0; cur.sy = 0;
  mFinal.uniforms.uFade.value = smooth(clamp(Math.min(local, s.dur - local) / 0.5, 0, 1));
  if (i !== tourIdx) {
    tourIdx = i;
    $('#actNo').textContent = '第' + NUM[i] + '幕 · 0' + (i + 1) + ' / 0' + TOUR.length;
    $('#actZh').textContent = s.zh;
    $('#actEn').textContent = s.en;
    const el = $('#act'); el.classList.remove('in'); void el.offsetWidth; el.classList.add('in');
  }
  const bars = tourBar.children;
  let a2 = 0;
  for (let j = 0; j < TOUR.length; j++) { bars[j].firstChild.style.transform = 'scaleX(' + clamp((tourT - a2) / TOUR[j].dur, 0, 1).toFixed(3) + ')'; a2 += TOUR[j].dur; }
  $('#tourClock').textContent = mmss(tourT) + ' / ' + mmss(TOUR_LEN);
}

/* ------------------------------------------------------------------ input */
const pointers = new Map();
let pinch = 0;
canvas.addEventListener('pointerdown', (e) => {
  if (mode === 'tour') return;
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* synthetic pointers cannot be captured */ }
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  dragging = true; tween = null; idle = 0;
  if (pointers.size === 2) { const p = Array.from(pointers.values()); pinch = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y); }
});
canvas.addEventListener('pointermove', (e) => {
  const p = pointers.get(e.pointerId);
  if (!p || mode === 'tour') return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y;
  p.x = e.clientX; p.y = e.clientY;
  if (pointers.size === 1) {
    cur.az -= dx * 0.0055;
    cur.el = clamp(cur.el + dy * 0.0045, 0.012, 1.45);
  } else if (pointers.size === 2) {
    const q = Array.from(pointers.values());
    const d = Math.hypot(q[0].x - q[1].x, q[0].y - q[1].y);
    if (pinch > 0) cur.r = clamp(cur.r * pinch / Math.max(d, 1), 0.9, 10);
    pinch = d;
  }
  idle = 0;
});
const lift = (e) => { pointers.delete(e.pointerId); dragging = pointers.size > 0; pinch = 0; };
canvas.addEventListener('pointerup', lift);
canvas.addEventListener('pointercancel', lift);
canvas.addEventListener('wheel', (e) => {
  if (mode === 'tour') return;
  e.preventDefault();
  tween = null; idle = 0;
  cur.r = clamp(cur.r * Math.exp(e.deltaY * 0.0011), 0.9, 10);
}, { passive: false });
canvas.addEventListener('dblclick', () => { if (mode === 'free') goView('hero'); });

function setOrbit(on) {
  orbit = on;
  $('#btnOrbit').setAttribute('aria-pressed', String(on));
}
let studio = 1, wire = false, paused = false;
function setWire(on) {
  wire = on;
  model.materials.forEach((m) => { m.wireframe = on; });
  $('#btnWire').setAttribute('aria-pressed', String(on));
}
function setStudio(on) { studio = on ? 1 : 0.1; $('#btnLights').setAttribute('aria-pressed', String(on)); }
function fullscreen() {
  try {
    if (document.fullscreenElement) document.exitFullscreen();
    else { const p = document.documentElement.requestFullscreen(); if (p && p.catch) p.catch(() => {}); }
  } catch (e) { /* the host may refuse */ }
}
$$('.view').forEach((b) => b.addEventListener('click', () => { if (mode === 'free') { idle = 0; goView(b.dataset.view); } }));
$$('.mood').forEach((b) => b.addEventListener('click', () => goMood(b.dataset.mood)));
$('#btnTour').addEventListener('click', () => startTour(0));
$('#btnOrbit').addEventListener('click', () => setOrbit(!orbit));
$('#btnWire').addEventListener('click', () => setWire(!wire));
$('#btnLights').addEventListener('click', () => setStudio(studio < 0.5));
$('#btnFull').addEventListener('click', fullscreen);
$('#btnNext').addEventListener('click', nextAct);
$('#btnExit').addEventListener('click', stopTour);
const VIEW_KEYS = ['hero', 'profile', 'bill', 'plumage', 'drive', 'wheel'];
window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (mode === 'tour') {
    if (k === 'escape' || k === 't') stopTour();
    else if (k === 'arrowright') nextAct();
    return;
  }
  if (k >= '1' && k <= '6') goView(VIEW_KEYS[+k - 1]);
  else if (k === 't') startTour(0);
  else if (k === 'o') setOrbit(!orbit);
  else if (k === 'l') setStudio(studio < 0.5);
  else if (k === 'w') setWire(!wire);
  else if (k === 'm') { const names = Object.keys(MOODS); goMood(names[(names.indexOf(moodName) + 1) % names.length]); }
  else if (k === 'f') fullscreen();
  else if (k === 'p') paused = !paused;
});

/* ------------------------------------------------------------------ moods */
let moodName = MOODS[Q.get('mood')] ? Q.get('mood') : 'eclipse';
const moodNow = {};
let moodFrom = null, moodT = 1;
const cloneMood = (m) => { const o = {}; for (const k in m) if (typeof m[k] !== 'string') o[k] = Array.isArray(m[k]) ? m[k].slice() : m[k]; return o; };
function pushMood() {
  for (const k in MAP) U[MAP[k]].value.setRGB(moodNow[k][0], moodNow[k][1], moodNow[k][2]);
  U.uIrid.value = moodNow.irid;
  mFinal.uniforms.uStreakTint.value.setRGB(moodNow.streak[0], moodNow.streak[1], moodNow.streak[2]);
  mFinal.uniforms.uGrade.value.setRGB(moodNow.grade[0], moodNow.grade[1], moodNow.grade[2]);
}
function markMood() {
  const m = MOODS[moodName];
  document.documentElement.style.setProperty('--accent', m.accent);
  document.documentElement.style.setProperty('--accent-ink', m.ink);
  $$('.mood').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.mood === moodName)));
}
function goMood(name) {
  if (!MOODS[name] || name === moodName) return;
  moodFrom = cloneMood(moodNow); moodName = name; moodT = 0;
  markMood();
}
Object.assign(moodNow, cloneMood(MOODS[moodName]));
pushMood(); markMood();
function moodStep(dt, time) {
  let flash = 0;
  if (moodT < 1) {
    moodT = Math.min(1, moodT + dt / 1.2);
    const e = smooth(moodT), to = MOODS[moodName];
    for (const k in moodFrom) {
      if (Array.isArray(moodFrom[k])) for (let i = 0; i < 3; i++) moodNow[k][i] = moodFrom[k][i] + (to[k][i] - moodFrom[k][i]) * e;
      else moodNow[k] = moodFrom[k] + (to[k] - moodFrom[k]) * e;
    }
    pushMood();
    flash = Math.sin(Math.PI * moodT);
  }
  U.uRingPow.value = 1 + 0.05 * Math.sin(time * 1.7) + 0.03 * Math.sin(time * 4.3) + 1.8 * flash;
  U.uStudio.value += (studio - U.uStudio.value) * (1 - Math.exp(-dt * 5));
}

/* --------------------------------------------------------------- hotspots */
const spots = $$('.spot').map((el) => ({ el, p: model.anchors[el.dataset.anchor] }));
spots.forEach((s) => s.el.addEventListener('click', () => { if (mode === 'free') { idle = 0; goView(s.el.dataset.go); } }));
const _v = new T.Vector3();
function placeSpots() {
  const show = mode === 'free' && !tween && !dragging && !wire && layout.sx === 1 && cur.r > 4.2 && Math.abs(wrap(cur.az - 0.2)) < 0.8;
  document.body.classList.toggle('labels', show);
  if (!show) return;
  for (const s of spots) {
    _v.copy(s.p).applyMatrix4(model.rig.matrixWorld).project(cam);
    s.el.style.transform = 'translate(' + ((_v.x * 0.5 + 0.5) * layout.cw).toFixed(1) + 'px,' + ((-_v.y * 0.5 + 0.5) * layout.ch).toFixed(1) + 'px)';
  }
}

/* ------------------------------------------------------------------- loop */
$('#spFeathers').textContent = model.stats.feathers;
$('#spLinks').textContent = model.stats.links;
$('#spFacets').textContent = model.stats.facets;
$('#gearing').textContent = model.info.Nf + 'T × ' + model.info.Nr + 'T';

const CADENCE = reduce ? 0.3 : 0.5;   // crank revolutions per second
const fixedT = Q.has('t') ? +Q.get('t') : null;
const maxFrames = Q.has('frames') ? +Q.get('frames') : 0;
if (Q.has('view') && VIEWS[Q.get('view')]) { Object.assign(cur, VIEWS[Q.get('view')]); activeView = Q.get('view'); $$('.view').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === activeView))); }
if (Q.get('wire') === '1') setWire(true);
if (Q.get('lights') === '0') { setStudio(false); U.uStudio.value = 0.1; }
if (Q.get('ui') === '0') document.body.classList.add('bare');
if (Q.has('tour')) startTour(+Q.get('tour'));
if (Q.has('az')) cur.az = +Q.get('az');
if (Q.has('el')) cur.el = +Q.get('el');
if (Q.has('r')) cur.r = +Q.get('r');

let last = performance.now(), time = 0, ride = 0, frames = 0;
let fpsAcc = 0, fpsN = 0, statClock = 0, slow = 0, fast = 0, tris = 0, calls = 0;
function frame(now) {
  let dt = clamp((now - last) / 1000, 0, 0.1);
  last = now;
  if (fixedT !== null) { time = fixedT; ride = fixedT * CADENCE * Math.PI * 2; dt = mode === 'tour' ? 0 : 1 / 60; idle = 9; }
  else if (!paused) { time += dt; ride += dt * CADENCE * Math.PI * 2; }
  resize();

  if (mode === 'tour') tourStep(dt);
  else {
    if (tween) {
      tween.t += dt / tween.dur;
      const e = smooth(smooth(clamp(tween.t, 0, 1)));
      for (const k of KEYS) cur[k] = tween.from[k] + (tween.to[k] - tween.from[k]) * e;
      if (tween.t >= 1) tween = null;
    } else if (orbit && !dragging) cur.az += dt * 0.22;
    if (!dragging && !tween && !orbit) idle += dt; else idle = 0;
  }
  moodStep(dt, time);
  U.uTime.value = time;
  U.uFlutter.value = reduce ? 0.35 : 1;
  model.update(time, ride);
  applyCam(time);
  placeSpots();

  const px = 0.5 * cam.projectionMatrix.elements[5];
  // 1. mirror image of the world, for the stage floor
  model.world.scale.y = -1;
  U.uMirror.value = -1; U.uTransmit.value = 0;
  floor.visible = false;
  model.glints.forEach((g) => { g.visible = false; });
  U.uResInv.value.set(1 / rtRefl.width, 1 / rtRefl.height); U.uPx.value = rtRefl.height * px;
  renderer.setRenderTarget(rtRefl); renderer.render(scene, cam);
  // 2. everything but the diamond, as the image seen through it
  model.world.scale.y = 1;
  U.uMirror.value = 1;
  floor.visible = true;
  mDown.uniforms.tMap.value = rtRefl.texture; mDown.uniforms.uTexel.value.set(1 / rtRefl.width, 1 / rtRefl.height); mDown.uniforms.uThresh.value = 0;
  blit(mDown, rtReflB);
  U.uReflTex.value = rtRefl.texture; U.uReflBlur.value = rtReflB.texture;
  model.diamondMeshes.forEach((m) => { m.visible = false; });
  U.uResInv.value.set(1 / rtOpaque.width, 1 / rtOpaque.height); U.uPx.value = rtOpaque.height * px;
  renderer.setRenderTarget(rtOpaque); renderer.render(scene, cam);
  // 3. beauty pass
  model.diamondMeshes.forEach((m) => { m.visible = true; });
  model.glints.forEach((g) => { g.visible = !wire; });
  U.uTransmit.value = wire ? 0 : 1; U.uScene.value = rtOpaque.texture;
  U.uResInv.value.set(1 / W, 1 / H); U.uPx.value = H * px;
  renderer.info.reset();
  renderer.setRenderTarget(rtMain); renderer.render(scene, cam);
  tris = renderer.info.render.triangles; calls = renderer.info.render.calls;
  // 4. bloom pyramid, anamorphic streak, grade
  mDown.uniforms.tMap.value = rtMain.texture; mDown.uniforms.uTexel.value.set(1 / W, 1 / H); mDown.uniforms.uThresh.value = 1.1;
  blit(mDown, mips[0]);
  mDown.uniforms.uThresh.value = 0;
  for (let i = 1; i < mips.length; i++) { mDown.uniforms.tMap.value = mips[i - 1].texture; mDown.uniforms.uTexel.value.set(1 / mips[i - 1].width, 1 / mips[i - 1].height); blit(mDown, mips[i]); }
  let src = mips[mips.length - 1];
  for (let i = ups.length - 1; i >= 0; i--) {
    mUp.uniforms.tMap.value = src.texture; mUp.uniforms.tBase.value = mips[i].texture; mUp.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
    blit(mUp, ups[i]); src = ups[i];
  }
  mStreak.uniforms.tMap.value = mips[2].texture; mStreak.uniforms.uStep.value.set(1.6 / mips[2].width, 0); blit(mStreak, rtSA);
  mStreak.uniforms.tMap.value = rtSA.texture; mStreak.uniforms.uStep.value.set(5.5 / mips[2].width, 0); blit(mStreak, rtSB);
  mFinal.uniforms.tScene.value = rtMain.texture; mFinal.uniforms.tBloom.value = ups[0].texture; mFinal.uniforms.tStreak.value = rtSB.texture;
  blit(mFinal, null);

  // stats and a gentle quality governor
  fpsAcc += dt; fpsN++; statClock += dt;
  if (statClock > 0.5 && fpsAcc > 0) {
    const fps = fpsN / fpsAcc;
    $('#stFps').textContent = Math.round(fps);
    $('#stTris').textContent = tris.toLocaleString('en-US');
    $('#stCalls').textContent = calls;
    $('#shaders').textContent = renderer.info.programs.length;
    if (!maxFrames && frames > 90) {
      if (fps < 40) { slow++; fast = 0; } else if (fps > 57) { fast++; slow = 0; } else { slow = 0; fast = 0; }
      if (slow >= 3 && quality > 0.5) { quality = Math.max(0.5, quality * 0.84); slow = 0; }
      if (fast >= 12 && quality < 1) { quality = Math.min(1, quality * 1.1); fast = 0; }
    }
    fpsAcc = 0; fpsN = 0; statClock = 0;
  }
  frames++;
  if (maxFrames && frames >= maxFrames) { console.log('STATS tris=' + tris + ' calls=' + calls + ' programs=' + renderer.info.programs.length + ' size=' + W + 'x' + H); return; }
  requestAnimationFrame(frame);
}
document.body.classList.add('ready');
requestAnimationFrame(frame);
})();
