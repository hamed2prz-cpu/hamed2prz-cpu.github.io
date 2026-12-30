// Hazards: one mechanic per story level, picked by level.mech.id (endless waves copy it from their visual level).
// tornado (L2) · ice: falling icicles + frozen carrots (L3) · fog: fireflies, eye glints, lantern (L4) · storm: lightning strikes (L5)
(() => {
const THREE = window.THREE;
const CS = (window.CS = window.CS || {});
CS.mods = CS.mods || [];

let mech = null, scene = null, time = 0;
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const turbo = () => !!(CS.abilities && CS.abilities.turbo && CS.abilities.turbo());

function glowTex(inner, outer) {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d"), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, inner); gr.addColorStop(0.35, outer); gr.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
const sprite = (tex, color, opacity, scale) => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  s.scale.setScalar(scale);
  return s;
};

// ---------------- L2 tornado columns, each beside a golden ring
const TW = { group: null, list: [], push: 0, dir: 1 };
function buildTornado() {
  const g = (TW.group = new THREE.Group());
  const c = document.createElement("canvas"); c.width = 64; c.height = 128;
  const x = c.getContext("2d");
  x.fillStyle = "rgba(255,255,255,0.15)"; x.fillRect(0, 0, 64, 128);
  x.strokeStyle = "rgba(255,255,255,0.8)"; x.lineWidth = 6;
  for (let i = -128; i < 128; i += 22) { x.beginPath(); x.moveTo(0, i); x.lineTo(64, i + 48); x.stroke(); }
  const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(3, 2);
  const geo = new THREE.CylinderGeometry(7.5, 1.6, 42, 24, 1, true);
  const debrisGeo = new THREE.BoxGeometry(0.6, 0.6, 0.6), debrisMat = new THREE.MeshLambertMaterial({ color: 0x8a5a4a });
  const rings = CS.items.rings;
  [2, 5, 8, 10].forEach((k, i) => {
    const r = rings[k].mesh.position, side = i % 2 ? -1 : 1;
    const t = new THREE.Group();
    t.position.set(clamp(r.x + side * 10, -44, 44), r.y, r.z);
    const outer = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, color: 0xffe6d8, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide }));
    const inner = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, color: 0xc89a8a, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }));
    inner.scale.set(0.6, 1, 0.6);
    t.add(outer, inner);
    const debris = [];
    for (let j = 0; j < 8; j++) { const d = new THREE.Mesh(debrisGeo, debrisMat); t.add(d); debris.push({ m: d, a: j * 0.8, h: -18 + j * 5 }); }
    g.add(t);
    TW.list.push({ t, outer, inner, debris, warned: false, hit: false, side });
  });
  g.visible = false;
  scene.add(g);
}
function updateTornado(dt) {
  const p = CS.rig.position, S = CS.S;
  for (const w of TW.list) {
    w.outer.rotation.y += dt * 5; w.inner.rotation.y -= dt * 7;
    w.outer.material.map.offset.y -= dt * 0.6;
    for (const d of w.debris) {
      d.a += dt * (3 + d.h * 0.02); d.h += dt * 6; if (d.h > 20) d.h = -20;
      const r = 1.8 + (d.h + 21) * 0.14;
      d.m.position.set(Math.cos(d.a) * r, d.h, Math.sin(d.a) * r); d.m.rotation.x += dt * 4;
    }
    const tp = w.t.position, dz = tp.z - p.z;
    // telegraph: a gust you can hear, and the column quickens as you approach
    if (!w.warned && dz > 0 && dz < 70) { w.warned = true; CS.sfx("wind"); }
    if (dz > -3 && dz < 70) w.outer.rotation.y += dt * 4;
    if (w.hit || Math.abs(dz) > 8) continue;
    const dy = p.y - tp.y;
    if (Math.abs(dy) > 21) continue;
    const rad = (1.6 + ((dy + 21) / 42) * 5.9) * 0.8;
    if (Math.hypot(p.x - tp.x, dz) < rad) {
      w.hit = true;
      if (S.inv > 0 || turbo()) continue;
      TW.push = 1; TW.dir = Math.sign(p.x - tp.x) || -w.side;
      CS.sfx("wind"); CS.shake && CS.shake(0.12);
      CS.toast("🌪️ گردباد پرتت کرد!", 1200);
    }
  }
  if (TW.push > 0) {
    TW.push = Math.max(0, TW.push - dt);
    const k = TW.push;
    p.x = clamp(p.x + TW.dir * 36 * k * dt, -46, 46);
    S.vx = damp(S.vx, TW.dir * 10, 6, dt);
    CS.camRoll = TW.dir * 0.2 * Math.sin(Math.PI * (1 - k)) + Math.sin(time * 22) * 0.04 * k;
  } else CS.camRoll = 0;
}

