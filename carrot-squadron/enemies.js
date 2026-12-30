// Enemies: crows hanging from balloons, carrot bombs, acorns thrown by later crows, hearts they drop.
(() => {
const THREE = window.THREE;

const CS = (window.CS = window.CS || {});
CS.mods = CS.mods || [];

const crows = [], bombs = [], acorns = [], hearts = [], floats = [];
let G, Mt, scene;
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
const CARROT_SPEED = 85;
// aim tuning
const AIM = { minZ: 15, maxZ: 110, coneK: 0.12, coneB: 3, turn: (25 * Math.PI) / 180, hitBody: 3.0, hitBalloon: 3.5, crossZ: 40 };
const axis = new THREE.Vector3();
let cross = null;
const straightVel = (out) => out.set(CS.S.vx * 0.6, CS.S.vy * 0.6, CARROT_SPEED);
const GOLD = new THREE.Color(0xffc43a), LOCKED = new THREE.Color(0xff5a1f);
let lockT = null, lockAge = 0, reticle = null, ringTex = null, brackets = null;
let combo = 0, comboT = 0;

// white ring with a dark outline, tinted per use
function makeRingTex() {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d");
  const ring = (w, col) => {
    g.strokeStyle = col; g.lineWidth = w;
    g.beginPath(); g.arc(64, 64, 50, 0, Math.PI * 2); g.stroke();
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      g.beginPath(); g.moveTo(64 + Math.cos(a) * 40, 64 + Math.sin(a) * 40); g.lineTo(64 + Math.cos(a) * 60, 64 + Math.sin(a) * 60); g.stroke();
    }
  };
  ring(8, "rgba(40,20,0,0.55)");
  ring(4, "#ffffff");
  const t = new THREE.CanvasTexture(c);
  t.encoding = THREE.sRGBEncoding;
  return t;
}

function textTex(str, color) {
  const c = document.createElement("canvas"); c.width = 256; c.height = 128;
  const g = c.getContext("2d");
  g.font = "800 64px Vazirmatn, Geist, sans-serif";
  g.textAlign = "center"; g.textBaseline = "middle";
  g.lineWidth = 10; g.strokeStyle = "rgba(90,30,0,0.85)"; g.strokeText(str, 128, 64);
  g.fillStyle = color; g.fillText(str, 128, 64);
  const t = new THREE.CanvasTexture(c);
  t.encoding = THREE.sRGBEncoding;
  return t;
}

function floatText(pos, str, color = "#ffd23a", k = 1) {
  const f = floats.find((x) => x.life <= 0) || floats[0];
  if (!f) return;
  if (f.s.material.map) f.s.material.map.dispose();
  f.s.material.map = textTex(str, color);
  f.s.material.needsUpdate = true;
  f.s.position.copy(pos);
  f.s.visible = true;
  f.life = 1;
  f.k = k;
}

// HP bar sprite above an enemy, shown once it is damaged
function makeBar(w) {
  const cv = document.createElement("canvas"); cv.width = 64; cv.height = 10;
  const tex = new THREE.CanvasTexture(cv);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.scale.set(w, w * 0.16, 1); s.renderOrder = 9; s.visible = false;
  return { s, g: cv.getContext("2d"), tex };
}
function setBar(c) {
  const b = c.bar;
  if (!b) return;
  const k = Math.max(0, c.hp / c.maxHp);
  b.s.visible = c.state === "alive" && k < 1 && (!!c.kind || c.maxHp > 1);
  if (!b.s.visible) return;
  b.g.clearRect(0, 0, 64, 10);
  b.g.fillStyle = "rgba(20,20,34,0.8)"; b.g.fillRect(0, 0, 64, 10);
  b.g.fillStyle = k > 0.5 ? "#4cd964" : k > 0.25 ? "#ffb02e" : "#ff3b30"; b.g.fillRect(2, 2, 60 * k, 6);
  b.tex.needsUpdate = true;
}
// does a shot at pos touch enemy c (pad widens it for splash)
function touches(c, pos, pad = 0) {
  const cp = c.o.g.position;
  if (c.kind) { tmp.copy(cp); tmp.y += c.cy || 0; return tmp.distanceTo(pos) < c.r + pad; }
  if (Math.abs(cp.z - pos.z) > 9) return false;
  tmp.copy(cp); tmp.y += 6.2;
  return tmp.distanceTo(pos) < AIM.hitBalloon || cp.distanceTo(pos) < AIM.hitBody;
}

// a carrot hit: subtract damage, show a small number, pop when HP runs out
function hitCrow(c, at, mul = 1) {
  if (c.state !== "alive") return;
  CS.vfx && CS.vfx.hit(at);
  const dmg = (CS.S.dmg || 1) * mul;
  c.hp -= dmg;
  tmp2.copy(at); tmp2.x += (Math.random() - 0.5) * 3; tmp2.y += 1.5;
  floatText(tmp2, "-" + String(Math.round(dmg * 10) / 10).replace(".", "٫").replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d]), "#ffffff", 0.5);
  if (c.hp <= 0) (c.kill ? c.kill(c) : pop(c));
  else { CS.sfx("tick"); CS.burst(at, 0xffffff, 8, 6); }
  setBar(c);
  if (c.onHit) c.onHit(c);
}

