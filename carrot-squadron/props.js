// Props: per-level set dressing on island tops, merged into one geometry per level (plus a few small extras that move or glow).
// Purely visual. Reads CS.islands from world.js; own seeded random stream, so island layout never changes. Density follows CS.gfx.tier.
(() => {
const THREE = window.THREE;
const CS = (window.CS = window.CS || {});
CS.mods = CS.mods || [];

const DENS = { low: 0.4, mid: 0.7, high: 1 };
const tierNow = () => (CS.gfx && CS.gfx.tier) || "high";
const M4 = THREE.Matrix4, V3 = THREE.Vector3;

let sceneRef = null, root = null, builtTier = null, builtL = null;
let mills = [], flames = [], flameTex = null, base = null;
let mists = [], fallTex = null, mistTex = null;
let P = Math.random;
const pr = (a, b) => a + P() * (b - a);
const count = (n, d) => Math.floor(n * d + P());

// ---------------- geometry helpers
const F = new M4(), Lm = new M4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new V3(), s = new V3(), tc = new THREE.Color();
function frame(x, y, z, ry, sc) { F.compose(v.set(x, y, z), q.setFromEuler(e.set(0, ry || 0, 0)), s.set(sc || 1, sc || 1, sc || 1)); }
// one primitive placed in the current frame, with a flat vertex colour (slightly varied)
function part(list, g0, col, px, py, pz, rx, ry, rz, sx, sy, sz, jit) {
  Lm.compose(v.set(px, py, pz), q.setFromEuler(e.set(rx, ry, rz)), s.set(sx, sy, sz));
  Lm.premultiply(F);
  const g = g0.clone();
  g.applyMatrix4(Lm);
  const n = g.attributes.position.count, c = new Float32Array(n * 3);
  tc.set(col);
  const k = 1 + (P() - 0.5) * 2 * (jit == null ? 0.07 : jit);
  for (let i = 0; i < n; i++) { c[i * 3] = tc.r * k; c[i * 3 + 1] = tc.g * k; c[i * 3 + 2] = tc.b * k; }
  g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  list.push(g);
}
function merged(list, mat) {
  if (!list.length) return null;
  const geo = CS.mergeGeos(list);
  for (const g of list) g.dispose();
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = m.receiveShadow = true;
  m.frustumCulled = false;
  m.userData.gfxSet = true;
  return m;
}
const lambert = (extra) => new THREE.MeshLambertMaterial(Object.assign({ vertexColors: true, flatShading: true }, extra || {}));

// island top height at distance d from its centre (matches world.js's grass dome)
const topY = (is, d) => is.y + 0.4 + 0.12 * (1 - Math.min(1, (d / is.r) * (d / is.r)));
// a free spot on an island, kept apart from the ones already taken there
function spot(is, maxFrac, gap, taken) {
  for (let t = 0; t < 8; t++) {
    const a = P() * 6.28, d = Math.sqrt(P()) * is.r * maxFrac;
    const x = is.x + Math.cos(a) * d, z = is.z + Math.sin(a) * d;
    if (taken.every((o) => Math.hypot(o.x - x, o.z - z) > gap + o.g)) { const o = { x, z, d, y: topY(is, d), g: gap }; taken.push(o); return o; }
  }
  return null;
}
const inLane = (is) => Math.abs(is.x) < 40; // world.js puts the small obstacle islands in the lane

// ---------------- level 1: carrot rows, fences, windmills
function carrots(list, is, taken) {
  const o = spot(is, 0.3, 2.5, taken);
  if (!o) return;
  const half = is.r * 0.72 - o.d;
  const per = Math.min(6, Math.floor((2 * half) / 0.9)), rows = Math.min(4, Math.floor((2 * half) / 1.15));
  if (per < 2 || rows < 1) return;
  o.g = half;
  frame(o.x, o.y, o.z, P() * 6.28, 1);
  for (let r = 0; r < rows; r++) {
    const rz = (r - (rows - 1) / 2) * 1.15;
    part(list, base.box, "#8a5a34", 0, 0.03, rz, 0, 0, 0, per * 0.9 + 0.3, 0.1, 0.55);
    for (let i = 0; i < per; i++) {
      const rx = (i - (per - 1) / 2) * 0.9 + pr(-0.08, 0.08);
      part(list, base.cone, "#ff8a1e", rx, 0.14, rz, Math.PI, 0, 0, 0.2, 0.42, 0.2);
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * 6.28 + pr(0, 1);
        part(list, base.tuft, k ? "#4caf3a" : "#6cc94a", rx + Math.cos(a) * 0.08, 0.6, rz + Math.sin(a) * 0.08, Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4, 0.07, 0.6, 0.07, 0.12);
      }
    }
  }
}
function fence(list, is) {
  const R = is.r * 0.84, arc = pr(0.8, 1.7), a0 = P() * 6.28;
  const n = Math.max(3, Math.round((arc * R) / 1.7));
  frame(0, 0, 0, 0, 1);
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + (arc * i) / n, x = is.x + Math.cos(a) * R, z = is.z + Math.sin(a) * R, y = topY(is, R);
    pts.push([x, y, z]);
    part(list, base.box, "#8b5e3c", x, y + 0.5, z, 0, pr(-0.1, 0.1), pr(-0.06, 0.06), 0.2, 1.15, 0.2);
  }
  for (let i = 0; i < n; i++) {
    const [x1, y1, z1] = pts[i], [x2, , z2] = pts[i + 1];
    const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2, len = Math.hypot(x2 - x1, z2 - z1), ry = -Math.atan2(z2 - z1, x2 - x1);
    for (const h of [0.42, 0.82]) part(list, base.box, "#a7774c", mx, y1 + h, mz, 0, ry, 0, len + 0.1, 0.12, 0.08);
  }
}
function windmill(mat, is) {
  const g = new THREE.Group(), body = [], blades = [];
  frame(0, 0, 0, 0, 1);
  part(body, base.cylT, "#f1e6d2", 0, 2.5, 0, 0, 0, 0, 1.15, 5, 1.15, 0.03);
  part(body, base.cyl8, "#a8463a", 0, 5.05, 0, 0, 0, 0, 0.95, 0.15, 0.95, 0.03);
  part(body, base.cone8, "#b6513f", 0, 5.8, 0, 0, 0, 0, 1.0, 1.4, 1.0, 0.03);
  part(body, base.box, "#5a3a26", 0, 0.65, -1.02, 0, 0, 0, 0.6, 1.3, 0.12, 0.03);
  part(body, base.box, "#6a8fb8", 0, 3.2, -0.86, 0, 0, 0, 0.45, 0.5, 0.1, 0.03);
  part(blades, base.cyl8, "#6b4a30", 0, 0, 0, Math.PI / 2, 0, 0, 0.28, 0.5, 0.28, 0.03);
  for (let k = 0; k < 4; k++) {
    frame(0, 0, 0, 0, 1);
    F.multiply(new M4().makeRotationZ((k * Math.PI) / 2));
    part(blades, base.box, "#7a5638", 0, 1.7, -0.08, 0, 0, 0, 0.12, 3.3, 0.1, 0.03);
    part(blades, base.box, "#f6efe2", 0.3, 2.0, -0.1, 0, 0, 0, 0.5, 2.5, 0.05, 0.03);
  }
  const b = merged(body, mat), bl = merged(blades, mat);
  bl.position.set(0, 4.5, -1.3);
  g.add(b, bl);
  g.position.set(is.x, topY(is, 0), is.z);
  g.scale.setScalar(pr(1.3, 1.6));
  g.rotation.y = pr(-0.35, 0.35);
  mills.push({ blades: bl, sp: pr(0.35, 0.6) });
  return g;
}