// ---------------- L3 ice floes with icicles over the path, and frozen carrots
const IC = { group: null, floes: [], blocks: [], told: false };
function buildIce() {
  const g = (IC.group = new THREE.Group());
  const floeGeo = new THREE.IcosahedronGeometry(1, 1), floeMat = new THREE.MeshLambertMaterial({ color: 0xe8f6ff, emissive: 0x30506a, flatShading: true });
  const iceGeo = new THREE.ConeGeometry(0.5, 2.8, 6); iceGeo.rotateX(Math.PI);
  const iceMat = new THREE.MeshStandardMaterial({ color: 0xbfe8ff, emissive: 0x2a6a9a, roughness: 0.2, metalness: 0.1, transparent: true, opacity: 0.92 });
  const blue = glowTex("rgba(160,220,255,1)", "rgba(60,150,255,0.6)");
  for (let k = 0; k < 8; k++) {
    const z = 210 + k * 165, pp = CS.path(z);
    const f = new THREE.Group();
    f.position.set(pp.x, pp.y + 13, z);
    const rock = new THREE.Mesh(floeGeo, floeMat); rock.scale.set(5, 1.6, 4); f.add(rock);
    const glow = sprite(blue, 0x8fd0ff, 0, 12); glow.position.y = -3; f.add(glow);
    const ics = [-2.8, 0, 2.8].map((ox) => {
      const m = new THREE.Mesh(iceGeo, iceMat); m.position.set(ox, -2.6, 0); f.add(m);
      return { m, ox, vy: 0, state: "hang" };
    });
    g.add(f);
    IC.floes.push({ f, glow, ics, state: "hang", t: 0 });
  }
  // ice blocks around every sixth carrot: two shots to free
  const boxGeo = new THREE.BoxGeometry(2.8, 3.4, 2.8);
  IC.mat = new THREE.MeshPhongMaterial({ color: 0xbfe8ff, emissive: 0x1f5f8a, transparent: true, opacity: 0.55, shininess: 90, depthWrite: false });
  IC.crack = new THREE.MeshPhongMaterial({ color: 0xffffff, emissive: 0x5f8fb0, transparent: true, opacity: 0.35, shininess: 30, depthWrite: false });
  CS.items.carrots.forEach((c, i) => {
    if (i % 6 !== 2) return;
    const m = new THREE.Mesh(boxGeo, IC.mat); m.rotation.y = i; g.add(m);
    IC.blocks.push({ c, m });
  });
  g.visible = false;
  scene.add(g);
}
function resetIce(on) {
  for (const fl of IC.floes) {
    fl.state = "hang"; fl.t = 0; fl.glow.material.opacity = 0;
    for (const ic of fl.ics) { ic.state = "hang"; ic.vy = 0; ic.m.visible = true; ic.m.position.set(ic.ox, -2.6, 0); }
  }
  for (const b of IC.blocks) {
    b.c.ice = on && !b.c.got ? 2 : 0;
    b.m.visible = !!b.c.ice; b.m.material = IC.mat;
  }
}
function shotsNear(pos, r) {
  const pools = [CS.enemy && CS.enemy.shots].concat((CS.weapons && CS.weapons.shots) || []);
  for (const pool of pools) {
    if (!pool) continue;
    for (const s of pool) if (s.life > 0 && s.m.position.distanceTo(pos) < r) return s;
  }
  return null;
}
function updateIce(dt) {
  const p = CS.rig.position, S = CS.S, lead = (S.speed || 26) * 1.5 + 4;
  for (const fl of IC.floes) {
    const fp = fl.f.position, dz = fp.z - p.z;
    // floe body is solid
    if (Math.abs(dz) < 4 && Math.abs(p.x - fp.x) < 5 && Math.abs(p.y - fp.y) < 2) {
      if (CS.damage()) CS.toast("مراقب تکه‌های یخ باش!");
      p.y = Math.max(5, fp.y - 4);
    }
    if (fl.state === "hang" && dz > 0 && dz < lead) { fl.state = "warn"; fl.t = 0.8; CS.sfx("warn"); }
    if (fl.state === "warn") {
      fl.t -= dt;
      fl.glow.material.opacity = 0.55 + 0.4 * Math.sin(time * 30);
      for (const ic of fl.ics) ic.m.position.x = ic.ox + Math.sin(time * 60 + ic.ox) * 0.08;
      if (fl.t <= 0) { fl.state = "fall"; fl.glow.material.opacity = 0; for (const ic of fl.ics) { ic.state = "fall"; ic.vy = 0; } }
    }
    if (fl.state !== "fall") continue;
    for (const ic of fl.ics) {
      if (ic.state !== "fall") continue;
      ic.vy -= 45 * dt;
      ic.m.position.y += ic.vy * dt;
      ic.m.getWorldPosition(tmp); tmp.y -= 1.2;
      if (Math.abs(tmp.z - p.z) < 2.2 && Math.hypot(tmp.x - p.x, tmp.y - p.y) < 2.2) {
        if (turbo()) continue;
        if (CS.damage()) CS.toast("🧊 آخ! قندیل خوردی");
        ic.state = "gone"; ic.m.visible = false;
        CS.burst(tmp, 0xbfe8ff, 16, 8); CS.sfx("ice");
      } else if (ic.m.position.y < -60) { ic.state = "gone"; ic.m.visible = false; }
    }
  }
  for (const b of IC.blocks) {
    const c = b.c;
    if (!c.ice) continue;
    b.m.position.set(c.x, c.y + 0.2, c.z);
    const dz = c.z - p.z;
    if (dz < -5 || dz > 130) continue;
    if (!IC.told && dz < 60 && dz > 0) { IC.told = true; CS.toast("🧊 هویج یخ‌زده! دو بار بهش شلیک کن", 1800); }
    const s = shotsNear(b.m.position, 2.6);
    if (!s) continue;
    s.life = 0; s.m.visible = false; s.target = null;
    c.ice--;
    CS.sfx("ice");
    CS.burst(b.m.position, 0xdff4ff, c.ice ? 10 : 24, c.ice ? 6 : 10);
    if (c.ice) b.m.material = IC.crack;
    else { b.m.visible = false; CS.addScore(15); }
  }
}

