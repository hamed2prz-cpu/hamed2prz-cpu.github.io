// Core: renderer, models, flight, camera, game states. Feature modules register in CS.mods.
(() => {
const THREE = window.THREE;
const GLTFLoader = THREE.GLTFLoader;

const CS = (window.CS = window.CS || {});
CS.THREE = THREE;
CS.mods = CS.mods || [];
const UI = CS.UI, input = CS.input;
const GOALS = (CS.GOALS = Object.assign({ carrots: 20, rings: 8, crows: 6 }, CS.level && CS.level.goals)); // levels.js keeps it current
const LEN = (CS.LEN = 1600); // course length along +z
const SPEED = 26, MAXH = 5;
const levelId = () => (CS.level && CS.level.id) || "level1";
const COIN = (CS.COIN = { carrots: 1, rings: 5, crows: 10, finish: 50 }); // coins per pickup; combo coins come from enemies.js
const SAVE = CS.save || { data: { coins: 0, best: {} }, load() {}, save() {} };
const S = (CS.S = {});
CS.sfx = CS.sfx || (() => {});
let state = "loading";

// renderer / scene
const canvas = document.getElementById("game");
let renderer = null;
let glOK = false;
try { const t = document.createElement("canvas"); glOK = !!(t.getContext("webgl2") || t.getContext("webgl")); } catch (e) { glOK = false; }
for (const aa of glOK ? [true, false] : []) {
  if (renderer) break;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: aa, powerPreference: "high-performance" }); } catch (e) { renderer = null; }
}
if (!renderer) {
  const b = document.getElementById("startBtn");
  b.textContent = "این مرورگر از سه‌بعدی (WebGL) پشتیبانی نمی‌کند";
  b.disabled = true;
  return;
}
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.physicallyCorrectLights = false;
CS.renderer = renderer; // gfx.js: quality tier, pixel ratio, shadows, exposure
if (CS.gfx && CS.gfx.attach) CS.gfx.attach(renderer);
const scene = (CS.scene = new THREE.Scene());
const sky = document.createElement("canvas");
sky.width = 4; sky.height = 256;
{
  const g = sky.getContext("2d"), gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, "#3e9bea"); gr.addColorStop(0.55, "#9fd4ff"); gr.addColorStop(1, "#fff1d6");
  g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
}
const skyTex = new THREE.CanvasTexture(sky);
skyTex.encoding = THREE.sRGBEncoding;
scene.background = skyTex;
scene.fog = new THREE.Fog(0xcfe9ff, 140, 460);
const camera = (CS.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 900));
const hemi = new THREE.HemisphereLight(0xffffff, 0x7fae6a, 0.85);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff3dd, 0.9);
sun.position.set(-40, 80, -30);
scene.add(sun);
CS.lights = { hemi, sun };

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = w < h ? 74 : 62;
  camera.updateProjectionMatrix();
}
addEventListener("resize", resize);
resize();

// rig: rig (position) > craft (bank/pitch) > plane model + panda
const rig = (CS.rig = new THREE.Group());
const craft = new THREE.Group();
rig.add(craft);
// plane + seated panda, in their original orientation (tail and panda's back face the chase camera)
const model = new THREE.Group();
model.rotation.y = 0;
const planeQ = new THREE.Quaternion();
// LOCKED: tail toward the camera. Nothing (lap reset, boss hover, banking, outlines, vfx) may turn the model around.
function lockHeading() {
  if (model.rotation.x || model.rotation.y || model.rotation.z) model.rotation.set(0, 0, 0);
  if (CS.plane && !CS.plane.quaternion.equals(planeQ)) CS.plane.quaternion.copy(planeQ);
  if (CS.plane && CS.plane.scale.z < 0) CS.plane.scale.z = -CS.plane.scale.z;
  // banking only: never more than a small yaw
  craft.rotation.y = Math.max(-0.3, Math.min(0.3, craft.rotation.y || 0));
  craft.rotation.x = Math.max(-0.6, Math.min(0.6, craft.rotation.x || 0));
  if (rig.rotation.x || rig.rotation.y || rig.rotation.z) rig.rotation.set(0, 0, 0);
}
craft.add(model);
scene.add(rig);

