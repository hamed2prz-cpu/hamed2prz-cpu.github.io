import * as THREE from 'three';
import { CONFIG, ELEMENTS, FOODS, MUTATION_AT } from './config.js';
import { loadSave, writeSave, defaultSave, clearSave, addToAlbum } from './save.js';
import { initAudio, sfx, ambience, music, voice, heartbeat, preloadVoices, suspendAudio, setMuted, audioState } from './audio.js';
import { input, setupInput, consumeEdges, pollKeys, resetInput } from './input.js';
import { Dragon } from './dragon.js';
import { quadruped, snake, fox, fishMesh } from './creatures.js';
import { buildForest, buildEggTemple, buildMemoryScene, groundH, colliders, riverZ, foodMesh, shinyMesh, SHINY_TYPES } from './world.js';
import { Particles } from './fx.js';
import { radialTexture, basic } from './mats.js';
import * as UI from './ui.js';
const { $ } = UI;

// ---------------- renderer ----------------
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: devicePixelRatio < 2, powerPreference: 'high-performance' });
const DPR = Math.min(devicePixelRatio || 1, CONFIG.MAX_DPR);
renderer.setPixelRatio(DPR);
renderer.outputColorSpace = THREE.SRGBColorSpace;
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 130);
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

let save = loadSave() || defaultSave();
let mode = 'intro', paused = false, scene = new THREE.Scene(), clock = new THREE.Clock(), T = 0;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const tmp = V(), tmp2 = V();
const persist = () => writeSave(save);

// ---------------- scenes (lazy) ----------------
let forest = null, F = null, egg = null, E = null, memScene = null;
const fxForest = new Particles(700), fxEgg = new Particles(400), fxMem = new Particles(400);
[fxForest, fxEgg, fxMem].forEach(p => p.mat.uniforms.px.value = DPR * innerHeight / 800);

// ---------------- player ----------------
const P = { dragon: null, pos: V(CONFIG.NEST.x + 2, 0, CONFIG.NEST.z - 2), vy: 0, yaw: Math.PI, onGround: true, speed: 0, hurtT: 0, biteCD: 0, breathCD: 0, buffs: [], charge: 0, sleeping: false };
let camYaw = Math.PI, camPitch = 0.32, camDist = 3.4, lastCamInput = 0;
let pich = null; // { c: fox, pos, yaw }
const foods = [], shinies = [], wolves = [], snakes = [], boars = [], fishSpots = [], projectiles = [];
let boss = null, heart = null;

// ---------------- cinematic helper ----------------
let cine = null;
function playCine(steps, onDone) {
  cine = { steps, i: -1, t: 0, onDone }; UI.show('cine'); UI.show('hud', false); input.enabled = false; resetInput(); nextStep();
}
function nextStep() {
  cine.i++; cine.t = 0;
  const s = cine.steps[cine.i];
  if (!s) { const d = cine.onDone; cine = null; UI.show('cine', false); UI.clearSub('cinesub'); input.enabled = true; if (mode === 'play') UI.show('hud'); d && d(); return; }
  if (s.sub) UI.subtitle('cinesub', s.sub, s.dur);
  if (s.voice) voice(s.voice);
  s.start && s.start();
}
$('skip').addEventListener('click', () => { if (!cine) return; while (cine && cine.i < cine.steps.length) { const s = cine.steps[cine.i]; s && s.skip && s.skip(); nextStep(); } });

// ================= INTRO / TITLE =================
$('tapstart').addEventListener('click', async () => {
  initAudio(); preloadVoices(['p01', 'p02', 'p03', 'p04', 'p05', 'p06', 'p07', 'p08', 'p09', 'p10', 'p11', 'p12', 'p13', 'p14']);
  $('tapstart').classList.add('hidden'); ambience('rain'); heartbeat(true);
  await wait(2600);
  UI.subtitle('introsub', '«سیصد سال صبر کردم... بیدار شو، کوچولو.»', 5); voice('p01');
  await wait(5200); heartbeat(false);
  toTitle();
});
const wait = ms => new Promise(r => setTimeout(r, ms));
function toTitle() {
  mode = 'title'; UI.show('intro', false); UI.show('title'); UI.show('hud', false); UI.show('eggui', false); UI.show('end', false);
  $('m-continue').classList.toggle('hidden', save.phase === 'new');
  ambience('forest'); music('forest');
}
$('m-new').addEventListener('click', () => {
  sfx('ui');
  if (save.phase !== 'new' && !confirm('بازی قبلی پاک بشه و از اول شروع کنیم؟')) return;
  clearSave(); save = defaultSave(); save.phase = 'egg'; persist(); startEgg();
});
$('m-continue').addEventListener('click', () => { sfx('ui'); if (save.phase === 'egg') startEgg(); else startForest(); });
$('m-album').addEventListener('click', () => { UI.renderAlbum(); UI.show('album'); });
const soundBtns = [$('m-sound'), $('p-sound')];
function syncSound() { soundBtns.forEach(b => b.textContent = 'صدا: ' + (audioState.muted ? 'خاموش' : 'روشن')); }
soundBtns.forEach(b => b.addEventListener('click', () => { initAudio(); setMuted(!audioState.muted); syncSound(); }));
document.querySelectorAll('.modal .x').forEach(x => x.addEventListener('click', () => { x.closest('.modal').classList.add('hidden'); if (mode === 'play') paused = false; }));

// ================= EGG SCENE =================
let eggState = null;
function startEgg() {
  UI.show('title', false); mode = 'egg';
  if (!egg) { egg = new THREE.Scene(); E = buildEggTemple(egg); egg.add(fxEgg.points);
    const f = fox(); f.root.position.set(-2.2, 0, 2.6); f.root.rotation.y = 2.4; egg.add(f.root); E.fox = f; }
  scene = egg; ambience('temple'); music(null);
  camera.position.set(0, 2.6, -5.2); camera.lookAt(0, 1, 0);
  eggState = { el: null, warm: 0, rotV: 0, dragging: false, lx: 0, hatching: false };
  E.eggMat.emissiveIntensity = 0; E.egg.visible = true; E.eggPivot.rotation.set(0, 0, 0);
  if (E.hatchling) { egg.remove(E.hatchling.root); E.hatchling = null; }
  UI.show('eggui'); document.querySelectorAll('#heat button').forEach(b => b.classList.remove('sel'));
  setTimeout(() => { UI.bubble('گرمش کن... یکی از چهار گرما رو انتخاب کن، بعد تخم رو بچرخون.', 6); voice('p02'); }, 700);
}
document.querySelectorAll('#heat button').forEach(b => b.addEventListener('click', () => {
  if (!eggState || eggState.hatching) return; initAudio();
  document.querySelectorAll('#heat button').forEach(x => x.classList.remove('sel')); b.classList.add('sel');
  eggState.el = b.dataset.el; sfx('pickup');
  const col = ELEMENTS[eggState.el].glow; E.eggMat.emissive.setHex(col); E.eggLight.color.setHex(col);
  const src = E.srcs[eggState.el]; fxEgg.emit(src.obj.position.clone().setY(1), { count: 30, color: src.col, size: 0.25, vel: [0, 1.5, 0], spread: 1.5, life: 1.2 });
}));
canvas.addEventListener('pointerdown', e => { if (mode === 'egg' && eggState) { eggState.dragging = true; eggState.lx = e.clientX; } });
addEventListener('pointermove', e => { if (mode === 'egg' && eggState?.dragging) { eggState.rotV += (e.clientX - eggState.lx) * 0.004; eggState.lx = e.clientX; } });
addEventListener('pointerup', () => { if (eggState) eggState.dragging = false; });

function updateEgg(dt) {
  E.update(dt); fxEgg.update(dt); E.fox.animate(dt, 0);
  const s = eggState; if (!s) return;
  for (const [k, src] of Object.entries(E.srcs)) src.light.intensity = (k === s.el ? 9 : 2.5) + Math.sin(T * 3 + k.length) * 0.6;
  if (!s.hatching) {
    E.eggPivot.rotation.y += s.rotV; const spin = Math.abs(s.rotV); s.rotV *= Math.pow(0.04, dt);
    if (s.el) { s.warm = Math.min(1, s.warm + dt * (0.05 + Math.min(spin * 6, 0.35))); }
    else if (spin > 0.01 && Math.random() < 0.02) UI.toast('اول یکی از گرماها رو انتخاب کن');
    E.eggMat.emissiveIntensity = s.warm * 1.2; E.eggLight.intensity = s.warm * 6;
    E.egg.position.x = s.warm > 0.6 ? Math.sin(T * 40) * 0.02 * s.warm : 0;
    if (s.el && Math.random() < dt * 4) { const src = E.srcs[s.el].obj.position; fxEgg.emit(V(src.x, 0.8, src.z), { vel: [-src.x * 0.5, 0.6, -src.z * 0.5], color: E.srcs[s.el].col, size: 0.15, life: 1.4, spread: 0.3 }); }
    $('warm').querySelector('i').style.height = (s.warm * 100) + '%';
    if (s.warm >= 1) hatch();
  }
  // gentle camera drift
  if (!cine) { camera.position.set(Math.sin(T * 0.1) * 0.6, 2.4, -5); camera.lookAt(0, 1.1, 0); }
}

function hatch() {
  const s = eggState; s.hatching = true; save.element = s.el; UI.show('eggui', false);
  const col = ELEMENTS[s.el].glow;
  const hd = new Dragon(s.el); hd.root.position.set(0, 0.8, 0); hd.root.visible = false; hd.root.rotation.y = Math.PI; egg.add(hd.root); E.hatchling = hd;
  playCine([
    { dur: 2.2, sub: 'تَق... تَق...', start: () => sfx('crack'), update: t => { E.egg.rotation.z = Math.sin(T * 30) * 0.06 * t; E.eggMat.emissiveIntensity = 1.2 + t * 2; if (Math.random() < 0.1) sfx('crack'); camera.position.lerp(V(0, 1.8, -3.2), 0.03); camera.lookAt(0, 1.3, 0); } },
    { dur: 1.4, start: () => { UI.flash(1, 1200); sfx('hatch'); E.egg.visible = false; hd.root.visible = true;
        fxEgg.emit(V(0, 1.4, 0), { count: 80, color: col, size: 0.3, spread: 6, life: 1.2, drag: 0.94 });
        fxEgg.emit(V(0, 1.2, 0), { count: 30, color: 0xe4d9bf, size: 0.18, spread: 5, life: 1.5, grav: 6 }); },
      update: () => { camera.position.lerp(V(0, 1.4, -2.2), 0.05); camera.lookAt(0, 1.1, 0); } },
    { dur: 2.6, sub: 'هاپـ... هاپـ... هاپچه!', start: () => { setTimeout(() => { sfx('sneeze'); hd.mouth = 1; const m = hd.mouthAnchor.getWorldPosition(V()); fxEgg.emit(m, { count: 25, color: ELEMENTS[s.el].breath, size: 0.12, vel: [0, 0.3, -2.5], spread: 1.5, life: 0.6 }); }, 1300); },
      update: () => { camera.lookAt(0, 1.1, 0); } },
    { dur: 3.2, sub: '«سلام کوچولو! من پیچکم، روح نگهبان این جنگل.»', voice: 'p03', update: () => { camera.position.lerp(V(-1, 1.6, -2.6), 0.03); camera.lookAt(-0.6, 1, 0.6); } },
  ], () => { E.hatchling.update(0.016, 0); askName(); });
}