function makeCrow() {
  const g = new THREE.Group();
  const balloon = new THREE.Mesh(G.balloon, Mt.balloon);
  balloon.scale.set(2, 2.4, 2); balloon.position.y = 6.2; g.add(balloon);
  const knot = new THREE.Mesh(G.knot, Mt.balloon); knot.position.y = 3.8; g.add(knot);
  const str = new THREE.Mesh(G.string, Mt.string); str.position.y = 2.4; g.add(str);
  str.userData.csNoOutline = knot.userData.csNoOutline = true; // strings never get a toon outline
  const crow = new THREE.Group(); crow.rotation.y = Math.PI; g.add(crow);
  const bar = makeBar(4); bar.s.position.y = 9.6; g.add(bar.s);
  scene.add(g);
  // the animated crow model, turned with `crow` to face the oncoming plane (-z)
  const bird = CS.birds && CS.birds.make("crow", 4, g);
  if (bird) { bird.obj.position.y = -1.1; crow.add(bird.obj); return { g, balloon, knot, str, wings: [], bar, bird }; }
  const bd = new THREE.Mesh(G.ball, Mt.crow); bd.scale.set(0.9, 0.8, 1.2); crow.add(bd);
  const hd = new THREE.Mesh(G.ball, Mt.crow); hd.scale.setScalar(0.6); hd.position.set(0, 0.7, 0.75); crow.add(hd);
  const bk = new THREE.Mesh(G.beak, Mt.beak); bk.position.set(0, 0.62, 1.4); crow.add(bk);
  for (const sx of [-0.22, 0.22]) {
    const e = new THREE.Mesh(G.eye, Mt.eye); e.position.set(sx, 0.86, 1.22); crow.add(e);
  }
  const wings = [];
  for (const sx of [-1, 1]) {
    const piv = new THREE.Group(); piv.position.set(0.7 * sx, 0.25, 0);
    const w = new THREE.Mesh(G.wing, Mt.crow); w.position.x = 0.9 * sx; piv.add(w);
    crow.add(piv); wings.push(piv);
  }
  return { g, balloon, knot, str, wings, bar };
}

function heartGeo() {
  const s = new THREE.Shape();
  s.moveTo(0, -1);
  s.bezierCurveTo(-0.2, -0.7, -1.2, -0.2, -1.1, 0.4);
  s.bezierCurveTo(-1, 1, -0.2, 1.1, 0, 0.5);
  s.bezierCurveTo(0.2, 1.1, 1, 1, 1.1, 0.4);
  s.bezierCurveTo(1.2, -0.2, 0.2, -0.7, 0, -1);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.4, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 2 });
  g.center();
  return g;
}

// one homing carrot; yaw (radians) turns it sideways, mul scales its damage
const UP = new THREE.Vector3(0, 1, 0);
function shootCarrot(yaw = 0, mul = 1) {
  const p = CS.rig.position;
  let b = bombs.find((x) => x.life <= 0);
  if (!b) return;
  b.life = 2.5; b.mul = mul;
  b.m.visible = true;
  b.m.position.set(p.x, p.y - 0.6, p.z + 3.5);
  b.target = lockT;
  if (lockT) {
    aimPoint(lockT, tmp);
    b.v.copy(tmp).sub(b.m.position).setLength(CARROT_SPEED);
  } else straightVel(b.v);
  if (yaw) b.v.applyAxisAngle(UP, yaw);
}
CS.fire = () => { shootCarrot(); CS.sfx("throw"); };
// shared with weapons.js
CS.enemy = {
  crows, acorns, hearts, shootCarrot, hitCrow, straightVel, AIM, shots: bombs,
  lock: () => lockT,
  makeBar, setBar, touches, floatText,
  credit: (c, pts, coins) => credit(c, pts, coins),
  // the enemy a shot at pos hits, if any
  hitAt(pos) {
    for (const c of crows) if (c.state === "alive" && touches(c, pos)) return c;
    return null;
  },
};