// ---------------- level 2: wind-bent trees, sandstone arches
function bentTree(list, is, taken, leaf, wind) {
  const o = spot(is, 0.75, 1.4, taken);
  if (!o) return;
  const sc = pr(0.8, 1.35);
  frame(o.x, o.y, o.z, wind + pr(-0.25, 0.25), sc);
  const t1 = 0.35, l1 = 2.4, t2 = 0.8, l2 = 1.3;
  const x1 = Math.sin(t1) * l1, y1 = Math.cos(t1) * l1;
  part(list, base.cylT, "#7a5638", x1 / 2, y1 / 2, 0, 0, 0, -t1, 0.26, l1, 0.26);
  part(list, base.cylT, "#6f4e33", x1 + (Math.sin(t2) * l2) / 2, y1 + (Math.cos(t2) * l2) / 2, 0, 0, 0, -t2, 0.17, l2, 0.17);
  const cx = x1 + Math.sin(t2) * l2, cy = y1 + Math.cos(t2) * l2;
  tc.set(leaf);
  part(list, base.ico, leaf, cx + 0.5, cy + 0.15, 0, 0, pr(0, 3), -0.35, 1.7, 0.85, 1.15, 0.1);
  part(list, base.ico, leaf, cx - 0.5, cy - 0.15, pr(-0.3, 0.3), 0, pr(0, 3), -0.3, 1.0, 0.6, 0.8, 0.12);
}
function arch(list, is, taken) {
  const o = spot(is, 0.4, 3.5, taken);
  if (!o) return;
  const sc = pr(0.9, 1.4);
  frame(o.x, o.y - 0.1, o.z, P() * 6.28, sc);
  part(list, base.arch, "#d9a066", 0, 0.6, 0, 0, 0, 0, 2.3, 2.7, 1.5, 0.05);
  part(list, base.box, "#c98e58", -2.3, 0.3, 0, 0, pr(-0.2, 0.2), 0, 1.0, 0.8, 0.9, 0.05);
  part(list, base.box, "#c98e58", 2.3, 0.3, 0, 0, pr(-0.2, 0.2), 0, 1.0, 0.8, 0.9, 0.05);
  part(list, base.dod, "#e0b07a", pr(-1, 1), 0.2, pr(1.2, 1.8), pr(0, 3), pr(0, 3), 0, 0.5, 0.35, 0.5, 0.05);
}