function fallbackPlane() {
  const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: 0x7cc4ff, roughness: 0.6 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), m);
  body.scale.set(1.2, 1.1, 3); g.add(body);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.18, 1.3), m);
  wing.position.set(0, -0.4, 0.9); g.add(wing);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.2, 0.9), m);
  fin.position.set(0, 0.9, -2.6); g.add(fin);
  return g;
}
function fallbackPanda() {
  const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: 0xd2602a });
  const b = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), m); b.position.y = 0.4; g.add(b);
  const h = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), m); h.position.y = 0.82; g.add(h);
  return g;
}

// panda + animation
const panda = (CS.panda = { obj: null, mixer: null, actions: {}, cur: null });
panda.play = (name, once = false, fade = 0.35) => {
  const a = panda.actions[name];
  if (!a) return;
  a.reset();
  a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
  a.clampWhenFinished = once;
  a.enabled = true;
  if (panda.cur && panda.cur !== a) a.crossFadeFrom(panda.cur, fade, false);
  a.play();
  panda.cur = a;
};
function seatPanda() {
  model.add(panda.obj);
  panda.obj.position.set(0, -1.25, 0.3);
  panda.obj.rotation.set(0, 0, 0);
  panda.obj.scale.setScalar(2.4);
  panda.play("Idle_A_RT");
}

function loadGLB(key) {
  return new Promise((res) => {
    try {
      const b64 = window.CS_GLB && window.CS_GLB[key];
      if (!b64) return res(null);
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      // force GLTFLoader onto the plain <img> TextureLoader path (no ImageBitmapLoader)
      if (loadGLB.busy++ === 0) {
        loadGLB.cib = self.createImageBitmap;
        try { self.createImageBitmap = undefined; } catch (e) {}
      }
      let done = false;
      const restore = () => {
        if (done) return;
        done = true;
        if (--loadGLB.busy === 0) {
          try { self.createImageBitmap = loadGLB.cib; } catch (e) {}
        }
      };
      try {
        new GLTFLoader().parse(
          bytes.buffer,
          "",
          (g) => { restore(); fixMaps(g.scene); res(g); },
          (err) => { restore(); console.warn("GLB parse failed", key, err); res(null); }
        );
      } catch (err) {
        restore();
        throw err;
      }
    } catch (err) {
      console.warn("GLB decode failed", key, err);
      res(null);
    }
  });
}
loadGLB.busy = 0;

// a map whose image failed to load would render white: drop it and keep the material color
function fixMaps(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (m && m.map && !m.map.image) {
        m.map = null;
        m.needsUpdate = true;
      }
    }
  });
}

Promise.all([loadGLB("plane"), loadGLB("panda"), loadGLB("crow"), loadGLB("owl")]).then(([gp, gk, gc, go]) => {
  UI.loading(1);
  if (CS.birds) { CS.birds.set("crow", gc); CS.birds.set("owl", go); }
  const plane = gp ? gp.scene : fallbackPlane();
  if (gp) plane.scale.setScalar(6);
  model.add(plane);
  CS.plane = plane;
  planeQ.copy(plane.quaternion); // the approved orientation: tail toward the chase camera, locked every frame
  panda.obj = gk ? gk.scene : fallbackPanda();
  panda.obj.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
  panda.mixer = new THREE.AnimationMixer(panda.obj);
  if (gk) for (const clip of gk.animations) panda.actions[clip.name] = panda.mixer.clipAction(clip);
  panda.mixer.addEventListener("finished", (e) => {
    if (e.action === panda.actions.Victory_RT && state === "win") panda.play("Dance_Simple_RT", false, 0.5);
  });
  seatPanda();
  for (const m of CS.mods) m.init && m.init(CS);
  if (CS.setLevel) CS.setLevel(CS.levelIndex || 0);
  buildStage();
  rig.position.set(0, 22, 0);
  state = "title";
  UI.ready();
  UI.bank(SAVE.data.coins);
  if (!gp || !gk || !gc || !go) UI.toast("مدل لود نشد", 4000);
});

