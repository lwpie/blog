/* Procedural geometry kit: spline lofts for the bird, cut-crystal builders for the bike. */
(function () {
'use strict';
if (!window.THREE) return;
const T = THREE;
const PB = (window.PB = window.PB || {});
const V3 = T.Vector3;
const geo = (PB.geo = {});

geo.rng = function (seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

function mkGeo(pos, nor, uv, idx) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.BufferAttribute(nor, 3));
  g.setAttribute('uv', new T.BufferAttribute(uv, 2));
  if (idx) g.setIndex(new T.BufferAttribute(idx, 1));
  return g;
}

function cr(p0, p1, p2, p3, u) {
  const u2 = u * u, u3 = u2 * u;
  return 0.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 + (-p0 + 3 * p1 - 3 * p2 + p3) * u3);
}
// Catmull-Rom through control rows (every channel: centre and radii alike)
function rowsAt(rows, t) {
  const n = rows.length;
  const x = Math.min(Math.max(t, 0), 1) * (n - 1);
  let i = Math.floor(x);
  if (i >= n - 1) i = n - 2;
  const u = x - i;
  const a = rows[Math.max(i - 1, 0)], b = rows[i], c = rows[i + 1], d = rows[Math.min(i + 2, n - 1)];
  const out = new Array(b.length);
  for (let k = 0; k < b.length; k++) out[k] = cr(a[k], b[k], c[k], d[k], u);
  return out;
}
geo.rowsAt = rowsAt;

const ellipse = (r, ang) => {
  const c = Math.cos(ang), s = Math.sin(ang);
  return [Math.max(r[3], 0) * c, Math.max(s >= 0 ? r[4] : r[5], 0) * s];
};
const circle = (r, ang) => [Math.max(r[3], 0) * Math.cos(ang), Math.max(r[3], 0) * Math.sin(ang)];

/* Loft a cross-section along a spline. rows: [x,y,z, w, up, down] (or [x,y,z,r] with round:true). */
geo.sweep = function (o) {
  const rows = o.rows, nA = o.nAlong, nR = o.nAround;
  const sec = o.section || (o.round ? circle : ellipse);
  const hint = o.side || [0, 0, 1];
  const C = [], R = [];
  for (let i = 0; i <= nA; i++) {
    const r = rowsAt(rows, i / nA);
    R.push(r); C.push(new V3(r[0], r[1], r[2]));
  }
  const W = nR + 1;
  const pos = new Float32Array((nA + 1) * W * 3), nor = new Float32Array(pos.length), uv = new Float32Array((nA + 1) * W * 2);
  const Tn = new V3(), B = new V3(hint[0], hint[1], hint[2]), N = new V3();
  const tangents = [];
  for (let i = 0; i <= nA; i++) {
    Tn.subVectors(C[Math.min(i + 1, nA)], C[Math.max(i - 1, 0)]).normalize();
    B.addScaledVector(Tn, -B.dot(Tn));
    if (B.lengthSq() < 1e-10) { B.set(1, 0, 0); B.addScaledVector(Tn, -B.dot(Tn)); }
    B.normalize();
    N.crossVectors(B, Tn);
    tangents.push(Tn.clone());
    for (let j = 0; j <= nR; j++) {
      const ang = ((j % nR) / nR) * Math.PI * 2;
      const s = sec(R[i], ang, i / nA);
      const k = (i * W + j) * 3;
      pos[k] = C[i].x + B.x * s[0] + N.x * s[1];
      pos[k + 1] = C[i].y + B.y * s[0] + N.y * s[1];
      pos[k + 2] = C[i].z + B.z * s[0] + N.z * s[1];
      const q = (i * W + j) * 2;
      uv[q] = j / nR; uv[q + 1] = i / nA;
    }
  }
  const P = (i, j, out) => { const k = (i * W + (((j % nR) + nR) % nR)) * 3; return out.set(pos[k], pos[k + 1], pos[k + 2]); };
  const a = new V3(), b = new V3(), dA = new V3(), dL = new V3(), n = new V3();
  for (let i = 0; i <= nA; i++) {
    for (let j = 0; j <= nR; j++) {
      P(i, j + 1, a); P(i, j - 1, b); dA.subVectors(a, b);
      P(Math.min(i + 1, nA), j, a); P(Math.max(i - 1, 0), j, b); dL.subVectors(a, b);
      n.crossVectors(dL, dA);
      if (n.lengthSq() < 1e-16) n.copy(tangents[i]).multiplyScalar(i < nA / 2 ? -1 : 1);
      n.normalize();
      const k = (i * W + j) * 3;
      nor[k] = n.x; nor[k + 1] = n.y; nor[k + 2] = n.z;
    }
  }
  const idx = new Uint32Array(nA * nR * 6);
  let q = 0;
  for (let i = 0; i < nA; i++) for (let j = 0; j < nR; j++) {
    const p0 = i * W + j, p1 = p0 + 1, p2 = p0 + W, p3 = p2 + 1;
    idx[q++] = p0; idx[q++] = p2; idx[q++] = p1;
    idx[q++] = p1; idx[q++] = p2; idx[q++] = p3;
  }
  return mkGeo(pos, nor, uv, idx);
};