// ---------------- level 3: ice crystals (glowing mesh), snow caps
const ICE = ["#bff4ff", "#8fe0ff", "#d8f8ff", "#a6ecff"];
function crystals(list, is, taken) {
  const o = spot(is, 0.7, 1.6, taken);
  if (!o) return;
  frame(o.x, o.y, o.z, P() * 6.28, pr(0.8, 1.4));
  const n = 3 + Math.floor(P() * 4);
  for (let i = 0; i < n; i++) {
    const h = i === 0 ? pr(1.8, 2.6) : pr(0.9, 1.8), a = P() * 6.28, d = i === 0 ? 0 : pr(0.25, 0.6);
    part(list, base.oct, ICE[Math.floor(P() * ICE.length)], Math.cos(a) * d, h * 0.45, Math.sin(a) * d, Math.sin(a) * d * 0.9, P() * 3, -Math.cos(a) * d * 0.9, 0.3, h, 0.3, 0.06);
  }
}
function snowCap(list, is, taken) {
  const o = spot(is, 0.75, 1.2, taken);
  if (!o) return;
  const w = pr(1.2, 2.4);
  frame(o.x, o.y - 0.05, o.z, P() * 6.28, 1);
  part(list, base.hemi, "#f4f8ff", 0, 0, 0, 0, 0, 0, w, pr(0.22, 0.45), w * pr(0.6, 1), 0.03);
}