function askName() {
  mode = 'name'; UI.show('nameui'); $('nameinput').value = save.name || '';
  const shot = () => snapPhoto(`سر از تخم درآورد، ${ELEMENTS[save.element].fa}`);
  setTimeout(shot, 300);
}
document.querySelectorAll('.sugs button').forEach(b => b.addEventListener('click', () => { $('nameinput').value = b.textContent; }));
$('nameok').addEventListener('click', () => {
  const n = $('nameinput').value.trim() || 'آذرنگ'; save.name = n.slice(0, 14); save.phase = 'play'; save.tut = {}; persist();
  $('nameinput').blur(); UI.show('nameui', false); sfx('pickup'); startForest(true);
});

// ================= FOREST =================
function buildForestScene() {
  forest = new THREE.Scene(); F = buildForest(forest); forest.add(fxForest.points);
  F.ffMat.uniforms.px.value = DPR;
  // Pichak
  const f = fox(); forest.add(f.root); pich = { c: f, pos: V(CONFIG.NEST.x - 2, 0, CONFIG.NEST.z), yaw: 0, target: null };
  // food sources
  const addFood = (type, x, z, src) => { const m = foodMesh(type); m.position.set(x, groundH(x, z), z); forest.add(m); const f = { type, mesh: m, pos: m.position, cooked: false, alive: true, respawn: 0, src, home: V(x, 0, z) }; foods.push(f); return f; };
  [[-12, 2], [-18, 10], [14, 24], [-6, -12], [25, 8], [-30, -8]].forEach(([x, z]) => addFood('berry', x, z, 'bush'));
  [[9, 8], [-9, 9], [-40, -2], [20, -12], [-14, 30]].forEach(([x, z]) => addFood('mushroom', x, z, 'mush'));
  [[-29, 33], [-31, 36], [-27, 37]].forEach(([x, z]) => addFood('honey', x, z, 'comb'));
  // honey tree hive (decor)
  const h2 = F.hive.clone(); h2.scale.setScalar(0.7); h2.position.set(-30, groundH(-30, 35) + 5, 35); forest.add(h2);
  // fish spots
  [-34, -12, 14, 36].forEach(x => { const z = riverZ(x); const fm = fishMesh(); fm.visible = false; forest.add(fm); fishSpots.push({ x, z, mesh: fm, t: Math.random() * 3, jump: 0 });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.75, 20), new THREE.MeshBasicMaterial({ color: 0xdff6ff, transparent: true, opacity: 0.5, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.set(x, -0.7, z); forest.add(ring); fishSpots[fishSpots.length - 1].ring = ring; });
  // shinies
  const sp = [[3, 6, 'tile'], [-5, 21, 'tile'], [18, -6, 'coin'], [-28, -20, 'coin'], [38, 28, 'crystal'], [-52, 8, 'crystal'], [12, 40, 'feather'], [-15, -36, 'feather'], [5, riverZ(5) + 4, 'pearl'], [-22, riverZ(-22) - 4, 'pearl'], [-38, 22, 'coin'], [30, -24, 'tile']];
  sp.forEach(([x, z, k], i) => { if ((save.shTaken || []).includes(i)) return; const m = shinyMesh(k); m.position.set(x, groundH(x, z), z); forest.add(m); shinies.push({ i, k, mesh: m, pos: m.position }); });
  // creatures
  [[-40, -8], [36, -40], [-42, 44]].forEach(([x, z]) => { const c = quadruped('wolf'); forest.add(c.root); eyeGlow(c, 'rgba(160,240,255,.9)', 0.28);
    wolves.push({ kind: 'wolf', c, pos: V(x, 0, z), home: V(x, 0, z), yaw: 0, hp: 10, max: 10, state: 'patrol', t: 0, atk: 0, wp: V(x, 0, z), r: 0.6, flee: 0, dead: 0 }); });
  [[24, 30], [-48, 20], [44, -12], [-20, 44]].forEach(([x, z]) => { const s = snake(); forest.add(s.root); snakes.push({ kind: 'snake', c: s, pos: V(x, 0, z), home: V(x, 0, z), yaw: 0, hp: 3, max: 3, up: 0, atk: 0, r: 0.4, dead: 0 }); });
  [[32, 6], [42, 18], [-34, -22]].forEach(([x, z]) => { const c = quadruped('boar'); c.root.scale.setScalar(0.85); forest.add(c.root); boars.push({ kind: 'boar', c, pos: V(x, 0, z), home: V(x, 0, z), yaw: 0, hp: 4, max: 4, flee: 0, wp: V(x, 0, z), r: 0.5, dead: 0, atk: 0 }); });
  // nest decorations
  (save.nest || []).forEach((k, i) => placeDecor(k, i));
  // breath target markers for boss
  const ringM = new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.0, depthWrite: false });
  F.hiveRing = new THREE.Mesh(new THREE.RingGeometry(2.6, 3.2, 32), ringM); F.hiveRing.rotation.x = -Math.PI / 2; F.hiveRing.position.set(CONFIG.HIVE.x, groundH(CONFIG.HIVE.x, CONFIG.HIVE.z) + 0.06, CONFIG.HIVE.z); forest.add(F.hiveRing);
  F.hiveHome = F.hive.position.clone(); F.logHome = F.log.position.clone();
  // light pillar for growth
  { const c = document.createElement('canvas'); c.width = 4; c.height = 128; const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.75, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,.2)'); g.fillStyle = gr; g.fillRect(0, 0, 4, 128);
    F.pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.6, 40, 20, 1, true), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); } forest.add(F.pillar);
}

function eyeGlow(c, col, s) {
  const mat = new THREE.SpriteMaterial({ map: radialTexture(col, 'rgba(160,240,255,0)'), blending: THREE.AdditiveBlending, depthWrite: false });
  return [-1, 1].map(sx => { const e = new THREE.Sprite(mat); e.position.set(sx * 0.1, 0.05, 0.17); e.scale.setScalar(s); c.head.add(e); return e; });
}
function placeDecor(k, i) {
  const slot = F.nest.userData.slots[i % 8]; const m = shinyMesh(k); m.children[1].scale.setScalar(0.5); m.position.copy(slot).setY(0.35); m.scale.setScalar(1.2); F.nest.add(m);
}

function startForest(fresh) {
  UI.show('title', false); UI.show('end', false);
  if (!forest) buildForestScene();
  scene = forest; mode = 'play'; paused = false;
  if (!P.dragon || P.dragon.element !== save.element) { if (P.dragon) forest.remove(P.dragon.root); P.dragon = new Dragon(save.element || 'fire'); forest.add(P.dragon.root); }
  P.dragon.setStage(save.stage, true); applyMutations(false);
  if (save.pos && !fresh) P.pos.set(save.pos[0], 0, save.pos[1]); else { P.pos.set(CONFIG.NEST.x + 1.5, 0, CONFIG.NEST.z - 2.5); P.yaw = -0.4; }
  P.pos.y = groundH(P.pos.x, P.pos.z); camYaw = P.yaw + Math.PI;
  pich.pos.set(P.pos.x - 1.5, 0, P.pos.z + 1);
  UI.show('hud'); $('dname').textContent = `${save.name}، ${ELEMENTS[save.element].fa}`;
  ambience('forest'); music('forest');
  if (save.bossUnlocked && !save.bossDone) ensureBoss();
  checkProgress(); updateObjective();
  if (fresh) setTimeout(() => say('سلام ' + save.name + '! من پیچکم. دنبالم بیا — با انگشت چپ راه برو.', 'p03'), 600);
  $('joyhint').classList.toggle('hidden', !!save.tut.moved);
}

function say(text, v, dur = 5) { UI.bubble(text, dur); if (v) voice(v); }

// ---------------- mutations ----------------
function mutState() { const m = {}; for (const [k, f] of Object.entries(FOODS)) { const d = save.diet[k]; if (d.raw + d.cooked >= MUTATION_AT) m[f.mutation] = true; } return m; }
function applyMutations(announce) {
  const before = P.dragon.mutState || {}; const m = mutState(); P.dragon.setMutations(m);
  if (announce) for (const [k, f] of Object.entries(FOODS)) if (m[f.mutation] && !before[f.mutation]) {
    UI.toast('✦ جهش تازه: ' + f.mutFa, 'mut'); sfx('mutate'); UI.flash(0.35, 700);
    fxForest.emit(P.pos.clone().setY(P.pos.y + 0.5), { count: 40, color: 0x9fffe0, size: 0.18, spread: 3, life: 1.2, vel: [0, 1.5, 0] });
    setTimeout(() => snapPhoto('جهش: ' + f.mutFa), 900);
  }
}

