// Toon outlines: a black inverted hull behind the plane, the panda, crows, owls, the boss crow and the carrots.
// Each outlined mesh gets a child hull sharing its geometry (and skeleton / instance matrices), drawn back faces only,
// with the vertices pushed out along their normals. Mid and high tiers only. Purely visual.
// An inverted hull only works on a closed volume: flat or open geometry (rings, discs, planes, sprites, beams,
// strings, bolts) would show the hull's black back faces head on, so those are never outlined.
(() => {
const THREE = window.THREE;
const CS = (window.CS = window.CS || {});
CS.mods = CS.mods || [];

const hulls = []; // { m, src }
const box = new THREE.Box3(), sph = new THREE.Sphere();
let on = null, scanT = 0;
const tierOn = () => ((CS.gfx && CS.gfx.tier) || "high") !== "low";

function hullOBC(sh) {
  const u = this.userData.csOutline;
  if (!u) return;
  sh.uniforms.csOutline = u;
  sh.vertexShader = "uniform float csOutline;\n" + sh.vertexShader.replace(
    "#include <begin_vertex>",
    "vec3 transformed = vec3( position ) + normalize( normal ) * csOutline;"
  );
}
function hullMat(local) {
  const m = new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.BackSide });
  m.userData.csOutline = { value: local };
  m.userData.csTint = true; // keep hangar.js's paint hook off the hull
  m.onBeforeCompile = hullOBC;
  return m;
}

// world thickness from the object's size: 0.02 for small things up to 0.04 for the plane
function thickness(root) {
  root.updateWorldMatrix(true, true);
  box.setFromObject(root);
  if (box.isEmpty()) return 0.03;
  box.getBoundingSphere(sph);
  return Math.max(0.02, Math.min(0.04, sph.radius * 0.006));
}

// geometry that is flat or open, never a closed volume
const FLAT = /^(Ring|Circle|Plane|Shape|Lathe|Tube|Edges|Wireframe)(Buffer)?Geometry$/;
function openGeo(g) {
  if (!g || !g.attributes || !g.attributes.position || !g.attributes.normal) return true;
  if (FLAT.test(g.type || "")) return true;
  const p = g.parameters || {};
  if (p.openEnded) return true; // open cylinders and cones, like the warning beams
  if (p.thetaLength != null && p.thetaLength < Math.PI * 2 - 1e-3 && /Cylinder|Cone/.test(g.type)) return true;
  if (p.phiLength != null && p.phiLength < Math.PI * 2 - 1e-3) return true;
  if (p.thetaLength != null && /Sphere/.test(g.type) && p.thetaLength < Math.PI - 1e-3) return true;
  return false;
}
function badMat(m) {
  return !m || m.transparent || m.side === THREE.DoubleSide || m.blending !== THREE.NormalBlending
    || m.alphaTest > 0 || m.opacity < 1 || m.depthWrite === false || m.isSpriteMaterial || m.isPointsMaterial || m.isLineBasicMaterial;
}
function banned(o) {
  for (let a = o; a; a = a.parent) if (a.userData && a.userData.csNoOutline) return true;
  return false;
}
const skip = (o) => {
  if (!o.isMesh || o.isSprite || o.isPoints || o.isLine) return true;
  if (o.userData.csHull || o.userData.csOutlined) return true;
  const ms = Array.isArray(o.material) ? o.material : [o.material];
  if (!ms.length || ms.some(badMat)) return true;
  return openGeo(o.geometry) || banned(o);
};

function hull(src, T) {
  if (skip(src)) return null;
  src.userData.csOutlined = true;
  src.updateWorldMatrix(true, false);
  const sc = src.matrixWorld.getMaxScaleOnAxis() || 1;
  const mat = hullMat(T / sc);
  let h;
  if (src.isSkinnedMesh) {
    h = new THREE.SkinnedMesh(src.geometry, mat);
    h.bind(src.skeleton, src.bindMatrix);
    h.bindMode = src.bindMode;
  } else if (src.isInstancedMesh) {
    h = new THREE.InstancedMesh(src.geometry, mat, src.count);
    h.instanceMatrix = src.instanceMatrix;
  } else h = new THREE.Mesh(src.geometry, mat);
  if (src.morphTargetInfluences) h.morphTargetInfluences = src.morphTargetInfluences;
  h.userData.csHull = true;
  h.userData.gfxSet = true;
  h.castShadow = h.receiveShadow = false;
  h.frustumCulled = false;
  h.raycast = () => {};
  h.visible = !!on;
  src.add(h); // parented with an identity transform: it follows the mesh, its animation and its visibility
  hulls.push({ m: h, src });
  return h;
}
function outline(root, T) {
  if (!root || banned(root)) return;
  const t = T || thickness(root), list = [];
  root.traverse((o) => { if (o.isMesh && !o.userData.csHull) list.push(o); });
  for (const o of list) hull(o, t);
}

// a hull whose source has since become see-through, flat or banned is hidden (and stays hidden)
function hullOk(h) {
  const s = h.src;
  if (!s || !s.isMesh) return false;
  const ms = Array.isArray(s.material) ? s.material : [s.material];
  return !ms.some(badMat) && !openGeo(s.geometry) && !banned(s);
}

function scan() {
  // closed 3D meshes only: the plane, the panda, crows / owls / the boss crow, and the carrots.
  // Never rings, hazards (warning circles, beams, bolts), balloon strings, sprites or vfx.
  if (CS.plane) outline(CS.plane);
  if (CS.panda && CS.panda.obj) outline(CS.panda.obj);
  const E = CS.enemy;
  if (E && E.crows) for (const c of E.crows) {
    if (!c.o) continue;
    if (c.o.bird) outline(c.o.bird.obj);
    else if (!c.kind && c.o.g) {
      // primitive fallback crow: its body, not the balloon or its string
      c.o.g.traverse((o) => { if (o.isMesh && o !== c.o.balloon && o !== c.o.knot && o !== c.o.str && !(c.bar && o === c.bar.s)) hull(o, 0.02); });
    }
  }
  const I = CS.items;
  if (I) for (const k of ["body", "leaf"]) if (I[k] && !I[k].userData.csOutlined) hull(I[k], 0.02);
  // drop any hull that no longer fits (e.g. a ring hull left from an older build)
  for (let i = hulls.length - 1; i >= 0; i--) {
    const h = hulls[i];
    if (!hullOk(h)) { if (h.m.parent) h.m.parent.remove(h.m); h.src && (h.src.userData.csOutlined = false); hulls.splice(i, 1); }
  }
}

function setOn(v) {
  on = v;
  for (const h of hulls) h.m.visible = v;
}

CS.outline = { add: outline };
// its own frame loop, so the title screen and every game state get outlines, and a tier drop removes them at once
let last = 0, ready = false;
function tick(now) {
  requestAnimationFrame(tick);
  const dt = last ? Math.min(0.25, (now - last) / 1000) : 0;
  last = now;
  if (!ready) return;
  if ((scanT -= dt) <= 0) { scanT = 2; scan(); }
  const want = tierOn();
  if (want !== on) setOn(want);
}
requestAnimationFrame(tick);
CS.mods.push({ init() { ready = true; scanT = 0; } });
})();