// ---------------- level 4: giant mushrooms (dots on their own glowing mesh)
function mushroom(list, dots, is, taken) {
  const o = spot(is, 0.7, 2.2, taken);
  if (!o) return;
  const sc = pr(1, 2.1), h = pr(1.8, 2.6), cw = pr(1.4, 1.8), ch = pr(0.8, 1.1), tilt = pr(-0.12, 0.12);
  frame(o.x, o.y, o.z, P() * 6.28, sc);
  part(list, base.cylT, "#efe3c8", 0, h / 2, 0, 0, 0, 0, 0.42, h, 0.42, 0.04);
  part(list, base.cyl8, "#e3cfa6", 0, h, 0, tilt, 0, 0, cw * 0.95, 0.12, cw * 0.95, 0.04);
  part(list, base.hemi, P() < 0.8 ? "#d8322c" : "#c0262f", 0, h, 0, tilt, 0, 0, cw, ch, cw, 0.06);
  const nd = 5 + Math.floor(P() * 5);
  for (let i = 0; i < nd; i++) {
    const th = pr(0.15, 1.2), ph = P() * 6.28, ds = pr(0.13, 0.22);
    const lx = Math.sin(th) * Math.cos(ph) * cw, ly = Math.cos(th) * ch, lz = Math.sin(th) * Math.sin(ph) * cw;
    // tilt the dot with the cap: rotate (lx, ly, lz) about x by tilt
    const y2 = ly * Math.cos(tilt) - lz * Math.sin(tilt), z2 = ly * Math.sin(tilt) + lz * Math.cos(tilt);
    part(dots, base.dot, "#fff6e8", lx, h + y2, z2, 0, 0, 0, ds, ds * 0.5, ds, 0.02);
  }
}

// ---------------- level 5: dark stone towers with banners and flames
function tower(list, is, flameAt) {
  const R0 = pr(1.5, 1.9), h = pr(7, 9.5);
  frame(is.x + pr(-1, 1), topY(is, 1) - 0.2, is.z + pr(-1, 1), 0, 1);
  part(list, base.cylT, "#4a4652", 0, h / 2, 0, 0, 0, 0, R0 * 1.15, h, R0 * 1.15, 0.05);
  part(list, base.cyl8, "#3e3a46", 0, h + 0.3, 0, 0, 0, 0, R0 * 1.12, 0.6, R0 * 1.12, 0.04);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * 6.28;
    part(list, base.box, "#4f4a58", Math.cos(a) * R0 * 0.95, h + 0.9, Math.sin(a) * R0 * 0.95, 0, -a, 0, 0.45, 0.6, 0.7, 0.06);
  }
  part(list, base.box, "#2a2630", 0, 1.0, -R0 * 1.05, 0, 0, 0, 0.8, 2.0, 0.2, 0.03);
  part(list, base.box, "#2a2630", 0, h * 0.6, -R0 * 0.98, 0, 0, 0, 0.3, 0.7, 0.12, 0.03);
  // banners: a pole and a hanging red cloth, facing the approach (-z) and one side
  for (const [bx, bz, ry] of [[0, -1, 0], [P() < 0.5 ? -1 : 1, 0, Math.PI / 2]]) {
    const px = bx * R0 * 1.22, pz = bz * R0 * 1.22;
    part(list, base.box, "#2a2228", px, h - 0.25, pz, 0, ry, 0, 1.2, 0.1, 0.1, 0.02);
    part(list, base.box, "#b3122a", px, h - 1.6, pz, 0, ry, pr(-0.04, 0.04), 1.0, 2.6, 0.06, 0.06);
    part(list, base.box, "#e0b84a", px, h - 0.55, pz + bz * 0.02, 0, ry, 0, 0.4, 0.4, 0.07, 0.02);
  }
  for (let k = 0; k < 3; k++) {
    const a = P() * 6.28, d = R0 * pr(1.4, 2.4);
    part(list, base.dod, "#3a3640", Math.cos(a) * d, 0.2, Math.sin(a) * d, P() * 3, P() * 3, 0, pr(0.4, 0.8), pr(0.3, 0.6), pr(0.4, 0.8), 0.08);
  }
  v.set(0, h + 1.4, 0).applyMatrix4(F);
  flameAt(v.x, v.y, v.z);
}
function flame(x, y, z) {
  const mk = (col, sc, ord) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex, color: col, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false }));
    sp.position.set(x, y, z); sp.renderOrder = ord; sp.userData.gfxSet = true;
    return sp;
  };
  const outer = mk(new THREE.Color(2.4, 0.9, 0.25), 2.6, 6), inner = mk(new THREE.Color(2.6, 2.0, 1.1), 1.2, 7);
  inner.position.y -= 0.25;
  flames.push({ outer, inner, ph: P() * 6.28 });
  root.add(outer, inner);
}