// ---------------- food: eat & cook ----------------
function eatFood(f) {
  const def = FOODS[f.type]; const ck = f.cooked; const c = ck ? def.cooked : def;
  const N = save.needs; N.hunger = Math.min(100, N.hunger + c.hunger); N.mood = Math.max(0, Math.min(100, N.mood + c.mood)); if (def.energy) N.energy = Math.min(100, N.energy + def.energy);
  if (ck && c.heal) N.hp = Math.min(100, N.hp + c.heal);
  if (ck) addBuff(c.buff, c.buffFa, c.dur);
  save.diet[f.type][ck ? 'cooked' : 'raw']++;
  P.dragon.mouth = 1; sfx('eat');
  fxForest.emit(f.pos.clone().setY(f.pos.y + 0.4), { count: 14, color: ck ? 0xffc070 : 0xffffff, size: 0.1, spread: 2, life: 0.6, grav: 4 });
  UI.toast(`${def.icon} ${ck ? c.fa : def.fa}${ck ? ' — ' + c.buffFa : ''}`);
  if (f.type === 'mushroom' && !ck) { setTimeout(() => { sfx('sneeze'); breathPuff(0.5); }, 500); }
  consume(f);
  const total = Object.values(save.diet).reduce((a, d) => a + d.raw + d.cooked, 0);
  if (!save.tut.ate) { save.tut.ate = true; setTimeout(() => say('آفرین! خوب خوردی. هرچی بخوری، همون می‌شی.', 'p14', 4), 900); setTimeout(() => say('با نفست غذا رو بپز! پخته‌ش یه قدرت دیگه بهت می‌ده.', 'p05', 5), 5200); }
  if (ck && !save.tut.cooked) { save.tut.cooked = true; setTimeout(() => say('هوم! بوی خوبی میده. پخته‌ش قدرت می‌ده. دفترچه‌ی غذا 📖 رو ببین.', null), 800); }
  applyMutations(true); checkProgress(); updateObjective(); persist();
}
function consume(f) {
  if (f.src === 'drop') { forest.remove(f.mesh); foods.splice(foods.indexOf(f), 1); return; }
  f.alive = false; f.respawn = 40;
  if (f.type === 'berry') f.mesh.children.forEach((ch, i) => { if (i > 0) ch.visible = false; }); else f.mesh.visible = false;
}
function cookFood(f) {
  if (f.cooked) return;
  f.cooked = true; const tint = f.mesh.userData.tint; if (tint) { tint.color.multiplyScalar(0.55).lerp(new THREE.Color(0x8a4a1a), 0.4); }
  fxForest.emit(f.pos.clone().setY(f.pos.y + 0.4), { count: 20, color: 0xffffff, size: 0.35, vel: [0, 1.2, 0], spread: 0.6, life: 1.5, grow: 0.8 });
  UI.toast('🔥 پخته شد! حالا بخورش');
}
function addBuff(k, fa, dur) { const b = P.buffs.find(b => b.k === k); if (b) b.t = dur; else P.buffs.push({ k, fa, t: dur }); }
const hasBuff = k => P.buffs.some(b => b.k === k);

function dropFood(type, pos) {
  const m = foodMesh(type); m.position.set(pos.x, groundH(pos.x, pos.z), pos.z); forest.add(m);
  const f = { type, mesh: m, pos: m.position, cooked: false, alive: true, src: 'drop' }; foods.push(f);
  fxForest.emit(m.position.clone().setY(m.position.y + 0.3), { count: 12, color: 0xfff0c0, size: 0.15, spread: 1.5, life: 0.8 });
  return f;
}

// ---------------- combat ----------------
const stageMul = () => save.stage >= 2 ? 2 : 1;
function forward(yaw) { return V(Math.sin(yaw), 0, Math.cos(yaw)); }
function doBite() {
  if (P.biteCD > 0) return; P.biteCD = 0.45; P.dragon.mouth = 1; sfx('bite');
  const fw = forward(P.yaw); const reach = 1.3 * P.dragon.root.scale.x;
  // food first
  const fd = nearestFood(1.6); if (fd) { eatFood(fd); return; }
  // fish spots
  for (const s of fishSpots) if (Math.hypot(P.pos.x - s.x, P.pos.z - s.z) < 3.2) { s.jump = 0; s.mesh.visible = false; sfx('pickup'); const d = V(P.pos.x - s.x, 0, P.pos.z - s.z).normalize(); dropFood('fish', V(P.pos.x + d.x * 0.3, 0, P.pos.z + d.z * 0.3)); UI.toast('🐟 یه ماهی گرفتی!'); s.t = 4; return; }
  const dmg = (hasBuff('strength') ? 2 : 1) * stageMul();
  for (const e of [...wolves, ...snakes, ...boars]) { if (e.dead) continue; tmp.subVectors(e.pos, P.pos); tmp.y = 0; const d = tmp.length(); if (d < reach + e.r && tmp.normalize().dot(fw) > 0.2) { hitEnemy(e, dmg, fw); return; } }
  if (boss && boss.active && !boss.dying) { tmp.subVectors(boss.pos, P.pos); tmp.y = 0; if (tmp.length() < reach + 2) { if (boss.phase === 1) UI.toast('گازت بهش اثر نداره! فرار کن!'); else hitBoss(stageMul() * (boss.stun > 0 ? 3 : 1)); } }
}
function doBreath(power = 1) {
  const cost = (hasBuff('breath') ? 4 : 8) * (power > 1 ? 0 : 1);
  if (P.breathCD > 0) return; if (save.needs.energy < cost) { UI.toast('انرژی نداری... برو بخواب 💤'); return; }
  save.needs.energy -= cost; P.breathCD = 0.65; P.dragon.mouth = 1.2; sfx(save.element === 'lightning' ? 'zap' : 'breath');
  const m = P.dragon.mouthAnchor.getWorldPosition(V()); const fw = forward(P.yaw);
  projectiles.push({ pos: m, vel: fw.multiplyScalar(power > 1 ? 16 : 13), life: power > 1 ? 1.1 : 0.6, power, col: ELEMENTS[save.element].breath });
  // cook nearby food instantly (generous on mobile)
  const fd = nearestFood(2.4); if (fd && !fd.cooked) cookFood(fd);
  // boss environment
  if (boss && boss.active && boss.phase === 2) tryEnvironment();
}
function breathPuff(s) { const m = P.dragon.mouthAnchor.getWorldPosition(V()); fxForest.emit(m, { count: 10, color: ELEMENTS[save.element].breath, size: 0.12 * s, spread: 1, life: 0.4, vel: forward(P.yaw).multiplyScalar(2).toArray() }); }

function hitEnemy(e, dmg, dir) {
  e.hp -= dmg; sfx('hit'); e.hurt = 0.2;
  fxForest.emit(e.pos.clone().setY(e.pos.y + 0.6), { count: 10, color: 0xffffff, size: 0.12, spread: 2.5, life: 0.4 });
  if (dir) e.pos.addScaledVector(dir, 0.4);
  if (e.kind === 'wolf') { e.state = 'flee'; e.flee = 3; }
  if (e.kind === 'boar') { e.flee = 4; if (Math.random() < 0.4 && Math.hypot(e.pos.x - P.pos.x, e.pos.z - P.pos.z) < 1.8) hurtPlayer(5, 'خار گراز!'); }
  if (e.hp <= 0) killEnemy(e);
}
function killEnemy(e) {
  e.dead = 60; e.c.root.visible = false;
  fxForest.emit(e.pos.clone().setY(e.pos.y + 0.5), { count: 30, color: e.kind === 'wolf' ? 0x30354a : 0xbfa070, size: 0.3, spread: 3, life: 1, grow: 1 });
  if (e.kind === 'boar') { dropFood('meat', e.pos); UI.toast('🍖 گوشت گراز'); }
  if (e.kind === 'wolf') UI.toast('گرگ سایه در مه محو شد');
  if (e.kind === 'snake') UI.toast('مار ریشه عقب نشست');
}
function hurtPlayer(d, msg) {
  if (P.hurtT > 0 || mode !== 'play' || cine) return;
  save.needs.hp -= d; P.hurtT = 0.7; sfx('hurt'); if (msg) UI.toast(msg);
  if (navigator.vibrate) navigator.vibrate(40);
  if (save.needs.hp <= 0) playerDown();
}
async function playerDown() {
  input.enabled = false; await UI.fade(true);
  save.needs.hp = 70; save.needs.energy = Math.max(save.needs.energy, 50); save.needs.hunger = Math.max(save.needs.hunger, 40);
  P.pos.set(CONFIG.NEST.x + 1.5, groundH(CONFIG.NEST.x, CONFIG.NEST.z), CONFIG.NEST.z - 2); P.vy = 0;
  if (boss && boss.active) { boss.pos.set(CONFIG.ARENA.x, 0, CONFIG.ARENA.z + 6); boss.state = 'idle'; boss.active = false; boss.started = false; UI.show('bossbar', false); music('forest'); ambience('forest'); }
  wolves.forEach(w => { w.state = 'patrol'; w.pos.copy(w.home); });
  await wait(200); UI.fade(false); input.enabled = true; say('آخ... چیزی نشد، تو لونه‌ای. استراحت کن و دوباره تلاش کن.', null);
}

function nearestFood(r) { let best = null, bd = r; for (const f of foods) { if (!f.alive) continue; const d = Math.hypot(f.pos.x - P.pos.x, f.pos.z - P.pos.z); if (d < bd) { bd = d; best = f; } } return best; }

// ---------------- nest ----------------
function nearNest() { return Math.hypot(P.pos.x - CONFIG.NEST.x, P.pos.z - CONFIG.NEST.z) < 2.6; }
async function sleep() {
  if (P.sleeping) return; P.sleeping = true; input.enabled = false; sfx('sleep');
  P.pos.set(CONFIG.NEST.x, groundH(CONFIG.NEST.x, CONFIG.NEST.z) + 0.2, CONFIG.NEST.z);
  UI.toast('💤 خوابیدن...');
  await wait(900); await UI.fade(true);
  const deco = (save.nest || []).length;
  save.needs.energy = 100; save.needs.hp = Math.min(100, save.needs.hp + 40); save.needs.mood = Math.min(100, save.needs.mood + 10 + deco * 4); save.needs.hunger = Math.max(5, save.needs.hunger - 10); save.day++;
  persist(); await wait(400); UI.fade(false);
  P.sleeping = false; input.enabled = true;
  UI.toast(`☀️ روز ${UI.faNum(save.day)} — انرژی پر شد${deco ? '، لونه‌ی قشنگت حالت رو بهتر کرد' : ''}`);
}
function decorate() {
  if (save.shinies <= 0) return; if (save.nest.length >= 8) { UI.toast('لونه پُره از چیزهای قشنگ!'); return; }
  const k = save.shKinds?.shift() || 'coin'; save.shinies--; save.nest.push(k); placeDecor(k, save.nest.length - 1);
  sfx('mutate'); save.needs.mood = Math.min(100, save.needs.mood + 8); UI.toast(`✨ لونه تزئین شد (${UI.faNum(save.nest.length)}/۸)`);
  if (save.nest.length === 3) setTimeout(() => say('چه لونه‌ی قشنگی! حالا جای امنی برای خوابیدن داری.', null), 800);
  checkProgress(); updateObjective(); persist();
}