/* Merge indexed/non-indexed geometries that carry position + normal (+ uv). */
geo.merge = function (list) {
  let nv = 0, ni = 0;
  for (const g of list) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), idx = new Uint32Array(ni);
  let vo = 0, io = 0;
  for (const g of list) {
    const n = g.attributes.position.count;
    pos.set(g.attributes.position.array, vo * 3);
    nor.set(g.attributes.normal.array, vo * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, vo * 2);
    if (g.index) { const a = g.index.array; for (let k = 0; k < a.length; k++) idx[io++] = a[k] + vo; }
    else for (let k = 0; k < n; k++) idx[io++] = vo + k;
    vo += n;
  }
  return mkGeo(pos, nor, uv, idx);
};

const _m = new T.Matrix4(), _q = new T.Quaternion(), _s = new V3(), _p = new V3(), _y = new V3(0, 1, 0);
/* place a primitive: position, euler rotation, scale (scale is baked, normals stay correct) */
geo.at = function (g, pos, rot, scl) {
  _q.setFromEuler(new T.Euler(rot ? rot[0] : 0, rot ? rot[1] : 0, rot ? rot[2] : 0));
  _s.set(1, 1, 1);
  if (scl !== undefined) { if (typeof scl === 'number') _s.set(scl, scl, scl); else _s.set(scl[0], scl[1], scl[2]); }
  _p.set(pos[0], pos[1], pos[2]);
  g.applyMatrix4(_m.compose(_p, _q, _s));
  return g;
};
/* cylinder from a to b */
geo.rod = function (a, b, r0, r1, radial) {
  const d = new V3().subVectors(b, a);
  const len = d.length();
  const g = new T.CylinderGeometry(r1 === undefined ? r0 : r1, r0, len, radial || 8, 1);
  _q.setFromUnitVectors(_y, d.normalize());
  _p.addVectors(a, b).multiplyScalar(0.5);
  g.applyMatrix4(_m.compose(_p, _q, _s.set(1, 1, 1)));
  return g;
};

