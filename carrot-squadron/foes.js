// Foes: bees, armoured owls, bomber balloons and the level-5 boss «کاپیتان کلاغ».
// They live in CS.enemy.crows (with a .kind) so lock-on, carrots, peas, rockets and abilities hit them too.
(() => {
const THREE = window.THREE;
const CS = (window.CS = window.CS || {});
CS.mods = CS.mods || [];

const foes = [], bombs = [];
let E, L, scene, boss = null, gateWall = null;
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const $ = (id) => document.getElementById(id);
const lam = (c, o) => new THREE.MeshLambertMaterial(Object.assign({ color: c }, o));
const std = (c, o) => new THREE.MeshStandardMaterial(Object.assign({ color: c }, o));
let M, Gm;

// mesh(geo, mat, x, y, z, [sx, sy, sz | s], parent): zero or missing scale leaves it at 1
function mesh(geo, mat, x, y, z, ...r) {
  const m = new THREE.Mesh(geo, mat);
  const parent = r.length && r[r.length - 1] && r[r.length - 1].isObject3D ? r.pop() : null;
  m.position.set(x || 0, y || 0, z || 0);
  if (r[0]) m.scale.set(r[0], r[1] || r[0], r[2] || r[0]);
  if (parent) parent.add(m);
  return m;
}
// every model faces -z (toward the oncoming plane) through an inner group turned around
function shell() { const g = new THREE.Group(), b = new THREE.Group(); b.rotation.y = Math.PI; g.add(b); scene.add(g); return { g, b }; }
function wingsOn(b, mat, geo, x, y, z) {
  const w = [];
  for (const sx of [-1, 1]) {
    const piv = new THREE.Group(); piv.position.set(x * sx, y, z);
    mesh(geo, mat, geo.parameters.width / 2 * sx, 0, 0, 0, 0, 0, piv); b.add(piv); w.push(piv);
  }
  return w;
}

function makeBee() {
  const { g, b } = shell();
  mesh(Gm.ball, M.bee, 0, 0, 0, 0.75, 0.7, 1.05, b);
  for (const z of [-0.35, 0.25]) mesh(Gm.band, M.black, 0, 0, z, 0, 0, 0, b);
  mesh(Gm.ball, M.black, 0, 0.1, 1.05, 0.5, b);
  mesh(Gm.sting, M.black, 0, 0, -1.25, 0, 0, 0, b);
  for (const sx of [-0.2, 0.2]) mesh(Gm.eye, M.eye, sx, 0.28, 1.45, 0, 0, 0, b);
  const wings = wingsOn(b, M.glass, Gm.beeWing, 0.25, 0.65, 0);
  wings.forEach((w) => (w.rotation.x = -0.3));
  return { g, wings };
}

// the owl's metal helmet, spike and visor; at scale 1 it fits the primitive owl's head
function helmet(parent) {
  const h = new THREE.Group(); parent.add(h);
  mesh(Gm.helmet, M.metal, 0, 0, 0, 2.05, 1.7, 1.9, h);
  mesh(Gm.spike, M.metal, 0, 2, 0, 0, 0, 0, h);
  mesh(Gm.visor, M.metal, 0, 0.35, 1.55, 0, 0, 0, h);
  return h;
}
// the pirate hat, gold band and eye patch; at scale 1 it fits a head of radius 1.4 centred at the origin
function pirate(parent) {
  const h = new THREE.Group(); parent.add(h);
  mesh(Gm.hat, M.black, 0, 1.3, 0, 0, 0, 0, h);
  mesh(Gm.box, M.gold, 0, 1.05, 0.95, 1.2, 0.3, 0.1, h);
  const p = mesh(Gm.patch, M.black, -0.75, 0.35, 0.9, 0, 0, 0, h); p.rotation.y = -0.6;
  return h;
}

function makeOwl() {
  const { g, b } = shell();
  const bird = CS.birds && CS.birds.make("owl", 5, g);
  if (bird) {
    // model in its own units: the head bone sits ~0.51 up, the head is ~0.13 wide each side
    bird.obj.position.y = -1.6; b.add(bird.obj);
    const h = helmet(bird.head); h.position.set(0, 0.065, 0.025); h.scale.setScalar(0.068);
    return { g, wings: [], bird };
  }
  mesh(Gm.ball, M.owl, 0, 0, 0, 2, 2.3, 1.8, b);
  mesh(Gm.ball, M.belly, 0, -0.4, 0.9, 1.4, 1.6, 1.1, b);
  for (const sx of [-0.75, 0.75]) {
    mesh(Gm.ball, M.eyeY, sx, 0.9, 1.45, 0.6, 0.6, 0.35, b);
    mesh(Gm.eye, M.black, sx, 0.9, 1.68, 2.2, b);
  }
  mesh(Gm.beak, M.beak, 0, 0.45, 1.75, 1.4, b);
  helmet(b).position.y = 1.2;
  const wings = wingsOn(b, M.owl, Gm.owlWing, 1.7, 0.2, 0);
  return { g, wings };
}

function makeBomber() {
  const { g, b } = shell();
  mesh(Gm.ball, M.dark, 0, 8, 0, 3.6, 4.2, 3.6, b);
  for (let i = 0; i < 4; i++) { const r = mesh(Gm.rope, M.rope, 0, 4.2, 0, 0, 0, 0, b); const a = i * Math.PI / 2 + Math.PI / 4; r.position.x = Math.cos(a) * 1.1; r.position.z = Math.sin(a) * 1.1; }
  mesh(Gm.box, M.wood, 0, 0, 0, 2.4, 1.4, 2.4, b);
  mesh(Gm.ball, M.bomb, 0.8, 0.9, 0.9, 0.45, b);
  const bird = CS.birds && CS.birds.make("crow", 4, g);
  if (bird) { bird.obj.position.y = 0.1; b.add(bird.obj); return { g, wings: [], bird }; }
  mesh(Gm.ball, M.crow, 0, 1.2, 0, 0.75, 0.7, 0.8, b);
  mesh(Gm.ball, M.crow, 0, 1.9, 0.5, 0.5, b);
  mesh(Gm.beak, M.beak, 0, 1.8, 1.05, 1, b);
  return { g, wings: [] };
}

// a sail: a plane bellied out toward +z, most in the middle
function billow(w, h, depth, crop) {
  const geo = new THREE.PlaneGeometry(w, h, 10, 4), p = geo.attributes.position, uv = geo.attributes.uv;
  if (crop) for (let i = 0; i < uv.count; i++) uv.setY(i, 0.5 + (uv.getY(i) - 0.5) * crop); // keep the emblem round on a wide sail
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / (w / 2), y = p.getY(i) / (h / 2);
    p.setZ(i, depth * Math.cos(x * Math.PI / 2) * (1 - 0.35 * y * y));
  }
  geo.computeVertexNormals();
  return geo;
}
// weathered canvas with the captain's crow-skull emblem and crossed bones
function skullTex() {
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const g = c.getContext("2d");
  g.fillStyle = "#efe2c2"; g.fillRect(0, 0, 256, 256);
  const st = g.createRadialGradient(128, 128, 60, 128, 128, 190);
  st.addColorStop(0, "rgba(120,90,50,0)"); st.addColorStop(1, "rgba(120,90,50,0.35)");
  g.fillStyle = st; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = "rgba(110,85,50,0.25)"; g.lineWidth = 2;
  for (let x = 32; x < 256; x += 42) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 256); g.stroke(); }
  g.fillStyle = "#1d1d24"; g.beginPath(); g.arc(128, 128, 86, 0, Math.PI * 2); g.fill();
  // crossed bones
  g.strokeStyle = "#f4ecd8"; g.lineCap = "round"; g.lineWidth = 13;
  for (const [a, b2, c2, d] of [[72, 178, 184, 206], [184, 178, 72, 206]]) {
    g.beginPath(); g.moveTo(a, b2); g.lineTo(c2, d); g.stroke();
  }
  g.fillStyle = "#f4ecd8";
  for (const [x, y] of [[68, 172], [74, 186], [188, 172], [182, 186], [68, 212], [74, 200], [188, 212], [182, 200]]) { g.beginPath(); g.arc(x, y, 8, 0, Math.PI * 2); g.fill(); }
  // skull: round crown and a long hooked crow beak
  g.beginPath(); g.ellipse(120, 112, 44, 40, 0, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.moveTo(140, 96); g.quadraticCurveTo(200, 108, 214, 140); g.quadraticCurveTo(186, 132, 146, 136); g.closePath(); g.fill();
  g.fillRect(98, 136, 36, 22);
  g.fillStyle = "#1d1d24";
  g.beginPath(); g.ellipse(112, 108, 14, 16, -0.2, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.moveTo(150, 118); g.lineTo(206, 136); g.lineWidth = 3; g.strokeStyle = "#1d1d24"; g.stroke();
  for (let x = 104; x < 134; x += 9) g.fillRect(x, 146, 3, 12);
  const t = new THREE.CanvasTexture(c);
  t.encoding = THREE.sRGBEncoding;
  t.anisotropy = 4;
  return t;
}

function makeBoss() {
  const { g, b } = shell();
  // hull: a dark core, then planks stacked down each side, each a little narrower, shorter and turned further in
  mesh(Gm.box, M.woodD, 0, -0.3, 0, 5.6, 3.8, 15.6, b);
  for (const sx of [-1, 1]) {
    for (let k = 0; k < 6; k++) {
      const y = 1.55 - k * 0.78, w = 3.55 * Math.cos(k * 0.27), len = 17 - k * k * 0.32;
      const p = mesh(Gm.box, k % 2 ? M.woodD : M.wood, sx * w, y, (k % 3 - 1) * 0.12, 0.34, 0.82, len, b);
      p.rotation.set(sx * 0.012 * (k % 2 ? 1 : -1), sx * 0.01 * ((k % 3) - 1), sx * (0.06 + k * 0.11));
    }
  }
  mesh(Gm.box, M.woodD, 0, -3.05, 0, 1.4, 0.7, 12.5, b); // keel
  mesh(Gm.box, M.woodD, 0, 2.1, 0, 7.4, 0.5, 17.4, b); // deck
  for (const sx of [-1, 1]) mesh(Gm.box, M.wood, sx * 3.6, 2.55, 0, 0.3, 0.45, 17.2, b); // rails
  mesh(Gm.prow, M.wood, 0, 0.4, 9.5, 0, 0, 0, b);
  mesh(Gm.box, M.woodD, 0, 3.4, -6.5, 6, 2.2, 4, b);
  mesh(Gm.mast, M.woodD, 0, 9, -1, 0, 0, 0, b);
  // two billowing sails, each with the crow-skull emblem
  const sail = mesh(Gm.sail, M.sail, 0, 9.8, -0.55, 0, 0, 0, b); sail.rotation.x = -0.08;
  const top = mesh(Gm.topsail, M.sail, 0, 15, -0.75, 0, 0, 0, b); top.rotation.x = -0.05;
  mesh(Gm.box, M.woodD, 0, 13.85, -0.55, 10.6, 0.3, 0.3, b); // yards
  mesh(Gm.box, M.woodD, 0, 5.85, -0.55, 10.6, 0.3, 0.3, b);
  mesh(Gm.box, M.woodD, 0, 16.4, -0.75, 7.2, 0.25, 0.25, b);
  const flag = mesh(Gm.flag, M.flag, 0, 17.2, -1, 0, 0, 0, b);
  // rigging from the masthead and yard ends down to the rails, bow and stern
  const rp = [], R = (a, c) => rp.push(...a, ...c);
  for (const sx of [-1, 1]) {
    R([0, 17.3, -1], [sx * 3.6, 2.8, 6.5]);
    R([0, 17.3, -1], [sx * 3.6, 2.8, -7.5]);
    R([sx * 5.2, 13.85, -0.55], [sx * 3.6, 2.8, 2.5]);
    R([sx * 3.5, 16.4, -0.75], [sx * 5.2, 13.85, -0.55]);
  }
  R([0, 17.3, -1], [0, 1.4, 11.3]);
  R([0, 17.3, -1], [0, 4.5, -8.4]);
  const rg = new THREE.BufferGeometry(); rg.setAttribute("position", new THREE.Float32BufferAttribute(rp, 3));
  b.add(new THREE.LineSegments(rg, M.rig));
  // rear propeller, spun in bossUpdate
  mesh(Gm.box, M.woodD, 0, 0.2, -8.7, 0.6, 0.6, 1.2, b);
  const prop = new THREE.Group(); prop.position.set(0, 0.2, -9.5); b.add(prop);
  mesh(Gm.hub, M.metal, 0, 0, 0, 0, 0, 0, prop);
  for (let i = 0; i < 3; i++) {
    const bl = mesh(Gm.box, M.wood, 0, 0, 0, 0.55, 3.4, 0.14, prop);
    bl.rotation.z = (i * Math.PI * 2) / 3; bl.position.set(-Math.sin(bl.rotation.z) * 1.6, Math.cos(bl.rotation.z) * 1.6, 0); bl.rotation.y = 0.35;
  }
  // two glowing lanterns at the stern corners
  for (const sx of [-1, 1]) {
    mesh(Gm.box, M.woodD, sx * 3.3, 3.6, -8.2, 0.18, 2.6, 0.18, b);
    mesh(Gm.box, M.woodD, sx * 3.3, 4.85, -8.55, 0.14, 0.14, 0.8, b);
    mesh(Gm.lamp, M.lamp, sx * 3.3, 4.2, -8.9, 0, 0, 0, b);
    mesh(Gm.lampCap, M.black, sx * 3.3, 4.75, -8.9, 0, 0, 0, b);
  }
  // the captain at the bow
  const cap = new THREE.Group(); cap.position.set(0, 4.6, 4.5); b.add(cap);
  const bird = CS.birds && CS.birds.make("crow", 12, g);
  if (bird) {
    // feet on the deck; hat and patch ride the head bone (model units: head ~0.08 across, centre just above the bone)
    bird.obj.position.y = -2.2; cap.add(bird.obj);
    const h = pirate(bird.head); h.position.set(0, 0.02, 0.01); h.scale.setScalar(0.06);
    return { g, wings: [], flag, prop, bird };
  }
  mesh(Gm.ball, M.crow, 0, 0, 0, 2.2, 2, 2.6, cap);
  mesh(Gm.ball, M.crow, 0, 2.1, 1.6, 1.4, cap);
  mesh(Gm.beak, M.beak, 0, 1.9, 3.1, 2.4, cap);
  mesh(Gm.eye, M.white, 0.5, 2.5, 2.8, 2, cap);
  pirate(cap).position.set(0, 2.1, 1.6);
  const wings = wingsOn(cap, M.crow, Gm.bigWing, 1.8, 0.4, 0);
  return { g, wings, flag, prop };
}

const KIND = {
  bee: { make: makeBee, r: 1.8, cy: 0, pts: 60, coins: 15 },
  owl: { make: makeOwl, r: 3, cy: 0.5, pts: 150, coins: 25 },
  bomber: { make: makeBomber, r: 5.2, cy: 5, pts: 200, coins: 30 },
  boss: { make: makeBoss, r: 10, cy: 4, pts: 1000, coins: 200 },
};

function add(kind, n, barW, barY) {
  for (let i = 0; i < n; i++) {
    const k = KIND[kind], o = k.make();
    o.g.visible = false;
    const f = { kind, o, r: k.r, cy: k.cy, home: new THREE.Vector3(), on: false, placed: false, state: "gone", hp: 1, maxHp: 1, vy: 0, cd: 0, phase: Math.random() * 6, kill };
    if (barW) { f.bar = E.makeBar(barW); f.bar.s.position.y = barY; o.g.add(f.bar.s); }
    foes.push(f); E.crows.push(f);
  }
}

function kill(f) {
  const k = KIND[f.kind];
  if (f.o.bird) CS.birds.fall(f.o.bird);
  if (f.kind === "boss") return bossDown();
  f.state = "falling"; f.vy = 6; f.spin = (Math.random() < 0.5 ? -1 : 1) * 8;
  tmp.copy(f.o.g.position); tmp.y += f.cy;
  CS.burst(tmp, f.kind === "bee" ? 0xffd23a : f.kind === "owl" ? 0xc8ccd6 : 0x6a4a8a, 24, 11);
  CS.vfx && CS.vfx.explode(tmp, f.kind === "bomber" ? 1.5 : f.kind === "bee" ? 0.7 : 1, f.kind === "bomber" ? "crow" : f.kind === "owl" ? "owl" : null);
  CS.sfx("pop");
  E.credit(f, k.pts, k.coins);
}

function revive(f, hp) {
  f.state = "alive"; f.on = true; f.act = false; f.hp = f.maxHp = hp; f.vy = 0;
  f.o.g.visible = true; f.o.g.rotation.set(0, 0, 0); f.o.g.position.copy(f.home);
  f.cd = 1 + Math.random() * 1.5;
  if (f.o.bird) CS.birds.fly(f.o.bird);
  E.setBar(f);
}

function place() {
  const mix = (L && L.mix) || {}, LEN = CS.LEN, list = [];
  const want = { bee: mix.bees || 0, owl: mix.owls || 0, bomber: mix.bombers || 0 };
  for (let more = true; more;) {
    more = false;
    for (const k of ["bee", "owl", "bomber"]) if (want[k] > 0) { list.push(k); want[k]--; more = true; }
  }
  const used = {}, z0 = 300, span = (L && L.boss ? 1100 : 1320) - z0;
  for (const f of foes) { f.placed = false; if (f.kind !== "boss") { f.on = false; f.state = "gone"; f.o.g.visible = false; } }
  list.forEach((kind, j) => {
    const f = foes.find((x) => x.kind === kind && !x.placed && !x.summon && !used[foes.indexOf(x)]);
    if (!f) return;
    used[foes.indexOf(f)] = 1; f.placed = true;
    const z = z0 + (j + 0.5) * (span / list.length) + 13, p = CS.path(z), side = j % 2 ? 1 : -1;
    f.home.set(p.x + (kind === "bomber" ? side * 3 : side * 9), p.y + (kind === "bomber" ? 13 : kind === "owl" ? 4 : 3), z);
  });
}

function hpOf(f) { return f.kind === "owl" ? 2 * ((L && L.crowHp) || 1) : f.kind === "bomber" ? 6 : 1; }

// one acorn from `from` toward `to` (or led at the plane), turned sideways by yaw
function acorn(from, to, speed, yaw = 0) {
  const a = E.acorns.find((x) => x.life <= 0);
  if (!a) return;
  a.life = 5.5; a.m.visible = true; a.m.position.copy(from);
  a.v.copy(to).sub(from).setLength(speed);
  if (yaw) a.v.applyAxisAngle(UP, yaw);
}
function leadAt(from, out) {
  const p = CS.rig.position, S = CS.S, dz = Math.max(10, from.z - p.z);
  const T = dz / (36.4 * ((L && L.acorn) || 1)), vz = S.vz != null ? S.vz : S.speed || 26;
  out.set(p.x + S.vx * T * 0.5, p.y + S.vy * T * 0.5, p.z + vz * T);
  return { T, speed: out.distanceTo(from) / T };
}

function dropBomb(from) {
  const b = bombs.find((x) => x.life <= 0);
  if (!b) return;
  const p = CS.rig.position;
  b.life = 4; b.vy = 0; b.ty = p.y;
  b.m.position.copy(from); b.m.visible = true;
  b.ring.position.set(from.x, p.y, from.z); b.ring.visible = true;
}

function summonBees() {
  const g = boss.o.g.position;
  let n = 0;
  for (const f of foes) {
    if (!f.summon || f.state !== "gone" || n >= 3) continue;
    f.home.set(g.x + (n - 1) * 6, g.y + 4 + n, g.z - 8);
    revive(f, 1); f.act = true; n++;
    CS.burst(f.home, 0xffd23a, 10, 6);
  }
  if (n) CS.toast("کاپیتان زنبورها رو صدا زد! 🐝", 1500);
}

// ---- boss
const BZ = () => CS.LEN - 110;
function bossHud() {
  const on = boss && boss.fight && boss.state === "alive";
  $("bossHud").hidden = !on;
  if (on) $("bossFill").style.width = Math.max(0, (boss.hp / boss.maxHp) * 100) + "%";
}
function bossDown() {
  boss.state = "falling"; boss.vy = 0; boss.boomT = 1.4; boss.fight = false;
  CS.holdZ = null;
  bossHud();
  E.credit(boss, KIND.boss.pts, KIND.boss.coins);
  CS.shake && CS.shake(0.6);
  CS.sfx("goal");
  if (gateWall) gateWall.visible = false;
  CS.toast("کاپیتان کلاغ شکست خورد! دروازه باز شد 🏁  +۲۰۰ سکه", 3200);
}
CS.gateLocked = () => !!(boss && boss.on && boss.state === "alive");
CS.bossPhase = () => (boss && boss.on && boss.fight && boss.state === "alive" ? boss.ph || 0 : 0); // hazards.js: storm during phase 3

function bossUpdate(dt, t) {
  const f = boss, g = f.o.g, p = CS.rig.position, bz = BZ();
  f.o.wings.forEach((w, k) => (w.rotation.z = Math.sin(t * 5) * 0.4 * (k ? 1 : -1)));
  f.o.flag.rotation.y = Math.sin(t * 4) * 0.3;
  if (f.o.prop) f.o.prop.rotation.z += dt * (f.state === "falling" ? 4 : 14);
  if (f.state === "falling") {
    if (f.boomT > 0) {
      f.boomT -= dt;
      if (Math.random() < dt * 14) {
        tmp.copy(g.position).add(tmp2.set((Math.random() - 0.5) * 14, Math.random() * 12, (Math.random() - 0.5) * 16));
        CS.burst(tmp, [0xff7a1a, 0xffd23a, 0xff3b30, 0x5a3a20][(Math.random() * 4) | 0], 30, 16);
        CS.vfx && CS.vfx.explode(tmp, 1.6, Math.random() < 0.5 ? "crow" : null);
        CS.sfx("pop");
      }
      return;
    }
    f.vy -= 14 * dt; g.position.y += f.vy * dt; g.rotation.z += dt * 0.6; g.rotation.x += dt * 0.3;
    if (g.position.y < -80) { f.state = "gone"; g.visible = false; }
    return;
  }
  if (f.state !== "alive") return;
  if (!f.fight && p.z > bz - 260) {
    f.fight = true; f.ph = 0; f.cd = 2; f.sumCd = 0;
    CS.holdZ = bz - 60;
    CS.toast("☠️ کاپیتان کلاغ! کشتی‌اش رو غرق کن", 2600);
    bossHud();
  }
  const k = f.hp / f.maxHp, ph = k > 2 / 3 ? 1 : k > 1 / 3 ? 2 : 3;
  if (f.fight && ph !== f.ph) {
    if (f.ph) CS.toast(ph === 2 ? "مرحلهٔ ۲: زنبورهای کاپیتان!" : "مرحلهٔ ۳: رگبار بلوط! ⚠️", 1800);
    f.ph = ph; f.sumCd = 0.5;
  }
  const sway = ph === 3 && f.fight ? Math.sin(t * 0.9) * 22 : Math.sin(t * 0.4) * 3;
  g.position.set(Math.max(-40, Math.min(40, f.home.x + sway)), f.home.y + Math.sin(t * 1.2) * 1.2, f.home.z);
  g.rotation.z = Math.sin(t * 1.2) * 0.04 - (ph === 3 ? Math.cos(t * 0.9) * 0.08 : 0);
  if (!f.fight || !CS.isPlaying()) return;
  const from = tmp2.copy(g.position); from.y += 5; from.z -= 9;
  f.cd -= dt;
  if (ph === 3) {
    if (f.cd <= 0) {
      f.cd = 0.17;
      tmp.set(g.position.x + Math.sin(t * 2.4) * 30, p.y + Math.sin(t * 3.3) * 6, p.z);
      acorn(from, tmp, 34);
      if (Math.random() < 0.3) CS.sfx("acorn");
    }
  } else if (f.cd <= 0) {
    f.cd = ph === 1 ? 2.3 : 3;
    for (const o of [-8, -4, 0, 4, 8]) { tmp.set(p.x + o, p.y + (o ? (Math.random() - 0.5) * 4 : 0), p.z); acorn(from, tmp, 30); }
    CS.sfx("acorn");
  }
  if (ph === 2) { f.sumCd -= dt; if (f.sumCd <= 0) { f.sumCd = 8; summonBees(); } }
  bossHud();
}

CS.mods.push({
  init(ctx) {
    scene = ctx.scene; E = CS.enemy;
    Gm = {
      ball: new THREE.SphereGeometry(1, 12, 9),
      band: new THREE.CylinderGeometry(0.73, 0.73, 0.22, 12).rotateX(Math.PI / 2),
      sting: new THREE.ConeGeometry(0.18, 0.5, 6).rotateX(-Math.PI / 2),
      eye: new THREE.SphereGeometry(0.12, 8, 6),
      beeWing: new THREE.BoxGeometry(1.1, 0.04, 0.6),
      owlWing: new THREE.BoxGeometry(2.2, 0.3, 1.6),
      bigWing: new THREE.BoxGeometry(3, 0.3, 1.8),
      beak: new THREE.ConeGeometry(0.2, 0.6, 6).rotateX(Math.PI / 2),
      helmet: new THREE.SphereGeometry(1, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      spike: new THREE.ConeGeometry(0.3, 0.9, 6),
      visor: new THREE.BoxGeometry(2.6, 0.3, 0.4),
      rope: new THREE.CylinderGeometry(0.05, 0.05, 6, 4),
      box: new THREE.BoxGeometry(1, 1, 1),
      prow: new THREE.ConeGeometry(2.6, 4, 4).rotateX(Math.PI / 2).rotateZ(Math.PI / 4),
      mast: new THREE.CylinderGeometry(0.35, 0.45, 17, 8),
      flag: new THREE.PlaneGeometry(3.4, 2).translate(1.7, 0, 0),
      patch: new THREE.BoxGeometry(0.6, 0.45, 0.15),
      hat: new THREE.CylinderGeometry(0.9, 1.6, 1.1, 10),
      bomb: new THREE.SphereGeometry(0.8, 10, 8),
      ring: new THREE.RingGeometry(3.4, 4.4, 28).rotateX(-Math.PI / 2),
      sail: billow(10, 8, 1.1), topsail: billow(7, 3.6, 0.6, 0.5),
      hub: new THREE.CylinderGeometry(0.35, 0.5, 0.7, 8).rotateX(Math.PI / 2),
      lamp: new THREE.CylinderGeometry(0.32, 0.32, 0.7, 6),
      lampCap: new THREE.ConeGeometry(0.42, 0.4, 6),
    };
    M = {
      bee: lam(0xffc61a, { emissive: 0x3a2a00 }), black: lam(0x1d1d24), eye: new THREE.MeshBasicMaterial({ color: 0xffffff }),
      white: new THREE.MeshBasicMaterial({ color: 0xffffff }),
      glass: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 }),
      owl: lam(0x7d7f88), belly: lam(0xc9c6bd), eyeY: new THREE.MeshBasicMaterial({ color: 0xffd23a }),
      metal: std(0xb8c0cc, { metalness: 0.8, roughness: 0.3 }), beak: lam(0xffa21a), crow: lam(0x2a2a38),
      dark: std(0x2e2440, { roughness: 0.5, emissive: 0x0a0614 }), rope: lam(0xc8b08a),
      wood: lam(0x8a5a32), woodD: lam(0x5e3c22), sail: lam(0xf2e6c8, { side: THREE.DoubleSide }),
      flag: lam(0x1d1d24, { side: THREE.DoubleSide }), gold: lam(0xffc43a, { emissive: 0x4a3000 }),
      bomb: lam(0x202028),
      rig: new THREE.LineBasicMaterial({ color: 0x2a1d12 }),
      lamp: lam(0xffd890, { emissive: 0xffa030 }),
    };
    M.sail = lam(0xffffff, { side: THREE.DoubleSide, map: skullTex() });
    if (CS.glow) CS.glow(M.lamp, 0xffb040, 1.1, 0.6);
    add("bee", 6, 2.4, 2); add("owl", 3, 4, 4.5); add("bomber", 3, 5, 13.5);
    add("bee", 9, 2.4, 2); foes.slice(-9).forEach((f) => (f.summon = true));
    add("boss", 1); boss = foes[foes.length - 1];
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide });
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Group();
      mesh(Gm.bomb, M.bomb, 0, 0, 0, 0, 0, 0, m);
      mesh(Gm.spike, M.gold, 0, 0.9, 0, 0.5, m);
      const ring = new THREE.Mesh(Gm.ring, ringMat);
      m.visible = ring.visible = false; scene.add(m, ring);
      bombs.push({ m, ring, life: 0, vy: 0, ty: 0 });
    }
    const wc = document.createElement("canvas"); wc.width = 64; wc.height = 64;
    const wg = wc.getContext("2d");
    wg.fillStyle = "rgba(255,60,40,0.35)"; wg.fillRect(0, 0, 64, 64);
    wg.strokeStyle = "rgba(255,230,200,0.7)"; wg.lineWidth = 4;
    for (let i = -64; i < 64; i += 16) { wg.beginPath(); wg.moveTo(i, 64); wg.lineTo(i + 64, 0); wg.stroke(); }
    const wt = new THREE.CanvasTexture(wc); wt.wrapS = wt.wrapT = THREE.RepeatWrapping; wt.repeat.set(10, 7);
    gateWall = new THREE.Mesh(new THREE.PlaneGeometry(104, 70), new THREE.MeshBasicMaterial({ map: wt, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    gateWall.position.set(0, 39, CS.LEN); gateWall.visible = false; scene.add(gateWall);
  },
  level(lv) {
    L = lv;
    place();
    const p = CS.path(BZ());
    boss.home.set(p.x, p.y + 2, BZ());
    boss.on = !!lv.boss;
  },
  reset(full) {
    for (const f of foes) {
      if (f.kind === "boss") continue;
      if (f.placed) revive(f, hpOf(f));
      else { f.state = "gone"; f.on = false; f.o.g.visible = false; if (f.bar) f.bar.s.visible = false; }
    }
    for (const b of bombs) { b.life = 0; b.m.visible = b.ring.visible = false; }
    if (full) {
      CS.holdZ = null;
      if (boss.on) { revive(boss, 40); boss.fight = false; } else { boss.state = "gone"; boss.o.g.visible = false; }
      if (gateWall) gateWall.visible = boss.on;
      bossHud();
    }
  },
  end() { CS.holdZ = null; $("bossHud").hidden = true; },
  update(dt, t) {
    const p = CS.rig.position;
    for (const f of foes) {
      if (f.state === "gone") continue;
      if (f.kind === "boss") { bossUpdate(dt, t); continue; }
      const g = f.o.g;
      f.o.wings.forEach((w, k) => (w.rotation.z = Math.sin(t * (f.kind === "bee" ? 40 : 6) + f.phase) * (f.kind === "bee" ? 0.8 : 0.5) * (k ? 1 : -1)));
      if (f.state === "falling") {
        f.vy -= 22 * dt; g.position.y += f.vy * dt; g.rotation.y += dt * f.spin; g.rotation.z += dt * 4;
        if (g.position.y < -60) { f.state = "gone"; g.visible = false; }
        continue;
      }
      const dz = g.position.z - p.z;
      if (f.kind === "bee") {
        if (!f.act && dz < 95) f.act = true;
        if (f.act) {
          g.position.z -= 17 * dt;
          g.position.x = damp(g.position.x, p.x + Math.sin(t * 7 + f.phase) * 5, 2.2, dt);
          g.position.y = damp(g.position.y, p.y + Math.cos(t * 5 + f.phase) * 1.5, 2.2, dt);
          g.rotation.z = Math.cos(t * 7 + f.phase) * 0.5;
          if (g.position.distanceTo(p) < 2.6) {
            f.state = "gone"; g.visible = false; if (f.bar) f.bar.s.visible = false;
            CS.burst(g.position, 0xffd23a, 16, 8);
            if (CS.damage()) CS.toast("زنبور نیشت زد! 🐝");
          } else if (g.position.z < p.z - 15) { f.state = "gone"; g.visible = false; }
        } else g.position.y = f.home.y + Math.sin(t * 3 + f.phase) * 0.6;
      } else if (f.kind === "owl") {
        g.position.set(f.home.x + Math.sin(t * 0.35 + f.phase) * 3, f.home.y + Math.sin(t * 0.8 + f.phase) * 0.8, f.home.z);
        if (dz > 25 && dz < 100) {
          f.cd -= dt;
          if (f.cd <= 0) {
            f.cd = 3.5;
            const from = tmp2.copy(g.position), { speed } = leadAt(from, tmp);
            for (const y of [-0.2, 0, 0.2]) acorn(from, tmp, speed, y);
            CS.sfx("acorn");
          }
        }
      } else if (f.kind === "bomber") {
        g.position.set(f.home.x + Math.sin(t * 0.5 + f.phase) * 5, f.home.y + Math.sin(t * 0.9 + f.phase), f.home.z);
        f.cd -= dt;
        if (f.cd <= 0 && dz > 12 && dz < 48 && Math.abs(g.position.x - p.x) < 14 && p.y < g.position.y - 3) {
          f.cd = 1.3; dropBomb(g.position); CS.sfx("tick");
        }
      }
    }
    for (const b of bombs) {
      if (b.life <= 0) continue;
      b.life -= dt; b.vy -= 25 * dt; b.m.position.y += b.vy * dt; b.m.rotation.x += dt * 3;
      b.ring.scale.setScalar(1 + 0.12 * Math.sin(t * 18));
      if (b.m.position.y <= b.ty || b.life <= 0) {
        CS.burst(b.m.position, 0xff7a1a, 26, 13); CS.sfx("pop");
        CS.vfx && CS.vfx.explode(b.m.position, 1.1);
        if (b.m.position.distanceTo(p) < 4.6 && CS.damage()) CS.toast("بمب خوردی! 💣");
        b.life = 0; b.m.visible = b.ring.visible = false;
      }
    }
    if (gateWall && gateWall.visible) gateWall.material.opacity = 0.75 + 0.2 * Math.sin(t * 4);
  },
});
})();