// ---------------- objectives / progression ----------------
const mealCount = () => Object.values(save.diet).reduce((a, d) => a + d.raw + d.cooked, 0);
const MEALS_FOR_BOSS = 6, DECOR_FOR_BOSS = 3;
function updateObjective() {
  if (mode !== 'play') return;
  const t = save.tut; let o = '';
  if (save.bossDone) o = 'آزادانه جنگل رو بگرد، عکس بگیر 📷';
  else if (save.bossUnlocked) o = boss?.active ? ['', 'فرار کن! برو زیر کندوی بزرگ', 'وقتی گرسا زیر کندوئه، طنابش رو با نفس بسوزون (یا کُنده رو رها کن)', 'جاخالی بده تا به درخت بخوره، بعد نفس رو نگه دار: جرقه‌ی آخر!'][boss.phase] : 'به محوطه‌ی شمال برو — گرسا منتظره';
  else if (!t.moved) o = 'راه برو و دنبال پیچک برو';
  else if (!t.ate) o = 'توت شب‌تاب بخور (نزدیک بوته گاز بگیر)';
  else if (!t.cooked) o = 'یه غذا رو با نفس بپز و بخور 🔥';
  else {
    const parts = [];
    if (mealCount() < MEALS_FOR_BOSS) parts.push(`غذا ${UI.faNum(mealCount())}/${UI.faNum(MEALS_FOR_BOSS)}`);
    if (save.nest.length < DECOR_FOR_BOSS) parts.push(`تزئین لونه ${UI.faNum(save.nest.length)}/${UI.faNum(DECOR_FOR_BOSS)}`);
    o = 'قوی شو: ' + parts.join('، ');
  }
  UI.setObjective(o);
}
function checkProgress() {
  if (save.bossUnlocked || !save.tut.cooked) return;
  if (mealCount() >= MEALS_FOR_BOSS && save.nest.length >= DECOR_FOR_BOSS) {
    save.bossUnlocked = true; persist();
    setTimeout(() => { sfx('howl'); UI.flash(0.25, 1200); say('این زوزه... گرسا، مادر گرگ‌های خاکستر! باید باهاش روبرو بشی. برو شمال.', 'p09', 6); ensureBoss(); updateObjective(); }, 1500);
  }
}

// ================= BOSS =================
function ensureBoss() {
  if (boss) return;
  const c = quadruped('gorsa'); c.root.scale.setScalar(3.1); forest.add(c.root);
  const eyes = eyeGlow(c, 'rgba(230,248,255,.95)', 0.13);
  const aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTexture('rgba(40,40,48,.55)', 'rgba(40,40,48,0)'), depthWrite: false })); aura.scale.setScalar(2.6); aura.position.y = 0.7; c.root.add(aura);
  const tele = new THREE.Mesh(new THREE.RingGeometry(1.2, 1.6, 24), new THREE.MeshBasicMaterial({ color: 0xff4a3a, transparent: true, opacity: 0, depthWrite: false })); tele.rotation.x = -Math.PI / 2; forest.add(tele);
  boss = { c, eyes, tele, pos: V(CONFIG.ARENA.x, 0, CONFIG.ARENA.z + 7), yaw: Math.PI, hp: 100, phase: 1, state: 'idle', t: 0, atk: 0, stun: 0, active: false, started: false, dir: V(), hive: 'up', log: 'up', envT: 0, fleeT: 0 };
}
function startBoss() {
  boss.active = true; boss.started = true; boss.phase = boss.hp > 67 ? 1 : boss.hp > 34 ? 2 : 3; boss.fleeT = 0;
  UI.show('bossbar'); music('boss'); ambience('boss');
  const bp = boss.pos; bp.y = groundH(bp.x, bp.z); boss.c.root.position.copy(bp); boss.c.root.rotation.y = boss.yaw;
  playCine([
    { dur: 2.6, sub: 'مه کنار رفت...', start: () => { sfx('growl'); }, update: t => { camera.position.lerp(V(bp.x + 3.5, bp.y + 1.6, bp.z - 6.5), 0.05); camera.lookAt(bp.x, bp.y + 2.2, bp.z); boss.c.animate(0.016, 0); } },
    { dur: 2.8, sub: '«این زوزه... گرسا، مادر گرگ‌های خاکستر! فرار کن، طرف درخت کندو!»', voice: 'p09', start: () => sfx('howl'), update: () => { camera.position.lerp(V(bp.x + 2.5, bp.y + 1.2, bp.z - 5.5), 0.03); camera.lookAt(bp.x, bp.y + 2.6, bp.z); boss.c.head.rotation.x = -0.5; } },
  ], () => { boss.c.head.rotation.x = 0; boss.state = boss.phase === 3 ? 'aim' : 'chase'; boss.t = 0; updateObjective(); setPhaseLabel(); });
}
function setPhaseLabel() { $('bossbar').querySelector('.phase').textContent = ['', 'مرحله ۱: فرار', 'مرحله ۲: از جنگل کمک بگیر', 'مرحله ۳: جرقه‌ی آخر'][boss.phase]; $('bossbar').querySelector('i').style.width = boss.hp + '%'; }
function hitBoss(d) {
  if (!boss || boss.dying) return;
  const floor = boss.phase === 1 ? 67 : boss.phase === 2 ? 34 : 0;
  boss.hp = Math.max(floor, boss.hp - d); sfx('hit'); fxForest.emit(boss.pos.clone().setY(boss.pos.y + 1.5), { count: 16, color: 0xcccccc, size: 0.3, spread: 3, life: 0.8 });
  setPhaseLabel();
  if (boss.phase === 2 && boss.hp <= 34) { boss.phase = 3; boss.state = 'stunned'; boss.stun = 3; say('حالا وقتشه! جاخالی بده تا بخوره به درخت، بعد نفست رو نگه دار!', 'p11', 6); setPhaseLabel(); updateObjective(); }
  if (boss.phase === 3 && boss.hp <= 0) winBoss();
}
function tryEnvironment() {
  const g = groundH;
  const dh = Math.hypot(P.pos.x - CONFIG.HIVE.x, P.pos.z - CONFIG.HIVE.z), dl = Math.hypot(P.pos.x - CONFIG.LOG.x, P.pos.z - CONFIG.LOG.z);
  if (boss.hive === 'up' && dh < 8) { boss.hive = 'fall'; boss.envT = 0; sfx('breath'); UI.toast('🔥 طناب کندو سوخت!'); return true; }
  if (boss.log === 'up' && dl < 7) { boss.log = 'roll'; boss.logT = 0; sfx('crash'); UI.toast('🔥 گوه سوخت — کُنده غلتید!'); return true; }
  return false;
}
function updateBoss(dt) {
  if (!boss) return;
  const b = boss, c = b.c; b.pos.y = groundH(b.pos.x, b.pos.z);
  if (!b.started) {
    c.root.visible = save.bossUnlocked && !save.bossDone;
    if (save.bossUnlocked && !save.bossDone && Math.hypot(P.pos.x - CONFIG.ARENA.x, P.pos.z - CONFIG.ARENA.z) < CONFIG.ARENA.r - 2) startBoss();
  }
  // environment objects
  const hiveGround = groundH(CONFIG.HIVE.x, CONFIG.HIVE.z) + 0.8;
  F.hiveRing.material.opacity = b.active && b.phase === 2 && b.hive === 'up' ? 0.35 + Math.sin(T * 5) * 0.2 : 0;
  if (b.hive === 'fall') { b.envT += dt; F.hive.position.y = Math.max(hiveGround, F.hiveHome.y - b.envT * b.envT * 20); if (F.hive.position.y <= hiveGround) { b.hive = 'down'; b.envT = 0; sfx('crash'); envImpact(V(CONFIG.HIVE.x, hiveGround, CONFIG.HIVE.z), 3.6, 'کندو'); } }
  else if (b.hive === 'down') { b.envT += dt; if (b.envT > 7) { b.hive = 'up'; F.hive.position.copy(F.hiveHome); fxForest.emit(F.hive.position, { count: 20, color: 0xffd060, size: 0.15, spread: 3, life: 1 }); if (b.active && b.phase === 2) UI.toast('🐝 زنبورها کندو رو دوباره آویزون کردن'); } }
  if (b.log === 'roll') { b.logT += dt; const k = Math.min(1, b.logT / 1.1); const x = THREE.MathUtils.lerp(CONFIG.LOG.x, CONFIG.LOG_END.x, k), z = THREE.MathUtils.lerp(CONFIG.LOG.z, CONFIG.LOG_END.z, k); F.log.position.set(x, groundH(x, z) + 0.9, z); F.log.children[0].rotation.x += dt * 8;
    if (b.active && b.phase === 2 && !b.logHit && Math.hypot(b.pos.x - x, b.pos.z - z) < 3.4) { b.logHit = true; envImpact(V(x, 0, z), 99, 'کُنده'); }
    if (k >= 1) { b.log = 'down'; b.logT = 0; b.logHit = false; } }
  else if (b.log === 'down') { b.logT += dt; if (b.logT > 8) { b.log = 'up'; F.log.position.copy(F.logHome); } }
  if (!b.active) { c.root.position.copy(b.pos); c.root.rotation.y = b.yaw; c.animate(dt, 0); return; }
  if (b.dying) { b.t += dt; c.root.scale.setScalar(3.1 * Math.max(0.01, 1 - b.t / 2)); c.root.position.y -= dt * 0.5; if (Math.random() < 0.6) fxForest.emit(b.pos.clone().setY(b.pos.y + 1 + Math.random() * 2), { count: 3, color: 0x8a8a90, size: 0.5, spread: 2, vel: [0, 1.5, 0], life: 1.6, grow: 0.6 }); return; }
  // ash particles
  if (Math.random() < 0.4) fxForest.emit(b.pos.clone().setY(b.pos.y + 1.5 + Math.random()), { color: 0x9a9aa0, size: 0.25, vel: [0, 0.8, 0], spread: 1, life: 1.5 });
  tmp.subVectors(P.pos, b.pos); tmp.y = 0; const dist = tmp.length(); const toP = tmp.clone().normalize();
  let spd = 0;
  b.stun = Math.max(0, b.stun - dt); b.atk = Math.max(0, b.atk - dt);
  b.tele.material.opacity = 0;
  if (b.phase === 1) {
    b.fleeT += dt;
    if (b.state === 'chase') { spd = Math.min(4.0, 2.8 + b.fleeT * 0.08); b.yaw = turn(b.yaw, Math.atan2(toP.x, toP.z), dt * 3); }
    if (dist < 2.6 && b.atk <= 0) { b.atk = 1.4; hurtPlayer(10, 'گرسا پنجه زد!'); sfx('growl'); }
    if (Math.hypot(P.pos.x - CONFIG.HIVE.x, P.pos.z - CONFIG.HIVE.z) < 4 && b.fleeT > 5) { b.phase = 2; b.hp = 67; setPhaseLabel(); say('کندو رو بنداز روش! وقتی زیرشه، با نفست بزن به طنابش!', 'p10', 6); updateObjective(); }
  } else if (b.phase === 2) {
    if (b.stun > 0) { spd = 0; c.pose.rotation.z = Math.sin(T * 10) * 0.08; }
    else { c.pose.rotation.z = 0; spd = 2.6; b.yaw = turn(b.yaw, Math.atan2(toP.x, toP.z), dt * 2.5); if (dist < 2.8 && b.atk <= 0) { b.atk = 1.6; hurtPlayer(9, 'گرسا پنجه زد!'); } }
  } else if (b.phase === 3) {
    if (b.state === 'stunned') { spd = 0; c.pose.rotation.z = Math.sin(T * 8) * 0.1; $('b-breath').classList.add('charged'); if (b.stun <= 0) { b.state = 'aim'; b.t = 0; } }
    else { $('b-breath').classList.remove('charged'); c.pose.rotation.z = 0; }
    if (b.state === 'aim') { b.t += dt; b.yaw = turn(b.yaw, Math.atan2(toP.x, toP.z), dt * 4); b.tele.material.opacity = 0.6; b.tele.position.set(b.pos.x, b.pos.y + 0.08, b.pos.z); b.tele.scale.setScalar(1 + b.t * 2); c.pose.position.y = -0.1;
      if (b.t > 1.1) { b.state = 'charge'; b.t = 0; b.dir.copy(forward(b.yaw)); sfx('growl'); } }
    else if (b.state === 'charge') { b.t += dt; spd = 15; b.yaw = Math.atan2(b.dir.x, b.dir.z);
      if (dist < 2.2) { hurtPlayer(16, 'گرسا بهت شاخ زد!'); b.state = 'aim'; b.t = -0.8; }
      const fromC = Math.hypot(b.pos.x - CONFIG.ARENA.x, b.pos.z - CONFIG.ARENA.z);
      if (fromC > CONFIG.ARENA.r - 1 || b.t > 2) { b.state = 'stunned'; b.stun = 5; sfx('crash'); UI.flash(0.3, 400); shake = 0.6; fxForest.emit(b.pos.clone().setY(b.pos.y + 2), { count: 40, color: 0x8a6a4a, size: 0.4, spread: 6, life: 1.2, grav: 5 }); say('خورد به درخت! حالا نفس رو نگه دار — جرقه‌ی آخر!', 'p11', 4); b.pos.addScaledVector(b.dir, -1.5); } }
  }
  if (spd) { const fw = forward(b.yaw); b.pos.addScaledVector(fw, spd * dt); }
  // stay in arena (phase 3), soft leash otherwise
  const ax = b.pos.x - CONFIG.ARENA.x, az = b.pos.z - CONFIG.ARENA.z, ar = Math.hypot(ax, az); const lim = CONFIG.ARENA.r + 4;
  if (ar > lim) { b.pos.x = CONFIG.ARENA.x + ax / ar * lim; b.pos.z = CONFIG.ARENA.z + az / ar * lim; }
  c.root.position.copy(b.pos); c.root.rotation.y = b.yaw; c.animate(dt, spd / 5);
  // keep player inside the arena during the fight (mist curtain)
  const px = P.pos.x - CONFIG.ARENA.x, pz = P.pos.z - CONFIG.ARENA.z, pr = Math.hypot(px, pz);
  if (pr > CONFIG.ARENA.r + 2) { P.pos.x = CONFIG.ARENA.x + px / pr * (CONFIG.ARENA.r + 2); P.pos.z = CONFIG.ARENA.z + pz / pr * (CONFIG.ARENA.r + 2); }
}
function envImpact(p, r, what) {
  shake = 0.7; fxForest.emit(p.clone().setY(p.y + 0.5), { count: 50, color: what === 'کندو' ? 0xffc040 : 0x8a6a4a, size: 0.35, spread: 7, life: 1.2, grav: 4 });
  if (boss.active && boss.phase === 2 && Math.hypot(boss.pos.x - p.x, boss.pos.z - p.z) < r) { boss.stun = 3.5; hitBoss(17); UI.toast(`💥 ${what} خورد به گرسا!`); if (boss.phase === 2) say('آفرین! یه بار دیگه!', null, 3); }
  else if (boss.active && boss.phase === 2) UI.toast(`${what} از دست رفت... صبر کن دوباره آماده بشه`);
}
function winBoss() {
  boss.dying = true; boss.t = 0; sfx('howl'); UI.show('bossbar', false); $('b-breath').classList.remove('charged');
  setTimeout(() => {
    sfx('win'); music(null);
    const col = ELEMENTS[save.element].glow;
    heart = new THREE.Group(); const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.4), basic(col)); heart.add(gem);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTexture(), color: col, blending: THREE.AdditiveBlending, depthWrite: false })); halo.scale.setScalar(3); heart.add(halo);
    heart.position.set(boss.pos.x, groundH(boss.pos.x, boss.pos.z) + 1, boss.pos.z); forest.add(heart); boss.c.root.visible = false; boss.active = false;
    say('قلب عنصری! برو برش دار.', null, 4); UI.setObjective('قلب عنصری رو بردار ✦');
  }, 2200);
}
function takeHeart() {
  forest.remove(heart); heart = null; save.bossDone = true; persist();
  growthCutscene();
}

