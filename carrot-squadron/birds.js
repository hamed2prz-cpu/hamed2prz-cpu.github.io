// Animated CC0 bird models (Carve Alderwing Birds): crow and owl.
// game.js parses each GLB once and hands it to CS.birds.set; foes then clone it per instance
// with SkeletonUtils, each with its own mixer. make() returns null when a model is missing,
// so callers fall back to their primitive bodies.
(() => {
const THREE = window.THREE;
const CS = (window.CS = window.CS || {});
const src = {}, list = [];
const tmp = new THREE.Vector3();
const RANGE = 250;

function play(b, name, fade) {
  const a = b.acts[name] || b.acts.Fly;
  if (!a || a === b.cur) return;
  a.reset();
  a.setLoop(THREE.LoopRepeat, Infinity);
  a.enabled = true;
  a.setEffectiveWeight(1);
  a.play();
  if (b.cur) { if (fade) a.crossFadeFrom(b.cur, fade, false); else b.cur.stop(); }
  b.cur = a;
}
const nextGlide = () => 3 + Math.random() * 6;

CS.birds = {
  set(kind, gltf) {
    if (!gltf || !gltf.scene) return;
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    gltf.scene.traverse((o) => { if (o.isMesh) o.material = mat; });
    src[kind] = { scene: gltf.scene, clips: gltf.animations || [] };
  },
  has: (kind) => !!(src[kind] && THREE.SkeletonUtils),
  // a new bird of `kind`, scaled, facing +z in its own space; host is the top group in the scene
  make(kind, scale, host) {
    const s = src[kind];
    if (!s || !THREE.SkeletonUtils) return null;
    let obj;
    try { obj = THREE.SkeletonUtils.clone(s.scene); } catch (e) { console.warn("bird clone failed", e); return null; }
    obj.scale.setScalar(scale);
    obj.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
    const mixer = new THREE.AnimationMixer(obj), acts = {};
    for (const n of ["Fly", "Glide", "TakeOff"]) {
      const c = THREE.AnimationClip.findByName(s.clips, n);
      if (c) acts[n] = mixer.clipAction(c);
    }
    const b = { obj, mixer, acts, host, cur: null, falling: false, glideIn: nextGlide(), glideT: 0, head: obj.getObjectByName("Head") || obj };
    CS.birds.fly(b);
    list.push(b);
    return b;
  },
  // back to flying, at a random point in the flap so the flock is out of sync
  fly(b) {
    if (!b) return;
    b.falling = false; b.glideT = 0; b.glideIn = nextGlide();
    if (b.cur) { b.cur.stop(); b.cur = null; }
    play(b, "Fly", 0);
    const a = b.acts.Fly;
    if (a) { a.timeScale = 0.9 + Math.random() * 0.25; a.time = Math.random() * a.getClip().duration; }
    b.mixer.update(0);
  },
  // knocked out: flail with TakeOff while the body spins down
  fall(b) {
    if (!b || b.falling) return;
    b.falling = true;
    play(b, b.acts.TakeOff ? "TakeOff" : "Fly", 0.15);
    if (b.cur) b.cur.timeScale = 1.6;
  },
  update(dt, at) {
    for (const b of list) {
      if (!b.host || !b.host.visible) continue;
      if (at && tmp.copy(b.host.position).distanceToSquared(at) > RANGE * RANGE) continue;
      if (!b.falling) {
        if (b.glideT > 0) {
          b.glideT -= dt;
          if (b.glideT <= 0) { play(b, "Fly", 0.4); b.glideIn = nextGlide(); }
        } else if ((b.glideIn -= dt) <= 0 && b.acts.Glide) {
          play(b, "Glide", 0.4); b.glideT = 0.8 + Math.random() * 1.4;
        }
      }
      b.mixer.update(dt);
    }
  },
};
})();
