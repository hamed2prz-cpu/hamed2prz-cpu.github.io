import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { toon, basic, blobShadow, bake } from './mats.js';
import { ELEMENTS, CONFIG } from './config.js';

const S = (r, ws = 14, hs = 10) => new THREE.SphereGeometry(r, ws, hs);
function mesh(geo, mat, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); return m; }

function wingShape() {
  const s = new THREE.Shape();
  s.moveTo(0, 0); s.lineTo(0.36, 0.16); s.lineTo(0.46, 0.06);
  s.quadraticCurveTo(0.38, -0.02, 0.4, -0.1); s.quadraticCurveTo(0.3, -0.08, 0.28, -0.16);
  s.quadraticCurveTo(0.2, -0.1, 0.15, -0.17); s.quadraticCurveTo(0.08, -0.08, 0, -0.06); s.lineTo(0, 0);
  return new THREE.ShapeGeometry(s, 6);
}
function finShape() {
  const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(0.05, 0.16, -0.14, 0.2); s.quadraticCurveTo(-0.1, 0.08, -0.2, 0.02); s.lineTo(0, 0);
  return new THREE.ShapeGeometry(s, 5);
}

export class Dragon {
  constructor(element = 'fire', silver = false) {
    this.root = new THREE.Group();       // positioned in world; yaw only
    this.pose = new THREE.Group();       // bob / lean / squash
    this.root.add(this.pose);
    this.vis = new THREE.Group();        // procedural body (hidden when GLB is used)
    this.pose.add(this.vis);
    this.muts = {}; this.t = Math.random() * 10; this.blink = 2; this.stage = 1;
    this.mouth = 0; this.flap = 0; this.flapBoost = 0;
    this.silver = silver;
    this.build(element);
    this.shadow = blobShadow(0.42); this.root.add(this.shadow);
    if (CONFIG.DRAGON_MODEL && !silver) this.loadGLB(CONFIG.DRAGON_MODEL);
  }

