import * as THREE from 'three';
import { toon, basic, blobShadow, radialTexture, bake } from './mats.js';

const S = (r, w = 10, h = 8) => new THREE.SphereGeometry(r, w, h);
function mesh(geo, mat, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); return m; }

// Generic stylized quadruped (wolf / boar / Gorsa). Size ~1 at scale 1, faces +Z.
export function quadruped(kind) {
  const root = new THREE.Group(), pose = new THREE.Group(); root.add(pose);
  const P = {
    wolf: { body: 0x23283a, belly: 0x3a4258, eye: 0x9ff0ff, len: 1, h: 0.62 },
    boar: { body: 0x6b4a33, belly: 0x9a7556, eye: 0x1a0d05, len: 0.9, h: 0.5 },
    gorsa: { body: 0x55585e, belly: 0x86888c, eye: 0xdff6ff, len: 1.05, h: 0.62 },
  }[kind];
  const mb = toon(P.body), ml = toon(P.belly), me = basic(P.eye), md = basic(0x111111);
  const body = mesh(S(0.32, 14, 10), mb, 0, P.h, 0, 0.85, 0.8, 1.55 * P.len); pose.add(body);
  pose.add(mesh(S(0.28, 12, 8), ml, 0, P.h - 0.06, 0.05, 0.75, 0.65, 1.3 * P.len));
  // chest ruff
  pose.add(mesh(S(0.3, 12, 8), mb, 0, P.h + 0.06, 0.32, 0.95, 0.95, 0.9));
  const head = new THREE.Group(); head.position.set(0, P.h + 0.18, 0.58 * P.len); pose.add(head);
  head.add(mesh(S(0.2, 12, 10), mb, 0, 0, 0, 1, 0.9, 1.05));
  const snoutLen = kind === 'boar' ? 0.22 : 0.28;
  head.add(mesh(new THREE.CylinderGeometry(0.07, 0.12, snoutLen, 8).rotateX(Math.PI / 2), kind === 'boar' ? toon(0x8a6a55) : mb, 0, -0.05, 0.22));
  head.add(mesh(S(0.05, 8, 6), md, 0, -0.03, 0.22 + snoutLen / 2));
  for (const sx of [-1, 1]) {
    head.add(mesh(S(0.04, 8, 6), me, sx * 0.1, 0.05, 0.15));
    if (kind !== 'boar') { const ear = mesh(new THREE.ConeGeometry(0.07, 0.2, 5), mb, sx * 0.11, 0.2, -0.04); ear.rotation.z = sx * -0.25; head.add(ear); }
    else { const ear = mesh(new THREE.ConeGeometry(0.05, 0.1, 4), mb, sx * 0.13, 0.13, -0.04); ear.rotation.z = sx * -0.9; head.add(ear);
      const tusk = mesh(new THREE.ConeGeometry(0.02, 0.12, 5), toon(0xf2ead8), sx * 0.08, -0.08, 0.33); tusk.rotation.x = -2.2; head.add(tusk); }
  }
  const legs = [];
  const legLen = kind === 'boar' ? 0.32 : 0.45;
  for (const [x, z] of [[-0.17, 0.32], [0.17, 0.32], [-0.17, -0.32], [0.17, -0.32]]) {
    const hip = new THREE.Group(); hip.position.set(x, P.h - 0.08, z * P.len); pose.add(hip);
    hip.add(mesh(new THREE.CapsuleGeometry(0.07, legLen, 3, 8), mb, 0, -legLen / 2 - 0.05, 0));
    legs.push(hip);
  }
  const tail = new THREE.Group(); tail.position.set(0, P.h + 0.08, -0.48 * P.len); pose.add(tail);
  if (kind === 'boar') tail.add(mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.15, 4), mb, 0, -0.05, -0.05));
  else { const tm = mesh(new THREE.ConeGeometry(0.11, 0.55, 7), mb, 0, 0, -0.25); tm.rotation.x = -Math.PI / 2 - 0.4; tail.add(tm); }
  // extra: spines (boar), smoky mane (wolf), chains (gorsa)
  if (kind === 'boar') { const sm = toon(0x3a281c); for (let i = 0; i < 9; i++) { const c = mesh(new THREE.ConeGeometry(0.035, 0.2, 4), sm, (i % 3 - 1) * 0.08, P.h + 0.25, 0.25 - i * 0.07); c.rotation.x = -0.4; pose.add(c); } }
  if (kind !== 'boar') { for (let i = 0; i < 7; i++) { const c = mesh(new THREE.ConeGeometry(0.09, 0.3, 5), mb, (i % 2 ? 1 : -1) * 0.05, P.h + 0.25, 0.35 - i * 0.1); c.rotation.x = -1.0; pose.add(c); } }
  if (kind === 'gorsa') {
    const cm = toon(0x3b3530);
    for (let i = 0; i < 10; i++) { const l = mesh(new THREE.TorusGeometry(0.05, 0.016, 5, 8), cm, Math.sin(i * 0.8) * 0.25, P.h + 0.12 - i * 0.04, 0.45 - i * 0.02); l.rotation.set(i % 2 ? Math.PI / 2 : 0, 0.3 * i, 0); pose.add(l); }
    pose.add(mesh(new THREE.TorusGeometry(0.27, 0.03, 5, 16), cm, 0, P.h + 0.14, 0.44, 1, 1, 1));
  }
  bake(pose);
  const shadow = blobShadow(kind === 'boar' ? 0.5 : 0.6); root.add(shadow);
  return { root, pose, head, legs, tail, body, t: Math.random() * 9,
    animate(dt, speed) {
      this.t += dt; const ph = this.t * (4 + speed * 9);
      this.legs.forEach((l, i) => l.rotation.x = Math.sin(ph + ((i === 0 || i === 3) ? 0 : Math.PI)) * 0.6 * Math.min(1, speed));
      this.pose.position.y = Math.abs(Math.sin(ph)) * 0.04 * Math.min(1, speed);
      this.tail.rotation.y = Math.sin(this.t * 3) * 0.3; this.tail.rotation.x = speed > 0.6 ? -0.3 : 0.2;
      this.head.rotation.x = Math.sin(this.t * 1.3) * 0.05;
    } };
}