// win / lose stage: panda alone on a little island
const STAGE = new THREE.Vector3(400, 40, 200);
const stage = new THREE.Group();
const stars3d = [];
function buildStage() {
  stage.position.copy(STAGE);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3, 0.6, 28), new THREE.MeshStandardMaterial({ color: 0x6cc24a }));
  top.position.y = -0.3; stage.add(top);
  const rock = new THREE.Mesh(new THREE.ConeGeometry(3, 4.5, 9), new THREE.MeshStandardMaterial({ color: 0x9a6b45, flatShading: true }));
  rock.rotation.x = Math.PI; rock.position.y = -2.85; stage.add(rock);
  const sh = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 0.22 : 0.5, a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    i ? sh.lineTo(Math.cos(a) * r, Math.sin(a) * r) : sh.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const sg = new THREE.ExtrudeGeometry(sh, { depth: 0.15, bevelEnabled: false });
  sg.center();
  const sm = new THREE.MeshStandardMaterial({ color: 0xffd23a, emissive: 0x6b4a00, metalness: 0.3, roughness: 0.4 });
  if (CS.glow) CS.glow(sm, 0xffc83a, 0.3, 0.9);
  for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(sg, sm); stage.add(s); stars3d.push(s); }
  stage.visible = false;
  scene.add(stage);
}

// game flow
function resetGame() {
  const st = CS.stats ? CS.stats() : { maxHearts: 3, speed: 1, fireInt: 0.35, dmg: 1, magnet: 1 };
  Object.assign(S, { hearts: st.maxHearts, maxHearts: st.maxHearts, speed: SPEED * st.speed, hand: st.speed, fireInt: st.fireInt, dmg: st.dmg, magnet: st.magnet, score: 0, carrots: 0, rings: 0, crows: 0, inv: 0, loops: 0, done: false, cool: 0, vx: 0, vy: 0,
    coins: 0, earn: { carrots: 0, rings: 0, crows: 0, combo: 0, finish: 0 } });
  rig.position.set(0, 22, 0);
  rig.visible = true;
  craft.visible = true;
  craft.rotation.set(0, 0, 0);
  stage.visible = false;
  if (panda.obj && panda.obj.parent !== model) seatPanda();
  for (const m of CS.mods) m.reset && m.reset(true);
  UI.hearts(S.hearts, S.maxHearts); UI.score(0); UI.coins(0); UI.goals(S, GOALS); UI.progress(0);
}
function goMenu() {
  resetGame();
  rig.position.set(0, 22, 0);
  state = "title";
  CS.audioEngine && CS.audioEngine(false);
  UI.bank(SAVE.data.coins);
  UI.show("title");
}
function startGame(i) {
  if (typeof i === "number") { CS.mode = null; if (CS.setLevel) CS.setLevel(i); }
  else if (CS.mode && CS.mode.start) CS.mode.start(); // modes.js: endless / time attack restart at wave 1
  resetGame();
  state = "play";
  UI.show("hud");
  CS.audioStart && CS.audioStart();
  const mech = CS.level && CS.level.mech;
  UI.toast((CS.level ? CS.level.name + " · " : "") + (mech ? mech.tip : "پرواز کن! هویج‌ها و حلقه‌ها را بگیر"), mech ? 3200 : 2200);
  let seen = false;
  try { seen = localStorage.getItem("cs-aim-hint") === "1"; localStorage.setItem("cs-aim-hint", "1"); } catch (e) { seen = hintShown; }
  hintShown = true;
  if (!seen) setTimeout(() => { if (state === "play") UI.toast("نقطهٔ سفید جلوی هواپیما مسیر شلیکه؛ کلاغ رو وسط بیار تا قفل بشه!", 3800); }, 2300);
}
let hintShown = false;
let shakeT = 0, stopT = 0;
// «لرزش صفحه» setting: camera shake and hit-stop
const settings = () => {
  const d = SAVE.data;
  if (!d.settings || typeof d.settings !== "object") d.settings = { shake: true };
  return d.settings;
};
const shakeOn = () => settings().shake !== false;
CS.shake = (s) => { if (shakeOn()) shakeT = Math.max(shakeT, s); };
CS.hitStop = (s) => { if (shakeOn()) stopT = Math.max(stopT, s); };
const shakeBtn = document.getElementById("shakeBtn");
function drawShake() {
  if (!shakeBtn) return;
  const on = shakeOn();
  shakeBtn.setAttribute("aria-pressed", on ? "true" : "false");
  shakeBtn.textContent = "لرزش صفحه: " + (on ? "روشن" : "خاموش");
}
if (shakeBtn) shakeBtn.addEventListener("click", () => {
  settings().shake = !shakeOn();
  if (!shakeOn()) { shakeT = 0; stopT = 0; }
  SAVE.save();
  drawShake();
});
drawShake();
const goalsMet = () => S.carrots >= GOALS.carrots && S.rings >= GOALS.rings && S.crows >= GOALS.crows;