// ---------------- build per level
function dispose() {
  if (!root) return;
  root.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) [].concat(o.material).forEach((m) => m.dispose());
  });
  sceneRef.remove(root);
  root = null; mills = []; flames = []; mists = [];
}
function build(Lv) {
  if (!sceneRef || !CS.islands || !CS.mergeGeos) return;
  dispose();
  builtL = Lv || CS.level || {};
  builtTier = tierNow();
  const id = builtL.id || "level1", dens = DENS[builtTier] || 1;
  P = CS.rng(90210 + (parseInt(id.replace(/\D/g, ""), 10) || 1) * 977);
  root = new THREE.Group();
  sceneRef.add(root);
  const mat = lambert(), list = [];
  const isl = CS.islands.slice();

  if (id === "level1") {
    const big = isl.filter((is) => is.r >= 10 && !inLane(is) && is.z > 60 && is.z < CS.LEN - 60);
    const pick = [big.filter((is) => is.z < CS.LEN / 2), big.filter((is) => is.z >= CS.LEN / 2)].map((a) => a[Math.floor(P() * a.length)]).filter(Boolean);
    for (const is of isl) {
      const taken = [];
      if (pick.includes(is)) { taken.push({ x: is.x, z: is.z, g: 3 }); root.add(windmill(mat, is)); }
      if (P() < 0.75 * dens) carrots(list, is, taken);
      if (is.r >= 7 && P() < 0.6 * dens) fence(list, is);
    }
  } else if (id === "level2") {
    const leaf = builtL.leaf || "#6f9a3a", wind = 0.6;
    for (const is of isl) {
      const taken = [];
      if (is.r >= 8 && !inLane(is) && P() < 0.4 * dens + 0.05) arch(list, is, taken);
      const n = count(2 + Math.min(4, is.r / 4), dens);
      for (let i = 0; i < n; i++) bentTree(list, is, taken, leaf, wind);
    }
  } else if (id === "level3") {
    const ice = [];
    for (const is of isl) {
      const taken = [];
      const nc = count(1 + Math.min(3, is.r / 6), dens), ns = count(2 + Math.min(3, is.r / 5), dens);
      for (let i = 0; i < nc; i++) crystals(ice, is, taken);
      for (let i = 0; i < ns; i++) snowCap(list, is, taken);
    }
    const im = lambert({ emissive: 0x0b3a4a });
    if (CS.glow) CS.glow(im, "#5fd8ff", 0.08, 0.55);
    const m = merged(ice, im);
    if (m) root.add(m); else im.dispose();
  } else if (id === "level4") {
    const dots = [];
    for (const is of isl) {
      const taken = [];
      const n = count(1 + Math.min(3, is.r / 6), dens);
      for (let i = 0; i < n; i++) mushroom(list, dots, is, taken);
    }
    const dm = lambert({ emissive: 0x332a1a });
    if (CS.glow) CS.glow(dm, "#fff0c8", 0.55, 0.35);
    const m = merged(dots, dm);
    if (m) root.add(m); else dm.dispose();
  } else if (id === "level5") {
    const last = isl.filter((is) => !inLane(is) && is.z <= CS.LEN + 20).sort((a, b) => b.z - a.z).slice(0, 6);
    for (const is of last) tower(list, is, flame);
  }

  const m = merged(list, mat);
  if (m) root.add(m);
  else if (!mills.length) mat.dispose();
  if (FALLS[id] && builtTier !== "low") waterfalls(isl, FALLS[id]);
}

