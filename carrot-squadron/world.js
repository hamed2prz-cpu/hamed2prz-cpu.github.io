// World: floating islands, clouds, sea far below and the finish gate.
(() => {
const THREE = window.THREE;

const CS = (window.CS = window.CS || {});
CS.mods = CS.mods || [];

// seeded random so the course is the same every flight
function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
CS.rng = rng;
let R = rng(7);
const rr = (a, b) => a + R() * (b - a);

const islands = (CS.islands = []);
let flags = [];
let lvl = null, L = CS.level || {}, sceneRef;
let snow = null, snowV = null, flashT = 0, boltT = 3;
const flashEl = document.getElementById("flash");
CS.flash = () => { flashT = 1; boltT = Math.max(boltT, 2); }; // hazards.js: a lightning strike flashes the sky

// merge geometries (position, normal, optional color) into one non-indexed geometry; gfx.js uses it for clouds too
function mergeGeos(list) {
  const parts = list.map((g) => (g.index ? g.toNonIndexed() : g));
  let n = 0;
  for (const g of parts) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const g of parts) {
    const c = g.attributes.position.count;
    pos.set(g.attributes.position.array, o * 3);
    if (g.attributes.normal) nor.set(g.attributes.normal.array, o * 3);
    if (g.attributes.color) col.set(g.attributes.color.array, o * 3); else col.fill(1, o * 3, (o + c) * 3);
    o += c;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  out.setAttribute("color", new THREE.BufferAttribute(col, 3));
  out.computeBoundingSphere();
  return out;
}
CS.mergeGeos = mergeGeos;
// a stable pseudo-random value from a position, so seam vertices that share a spot move together
const hash3 = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };

// grass cap: a gently domed disc plus its skirt, with per-vertex colour variation
function grassGeo(seed) {
  const cap = new THREE.RingGeometry(0.02, 1, 24, 4);
  cap.rotateX(-Math.PI / 2);
  const side = new THREE.CylinderGeometry(1, 0.96, 0.8, 24, 1, true);
  const p = cap.attributes.position;
  const cc = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), d2 = x * x + z * z;
    p.setY(i, 0.4 + 0.12 * (1 - d2));
    const v = hash3(x * 9 + seed, z * 9, seed), w = hash3(z * 7, x * 7 + seed, 3.1);
    const b = 0.86 + v * 0.26;
    cc[i * 3] = b * (0.96 + w * 0.1); cc[i * 3 + 1] = b; cc[i * 3 + 2] = b * (0.9 + v * 0.08);
  }
  cap.computeVertexNormals();
  cap.setAttribute("color", new THREE.BufferAttribute(cc, 3));
  const sp = side.attributes.position, sc = new Float32Array(sp.count * 3);
  for (let i = 0; i < sp.count; i++) { const b = sp.getY(i) > 0 ? 0.92 : 0.72; sc[i * 3] = sc[i * 3 + 1] = sc[i * 3 + 2] = b; }
  side.setAttribute("color", new THREE.BufferAttribute(sc, 3));
  return mergeGeos([cap, side]);
}
// rock underside: a jagged, faceted cone that darkens toward its tip
function rockGeo(seed) {
  const g = new THREE.ConeGeometry(1, 1, 9, 3);
  g.rotateX(Math.PI);
  const p = g.attributes.position, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const j = hash3(x * 3.1 + seed, y * 5.3, z * 3.7);
    if (y < 0.49) {
      const k = 1 + (j - 0.5) * 0.38;
      p.setX(i, x * k); p.setZ(i, z * k);
      p.setY(i, y + (hash3(z * 4.1, x * 2.3 + seed, y) - 0.5) * 0.08);
    }
    const b = 0.5 + (y + 0.5) * 0.5;
    c[i * 3] = b; c[i * 3 + 1] = b * 0.97; c[i * 3 + 2] = b * 0.95;
  }
  g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  g.computeVertexNormals();
  return g;
}