CS.addScore = (n) => { S.score += n; UI.score(S.score); };
CS.addCoins = (kind, n, raw) => {
  if (!n || !S.earn) return;
  if (!raw) n = Math.round(n * ((CS.level && CS.level.coin) || 1));
  S.earn[kind] = (S.earn[kind] || 0) + n;
  S.coins += n;
  UI.coins(S.coins);
};
// coins: an enemy's own reward (bees, owls, bombers), times the level multiplier; flat: no multiplier (the boss)
CS.collect = (kind, pts, coins, flat) => {
  S[kind]++;
  CS.addScore(pts);
  if (coins != null) CS.addCoins(kind, coins, !!flat);
  else CS.addCoins(kind, COIN[kind] || 0);
  UI.goals(S, GOALS);
  if (!S.done && goalsMet()) {
    S.done = true;
    CS.sfx("goal");
    UI.toast("همهٔ مأموریت‌ها انجام شد! به سوی پرچم 🏁", 2600);
  }
};
CS.damage = () => {
  if (S.inv > 0 || state !== "play") return false;
  if (CS.shieldBlock && CS.shieldBlock()) { S.inv = 1; return false; }
  S.hearts--; S.inv = 1.5;
  UI.hearts(S.hearts, S.maxHearts); UI.hurt(); CS.sfx("hit");
  if (navigator.vibrate) navigator.vibrate(120);
  if (S.hearts <= 0) endGame(false);
  return true;
};
CS.heal = () => {
  if (S.hearts < S.maxHearts) { S.hearts++; UI.hearts(S.hearts, S.maxHearts); }
  CS.addScore(25);
};
CS.toast = (m, ms) => UI.toast(m, ms);
CS.isPlaying = () => state === "play";

function endGame(win) {
  state = win ? "win" : "lose";
  rig.visible = false;
  stage.visible = true;
  stage.add(panda.obj);
  panda.obj.position.set(0, 0, 0);
  panda.obj.rotation.set(0, 0, 0);
  panda.obj.scale.setScalar(2.6);
  stars3d.forEach((s) => (s.visible = win));
  panda.play(win ? "Victory_RT" : "Salute_RT", win, 0.2);
  CS.sfx(win ? "win" : "lose");
  CS.audioEngine && CS.audioEngine(false);
  for (const m of CS.mods) m.end && m.end(win);
  if (CS.mode) {
    const r = CS.mode.finish(S), d = SAVE.data;
    d.runs = (d.runs || 0) + 1;
    d.coins = (d.coins || 0) + S.coins;
    (SAVE.saveNow || SAVE.save)();
    return UI.results(Object.assign({ win: false, stars: 0, next: false, total: d.coins, earned: S.coins }, r));
  }
  if (win) CS.addCoins("finish", COIN.finish);
  const stars = win ? 1 + (S.loops === 0 ? 1 : 0) + (S.hearts >= 3 ? 1 : 0) : 0;
  const d = SAVE.data;
  d.best = d.best || {};
  d.story = d.story || {};
  const id = levelId(), b = d.best[id] || { score: 0, stars: 0 };
  // first win of a chapter: 100 × chapter number, once (story[id] is set below on every win)
  if (win && !d.story[id] && !(b.stars > 0)) CS.addCoins("first", 100 * ((CS.levelIndex || 0) + 1), true);
  // a crash keeps half the run's coins, except in the first 3 runs ever
  const runs = d.runs || 0;
  d.runs = runs + 1;
  if (!win && runs >= 3 && S.coins > 0) {
    const cut = Math.ceil(S.coins / 2);
    S.earn.lost = -cut;
    S.coins -= cut;
  }
  // bank coins and personal best
  d.coins = (d.coins || 0) + S.coins;
  d.best[id] = { score: Math.max(b.score || 0, S.score), stars: Math.max(b.stars || 0, stars) };
  if (win) d.story[id] = Math.max(d.story[id] || 0, stars);
  (SAVE.saveNow || SAVE.save)();
  const f = UI.fa, e = S.earn;
  UI.results({
    win, stars, total: d.coins, earned: S.coins,
    next: win && CS.LEVELS && (CS.levelIndex || 0) < CS.LEVELS.length - 1,
    stats: `امتیاز ${f(S.score)} · هویج ${f(S.carrots)} · حلقه ${f(S.rings)} · دشمن ${f(S.crows)}`,
    rows: [
      ["هویج", e.carrots], ["حلقه", e.rings], ["دشمن", e.crows], ["کمبو", e.combo], ["پایان مرحله", e.finish],
    ].concat(e.first ? [["جایزه اولین برد", e.first]] : [], e.lost ? [["نصف سکه‌ها به خاطر سقوط", e.lost]] : []),
  });
}