// ---------------- waterfalls (levels 1, 2, 4; mid and high tiers): a scrolling translucent strip off the rim
// of four of the larger islands, ~25 units long, with soft mist at its foot
const FALLS = { level1: "#d8f2ff", level2: "#ffe6cc", level4: "#c8f5e6" };
const FALL_H = 25;
function waterfalls(isl, col) {
  const big = isl.filter((is) => is.r >= 11 && !inLane(is) && is.z > 0 && is.z < CS.LEN + 100);
  const picks = [];
  for (let q = 0; q < 4; q++) {
    const lo = (q / 4) * (CS.LEN + 100), hi = ((q + 1) / 4) * (CS.LEN + 100);
    const inQ = big.filter((is) => is.z >= lo && is.z < hi && !picks.includes(is)).sort((a, b) => b.r - a.r);
    if (inQ.length) picks.push(inQ[0]);
  }
  if (!picks.length) return;
  const mat = new THREE.MeshBasicMaterial({ map: fallTex, color: col, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  for (const is of picks) {
    // on the rim facing the lane and the oncoming camera
    const sx = is.x > 0 ? -1 : 1, a = Math.atan2(-0.8, sx * 0.6), R = is.r * 0.99;
    const x = is.x + Math.cos(a) * R, z = is.z + Math.sin(a) * R, top = is.y + 0.25, w = 2.6 + is.r * 0.12;
    const geo = new THREE.PlaneGeometry(w, FALL_H, 1, 6);
    const p = geo.attributes.position, uv = geo.attributes.uv, c = new Float32Array(p.count * 4);
    for (let i = 0; i < p.count; i++) {
      const k = 0.5 - p.getY(i) / FALL_H; // 0 at the lip, 1 at the foot
      p.setX(i, p.getX(i) * (1 + k * 0.45)); // spreads as it falls
      p.setZ(i, Math.sin(k * 2.2) * 1.4); // curls out over the lip
      uv.setX(i, uv.getX(i) * (w / 4));
      uv.setY(i, uv.getY(i) * 3);
      c[i * 4] = c[i * 4 + 1] = c[i * 4 + 2] = 1;
      c[i * 4 + 3] = 0.85 * (1 - k * k * 0.85);
    }
    geo.setAttribute("color", new THREE.BufferAttribute(c, 4));
    geo.translate(0, -FALL_H / 2, 0);
    const fall = new THREE.Mesh(geo, mat);
    fall.position.set(x, top, z);
    fall.rotation.y = Math.PI / 2 - a; // the strip's +z points out from the island
    fall.renderOrder = 3;
    fall.frustumCulled = false;
    fall.userData.gfxSet = true;
    root.add(fall);
    // mist at the foot
    const out = new V3(Math.cos(a), 0, Math.sin(a));
    const n = 3 + (P() < 0.5 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: mistTex, color: col, transparent: true, opacity: 0.45, depthWrite: false }));
      const off = (i / (n - 1) - 0.5) * w * 1.3;
      sp.position.set(x + out.x * 2.2 + -out.z * off, top - FALL_H + pr(-0.5, 1.5), z + out.z * 2.2 + out.x * off);
      const s0 = pr(6, 9);
      sp.scale.setScalar(s0);
      sp.renderOrder = 4;
      sp.userData.gfxSet = true;
      root.add(sp);
      mists.push({ sp, s0, ph: P() * 6.28 });
    }
  }
}