// where a homing carrot heads: between the crow and its balloon string, or another enemy's middle
const aimPoint = (c, out) => { out.copy(c.o.g.position); out.y += c.kind ? c.cy || 0 : 1.5; return out; };
CS.enemy.aimPoint = aimPoint;

function pop(c) {
  c.state = "falling";
  c.vy = 9;
  c.spin = (Math.random() < 0.5 ? -1 : 1) * (10 + Math.random() * 4);
  c.o.balloon.visible = c.o.knot.visible = c.o.str.visible = false;
  if (c.o.bird) CS.birds.fall(c.o.bird);
  tmp.copy(c.o.g.position); tmp.y += 6;
  CS.burst(tmp, 0xff4a4a, 26, 12);
  CS.vfx && CS.vfx.explode(tmp, 1, "crow");
  CS.sfx("pop");
  if (c.dropHeart) {
    const h = hearts.find((x) => !x.on);
    if (h) { h.on = true; h.m.visible = true; h.m.position.copy(tmp); }
  }
  credit(c, 100);
}

// score a kill of any enemy: counts toward the enemy goal, combo, floating number
function credit(c, pts, coins) {
  CS.collect("crows", pts, coins, c.kind === "boss");
  combo = comboT > 0 ? combo + 1 : 1;
  comboT = 3;
  const bonus = combo > 1 ? 50 * (combo - 1) : 0;
  if (bonus) {
    CS.addScore(bonus);
    CS.addCoins && CS.addCoins("combo", 5 * (combo - 1));
    CS.sfx("combo");
    CS.toast("کمبو ×" + CS.UI.fa(combo) + "!  +" + CS.UI.fa(bonus), 1400);
  }
  tmp2.copy(c.o.g.position); tmp2.y += 3;
  floatText(tmp2, "+" + CS.UI.fa(pts + bonus), combo > 1 ? "#ff9a3a" : "#ffd23a");
  CS.shake && CS.shake(0.15);
  CS.hitStop && CS.hitStop(0.06);
  if (lockT === c) lockT = null;
}