// decorations use their own random stream so island placement (R) stays exactly the same
let D = rng(4242);
const dr = (a, b) => a + D() * (b - a);
let deco = null;
const mk = (geo, m, list, colors) => {
  if (!list.length) return null;
  const im = new THREE.InstancedMesh(geo, m, list.length);
  list.forEach((mx, i) => { im.setMatrixAt(i, mx); if (colors) im.setColorAt(i, colors[i]); });
  im.instanceMatrix.needsUpdate = true;
  if (im.instanceColor) im.instanceColor.needsUpdate = true;
  im.frustumCulled = false;
  im.receiveShadow = true;
  im.userData.gfxSet = true;
  return im;
};

function island(scene, x, y, z, r) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const top = new THREE.Mesh(geo.tops[Math.floor(D() * geo.tops.length)], mat.grass); top.scale.set(r, 1, r); top.rotation.y = D() * 6.28; g.add(top);
  const dirt = new THREE.Mesh(geo.dirt, mat.dirt); dirt.scale.set(r, 1, r); dirt.position.y = -0.9; g.add(dirt);
  const h = r * rr(1.3, 2);
  const rock = new THREE.Mesh(geo.rocks[Math.floor(D() * geo.rocks.length)], mat.rock); rock.scale.set(r * 0.95, h, r * 0.95); rock.position.y = -1.6 - h / 2; rock.rotation.y = R() * 6; g.add(rock);
  top.castShadow = top.receiveShadow = dirt.receiveShadow = rock.castShadow = rock.receiveShadow = true;
  top.userData.gfxSet = dirt.userData.gfxSet = rock.userData.gfxSet = true;
  const n = Math.floor(rr(1, 4)) + (L.trees || 0);
  for (let i = 0; i < n; i++) {
    const a = R() * 6.28, d = R() * r * 0.6, s = rr(0.8, 1.5) * (L.treeScale || 1);
    const tr = new THREE.Mesh(geo.trunk, mat.trunk); tr.position.set(Math.cos(a) * d, 0.9 * s, Math.sin(a) * d); tr.scale.setScalar(s); g.add(tr);
    const lf = new THREE.Mesh(geo.leaf, R() < 0.3 ? mat.leaf2 : mat.leaf); lf.position.set(tr.position.x, 2.9 * s, tr.position.z); lf.scale.setScalar(s); g.add(lf);
    tr.castShadow = lf.castShadow = lf.receiveShadow = true;
    tr.userData.gfxSet = lf.userData.gfxSet = true;
  }
  scene.add(g);
  islands.push({ x, y, z, r, h });

  // hanging roots and vines under the grass rim
  const M4 = THREE.Matrix4, q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s3 = new THREE.Vector3();
  const nr = 3 + Math.floor(r * 0.4 + D() * 3);
  for (let i = 0; i < nr; i++) {
    const a = D() * 6.28, rad = r * dr(0.78, 0.93), len = dr(1.5, 2.2 + r * 0.25);
    v.set(x + Math.cos(a) * rad, y - 1.2, z + Math.sin(a) * rad);
    e.set(dr(-0.15, 0.15), 0, dr(-0.15, 0.15)); q.setFromEuler(e);
    const w = dr(0.8, 1.5);
    s3.set(w, len, w);
    deco.roots.push(new M4().compose(v, q, s3));
    deco.rootC.push(new THREE.Color(D() < 0.45 ? L.leaf : L.dirt).multiplyScalar(dr(0.7, 1)));
  }
  // small rocks and flowers on the grass
  const top0 = (d) => y + 0.4 + 0.12 * (1 - (d / r) * (d / r));
  const nk = Math.floor(dr(1, 3.5));
  for (let i = 0; i < nk; i++) {
    const a = D() * 6.28, d = D() * r * 0.8, sc = dr(0.6, 1.6);
    v.set(x + Math.cos(a) * d, top0(d) + 0.1 * sc, z + Math.sin(a) * d);
    e.set(D() * 3, D() * 3, D() * 3); q.setFromEuler(e); s3.set(sc, sc * 0.7, sc);
    deco.stones.push(new M4().compose(v, q, s3));
  }
  const nf = Math.floor(dr(3, 6 + r * 0.4));
  const pal = [L.leaf2, "#ffe066", "#ffffff", "#ff9fb8"];
  q.identity();
  for (let i = 0; i < nf; i++) {
    const a = D() * 6.28, d = D() * r * 0.85, sc = dr(0.7, 1.3);
    v.set(x + Math.cos(a) * d, top0(d) + 0.12, z + Math.sin(a) * d); s3.set(sc, sc, sc);
    deco.flowers.push(new M4().compose(v, q, s3));
    deco.flowerC.push(new THREE.Color(pal[Math.floor(D() * pal.length)]));
  }
}

