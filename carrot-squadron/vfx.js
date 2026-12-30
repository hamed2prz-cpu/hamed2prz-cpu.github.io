// VFX: explosions, hit sparks, muzzle flash, pickup sparkles, contrails, propeller blur, turbo FOV kick,
// damage edge flash and weather. Loaded after gfx.js. Everything is pooled up front: no allocations per frame.
// Purely visual: no gameplay, hitbox or balance changes. Counts scale with CS.gfx.tier.
(() => {
const THREE = window.THREE;
const CS = (window.CS = window.CS || {});
CS.mods = CS.mods || [];
const V3 = THREE.Vector3;
const TK = { low: 0.45, mid: 0.7, high: 1 };
const K = () => TK[(CS.gfx && CS.gfx.tier) || "high"] || 1;
const rnd = (a, b) => a + Math.random() * (b - a);
const shakeOn = () => { const s = CS.save && CS.save.data && CS.save.data.settings; return !s || s.shake !== false; };

let scene = null, camera = null, renderer = null, ready = false;
const tc = new THREE.Color(), tv = new V3(), tv2 = new V3(), pv2 = new THREE.Vector2();
const SCALE = { value: 600 }; // pixels per world unit at distance 1, shared by every point shader

function glowTex(stops) {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d"), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [o, col] of stops) gr.addColorStop(o, col);
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.encoding = THREE.sRGBEncoding;
  return t;
}

// ---------------- particle pool: Points with per-particle size and RGBA, simulated on the CPU
const PV = [
  "attribute float aSize; attribute vec4 aCol; uniform float uScale; varying vec4 vCol;",
  "void main() { vCol = aCol; vec4 mv = modelViewMatrix * vec4( position, 1.0 );",
  " gl_PointSize = aSize * uScale / max( 0.1, -mv.z ); gl_Position = projectionMatrix * mv; }",
].join("\n");
const PF_SPARK = "varying vec4 vCol;\nvoid main() { float d = length( gl_PointCoord - 0.5 ) * 2.0; if ( d > 1.0 || vCol.a < 0.004 ) discard; gl_FragColor = vec4( vCol.rgb, vCol.a * pow( 1.0 - d, 1.6 ) ); }";
const PF_SMOKE = "varying vec4 vCol;\nvoid main() { float d = length( gl_PointCoord - 0.5 ) * 2.0; if ( d > 1.0 || vCol.a < 0.004 ) discard; float a = 1.0 - smoothstep( 0.15, 1.0, d ); gl_FragColor = vec4( vCol.rgb, vCol.a * a ); }";

function makePool(max, frag, additive) {
  const pos = new Float32Array(max * 3), col = new Float32Array(max * 4), size = new Float32Array(max);
  const P = {
    max, next: 0, live: 0, dirty: false,
    vel: new Float32Array(max * 3), rgb: new Float32Array(max * 3), life: new Float32Array(max), maxLife: new Float32Array(max),
    s0: new Float32Array(max), s1: new Float32Array(max), a0: new Float32Array(max), grav: new Float32Array(max), drag: new Float32Array(max),
    pos, col, size,
  };
  const g = new THREE.BufferGeometry();
  P.aPos = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage);
  P.aCol = new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage);
  P.aSize = new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute("position", P.aPos); g.setAttribute("aCol", P.aCol); g.setAttribute("aSize", P.aSize);
  const m = new THREE.ShaderMaterial({
    uniforms: { uScale: SCALE }, vertexShader: PV, fragmentShader: frag,
    transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  P.points = new THREE.Points(g, m);
  P.points.frustumCulled = false;
  P.points.renderOrder = additive ? 6 : 4;
  P.points.userData.gfxSet = true;
  return P;
}
// r,g,b may go above 1 for HDR sparks that bloom
function spawn(P, x, y, z, vx, vy, vz, life, s0, s1, r, g, b, a, grav, drag) {
  const i = P.next; P.next = (i + 1) % P.max;
  const i3 = i * 3;
  P.pos[i3] = x; P.pos[i3 + 1] = y; P.pos[i3 + 2] = z;
  P.vel[i3] = vx; P.vel[i3 + 1] = vy; P.vel[i3 + 2] = vz;
  P.rgb[i3] = r; P.rgb[i3 + 1] = g; P.rgb[i3 + 2] = b;
  P.life[i] = P.maxLife[i] = life; P.s0[i] = s0; P.s1[i] = s1; P.a0[i] = a; P.grav[i] = grav; P.drag[i] = drag;
  P.dirty = true;
}
function stepPool(P, dt) {
  if (!P.dirty) return;
  let live = 0;
  const { pos, vel, col, size, life } = P;
  for (let i = 0; i < P.max; i++) {
    const i3 = i * 3, i4 = i * 4;
    if (life[i] <= 0) { if (col[i4 + 3] !== 0) { col[i4 + 3] = 0; size[i] = 0; } continue; }
    life[i] -= dt;
    if (life[i] <= 0) { col[i4 + 3] = 0; size[i] = 0; continue; }
    live++;
    const k = 1 - life[i] / P.maxLife[i], dr = Math.exp(-P.drag[i] * dt);
    vel[i3] *= dr; vel[i3 + 1] = vel[i3 + 1] * dr - P.grav[i] * dt; vel[i3 + 2] *= dr;
    pos[i3] += vel[i3] * dt; pos[i3 + 1] += vel[i3 + 1] * dt; pos[i3 + 2] += vel[i3 + 2] * dt;
    size[i] = P.s0[i] + (P.s1[i] - P.s0[i]) * k;
    col[i4] = P.rgb[i3]; col[i4 + 1] = P.rgb[i3 + 1]; col[i4 + 2] = P.rgb[i3 + 2];
    col[i4 + 3] = P.a0[i] * (1 - k) * (1 - k * 0.3);
  }
  P.aPos.needsUpdate = P.aCol.needsUpdate = P.aSize.needsUpdate = true;
  P.dirty = live > 0;
}
function clearPool(P) { P.life.fill(0); P.dirty = true; }

let sparks = null, smoke = null;

// ---------------- flash sprites, shockwave rings, feathers
let flashTex = null;
const flashes = [], rings = [];
function getFlash() { let best = flashes[0]; for (const f of flashes) { if (f.life <= 0) return f; if (f.life < best.life) best = f; } return best; }
function flashAt(p, scale, life, r, g, b) {
  const f = getFlash();
  f.s.position.copy(p); f.life = f.max = life; f.scale = scale;
  f.s.material.color.setRGB(r, g, b); f.s.material.rotation = Math.random() * 6.28;
  f.s.visible = true;
}
function ringAt(p, size) {
  let best = rings[0];
  for (const r of rings) { if (r.life <= 0) { best = r; break; } if (r.life < best.life) best = r; }
  best.m.position.copy(p); best.life = best.max = 0.25; best.size = size; best.m.visible = true;
}

const FEATHERS = 72;
let feathersIM = null;
const fth = [];
const dummy = new THREE.Object3D();
const CROW_C = new THREE.Color(0x1d1d26), OWL_C = new THREE.Color(0xf1e4c4);
function featherAt(p, owl) {
  let f = fth[0];
  for (const x of fth) { if (x.life <= 0) { f = x; break; } if (x.life < f.life) f = x; }
  f.p.copy(p); f.p.x += rnd(-0.6, 0.6); f.p.y += rnd(-0.6, 0.6); f.p.z += rnd(-0.6, 0.6);
  const a = Math.random() * 6.28, sp = rnd(3, 7);
  f.v.set(Math.cos(a) * sp, rnd(2, 6), Math.sin(a) * sp);
  f.rx = Math.random() * 6.28; f.ry = Math.random() * 6.28; f.rz = Math.random() * 6.28;
  f.sx = rnd(-4, 4); f.sz = rnd(-5, 5); f.ph = Math.random() * 6.28;
  f.life = f.max = rnd(2.2, 3.2); f.sc = rnd(0.8, 1.25);
  feathersIM.setColorAt(f.i, owl ? OWL_C : CROW_C);
  feathersIM.instanceColor.needsUpdate = true;
  feathersLive = true;
}
let feathersLive = false;

// ---------------- public hooks
// explode(pos, size = 1, kind = null | "crow" | "owl", color): size may also be a hex colour, as explode(pos, color)
function explode(pos, size, kind, color) {
  if (!ready || !pos) return;
  if (typeof size === "number" && size > 16) { color = size; size = 1; }
  size = Math.max(0.5, Math.min(2, size || 1));
  const k = K();
  tc.setHex(color != null ? color : 0xff9a3a);
  flashAt(pos, 6.5 * size, 0.2, 2.4, 2.3, 2.1);
  // sparks with gravity
  const n = Math.max(12, Math.min(30, Math.round((12 + 18 * k) * Math.min(1.2, size))));
  for (let i = 0; i < n; i++) {
    tv.set(rnd(-1, 1), rnd(-0.6, 1.2), rnd(-1, 1)).normalize().multiplyScalar(rnd(8, 19) * size);
    const w = Math.random();
    const r = w < 0.4 ? tc.r * 1.8 : w < 0.75 ? 1.9 : 2.2, g = w < 0.4 ? tc.g * 1.8 : w < 0.75 ? 1.5 : 2.1, b = w < 0.4 ? tc.b * 1.8 : w < 0.75 ? 0.5 : 1.8;
    spawn(sparks, pos.x, pos.y, pos.z, tv.x, tv.y, tv.z, rnd(0.45, 0.9), rnd(0.28, 0.45) * size, 0.05, r, g, b, 1, 22, 1.6);
  }
  // grey smoke puffs, expanding and fading
  const ns = Math.round(3 + 3 * k);
  for (let i = 0; i < ns; i++) {
    const gr = rnd(0.48, 0.66);
    spawn(smoke, pos.x + rnd(-0.8, 0.8) * size, pos.y + rnd(-0.5, 0.5) * size, pos.z + rnd(-0.8, 0.8) * size,
      rnd(-1.6, 1.6), rnd(0.8, 2.4), rnd(-1.6, 1.6), rnd(1, 1.6), 1.6 * size, rnd(5, 7) * size, gr, gr, gr * 1.04, 0.5, -0.5, 1.4);
  }
  ringAt(pos, size);
  if (kind === "crow" || kind === "owl") {
    const nf = k < 0.6 ? 5 : 8;
    for (let i = 0; i < nf; i++) featherAt(pos, kind === "owl");
  }
}
function hit(at) {
  if (!ready || !at) return;
  const n = Math.round(5 + 5 * K());
  for (let i = 0; i < n; i++) {
    tv.set(rnd(-1, 1), rnd(-0.5, 1), rnd(-1, 0.4)).normalize().multiplyScalar(rnd(7, 14));
    spawn(sparks, at.x, at.y, at.z, tv.x, tv.y, tv.z, rnd(0.18, 0.32), rnd(0.18, 0.28), 0.04, 2.2, 1.9, 1.1, 1, 16, 3);
  }
  flashAt(at, 1.8, 0.09, 2, 1.9, 1.6);
}
// type: 0 carrot, 1 ring, 2 heart, 3 lantern
const PICK = [[1.9, 1.0, 0.3], [2.1, 1.7, 0.4], [2.0, 0.6, 0.9], [2.1, 1.4, 0.6]];
function pickup(pos, type) {
  if (!ready || !pos) return;
  const c = PICK[type | 0] || PICK[0], n = Math.round(10 + 10 * K());
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.28 + Math.random() * 0.3, sp = rnd(4, 8);
    const w = Math.random() < 0.35;
    spawn(sparks, pos.x, pos.y, pos.z, Math.cos(a) * sp, rnd(1, 6), Math.sin(a) * sp, rnd(0.4, 0.75), rnd(0.25, 0.4), 0.06,
      w ? 2.2 : c[0], w ? 2.2 : c[1], w ? 2.2 : c[2], 1, 4, 2.5);
  }
  flashAt(pos, 3, 0.14, c[0], c[1], c[2]);
}
let muzzle = null, muzzleT = 0;
function shot() {
  if (!ready || !muzzle) return;
  muzzleT = 0.07;
  muzzle.material.rotation = Math.random() * 6.28;
  muzzle.scale.setScalar(rnd(2, 2.8));
  muzzle.visible = true;
}

// ---------------- plane: wingtip contrails and the propeller blur disc
// Each trail is a ring of world-space wingtip samples with timestamps. Only samples younger than TRAIL_AGE and
// within half the tip-to-camera distance are drawn, so a trail never reaches past the chase camera; the rest
// collapse onto the last drawn sample with alpha 0. A fresh or reset trail starts with every sample on the tip.
const TRAIL = 48, TRAIL_AGE = 0.6, TRAIL_STEP = TRAIL_AGE / 40;
const trails = [];
let tipL = new V3(), tipR = new V3(), trailW = 0.12, prop = null, planeRef = null, trailClock = 0;
const tP = new V3(), tQ = new V3(), tT = new V3(), tS = new V3(), tC = new V3();
function makeTrail() {
  const pos = new Float32Array(TRAIL * 2 * 3), col = new Float32Array(TRAIL * 2 * 4), idx = [];
  for (let i = 0; i < TRAIL; i++) {
    for (let s = 0; s < 2; s++) col.set([1, 1, 1, 0], (i * 2 + s) * 4);
    if (i < TRAIL - 1) { const v = i * 2; idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); }
  }
  const g = new THREE.BufferGeometry();
  const ap = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage);
  const cp = new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute("position", ap);
  g.setAttribute("color", cp);
  g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false }));
  // positions change every frame and live anywhere in the world, so culling would use a stale bounding sphere
  m.frustumCulled = false; m.renderOrder = 3; m.userData.gfxSet = true; m.visible = false;
  scene.add(m);
  return { m, ap, cp, ring: new Float32Array(TRAIL * 3), at: new Float32Array(TRAIL), head: 0, step: 0, filled: false, drawn: false };
}
function fillTrail(t, p) {
  for (let i = 0; i < TRAIL; i++) { t.ring[i * 3] = p.x; t.ring[i * 3 + 1] = p.y; t.ring[i * 3 + 2] = p.z; t.at[i] = trailClock; }
  t.head = 0; t.step = trailClock; t.filled = true;
}
function resetTrail(t) { t.filled = false; t.drawn = false; t.m.visible = false; }
function pushTrail(t, p) {
  const r = t.ring, at = t.at;
  let hi = t.head * 3;
  if (!t.filled || Math.abs(r[hi] - p.x) + Math.abs(r[hi + 1] - p.y) + Math.abs(r[hi + 2] - p.z) > 18) fillTrail(t, p);
  if (trailClock - t.step >= TRAIL_STEP) { t.head = (t.head + 1) % TRAIL; t.step = trailClock; }
  hi = t.head * 3;
  r[hi] = p.x; r[hi + 1] = p.y; r[hi + 2] = p.z; at[t.head] = trailClock;
  // how many samples to draw: young enough, and short enough to stay well in front of the camera
  const maxLen = p.distanceTo(camera.position) * 0.5;
  let n = 1, len = 0, px = p.x, py = p.y, pz = p.z;
  for (let i = 1; i < TRAIL; i++) {
    const s = (t.head - i + TRAIL) % TRAIL, j = s * 3;
    if (trailClock - at[s] > TRAIL_AGE) break;
    const d = Math.hypot(r[j] - px, r[j + 1] - py, r[j + 2] - pz);
    if (len + d > maxLen) break;
    len += d; px = r[j]; py = r[j + 1]; pz = r[j + 2]; n++;
  }
  const a = t.ap.array, c = t.cp.array;
  let acc = 0;
  for (let i = 0; i < TRAIL; i++) {
    const k = Math.min(i, n - 1), s = (t.head - k + TRAIL) % TRAIL, j = s * 3;
    tP.set(r[j], r[j + 1], r[j + 2]);
    if (i > 0 && i < n) acc += tP.distanceTo(tQ);
    // tangent along the trail, then the side vector facing the camera
    const kn = k < n - 1 ? k + 1 : k - 1;
    if (kn >= 0 && n > 1) { const jn = ((t.head - kn + TRAIL) % TRAIL) * 3; tT.set(r[jn], r[jn + 1], r[jn + 2]).sub(tP); }
    else tT.set(0, 0, 1);
    tS.crossVectors(tT, tC.copy(camera.position).sub(tP));
    if (tS.lengthSq() < 1e-10) tS.set(1, 0, 0);
    const f = Math.min(1, Math.max(len > 0 ? acc / len : 1, (trailClock - at[s]) / TRAIL_AGE));
    tS.normalize().multiplyScalar(trailW * (1 - 0.6 * f));
    const alpha = n > 1 && i < n ? 0.5 * Math.pow(1 - f, 1.5) : 0, o = i * 6, q = i * 8;
    a[o] = tP.x - tS.x; a[o + 1] = tP.y - tS.y; a[o + 2] = tP.z - tS.z;
    a[o + 3] = tP.x + tS.x; a[o + 4] = tP.y + tS.y; a[o + 5] = tP.z + tS.z;
    c[q + 3] = alpha; c[q + 7] = alpha;
    tQ.copy(tP);
  }
  t.ap.needsUpdate = true; t.cp.needsUpdate = true;
  t.drawn = true;
}
function propTex() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  const gr = g.createRadialGradient(64, 64, 6, 64, 64, 64);
  gr.addColorStop(0, "rgba(255,255,255,0.55)"); gr.addColorStop(0.75, "rgba(235,240,250,0.3)"); gr.addColorStop(0.92, "rgba(255,255,255,0.5)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.beginPath(); g.arc(64, 64, 64, 0, 6.29); g.fill();
  // two smeared blade arcs
  g.globalCompositeOperation = "destination-out";
  for (const s of [0, Math.PI]) {
    g.beginPath(); g.moveTo(64, 64); g.arc(64, 64, 66, s + 0.9, s + 2.6); g.closePath();
    g.fillStyle = "rgba(0,0,0,0.55)"; g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.encoding = THREE.sRGBEncoding;
  return t;
}
function setupPlane() {
  const plane = CS.plane;
  if (!plane || !plane.parent || planeRef === plane) return;
  planeRef = plane;
  const model = plane.parent;
  model.updateWorldMatrix(true, true);
  const box = new THREE.Box3().setFromObject(plane);
  if (box.isEmpty()) return;
  const inv = new THREE.Matrix4().copy(model.matrixWorld).invert();
  const lo = box.min.clone().applyMatrix4(inv), hi = box.max.clone().applyMatrix4(inv);
  const mn = lo.clone().min(hi), mx = lo.clone().max(hi);
  const cy = (mn.y + mx.y) / 2, cz = (mn.z + mx.z) / 2, h = mx.y - mn.y, span = mx.x - mn.x;
  tipL.set(mn.x + span * 0.02, cy - h * 0.1, cz);
  tipR.set(mx.x - span * 0.02, cy - h * 0.1, cz);
  // trails are in world space: scale the model-space width by the model's world scale
  const ws = model.matrixWorld.getMaxScaleOnAxis() || 1;
  trailW = Math.max(0.04, Math.min(0.5, span * ws * 0.012));
  for (const t of trails) resetTrail(t);
  // propeller disc on the nose, spinning; sized from the model only (no fixed minimum, which in a scaled model
  // could turn into a huge stray disc)
  const rad = Math.min(h * 0.42, span * 0.16);
  if (!(rad > 0) || rad * ws > 3) return;
  prop = new THREE.Mesh(new THREE.CircleGeometry(rad, 40), new THREE.MeshBasicMaterial({ map: propTex(), transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  prop.position.set((mn.x + mx.x) / 2, cy, mx.z + 0.08);
  prop.renderOrder = 3; prop.userData.gfxSet = true;
  model.add(prop);
}

// ---------------- weather: GPU points wrapped around the camera, a soft round sprite (or a streak for rain)
const WV = [
  "attribute float aRnd;",
  "uniform float uTime; uniform float uSize; uniform float uScale; uniform float uSway;",
  "uniform vec3 uBox; uniform vec3 uFall; uniform vec3 uCenter;",
  "varying float vA; varying float vR;",
  "void main() {",
  " vec3 p = position * uBox + uFall * uTime * ( 0.75 + 0.5 * aRnd );",
  " p.x += sin( uTime * ( 0.7 + aRnd ) + aRnd * 40.0 ) * uSway;",
  " p.z += cos( uTime * ( 0.5 + aRnd ) + aRnd * 17.0 ) * uSway * 0.5;",
  " vec3 d = mod( p - uCenter + 0.5 * uBox, uBox ) - 0.5 * uBox;",
  " vec3 e = abs( d ) / ( 0.5 * uBox );",
  " vA = 1.0 - smoothstep( 0.7, 1.0, max( e.x, max( e.y, e.z ) ) );",
  " vR = aRnd;",
  " vec4 mv = viewMatrix * vec4( uCenter + d, 1.0 );",
  " vA *= smoothstep( 0.8, 4.0, -mv.z );",
  " gl_PointSize = uSize * ( 0.6 + 0.8 * fract( aRnd * 7.31 ) ) * uScale / max( 0.5, -mv.z );",
  " gl_Position = projectionMatrix * mv;",
  "}",
].join("\n");
const WF = [
  "uniform vec3 uColor; uniform vec3 uColor2; uniform float uOpacity; uniform float uShape;",
  "varying float vA; varying float vR;",
  "void main() {",
  " vec2 q = gl_PointCoord - 0.5; float a;",
  " if ( uShape > 1.5 ) a = ( 1.0 - smoothstep( 0.02, 0.08, abs( q.x ) ) ) * ( 1.0 - smoothstep( 0.2, 0.5, abs( q.y ) ) );",
  " else { float d = length( q ) * 2.0; a = 1.0 - smoothstep( 0.25, 1.0, d ); if ( uShape > 0.5 ) a *= a; }",
  " a *= vA * uOpacity;",
  " if ( a < 0.01 ) discard;",
  " gl_FragColor = vec4( vR > 0.5 ? uColor2 : uColor, a );",
  "}",
].join("\n");
const WMAX = 2600;
let weather = null, wKind = null;
const WCFG = {
  snow: { n: 1800, size: 0.5, box: [130, 80, 170], fall: [0.6, -5, 0], sway: 1.4, shape: 0, op: 0.9 },
  rain: { n: 2600, size: 2.6, box: [110, 70, 150], fall: [-3, -58, 0], sway: 0, shape: 2, op: 0.5 },
  dust: { n: 900, size: 0.42, box: [130, 70, 170], fall: [-9, -1.4, -2], sway: 2.2, shape: 1, op: 0.75 },
};
function makeWeather() {
  const pos = new Float32Array(WMAX * 3), r = new Float32Array(WMAX);
  for (let i = 0; i < WMAX; i++) { pos[i * 3] = Math.random(); pos[i * 3 + 1] = Math.random(); pos[i * 3 + 2] = Math.random(); r[i] = Math.random(); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("aRnd", new THREE.BufferAttribute(r, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uSize: { value: 0.5 }, uScale: SCALE, uSway: { value: 0 },
      uBox: { value: new V3(120, 70, 150) }, uFall: { value: new V3() }, uCenter: { value: new V3() },
      uColor: { value: new THREE.Color(1, 1, 1) }, uColor2: { value: new THREE.Color(1, 1, 1) }, uOpacity: { value: 1 }, uShape: { value: 0 },
    },
    vertexShader: WV, fragmentShader: WF, transparent: true, depthWrite: false,
  });
  weather = new THREE.Points(g, m);
  weather.frustumCulled = false; weather.visible = false; weather.renderOrder = 2; weather.userData.gfxSet = true;
  scene.add(weather);
}
function setWeather(L) {
  if (!weather) return;
  L = L || CS.level || {};
  const id = L.id;
  // L3 snow, L5 rain, L2 drifting dust and leaves (hazards.js draws none of these)
  wKind = L.snow || id === "level3" ? "snow" : L.lightning || id === "level5" ? "rain" : id === "level2" ? "dust" : null;
  weather.visible = !!wKind;
  if (!wKind) return;
  const c = WCFG[wKind], u = weather.material.uniforms;
  u.uSize.value = c.size; u.uSway.value = c.sway; u.uShape.value = c.shape; u.uOpacity.value = c.op;
  u.uBox.value.fromArray(c.box); u.uFall.value.fromArray(c.fall);
  if (wKind === "snow") { u.uColor.value.set(0xffffff); u.uColor2.value.set(0xeef6ff); }
  else if (wKind === "rain") { u.uColor.value.set(0xb8c4ee); u.uColor2.value.set(0xd8dcff); }
  else { u.uColor.value.set(L.leaf || "#e0782f"); u.uColor2.value.set(L.dirt || "#b5653a").lerp(tc.set(0xffe2c8), 0.45); }
  weather.userData.n = c.n;
}

// ---------------- per frame
let last = -1, fovApplied = 0, fovSet = 0, kick = 0;
const fwd = new V3();
function frame(time) {
  if (!ready) return;
  let dt = last < 0 ? 0 : time - last;
  last = time;
  dt = Math.max(0, Math.min(0.05, dt));
  const k = K();
  // point size scale: drawing-buffer pixels per world unit at distance 1
  if (renderer) { renderer.getDrawingBufferSize(pv2); SCALE.value = pv2.y * 0.5 * camera.projectionMatrix.elements[5]; }
  if (CS.plane && CS.plane !== planeRef) setupPlane();

  if (dt > 0) {
    stepPool(sparks, dt);
    stepPool(smoke, dt);
    for (const f of flashes) {
      if (f.life <= 0) continue;
      f.life -= dt;
      if (f.life <= 0) { f.s.visible = false; continue; }
      const q = 1 - f.life / f.max;
      f.s.scale.setScalar(f.scale * (0.6 + 0.6 * q));
      f.s.material.opacity = 1 - q * q;
    }
    for (const r of rings) {
      if (r.life <= 0) continue;
      r.life -= dt;
      if (r.life <= 0) { r.m.visible = false; continue; }
      const q = 1 - r.life / r.max, e = 1 - (1 - q) * (1 - q) * (1 - q);
      r.m.scale.setScalar((0.6 + 5.4 * e) * r.size); // max radius 6× the explosion size
      r.m.material.opacity = 0.75 * (1 - q);
    }
    if (feathersLive) {
      let any = false;
      for (const f of fth) {
        if (f.life <= 0) continue;
        f.life -= dt;
        if (f.life <= 0) { dummy.scale.setScalar(0); dummy.position.set(0, -999, 0); dummy.updateMatrix(); feathersIM.setMatrixAt(f.i, dummy.matrix); continue; }
        any = true;
        const dr = Math.exp(-2.6 * dt);
        f.v.x *= dr; f.v.z *= dr;
        f.v.y = Math.max(-2.2, f.v.y * dr - 6 * dt);
        f.ph += dt * 3.2;
        f.p.x += (f.v.x + Math.sin(f.ph) * 1.6) * dt; f.p.y += f.v.y * dt; f.p.z += f.v.z * dt;
        f.rx += f.sx * dt; f.rz = Math.sin(f.ph) * 0.9; f.ry += f.sz * dt * 0.4;
        const s = f.sc * Math.min(1, f.life / 0.5);
        dummy.position.copy(f.p); dummy.rotation.set(f.rx, f.ry, f.rz); dummy.scale.setScalar(s); dummy.updateMatrix();
        feathersIM.setMatrixAt(f.i, dummy.matrix);
      }
      feathersIM.instanceMatrix.needsUpdate = true;
      feathersLive = any;
    }
    if (muzzleT > 0) { muzzleT -= dt; if (muzzleT <= 0) muzzle.visible = false; else muzzle.material.opacity = Math.min(1, muzzleT / 0.04); }
  }

  // contrails and propeller
  const rig = CS.rig, flying = rig && rig.visible && planeRef && planeRef.parent;
  if (flying && dt > 0) {
    trailClock += dt;
    const model = planeRef.parent;
    model.updateWorldMatrix(true, false);
    if (k > 0.5) {
      pushTrail(trails[0], tv.copy(tipL).applyMatrix4(model.matrixWorld));
      pushTrail(trails[1], tv.copy(tipR).applyMatrix4(model.matrixWorld));
    }
    if (prop) prop.rotation.z -= dt * 38;
  }
  if (!flying || k <= 0.5) for (const t of trails) resetTrail(t);
  // drawn only once filled from the wingtip, so no vertex is ever left at the origin
  for (const t of trails) t.m.visible = !!flying && k > 0.5 && t.filled && t.drawn;

  // turbo: camera FOV kick +8°, easing back (only with screen shake on)
  const turbo = CS.abilities && CS.abilities.turbo && CS.abilities.turbo() && CS.isPlaying && CS.isPlaying();
  const target = turbo && shakeOn() ? 8 : 0;
  if (dt > 0 || target === 0) kick += (target - kick) * (1 - Math.exp(-(target > kick ? 12 : 3) * Math.max(dt, 1 / 60)));
  if (kick < 0.01 && target === 0) kick = 0;
  if (camera.fov !== fovSet) fovApplied = 0; // resize() reset the base FOV
  if (kick !== fovApplied) {
    camera.fov += kick - fovApplied;
    fovApplied = kick;
    camera.updateProjectionMatrix();
  }
  fovSet = camera.fov;

  // weather follows the camera, centred a little ahead
  if (weather && weather.visible) {
    camera.getWorldDirection(fwd);
    const u = weather.material.uniforms;
    u.uCenter.value.copy(camera.position).addScaledVector(fwd, 45);
    u.uTime.value = time % 2000;
    weather.geometry.setDrawRange(0, Math.round((weather.userData.n || 1000) * k));
  }
}

function clearAll() {
  if (!ready) return;
  clearPool(sparks); clearPool(smoke);
  for (const f of flashes) { f.life = 0; f.s.visible = false; }
  for (const r of rings) { r.life = 0; r.m.visible = false; }
  for (const f of fth) f.life = 0.0001;
  feathersLive = true;
  muzzleT = 0; if (muzzle) muzzle.visible = false;
  for (const t of trails) resetTrail(t);
}

CS.vfx = { explode, hit, pickup, shot, frame };

CS.mods.push({
  init(ctx) {
    scene = ctx.scene; camera = ctx.camera; renderer = ctx.renderer;
    sparks = makePool(420, PF_SPARK, true);
    smoke = makePool(90, PF_SMOKE, false);
    scene.add(sparks.points, smoke.points);
    flashTex = glowTex([[0, "rgba(255,255,255,1)"], [0.2, "rgba(255,250,235,0.9)"], [0.5, "rgba(255,220,170,0.3)"], [1, "rgba(255,200,140,0)"]]);
    for (let i = 0; i < 12; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false }));
      s.visible = false; s.renderOrder = 7; s.userData.gfxSet = true;
      scene.add(s);
      flashes.push({ s, life: 0, max: 1, scale: 1 });
    }
    const rg = new THREE.RingGeometry(0.82, 1, 48).rotateX(-Math.PI / 2);
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 1.3, 1.15), transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false }));
      m.visible = false; m.renderOrder = 5; m.userData.gfxSet = true;
      scene.add(m);
      rings.push({ m, life: 0, max: 1, size: 1 });
    }
    // feathers: a slim quad, tapered at both ends
    const fg = new THREE.PlaneGeometry(0.22, 0.75, 1, 2);
    const fp = fg.attributes.position;
    for (let i = 0; i < fp.count; i++) if (Math.abs(fp.getY(i)) > 0.3) fp.setX(i, fp.getX(i) * 0.25);
    feathersIM = new THREE.InstancedMesh(fg, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), FEATHERS);
    feathersIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    dummy.scale.setScalar(0); dummy.position.set(0, -999, 0); dummy.updateMatrix();
    for (let i = 0; i < FEATHERS; i++) {
      feathersIM.setMatrixAt(i, dummy.matrix);
      feathersIM.setColorAt(i, CROW_C);
      fth.push({ i, p: new V3(), v: new V3(), life: 0, max: 1, rx: 0, ry: 0, rz: 0, sx: 0, sz: 0, ph: 0, sc: 1 });
    }
    feathersIM.frustumCulled = false; feathersIM.userData.gfxSet = true;
    scene.add(feathersIM);
    // muzzle flash, riding with the plane where shots leave it
    muzzle = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex, color: new THREE.Color(2.2, 1.7, 0.9), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false }));
    muzzle.position.set(0, -0.6, 3.5); muzzle.visible = false; muzzle.renderOrder = 7; muzzle.userData.gfxSet = true;
    ctx.rig.add(muzzle);
    trails.push(makeTrail(), makeTrail());
    makeWeather();
    setupPlane();
    // hooks: a muzzle flash on every shot, and the red edge flash drawn by the composer when it runs
    const fire = CS.fire;
    if (fire) CS.fire = function () { const r = fire.apply(this, arguments); shot(); return r; };
    const UI = CS.UI;
    if (UI && UI.hurt) {
      const domHurt = UI.hurt.bind(UI);
      UI.hurt = () => { if (!(CS.gfx && CS.gfx.hurt && CS.gfx.hurt())) domHurt(); };
    }
    ready = true;
    setWeather(CS.level);
  },
  level(L) { setWeather(L); for (const t of trails) resetTrail(t); },
  reset() { clearAll(); },
  end() { muzzleT = 0; if (muzzle) muzzle.visible = false; },
});
})();