export function snake() {
  const root = new THREE.Group(); const segs = [];
  const m = toon(0x4a5a2a), mb = toon(0x8a7a3a), me = basic(0xffe14a);
  let parent = root;
  for (let i = 0; i < 9; i++) { const g = new THREE.Group(); g.position.set(0, i === 0 ? 0.25 : 0, i === 0 ? 0 : -0.16); parent.add(g); g.add(mesh(S(0.11 - i * 0.008, 8, 6), i % 3 === 1 ? mb : m, 0, 0, 0, 1, 0.9, 1.4)); segs.push(g); parent = g; }
  const head = segs[0];
  head.add(mesh(S(0.13, 10, 8), m, 0, 0.02, 0.12, 1.1, 0.7, 1.3));
  for (const sx of [-1, 1]) head.add(mesh(S(0.025, 6, 4), me, sx * 0.08, 0.07, 0.2));
  // root-bark collar
  const bark = toon(0x4b3524); for (let i = 0; i < 4; i++) { const c = mesh(new THREE.ConeGeometry(0.03, 0.14, 4), bark, (i - 1.5) * 0.05, 0.12, 0.02); c.rotation.x = -0.6; head.add(c); }
  return { root, segs, t: Math.random() * 5, animate(dt, k) { this.t += dt; this.segs.forEach((s, i) => { s.rotation.y = Math.sin(this.t * 5 - i * 0.8) * 0.35 * k; s.rotation.x = i === 0 ? -0.5 * k : 0.12 * k; }); } };
}