let glLost = false;
CS.togglePause = () => {
  if (state === "play") { state = "paused"; UI.show("pause"); CS.audioEngine && CS.audioEngine(false); }
  else if (state === "paused" && !glLost) { state = "play"; UI.show("hud"); CS.audioEngine && CS.audioEngine(true); }
};
// WebGL context loss: pause, tell the player, and let them resume once it is back
const glNote = document.getElementById("glLost");
canvas.addEventListener("webglcontextlost", (e) => {
  e.preventDefault();
  glLost = true;
  if (state === "play") CS.togglePause();
  if (glNote) glNote.hidden = false;
}, false);
canvas.addEventListener("webglcontextrestored", () => {
  glLost = false;
  if (glNote) glNote.hidden = true;
  scene.traverse((o) => {
    if (!o.material) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!m) continue;
      m.needsUpdate = true;
      if (m.map) m.map.needsUpdate = true;
    }
  });
  skyTex.needsUpdate = true;
  resize();
}, false);
document.addEventListener("visibilitychange", () => { if (document.hidden && state === "play") CS.togglePause(); });
CS.endGame = endGame;
CS.startGame = startGame; // story mode (levels.js) starts a level with CS.startGame(index)
document.getElementById("resumeBtn").addEventListener("click", () => CS.togglePause());
document.getElementById("restartBtn").addEventListener("click", startGame);
document.getElementById("againBtn").addEventListener("click", startGame);
document.getElementById("menuBtn").addEventListener("click", goMenu);

// loop
const camPos = new THREE.Vector3(0, 27, -14), look = new THREE.Vector3();
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
let last = performance.now(), time = 0;

