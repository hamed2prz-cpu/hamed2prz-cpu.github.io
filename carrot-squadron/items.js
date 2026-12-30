// Items: carrots (InstancedMesh), golden rings, and a sparkle burst shared by all modules.
(() => {
const THREE = window.THREE;

const CS = (window.CS = window.CS || {});
CS.mods = CS.mods || [];

// the flight line everything is laid along
CS.path = (z) => ({ x: 30 * Math.sin(z / 170) + 8 * Math.sin(z / 47), y: 28 + 12 * Math.sin(z / 110) });

const carrots = [], rings = [];
CS.items = { carrots, rings };
let body, leaf, ringGeo, ringMat, ringDone;
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), SC = new THREE.Vector3(), E = new THREE.Euler();

// sparkles
const PN = 240;
let pts, pPos, pVel, pLife, pCol, pi = 0;
CS.burst = (pos, color = 0xffc23a, n = 18, speed = 9) => {
  const c = new THREE.Color(color);
  for (let i = 0; i < n; i++) {
    const k = pi++ % PN;
    pPos[k * 3] = pos.x; pPos[k * 3 + 1] = pos.y; pPos[k * 3 + 2] = pos.z;
    const a = Math.random() * 6.28, b = Math.random() * 3.14, s = speed * (0.4 + Math.random() * 0.6);
    pVel[k * 3] = Math.cos(a) * Math.sin(b) * s; pVel[k * 3 + 1] = Math.cos(b) * s; pVel[k * 3 + 2] = Math.sin(a) * Math.sin(b) * s + 10;
    pCol[k * 3] = c.r; pCol[k * 3 + 1] = c.g; pCol[k * 3 + 2] = c.b;
    pLife[k] = 0.7 + Math.random() * 0.4;
  }
};

function setCarrot(i, t) {
  const c = carrots[i];
  const s = c.got ? 0 : 1;
  E.set(0.35, t * 2.4 + i, 0);
  Q.setFromEuler(E);
  SC.set(s, s, s);
  V.set(c.x, c.y + Math.sin(t * 2 + i) * 0.3, c.z);
  M.compose(V, Q, SC);
  body.setMatrixAt(i, M);
  leaf.setMatrixAt(i, M);
}

CS.mods.push({
  init({ scene, LEN }) {
    // carrots in short rows along the path
    const R = CS.rng(21);
    for (let z = 70; z < LEN - 60; z += 72 + R() * 30) {
      const n = 4 + Math.floor(R() * 2);
      for (let j = 0; j < n; j++) {
        const zz = z + j * 5, p = CS.path(zz);
        carrots.push({ x: p.x, y: p.y, z: zz, got: false });
      }
    }
    const bg = new THREE.ConeGeometry(0.55, 2.2, 8);
    bg.rotateX(Math.PI);
    const lg = new THREE.ConeGeometry(0.45, 1, 5);
    lg.translate(0, 1.5, 0);
    body = new THREE.InstancedMesh(bg, new THREE.MeshLambertMaterial({ color: 0xff7a1a, emissive: 0x5a2000 }), carrots.length);
    leaf = new THREE.InstancedMesh(lg, new THREE.MeshLambertMaterial({ color: 0x3fbf4a, emissive: 0x0b3a10 }), carrots.length);
    body.frustumCulled = leaf.frustumCulled = false;
    if (CS.glow) CS.glow(body.material, 0xff8a2a, 0, 1.5); // a glowing orange edge
    scene.add(body, leaf);
    CS.items.body = body; CS.items.leaf = leaf; // outline.js draws their hulls

    // golden rings, off the carrot rows
    ringGeo = new THREE.TorusGeometry(4.6, 0.45, 10, 32);
    ringMat = new THREE.MeshStandardMaterial({ color: 0xffc83a, emissive: 0x7a5200, metalness: 0.6, roughness: 0.3 });
    ringDone = new THREE.MeshStandardMaterial({ color: 0x6fe08a, emissive: 0x14602a, transparent: true, opacity: 0.6 });
    if (CS.glow) CS.glow(ringMat, 0xffc840, 0.55, 1.1);
    for (let k = 0; k < 12; k++) {
      const z = 140 + k * ((LEN - 220) / 12), p = CS.path(z);
      const mesh = new THREE.Mesh(ringGeo, ringMat);
      mesh.position.set(p.x, p.y + 1, z);
      mesh.userData.csNoOutline = true; // rings are never outlined
      scene.add(mesh);
      rings.push({ mesh, got: false });
    }

    // sparkle points
    const g = new THREE.BufferGeometry();
    pPos = new Float32Array(PN * 3).fill(-9999); pVel = new Float32Array(PN * 3); pCol = new Float32Array(PN * 3); pLife = new Float32Array(PN);
    g.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(pCol, 3));
    pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.7, vertexColors: true, transparent: true, depthWrite: false }));
    pts.frustumCulled = false;
    scene.add(pts);
  },
  reset() {
    carrots.forEach((c) => (c.got = false));
    rings.forEach((r) => { r.got = false; r.mesh.material = ringMat; r.mesh.scale.setScalar(1); });
  },
  update(dt, t) {
    const p = CS.rig.position, mg = (CS.S && CS.S.magnet) || 1;
    for (let i = 0; i < carrots.length; i++) {
      const c = carrots[i];
      if (!c.got && !c.ice && Math.abs(c.z - p.z) < 3 * mg && Math.hypot(c.x - p.x, c.y - p.y) < 3.4 * mg) {
        c.got = true;
        CS.collect("carrots", 10);
        CS.sfx("carrot");
        CS.burst(V.set(c.x, c.y, c.z), 0xff9a3a, 12, 7);
        CS.vfx && CS.vfx.pickup(V, 0);
      }
      setCarrot(i, t);
    }
    body.instanceMatrix.needsUpdate = leaf.instanceMatrix.needsUpdate = true;

    for (const r of rings) {
      const m = r.mesh;
      if (!r.got) {
        m.rotation.z = t * 0.6;
        if (Math.abs(m.position.z - p.z) < 1.6 && Math.hypot(m.position.x - p.x, m.position.y - p.y) < 4.4) {
          r.got = true;
          m.material = ringDone;
          CS.collect("rings", 50);
          CS.sfx("ring");
          CS.burst(m.position, 0xffd84a, 30, 12);
          CS.vfx && CS.vfx.pickup(m.position, 1);
        }
      } else if (m.scale.x < 1.6) m.scale.addScalar(dt * 1.5);
    }

    // sparkles
    for (let k = 0; k < PN; k++) {
      if (pLife[k] <= 0) continue;
      pLife[k] -= dt;
      pVel[k * 3 + 1] -= 9 * dt;
      pPos[k * 3] += pVel[k * 3] * dt; pPos[k * 3 + 1] += pVel[k * 3 + 1] * dt; pPos[k * 3 + 2] += pVel[k * 3 + 2] * dt;
      if (pLife[k] <= 0) pPos[k * 3 + 1] = -9999;
    }
    pts.geometry.attributes.position.needsUpdate = true;
    pts.geometry.attributes.color.needsUpdate = true;
  },
});
})();
