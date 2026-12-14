/* Shader sources. Everything is procedural: no textures, no imported models. */
(function () {
'use strict';
const PB = (window.PB = window.PB || {});
const G = (PB.glsl = {});

// The ring of light stands behind the bike, turned slightly toward the hero camera.
const RING_AZ = 0.30, RING_DIST = 1.9, RING_Y = 1.16, RING_R = 1.12;
PB.ring = {
  az: RING_AZ, r: RING_R,
  n: [Math.sin(RING_AZ), 0, Math.cos(RING_AZ)],
  c: [-RING_DIST * Math.sin(RING_AZ), RING_Y, -RING_DIST * Math.cos(RING_AZ)]
};
const f = (x) => x.toFixed(5);
const v3 = (a) => 'vec3(' + a.map(f).join(', ') + ')';

G.common = /* glsl */`
#define PI 3.14159265359
#define TAU 6.28318530718
#define RING_C ${v3(PB.ring.c)}
#define RING_N ${v3(PB.ring.n)}
#define RING_R ${f(RING_R)}
#define KEY_DIR normalize(vec3(0.55, 0.32, 0.77))
#define FILL_DIR normalize(vec3(-0.80, 0.22, 0.56))
#define RIMA_DIR normalize(vec3(-0.62, 0.35, -0.70))
#define RIMB_DIR normalize(vec3(0.72, 0.30, -0.62))

uniform float uTime;
uniform float uMirror;
uniform vec3 uKeyCol;
uniform vec3 uFillCol;
uniform vec3 uRimCol;
uniform vec3 uRingCol;
uniform vec3 uRingHot;
uniform float uRingPow;
uniform vec3 uDomeCol;
uniform vec3 uFloorCol;
uniform float uStudio;

float hash11(float p){ p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash21(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 hash22(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
float hash31(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec3 hash33(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float vnoise(vec2 p){
  vec2 i = floor(p), q = fract(p);
  q = q * q * (3.0 - 2.0 * q);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), q.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), q.x), q.y);
}
float fbm(vec2 p){
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + vec2(17.1, 9.2); a *= 0.5; }
  return s;
}

/* ---- analytic studio: every reflection in the scene is traced against this ---- */
float stageSoft(vec2 q){
  float r = length(q);
  float a = (r - 1.45) / 0.06;
  float b = (r - 1.95) / 0.16;
  float c = (r - 0.98) / 0.035;
  return 1.4 * exp(-a * a) + 0.45 * exp(-b * b) + 0.25 * exp(-c * c);
}
vec3 ringLight(vec3 p, vec3 d, float rough){
  float dn = dot(d, RING_N);
  if (dn > -0.001) return vec3(0.0);
  float t = dot(RING_C - p, RING_N) / dn;
  if (t < 0.0) return vec3(0.0);
  vec3 q = p + d * t - RING_C;
  float x = length(q) - RING_R;
  float w = 0.05 + rough * 0.5;
  float core = exp(-x * x / (w * w));
  float halo = exp(-abs(x) / (x > 0.0 ? 0.55 : 0.16));
  return (uRingHot * (core * 9.0 / (1.0 + rough * 5.0)) + uRingCol * (halo * 1.3)) * uRingPow;
}
float boxMask(vec2 q, vec2 hs, float soft){
  vec2 m = 1.0 - smoothstep(hs - soft, hs + soft, abs(q));
  return m.x * m.y;
}
float stripLight(vec3 d, vec3 c, vec2 hs, float soft){
  float dc = dot(d, c);
  if (dc < 0.05) return 0.0;
  vec3 u = normalize(cross(vec3(0.0, 1.0, 0.0), c));
  vec3 v = cross(c, u);
  return boxMask(vec2(dot(d, u), dot(d, v)) / dc, hs, soft);
}
vec3 envLight(vec3 p, vec3 d, float rough){
  float soft = 0.03 + rough * 0.7;
  float gain = 1.0 / (1.0 + rough * 2.5);
  float up = max(d.y, 0.0);
  vec3 sky = uDomeCol * (0.05 + 0.5 * pow(up, 0.8));
  vec3 lights = vec3(0.0);
  if (d.y > 0.02) {
    vec2 q = d.xz / d.y;
    float m = boxMask(q, vec2(1.2, 0.36), soft * 1.5);
    float seam = 1.0 - 0.7 * (1.0 - smoothstep(0.0, 0.03 + rough, abs(fract(q.x * 0.8 + 0.5) - 0.5)));
    lights += vec3(1.0, 0.98, 0.96) * (2.5 * m * seam);
  }
  lights += uKeyCol * (8.0 * stripLight(d, KEY_DIR, vec2(0.15, 0.8), soft));
  lights += uFillCol * (4.0 * stripLight(d, FILL_DIR, vec2(0.11, 0.6), soft));
  lights += uRimCol * (6.0 * stripLight(d, RIMA_DIR, vec2(0.12, 0.7), soft));
  lights += uRimCol * (4.5 * stripLight(d, RIMB_DIR, vec2(0.10, 0.6), soft));
  sky += lights * (uStudio * gain);
  sky += ringLight(p, d, rough);
  vec3 fl = vec3(0.0);
  if (d.y < 0.0) {
    float t = max(p.y, 0.0) / max(-d.y, 0.001);
    vec2 q = p.xz + d.xz * t;
    fl = uFloorCol * (stageSoft(q) * 0.9) + uDomeCol * 0.02;
    fl += ringLight(vec3(q.x, 0.0, q.y), vec3(d.x, -d.y, d.z), rough + 0.12) * 0.4;
    fl *= exp(-0.12 * t);
  }
  return mix(fl, sky, smoothstep(-0.03, 0.03, d.y));
}
// broad, satin response to the same studio: keeps metal from going black where it mirrors nothing
vec3 envDiffuse(vec3 p, vec3 N){
  vec3 e = uDomeCol * (0.10 + 0.30 * (N.y * 0.5 + 0.5));
  vec3 l = vec3(1.0, 0.98, 0.96) * (0.9 * max(N.y, 0.0));
  l += uKeyCol * (1.2 * max(dot(N, KEY_DIR), 0.0));
  l += uFillCol * (0.55 * max(dot(N, FILL_DIR), 0.0));
  l += uRimCol * (0.7 * max(dot(N, RIMA_DIR), 0.0));
  l += uRimCol * (0.5 * max(dot(N, RIMB_DIR), 0.0));
  e += l * uStudio;
  vec3 toR = RING_C - p;
  float dR = length(toR);
  e += uRingCol * (1.5 * uRingPow * max(dot(N, toR / dR) * 0.6 + 0.4, 0.0) / (1.0 + 0.25 * dR * dR));
  e += uFloorCol * (0.12 * max(-N.y, 0.0));
  return e;
}
`;

/* ------------------------------------------------------------------ metal */
G.metalVert = /* glsl */`
varying vec3 vWP;
varying vec3 vN;
varying vec2 vUv;
varying vec3 vFx;
#ifdef FEATHER
attribute vec3 aFx;
uniform float uFlutter;
#endif
#ifdef BEND
uniform vec3 uPivot;
uniform vec2 uBend;
#endif
#ifdef JIGGLE
uniform float uJiggle;
#endif
mat3 rotY(float a){ float c = cos(a), s = sin(a); return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }
mat3 rotZ(float a){ float c = cos(a), s = sin(a); return mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0); }
void main(){
  vec3 p = position;
  vec3 n = normal;
  vUv = uv;
  vFx = vec3(0.0);
#ifdef FEATHER
  vFx = aFx;
  float u = uv.x;
  float ph = aFx.x * TAU;
  float fl = sin(uTime * (4.0 + 5.0 * fract(aFx.x * 7.31)) + ph + u * 3.0) + 0.5 * sin(uTime * 11.0 + ph * 3.0 + u * 7.0);
  float amp = uFlutter * aFx.y * (0.01 + 0.05 * u * u);
  p.y += amp * fl;
  p.z += amp * 0.5 * cos(uTime * 3.1 + ph) * u;
#endif
#ifdef JIGGLE
  float wj = clamp(-sin(uv.x * TAU), 0.0, 1.0) * sin(uv.y * PI);
  p.z += uJiggle * wj * 0.02 * sin(uTime * 2.6 + position.x * 9.0);
  p.y += uJiggle * wj * 0.008 * sin(uTime * 5.2 + position.x * 6.0);
#endif
#ifdef BEND
  float wb = smoothstep(0.08, 0.62, uv.y);
  mat3 rb = rotY(uBend.x * wb) * rotZ(uBend.y * wb);
  p = uPivot + rb * (p - uPivot);
  n = rb * n;
#endif
  vec4 wp;
#ifdef USE_INSTANCING
  vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  wp = modelMatrix * (instanceMatrix * vec4(p, 1.0));
  vN = normalize(mat3(modelMatrix) * (mat3(instanceMatrix) * (n / (sc * sc))));
#else
  wp = modelMatrix * vec4(p, 1.0);
  vN = normalize(mat3(modelMatrix) * n);
#endif
  vWP = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

G.metalFrag = /* glsl */`
varying vec3 vWP;
varying vec3 vN;
varying vec2 vUv;
varying vec3 vFx;
uniform vec3 uF0;
uniform vec3 uF0b;
uniform float uRough;
uniform float uPattern;
uniform vec2 uPatScale;
uniform vec2 uPatRange;
uniform float uBump;
uniform float uIrid;
uniform float uFill;
uniform float uTrans;
uniform float uFres;

// overlapping feather scales, tips toward -y
float patScales(vec2 p){
  float h = 0.0;
  float j0 = floor(p.y);
  for (int dj = 0; dj <= 1; dj++) {
    float j = j0 + float(dj);
    float off = 0.5 * mod(j, 2.0);
    float i0 = floor(p.x - off);
    for (int di = 0; di <= 1; di++) {
      vec2 c = vec2(i0 + float(di) + off, j);
      vec2 q = p - c;
      float dist = length(q * vec2(1.0, 0.82));
      float inside = 1.0 - smoothstep(0.60, 0.68, dist);
      float hk = 0.4 + 0.6 * clamp(0.5 - q.y * 0.7, 0.0, 1.0);
      hk += 0.18 * (1.0 - smoothstep(0.0, 0.07, abs(q.x)));
      h = mix(h, hk, inside);
    }
  }
  return h;
}
float patHammer(vec2 p){
  vec2 g = floor(p), q = fract(p);
  float md = 1.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 o = vec2(float(i), float(j));
    vec2 r = o + hash22(g + o) - q;
    md = min(md, dot(r, r));
  }
  return sqrt(md);
}
// height field of the surface finish, in pattern units
float patH(vec2 p){
  if (uPattern < 0.5) return 0.0;
  if (uPattern < 1.5) return patScales(p);
  if (uPattern < 2.5) {
    float q = fract(p.y);
    float band = smoothstep(0.0, 0.14, q) * (1.0 - smoothstep(0.86, 1.0, q));
    float v = p.y / uPatScale.y;
    float on = smoothstep(uPatRange.x, uPatRange.x + 0.03, v) * (1.0 - smoothstep(uPatRange.y - 0.03, uPatRange.y, v));
    return mix(1.0, band, on);
  }
  if (uPattern < 3.5) return patHammer(p);
  if (uPattern < 4.5) {
    float q = abs(fract(p.x) - 0.5) * 2.0;
    return smoothstep(0.0, 0.35, q);
  }
  float s = abs(p.y / uPatScale.y - 0.5) * 2.0;
  float barb = 0.5 + 0.5 * sin((p.x - s * uPatScale.y) * TAU);
  return barb * smoothstep(0.04, 0.2, s) * 0.6 + (1.0 - smoothstep(0.0, 0.09, s)) * 1.5;
}
// perturb N by a height gradient given in metres per pattern unit
vec3 bumpUV(vec3 p, vec3 N, vec2 uv, float hu, float hv){
  vec3 dp1 = dFdx(p), dp2 = dFdy(p);
  vec2 d1 = dFdx(uv), d2 = dFdy(uv);
  float det = d1.x * d2.y - d2.x * d1.y;
  if (abs(det) < 1e-14) return N;
  vec3 Pu = (dp1 * d2.y - dp2 * d1.y) / det;
  vec3 Pv = (dp2 * d1.x - dp1 * d2.x) / det;
  vec3 r1 = cross(Pv, N), r2 = cross(N, Pu);
  float d3 = dot(Pu, r1);
  if (abs(d3) < 1e-14) return N;
  vec3 g = (hu * r1 + hv * r2) / d3;
  float gl = length(g);
  if (gl > 1.6) g *= 1.6 / gl;
  return normalize(N - g);
}
void main(){
  vec3 wp = vWP; wp.y *= uMirror;
  vec3 N = normalize(vN); N.y *= uMirror;
  if (!gl_FrontFacing) N = -N;
  vec3 cam = cameraPosition; cam.y *= uMirror;
  vec3 V = normalize(cam - wp);
  vec3 f0 = uF0;
  float cav = 1.0;
  if (uPattern > 0.5) {
    vec2 puv = vUv * uPatScale;
    vec2 fw = fwidth(puv);
    float bf = 1.0 - smoothstep(0.22, 0.7, max(fw.x, fw.y));
    vec2 e = max(vec2(0.03), fw * 0.75);
    float h0 = patH(puv);
    float hu = (patH(puv + vec2(e.x, 0.0)) - h0) / e.x;
    float hv = (patH(puv + vec2(0.0, e.y)) - h0) / e.y;
    N = bumpUV(wp, N, puv, hu * uBump * bf, hv * uBump * bf);
    if (uPattern < 1.5) cav = 0.5 + 0.5 * smoothstep(0.0, 0.4, h0);
    else if (uPattern < 2.5) cav = 0.4 + 0.6 * h0;
    else if (uPattern < 3.5) cav = 0.8 + 0.2 * smoothstep(0.0, 0.5, h0);
    else if (uPattern < 4.5) cav = 0.7 + 0.3 * h0;
    else {
      float s = abs(vUv.y - 0.5) * 2.0;
      cav = 0.62 + 0.38 * clamp(h0 * 1.6, 0.0, 1.0);
      cav *= 1.0 - 0.35 * smoothstep(0.75, 1.0, s);
      f0 = mix(uF0b, uF0, smoothstep(0.0, 0.8, vUv.x)) * (0.78 + 0.44 * vFx.z);
    }
    cav = mix(1.0, cav, bf);
  }
  float NoV = clamp(dot(N, V), 0.0, 1.0);
  vec3 R = reflect(-V, N);
  vec3 F = f0 + (1.0 - f0) * (pow(1.0 - NoV, 5.0) * uFres);
  vec3 col = envLight(wp, R, uRough) * F;
  col += envDiffuse(wp, N) * f0 * uFill;
  if (uIrid > 0.001) {
    vec3 ir = 0.5 + 0.5 * cos(TAU * (NoV * 1.4 + vec3(0.0, 0.33, 0.67)));
    col *= mix(vec3(1.0), ir * 1.7, uIrid * (1.0 - NoV));
  }
  col *= cav;
  if (!gl_FrontFacing) col *= 0.72;
  // thin metal leaf lets a little of the ring's light through
  if (uTrans > 0.001) col += f0 * f0 * (ringLight(wp, -V, 0.45) * 0.55 + envLight(wp, -N, 0.9) * 0.25) * uTrans;
  gl_FragColor = vec4(col, 1.0);
}
`;

/* ---------------------------------------------------------------- diamond */
G.gemVert = /* glsl */`
attribute vec3 aBary;
attribute vec3 aRnd;
varying vec3 vWP;
varying vec3 vN;
varying vec3 vOP;
varying vec3 vBary;
varying vec3 vRnd;
void main(){
  vOP = position;
  vBary = aBary;
  vRnd = aRnd;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWP = wp.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

G.gemFrag = /* glsl */`
varying vec3 vWP;
varying vec3 vN;
varying vec3 vOP;
varying vec3 vBary;
varying vec3 vRnd;
uniform sampler2D uScene;
uniform vec2 uResInv;
uniform float uTransmit;
uniform vec3 uGemTint;
uniform float uDisp;
uniform float uFacet;

vec3 gemRay(vec3 V, vec3 N, vec3 Nb, vec3 No, float ior){
  vec3 t1 = refract(-V, N, 1.0 / ior);
  vec3 t2 = reflect(t1, Nb);
  vec3 nn = dot(t2, No) > 0.0 ? -No : No;
  vec3 o = refract(t2, nn, ior);
  if (dot(o, o) < 0.01) o = reflect(t2, nn);
  return o;
}
void main(){
  vec3 wp = vWP; wp.y *= uMirror;
  vec3 N = normalize(vN); N.y *= uMirror;
  vec3 cam = cameraPosition; cam.y *= uMirror;
  vec3 V = normalize(cam - wp);
  if (dot(N, V) < 0.0) N = -N;
  float NoV = clamp(dot(N, V), 0.0, 1.0);
  float F = 0.17 + 0.83 * pow(1.0 - NoV, 5.0);
  vec3 refl = envLight(wp, reflect(-V, N), 0.0);

  // each cut facet looks into the stone along its own bounce
  vec3 q = vOP * uFacet;
  q = vec3(q.x + 0.5 * q.y, q.y * 0.87 - 0.31 * q.z, q.z + 0.41 * q.x);
  vec3 rc = hash33(floor(q) + 17.0) * 2.0 - 1.0;
  vec3 rt = vRnd * 2.0 - 1.0;
  vec3 Nb = normalize(-N + rt * 0.55 + rc * 0.5);
  vec3 No = normalize(N + rt.zxy * 0.45 + rc.yzx * 0.25);
  vec3 o1 = gemRay(V, N, Nb, No, 2.42 - uDisp);
  vec3 o2 = gemRay(V, N, Nb, No, 2.42);
  vec3 o3 = gemRay(V, N, Nb, No, 2.42 + uDisp);
  vec3 inner = vec3(envLight(wp, o1, 0.03).r, envLight(wp, o2, 0.03).g, envLight(wp, o3, 0.03).b);

  vec3 body = inner;
  if (uTransmit > 0.001) {
    vec2 suv = gl_FragCoord.xy * uResInv;
    vec3 Nv = (viewMatrix * vec4(N, 0.0)).xyz;
    vec2 off = -Nv.xy * (0.03 + 0.05 * (1.0 - NoV));
    off.x *= uResInv.x / uResInv.y;
    vec3 tr;
    tr.r = texture2D(uScene, suv + off * 0.82).r;
    tr.g = texture2D(uScene, suv + off).g;
    tr.b = texture2D(uScene, suv + off * 1.18).b;
    body = mix(inner, tr * 0.92 + inner * 0.6, uTransmit);
  }
  vec3 col = refl * F + body * (1.0 - F) * uGemTint;

  float e = min(vBary.x, min(vBary.y, vBary.z));
  float ew = fwidth(e);
  float edge = 1.0 - smoothstep(ew * 0.5, ew * 1.6, e);
  col += edge * (0.2 + 1.4 * pow(1.0 - NoV, 2.0)) * (envLight(wp, N, 0.5) * 0.6 + 0.015);
  gl_FragColor = vec4(col, 1.0);
}
`;

/* ----------------------------------------------------------------- glints */
G.glintVert = /* glsl */`
attribute vec3 aN;
attribute float aSeed;
uniform float uPx;
varying float vI;
varying float vSeed;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vec3 N = normalize(mat3(modelMatrix) * aN);
  vec3 V = normalize(cameraPosition - wp.xyz);
  if (dot(N, V) < 0.0) N = -N;
  vec3 R = reflect(-V, N);
  float s = 0.0;
  s += pow(max(dot(R, KEY_DIR), 0.0), 150.0);
  s += pow(max(dot(R, FILL_DIR), 0.0), 150.0) * 0.7;
  s += pow(max(dot(R, RIMA_DIR), 0.0), 150.0);
  s += pow(max(dot(R, RIMB_DIR), 0.0), 150.0) * 0.8;
  s *= uStudio;
  float a = aSeed * TAU * 5.0;
  vec3 up = vec3(0.0, 1.0, 0.0);
  vec3 side = cross(up, RING_N);
  vec3 rp = RING_C + RING_R * (cos(a) * side + sin(a) * up);
  s += pow(max(dot(R, normalize(rp - wp.xyz)), 0.0), 200.0) * 1.6 * uRingPow;
  s += pow(max(R.y, 0.0), 600.0) * 0.8 * uStudio;
  float tw = 0.65 + 0.35 * sin(uTime * 3.0 + aSeed * 50.0);
  vI = min(s, 1.6) * tw;
  vSeed = aSeed;
  vec4 mv = viewMatrix * wp;
  gl_Position = projectionMatrix * mv;
  float sz = uPx * (0.035 + 0.075 * min(vI, 1.0)) / max(-mv.z, 0.2);
  gl_PointSize = vI > 0.02 ? clamp(sz, 3.0, 220.0) : 0.0;
}
`;
G.glintFrag = /* glsl */`
varying float vI;
varying float vSeed;
uniform vec3 uGlintCol;
void main(){
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float r = length(q);
  float core = exp(-r * r * 30.0);
  float sx = exp(-abs(q.y) * 34.0) * exp(-abs(q.x) * 3.4);
  float sy = exp(-abs(q.x) * 34.0) * exp(-abs(q.y) * 3.4);
  vec2 d = vec2(q.x + q.y, q.x - q.y) * 0.7071;
  float dx = exp(-abs(d.y) * 46.0) * exp(-abs(d.x) * 6.5);
  float dy = exp(-abs(d.x) * 46.0) * exp(-abs(d.y) * 6.5);
  float a = core * 2.0 + sx + sy + 0.35 * (dx + dy);
  a *= 1.0 - smoothstep(0.75, 1.0, r);
  vec3 tint = mix(vec3(1.0), 0.6 + 0.6 * cos(TAU * (vSeed * 3.0 + vec3(0.0, 0.33, 0.67))), 0.35);
  gl_FragColor = vec4(uGlintCol * tint * (a * vI * 3.2), 1.0);
}
`;

/* ------------------------------------------------------------------ stage */
G.posVert = /* glsl */`
varying vec3 vWP;
varying vec2 vQ;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWP = wp.xyz;
  vQ = position.xy;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

G.floorFrag = /* glsl */`
varying vec3 vWP;
uniform sampler2D uReflTex;
uniform sampler2D uReflBlur;
uniform vec2 uResInv;
float aaLine(float x, float w, float fw){ return 1.0 - smoothstep(w, w + fw, abs(x)); }
float aaBand(float x, float a, float b, float fw){ return smoothstep(a - fw, a, x) * (1.0 - smoothstep(b, b + fw, x)); }
void main(){
  vec2 p = vWP.xz;
  float r = length(p);
  float fw = length(fwidth(p)) * 0.75 + 1e-4;
  float ang = atan(p.y, p.x);
  float fa = fw / max(r, 0.05);
  vec3 V = normalize(cameraPosition - vWP);
  float NoV = clamp(V.y, 0.0, 1.0);
  float F = 0.05 + 0.95 * pow(1.0 - NoV, 4.0);

  vec2 suv = gl_FragCoord.xy * uResInv;
  float plat = 1.0 - smoothstep(1.44, 1.46, r);
  float grain = vnoise(p * 42.0);
  float bl = 0.012;
  vec3 soft = texture2D(uReflBlur, suv).rgb * 0.34;
  soft += (texture2D(uReflBlur, suv + vec2(0.0, bl)).rgb + texture2D(uReflBlur, suv - vec2(0.0, bl)).rgb) * 0.2;
  soft += (texture2D(uReflBlur, suv + vec2(0.0, bl * 2.4)).rgb + texture2D(uReflBlur, suv - vec2(0.0, bl * 2.4)).rgb) * 0.13;
  vec3 refl = mix(soft, texture2D(uReflTex, suv).rgb, 0.42 * plat);
  float gloss = mix(0.22 + 0.25 * grain, 0.85, plat);
  vec3 col = vec3(0.0030, 0.0030, 0.0040) * (0.6 + 0.8 * grain);
  col += refl * F * gloss;

  // contact shadows
  float sh = 1.0;
  vec2 a = p - vec2(-0.515, 0.0), b = p - vec2(0.53, 0.0);
  sh -= 0.6 * exp(-dot(a, a) / 0.012);
  sh -= 0.6 * exp(-dot(b, b) / 0.012);
  sh -= 0.35 * exp(-(p.x * p.x / 0.45 + p.y * p.y / 0.07));
  col *= clamp(sh, 0.0, 1.0);

  // engraved light: rings, ticks, rotating dashes
  float g = 0.0;
  g += aaLine(r - 1.45, 0.005, fw) * 1.2;
  g += aaLine(r - 1.495, 0.0012, fw) * 0.45;
  g += aaLine(r - 0.98, 0.0012, fw) * 0.35;
  g += aaLine(r - 0.60, 0.0010, fw) * 0.2;
  float nT = 180.0;
  float ta = ang / TAU * nT;
  float ti = floor(ta + 0.5);
  float tdist = abs(ta - ti) * (TAU / nT) * r;
  float major = step(mod(ti, 5.0), 0.5);
  float tb = aaBand(r, 1.56, mix(1.60, 1.66, major), fw);
  g += aaLine(tdist, 0.0016, fw) * tb * mix(0.35, 0.8, major);
  {
    float nD = 56.0;
    float da = (ang + uTime * 0.05) / TAU * nD;
    float id = floor(da);
    float q = fract(da);
    float ee = clamp(fa * nD / TAU, 0.002, 0.4);
    float on = step(0.42, hash11(mod(id, nD) + 3.0));
    float seg = smoothstep(0.0, ee, q) * (1.0 - smoothstep(1.0 - ee - 0.12, 1.0 - 0.12, q));
    g += on * seg * aaBand(r, 1.78, 1.79, fw) * 0.45;
  }
  {
    float nD = 40.0;
    float da = (ang - uTime * 0.03) / TAU * nD;
    float id = floor(da);
    float q = fract(da);
    float ee = clamp(fa * nD / TAU, 0.002, 0.4);
    float hsh = hash11(mod(id, nD) + 11.0);
    float seg = smoothstep(0.0, ee, q) * (1.0 - smoothstep(0.78 - ee, 0.78, q));
    g += step(0.5, hsh) * seg * aaBand(r, 2.05, 2.09, fw) * (0.12 + 0.3 * hsh);
  }
  g += (aaLine(p.x, 0.001, fw) + aaLine(p.y, 0.001, fw)) * aaBand(r, 2.2, 2.9, fw) * 0.18;
  float da2 = (r - 1.45) / 0.14;
  g += 0.10 * exp(-da2 * da2);
  col += uFloorCol * g * 0.75 * (0.35 + 0.65 * sh);

  float alpha = 1.0 - smoothstep(4.0, 7.6, r);
  gl_FragColor = vec4(col, alpha);
}
`;

G.skyFrag = /* glsl */`
varying vec3 vWP;
uniform vec3 uBgLow;
uniform vec3 uBgHigh;
void main(){
  vec3 wp = vWP; wp.y *= uMirror;
  vec3 cam = cameraPosition; cam.y *= uMirror;
  vec3 d = normalize(wp - cam);
  float h = d.y;
  vec3 col = mix(uBgLow, uBgHigh, smoothstep(-0.2, 0.7, h));
  float hz = (h - 0.03) / 0.17;
  col += uRingCol * 0.028 * exp(-hz * hz) * (0.35 + 0.95 * fbm(d.xz * 3.0 + vec2(uTime * 0.012, 0.0)));
  vec3 g = d * 170.0;
  vec3 id = floor(g);
  vec3 q = fract(g) - 0.5;
  float hh = hash31(id);
  float st = step(0.9968, hh) * (1.0 - smoothstep(0.0, 0.28, length(q + (hash33(id) - 0.5) * 0.4)));
  st *= 0.55 + 0.45 * sin(uTime * (0.8 + 3.0 * fract(hh * 91.7)) + hh * 60.0);
  col += vec3(0.85, 0.92, 1.0) * st * 1.5 * smoothstep(-0.02, 0.25, h);
  gl_FragColor = vec4(col, 1.0);
}
`;

G.eclipseFrag = /* glsl */`
varying vec3 vWP;
varying vec2 vQ;
void main(){
  float gy = vWP.y * uMirror;
  if (gy < 0.0) discard;
  float r = length(vQ);
  vec2 dir = vQ / max(r, 1e-4);
  float x = r - RING_R;
  float n1 = fbm(dir * 2.4 + vec2(uTime * 0.03, -uTime * 0.02));
  float n2 = fbm(dir * 9.0 - vec2(uTime * 0.05, uTime * 0.04) + 3.0);
  float core = exp(-x * x / (0.010 * 0.010));
  float glow = exp(-x * x / (0.055 * 0.055));
  float reach = 0.07 + 0.75 * n1 * n1 * n1;
  float outer = x > 0.0 ? exp(-x / reach) * (0.25 + 1.1 * n2 * n2) : 0.0;
  vec3 cam = cameraPosition; cam.y *= uMirror;
  vec3 w = vWP; w.y *= uMirror;
  float facing = abs(dot(normalize(cam - w), RING_N));
  outer *= smoothstep(0.0, 0.7, gy) * smoothstep(0.2, 0.75, facing);
  float innerG = x < 0.0 ? exp(x / 0.09) : 0.0;
  vec2 bd = normalize(vec2(0.60, 0.80)) - dir;
  float bead = exp(-dot(bd, bd) / 0.008);
  vec3 col = uRingHot * (core * 3.2 + glow * 0.6 + bead * glow * 5.0) + uRingCol * (outer * 0.8 + innerG * 0.4 + glow * 0.75);
  col *= uRingPow * (1.0 - smoothstep(1.9, 2.9, r));
  gl_FragColor = vec4(col, 1.0);
}
`;

G.dustVert = /* glsl */`
attribute vec4 aRnd;
uniform float uPx;
varying float vA;
void main(){
  vec3 p = position;
  p.x = mod(p.x - uTime * (0.08 + 0.25 * aRnd.z) + 4.0, 8.0) - 4.0;
  p.y += 0.06 * sin(uTime * 0.4 + aRnd.x * 40.0);
  p.z += 0.05 * cos(uTime * 0.3 + aRnd.x * 17.0);
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vec4 mv = viewMatrix * wp;
  gl_Position = projectionMatrix * mv;
  float dist = -mv.z;
  float size = 0.006 + 0.022 * aRnd.y * aRnd.y;
  gl_PointSize = clamp(uPx * size / max(dist, 0.1), 1.0, 40.0);
  vec3 w = wp.xyz; w.y *= uMirror;
  vec3 rel = w - RING_C;
  float along = dot(rel, RING_N);
  float dr = length(vec2(length(rel - along * RING_N) - RING_R, along));
  float lit = 0.22 + 1.7 * exp(-dr * 1.2) * uRingPow;
  float tw = 0.6 + 0.4 * sin(uTime * (1.0 + 2.0 * aRnd.w) + aRnd.x * 80.0);
  vA = lit * tw * (0.3 + 0.7 * aRnd.w) * smoothstep(0.2, 0.8, dist) * (1.0 - smoothstep(3.2, 4.0, abs(p.x)));
}
`;
G.dustFrag = /* glsl */`
varying float vA;
uniform vec3 uDustCol;
void main(){
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = 1.0 - smoothstep(0.0, 1.0, d);
  gl_FragColor = vec4(uDustCol * (vA * a * a * 0.8), 1.0);
}
`;

/* ------------------------------------------------------------------- post */
G.postVert = /* glsl */`
varying vec2 vUv;
void main(){
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;
G.downFrag = /* glsl */`
varying vec2 vUv;
uniform sampler2D tMap;
uniform vec2 uTexel;
uniform float uThresh;
void main(){
  vec2 t = uTexel;
  vec3 a = texture2D(tMap, vUv + t * vec2(-2.0, 2.0)).rgb;
  vec3 b = texture2D(tMap, vUv + t * vec2(0.0, 2.0)).rgb;
  vec3 c = texture2D(tMap, vUv + t * vec2(2.0, 2.0)).rgb;
  vec3 d = texture2D(tMap, vUv + t * vec2(-2.0, 0.0)).rgb;
  vec3 e = texture2D(tMap, vUv).rgb;
  vec3 f = texture2D(tMap, vUv + t * vec2(2.0, 0.0)).rgb;
  vec3 g = texture2D(tMap, vUv + t * vec2(-2.0, -2.0)).rgb;
  vec3 h = texture2D(tMap, vUv + t * vec2(0.0, -2.0)).rgb;
  vec3 i = texture2D(tMap, vUv + t * vec2(2.0, -2.0)).rgb;
  vec3 j = texture2D(tMap, vUv + t * vec2(-1.0, 1.0)).rgb;
  vec3 k = texture2D(tMap, vUv + t * vec2(1.0, 1.0)).rgb;
  vec3 l = texture2D(tMap, vUv + t * vec2(-1.0, -1.0)).rgb;
  vec3 m = texture2D(tMap, vUv + t * vec2(1.0, -1.0)).rgb;
  vec3 col = e * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + k + l + m) * 0.125;
  if (uThresh > 0.0) {
    col = min(col, vec3(40.0));
    float br = max(col.r, max(col.g, col.b));
    float knee = uThresh * 0.5;
    float s = clamp(br - uThresh + knee, 0.0, 2.0 * knee);
    s = s * s / (4.0 * knee + 1e-4);
    col *= max(s, br - uThresh) / max(br, 1e-4);
  }
  gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
}
`;
G.upFrag = /* glsl */`
varying vec2 vUv;
uniform sampler2D tMap;
uniform sampler2D tBase;
uniform vec2 uTexel;
uniform float uMix;
void main(){
  vec2 t = uTexel;
  vec3 s = texture2D(tMap, vUv + t * vec2(-1.0, 1.0)).rgb + texture2D(tMap, vUv + t * vec2(1.0, 1.0)).rgb
         + texture2D(tMap, vUv + t * vec2(-1.0, -1.0)).rgb + texture2D(tMap, vUv + t * vec2(1.0, -1.0)).rgb;
  s += 2.0 * (texture2D(tMap, vUv + t * vec2(0.0, 1.0)).rgb + texture2D(tMap, vUv + t * vec2(0.0, -1.0)).rgb
         + texture2D(tMap, vUv + t * vec2(1.0, 0.0)).rgb + texture2D(tMap, vUv + t * vec2(-1.0, 0.0)).rgb);
  s += 4.0 * texture2D(tMap, vUv).rgb;
  s /= 16.0;
  gl_FragColor = vec4(mix(texture2D(tBase, vUv).rgb, s, uMix), 1.0);
}
`;
G.streakFrag = /* glsl */`
varying vec2 vUv;
uniform sampler2D tMap;
uniform vec2 uStep;
void main(){
  vec3 s = texture2D(tMap, vUv).rgb * 0.20;
  s += (texture2D(tMap, vUv + uStep).rgb + texture2D(tMap, vUv - uStep).rgb) * 0.16;
  s += (texture2D(tMap, vUv + uStep * 2.0).rgb + texture2D(tMap, vUv - uStep * 2.0).rgb) * 0.12;
  s += (texture2D(tMap, vUv + uStep * 3.0).rgb + texture2D(tMap, vUv - uStep * 3.0).rgb) * 0.08;
  s += (texture2D(tMap, vUv + uStep * 4.0).rgb + texture2D(tMap, vUv - uStep * 4.0).rgb) * 0.04;
  gl_FragColor = vec4(s, 1.0);
}
`;
G.finalFrag = /* glsl */`
varying vec2 vUv;
uniform sampler2D tScene;
uniform sampler2D tBloom;
uniform sampler2D tStreak;
uniform float uBloom;
uniform float uStreak;
uniform vec3 uStreakTint;
uniform float uExposure;
uniform float uFade;
uniform float uTime;
uniform float uCA;
uniform vec3 uGrade;
float hash21(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void main(){
  vec2 c = vUv - 0.5;
  float ca = uCA * dot(c, c);
  vec3 col;
  col.r = texture2D(tScene, vUv + c * ca).r;
  col.g = texture2D(tScene, vUv).g;
  col.b = texture2D(tScene, vUv - c * ca).b;
  col += texture2D(tBloom, vUv).rgb * uBloom;
  col += texture2D(tStreak, vUv).rgb * uStreakTint * uStreak;
  col *= uExposure * uFade;
  float vg = length(c * vec2(1.0, 0.92));
  col *= mix(1.0, 1.0 - smoothstep(0.28, 0.95, vg), 0.62);
  col = aces(col * uGrade);
  col = pow(col, vec3(1.0 / 2.2));
  col += (hash21(gl_FragCoord.xy + fract(uTime) * 311.0) - 0.5) * 0.028;
  gl_FragColor = vec4(col, 1.0);
}
`;
})();