  build(element) {
    const E = ELEMENTS[element] || ELEMENTS.fire;
    this.element = element;
    const skinC = this.silver ? 0xcfd8e6 : E.skin;
    this.mSkin = toon(skinC); this.mBelly = toon(this.silver ? 0xf2f5fa : E.belly);
    this.mHorn = toon(0xeed2a6); this.mDark = basic(0x1b1410); this.mWhite = basic(0xffffff);
    this.mIris = toon(this.silver ? 0x8fd0ff : 0xe39a2a, { emissive: this.silver ? 0x2a5a80 : 0x4a2400 });
    this.mWing = toon(new THREE.Color(skinC).lerp(new THREE.Color(E.accent), 0.35), { side: THREE.DoubleSide });
    this.mSpike = toon(new THREE.Color(skinC).multiplyScalar(0.75));
    this.baseSkin = new THREE.Color(skinC);
    const v = this.vis;

    // torso
    this.body = mesh(S(0.2, 18, 14), this.mSkin, 0, 0.27, 0, 1, 0.92, 1.35); v.add(this.body);
    v.add(mesh(S(0.185, 16, 12), this.mBelly, 0, 0.235, 0.06, 0.82, 0.8, 1.2));
    // chest + neck
    v.add(mesh(S(0.14, 14, 10), this.mSkin, 0, 0.36, 0.17, 1, 1.05, 1));
    // head
    this.head = new THREE.Group(); this.head.position.set(0, 0.5, 0.25); v.add(this.head);
    const h = this.head;
    h.add(mesh(S(0.17, 18, 14), this.mSkin, 0, 0, 0, 1.05, 0.95, 1));
    h.add(mesh(S(0.1, 14, 10), this.mSkin, 0, -0.035, 0.14, 1.05, 0.72, 1.1));
    h.add(mesh(S(0.08, 12, 8), this.mBelly, 0, -0.07, 0.11, 1.1, 0.5, 1.1));
    this.jaw = new THREE.Group(); this.jaw.position.set(0, -0.07, 0.06); h.add(this.jaw);
    this.jaw.add(mesh(S(0.075, 12, 8), this.mBelly, 0, -0.01, 0.08, 1.05, 0.45, 1.2));
    for (const sx of [-1, 1]) {
      h.add(mesh(S(0.012, 6, 4), this.mDark, sx * 0.035, -0.005, 0.245));
      h.add(mesh(S(0.062, 14, 10), this.mWhite, sx * 0.085, 0.03, 0.105));
      h.add(mesh(S(0.047, 14, 10), this.mIris, sx * 0.097, 0.03, 0.135));
      h.add(mesh(S(0.026, 10, 8), this.mDark, sx * 0.103, 0.03, 0.165));
      h.add(mesh(S(0.011, 6, 4), this.mWhite, sx * 0.09, 0.055, 0.175));
      const horn = mesh(new THREE.ConeGeometry(0.035, 0.13, 8), this.mHorn, sx * 0.075, 0.14, -0.06); horn.rotation.set(-0.7, 0, sx * -0.25); h.add(horn);
      const ear = mesh(new THREE.ConeGeometry(0.03, 0.1, 6), this.mSpike, sx * 0.16, 0.06, -0.06); ear.rotation.set(-0.5, 0, sx * -1.2); h.add(ear);
      (this.horns ||= []).push(horn);
    }
    this.eyelids = [-1, 1].map(sx => { const l = mesh(S(0.064, 12, 8, 0), this.mSkin, sx * 0.085, 0.03, 0.105); l.scale.set(1, 0.05, 1); h.add(l); return l; });
    // back spikes
    this.spikes = [];
    for (let i = 0; i < 6; i++) {
      const s = mesh(new THREE.ConeGeometry(0.03 - i * 0.003, 0.08, 6), this.mHorn, 0, 0.43 - i * 0.02, 0.12 - i * 0.075); s.rotation.x = -0.5; v.add(s); this.spikes.push(s);
    }
    // legs
    this.legs = [];
    for (const [x, z] of [[-0.12, 0.12], [0.12, 0.12], [-0.12, -0.13], [0.12, -0.13]]) {
      const hip = new THREE.Group(); hip.position.set(x, 0.24, z); v.add(hip);
      hip.add(mesh(new THREE.CapsuleGeometry(0.06, 0.08, 4, 10), this.mSkin, 0, -0.09, 0));
      hip.add(mesh(S(0.055, 10, 8), this.mSkin, 0, -0.2, 0.025, 1, 0.6, 1.3));
      for (const cx of [-0.025, 0, 0.025]) hip.add(mesh(S(0.012, 6, 4), this.mHorn, cx, -0.21, 0.085));
      this.legs.push(hip);
    }
    // tail
    this.tail = []; let parent = v; let r = 0.12;
    for (let i = 0; i < 8; i++) {
      const seg = new THREE.Group(); seg.position.set(0, i === 0 ? 0.26 : 0, i === 0 ? -0.24 : -0.085); parent.add(seg);
      seg.add(mesh(S(r, 10, 8), this.mSkin, 0, 0, -0.04, 1, 0.9, 1.3));
      if (i % 2 === 0 && i < 7) { const sp = mesh(new THREE.ConeGeometry(r * 0.35, r * 0.9, 5), this.mHorn, 0, r * 0.9, -0.04); sp.rotation.x = -0.6; seg.add(sp); }
      this.tail.push(seg); parent = seg; r *= 0.84;
    }
    const tip = mesh(new THREE.ConeGeometry(0.06, 0.12, 4), this.mSpike, 0, 0, -0.1, 1.4, 0.3, 1); tip.rotation.x = -Math.PI / 2; parent.add(tip);
    // wings
    this.wings = [];
    const wg = wingShape();
    for (const sx of [-1, 1]) {
      const pivot = new THREE.Group(); pivot.position.set(sx * 0.11, 0.42, 0.04); v.add(pivot);
      const w = new THREE.Mesh(wg, this.mWing); w.scale.set(sx, 1, 1); w.rotation.y = sx * 0.0; pivot.add(w);
      const bone = mesh(new THREE.CylinderGeometry(0.016, 0.024, 0.38, 6), this.mSkin, sx * 0.19, 0.075, 0); bone.rotation.z = sx * -1.15; pivot.add(bone);
      this.wings.push(pivot);
    }
    this.buildMutations(E);
    bake(this.vis, new Set([this.body, ...this.horns, ...this.eyelids, ...this.spikes]));
  }