// ---------------- L4 fog: fireflies on the safe path, eye glints, lantern
const FG = { group: null, flies: null, base: [], glints: [], lanterns: [], halo: null, lantern: 0, near: 0, far: 0 };
const FOG = { near: 12, far: 92, clearNear: 70, clearFar: 300 };
function buildFog() {
  const g = (FG.group = new THREE.Group());
  const n = Math.floor(CS.LEN / 5), pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const z = i * 5 + 20, pp = CS.path(z);
    FG.base.push([pp.x + (Math.random() - 0.5) * 3, pp.y + 1 + (Math.random() - 0.5) * 2, z, Math.random() * 6]);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  FG.flies = new THREE.Points(geo, new THREE.PointsMaterial({ map: glowTex("rgba(255,255,220,1)", "rgba(220,255,120,0.7)"), color: 0xe8ff8a, size: 1.6, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false }));
  FG.flies.material.color.multiplyScalar(1.5); // HDR so the safe-path fireflies bloom
  FG.flies.frustumCulled = false;
  g.add(FG.flies);
  // two red eyes on one sprite
  const c = document.createElement("canvas"); c.width = 64; c.height = 32;
  const x = c.getContext("2d");
  for (const cx of [18, 46]) {
    const gr = x.createRadialGradient(cx, 16, 0, cx, 16, 12);
    gr.addColorStop(0, "rgba(255,200,180,1)"); gr.addColorStop(0.3, "rgba(255,40,30,0.9)"); gr.addColorStop(1, "rgba(255,0,0,0)");
    x.fillStyle = gr; x.fillRect(cx - 14, 0, 28, 32);
  }
  const eyes = new THREE.CanvasTexture(c);
  for (let i = 0; i < 12; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: eyes, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    s.scale.set(3.2, 1.6, 1); s.visible = false; g.add(s); FG.glints.push(s);
  }
  // lanterns
  const warm = glowTex("rgba(255,240,190,1)", "rgba(255,160,40,0.6)");
  const bodyM = new THREE.MeshLambertMaterial({ color: 0xffb03a, emissive: 0xc86a10 }), capM = new THREE.MeshLambertMaterial({ color: 0x3a2a1a });
  if (CS.glow) CS.glow(bodyM, 0xffb040, 0.8, 0.8);
  for (const z of [430, 830, 1190]) {
    const pp = CS.path(z), l = new THREE.Group();
    l.position.set(pp.x, pp.y + 1, z);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 1.4, 8), bodyM); l.add(body);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.9, 0.6, 8), capM); cap.position.y = 1; l.add(cap);
    const halo = sprite(warm, 0xffc060, 0.9, 7); l.add(halo);
    g.add(l); FG.lanterns.push({ l, on: true });
  }
  FG.halo = sprite(warm, 0xffd080, 0, 26);
  CS.rig.add(FG.halo);
  g.visible = false;
  scene.add(g);
}
function setFog(near, far) { if (scene.fog) { scene.fog.near = near; scene.fog.far = far; } }
function updateFog(dt) {
  const p = CS.rig.position;
  // fog thins around the plane while the lantern burns
  if (FG.lantern > 0) {
    FG.lantern -= dt;
    if (FG.lantern <= 0) CS.toast("مه دوباره غلیظ شد 🌫️", 1200);
  }
  const lit = FG.lantern > 0;
  FG.near = damp(FG.near, lit ? FOG.clearNear : FOG.near, 2.5, dt);
  FG.far = damp(FG.far, lit ? FOG.clearFar : FOG.far, 2.5, dt);
  setFog(FG.near, FG.far);
  FG.halo.material.opacity = lit ? Math.min(0.35, FG.lantern * 0.3) * (0.85 + 0.15 * Math.sin(time * 9)) : 0;
  // fireflies drift along the safe line
  const a = FG.flies.geometry.attributes.position.array;
  FG.base.forEach((b, i) => {
    a[i * 3] = b[0] + Math.sin(time * 1.7 + b[3]) * 0.6;
    a[i * 3 + 1] = b[1] + Math.sin(time * 2.3 + b[3] * 2) * 0.5;
    a[i * 3 + 2] = b[2] + Math.cos(time * 1.3 + b[3]) * 0.6;
  });
  FG.flies.geometry.attributes.position.needsUpdate = true;
  FG.flies.material.size = 1.4 + 0.3 * Math.sin(time * 5);
  // a faint red glint where an enemy still hides in the fog
  let k = 0;
  const edge = FG.far - 14 - 20;
  for (const c of CS.enemy.crows) {
    if (k >= FG.glints.length) break;
    if (c.state !== "alive" || c.kind === "boss") continue;
    const cp = c.o.g.position, dz = cp.z - p.z;
    if (dz < edge || dz > edge + 110) continue;
    const s = FG.glints[k++];
    s.visible = true;
    s.position.set(cp.x, cp.y + (c.kind ? c.cy || 0 : 1), cp.z);
    const blink = Math.sin(time * 1.3 + cp.z) > 0.92 ? 0.1 : 1;
    s.material.opacity = 0.5 * clamp((dz - edge) / 18, 0, 1) * blink;
  }
  for (; k < FG.glints.length; k++) FG.glints[k].visible = false;
  for (const ln of FG.lanterns) {
    if (!ln.on) continue;
    ln.l.rotation.y += dt * 1.5;
    ln.l.position.y += Math.sin(time * 2 + ln.l.position.z) * dt * 0.6;
    if (Math.abs(ln.l.position.z - p.z) < 3 && Math.hypot(ln.l.position.x - p.x, ln.l.position.y - p.y) < 3.6 * ((CS.S && CS.S.magnet) || 1)) {
      ln.on = false; ln.l.visible = false;
      FG.lantern = 8;
      CS.sfx("heart"); CS.burst(ln.l.position, 0xffc060, 30, 10);
      CS.vfx && CS.vfx.pickup(ln.l.position, 3);
      CS.toast("🏮 فانوس! مه برای ۸ ثانیه کنار رفت", 1600);
    }
  }
}
function resetFog() {
  FG.lantern = 0;
  for (const ln of FG.lanterns) { ln.on = true; ln.l.visible = true; const pp = CS.path(ln.l.position.z); ln.l.position.y = pp.y + 1; }
  for (const s of FG.glints) s.visible = false;
  if (FG.halo) FG.halo.material.opacity = 0;
}