CS.mods.push({
  init({ scene }) {
    sceneRef = scene;
    base = {
      box: new THREE.BoxGeometry(1, 1, 1),
      cone: new THREE.ConeGeometry(1, 1, 5),
      tuft: new THREE.ConeGeometry(1, 1, 3, 1, true),
      dot: new THREE.OctahedronGeometry(1, 0),
      cone8: new THREE.ConeGeometry(1, 1, 8),
      cyl8: new THREE.CylinderGeometry(1, 1, 1, 8),
      cylT: new THREE.CylinderGeometry(0.7, 1, 1, 7),
      ico: new THREE.IcosahedronGeometry(1, 0),
      dod: new THREE.DodecahedronGeometry(1, 0),
      oct: new THREE.OctahedronGeometry(0.5, 0),
      hemi: new THREE.SphereGeometry(1, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2),
      arch: new THREE.TorusGeometry(1, 0.22, 4, 12, Math.PI),
    };
    const cv = document.createElement("canvas");
    cv.width = cv.height = 64;
    const c = cv.getContext("2d"), gr = c.createRadialGradient(32, 36, 0, 32, 36, 30);
    gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.35, "rgba(255,230,180,0.75)"); gr.addColorStop(1, "rgba(255,140,40,0)");
    c.fillStyle = gr; c.fillRect(0, 0, 64, 64);
    flameTex = new THREE.CanvasTexture(cv);
    // waterfall stripes: soft vertical streaks of white and pale blue, tiling both ways
    const fc = document.createElement("canvas");
    fc.width = 64; fc.height = 128;
    const f = fc.getContext("2d");
    f.fillStyle = "rgba(190,225,245,0.55)"; f.fillRect(0, 0, 64, 128);
    const SR = CS.rng(4711);
    for (let i = 0; i < 26; i++) {
      const x = SR() * 64, w = 1.5 + SR() * 4, y = SR() * 128, h = 30 + SR() * 70, a = 0.35 + SR() * 0.6;
      for (const dy of [-128, 0, 128]) {
        const gr2 = f.createLinearGradient(0, y + dy, 0, y + dy + h);
        gr2.addColorStop(0, "rgba(255,255,255,0)"); gr2.addColorStop(0.5, "rgba(255,255,255," + a + ")"); gr2.addColorStop(1, "rgba(255,255,255,0)");
        f.fillStyle = gr2;
        for (const dx of [-64, 0, 64]) f.fillRect(x + dx, y + dy, w, h);
      }
    }
    fallTex = new THREE.CanvasTexture(fc);
    fallTex.wrapS = fallTex.wrapT = THREE.RepeatWrapping;
    fallTex.encoding = THREE.sRGBEncoding;
    const mc = document.createElement("canvas");
    mc.width = mc.height = 64;
    const mg = mc.getContext("2d"), gm = mg.createRadialGradient(32, 32, 0, 32, 32, 32);
    gm.addColorStop(0, "rgba(255,255,255,0.9)"); gm.addColorStop(0.45, "rgba(255,255,255,0.4)"); gm.addColorStop(1, "rgba(255,255,255,0)");
    mg.fillStyle = gm; mg.fillRect(0, 0, 64, 64);
    mistTex = new THREE.CanvasTexture(mc);
    mistTex.encoding = THREE.sRGBEncoding;
  },
  level(Lv) { build(Lv); },
  update(dt, t) {
    if (root && tierNow() !== builtTier) build(builtL);
    for (const w of mills) w.blades.rotation.z += dt * w.sp;
    if (fallTex) fallTex.offset.y = (fallTex.offset.y + dt * 0.9) % 1;
    for (const m of mists) {
      m.sp.scale.setScalar(m.s0 * (1 + 0.12 * Math.sin(t * 0.9 + m.ph)));
      m.sp.material.opacity = 0.35 + 0.12 * Math.sin(t * 1.3 + m.ph * 1.7);
      m.sp.material.rotation = t * 0.08 + m.ph;
    }
    for (const f of flames) {
      const k = 0.85 + 0.12 * Math.sin(t * 11 + f.ph) + 0.08 * Math.sin(t * 23 + f.ph * 2) + 0.06 * Math.random();
      f.outer.scale.set(2.2 * k, 3.0 * k, 1);
      f.inner.scale.set(1.0 * k, 1.5 * k, 1);
      f.outer.material.opacity = 0.75 + 0.25 * k - 0.1;
    }
  },
});
})();