// ================= GROWTH + MEMORY =================
function growthCutscene() {
  const col = ELEMENTS[save.element].glow; const pp = P.pos.clone();
  F.pillar.position.set(pp.x, pp.y + 20, pp.z); F.pillar.material.color.setHex(col);
  let ang = 0;
  playCine([
    { dur: 3, sub: '«قلب عنصری... داری بزرگ می‌شی، کوچولوی من!»', voice: 'p12', start: () => sfx('mutate'),
      update: t => { ang += 0.01; F.pillar.material.opacity = Math.min(0.35, t * 0.3); camera.position.set(pp.x + Math.sin(ang) * 4, pp.y + 1.6, pp.z + Math.cos(ang) * 4); camera.lookAt(pp.x, pp.y + 0.6, pp.z); P.pos.y = pp.y + t * 0.3; if (Math.random() < 0.5) fxForest.emit(pp.clone().setY(pp.y + Math.random() * 2), { color: col, size: 0.2, vel: [0, 2, 0], spread: 1.5, life: 1 }); } },
    { dur: 3, start: () => { UI.flash(1, 1500); sfx('hatch'); save.stage = 2; P.dragon.setStage(2); fxForest.emit(pp.clone().setY(pp.y + 0.8), { count: 120, color: col, size: 0.3, spread: 8, life: 1.5, drag: 0.95 }); },
      update: t => { ang += 0.012; F.pillar.material.opacity = Math.max(0, 0.35 - t * 0.2); const d = 4 + t * 0.6; camera.position.set(pp.x + Math.sin(ang) * d, pp.y + 2, pp.z + Math.cos(ang) * d); camera.lookAt(pp.x, pp.y + 1, pp.z); P.pos.y = Math.max(pp.y, P.pos.y - 0.02); P.dragon.flapBoost = 0.2; } },
    { dur: 2.4, sub: `${save.name} حالا یک «بچه‌اژدها»ست: شاخ‌های کوچک، بال‌های بزرگ‌تر.`, start: () => { P.pos.y = pp.y; setTimeout(() => snapPhoto('مرحله ۲، بچه‌اژدها'), 400); },
      update: () => { camera.lookAt(pp.x, pp.y + 1, pp.z); } },
  ], () => { F.pillar.material.opacity = 0; memoryFlashback(); });
}
async function memoryFlashback() {
  await UI.fade(true);
  if (!memScene) { memScene = new THREE.Scene(); buildMemoryScene(memScene); memScene.add(fxMem.points); }
  const sd = new Dragon('ice', true); sd.root.scale.setScalar(5); memScene.add(sd.root); sd.root.rotation.set(0.9, 0.6, 0.4);
  scene = memScene; ambience(null); music(null); UI.fade(false);
  const fall = V(0, 40, 0);
  playCine([
    { dur: 4.2, sub: '«این یه خاطره‌ست... اژدهای نقره‌ای، که از آسمون افتاد.»', voice: 'p13',
      update: t => { fall.y -= 0.18; sd.root.position.copy(fall); sd.root.rotation.z += 0.004; sd.update(0.016, 0, true); sd.flapBoost = 0.1; fxMem.emit(fall.clone().add(V(0, 2, 0)), { color: 0xcfe8ff, size: 0.8, spread: 2, vel: [0, 6, 0], life: 1.2 }); fxMem.update(0.016); camera.position.set(fall.x + 14, fall.y - 6, fall.z + 14); camera.lookAt(fall); } },
    { dur: 3.6, sub: '...و صدایی دور، از پشت مه خاکستری: «پیدام کن، فرزندم.»',
      update: t => { fall.y -= 0.22; sd.root.position.copy(fall); sd.update(0.016, 0, true); fxMem.emit(fall.clone(), { color: 0xffffff, size: 0.6, spread: 3, vel: [0, 8, 0], life: 1 }); fxMem.update(0.016); camera.position.lerp(V(fall.x + 6, fall.y + 2, fall.z + 20), 0.02); camera.lookAt(fall); } },
  ], async () => { await UI.fade(true); memScene.remove(sd.root); scene = forest; UI.fade(false); showEnd(); });
}
function showEnd() {
  mode = 'end'; UI.show('hud', false); UI.show('end'); ambience('forest'); music('forest');
  const m = mutState(); const muts = Object.values(FOODS).filter(f => m[f.mutation]).map(f => f.mutFa);
  $('endtxt').innerHTML = `${save.name}، اژدهای ${ELEMENTS[save.element].fa}، گرسا رو شکست داد و قلب عنصری رو به دست آورد.<br>${UI.faNum(mealCount())} وعده غذا، ${UI.faNum(save.nest.length)} تزئین لونه، ${UI.faNum(save.day)} روز${muts.length ? '<br>جهش‌ها: ' + muts.join('، ') : ''}`;
  const a = JSON.parse(localStorage.getItem('azarang_album_v1') || '[]'); $('endshot').src = a[0]?.img || ''; $('endshot').classList.toggle('hidden', !a[0]);
  save.phase = 'done'; persist();
}
$('e-free').addEventListener('click', () => { UI.show('end', false); startForest(); });
$('e-album').addEventListener('click', () => { UI.renderAlbum(); UI.show('album'); });
$('e-title').addEventListener('click', toTitle);