  buildMutations(E) {
    const v = this.vis, M = this.muts = {};
    // glow spots (berries)
    M.glow = new THREE.Group(); const gm = basic(0x7ff6ff);
    [[0.12, 0.33, 0.05], [-0.12, 0.33, 0.05], [0.14, 0.3, -0.08], [-0.14, 0.3, -0.08], [0.08, 0.4, -0.12], [-0.08, 0.4, -0.12], [0.1, 0.38, 0.12], [-0.1, 0.38, 0.12]]
      .forEach(([x, y, z]) => M.glow.add(mesh(S(0.022, 8, 6), gm, x, y, z)));
    this.head.add(Object.assign(mesh(S(0.018, 8, 6), gm, 0.1, 0.12, -0.02), {})); // head spot
    M.glowHead = this.head.children[this.head.children.length - 1];
    v.add(M.glow);
    // tail fin (fish)
    M.fin = new THREE.Group();
    const fm = toon(0x3fc7c2, { side: THREE.DoubleSide });
    const f1 = new THREE.Mesh(finShape(), fm); f1.rotation.y = Math.PI / 2; f1.scale.setScalar(1.1); M.fin.add(f1);
    this.tail[5].add(M.fin);
    // shoulder spikes + bulk (meat)
    M.spikes = new THREE.Group();
    for (const sx of [-1, 1]) for (let i = 0; i < 2; i++) {
      const c = mesh(new THREE.ConeGeometry(0.028, 0.11, 6), this.mHorn, sx * (0.15 + i * 0.02), 0.39 - i * 0.03, 0.12 - i * 0.07); c.rotation.set(-0.3, 0, sx * -0.9); M.spikes.add(c);
    }
    v.add(M.spikes);
    // golden plates (honey)
    M.golden = new THREE.Group(); const gold = toon(0xf5c542, { emissive: 0x3a2600 });
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; M.golden.add(mesh(S(0.03, 8, 6), gold, Math.cos(a) * 0.16, 0.3 + Math.sin(i * 1.7) * 0.05, Math.sin(a) * 0.22, 1, 0.35, 1)); }
    v.add(M.golden);
    // smoke handled by game particles; nostril anchor
    this.nostril = new THREE.Object3D(); this.nostril.position.set(0, 0.0, 0.25); this.head.add(this.nostril);
    this.mouthAnchor = new THREE.Object3D(); this.mouthAnchor.position.set(0, -0.06, 0.26); this.head.add(this.mouthAnchor);
    this.setMutations({});
  }

  setMutations(m) {
    this.mutState = m;
    const M = this.muts;
    M.glow.visible = M.glowHead.visible = !!m.glow;
    M.fin.visible = !!m.fin;
    M.spikes.visible = !!m.spikes;
    M.golden.visible = !!m.golden;
    const bulk = m.spikes ? 1.13 : 1;
    this.body.scale.set(1 * bulk, 0.92 * bulk, 1.35);
    const c = this.baseSkin.clone(); if (m.golden) c.lerp(new THREE.Color(0xf5c542), 0.18);
    this.mSkin.color.copy(c);
    this.mSkin.emissive?.setHex(m.glow ? 0x081820 : 0x000000);
    if (this.glbMats) this.glbMats.forEach(mm => { mm.color.copy(mm.userData.base).multiply(this.tintFor(m)); });
  }

  tintFor(m) { const E = ELEMENTS[this.element]; const t = new THREE.Color(E.skin).lerp(new THREE.Color(0xffffff), 0.45); if (m.golden) t.lerp(new THREE.Color(0xffe08a), 0.4); return t; }

  setElement(el) {
    const keep = this.mutState || {};
    this.pose.remove(this.vis); this.vis = new THREE.Group(); this.pose.add(this.vis);
    this.build(el); this.setMutations(keep); this.setStage(this.stage, true);
    if (this.glb) { this.vis.visible = false; this.setMutations(keep); }
  }

  setStage(stage, instant) {
    this.stage = stage;
    const s = stage >= 2 ? 1.6 : 1;
    this.targetScale = s;
    if (instant) this.root.scale.setScalar(s);
    const hs = stage >= 2 ? 2.2 : 1; this.horns.forEach(h => h.scale.set(1, hs, 1));
    this.wings.forEach(w => w.scale.setScalar(stage >= 2 ? 1.7 : 1));
    this.spikes.forEach(sp => sp.scale.setScalar(stage >= 2 ? 1.6 : 1));
    this.head.scale.setScalar(stage >= 2 ? 0.92 : 1);
  }

  async loadGLB(url) {
    try {
      const gltf = await new GLTFLoader().loadAsync(url);
      const g = gltf.scene; const box = new THREE.Box3().setFromObject(g); const size = box.getSize(new THREE.Vector3());
      const sc = 0.62 / Math.max(size.y, 0.001); g.scale.setScalar(sc);
      box.setFromObject(g); g.position.y -= box.min.y; const c = box.getCenter(new THREE.Vector3()); g.position.x -= c.x; g.position.z -= c.z;
      this.glbMats = [];
      g.traverse(o => { if (o.isMesh) { const m = o.material; m.userData.base = m.color.clone(); this.glbMats.push(m); } });
      this.glb = g; this.pose.add(g); this.vis.visible = false;
      // keep mutation parts visible by re-parenting them under pose
      ['glow', 'spikes', 'golden'].forEach(k => this.pose.add(this.muts[k]));
      this.setMutations(this.mutState || {});
    } catch (e) { console.warn('GLB load failed, using procedural dragon', e); }
  }

  // speed: 0..1 normalized ground speed, air: in air
  update(dt, speed = 0, air = false, extra = {}) {
    this.t += dt; const t = this.t;
    const walk = Math.min(1, speed);
    const ph = t * (6 + walk * 8);
    // legs
    this.legs.forEach((l, i) => { const o = (i === 0 || i === 3) ? 0 : Math.PI; l.rotation.x = air ? (i < 2 ? -0.6 : 0.6) : Math.sin(ph + o) * 0.7 * walk; });
    // pose bob & lean
    this.pose.position.y = air ? 0 : Math.abs(Math.sin(ph)) * 0.025 * walk + Math.sin(t * 2) * 0.006;
    this.pose.rotation.x = air ? -0.15 : walk * 0.06;
    this.pose.rotation.z = Math.sin(ph * 0.5) * 0.03 * walk;
    if (this.glb) { this.glb.rotation.z = Math.sin(ph) * 0.05 * walk; this.glb.rotation.y = Math.sin(t * 1.3) * 0.04; this.glb.scale.y = this.glb.scale.x * (1 + Math.sin(t * 2.2) * 0.015); }
    // tail sway
    this.tail.forEach((s, i) => { s.rotation.y = Math.sin(t * (2 + walk * 3) - i * 0.6) * (0.12 + walk * 0.08); s.rotation.x = 0.05 + (i === 0 ? -0.15 : 0.02) + Math.sin(t * 1.5 - i * 0.4) * 0.03; });
    // wings
    this.flapBoost = Math.max(0, this.flapBoost - dt);
    const flapping = air || this.flapBoost > 0;
    const fr = flapping ? 16 : 1.6, amp = flapping ? 0.75 : 0.08;
    this.flap += dt * fr;
    this.wings.forEach((w, i) => {
      const sx = i ? 1 : -1;
      w.rotation.z = sx * (flapping ? 0.25 + Math.sin(this.flap) * amp : 0.55 + Math.sin(this.flap) * amp);
      w.rotation.y = sx * (flapping ? 0.2 : 0.95);
      w.rotation.x = flapping ? 0 : 0.25;
    });
    // head look + blink + mouth
    this.head.rotation.y = Math.sin(t * 0.7) * 0.18 * (1 - walk) + (extra.look || 0);
    this.head.rotation.x = Math.sin(t * 1.1) * 0.05 - (extra.lookUp || 0);
    this.blink -= dt; const closed = this.blink < 0.12;
    if (this.blink < 0) this.blink = 2 + Math.random() * 3;
    this.eyelids.forEach(l => { const c = closed || extra.sleep; l.scale.set(c ? 1.4 : 1, c ? 1.3 : 0.05, c ? 1.4 : 1); l.position.y = c ? 0.03 : 0.092; });
    this.mouth = Math.max(0, this.mouth - dt * 4);
    this.jaw.rotation.x = Math.min(0.6, this.mouth);
    if (this.targetScale) { const s = this.root.scale.x; this.root.scale.setScalar(s + (this.targetScale - s) * Math.min(1, dt * 1.5)); }
    this.shadow.visible = !air || true;
  }
}
