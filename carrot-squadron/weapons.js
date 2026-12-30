// Weapons: the equipped gun decides what CS.fire throws. Damage and fire-rate upgrades multiply on top.
(() => {
const THREE = window.THREE;
const CS = (window.CS = window.CS || {});
CS.mods = CS.mods || [];

const W = [
  { id: "carrot", emoji: "🥕", name: "تفنگ هویجی", desc: "یک هویج دنبال‌کننده؛ همان همیشگی.", cost: 0, rate: 1, dmg: 1, pitch: 1 },
  { id: "triple", emoji: "🥕🥕🥕", name: "هویج سه‌تایی", desc: "سه هویج با ۱۲ درجه پخش، هر کدام ۷۰٪ آسیب.", cost: 150, rate: 1, dmg: 0.7, pitch: 1.25 },
  { id: "pea", emoji: "🟢", name: "مسلسل نخودی", desc: "نخودهای ریز، سه برابر سریع‌تر، ۳۵٪ آسیب.", cost: 250, rate: 3, dmg: 0.35, pitch: 1.8 },
  { id: "radish", emoji: "🚀", name: "موشک ترب", desc: "موشک دنبال‌کننده، ۲۵۰٪ آسیب و انفجار ۸ متری؛ کند.", cost: 400, rate: 0.4, dmg: 2.5, pitch: 0.6 },
];
const UP_COST = [100, 200, 350];

const data = () => {
  const d = CS.save.data, w = d.weapons || (d.weapons = {});
  if (!Array.isArray(w.owned)) w.owned = [];
  if (!w.owned.includes("carrot")) w.owned.unshift("carrot");
  if (!w.lv || typeof w.lv !== "object") w.lv = {};
  if (!w.owned.includes(w.equipped)) w.equipped = "carrot";
  return w;
};
const level = (id) => Math.max(0, Math.min(UP_COST.length, data().lv[id] || 0));
const mul = (w) => w.dmg * (1 + 0.25 * level(w.id));
const cur = () => W.find((x) => x.id === data().equipped) || W[0];
CS.weapons = { list: W, upCost: UP_COST, data, level, mul };

// ---- projectiles of their own: peas and radish rockets
const peas = [], rockets = [];
CS.weapons.shots = [peas, rockets]; // hazards.js: shots break ice blocks
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), axis = new THREE.Vector3();
const TURN = (120 * Math.PI) / 180, SPLASH = 8;

function shoot(pool, speed, life, m, spread, homing) {
  const E = CS.enemy, p = CS.rig.position, b = pool.find((x) => x.life <= 0);
  if (!b) return;
  const lock = E.lock();
  b.life = life; b.mul = m; b.speed = speed; b.target = homing ? lock : null;
  b.m.position.set(p.x, p.y - 0.6, p.z + 3.5);
  b.m.visible = true;
  if (lock) b.v.copy(E.aimPoint(lock, tmp)).sub(b.m.position);
  else E.straightVel(b.v);
  b.v.normalize();
  if (spread) { b.v.x += (Math.random() - 0.5) * 2 * spread; b.v.y += (Math.random() - 0.5) * 2 * spread; }
  b.v.setLength(speed);
}

function explode(pos, m) {
  CS.burst && CS.burst(pos, 0xffc6dc, 34, 14);
  CS.vfx && CS.vfx.explode(pos, 1.3);
  CS.sfx("pop");
  CS.shake && CS.shake(0.12);
  for (const c of CS.enemy.crows) {
    if (c.state !== "alive") continue;
    if (c.kind) { if (CS.enemy.touches(c, pos, SPLASH - 3)) CS.enemy.hitCrow(c, pos, m); continue; }
    const cp = c.o.g.position;
    tmp2.copy(cp); tmp2.y += 6.2;
    if (cp.distanceTo(pos) < SPLASH || tmp2.distanceTo(pos) < SPLASH) CS.enemy.hitCrow(c, pos, m);
  }
}

CS.fire = () => {
  const w = cur(), E = CS.enemy, m = mul(w);
  if (w.id === "triple") { const a = (12 * Math.PI) / 180; for (const y of [-a, 0, a]) E.shootCarrot(y, m); }
  else if (w.id === "pea") shoot(peas, 100, 1.6, m, 0.04, false);
  else if (w.id === "radish") shoot(rockets, 55, 3.5, m, 0, true);
  else E.shootCarrot(0, m);
  if (w.rate !== 1) CS.S.cool = CS.S.fireInt / w.rate;
  CS.sfx("throw", w.pitch);
};

const hide = (b) => { b.life = 0; b.m.visible = false; b.target = null; };

CS.mods.push({
  init(ctx) {
    const peaGeo = new THREE.SphereGeometry(0.3, 10, 8);
    const peaMat = new THREE.MeshLambertMaterial({ color: 0x6fd44a, emissive: 0x1f5a10 });
    if (CS.glow) CS.glow(peaMat, 0x8aff5a, 0.45, 0.9);
    for (let i = 0; i < 40; i++) {
      const m = new THREE.Mesh(peaGeo, peaMat); m.visible = false; ctx.scene.add(m);
      peas.push({ m, v: new THREE.Vector3(), life: 0 });
    }
    const bodyGeo = new THREE.CylinderGeometry(0.5, 0.35, 1.8, 10).rotateX(Math.PI / 2);
    const noseGeo = new THREE.ConeGeometry(0.5, 0.9, 10).rotateX(Math.PI / 2).translate(0, 0, 1.35);
    const leafGeo = new THREE.ConeGeometry(0.3, 1, 5).rotateX(-Math.PI / 2).translate(0, 0, -1.3);
    const radMat = new THREE.MeshStandardMaterial({ color: 0xffe2ee, emissive: 0x5a2038, roughness: 0.4 });
    const tipMat = new THREE.MeshStandardMaterial({ color: 0xff7aa8, emissive: 0x501020, roughness: 0.4 });
    const leafMat = new THREE.MeshLambertMaterial({ color: 0x4caf3a });
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Group();
      m.add(new THREE.Mesh(bodyGeo, radMat), new THREE.Mesh(noseGeo, tipMat), new THREE.Mesh(leafGeo, leafMat));
      m.visible = false; ctx.scene.add(m);
      rockets.push({ m, v: new THREE.Vector3(), life: 0 });
    }
  },
  reset() { for (const b of [...peas, ...rockets]) hide(b); },
  update(dt) {
    if (!CS.enemy) return;
    for (const pool of [peas, rockets]) {
      for (const b of pool) {
        if (b.life <= 0) continue;
        b.life -= dt;
        if (b.target && b.target.state !== "alive") b.target = null;
        if (b.target) {
          CS.enemy.aimPoint(b.target, tmp).sub(b.m.position);
          const ang = b.v.angleTo(tmp);
          if (ang > 1e-4) {
            axis.crossVectors(b.v, tmp);
            if (axis.lengthSq() > 1e-8) b.v.applyAxisAngle(axis.normalize(), Math.min(ang, TURN * dt));
          }
          b.v.setLength(b.speed);
        }
        b.m.position.addScaledVector(b.v, dt);
        b.m.lookAt(tmp2.copy(b.m.position).add(b.v));
        if (b.life <= 0) { hide(b); continue; }
        const c = CS.enemy.hitAt(b.m.position);
        if (!c) continue;
        if (pool === rockets) explode(b.m.position, b.mul);
        else CS.enemy.hitCrow(c, b.m.position, b.mul);
        hide(b);
      }
    }
  },
});
})();