// ================= PHOTO MODE / ALBUM =================
let photo = null;
function snapPhoto(cap) {
  renderer.render(scene, camera);
  const src = renderer.domElement; const w = 400, h = Math.round(400 * src.height / src.width);
  const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(src, 0, 0, w, h);
  const img = c.toDataURL('image/jpeg', 0.72);
  addToAlbum({ img, cap: `${cap}، روز ${UI.faNum(save.day || 1)}`, t: Date.now() });
  return img;
}
function enterPhoto() { if (mode !== 'play') return; UI.show('pause', false); $('bubble').classList.add('hidden'); paused = false; mode = 'photo'; photo = { yaw: camYaw, pitch: 0.25, dist: 2.6 }; UI.show('hud', false); UI.show('photoui'); }
function exitPhoto() { mode = 'play'; UI.show('photoui', false); UI.show('hud'); }
$('t-photo').addEventListener('click', enterPhoto); $('p-photo').addEventListener('click', enterPhoto);
$('ph-exit').addEventListener('click', exitPhoto);
$('ph-shot').addEventListener('click', () => { UI.flash(0.8, 400); sfx('ui'); snapPhoto(`${save.name}، ${save.stage >= 2 ? 'بچه‌اژدها' : 'نوزاد'}`); UI.toast('📷 به آلبوم رشد اضافه شد'); });
canvas.addEventListener('pointerdown', e => { if (mode === 'photo') { photo.drag = true; photo.lx = e.clientX; photo.ly = e.clientY; } });
addEventListener('pointermove', e => { if (mode === 'photo' && photo?.drag) { photo.yaw -= (e.clientX - photo.lx) * 0.008; photo.pitch = THREE.MathUtils.clamp(photo.pitch + (e.clientY - photo.ly) * 0.005, -0.1, 1.2); photo.lx = e.clientX; photo.ly = e.clientY; } });
addEventListener('pointerup', () => { if (photo) photo.drag = false; });
addEventListener('wheel', e => { if (mode === 'photo') photo.dist = THREE.MathUtils.clamp(photo.dist + e.deltaY * 0.003, 1.2, 6); });

// ================= PAUSE / JOURNAL =================
function openPause() { if (mode !== 'play') return; paused = true; UI.show('pause'); }
$('t-pause').addEventListener('click', openPause);
$('p-resume').addEventListener('click', () => { paused = false; UI.show('pause', false); });
$('p-title').addEventListener('click', () => { persist(); UI.show('pause', false); paused = false; toTitle(); });
const openJournal = () => { UI.renderJournal(save); UI.show('journal'); if (mode === 'play') paused = true; };
$('t-journal').addEventListener('click', openJournal); $('p-journal').addEventListener('click', () => { UI.show('pause', false); openJournal(); });
$('p-album').addEventListener('click', () => { UI.show('pause', false); UI.renderAlbum(); UI.show('album'); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { suspendAudio(true); if (mode === 'play') openPause(); persist(); }
  else { suspendAudio(false); clock.getDelta(); }
});

// ================= MAIN UPDATE (forest) =================
let shake = 0, ctxTimer = 0, saveTimer = 0, hintTimer = 0;
function turn(a, b, k) { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * Math.min(1, k); }

function updatePlay(dt) {
  const N = save.needs, d = P.dragon;
  pollKeys();
  // camera input
  if (input.camDX || input.camDY) { camYaw -= input.camDX * 0.006; camPitch = THREE.MathUtils.clamp(camPitch + input.camDY * 0.004, -0.05, 1.1); lastCamInput = T; }
  // movement
  const sc = d.root.scale.x;
  let base = (save.stage >= 2 ? 5.4 : 4.3) * (hasBuff('speed') ? 1.3 : 1) * (N.energy < 10 ? 0.7 : 1) * (N.mood < 20 ? 0.85 : 1);
  if (input.sneak) base *= 0.45;
  const fwd = V(-Math.sin(camYaw), 0, -Math.cos(camYaw)), right = V(Math.cos(camYaw), 0, -Math.sin(camYaw));
  const mv = V().addScaledVector(fwd, input.my).addScaledVector(right, input.mx);
  const mag = Math.min(1, mv.length());
  if (P.sleeping) mv.set(0, 0, 0);
  if (mag > 0.08) {
    mv.normalize(); P.yaw = turn(P.yaw, Math.atan2(mv.x, mv.z), dt * 12);
    P.pos.addScaledVector(mv, base * mag * dt);
    if (!save.tut.moved) { save.tut.moved = (save.tut.movedD = (save.tut.movedD || 0) + base * mag * dt) > 6; if (save.tut.moved) { $('joyhint').classList.add('hidden'); updateObjective(); setTimeout(() => { say('گرسنه‌ای؟ اون توت‌های شب‌تاب رو امتحان کن. نزدیک برو و گاز بگیر.', 'p04', 6); }, 600); } }
    if (T - lastCamInput > 1.2) camYaw = turn(camYaw, P.yaw + Math.PI, dt * 1.2 * mag);
  }
  P.speed = mag * (input.sneak ? 0.5 : 1);
  // jump / gravity
  const gy = groundH(P.pos.x, P.pos.z);
  if (input.jump && P.onGround && !P.sleeping) { P.vy = 5.6; P.onGround = false; sfx('jump'); d.flapBoost = 0.6; }
  P.vy -= 15 * dt; P.pos.y += P.vy * dt;
  if (P.pos.y <= gy) { if (!P.onGround && P.vy < -3) sfx('land'); P.pos.y = gy; P.vy = 0; P.onGround = true; }
  if (input.jump && !P.onGround && P.vy < 0) { P.vy = Math.max(P.vy, -1.5); d.flapBoost = 0.4; } // flutter
  // collisions
  for (const c of colliders) { const dx = P.pos.x - c.x, dz = P.pos.z - c.z, dd = Math.hypot(dx, dz), r = c.r + 0.3 * sc; if (dd < r && dd > 0.001) { P.pos.x = c.x + dx / dd * r; P.pos.z = c.z + dz / dd * r; } }
  const pr = Math.hypot(P.pos.x, P.pos.z); if (pr > CONFIG.WORLD_R) { P.pos.x *= CONFIG.WORLD_R / pr; P.pos.z *= CONFIG.WORLD_R / pr; if (hintTimer <= 0) { UI.toast('مه خاکستری... هنوز نمی‌تونی ازش رد بشی'); hintTimer = 8; } }
  hintTimer -= dt;
  // actions
  P.biteCD -= dt; P.breathCD -= dt; P.hurtT -= dt;
  if (input.bite && !P.sleeping) doBite();
  // breath + phase-3 charge
  const charging = boss && boss.active && boss.phase === 3 && boss.state === 'stunned';
  if (charging && input.breathHeld) { P.charge += dt; d.mouth = 0.6; if (Math.random() < 0.5) breathPuff(0.6 + P.charge); if (P.charge > 0.9) { P.charge = 0; input.breathHeld = false; finalSpark(); } }
  else { if (input.breath && !P.sleeping && !charging) doBreath(); if (!input.breathHeld) { if (charging && P.charge > 0.05) UI.toast('دکمه‌ی نفس رو نگه دار تا شارژ بشه!'); P.charge = 0; } }
  if (input.act) { if (nearNest()) sleep(); }
  // needs
  const moveCost = mag > 0.1 ? 0.05 : 0;
  N.hunger = Math.max(0, N.hunger - dt * (0.22 + moveCost));
  N.energy = Math.max(0, Math.min(100, N.energy - dt * (0.06 + moveCost * 2) + (input.sneak && mag < 0.1 ? dt * 0.3 : 0)));
  N.mood = Math.max(0, Math.min(100, N.mood - dt * 0.05 + (N.hunger > 70 ? dt * 0.08 : 0) + (Math.hypot(pich.pos.x - P.pos.x, pich.pos.z - P.pos.z) < 3 ? dt * 0.03 : 0)));
  if (N.hunger <= 0) { N.hp -= dt * 0.8; if (hintTimer <= 0) { UI.toast('خیلی گرسنه‌ای! یه چیزی بخور'); hintTimer = 10; } if (N.hp <= 0) playerDown(); }
  else if (N.hunger > 35 && N.hp < 100) N.hp = Math.min(100, N.hp + dt * (hasBuff('regen') ? 3 : 0.5));
  if (N.energy < 20 && !save.tut.sleepHint) { save.tut.sleepHint = true; say('خسته‌ای؟ برو تو لونه‌ت بخواب.', 'p08'); }
  P.buffs.forEach(b => b.t -= dt); P.buffs = P.buffs.filter(b => b.t > 0);
  // fog sight buff
  forest.fog.density = THREE.MathUtils.lerp(forest.fog.density, hasBuff('sight') ? 0.014 : 0.026, dt);
  // smoke mutation
  if (d.mutState?.smoke && Math.random() < dt * 5) { const n = d.nostril.getWorldPosition(V()); fxForest.emit(n, { color: 0x777777, size: 0.12, vel: [0, 0.5, 0], spread: 0.15, life: 1.2, grow: 1.2 }); }
  if (d.mutState?.glow && Math.random() < dt * 2) fxForest.emit(P.pos.clone().setY(P.pos.y + 0.4 * sc), { color: 0x7ff6ff, size: 0.08, vel: [0, 0.4, 0], spread: 0.6, life: 1, jitter: 0.4 });
  // dragon transform + animation
  d.root.position.copy(P.pos); d.root.rotation.y = P.yaw;
  d.update(dt, P.speed, !P.onGround, { sleep: P.sleeping });
  d.shadow.position.y = gy - P.pos.y + 0.03;
  d.root.visible = !(P.hurtT > 0 && Math.floor(T * 20) % 2);
  // projectiles
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const pj = projectiles[i]; pj.life -= dt; pj.pos.addScaledVector(pj.vel, dt);
    fxForest.emit(pj.pos, { color: pj.col, size: pj.power > 1 ? 0.6 : 0.25, spread: 0.6, life: 0.35, count: pj.power > 1 ? 4 : 2 });
    let hit = false;
    for (const e of [...wolves, ...snakes, ...boars]) { if (e.dead) continue; if (Math.hypot(e.pos.x - pj.pos.x, e.pos.z - pj.pos.z) < e.r + 0.5) { hitEnemy(e, 2 * stageMul(), pj.vel.clone().normalize()); if (e.kind === 'wolf') e.flee = 5; hit = true; break; } }
    if (!hit && boss && boss.active && !boss.dying && Math.hypot(boss.pos.x - pj.pos.x, boss.pos.z - pj.pos.z) < 2.2) { hit = true;
      if (pj.power > 1) { hitBoss(40); UI.flash(0.9, 900); sfx('zap'); }
      else if (boss.phase === 1) UI.toast('نفست هنوز براش کمه... فرار کن!');
      else if (boss.phase === 3 && boss.state === 'stunned') hitBoss(6);
      else hitBoss(2); }
    if (!hit) for (const f of foods) if (f.alive && !f.cooked && Math.hypot(f.pos.x - pj.pos.x, f.pos.z - pj.pos.z) < 1) cookFood(f);
    if (hit || pj.life <= 0) { fxForest.emit(pj.pos, { count: 10, color: pj.col, size: 0.2, spread: 3, life: 0.4 }); projectiles.splice(i, 1); }
  }
  updateCreatures(dt);
  updateBoss(dt);
  updatePichak(dt);
  // items
  for (const f of foods) { if (!f.alive && f.src !== 'drop') { f.respawn -= dt; if (f.respawn <= 0) { f.alive = true; f.cooked = false; f.mesh.visible = true; if (f.mesh.userData.tint) { const fresh = foodMesh(f.type); forest.remove(f.mesh); fresh.position.copy(f.pos); f.mesh = fresh; f.pos = fresh.position; forest.add(fresh); } } } }
  for (let i = shinies.length - 1; i >= 0; i--) { const s = shinies[i]; s.mesh.userData.spin.rotation.y += dt * 2; s.mesh.position.y = groundH(s.pos.x, s.pos.z) + Math.sin(T * 2 + i) * 0.08;
    if (Math.hypot(s.pos.x - P.pos.x, s.pos.z - P.pos.z) < 1.2) { forest.remove(s.mesh); shinies.splice(i, 1); save.shinies++; (save.shTaken ||= []).push(s.i); (save.shKinds ||= []).push(s.k); sfx('pickup'); UI.toast('✨ ' + SHINY_TYPES.find(t => t.k === s.k).fa + ' — برای تزئین لونه');
      if (!save.tut.shiny) { save.tut.shiny = true; say('چیزهای براق رو جمع کن، تا لونه‌ت رو قشنگ کنیم.', 'p07'); } persist(); } }
  for (const s of fishSpots) { s.t -= dt; if (s.t <= 0 && s.jump <= 0) { s.jump = 1; s.t = 3 + Math.random() * 4; s.mesh.visible = true; }
    if (s.jump > 0) { s.jump -= dt * 1.2; const k = 1 - s.jump; s.mesh.position.set(s.x + (k - 0.5) * 1.6, -0.75 + Math.sin(k * Math.PI) * 1.3, s.z); s.mesh.rotation.set(-Math.cos(k * Math.PI) * 1.2, Math.PI / 2, 0); if (s.jump <= 0) { s.mesh.visible = false; fxForest.emit(V(s.x + 0.8, -0.6, s.z), { count: 8, color: 0xdff6ff, size: 0.12, vel: [0, 2, 0], spread: 1.5, life: 0.5, grav: 6 }); } }
    s.ring.scale.setScalar(1 + Math.sin(T * 2 + s.x) * 0.15); }
  if (heart) { heart.rotation.y += dt * 2; heart.position.y = groundH(heart.position.x, heart.position.z) + 1 + Math.sin(T * 3) * 0.2; if (Math.hypot(heart.position.x - P.pos.x, heart.position.z - P.pos.z) < 1.6) takeHeart(); }
  // context buttons + distance culling (fog hides far things anyway; saves draw calls)
  ctxTimer -= dt; if (ctxTimer <= 0) { ctxTimer = 0.2; updateCtx(); cullFar(); }
  // HUD
  UI.setBar('bar-hp', N.hp); UI.setBar('bar-hunger', N.hunger); UI.setBar('bar-energy', N.energy); UI.setBar('bar-mood', N.mood); UI.setBuffs(P.buffs);
  $('b-breath').classList.toggle('cool', N.energy < (hasBuff('breath') ? 4 : 8));
  saveTimer -= dt; if (saveTimer <= 0) { saveTimer = 5; save.pos = [P.pos.x, P.pos.z]; save.playTime += 5; persist(); }
  F.update(T);
  // camera
  const inBoss = boss && boss.active;
  const camD = inBoss ? 7 : (save.stage >= 2 ? 4.6 : 3.4);
  const pitch = inBoss ? Math.max(camPitch, 0.5) : camPitch;
  const tgt = V(P.pos.x, P.pos.y + 0.55 * sc, P.pos.z);
  const want = V(tgt.x + Math.sin(camYaw) * Math.cos(pitch) * camD, tgt.y + Math.sin(pitch) * camD + 0.3, tgt.z + Math.cos(camYaw) * Math.cos(pitch) * camD);
  camClip(tgt, want);
  want.y = Math.max(want.y, groundH(want.x, want.z) + 0.4);
  camera.position.lerp(want, 1 - Math.pow(0.0005, dt));
  if (shake > 0) { shake -= dt; camera.position.x += (Math.random() - .5) * shake * 0.4; camera.position.y += (Math.random() - .5) * shake * 0.4; }
  camera.lookAt(tgt);
}