/* ---------------------------------------------------------------- flat-shaded builder */
const _e1 = new V3(), _e2 = new V3(), _n = new V3(), _c = new V3();
class Flat {
  constructor(seed) { this.p = []; this.b = []; this.rnd = geo.rng(seed || 1); this.edges = true; this.m = null; }
  tri(a, b, c) {
    if (this.m) { a = a.clone().applyMatrix4(this.m); b = b.clone().applyMatrix4(this.m); c = c.clone().applyMatrix4(this.m); }
    this.p.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    if (this.edges) this.b.push(1, 0, 0, 0, 1, 0, 0, 0, 1); else this.b.push(1, 1, 1, 1, 1, 1, 1, 1, 1);
  }
  // wind so the face looks away from ref
  triOut(a, b, c, ref) {
    _n.crossVectors(_e1.subVectors(b, a), _e2.subVectors(c, a));
    _c.copy(a).add(b).add(c).multiplyScalar(1 / 3).sub(ref);
    if (_n.dot(_c) < 0) this.tri(a, c, b); else this.tri(a, b, c);
  }
  // wind so the face looks along dir
  triDir(a, b, c, dir) {
    _n.crossVectors(_e1.subVectors(b, a), _e2.subVectors(c, a));
    if (_n.dot(dir) < 0) this.tri(a, c, b); else this.tri(a, b, c);
  }
  addGeo(g, m) {
    const pa = g.attributes.position, idx = g.index ? g.index.array : null;
    const n = idx ? idx.length : pa.count;
    const flip = m && m.determinant() < 0;
    const v = [new V3(), new V3(), new V3()];
    for (let k = 0; k < n; k += 3) {
      for (let j = 0; j < 3; j++) { v[j].fromBufferAttribute(pa, idx ? idx[k + j] : k + j); if (m) v[j].applyMatrix4(m); }
      if (flip) this.tri(v[0], v[2], v[1]); else this.tri(v[0], v[1], v[2]);
    }
    return this;
  }
  get count() { return this.p.length / 9; }
  build() {
    const n = this.p.length / 9;
    const pos = new Float32Array(this.p), nor = new Float32Array(n * 9), bary = new Float32Array(this.b), rnd = new Float32Array(n * 9), uv = new Float32Array(n * 6);
    for (let t = 0; t < n; t++) {
      const k = t * 9;
      _e1.set(pos[k + 3] - pos[k], pos[k + 4] - pos[k + 1], pos[k + 5] - pos[k + 2]);
      _e2.set(pos[k + 6] - pos[k], pos[k + 7] - pos[k + 1], pos[k + 8] - pos[k + 2]);
      _n.crossVectors(_e1, _e2).normalize();
      const r0 = this.rnd(), r1 = this.rnd(), r2 = this.rnd();
      for (let j = 0; j < 3; j++) {
        nor[k + j * 3] = _n.x; nor[k + j * 3 + 1] = _n.y; nor[k + j * 3 + 2] = _n.z;
        rnd[k + j * 3] = r0; rnd[k + j * 3 + 1] = r1; rnd[k + j * 3 + 2] = r2;
      }
    }
    const g = mkGeo(pos, nor, uv, null);
    g.setAttribute('aBary', new T.BufferAttribute(bary, 3));
    g.setAttribute('aRnd', new T.BufferAttribute(rnd, 3));
    return g;
  }
}
geo.Flat = Flat;

/* rings of vertices joined as antiprism bands: every band is a row of triangular facets */
function connectRings(flat, rings, centers, closed) {
  const n = rings.length, sides = rings[0].length, segs = closed ? n : n - 1;
  const ref = new V3(), cen = new V3();
  const fn = typeof centers === 'function' ? centers : null;
  const out = (a, b, c) => {
    if (fn) { cen.copy(a).add(b).add(c).multiplyScalar(1 / 3); flat.triOut(a, b, c, fn(cen, ref)); }
    else flat.triOut(a, b, c, ref);
  };
  for (let i = 0; i < segs; i++) {
    const L = rings[i], U = rings[(i + 1) % n];
    if (!fn) ref.copy(centers[i]).add(centers[(i + 1) % n]).multiplyScalar(0.5);
    const even = i % 2 === 0;
    for (let j = 0; j < sides; j++) {
      const j1 = (j + 1) % sides;
      if (even) { out(L[j], U[j], L[j1]); out(U[j], U[j1], L[j1]); }
      else { out(L[j], U[j1], L[j1]); out(U[j], U[j1], L[j]); }
    }
  }
}
geo.connectRings = connectRings;

