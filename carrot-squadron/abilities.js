// Abilities «قابلیت‌ها»: one equipped special move on a second round button (E or Shift), with a cooldown.
(() => {
const THREE = window.THREE;
const CS = (window.CS = window.CS || {});
CS.mods = CS.mods || [];
const $ = (id) => document.getElementById(id);

const A = [
  { id: "turbo", emoji: "🚀", name: "توربو", desc: "یک ثانیه جهش رو به جلو؛ در این مدت آسیب نمی‌بینی.", cost: 120, cd: 8 },
  { id: "cloud", emoji: "☁️", name: "بمب ابر", desc: "انفجار ابر سفید: همهٔ بلوط‌ها پاک می‌شوند و کلاغ‌های تا ۳۰ متری ۳ آسیب می‌خورند.", cost: 200, cd: 15 },
  { id: "magnet", emoji: "🧲", name: "آهنربای طلایی", desc: "۶ ثانیه هویج‌ها و قلب‌های تا ۸۰ متری را به سمتت می‌کشد.", cost: 150, cd: 18 },
];
const data = () => {
  const d = CS.save.data;
  let a = d.ability;
  if (!a || typeof a !== "object") a = d.ability = { owned: [], equipped: null };
  if (!Array.isArray(a.owned)) a.owned = [];
  if (!a.owned.includes(a.equipped)) a.equipped = null;
  return a;
};
const cur = () => A.find((x) => x.id === data().equipped) || null;
const st = { cool: 0, turbo: 0, magnet: 0, cloud: 0 };
CS.abilities = { list: A, data, turbo: () => st.turbo > 0 };
let btn, lines, glow, cloud;
const V = new THREE.Vector3();

function hud() {
  const a = cur();
  btn.hidden = !a;
  if (!a) return;
  btn.firstChild.textContent = a.emoji;
  btn.style.setProperty("--p", String(Math.max(0, st.cool) / a.cd));
  btn.classList.toggle("x-ready", st.cool <= 0);
  btn.setAttribute("aria-label", a.name + (st.cool > 0 ? " · در حال شارژ" : " · آماده"));
}

function use() {
  const a = cur();
  if (!a || st.cool > 0 || !CS.isPlaying || !CS.isPlaying()) return;
  st.cool = a.cd;
  const p = CS.rig.position;
  if (a.id === "turbo") {
    st.turbo = 1;
    CS.sfx("throw", 0.5); CS.shake && CS.shake(0.1);
  } else if (a.id === "cloud") {
    st.cloud = 0.8;
    cloud.position.copy(p); cloud.visible = true;
    CS.burst(p, 0xffffff, 80, 22);
    CS.sfx("pop"); CS.sfx("shield"); CS.shake && CS.shake(0.15);
    for (const n of CS.enemy.acorns) { n.life = 0; n.m.visible = false; }
    for (const c of CS.enemy.crows) {
      if (c.state === "alive" && c.o.g.position.distanceTo(p) < 30) CS.enemy.hitCrow(c, c.o.g.position, 3 / (CS.S.dmg || 1));
    }
  } else {
    st.magnet = 6;
    CS.sfx("heart");
  }
  CS.toast(a.emoji + " " + a.name + "!", 1000);
  hud();
}

const pull = (pos, dt) => {
  const p = CS.rig.position, d = pos.distanceTo(p);
  if (d > 80 || d < 0.01) return;
  pos.lerp(p, Math.min(1, (Math.max(40, d * 4) * dt) / d));
};

CS.mods.push({
  init(ctx) {
    btn = $("abilBtn");
    btn.addEventListener("pointerdown", (e) => { e.preventDefault(); use(); });
    addEventListener("keydown", (e) => {
      if (e.repeat || !["KeyE", "ShiftLeft", "ShiftRight"].includes(e.code)) return;
      use();
    });
    // turbo: no damage while dashing
    const dmg = CS.damage;
    CS.damage = () => (st.turbo > 0 ? false : dmg());
    // speed-line streaks around the plane
    lines = new THREE.Group();
    const lg = new THREE.BoxGeometry(0.07, 0.07, 7), lm = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false });
    for (let i = 0; i < 36; i++) {
      const m = new THREE.Mesh(lg, lm), a = Math.random() * 6.28, r = 3 + Math.random() * 7;
      m.position.set(Math.cos(a) * r, Math.sin(a) * r + 1, Math.random() * 40 - 12);
      lines.add(m);
    }
    lines.visible = false;
    ctx.rig.add(lines);
    glow = new THREE.Mesh(
      new THREE.SphereGeometry(5, 24, 16),
      new THREE.MeshBasicMaterial({ color: 0xffc83a, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    glow.visible = false;
    ctx.rig.add(glow);
    cloud = new THREE.Mesh(
      new THREE.SphereGeometry(1, 24, 16),
      new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xbfcfe0, transparent: true, opacity: 0.8, depthWrite: false })
    );
    cloud.visible = false;
    ctx.scene.add(cloud);
  },
  reset(full) {
    st.turbo = st.magnet = st.cloud = 0;
    if (full) st.cool = 0;
    for (const c of CS.items.carrots) if (c.h) { [c.x, c.y, c.z] = c.h; c.h = null; }
    lines.visible = glow.visible = cloud.visible = false;
    hud();
  },
  end() { st.turbo = st.magnet = st.cloud = 0; lines.visible = glow.visible = cloud.visible = false; },
  update(dt, t) {
    const a = cur();
    if (!a) return;
    if (st.cool > 0) {
      st.cool -= dt;
      if (st.cool <= 0) { CS.sfx("ready"); CS.toast(a.emoji + " " + a.name + " آماده است", 1100); }
    }
    hud();
    const p = CS.rig.position;
    // turbo dash
    if (st.turbo > 0) {
      st.turbo -= dt;
      p.z += CS.S.speed * 2.5 * dt;
      lines.visible = true;
      lines.children[0].material.opacity = Math.min(0.85, st.turbo * 3);
      for (const m of lines.children) { m.position.z -= 160 * dt; if (m.position.z < -14) m.position.z += 40; }
    } else lines.visible = false;
    // cloud burst
    if (st.cloud > 0) {
      st.cloud -= dt;
      const k = 1 - st.cloud / 0.8;
      cloud.scale.setScalar(2 + 28 * k);
      cloud.material.opacity = 0.8 * (1 - k);
      if (st.cloud <= 0) cloud.visible = false;
    }
    // golden magnet
    if (st.magnet > 0) {
      st.magnet -= dt;
      glow.visible = true;
      glow.scale.setScalar(1 + 0.08 * Math.sin(t * 8));
      glow.material.opacity = 0.22 * Math.min(1, st.magnet * 2);
      for (const c of CS.items.carrots) {
        if (c.got || c.ice) continue;
        if (!c.h) c.h = [c.x, c.y, c.z];
        V.set(c.x, c.y, c.z); pull(V, dt);
        c.x = V.x; c.y = V.y; c.z = V.z;
      }
      for (const h of CS.enemy.hearts) if (h.on) pull(h.m.position, dt);
    } else glow.visible = false;
  },
});
})();