// rebuild islands and clouds for a level; same seed so level 1 keeps its course
function buildLevel(Lv) {
  L = Lv;
  const scene = sceneRef, LEN = CS.LEN;
  if (lvl) { lvl.traverse((o) => { if (o.isInstancedMesh) o.dispose(); }); scene.remove(lvl); }
  lvl = new THREE.Group();
  scene.add(lvl);
  islands.length = 0;
  R = rng(7);
  D = rng(4242);
  deco = { roots: [], rootC: [], stones: [], flowers: [], flowerC: [] };
  for (const k of ["grass", "dirt", "rock", "leaf", "leaf2"]) mat[k].color.set(L[k]);
  mat.stone.color.set(L.rock);
  const den = L.density || 1;

  // islands: big ones beside the lane, smaller ones low in it as obstacles
  for (let z = -120; z < LEN + 340; z += rr(38, 60) / den) {
    const side = R() < 0.5 ? -1 : 1;
    island(lvl, side * rr(58, 110), rr(-10, 45), z, rr(9, 18));
    if (R() < 0.45) island(lvl, -side * rr(60, 120), rr(-20, 30), z + rr(10, 30), rr(7, 14));
    if (z > 120 && z < LEN - 80 && R() < 0.35) island(lvl, rr(-34, 34), rr(-4, 12), z + rr(0, 20), rr(4, 7));
  }

  // island decorations, one instanced mesh each for the whole level
  for (const im of [mk(geo.root, mat.root, deco.roots, deco.rootC), mk(geo.stone, mat.stone, deco.stones), mk(geo.flower, mat.flower, deco.flowers, deco.flowerC)]) if (im) lvl.add(im);

  // clouds, sky, sun and the cloud sea are drawn by gfx.js; fog distances and light strengths stay here
  if (scene.fog) { scene.fog.color.set(L.fog); scene.fog.near = L.fogNear; scene.fog.far = L.fogFar; }
  if (CS.lights) {
    CS.lights.hemi.intensity = L.light[0];
    CS.lights.sun.intensity = L.light[1];
    CS.lights.sun.color.set(L.light[2]);
  }
  snow.visible = !!L.snow && !CS.vfx; // vfx.js draws snow on the GPU
  flashT = 0; boltT = 2; CS.flashLevel = 0;
  if (flashEl) flashEl.style.opacity = "0";
}