/* crystal tube along a polyline. rad: number | fn(t,i) -> number | [side, up] */
geo.crystalPath = function (flat, pts, rad, sides, o) {
  o = o || {};
  const n = pts.length, closed = !!o.closed;
  const hint = o.side || [0, 0, 1];
  const B = new V3(hint[0], hint[1], hint[2]), Tn = new V3(), N = new V3();
  const rings = [];
  for (let i = 0; i < n; i++) {
    const a = closed ? pts[(i - 1 + n) % n] : pts[Math.max(i - 1, 0)];
    const b = closed ? pts[(i + 1) % n] : pts[Math.min(i + 1, n - 1)];
    Tn.subVectors(b, a).normalize();
    B.addScaledVector(Tn, -B.dot(Tn));
    if (B.lengthSq() < 1e-10) { B.set(1, 0, 0); B.addScaledVector(Tn, -B.dot(Tn)); if (B.lengthSq() < 1e-10) { B.set(0, 1, 0); B.addScaledVector(Tn, -B.dot(Tn)); } }
    B.normalize();
    N.crossVectors(B, Tn);
    const r = typeof rad === 'function' ? rad(n > 1 ? i / (n - 1) : 0, i) : rad;
    const rs = Array.isArray(r) ? r[0] : r, ru = Array.isArray(r) ? r[1] : r;
    const off = ((i % 2) * 0.5 + (o.phase || 0)) * (Math.PI * 2 / sides);
    const ring = [];
    for (let j = 0; j < sides; j++) {
      const ang = (j / sides) * Math.PI * 2 + off;
      ring.push(new V3().copy(pts[i]).addScaledVector(B, rs * Math.cos(ang)).addScaledVector(N, ru * Math.sin(ang)));
    }
    rings.push(ring);
  }
  connectRings(flat, rings, pts, closed);
  if (!closed && o.caps !== false) {
    const cap = (ring, c, inner, k) => {
      const tip = c.clone();
      if (o.point) tip.addScaledVector(new V3().subVectors(c, inner).normalize(), o.point * k);
      for (let j = 0; j < ring.length; j++) flat.triOut(tip, ring[j], ring[(j + 1) % ring.length], inner);
    };
    cap(rings[0], pts[0], pts[1], 1);
    cap(rings[n - 1], pts[n - 1], pts[n - 2], 1);
  }
};
geo.crystalTube = function (flat, a, b, r0, r1, sides, seg, o) {
  const len = a.distanceTo(b);
  const n = Math.max(1, Math.round(len / (seg || 0.05)));
  const pts = [];
  for (let i = 0; i <= n; i++) pts.push(new V3().lerpVectors(a, b, i / n));
  const lerp = (x, y, t) => (Array.isArray(x) ? [x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t] : x + (y - x) * t);
  geo.crystalPath(flat, pts, (t) => lerp(r0, r1, t), sides || 6, o);
};

/* faceted solid of revolution about Z: profile [[r,z],...] is a closed loop with an even point count */
geo.crystalLathe = function (flat, profile, segs) {
  const rings = [];
  let rc = 0, zc = 0;
  for (const p of profile) { rc += p[0]; zc += p[1]; }
  rc /= profile.length; zc /= profile.length;
  for (let i = 0; i < profile.length; i++) {
    const ring = [];
    const off = (i % 2) * Math.PI / segs;
    for (let k = 0; k < segs; k++) {
      const a = (k / segs) * Math.PI * 2 + off;
      ring.push(new V3(profile[i][0] * Math.cos(a), profile[i][0] * Math.sin(a), profile[i][1]));
    }
    rings.push(ring);
  }
  connectRings(flat, rings, (c, out) => { const a = Math.atan2(c.y, c.x); return out.set(rc * Math.cos(a), rc * Math.sin(a), zc); }, true);
};

/* toothed ring in the XY plane; valleys sit at k * 2PI/N so chain rollers seat in them */
geo.gear = function (flat, N, Rp, th, innerR, o) {
  o = o || {};
  const tau = (Math.PI * 2) / N;
  const Rroot = Rp - (o.root || 0.0048), Rtip = Rp + (o.tip || 0.004);
  const out = [];
  for (let k = 0; k < N; k++) {
    for (const f of [[0.20, Rroot], [0.38, Rtip], [0.62, Rtip], [0.80, Rroot]]) {
      const a = (k + f[0]) * tau;
      out.push([Math.cos(a) * f[1], Math.sin(a) * f[1], a]);
    }
  }
  const zf = th / 2, M = out.length;
  const zp = new V3(0, 0, 1), zn = new V3(0, 0, -1), O = new V3(0, 0, 0);
  const P = (x, y, z) => new V3(x, y, z);
  for (let i = 0; i < M; i++) {
    const a = out[i], b = out[(i + 1) % M];
    const ia = [Math.cos(a[2]) * innerR, Math.sin(a[2]) * innerR], ib = [Math.cos(b[2]) * innerR, Math.sin(b[2]) * innerR];
    const bev = o.bevel || 0;
    const ma = [Math.cos(a[2]) * (innerR + Rroot) * 0.5, Math.sin(a[2]) * (innerR + Rroot) * 0.5];
    const mb = [Math.cos(b[2]) * (innerR + Rroot) * 0.5, Math.sin(b[2]) * (innerR + Rroot) * 0.5];
    for (const sgn of [1, -1]) {
      const z = zf * sgn, zm = (zf + bev) * sgn, d = sgn > 0 ? zp : zn;
      // two bands per face so a bevel ridge can run round the ring (rose cut)
      flat.triDir(P(a[0], a[1], z), P(b[0], b[1], z), P(mb[0], mb[1], zm), d);
      flat.triDir(P(a[0], a[1], z), P(mb[0], mb[1], zm), P(ma[0], ma[1], zm), d);
      flat.triDir(P(ma[0], ma[1], zm), P(mb[0], mb[1], zm), P(ib[0], ib[1], z), d);
      flat.triDir(P(ma[0], ma[1], zm), P(ib[0], ib[1], z), P(ia[0], ia[1], z), d);
    }
    flat.triOut(P(a[0], a[1], zf), P(b[0], b[1], zf), P(b[0], b[1], -zf), O);
    flat.triOut(P(a[0], a[1], zf), P(b[0], b[1], -zf), P(a[0], a[1], -zf), O);
    const far = P(ia[0] * 4, ia[1] * 4, 0);
    flat.triOut(P(ia[0], ia[1], zf), P(ib[0], ib[1], zf), P(ib[0], ib[1], -zf), far);
    flat.triOut(P(ia[0], ia[1], zf), P(ib[0], ib[1], -zf), P(ia[0], ia[1], -zf), far);
  }
};