// ---------------- L5 lightning strikes: yellow circle 1.2 s ahead, then a bolt
const ST = { group: null, strikes: [], cd: 4 };
const WARN = 1.2, SEG = 9, IMPACT = 0.15;
function buildStorm() {
  const g = (ST.group = new THREE.Group());
  const ringGeo = new THREE.RingGeometry(3.3, 4, 36), discGeo = new THREE.CircleGeometry(3.3, 36);
  const beamGeo = new THREE.CylinderGeometry(0.18, 0.18, 1, 6), segGeo = new THREE.CylinderGeometry(0.32, 0.32, 1, 5);
  const flash = glowTex("rgba(255,255,240,1)", "rgba(255,230,90,0.7)");
  for (let i = 0; i < 3; i++) {
    const yel = new THREE.MeshBasicMaterial({ color: 0xffd23a, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide, fog: false });
    // light, see-through fills only: the disc and the beam are a pale yellow wash, never dark
    const soft = new THREE.MeshBasicMaterial({ color: 0xfff0a8, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false });
    const beamM = new THREE.MeshBasicMaterial({ color: 0xfff6d0, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false });
    const boltM = new THREE.MeshBasicMaterial({ color: 0xfff6c8, transparent: true, opacity: 1, depthWrite: false, fog: false, toneMapped: false });
    boltM.color.multiplyScalar(1.25); // only mildly HDR: a thin glow, never a blob that hides the plane
    const mark = new THREE.Group();
    const disc = new THREE.Mesh(discGeo, soft); disc.renderOrder = 2;
    const rim = new THREE.Mesh(ringGeo, yel); rim.renderOrder = 3;
    mark.add(rim, disc);
    const beam = new THREE.Mesh(beamGeo, beamM); beam.scale.y = 60; beam.position.y = 30; beam.renderOrder = 2; mark.add(beam);
    const bolt = new THREE.Group(), segs = [];
    for (let j = 0; j < SEG; j++) { const m = new THREE.Mesh(segGeo, boltM); bolt.add(m); segs.push(m); }
    const glow = sprite(flash, 0xfff0a0, 0, 4); bolt.add(glow); // impact flash, capped at ~4 units
    glow.material.color.multiplyScalar(1.1); // colour stays ≤ 1.3
    mark.visible = bolt.visible = false;
    g.add(mark, bolt);
    for (const o of [mark, bolt]) o.traverse((c) => { c.userData.csNoOutline = true; c.userData.gfxSet = true; c.castShadow = c.receiveShadow = false; });
    ST.strikes.push({ mark, yel, soft, beamM, bolt, segs, glow, boltM, t: 0, b: 0, gl: 0, at: new THREE.Vector3() });
  }
  g.visible = false;
  scene.add(g);
}
function fireBolt(s) {
  const pts = [];
  for (let j = 0; j <= SEG; j++) {
    const f = j / SEG;
    pts.push(new THREE.Vector3(s.at.x + (j && j < SEG ? (Math.random() - 0.5) * 5 : 0) + (1 - f) * 6, s.at.y + (1 - f) * 60, s.at.z + (j && j < SEG ? (Math.random() - 0.5) * 2 : 0)));
  }
  s.segs.forEach((m, j) => {
    const a = pts[j], b = pts[j + 1];
    tmp.copy(b).sub(a);
    m.scale.set(1, tmp.length(), 1);
    m.position.copy(a).addScaledVector(tmp, 0.5);
    m.quaternion.setFromUnitVectors(UP, tmp.normalize());
  });
  s.glow.position.copy(s.at);
  s.bolt.visible = true; s.b = 0.25; s.gl = IMPACT;
  s.mark.visible = false;
  CS.flash && CS.flash();
  CS.sfx("bolt"); CS.shake && CS.shake(0.15);
  CS.burst(s.at, 0xffe066, 20, 12);
  const p = CS.rig.position;
  if (Math.abs(p.z - s.at.z) < 5 && Math.hypot(p.x - s.at.x, p.y - s.at.y) < 4 && !turbo()) {
    if (CS.damage()) CS.toast("⚡ صاعقه خوردی!", 1200);
  }
}
function updateStorm(dt) {
  const p = CS.rig.position, S = CS.S, ph = CS.bossPhase ? CS.bossPhase() : 0;
  ST.cd -= dt;
  if (ST.cd <= 0) {
    const s = ST.strikes.find((x) => x.t <= 0 && x.b <= 0);
    if (s) {
      s.t = WARN;
      s.at.set(clamp(p.x + S.vx * 0.7, -46, 46), clamp(p.y + S.vy * 0.4, 5, 70), p.z + (S.vz == null ? S.speed : S.vz) * WARN);
      s.mark.position.copy(s.at); s.mark.visible = true;
      CS.sfx("warn");
    }
    ST.cd = ph === 3 ? 1.1 + Math.random() * 0.5 : 2.4 + Math.random() * 1.6;
  }
  for (const s of ST.strikes) {
    if (s.t > 0) {
      s.t -= dt;
      const k = 1 - s.t / WARN;
      s.mark.scale.setScalar(1.7 - 0.7 * k);
      s.mark.lookAt(CS.camera.position.x, s.at.y, CS.camera.position.z);
      s.yel.opacity = 0.55 + 0.45 * Math.abs(Math.sin(time * (8 + 14 * k)));
      s.soft.opacity = 0.1 + 0.2 * k;
      s.beamM.opacity = 0.08 + 0.12 * k;
      if (s.t <= 0) fireBolt(s);
    }
    if (s.b > 0) {
      s.b -= dt;
      s.boltM.opacity = Math.max(0, s.b / 0.25) * (Math.random() < 0.3 ? 0.4 : 1);
      s.gl = Math.max(0, s.gl - dt);
      s.glow.material.opacity = 0.7 * (s.gl / IMPACT); // impact flash lasts 0.15 s
      if (s.b <= 0) { s.bolt.visible = false; s.gl = 0; s.glow.material.opacity = 0; }
    }
  }
}
function resetStorm(full) {
  ST.cd = full ? 4 : 2;
  for (const s of ST.strikes) { s.t = 0; s.b = 0; s.mark.visible = false; s.bolt.visible = false; }
}