function camClip(tgt, want) {
  const dx = want.x - tgt.x, dz = want.z - tgt.z, L = Math.hypot(dx, dz); if (L < 0.01) return;
  const ux = dx / L, uz = dz / L; let tmin = L;
  for (const c of colliders) {
    if (Math.abs(c.x - tgt.x) > L + c.r + 1 || Math.abs(c.z - tgt.z) > L + c.r + 1) continue;
    const r = c.r + 0.35, ox = tgt.x - c.x, oz = tgt.z - c.z; const b = ox * ux + oz * uz, cc = ox * ox + oz * oz - r * r; const disc = b * b - cc;
    if (disc < 0) continue; const t = -b - Math.sqrt(disc); if (t > 0.2 && t < tmin) tmin = t;
  }
  if (tmin < L) { const k = Math.max(0.5, tmin - 0.15) / L; want.x = tgt.x + dx * k; want.z = tgt.z + dz * k; want.y = tgt.y + (want.y - tgt.y) * Math.max(k, 0.6); }
}
function finalSpark() { P.breathCD = 0; doBreath(2); sfx('zap'); UI.toast('⚡ جرقه‌ی آخر!'); }

const CULL = 48;
function cullFar() {
  const near = p => Math.abs(p.x - P.pos.x) < CULL && Math.abs(p.z - P.pos.z) < CULL;
  for (const e of [...wolves, ...boars]) e.c.root.visible = !e.dead && near(e.pos);
  for (const s of snakes) s.c.root.visible = !s.dead && s.up > 0.02 && near(s.pos);
  for (const f of foods) f.mesh.visible = near(f.pos) && (f.alive || f.type === 'berry');
  for (const s of shinies) s.mesh.visible = near(s.pos);
}
function updateCtx() {
  const list = [];
  if (nearNest() && !P.sleeping) { list.push({ label: '💤 بخواب', fn: sleep }); if (save.shinies > 0) list.push({ label: `✨ تزئین لونه (${UI.faNum(save.shinies)})`, fn: decorate }); }
  const f = nearestFood(1.8);
  if (f) { list.push({ label: `🍽 بخور ${FOODS[f.type].icon}`, fn: () => eatFood(f) }); if (!f.cooked) list.push({ label: '🔥 بپز', fn: () => { P.breathCD = 0; doBreath(); } }); }
  if (fishSpots.some(s => Math.hypot(P.pos.x - s.x, P.pos.z - s.z) < 3.2)) list.push({ label: '🐟 ماهی بگیر', fn: () => { P.biteCD = 0; doBite(); } });
  if (boss && boss.active && boss.phase === 2) { if (boss.hive === 'up' && Math.hypot(P.pos.x - CONFIG.HIVE.x, P.pos.z - CONFIG.HIVE.z) < 8) list.push({ label: '🔥 طناب کندو', fn: () => { P.breathCD = 0; doBreath(); } });
    if (boss.log === 'up' && Math.hypot(P.pos.x - CONFIG.LOG.x, P.pos.z - CONFIG.LOG.z) < 7) list.push({ label: '🔥 گوه‌ی کُنده', fn: () => { P.breathCD = 0; doBreath(); } }); }
  UI.setCtx(list);
}

