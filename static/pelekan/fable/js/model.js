/* The sculpture: a platinum pelican on a diamond bicycle. Units are metres, +X is forward, +Z is the drive side. */
(function () {
'use strict';
if (!window.THREE) return;
const T = THREE;
const PB = window.PB, G = PB.glsl, geo = PB.geo;
const V3 = T.Vector3;
const v = (x, y, z) => new V3(x, y, z || 0);

PB.buildModel = function (U) {
  const world = new T.Group();   // everything the floor mirrors
  const rig = new T.Group();     // bike + rider (sways as one)
  world.add(rig);
  const materials = [];
  const diamondMeshes = [];
  const glints = [];
  const stats = { feathers: 0, links: 0, facets: 0 };

  /* ------------------------------------------------------------ materials */
  const uni = (own) => { const o = {}; for (const k in U) o[k] = U[k]; for (const k in own) o[k] = own[k]; return o; };
  const val = (x) => ({ value: x });
  function metal(o) {
    const m = new T.ShaderMaterial({
      uniforms: uni({
        uF0: o.f0, uF0b: o.f0b || o.f0, uRough: val(o.rough === undefined ? 0.04 : o.rough),
        uPattern: val(o.pattern || 0), uPatScale: val(new T.Vector2(o.scale ? o.scale[0] : 1, o.scale ? o.scale[1] : 1)),
        uPatRange: val(new T.Vector2(o.range ? o.range[0] : -1, o.range ? o.range[1] : 2)),
        uBump: val(o.bump || 0), uIrid: o.irid || val(0), uFill: val(o.fill === undefined ? 0.06 : o.fill), uTrans: val(o.trans || 0), uFres: val(o.fres === undefined ? 0.7 : o.fres),
        uPivot: val(o.pivot || new V3()), uBend: val(new T.Vector2()), uFlutter: U.uFlutter, uJiggle: val(1)
      }),
      vertexShader: G.common + G.metalVert, fragmentShader: G.common + G.metalFrag,
      defines: o.defines || {}, side: o.side || T.FrontSide
    });
    materials.push(m);
    return m;
  }
  function gem(o) {
    const m = new T.ShaderMaterial({
      uniforms: uni({
        uTransmit: o.transmit || U.uTransmit, uScene: o.transmit ? val(null) : U.uScene, uGemTint: o.tint || U.uGemTint, uDisp: val(o.disp === undefined ? 0.07 : o.disp),
        uFacet: val(o.facet || 38)
      }),
      vertexShader: G.common + G.gemVert, fragmentShader: G.common + G.gemFrag
    });
    materials.push(m);
    return m;
  }
  const M = {
    body: metal({ f0: U.uPlat, rough: 0.035, pattern: 1, scale: [30, 26], bump: 0.0022 }),
    neck: metal({ f0: U.uPlat, rough: 0.03, pattern: 2, scale: [1, 46], range: [0.06, 0.585], bump: 0.0014, defines: { BEND: 1 } }),
    plain: metal({ f0: U.uPlat, rough: 0.025 }),
    thigh: metal({ f0: U.uPlat, rough: 0.035, pattern: 1, scale: [14, 9], bump: 0.0016 }),
    shin: metal({ f0: U.uPlat, rough: 0.03, pattern: 2, scale: [1, 14], range: [-1, 2], bump: 0.001 }),
    gold: metal({ f0: U.uGold, rough: 0.10, fill: 0.18 }),
    chain: metal({ f0: U.uGold, rough: 0.16, fill: 0.30 }),
    beak: metal({ f0: U.uGold, rough: 0.07, pattern: 4, scale: [22, 1], bump: 0.0005, fill: 0.20 }),
    pouch: metal({ f0: U.uCopper, rough: 0.14, pattern: 3, scale: [34, 30], bump: 0.0015, fill: 0.34, trans: 0.7, fres: 0.5, defines: { JIGGLE: 1 } }),
    feather: metal({ f0: U.uGold, f0b: U.uGoldDeep, rough: 0.15, pattern: 5, scale: [30, 12], bump: 0.0009, fill: 0.20, trans: 0.3, fres: 0.3, irid: U.uIrid, defines: { FEATHER: 1 }, side: T.DoubleSide }),
    diamond: gem({}),
    eye: gem({ transmit: val(0), tint: U.uEyeTint, disp: 0.03, facet: 90 })
  };
  const glintMat = new T.ShaderMaterial({
    uniforms: uni({ uGlintCol: U.uGlintCol }),
    vertexShader: G.common + G.glintVert, fragmentShader: G.common + G.glintFrag,
    blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, depthWrite: false, transparent: true
  });

  const _zq = new V3(0, 0, 1), _xq = new V3(1, 0, 0), _one = new V3(1, 1, 1);
  // torus whose axis runs along dir
  const hoop = (c, dir, R, r) => { const g = new T.TorusGeometry(R, r, 10, 32); g.applyMatrix4(new T.Matrix4().compose(c, new T.Quaternion().setFromUnitVectors(_zq, dir.clone().normalize()), _one)); return g; };
  // ellipsoid whose long axis runs along dir
  const blob = (c, dir, sx, sy, sz) => { const g = new T.SphereGeometry(1, 20, 14); g.applyMatrix4(new T.Matrix4().compose(c, new T.Quaternion().setFromUnitVectors(_xq, dir.clone().normalize()), new V3(sx, sy, sz))); return g; };
  const add = (parent, g, mat) => { const m = new T.Mesh(g, mat); m.frustumCulled = false; parent.add(m); return m; };
  function addGlints(mesh, count, seed) {
    const pa = mesh.geometry.attributes.position, na = mesh.geometry.attributes.normal;
    const tris = pa.count / 3, rnd = geo.rng(seed);
    const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), sd = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const t = Math.floor(rnd() * tris) * 3;
      for (let k = 0; k < 3; k++) {
        const get = k === 0 ? 'getX' : k === 1 ? 'getY' : 'getZ';
        pos[i * 3 + k] = (pa[get](t) + pa[get](t + 1) + pa[get](t + 2)) / 3;
        nor[i * 3 + k] = na[get](t);
      }
      sd[i] = rnd();
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    g.setAttribute('aN', new T.BufferAttribute(nor, 3));
    g.setAttribute('aSeed', new T.BufferAttribute(sd, 1));
    const p = new T.Points(g, glintMat);
    p.frustumCulled = false; p.renderOrder = 6;
    mesh.add(p);
    glints.push(p);
  }

  /* ================================================================ BIKE */
  const WR = 0.34, CR = 0.165, CHZ = 0.045;
  // an easy 32:20 gear keeps the wheels under 5 degrees a frame at 60 Hz, so the cut facets read as turning, not strobing
  const Nf = 32, Nr = 20, PITCH = 0.016;
  const Rf = (Nf * PITCH) / (Math.PI * 2), Rr = (Nr * PITCH) / (Math.PI * 2);
  const BB = v(-0.10, 0.30, 0);
  const AF = v(0.53, WR, 0);
  // rear axle distance chosen so the chain closes on a whole, even number of links
  const chainLen = (d) => { const b = Math.asin((Rf - Rr) / d); return Rf * (Math.PI + 2 * b) + Rr * (Math.PI - 2 * b) + 2 * d * Math.cos(b); };
  const nLinks = 2 * Math.round(chainLen(0.415) / PITCH / 2);
  let lo = 0.36, hi = 0.48;
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (chainLen(mid) < nLinks * PITCH) lo = mid; else hi = mid; }
  const stay = (lo + hi) / 2;
  const AR = v(BB.x - Math.sqrt(stay * stay - (WR - BB.y) * (WR - BB.y)), WR, 0);
  stats.links = nLinks;

  const STdir = v(-Math.cos(73 * Math.PI / 180), Math.sin(73 * Math.PI / 180), 0);
  const STtop = BB.clone().addScaledVector(STdir, 0.36);
  const HTbot = v(0.385, 0.70, 0), HTtop = v(0.345, 0.83, 0);
  const HTdir = new V3().subVectors(HTtop, HTbot).normalize();
  const crown = HTbot.clone().addScaledVector(HTdir, -0.016);
  const barC = v(0.44, 0.905, 0);
  const tube = (f, a, b, r0, r1, o) => geo.crystalTube(f, a, b, r0, r1 === undefined ? r0 : r1, 6, 0.05, o);

  // --- frame (diamond)
  const fF = new geo.Flat(11);
  tube(fF, BB, STtop, 0.023, 0.020);
  tube(fF, v(-0.197, 0.618, 0), v(0.350, 0.812, 0), 0.019, 0.019);
  tube(fF, v(0.381, 0.712, 0), BB, 0.024, 0.027);
  tube(fF, HTbot, HTtop, 0.028, 0.028);
  tube(fF, STtop, STtop.clone().addScaledVector(STdir, 0.085), 0.015, 0.015);
  tube(fF, v(crown.x, crown.y, -0.064), v(crown.x, crown.y, 0.064), 0.017, 0.017, { side: [1, 0, 0] });
  tube(fF, HTtop.clone().addScaledVector(HTdir, 0.004), HTtop.clone().addScaledVector(HTdir, 0.034), 0.019, 0.019);
  tube(fF, HTtop.clone().addScaledVector(HTdir, 0.028), barC, 0.017, 0.015);
  for (const s of [1, -1]) {
    tube(fF, v(-0.200, 0.625, 0.014 * s), v(AR.x, AR.y, 0.058 * s), 0.011, 0.009);
    tube(fF, v(BB.x - 0.012, BB.y, 0.034 * s), v(AR.x, AR.y, 0.058 * s), 0.014, 0.010);
    const c0 = v(crown.x, crown.y, 0.054 * s), c1 = v(0.454, 0.476, 0.057 * s), c2 = v(AF.x, AF.y, 0.058 * s);
    const blade = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8, a = (1 - t) * (1 - t), b = 2 * t * (1 - t), c = t * t;
      blade.push(v(a * c0.x + b * c1.x + c * c2.x, a * c0.y + b * c1.y + c * c2.y, a * c0.z + b * c1.z + c * c2.z));
    }
    geo.crystalPath(fF, blade, (t) => 0.017 - 0.007 * t, 6);
  }
  // drop bar
  const half = [[0.44, 0.905, 0.10], [0.445, 0.905, 0.165], [0.475, 0.905, 0.20], [0.53, 0.902, 0.205], [0.572, 0.868, 0.205], [0.575, 0.815, 0.205], [0.545, 0.775, 0.205], [0.48, 0.765, 0.205]];
  const barPts = [];
  for (let i = half.length - 1; i >= 0; i--) barPts.push(v(half[i][0], half[i][1], -half[i][2]));
  barPts.push(barC.clone());
  for (const h of half) barPts.push(v(h[0], h[1], h[2]));
  geo.crystalPath(fF, new T.CatmullRomCurve3(barPts, false, 'centripetal').getSpacedPoints(64), 0.0125, 6, { side: [1, 0, 0] });
  const frame = add(rig, fF.build(), M.diamond);
  diamondMeshes.push(frame);
  addGlints(frame, 320, 5);
  stats.facets += fF.count;

  // --- frame fittings (gold)
  const fit = [];
  const ball = (p, r) => geo.at(new T.SphereGeometry(r, 18, 12), [p.x, p.y, p.z]);
  fit.push(geo.rod(HTbot.clone().addScaledVector(HTdir, -0.012), HTbot.clone().addScaledVector(HTdir, 0.006), 0.033, 0.033, 20));
  fit.push(geo.rod(HTtop.clone().addScaledVector(HTdir, -0.006), HTtop.clone().addScaledVector(HTdir, 0.010), 0.033, 0.030, 20));
  fit.push(geo.rod(v(BB.x, BB.y, -0.040), v(BB.x, BB.y, 0.040), 0.037, 0.037, 24));
  fit.push(geo.rod(STtop.clone().addScaledVector(STdir, -0.010), STtop.clone().addScaledVector(STdir, 0.008), 0.027, 0.027, 18));
  fit.push(ball(barC, 0.024));
  fit.push(ball(v(-0.198, 0.622, 0), 0.027));
  for (const s of [1, -1]) {
    fit.push(ball(v(AR.x, AR.y, 0.066 * s), 0.015), ball(v(AF.x, AF.y, 0.066 * s), 0.015));
    fit.push(ball(v(0.48, 0.765, 0.205 * s), 0.017));
    fit.push(geo.rod(v(0.505, 0.9035, 0.2035 * s), v(0.548, 0.893, 0.205 * s), 0.0165, 0.0165, 14));
  }
  // saddle
  fit.push(geo.sweep({
    rows: [[-0.378, 0.736, 0, 0, 0, 0], [-0.362, 0.738, 0, 0.060, 0.012, 0.020], [-0.30, 0.740, 0, 0.074, 0.014, 0.026], [-0.20, 0.738, 0, 0.046, 0.013, 0.022], [-0.12, 0.735, 0, 0.022, 0.012, 0.016], [-0.085, 0.732, 0, 0, 0, 0]],
    nAlong: 26, nAround: 18
  }));
  add(rig, geo.merge(fit), M.gold);

  // --- wheels
  const fW = new geo.Flat(23);
  {
    const pts = [];
    const n = 36;
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; pts.push(v(Math.cos(a) * 0.321, Math.sin(a) * 0.321, 0)); }
    geo.crystalPath(fW, pts, 0.019, 6, { closed: true });
    geo.crystalLathe(fW, [[0.304, 0.013], [0.304, -0.013], [0.290, -0.0145], [0.262, -0.004], [0.262, 0.004], [0.290, 0.0145]], 32);
  }
  const wheelGeo = fW.build();
  stats.facets += fW.count * 2;
  const hubParts = (rear) => {
    const g = [];
    g.push(geo.rod(v(0, 0, -0.034), v(0, 0, 0.034), 0.017, 0.017, 16));
    g.push(geo.rod(v(0, 0, -0.036), v(0, 0, -0.030), 0.036, 0.036, 24), geo.rod(v(0, 0, 0.030), v(0, 0, 0.036), 0.036, 0.036, 24));
    g.push(geo.rod(v(0, 0, -0.064), v(0, 0, 0.064), 0.008, 0.008, 10));
    const nS = 20;
    for (let k = 0; k < nS; k++) {
      const sd = k % 2 ? 1 : -1;
      const a0 = (k / nS) * Math.PI * 2, a1 = a0 + (k % 4 < 2 ? 0.42 : -0.42);
      g.push(geo.rod(v(0.032 * Math.cos(a0), 0.032 * Math.sin(a0), 0.033 * sd), v(0.266 * Math.cos(a1), 0.266 * Math.sin(a1), 0), 0.0026, 0.0026, 5));
    }
    return geo.merge(g);
  };
  const wheels = [];
  for (const rear of [false, true]) {
    const grp = new T.Group();
    grp.position.copy(rear ? AR : AF);
    rig.add(grp);
    const dm = add(grp, wheelGeo, M.diamond);
    diamondMeshes.push(dm);
    addGlints(dm, 260, rear ? 31 : 37);
    add(grp, hubParts(rear), M.gold);
    if (rear) {
      const fc = new geo.Flat(41);
      fc.edges = false;
      fc.m = new T.Matrix4().makeTranslation(0, 0, CHZ);
      geo.gear(fc, Nr, Rr, 0.0045, 0.019, {});
      add(grp, fc.build(), M.gold);
    }
    wheels.push(grp);
  }

  // --- crankset
  const crank = new T.Group();
  crank.position.copy(BB);
  rig.add(crank);
  {
    const fC = new geo.Flat(53);
    fC.m = new T.Matrix4().makeTranslation(0, 0, CHZ);
    geo.gear(fC, Nf, Rf, 0.005, Rf - 0.024, { bevel: 0.0035 });
    fC.m = null;
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + 0.3;
      geo.crystalTube(fC, v(0.016 * Math.cos(a), 0.016 * Math.sin(a), CHZ), v((Rf - 0.020) * Math.cos(a), (Rf - 0.020) * Math.sin(a), CHZ), [0.004, 0.011], [0.004, 0.008], 4, 0.03);
    }
    geo.crystalTube(fC, v(0, 0, 0.068), v(CR, 0, 0.068), [0.008, 0.017], [0.007, 0.012], 6, 0.04);
    geo.crystalTube(fC, v(0, 0, -0.068), v(-CR, 0, -0.068), [0.008, 0.017], [0.007, 0.012], 6, 0.04);
    const cm = add(crank, fC.build(), M.diamond);
    diamondMeshes.push(cm);
    addGlints(cm, 140, 59);
    stats.facets += fC.count;
    const g = [geo.rod(v(0, 0, -0.082), v(0, 0, 0.082), 0.012, 0.012, 14), geo.rod(v(0, 0, 0.052), v(0, 0, 0.076), 0.021, 0.021, 16), geo.rod(v(0, 0, -0.076), v(0, 0, -0.060), 0.021, 0.021, 16)];
    g.push(geo.rod(v(CR, 0, 0.062), v(CR, 0, 0.170), 0.007, 0.007, 10), geo.rod(v(-CR, 0, -0.170), v(-CR, 0, -0.062), 0.007, 0.007, 10));
    for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2 + 0.3; g.push(geo.rod(v((Rf - 0.021) * Math.cos(a), (Rf - 0.021) * Math.sin(a), CHZ - 0.006), v((Rf - 0.021) * Math.cos(a), (Rf - 0.021) * Math.sin(a), CHZ + 0.006), 0.0065, 0.0065, 8)); }
    add(crank, geo.merge(g), M.gold);
  }

  // --- pedals with the webbed feet standing on them
  const PZ = 0.125;
  const footGeo = (() => {
    const f = new geo.Flat(67);
    f.edges = false;
    const box = (cx, cy, cz, sx, sy, sz) => f.addGeo(new T.BoxGeometry(sx, sy, sz), new T.Matrix4().makeTranslation(cx, cy, cz));
    box(0.036, 0, 0, 0.008, 0.016, 0.084); box(-0.036, 0, 0, 0.008, 0.016, 0.084);
    box(0, 0, 0.039, 0.080, 0.014, 0.006); box(0, 0, -0.039, 0.080, 0.014, 0.006);
    box(0, 0, 0, 0.022, 0.018, 0.074);
    // webbed foot: three toes, scalloped webbing, low faceted dome
    const y0 = 0.009, y1 = 0.020;
    const outline = [[-0.062, 0], [-0.034, 0.024], [0.040, 0.062], [0.098, 0.082], [0.094, 0.046], [0.128, 0], [0.094, -0.046], [0.098, -0.082], [0.040, -0.062], [-0.034, -0.024]];
    const top = v(0.012, 0.036, 0), bot = v(0.02, y0, 0), up = v(0, 1, 0), dn = v(0, -1, 0);
    for (let i = 0; i < outline.length; i++) {
      const a = outline[i], b = outline[(i + 1) % outline.length];
      const a1 = v(a[0], y1, a[1]), b1 = v(b[0], y1, b[1]), a0 = v(a[0], y0, a[1]), b0 = v(b[0], y0, b[1]);
      f.triDir(top, a1, b1, up); f.triDir(bot, a0, b0, dn);
      f.triOut(a0, b0, b1, bot); f.triOut(a0, b1, a1, bot);
    }
    for (const tip of [[0.098, 0.082], [0.128, 0], [0.098, -0.082]]) geo.crystalTube(f, v(-0.03, 0.034, 0), v(tip[0] - 0.004, 0.022, tip[1] * 0.97), 0.009, 0.005, 5, 0.06);
    f.addGeo(new T.IcosahedronGeometry(0.026, 1), new T.Matrix4().makeTranslation(-0.05, 0.055, 0));
    return f.build();
  })();
  const ANK = [-0.05, 0.055];
  const pedals = [];
  for (const s of [1, -1]) { const p = new T.Group(); rig.add(p); add(p, footGeo, M.gold); p.userData.z = PZ * s; pedals.push(p); }

  // --- chain
  const chain = (() => {
    const f = new geo.Flat(71);
    f.edges = false;
    const plate = (z) => {
      const pts = [];
      const hh = 0.0064, n = 5;
      for (let i = 0; i <= n; i++) { const a = Math.PI / 2 + (i / n) * Math.PI; pts.push([Math.cos(a) * hh, Math.sin(a) * hh]); }
      for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + (i / n) * Math.PI; pts.push([PITCH + Math.cos(a) * hh, Math.sin(a) * hh]); }
      const zp = v(0, 0, 1), zn = v(0, 0, -1), c = v(PITCH / 2, 0, z), t = 0.0011;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        f.triDir(v(PITCH / 2, 0, z + t), v(a[0], a[1], z + t), v(b[0], b[1], z + t), zp);
        f.triDir(v(PITCH / 2, 0, z - t), v(a[0], a[1], z - t), v(b[0], b[1], z - t), zn);
        f.triOut(v(a[0], a[1], z + t), v(b[0], b[1], z + t), v(b[0], b[1], z - t), c);
        f.triOut(v(a[0], a[1], z + t), v(b[0], b[1], z - t), v(a[0], a[1], z - t), c);
      }
    };
    plate(0.0046); plate(-0.0046);
    f.addGeo(geo.rod(v(0, 0, -0.0042), v(0, 0, 0.0042), 0.005, 0.005, 8));
    const im = new T.InstancedMesh(f.build(), M.chain, nLinks);
    im.frustumCulled = false;
    rig.add(im);
    return im;
  })();
  // chain path: top run, round the chainring, bottom run, round the cog
  const path = (() => {
    const e = new V3().subVectors(AR, BB); const d = e.length(); e.normalize();
    const n = v(e.y, -e.x, 0);
    const beta = Math.asin((Rf - Rr) / d);
    const mT = n.clone().multiplyScalar(Math.cos(beta)).addScaledVector(e, Math.sin(beta));
    const mB = n.clone().multiplyScalar(-Math.cos(beta)).addScaledVector(e, Math.sin(beta));
    const aT = Math.atan2(mT.y, mT.x), aB = Math.atan2(mB.y, mB.x);
    const FB = BB.clone().addScaledVector(mB, Rf), RB = AR.clone().addScaledVector(mB, Rr), RT = AR.clone().addScaledVector(mT, Rr), FT = BB.clone().addScaledVector(mT, Rf);
    const Ls = d * Math.cos(beta), A1 = Rf * (Math.PI + 2 * beta), A2 = Rr * (Math.PI - 2 * beta);
    const L = A1 + A2 + 2 * Ls;
    const ub = new V3().subVectors(RB, FB).normalize(), ut = new V3().subVectors(FT, RT).normalize();
    const at = (s, out) => {
      s = ((s % L) + L) % L;
      if (s < A1) { const a = aT - s / Rf; return out.set(BB.x + Rf * Math.cos(a), BB.y + Rf * Math.sin(a), 0); }
      s -= A1;
      if (s < Ls) return out.copy(FB).addScaledVector(ub, s);
      s -= Ls;
      if (s < A2) { const a = aB - s / Rr; return out.set(AR.x + Rr * Math.cos(a), AR.y + Rr * Math.sin(a), 0); }
      s -= A2;
      return out.copy(RT).addScaledVector(ut, s);
    };
    return { at, L, aT, cogPhase: aB + (A1 + Ls - Rf * aT) / Rr };
  })();

  /* ============================================================= PELICAN */
  const S = 1.15, OX = -0.235, OY = 0.752;
  const pw = (x, y, z) => v(OX + S * x, OY + S * y, S * (z || 0));
  const row = (x, y, z, a, b, c) => [OX + S * x, OY + S * y, S * z, S * a, S * b, S * c];

  // body: tail -> breast
  add(rig, geo.sweep({
    rows: [row(-0.315, 0.09, 0, 0, 0, 0), row(-0.25, 0.09, 0, 0.064, 0.038, 0.042), row(-0.15, 0.11, 0, 0.160, 0.116, 0.120), row(-0.02, 0.16, 0, 0.220, 0.176, 0.182),
      row(0.12, 0.24, 0, 0.232, 0.196, 0.212), row(0.23, 0.34, 0, 0.200, 0.174, 0.200), row(0.30, 0.44, 0, 0.136, 0.126, 0.142), row(0.325, 0.52, 0, 0.090, 0.090, 0.096), row(0.335, 0.575, 0, 0, 0, 0)],
    nAlong: 84, nAround: 60
  }), M.body);

  // neck + head in one loft; the vertex shader bends it
  const PIV = pw(0.30, 0.46, 0);
  M.neck.uniforms.uPivot.value.copy(PIV);
  add(rig, geo.sweep({
    rows: [row(0.27, 0.40, 0, 0.105, 0.105, 0.105), row(0.355, 0.50, 0, 0.090, 0.090, 0.092), row(0.405, 0.60, 0, 0.068, 0.068, 0.070), row(0.385, 0.70, 0, 0.054, 0.054, 0.056), row(0.335, 0.78, 0, 0.048, 0.048, 0.050),
      row(0.325, 0.855, 0, 0.053, 0.051, 0.055), row(0.375, 0.925, 0, 0.080, 0.074, 0.064), row(0.445, 0.940, 0, 0.076, 0.066, 0.056), row(0.505, 0.925, 0, 0.050, 0.042, 0.036), row(0.535, 0.912, 0, 0, 0, 0)],
    nAlong: 104, nAround: 40
  }), M.neck);
  // collar
  add(rig, hoop(v(PIV.x + 0.032, PIV.y + 0.066, 0), v(0.19, 0.98, 0), 0.098 * S, 0.013), M.gold);

  // head group rides the end of the neck bend
  const head = new T.Group();
  head.matrixAutoUpdate = false;
  rig.add(head);
  add(head, geo.sweep({
    rows: [row(0.460, 0.932, 0, 0.052, 0.044, 0.022), row(0.530, 0.906, 0, 0.050, 0.034, 0.014), row(0.665, 0.846, 0, 0.046, 0.022, 0.009), row(0.82, 0.777, 0, 0.038, 0.015, 0.007),
      row(0.925, 0.730, 0, 0.028, 0.012, 0.007), row(0.965, 0.708, 0, 0.017, 0.012, 0.012), row(0.978, 0.678, 0, 0.007, 0.007, 0.010), row(0.975, 0.662, 0, 0, 0, 0)],
    nAlong: 72, nAround: 32
  }), M.beak);
  add(head, geo.sweep({
    rows: [row(0.385, 0.830, 0, 0.006, 0.004, 0.006), row(0.43, 0.862, 0, 0.040, 0.012, 0.070), row(0.51, 0.876, 0, 0.046, 0.008, 0.135), row(0.615, 0.840, 0, 0.044, 0.007, 0.150), row(0.73, 0.790, 0, 0.038, 0.006, 0.125),
      row(0.845, 0.742, 0, 0.029, 0.005, 0.075), row(0.93, 0.708, 0, 0.018, 0.004, 0.028), row(0.962, 0.692, 0, 0.007, 0.003, 0.007), row(0.972, 0.686, 0, 0, 0, 0)],
    nAlong: 72, nAround: 40
  }), M.pouch);
  {
    const g = [], fe = new geo.Flat(83);
    for (const s of [1, -1]) {
      const e = pw(0.430, 0.957, 0.067 * s);
      g.push(hoop(v(e.x, e.y, e.z + 0.004 * s), v(0.25, 0.05, s), 0.021, 0.0065));
      fe.addGeo(new T.IcosahedronGeometry(0.0185, 1), new T.Matrix4().makeTranslation(e.x + 0.002, e.y, e.z + 0.002 * s));
    }
    add(head, geo.merge(g), M.gold);
    add(head, fe.build(), M.eye);
  }

  // wings: chrome arm reaching for the hoods, gold flight feathers fanned off it
  const SH = [], EL = [], WRI = [];
  {
    const g = [], gg = [];
    for (const s of [1, -1]) {
      const sh = pw(0.20, 0.36, 0.17 * s), wr = v(0.527, 0.928, 0.205 * s);
      const el = geo.ik(sh, wr, 0.34, 0.41, v(-0.25, -0.25, s), new V3());
      SH.push(sh); EL.push(el); WRI.push(wr);
      g.push(geo.sweep({ rows: [[sh.x, sh.y, sh.z, 0.056], [sh.x * 0.5 + el.x * 0.5, sh.y * 0.5 + el.y * 0.5, sh.z * 0.5 + el.z * 0.5, 0.046], [el.x, el.y, el.z, 0.036]], nAlong: 14, nAround: 18, round: true }));
      g.push(geo.sweep({ rows: [[el.x, el.y, el.z, 0.035], [el.x * 0.5 + wr.x * 0.5, el.y * 0.5 + wr.y * 0.5, el.z * 0.5 + wr.z * 0.5, 0.030], [wr.x, wr.y, wr.z, 0.024]], nAlong: 14, nAround: 18, round: true }));
      const fore = new V3().subVectors(wr, el).normalize();
      g.push(blob(wr.clone().addScaledVector(fore, 0.012), fore, 0.052, 0.031, 0.035));
      gg.push(ball(sh, 0.058), ball(el, 0.044));
      gg.push(hoop(wr.clone().addScaledVector(fore, -0.040), fore, 0.029, 0.0075));
    }
    add(rig, geo.merge(g), M.plain);
    add(rig, geo.merge(gg), M.gold);
  }

  // feathers
  const featherGeo = geo.feather(12, 3);
  function plumage(parent, list) {
    const g = featherGeo.clone();
    const fx = new Float32Array(list.length * 3);
    const im = new T.InstancedMesh(g, M.feather, list.length);
    const m = new T.Matrix4();
    list.forEach((f, i) => {
      im.setMatrixAt(i, geo.featherMatrix(m, f.root, f.dir, f.up, f.len, f.wid, f.roll));
      fx[i * 3] = f.phase; fx[i * 3 + 1] = f.flutter; fx[i * 3 + 2] = f.tint;
    });
    g.setAttribute('aFx', new T.InstancedBufferAttribute(fx, 3));
    im.frustumCulled = false;
    parent.add(im);
    stats.feathers += list.length;
    return im;
  }
  {
    const rnd = geo.rng(97);
    const list = [];
    const lerp3 = (a, b, t) => new V3().lerpVectors(a, b, t);
    const push = (root, dir, up, len, wid, roll, flutter, armR) => {
      // flight feather with two rows of coverts laid over its base
      const n = new V3().crossVectors(new V3().crossVectors(dir, up), dir).normalize();
      // a marginal covert draped over the arm itself, so the limb reads as a wing's leading edge
      if (armR) list.push({
        root: root.clone().addScaledVector(n, armR + 0.004).addScaledVector(dir, -armR * 1.15), dir: dir.clone().addScaledVector(n, -0.2).normalize(), up,
        len: 0.15 + 0.05 * rnd(), wid: wid * 0.95, roll, phase: rnd(), flutter: flutter * 0.25, tint: 0.55 + 0.4 * rnd()
      });
      for (let layer = 0; layer < 3; layer++) {
        const k = [1, 0.52, 0.28][layer];
        list.push({
          root: root.clone().addScaledVector(n, layer * 0.011).addScaledVector(dir, -0.012 * layer), dir: dir.clone().addScaledVector(n, layer * 0.05).normalize(), up,
          len: len * k * (0.94 + 0.12 * rnd()), wid: wid * (layer ? 0.92 : 1), roll, phase: rnd(), flutter: flutter * (layer ? 0.5 : 1), tint: 0.25 + 0.5 * rnd() + layer * 0.12
        });
      }
    };
    for (let side = 0; side < 2; side++) {
      const s = side ? -1 : 1, sh = SH[side], el = EL[side], wr = WRI[side];
      const D = (x, y, z) => v(x, y, z * s).normalize();
      const up = v(0.10, 1, 0.12 * s).normalize(), roll = 0.30 * s;
      // secondaries along the upper arm
      for (let i = 0; i < 10; i++) {
        const t = 0.12 + 0.86 * (i / 9);
        push(lerp3(sh, el, t), new V3().lerpVectors(D(-0.97, -0.26, 0.08), D(-0.93, -0.18, 0.36), t).normalize(), up, 0.30 + 0.20 * t, 0.094, roll, 0.8, 0.056 - 0.020 * t);
      }
      // primaries fanned from the elbow
      for (let i = 0; i < 10; i++) {
        const t = i / 9;
        const root = el.clone().add(v(0.012 * t, -0.006, 0.014 * t * s));
        push(root, new V3().lerpVectors(D(-0.92, -0.14, 0.40), D(-0.46, -0.08, 0.88), t).normalize(), up, 0.58 - 0.16 * t * t, 0.088, roll, 1.0, 0.040);
      }
      // a short fringe along the forearm
      for (let i = 0; i < 7; i++) {
        const t = 0.10 + 0.72 * (i / 6);
        push(lerp3(el, wr, t), new V3().lerpVectors(D(-0.34, -0.36, 0.86), D(-0.10, -0.58, 0.80), t).normalize(), v(0.3, 1, 0.1 * s).normalize(), 0.24 - 0.12 * t, 0.07, roll, 0.7, 0.035 - 0.009 * t);
      }
    }
    // tail fan
    const tail = pw(-0.295, 0.095, 0);
    for (let i = 0; i < 9; i++) {
      const a = (i / 8 - 0.5) * 1.3;
      list.push({ root: tail.clone().add(v(0, 0.004 * Math.cos(a * 2), 0.04 * Math.sin(a))), dir: v(-Math.cos(a) * 0.95, 0.34, Math.sin(a)).normalize(), up: v(0.2, 1, 0), len: 0.27 - 0.06 * Math.abs(a), wid: 0.07, roll: 0.25 * Math.sign(a || 1), phase: rnd(), flutter: 0.9, tint: 0.3 + 0.5 * rnd() });
    }
    plumage(rig, list);
    // crest on the head group
    const crest = [];
    const cr0 = pw(0.345, 0.985, 0);
    for (let i = 0; i < 8; i++) {
      const t = i / 7, a = (150 - 62 * t) * Math.PI / 180;
      crest.push({ root: cr0.clone().add(v(0.045 * t, 0.012 * t, 0)), dir: v(Math.cos(a), Math.sin(a), (i % 2 ? 0.14 : -0.14)).normalize(), up: v(0, 0, 1), len: 0.16 - 0.05 * Math.abs(t - 0.35), wid: 0.034, roll: 0, phase: rnd(), flutter: 1.3, tint: 0.4 + 0.5 * rnd() });
    }
    plumage(head, crest);
  }

  // legs: plump chrome thigh, slim shin, gold knee
  const L1 = 0.33, L2 = 0.385;
  const thighGeo = geo.sweep({ rows: [[0, -0.07, 0, 0], [0, -0.03, 0, 0.066], [0, 0.06, 0, 0.082], [0, 0.17, 0, 0.066], [0, 0.26, 0, 0.044], [0, L1, 0, 0.036], [0, L1 + 0.02, 0, 0]], nAlong: 30, nAround: 22, round: true, side: [0, 0, 1] });
  const shinGeo = geo.sweep({ rows: [[0, -0.01, 0, 0], [0, 0.0, 0, 0.030], [0, 0.12, 0, 0.026], [0, 0.30, 0, 0.021], [0, L2, 0, 0.020], [0, L2 + 0.01, 0, 0]], nAlong: 24, nAround: 16, round: true, side: [0, 0, 1] });
  const kneeGeo = new T.SphereGeometry(0.040, 18, 12);
  const legs = [];
  for (const s of [1, -1]) {
    const hip = pw(0.04, 0.11, 0.15 * s);
    legs.push({ hip, pole: v(1, 0.12, 0.22 * s), thigh: add(rig, thighGeo, M.thigh), shin: add(rig, shinGeo, M.shin), knee: add(rig, kneeGeo, M.gold) });
  }

  /* =============================================================== MOTION */
  const _a = new V3(), _b = new V3(), _k = new V3(), _d = new V3(), _yAx = new V3(0, 1, 0), _zAx = new V3(0, 0, 1), _x = new V3(), _yy = new V3();
  const _m4 = new T.Matrix4(), _r = new T.Matrix4(), _t1 = new T.Matrix4(), _t2 = new T.Matrix4();
  function update(time, ride) {
    const rot = -ride;
    crank.rotation.z = rot;
    wheels[1].rotation.z = rot * Nf / Nr + path.cogPhase;
    wheels[0].rotation.z = rot * Nf / Nr;
    for (let i = 0; i < 2; i++) {
      const th = rot + (i ? Math.PI : 0);
      const px = BB.x + CR * Math.cos(th), py = BB.y + CR * Math.sin(th);
      const tilt = -0.20 + 0.20 * Math.sin(th + 0.7);
      const p = pedals[i];
      p.position.set(px, py, p.userData.z);
      p.rotation.z = tilt;
      const c = Math.cos(tilt), s = Math.sin(tilt);
      _a.set(px + c * ANK[0] - s * ANK[1], py + s * ANK[0] + c * ANK[1], p.userData.z);
      const leg = legs[i];
      geo.ik(leg.hip, _a, L1, L2, leg.pole, _k);
      leg.thigh.position.copy(leg.hip);
      leg.thigh.quaternion.setFromUnitVectors(_yAx, _d.subVectors(_k, leg.hip).normalize());
      leg.shin.position.copy(_k);
      leg.shin.quaternion.setFromUnitVectors(_yAx, _d.subVectors(_a, _k).normalize());
      leg.knee.position.copy(_k);
    }
    const s0 = Rf * (path.aT - rot);
    for (let i = 0; i < nLinks; i++) {
      path.at(s0 + i * PITCH, _a); path.at(s0 + (i + 1) * PITCH, _b);
      _x.subVectors(_b, _a).normalize();
      _yy.crossVectors(_zAx, _x);
      _m4.makeBasis(_x, _yy, _zAx);
      if (i % 2) _m4.scale(_d.set(1, 1, 0.66));
      _m4.setPosition(_a.x, _a.y, CHZ);
      chain.setMatrixAt(i, _m4);
    }
    chain.instanceMatrix.needsUpdate = true;
    // the head looks about, and nods a little with each pedal stroke
    const yaw = 0.11 * Math.sin(time * 0.5) + 0.05 * Math.sin(time * 0.23 + 1.0);
    const pitch = 0.03 * Math.sin(2 * ride + 0.5) + 0.02 * Math.sin(time * 0.7);
    M.neck.uniforms.uBend.value.set(yaw, pitch);
    _r.makeRotationY(yaw).multiply(_m4.makeRotationZ(pitch));
    head.matrix.copy(_t1.makeTranslation(PIV.x, PIV.y, PIV.z)).multiply(_r).multiply(_t2.makeTranslation(-PIV.x, -PIV.y, -PIV.z));
    head.matrixWorldNeedsUpdate = true;
    rig.rotation.x = 0.011 * Math.sin(ride);
  }

  return { world, rig, materials, diamondMeshes, glints, stats, update, anchors: {
    bill: pw(0.70, 0.83, 0.03), wing: EL[0].clone().add(v(-0.16, -0.06, 0.14)), body: pw(0.20, 0.30, 0.20), frame: v(0.16, 0.755, 0.02), chain: v(BB.x + 0.02, BB.y + Rf, CHZ)
  }, info: { Nf, Nr, nLinks } };
};
})();