// ---------------- wiring
function show() {
  TW.group.visible = mech === "tornado";
  IC.group.visible = mech === "ice";
  FG.group.visible = mech === "fog";
  ST.group.visible = mech === "storm";
}
function resetAll(full) {
  TW.push = 0; CS.camRoll = 0;
  for (const w of TW.list) { w.hit = false; w.warned = false; }
  resetIce(mech === "ice");
  if (full) IC.told = false;
  resetFog();
  if (mech === "fog") { FG.near = FOG.near; FG.far = FOG.far; setFog(FG.near, FG.far); }
  resetStorm(full);
}

CS.mods.push({
  init(ctx) {
    scene = ctx.scene;
    buildTornado(); buildIce(); buildFog(); buildStorm();
    // no hazard ever gets a toon outline
    for (const g of [TW.group, IC.group, FG.group, ST.group]) if (g) g.traverse((o) => { o.userData.csNoOutline = true; });
  },
  level(L) {
    mech = (L && L.mech && L.mech.id) || null;
    show();
    resetAll(true);
  },
  reset(full) { resetAll(full); },
  end() {
    CS.camRoll = 0; TW.push = 0;
    for (const s of ST.strikes) { s.t = 0; s.b = 0; s.mark.visible = false; s.bolt.visible = false; }
    if (FG.halo) FG.halo.material.opacity = 0;
  },
  update(dt) {
    time += dt;
    if (!mech || !CS.S) return;
    if (mech === "tornado") updateTornado(dt);
    else if (mech === "ice") updateIce(dt);
    else if (mech === "fog") updateFog(dt);
    else if (mech === "storm") updateStorm(dt);
  },
});
})();