let geo, mat;
CS.mods.push({
  init({ scene, LEN }) {
    geo = {
      tops: [grassGeo(1), grassGeo(2), grassGeo(3)],
      dirt: new THREE.CylinderGeometry(0.96, 0.85, 1.2, 18),
      rocks: [rockGeo(1), rockGeo(2), rockGeo(3)],
      trunk: new THREE.CylinderGeometry(0.18, 0.25, 1.8, 6),
      leaf: new THREE.IcosahedronGeometry(1.3, 0),
      root: new THREE.ConeGeometry(0.09, 1, 5, 1),
      stone: new THREE.DodecahedronGeometry(0.35, 0),
      flower: new THREE.IcosahedronGeometry(0.17, 0),
    };
    geo.root.rotateX(Math.PI); geo.root.translate(0, -0.5, 0);
    mat = {
      grass: new THREE.MeshLambertMaterial({ color: 0x7ccd4e, vertexColors: true }),
      dirt: new THREE.MeshLambertMaterial({ color: 0xa8774c }),
      rock: new THREE.MeshLambertMaterial({ color: 0x8c7a6b, flatShading: true, vertexColors: true }),
      trunk: new THREE.MeshLambertMaterial({ color: 0x7a4f2c }),
      leaf: new THREE.MeshLambertMaterial({ color: 0x3fae5a, flatShading: true }),
      leaf2: new THREE.MeshLambertMaterial({ color: 0xffa9c9, flatShading: true }),
      root: new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }),
      stone: new THREE.MeshLambertMaterial({ color: 0x8c7a6b, flatShading: true }),
      flower: new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true, emissive: 0x222222 }),
    };

    sceneRef = scene;

    // falling snow, wrapped around the plane (shown on snowy levels)
    const SN = 700, sp = new Float32Array(SN * 3);
    snowV = new Float32Array(SN);
    for (let i = 0; i < SN; i++) {
      sp[i * 3] = (Math.random() - 0.5) * 120; sp[i * 3 + 1] = Math.random() * 90 - 20; sp[i * 3 + 2] = Math.random() * 160 - 20;
      snowV[i] = 4 + Math.random() * 5;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.BufferAttribute(sp, 3));
    snow = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.45, transparent: true, opacity: 0.9, depthWrite: false }));
    snow.frustumCulled = false; snow.visible = false;
    scene.add(snow);

    // finish gate: two striped poles, a checkered banner and two flags
    const cv = document.createElement("canvas");
    cv.width = 256; cv.height = 32;
    const g2 = cv.getContext("2d");
    for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) { g2.fillStyle = (x + y) % 2 ? "#1d1d1f" : "#ffffff"; g2.fillRect(x * 16, y * 16, 16, 16); }
    const chk = new THREE.CanvasTexture(cv);
    chk.encoding = THREE.sRGBEncoding;
    const gate = new THREE.Group();
    gate.position.z = LEN;
    const poleM = new THREE.MeshLambertMaterial({ color: 0xff7a1a });
    for (const sx of [-52, 52]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 90, 10), poleM);
      pole.position.set(sx, 32, 0); gate.add(pole);
      const fl = new THREE.Mesh(new THREE.PlaneGeometry(10, 6), new THREE.MeshLambertMaterial({ map: chk, side: THREE.DoubleSide }));
      fl.geometry.translate(5 * Math.sign(-sx), 0, 0);
      fl.position.set(sx, 80, 0); gate.add(fl); flags.push(fl);
    }
    const banner = new THREE.Mesh(new THREE.BoxGeometry(104, 5, 0.6), new THREE.MeshLambertMaterial({ map: chk }));
    chk.wrapS = THREE.RepeatWrapping; chk.repeat.set(3, 1);
    banner.position.set(0, 74, 0); gate.add(banner);
    scene.add(gate);
    CS.gate = gate; // modes.js hides it in endless and time attack
  },
  level: buildLevel,
  reset(full) { if (full) this.end(); },
  end() { flashT = 0; CS.flashLevel = 0; if (flashEl) flashEl.style.opacity = "0"; if (CS.lights) CS.lights.hemi.intensity = L.light[0]; },
  update(dt, t) {
    flags.forEach((f, i) => (f.rotation.y = Math.sin(t * 3 + i) * 0.35));
    const p = CS.rig.position;
    if (snow.visible) {
      const a = snow.geometry.attributes.position.array;
      for (let i = 0; i < snowV.length; i++) {
        const k = i * 3;
        a[k + 1] -= snowV[i] * dt;
        a[k] += Math.sin(t + i) * dt * 1.5;
        if (a[k + 1] < p.y - 40) a[k + 1] += 90;
        if (a[k + 2] < p.z - 20) a[k + 2] += 160;
        if (a[k] < p.x - 60) a[k] += 120; else if (a[k] > p.x + 60) a[k] -= 120;
      }
      snow.geometry.attributes.position.needsUpdate = true;
    }
    if (L.lightning && CS.lights) {
      boltT -= dt;
      if (boltT <= 0) { boltT = 3 + Math.random() * 5; flashT = 1; }
      if (flashT > 0) flashT = Math.max(0, flashT - dt / 0.12); // a brief 0.12 s bump, not a white-out
      const f = flashT;
      CS.lights.hemi.intensity = L.light[0] + f * 0.15;
      CS.flashLevel = f; // gfx.js: exposure rises at most +25% with the flash
      if (flashEl) flashEl.style.opacity = "0";
    }
    for (const is of islands) {
      if (Math.abs(is.z - p.z) > is.r + 3) continue;
      const d = Math.hypot(is.x - p.x, is.z - p.z);
      if (d < is.r + 1.5 && p.y < is.y + 2.2 && p.y > is.y - is.h * 0.7) {
        if (CS.damage()) CS.toast("مراقب جزیره‌ها باش!");
        p.y = Math.min(70, is.y + 4);
      }
    }
  },
});
})();