function update(dt) {
  input.read();
  const p = rig.position;
  if (state === "play") {
    S.vx = damp(S.vx, -input.x * 24 * S.hand, 4 * S.hand, dt);
    S.vy = damp(S.vy, input.y * 17 * S.hand, 4 * S.hand, dt);
    p.x = Math.max(-46, Math.min(46, p.x + S.vx * dt));
    p.y = Math.max(5, Math.min(70, p.y + S.vy * dt));
    // a boss fight (foes.js) holds the plane short of CS.holdZ, easing it to a hover
    let vz = S.speed;
    if (CS.holdZ != null) vz *= Math.max(0, Math.min(1, (CS.holdZ - p.z) / 40));
    S.vz = vz;
    p.z += vz * dt;
    craft.rotation.z = damp(craft.rotation.z, input.x * 0.7, 5, dt);
    craft.rotation.x = damp(craft.rotation.x, -input.y * 0.32, 5, dt);
    craft.rotation.y = damp(craft.rotation.y, -input.x * 0.22, 5, dt);
    S.cool -= dt;
    if ((input.fire || input.hold) && S.cool <= 0 && CS.fire) { S.cool = S.fireInt; CS.fire(); }
    if (S.inv > 0) { S.inv -= dt; craft.visible = S.inv <= 0 || Math.floor(S.inv * 12) % 2 === 0; }
    for (const m of CS.mods) m.update && m.update(dt, time);
    if (state === "play" && p.z >= LEN) {
      if (!CS.mode && goalsMet() && !(CS.gateLocked && CS.gateLocked())) endGame(true);
      else {
        p.z -= LEN; S.loops++;
        if (CS.mode) CS.mode.lap(S);
        for (const m of CS.mods) m.reset && m.reset(false);
        if (!CS.mode) UI.toast("مأموریت‌ها هنوز تمام نشده؛ یک دور دیگر!", 2600);
      }
    }
    UI.progress(p.z / LEN);
  } else if (state === "title" || state === "loading") {
    p.z += SPEED * 0.5 * dt;
    if (p.z > LEN) p.z -= LEN;
    p.x = Math.sin(time * 0.4) * 8;
    craft.rotation.z = Math.cos(time * 0.4) * 0.25;
  }
  input.fire = false;

  if (state === "win" || state === "lose") {
    const a = time * 0.25;
    camera.position.set(STAGE.x + Math.sin(a) * 1.5, STAGE.y + 2.2, STAGE.z + 7.5);
    look.set(STAGE.x, STAGE.y + 1.4, STAGE.z);
    stars3d.forEach((s, i) => {
      const k = time * 1.4 + (i * Math.PI * 2) / 3;
      s.position.set(Math.cos(k) * 2.2, 2.6 + Math.sin(time * 2 + i) * 0.3, Math.sin(k) * 2.2);
      s.rotation.y = time * 3;
    });
  } else if (state !== "paused") {
    lockHeading();
    // the chase camera always sits behind the plane (lower z), looking forward along +z
    camPos.set(damp(camPos.x, p.x * 0.85, 3, dt), damp(camPos.y, p.y + 4.6, 3, dt), p.z - 14);
    camera.position.copy(camPos);
    look.set(p.x, p.y + 1.2, p.z + 18);
    if (shakeT > 0 && state === "play") {
      const a = 0.9 * (shakeT / 0.15);
      camera.position.x += (Math.random() - 0.5) * a;
      camera.position.y += (Math.random() - 0.5) * a;
    }
  }
  camera.lookAt(look);
  if (CS.camRoll && state !== "win" && state !== "lose") camera.rotateZ(CS.camRoll); // hazards.js: tornado spin
  if (state !== "paused" && panda.mixer) panda.mixer.update(dt);
  if (state !== "paused" && CS.birds) CS.birds.update(dt, rig.position);
}

function step(dt) {
  if (shakeT > 0) shakeT -= dt;
  if (stopT > 0) { stopT -= dt; if (state === "play") dt *= 0.15; }
  if (state !== "paused") time += dt;
  update(dt);
}
// gfx.js draws through its post-processing composer (or plainly on the low tier)
const draw = () => (CS.gfx && CS.gfx.render ? CS.gfx.render() : renderer.render(scene, camera));
function frame(now) {
  const raw = now - last;
  const dt = Math.min(0.05, raw / 1000);
  last = now;
  step(dt);
  if (CS.gfx && CS.gfx.frame) CS.gfx.frame(dt, raw, time);
  if (CS.vfx && CS.vfx.frame) CS.vfx.frame(time);
  if (!glLost) draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// dev test hooks, only with ?test=1
let testMode = false;
try { testMode = new URLSearchParams(location.search).get("test") === "1"; } catch (e) {}
if (testMode) {
  window.advanceTime = (ms) => {
    const n = Math.max(0, Math.round((Number(ms) || 0) / (1000 / 60)));
    for (let i = 0; i < n; i++) step(1 / 60);
    if (CS.gfx && CS.gfx.frame) CS.gfx.frame(1 / 60, 0, time);
    if (CS.vfx && CS.vfx.frame) CS.vfx.frame(time);
    if (!glLost) draw();
    last = performance.now();
  };
  window.render_game_to_text = () => {
    const p = rig.position, E = CS.enemy, list = (E && E.crows) || [];
    const lock = E && E.lock ? E.lock() : null;
    const boss = list.find((c) => c.kind === "boss" && c.on);
    const r = (v) => Math.round(v * 100) / 100;
    return JSON.stringify({
      state,
      mode: (CS.mode && CS.mode.id) || "story",
      level: (CS.level && CS.level.id) || levelId(),
      hearts: S.hearts == null ? null : S.hearts,
      score: S.score || 0,
      coins: S.coins || 0,
      plane: { x: r(p.x), y: r(p.y), z: r(p.z) },
      enemiesAlive: list.filter((c) => c.state === "alive").length,
      locked: lock ? lock.kind || "crow" : null,
      bossHp: boss && boss.state === "alive" ? boss.hp : null,
    });
  };
}
})();