// Pichak: cream fox spirit with blue flame tail tip
export function fox() {
  const root = new THREE.Group(), pose = new THREE.Group(); root.add(pose);
  const m = toon(0xf6ead2, { emissive: 0x2a2418 }), mi = toon(0xfff8ea, { emissive: 0x302a20 }), md = basic(0x2a1a10), mp = toon(0xe9b8a0);
  pose.add(mesh(S(0.16, 14, 10), m, 0, 0.32, 0, 0.8, 0.8, 1.4));
  pose.add(mesh(S(0.12, 12, 8), mi, 0, 0.3, 0.12, 0.85, 0.9, 0.9));
  const head = new THREE.Group(); head.position.set(0, 0.5, 0.2); pose.add(head);
  head.add(mesh(S(0.13, 14, 10), m, 0, 0, 0, 1.05, 0.95, 1));
  head.add(mesh(new THREE.ConeGeometry(0.07, 0.17, 10).rotateX(Math.PI / 2), mi, 0, -0.04, 0.15));
  head.add(mesh(S(0.022, 6, 4), md, 0, -0.035, 0.235));
  for (const sx of [-1, 1]) {
    const ear = mesh(new THREE.ConeGeometry(0.06, 0.18, 6), m, sx * 0.08, 0.15, -0.02); ear.rotation.z = sx * -0.25; head.add(ear);
    head.add(mesh(new THREE.ConeGeometry(0.035, 0.1, 6), mp, sx * 0.08, 0.14, 0.005));
    head.add(mesh(S(0.026, 8, 6), md, sx * 0.06, 0.03, 0.1));
    head.add(mesh(S(0.008, 4, 3), basic(0xffffff), sx * 0.055, 0.045, 0.122));
  }
  const legs = [];
  for (const [x, z] of [[-0.07, 0.1], [0.07, 0.1], [-0.07, -0.1], [0.07, -0.1]]) { const h = new THREE.Group(); h.position.set(x, 0.26, z); h.add(mesh(new THREE.CapsuleGeometry(0.03, 0.18, 3, 6), m, 0, -0.13, 0)); pose.add(h); legs.push(h); }
  const tail = new THREE.Group(); tail.position.set(0, 0.36, -0.2); pose.add(tail);
  const tm = mesh(S(0.11, 10, 8), mi, 0, 0.12, -0.22, 0.8, 0.8, 2.2); tm.rotation.x = 0.7; tail.add(tm);
  const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTexture('rgba(150,220,255,1)', 'rgba(60,140,255,0)'), color: 0x9fdcff, blending: THREE.AdditiveBlending, depthWrite: false }));
  flame.position.set(0, 0.34, -0.43); flame.scale.setScalar(0.32); tail.add(flame);
  const aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTexture('rgba(255,245,220,0.45)', 'rgba(255,245,220,0)'), blending: THREE.AdditiveBlending, depthWrite: false }));
  aura.scale.setScalar(1.3); aura.position.y = 0.35; pose.add(aura); bake(pose);
  return { root, pose, head, legs, tail, flame, t: 0,
    animate(dt, speed) { this.t += dt; const ph = this.t * (5 + speed * 8);
      this.legs.forEach((l, i) => l.rotation.x = Math.sin(ph + ((i === 0 || i === 3) ? 0 : Math.PI)) * 0.7 * Math.min(1, speed));
      this.pose.position.y = 0.12 + Math.sin(this.t * 2.2) * 0.05;
      this.tail.rotation.y = Math.sin(this.t * 2.5) * 0.4; this.flame.scale.setScalar(0.28 + Math.sin(this.t * 13) * 0.04);
      this.head.rotation.z = Math.sin(this.t * 0.9) * 0.12; } };
}

export function fishMesh() {
  const g = new THREE.Group(); const m = toon(0xcfe3ee, { emissive: 0x1a2a33 });
  g.add(mesh(S(0.12, 10, 8), m, 0, 0, 0, 0.55, 0.8, 1.6));
  const t = mesh(new THREE.ConeGeometry(0.09, 0.14, 4), m, 0, 0, -0.24, 0.25, 1, 1); t.rotation.x = Math.PI / 2; g.add(t);
  g.add(mesh(S(0.018, 5, 4), basic(0x111111), 0.05, 0.03, 0.12));
  return g;
}