function updateCreatures(dt) {
  const sneak = input.sneak;
  for (const w of wolves) {
    if (w.dead) { w.dead -= dt; if (w.dead <= 0) { w.dead = 0; w.hp = w.max; w.pos.copy(w.home); w.c.root.visible = true; w.state = 'patrol'; } continue; }
    if (save.bossDone && w.state === 'chase') w.state = 'patrol';
    tmp.subVectors(P.pos, w.pos); tmp.y = 0; const d = tmp.length();
    const fw = forward(w.yaw); const facing = tmp.clone().normalize().dot(fw) > 0.2;
    const detect = sneak ? (facing ? 3.2 : 1.6) : (facing ? 10 : 5);
    let spd = 0; w.flee = Math.max(0, w.flee - dt); w.atk = Math.max(0, w.atk - dt);
    if (w.flee > 0) { w.state = 'flee'; w.yaw = turn(w.yaw, Math.atan2(-tmp.x, -tmp.z), dt * 6); spd = 5; }
    else if (w.state === 'chase') { w.yaw = turn(w.yaw, Math.atan2(tmp.x, tmp.z), dt * 5); spd = save.stage >= 2 ? 4.2 : 3.6; if (d < 1.4 && w.atk <= 0) { w.atk = 1.3; hurtPlayer(9, 'گرگ سایه گازت گرفت!'); } if (w.pos.distanceTo(w.home) > 22 || d > 16) { w.state = 'patrol'; } }
    else { w.state = 'patrol'; if (w.wp.distanceTo(w.pos) < 1) w.wp.set(w.home.x + (Math.random() - .5) * 16, 0, w.home.z + (Math.random() - .5) * 16); tmp2.subVectors(w.wp, w.pos); w.yaw = turn(w.yaw, Math.atan2(tmp2.x, tmp2.z), dt * 2); spd = 1.2;
      if (d < detect && mode === 'play' && !save.bossDone) { w.state = 'chase'; sfx('growl'); if (!save.tut.wolf) { save.tut.wolf = true; say('هیس... گرگ‌های سایه! هنوز خیلی کوچیکی. دکمه‌ی 🐾 یواش رو بزن و فرار کن!', 'p06', 6); } } }
    if (!save.tut.wolfNear && d < 22 && save.tut.ate) { save.tut.wolfNear = true; if (!save.tut.wolf) { say('هیس... گرگ‌های سایه نزدیکن. یواشکی رد شو.', 'p06'); } }
    w.pos.addScaledVector(forward(w.yaw), spd * dt); pushOut(w); w.pos.y = groundH(w.pos.x, w.pos.z);
    w.c.root.position.copy(w.pos); w.c.root.rotation.y = w.yaw; w.c.animate(dt, spd / 4);
  }
  for (const s of snakes) {
    if (s.dead) { s.dead -= dt; if (s.dead <= 0) { s.dead = 0; s.hp = s.max; s.c.root.visible = true; } continue; }
    const d = Math.hypot(P.pos.x - s.pos.x, P.pos.z - s.pos.z); const trig = input.sneak ? 2 : 4;
    s.up = THREE.MathUtils.clamp(s.up + (d < trig ? dt * 3 : -dt * 1.5), 0, 1); s.atk = Math.max(0, s.atk - dt);
    s.yaw = turn(s.yaw, Math.atan2(P.pos.x - s.pos.x, P.pos.z - s.pos.z), dt * 4);
    if (s.up > 0.8 && d < 2 && s.atk <= 0) { s.atk = 1.6; hurtPlayer(6, 'مار ریشه نیشت زد!'); }
    s.c.root.position.set(s.pos.x, groundH(s.pos.x, s.pos.z) - 0.6 + s.up * 0.6, s.pos.z); s.c.root.rotation.y = s.yaw; s.c.animate(dt, s.up);
  }
  for (const b of boars) {
    if (b.dead) { b.dead -= dt; if (b.dead <= 0) { b.dead = 0; b.hp = b.max; b.pos.copy(b.home); b.c.root.visible = true; } continue; }
    tmp.subVectors(P.pos, b.pos); tmp.y = 0; const d = tmp.length(); let spd;
    b.flee = Math.max(0, b.flee - dt);
    if (b.flee > 0) { b.yaw = turn(b.yaw, Math.atan2(-tmp.x, -tmp.z), dt * 5); spd = 3.2; }
    else { if (b.wp.distanceTo(b.pos) < 1) b.wp.set(b.home.x + (Math.random() - .5) * 14, 0, b.home.z + (Math.random() - .5) * 14); tmp2.subVectors(b.wp, b.pos); b.yaw = turn(b.yaw, Math.atan2(tmp2.x, tmp2.z), dt * 2); spd = 0.9; }
    b.pos.addScaledVector(forward(b.yaw), spd * dt); pushOut(b); b.pos.y = groundH(b.pos.x, b.pos.z);
    b.c.root.position.copy(b.pos); b.c.root.rotation.y = b.yaw; b.c.animate(dt, spd / 3);
  }
}
function pushOut(e) { for (const c of colliders) { const dx = e.pos.x - c.x, dz = e.pos.z - c.z, dd = Math.hypot(dx, dz), r = c.r + e.r; if (dd < r && dd > 0.001) { e.pos.x = c.x + dx / dd * r; e.pos.z = c.z + dz / dd * r; } } const pr = Math.hypot(e.pos.x, e.pos.z); if (pr > CONFIG.WORLD_R) { e.pos.x *= CONFIG.WORLD_R / pr; e.pos.z *= CONFIG.WORLD_R / pr; } }

function updatePichak(dt) {
  const c = pich.c; let target;
  // lead toward the current objective when idle
  const t = save.tut; let goal = null;
  if (save.bossUnlocked && !save.bossDone && !(boss && boss.started)) goal = V(CONFIG.ARENA.x, 0, CONFIG.ARENA.z - CONFIG.ARENA.r + 2);
  else if (boss && boss.active && boss.phase === 1) goal = V(CONFIG.HIVE.x, 0, CONFIG.HIVE.z);
  else if (t.moved && !t.ate) goal = nearestOf(foods.filter(f => f.type === 'berry' && f.alive));
  else if (t.ate && !t.cooked) goal = nearestOf(foods.filter(f => f.alive));
  else if (save.shinies > 0 && save.nest.length < 3) goal = V(CONFIG.NEST.x, 0, CONFIG.NEST.z);
  const dp = Math.hypot(pich.pos.x - P.pos.x, pich.pos.z - P.pos.z);
  if (goal && dp < 5) { tmp.subVectors(goal, P.pos); tmp.y = 0; const l = tmp.length(); target = l > 3 ? P.pos.clone().addScaledVector(tmp.normalize(), Math.min(4, l - 1)) : goal; }
  else { const side = forward(P.yaw + 2.3); target = P.pos.clone().addScaledVector(side, 1.6); }
  tmp.subVectors(target, pich.pos); tmp.y = 0; const dd = tmp.length(); let spd = 0;
  if (dd > 0.4) { spd = Math.min(dd * 2.2, dp > 10 ? 12 : 5.5); pich.yaw = turn(pich.yaw, Math.atan2(tmp.x, tmp.z), dt * 6); pich.pos.addScaledVector(tmp.normalize(), spd * dt); }
  else pich.yaw = turn(pich.yaw, Math.atan2(P.pos.x - pich.pos.x, P.pos.z - pich.pos.z), dt * 3);
  if (dp > 30) pich.pos.copy(P.pos).add(V(1, 0, 1));
  pich.pos.y = groundH(pich.pos.x, pich.pos.z);
  c.root.position.copy(pich.pos); c.root.rotation.y = pich.yaw; c.animate(dt, spd / 5);
  if (Math.random() < dt * 3) fxForest.emit(pich.pos.clone().setY(pich.pos.y + 0.5), { color: 0xbfe8ff, size: 0.07, spread: 0.4, vel: [0, 0.3, 0], life: 1, jitter: 0.4 });
}
const nearestOf = arr => { let b = null, bd = 1e9; for (const f of arr) { const d = Math.hypot(f.pos.x - P.pos.x, f.pos.z - P.pos.z); if (d < bd) { bd = d; b = f; } } return b ? b.pos.clone() : null; };

function bubbleFollow(dt) {
  let obj = null;
  if (scene === forest && pich) obj = pich.c.root; else if (scene === egg && E) obj = E.fox.root;
  if (!obj) { UI.bubbleTick(dt, innerWidth / 2, innerHeight * 0.3, false); return; }
  const p = obj.getWorldPosition(V()).add(V(0, 1.0, 0)).project(camera);
  const on = p.z < 1 && Math.abs(p.x) < 1.1 && Math.abs(p.y) < 1.1;
  const sx = on ? (p.x * 0.5 + 0.5) * innerWidth : innerWidth / 2, sy = on ? (-p.y * 0.5 + 0.5) * innerHeight : innerHeight * 0.32;
  UI.bubbleTick(dt, sx, sy, on);
}

// ================= LOOP =================
let fpsN = 0, fpsT0 = performance.now(); window.__fps = 0;
const DT_MAX = location.search.includes('fastdt') ? 0.2 : 0.05;
function loop() {
  requestAnimationFrame(loop);
  let dt = clock.getDelta(); dt = Math.min(dt, DT_MAX);
  fpsN++; const now = performance.now(); if (now - fpsT0 > 1000) { window.__fps = fpsN * 1000 / (now - fpsT0); fpsN = 0; fpsT0 = now; }
  if (document.hidden) return;
  if (paused && mode === 'play') { renderer.render(scene, camera); return; }
  T += dt;
  if (cine) { const s = cine.steps[cine.i]; cine.t += dt; s.update && s.update(Math.min(1, cine.t / s.dur), dt); if (cine && cine.t >= s.dur) nextStep(); }
  if (mode === 'egg' || mode === 'name' || (scene === egg)) updateEgg(dt);
  if (E && E.hatchling && scene === egg) E.hatchling.update(dt, 0, false, { look: Math.sin(T) * 0.3 });
  if (mode === 'play' && !cine) updatePlay(dt);
  else if (mode === 'play' && cine && scene === forest) { P.dragon.root.position.copy(P.pos); P.dragon.update(dt, 0, false); F.update(T); updateCreaturesIdle(dt); }
  if (mode === 'photo') { const sc = P.dragon.root.scale.x; const tg = V(P.pos.x, P.pos.y + 0.4 * sc, P.pos.z); const dd = photo.dist * sc; camera.position.set(tg.x + Math.sin(photo.yaw) * Math.cos(photo.pitch) * dd, tg.y + Math.sin(photo.pitch) * dd, tg.z + Math.cos(photo.yaw) * Math.cos(photo.pitch) * dd); camera.lookAt(tg); P.dragon.update(dt, 0, false); F.update(T); updatePichak(dt); }
  if (mode === 'title' || mode === 'end') { if (forest && scene === forest) { F.update(T); } }
  if (scene === forest) fxForest.update(dt);
  if (mode !== 'photo') bubbleFollow(dt);
  consumeEdges();
  renderer.render(scene, camera);
}
function updateCreaturesIdle(dt) { if (boss && boss.dying) updateBoss(dt); }

// title backdrop: a quiet temple render behind the menu
scene = new THREE.Scene(); scene.background = new THREE.Color(0x000000);
setupInput($('stage'));
syncSound();
loop();

// ---- test / debug hooks (used by automated playtests) ----
window.__az = {
  get save() { return save; }, get T() { return T; }, get mode() { return mode; }, get boss() { return boss && { phase: boss.phase, hp: boss.hp, state: boss.state, active: boss.active, hive: boss.hive, log: boss.log, pos: boss.pos.toArray() }; },
  P, input, CONFIG, get scene() { return scene; }, camera,
  info: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, fps: window.__fps }),
  tp: (x, z) => { P.pos.set(x, groundH(x, z), z); },
  face: (x, z) => { P.yaw = Math.atan2(x - P.pos.x, z - P.pos.z); },
  eatNearest: () => { const f = nearestFood(3); if (f) eatFood(f); return !!f; },
  cookNearest: () => { const f = nearestFood(3); if (f) cookFood(f); return !!f; },
  foods: () => foods.filter(f => f.alive).map(f => ({ type: f.type, x: f.pos.x, z: f.pos.z, cooked: f.cooked })),
  shinies: () => shinies.map(s => ({ x: s.pos.x, z: s.pos.z, k: s.k })),
  bite: doBite, breath: () => { P.breathCD = 0; doBreath(); }, decorate, sleep,
  bossPos: () => boss && boss.pos, setBossPos: (x, z) => boss && boss.pos.set(x, 0, z), stunBoss: () => { if (boss) { boss.state = 'stunned'; boss.stun = 5; } },
  finalSpark: () => { P.yaw = Math.atan2(boss.pos.x - P.pos.x, boss.pos.z - P.pos.z); finalSpark(); },
  skipCine: () => $('skip').click(),
  _boar: () => { const b = boars.find(b => !b.dead); return b ? [b.pos.x, b.pos.z] : null; },
  wolves: () => wolves.map(w => ({ x: w.pos.x, z: w.pos.z, state: w.state })),
};