CS.mods.push({
  init(ctx) {
    scene = ctx.scene;
    G = {
      balloon: new THREE.SphereGeometry(1, 18, 14),
      knot: new THREE.ConeGeometry(0.3, 0.5, 8),
      string: new THREE.CylinderGeometry(0.04, 0.04, 2.6, 4),
      ball: new THREE.SphereGeometry(1, 14, 10),
      beak: new THREE.ConeGeometry(0.2, 0.6, 6).rotateX(Math.PI / 2),
      eye: new THREE.SphereGeometry(0.12, 8, 6),
      wing: new THREE.BoxGeometry(1.6, 0.12, 0.8),
      acorn: new THREE.SphereGeometry(0.55, 10, 8),
      cap: new THREE.SphereGeometry(0.6, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2),
      carrot: new THREE.ConeGeometry(0.4, 1.6, 7).rotateX(Math.PI / 2),
    };
    Mt = {
      balloon: new THREE.MeshStandardMaterial({ color: 0xff4458, roughness: 0.35, emissive: 0x400010 }),
      string: new THREE.MeshBasicMaterial({ color: 0xffffff }),
      crow: new THREE.MeshLambertMaterial({ color: 0x2a2a38 }),
      beak: new THREE.MeshLambertMaterial({ color: 0xffa21a }),
      eye: new THREE.MeshBasicMaterial({ color: 0xffffff }),
      acorn: new THREE.MeshLambertMaterial({ color: 0xb06a2a }),
      cap: new THREE.MeshLambertMaterial({ color: 0x6b4423 }),
      carrot: new THREE.MeshLambertMaterial({ color: 0xff7a1a, emissive: 0x5a2000 }),
      heart: new THREE.MeshStandardMaterial({ color: 0xff3b5c, emissive: 0x7a0018, roughness: 0.3 }),
    };
    if (CS.glow) { CS.glow(Mt.carrot, 0xff8a2a, 0.25, 1.4); CS.glow(Mt.heart, 0xff6a8a, 0.25, 0.9); }
    // a pool of crows; each level turns on as many as it needs (CS.level.crows)
    for (let i = 0; i < 14; i++) {
      const o = makeCrow(); o.g.visible = false;
      crows.push({ o, bar: o.bar, home: new THREE.Vector3(), on: false, thrower: false, dropHeart: false, phase: i * 1.7, maxHp: 1, hp: 1, state: "gone", vy: 0, cd: 1 + i * 0.3 });
    }
    for (let i = 0; i < 18; i++) {
      const m = new THREE.Mesh(G.carrot, Mt.carrot); m.visible = false; scene.add(m);
      bombs.push({ m, v: new THREE.Vector3(), life: 0 });
    }
    ringTex = makeRingTex();
    const trailGeo = new THREE.ConeGeometry(0.5, 6, 8, 1, true).rotateX(-Math.PI / 2);
    const trailMat = new THREE.MeshBasicMaterial({ color: 0xff8a1a, transparent: true, opacity: 0.45, depthWrite: false });
    for (let i = 0; i < 40; i++) {
      const m = new THREE.Group();
      const nut = new THREE.Group(); m.add(nut);
      nut.add(new THREE.Mesh(G.acorn, Mt.acorn));
      const c = new THREE.Mesh(G.cap, Mt.cap); c.position.y = 0.15; nut.add(c);
      // warning: an orange ring that shows through everything, and a streak behind
      const warn = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringTex, color: 0xff7a1a, depthTest: false, transparent: true }));
      warn.scale.setScalar(3.2); warn.renderOrder = 10; m.add(warn);
      const trail = new THREE.Mesh(trailGeo, trailMat); trail.position.z = -3.4; m.add(trail);
      m.visible = false; scene.add(m);
      acorns.push({ m, nut, warn, v: new THREE.Vector3(), life: 0 });
    }
    reticle = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringTex, color: 0xffc43a, depthTest: false, transparent: true }));
    reticle.renderOrder = 11; reticle.visible = false; scene.add(reticle);
    // lock shape cue (not colour alone): four corner brackets that snap in when locked
    const bc = document.createElement("canvas"); bc.width = bc.height = 128;
    const bg = bc.getContext("2d"), L0 = 14, L1 = 44;
    bg.lineCap = "square";
    for (const [w, c] of [[14, "rgba(40,20,0,0.55)"], [8, "#fff"]]) {
      bg.lineWidth = w; bg.strokeStyle = c; bg.beginPath();
      for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        const x = sx > 0 ? L0 : 128 - L0, y = sy > 0 ? L0 : 128 - L0;
        bg.moveTo(x + sx * (L1 - L0), y); bg.lineTo(x, y); bg.lineTo(x, y + sy * (L1 - L0));
      }
      bg.stroke();
    }
    const bt = new THREE.CanvasTexture(bc); bt.encoding = THREE.sRGBEncoding;
    brackets = new THREE.Sprite(new THREE.SpriteMaterial({ map: bt, depthTest: false, transparent: true }));
    brackets.renderOrder = 12; brackets.visible = false; scene.add(brackets);
    // faint aim dot: where a straight (unlocked) shot goes
    const dc = document.createElement("canvas"); dc.width = dc.height = 64;
    const dg = dc.getContext("2d");
    dg.strokeStyle = "rgba(40,20,0,0.5)"; dg.lineWidth = 6; dg.beginPath(); dg.arc(32, 32, 18, 0, Math.PI * 2); dg.stroke();
    dg.strokeStyle = "#fff"; dg.lineWidth = 3; dg.beginPath(); dg.arc(32, 32, 18, 0, Math.PI * 2); dg.stroke();
    dg.fillStyle = "#fff"; dg.beginPath(); dg.arc(32, 32, 4, 0, Math.PI * 2); dg.fill();
    const dt = new THREE.CanvasTexture(dc); dt.encoding = THREE.sRGBEncoding;
    cross = new THREE.Sprite(new THREE.SpriteMaterial({ map: dt, depthTest: false, transparent: true, opacity: 0.45 }));
    cross.scale.setScalar(2.2); cross.renderOrder = 11; cross.visible = false; scene.add(cross);
    for (let i = 0; i < 10; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, transparent: true }));
      s.scale.set(6, 3, 1); s.renderOrder = 12; s.visible = false; scene.add(s);
      floats.push({ s, life: 0, k: 1 });
    }
    const hg = heartGeo();
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(hg, Mt.heart); m.scale.setScalar(1.3); m.visible = false; scene.add(m);
      hearts.push({ m, on: false });
    }
  },
  level(L) {
    const N = Math.min(14, L.crows), LEN = CS.LEN, first = Math.round(N * (1 - L.throwers));
    crows.forEach((c, i) => {
      if (c.kind) return; // other enemy types are placed by foes.js
      c.on = i < N;
      if (!c.on) { c.state = "gone"; c.o.g.visible = false; return; }
      const z = 230 + i * ((LEN - (L.boss ? 560 : 330)) / (N - 1)), p = CS.path(z), side = i % 2 ? 1 : -1;
      c.home.set(p.x + side * 7, p.y + 2, z);
      Object.assign(c, { thrower: i >= first, dropHeart: i >= first && i % 2 === 0, maxHp: L.crowHp, hp: L.crowHp });
    });
  },
  reset() {
    for (const c of crows) {
      if (c.kind) continue;
      if (!c.on) { c.state = "gone"; c.o.g.visible = false; continue; }
      c.state = "alive"; c.vy = 0; c.hp = c.maxHp; setBar(c);
      c.o.g.visible = c.o.balloon.visible = c.o.knot.visible = c.o.str.visible = true;
      c.o.g.position.copy(c.home); c.o.g.rotation.set(0, 0, 0);
      if (c.o.bird) CS.birds.fly(c.o.bird);
    }
    for (const x of [...bombs, ...acorns]) { x.life = 0; x.m.visible = false; x.target = null; }
    for (const h of hearts) { h.on = false; h.m.visible = false; }
    for (const f of floats) { f.life = 0; f.s.visible = false; }
    lockT = null; reticle.visible = false; brackets.visible = false; cross.visible = false; combo = 0; comboT = 0;
  },
  end() { reticle.visible = false; brackets.visible = false; cross.visible = false; },
  update(dt, t) {
    const p = CS.rig.position;
    for (const c of crows) {
      const g = c.o.g;
      if (c.state === "gone" || c.kind) continue;
      c.o.wings.forEach((w, k) => (w.rotation.z = Math.sin(t * 14 + c.phase) * 0.6 * (k ? 1 : -1)));
      if (c.state === "alive") {
        g.position.set(c.home.x + Math.sin(t * 0.7 + c.phase) * 6, c.home.y + Math.sin(t * 1.3 + c.phase) * 1.2, c.home.z);
        const dz = g.position.z - p.z;
        if (Math.abs(dz) < 2.5 && Math.hypot(g.position.x - p.x, g.position.y - p.y) < 2.8) {
          if (CS.damage()) CS.toast("آخ! به کلاغ خوردی");
        }
        if (c.thrower && dz > 25 && dz < 95) {
          c.cd -= dt;
          if (c.cd <= 0) {
            c.cd = 3.2;
            const a = acorns.find((x) => x.life <= 0);
            if (a) {
              a.life = 5.5; a.m.visible = true;
              a.m.position.copy(g.position);
              const T = dz / (36.4 * ((CS.level && CS.level.acorn) || 1)); // about 70% of the old throw speed, scaled per level
              tmp.set(p.x + CS.S.vx * T * 0.5, p.y + CS.S.vy * T * 0.5, p.z + (CS.S.speed || 26) * T).sub(g.position).divideScalar(T);
              a.v.copy(tmp);
              CS.sfx("acorn");
            }
          }
        }
      } else {
        c.vy -= 22 * dt;
        g.position.y += c.vy * dt;
        g.rotation.y += dt * (c.spin || 10);
        g.rotation.z += dt * 5;
        g.rotation.x += dt * 2;
        if (g.position.y < -60) { c.state = "gone"; g.visible = false; }
      }
    }
    // aim dot ~40 units ahead along a straight shot
    straightVel(tmp);
    cross.visible = true;
    cross.position.set(p.x, p.y - 0.6, p.z + 3.5).addScaledVector(tmp, AIM.crossZ / tmp.z);
    // lock-on: nearest alive crow ahead, inside a narrow forward cone
    let best = null, bestD = Infinity;
    for (const c of crows) {
      if (c.state !== "alive") continue;
      const cp = c.o.g.position, dz = cp.z - p.z;
      if (dz < AIM.minZ || dz > AIM.maxZ) continue;
      const lat = Math.hypot(cp.x - p.x, cp.y + 2 - p.y);
      if (lat >= AIM.coneK * dz + AIM.coneB) continue;
      const d = Math.hypot(dz, lat);
      if (d < bestD) { bestD = d; best = c; }
    }
    if (best !== lockT) {
      lockT = best; lockAge = 0;
      if (best) CS.sfx("tick");
    }
    if (lockT) {
      lockAge += dt;
      const k = Math.min(1, lockAge / 0.25);
      reticle.visible = true;
      reticle.position.copy(lockT.o.g.position); reticle.position.y += 3;
      reticle.scale.setScalar(11 * (1 + 0.8 * (1 - k)) * (1 + 0.07 * Math.sin(t * 10)));
      reticle.material.color.copy(GOLD).lerp(LOCKED, k);
      reticle.material.rotation = t * 1.2;
      reticle.material.opacity = 0.6 + 0.4 * k;
      // brackets snap from wide to tight in ~0.12 s and then hold still
      const s = Math.min(1, lockAge / 0.12), e = 1 - Math.pow(1 - s, 3);
      brackets.visible = true;
      brackets.position.copy(reticle.position);
      brackets.scale.setScalar(13 * (1 + 0.9 * (1 - e)));
      brackets.material.opacity = 0.4 + 0.6 * e;
    } else { reticle.visible = false; brackets.visible = false; }
    if (comboT > 0) comboT -= dt;

    for (const b of bombs) {
      if (b.life <= 0) continue;
      b.life -= dt;
      if (b.target && b.target.state !== "alive") b.target = null;
      if (b.target) {
        // steer toward the target, turning at most AIM.turn rad/s
        aimPoint(b.target, tmp).sub(b.m.position);
        const ang = b.v.angleTo(tmp);
        if (ang > 1e-4) {
          axis.crossVectors(b.v, tmp);
          if (axis.lengthSq() > 1e-8) b.v.applyAxisAngle(axis.normalize(), Math.min(ang, AIM.turn * dt));
        }
        b.v.setLength(CARROT_SPEED);
      }
      b.m.position.addScaledVector(b.v, dt);
      b.m.lookAt(tmp2.copy(b.m.position).add(b.v));
      b.m.rotateZ((b.life * 12) % (Math.PI * 2));
      if (b.life <= 0) { b.m.visible = false; b.target = null; continue; }
      for (const c of crows) {
        if (c.state !== "alive") continue;
        if (touches(c, b.m.position)) {
          hitCrow(c, b.m.position, b.mul || 1); b.life = 0; b.m.visible = false; b.target = null; break;
        }
      }
    }
    for (const f of floats) {
      if (f.life <= 0) continue;
      f.life -= dt;
      f.s.position.y += dt * 5;
      f.s.material.opacity = Math.min(1, f.life * 2.5);
      const s = 1 + 0.4 * Math.max(0, f.life - 0.8) * 5;
      f.s.scale.set(6 * s * f.k, 3 * s * f.k, 1);
      if (f.life <= 0) f.s.visible = false;
    }
    for (const a of acorns) {
      if (a.life <= 0) continue;
      a.life -= dt;
      a.m.position.addScaledVector(a.v, dt);
      a.m.lookAt(tmp.copy(a.m.position).add(a.v));
      a.nut.rotation.x += dt * 6;
      a.warn.scale.setScalar(3.2 * (1 + 0.15 * Math.sin(t * 16)));
      if (a.m.position.distanceTo(p) < 2.2) {
        a.life = 0;
        if (CS.damage()) CS.toast("بلوط خوردی!");
      }
      if (a.life <= 0 || a.m.position.z < p.z - 20) { a.life = 0; a.m.visible = false; }
    }
    for (const h of hearts) {
      if (!h.on) continue;
      h.m.rotation.y = t * 3;
      h.m.position.y += Math.sin(t * 3) * dt;
      if (h.m.position.distanceTo(p) < 3.8 * (CS.S.magnet || 1)) {
        h.on = false; h.m.visible = false;
        CS.heal(); CS.sfx("heart"); CS.burst(h.m.position, 0xff5a7a, 20, 8);
        CS.vfx && CS.vfx.pickup(h.m.position, 2);
        CS.toast("یک جان اضافه! ❤️");
      } else if (h.m.position.z < p.z - 30) { h.on = false; h.m.visible = false; }
    }
  },
});
})();