/* one feather: unit length along +X, width along Z (unit), upper face +Y */
geo.feather = function (nu, nw) {
  nu = nu || 12; nw = nw || 3;
  const cols = nw * 2 + 1;
  const pos = new Float32Array((nu + 1) * cols * 3), uv = new Float32Array((nu + 1) * cols * 2);
  for (let i = 0; i <= nu; i++) {
    const u = i / nu;
    let w = Math.pow(Math.max(Math.sin(Math.PI * Math.pow(u, 1.16)), 0), 0.7) * 0.5;
    w = Math.max(w, 0.03 * (1 - u));
    if (i === nu) w = 0.004;
    for (let j = 0; j < cols; j++) {
      const s = (j - nw) / nw;
      const z = s * w;
      const y = -0.077 * s * s * (w * 2) - 0.10 * u * u + 0.012 * (1 - Math.abs(s)) * (1 - Math.abs(s)) * (1 - u);
      const k = (i * cols + j) * 3;
      pos[k] = u; pos[k + 1] = y; pos[k + 2] = z;
      uv[(i * cols + j) * 2] = u; uv[(i * cols + j) * 2 + 1] = s * 0.5 + 0.5;
    }
  }
  const idx = [];
  for (let i = 0; i < nu; i++) for (let j = 0; j < cols - 1; j++) {
    const a = i * cols + j, b = a + 1, c = a + cols, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  const g = mkGeo(pos, new Float32Array(pos.length), uv, new Uint32Array(idx));
  g.computeVertexNormals();
  return g;
};

/* instance matrix for a feather: root, direction, upper-face hint, length, width, roll */
const _X = new V3(), _Y = new V3(), _Z = new V3(), _Y2 = new V3(), _Z2 = new V3();
geo.featherMatrix = function (out, root, dir, up, len, wid, roll) {
  _X.copy(dir).normalize();
  _Z.crossVectors(_X, up).normalize();
  _Y.crossVectors(_Z, _X);
  const c = Math.cos(roll || 0), s = Math.sin(roll || 0);
  _Y2.copy(_Y).multiplyScalar(c).addScaledVector(_Z, s);
  _Z2.copy(_Z).multiplyScalar(c).addScaledVector(_Y, -s);
  out.makeBasis(_X.multiplyScalar(len), _Y2.multiplyScalar(len), _Z2.multiplyScalar(wid));
  out.setPosition(root);
  return out;
};

/* two-bone IK: joint position for a limb root->target with segment lengths l1,l2 bending toward pole */
geo.ik = function (root, target, l1, l2, pole, out) {
  const d = new V3().subVectors(target, root);
  let len = d.length();
  const max = (l1 + l2) * 0.9995;
  if (len > max) len = max;
  const u = d.normalize();
  const a = (l1 * l1 - l2 * l2 + len * len) / (2 * len);
  const h = Math.sqrt(Math.max(l1 * l1 - a * a, 0));
  const n = new V3().copy(pole).addScaledVector(u, -pole.dot(u)).normalize();
  return out.copy(root).addScaledVector(u, a).addScaledVector(n, h);
};
})();
