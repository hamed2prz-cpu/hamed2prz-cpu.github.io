import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toon, basic, lambert, tileTexture, radialTexture, bake } from './mats.js';
import { CONFIG } from './config.js';

// ---------- deterministic noise ----------
let seed = 7;
export const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
function vnoise(x, z) { const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi; const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  return THREE.MathUtils.lerp(THREE.MathUtils.lerp(hash(xi, zi), hash(xi + 1, zi), u), THREE.MathUtils.lerp(hash(xi, zi + 1), hash(xi + 1, zi + 1), u), v); }
export const riverZ = x => -26 + Math.sin(x / 17) * 6;
export function groundH(x, z) {
  let h = (vnoise(x * 0.05, z * 0.05) - 0.5) * 3 + (vnoise(x * 0.15, z * 0.15) - 0.5) * 0.8;
  const flat = (cx, cz, r) => { const d = Math.hypot(x - cx, z - cz); return THREE.MathUtils.smoothstep(d, r, r + 6); };
  h *= flat(CONFIG.TEMPLE.x, CONFIG.TEMPLE.z, 9) * flat(CONFIG.NEST.x, CONFIG.NEST.z, 4) * flat(CONFIG.ARENA.x, CONFIG.ARENA.z, CONFIG.ARENA.r - 3);
  const dr = Math.abs(z - riverZ(x)); h -= (1 - THREE.MathUtils.smoothstep(dr, 2.5, 6)) * 1.3;
  // slope for the log in the arena
  const dl = Math.hypot(x - CONFIG.LOG.x, z - CONFIG.LOG.z); h += (1 - THREE.MathUtils.smoothstep(dl, 2, 9)) * 1.6;
  const r = Math.hypot(x, z); h += THREE.MathUtils.smoothstep(r, 80, 110) * 6;
  return h;
}

export const colliders = []; // {x,z,r}
const clearings = () => [[CONFIG.TEMPLE.x, CONFIG.TEMPLE.z, 13], [CONFIG.NEST.x, CONFIG.NEST.z, 6], [CONFIG.ARENA.x, CONFIG.ARENA.z, CONFIG.ARENA.r + 2], [0, 0, 6], [0, 36, 5], [0, 46, 5]];
const inClear = (x, z, pad = 0) => clearings().some(([cx, cz, r]) => Math.hypot(x - cx, z - cz) < r + pad) || Math.abs(z - riverZ(x)) < 5 + pad;

function canvasTex(draw, w = 128, h = 128) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

export function buildForest(scene) {
  seed = 7; colliders.length = 0;
  scene.background = new THREE.Color(0x748f7e);
  scene.fog = new THREE.FogExp2(0x748f7e, 0.027);
  const hemi = new THREE.HemisphereLight(0xdfeccf, 0x2a3a22, 1.25); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffe2a8, 1.6); sun.position.set(-30, 60, 20); scene.add(sun);

  // ground
  const gg = new THREE.PlaneGeometry(230, 230, 110, 110); gg.rotateX(-Math.PI / 2);
  const pos = gg.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), y = groundH(x, z); pos.setY(i, y);
    const n = vnoise(x * 0.2, z * 0.2);
    c.setHSL(0.24 + n * 0.06, 0.38, 0.2 + n * 0.12);
    const dr = Math.abs(z - riverZ(x)); if (dr < 5) c.lerp(new THREE.Color(0x4a4a3a), 1 - dr / 5);
    const dt = Math.hypot(x - CONFIG.TEMPLE.x, z - CONFIG.TEMPLE.z); if (dt < 12) c.lerp(new THREE.Color(0x7a7d64), (1 - dt / 12) * 0.6);
    const da = Math.hypot(x - CONFIG.ARENA.x, z - CONFIG.ARENA.z); if (da < CONFIG.ARENA.r) c.lerp(new THREE.Color(0x5a5650), (1 - da / CONFIG.ARENA.r) * 0.5);
    col.set([c.r, c.g, c.b], i * 3);
  }
  gg.setAttribute('color', new THREE.BufferAttribute(col, 3)); gg.computeVertexNormals();
  const ground = new THREE.Mesh(gg, new THREE.MeshLambertMaterial({ vertexColors: true })); scene.add(ground);

  // river
  const rg = new THREE.PlaneGeometry(240, 7, 120, 1); rg.rotateX(-Math.PI / 2);
  const rp = rg.attributes.position; for (let i = 0; i < rp.count; i++) { const x = rp.getX(i); rp.setZ(i, rp.getZ(i) + riverZ(x)); rp.setY(i, -0.75); }
  const waterMat = new THREE.ShaderMaterial({ transparent: true, fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { t: { value: 0 } }]),
    vertexShader: `varying vec2 vUv;
#include <fog_pars_vertex>
void main(){ vUv=uv; vec4 mvPosition=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mvPosition;
#include <fog_vertex>
}`,
    fragmentShader: `uniform float t; varying vec2 vUv;
#include <fog_pars_fragment>
void main(){ float w=sin(vUv.x*300.-t*2.)*.5+.5; float w2=sin(vUv.x*120.+vUv.y*20.+t*1.3)*.5+.5; vec3 c=mix(vec3(.18,.42,.45),vec3(.55,.8,.78),w*w2*.6+ (1.-abs(vUv.y-.5)*2.)*.15);
gl_FragColor=vec4(c,.82);
#include <fog_fragment>
}` });
  const river = new THREE.Mesh(rg, waterMat); scene.add(river);

  // ---- giant trees (instanced) ----
  const treeSpots = [];
  for (let i = 0; i < 400 && treeSpots.length < 70; i++) {
    const a = rnd() * Math.PI * 2, r = 12 + Math.sqrt(rnd()) * 88; const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (inClear(x, z, 3)) continue; if (treeSpots.some(t => Math.hypot(t.x - x, t.z - z) < t.s * 2.2 + 5)) continue;
    treeSpots.push({ x, z, s: 1.2 + rnd() * 1.8 });
  }
  // arena ring trees (Gorsa crashes into these)
  for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2 + 0.3; treeSpots.push({ x: CONFIG.ARENA.x + Math.cos(a) * (CONFIG.ARENA.r + 3), z: CONFIG.ARENA.z + Math.sin(a) * (CONFIG.ARENA.r + 3), s: 2 + rnd(), arena: true }); }
  const hiveTree = { x: CONFIG.HIVE.x - 3.2, z: CONFIG.HIVE.z + 1, s: 2.4 }; treeSpots.push(hiveTree);
  const trunkG = new THREE.CylinderGeometry(0.55, 1, 1, 9, 4, true); { const p = trunkG.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); const a = Math.atan2(p.getZ(i), p.getX(i)); const k = 1 + Math.sin(a * 3 + y * 4) * 0.08; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } trunkG.computeVertexNormals(); }
  trunkG.translate(0, 0.5, 0);
  const flareG = new THREE.ConeGeometry(1.7, 1, 9, 1, true); flareG.translate(0, 0.5, 0);
  const canopyG = new THREE.IcosahedronGeometry(1, 1);
  const barkTex = canvasTex((g, w, h) => { g.fillStyle = '#4a3a2c'; g.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { g.strokeStyle = `rgba(${20 + rnd() * 30},${20 + rnd() * 20},10,.6)`; g.lineWidth = 2 + rnd() * 4; const x = rnd() * w; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 10, h * .3, x - 10, h * .6, x + rnd() * 8, h); g.stroke(); } for (let i = 0; i < 25; i++) { g.fillStyle = `rgba(90,130,60,${.3 + rnd() * .4})`; g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 4 + rnd() * 12, 3 + rnd() * 8, 0, 0, 7); g.fill(); } });
  barkTex.wrapS = barkTex.wrapT = THREE.RepeatWrapping; barkTex.repeat.set(2, 4);
  const trunkM = new THREE.MeshLambertMaterial({ map: barkTex });
  const canopyM = new THREE.MeshLambertMaterial({ color: 0x3f5f36, flatShading: true });
  const trunks = new THREE.InstancedMesh(trunkG, trunkM, treeSpots.length);
  const flares = new THREE.InstancedMesh(flareG, trunkM, treeSpots.length);
  const canopies = new THREE.InstancedMesh(canopyG, canopyM, treeSpots.length * 3);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  treeSpots.forEach((t, i) => {
    const y = groundH(t.x, t.z) - 0.3, H = 26 + t.s * 7;
    m4.compose(v.set(t.x, y, t.z), q.setFromEuler(e.set(0, rnd() * 6, 0)), sc.set(t.s, H, t.s)); trunks.setMatrixAt(i, m4);
    m4.compose(v.set(t.x, y, t.z), q, sc.set(t.s * 1.3, 2.2 + t.s, t.s * 1.3)); flares.setMatrixAt(i, m4);
    for (let k = 0; k < 3; k++) { m4.compose(v.set(t.x + (rnd() - 0.5) * 8, y + H * (0.72 + k * 0.12), t.z + (rnd() - 0.5) * 8), q.setFromEuler(e.set(rnd(), rnd() * 6, 0)), sc.set(7 + rnd() * 6, 3 + rnd() * 2, 7 + rnd() * 6)); canopies.setMatrixAt(i * 3 + k, m4); }
    colliders.push({ x: t.x, z: t.z, r: t.s * 1.05 + 0.3, tree: true, arena: !!t.arena });
  });
  scene.add(trunks, flares, canopies);

  // ---- roots (half tori around trunks) ----
  const rootG = new THREE.TorusGeometry(1, 0.22, 5, 10, Math.PI);
  const roots = new THREE.InstancedMesh(rootG, trunkM, treeSpots.length * 3);
  treeSpots.forEach((t, i) => { for (let k = 0; k < 3; k++) { const a = rnd() * Math.PI * 2, d = t.s * 1.4; m4.compose(v.set(t.x + Math.cos(a) * d, groundH(t.x, t.z) - 0.2, t.z + Math.sin(a) * d), q.setFromEuler(e.set(0, -a + Math.PI / 2, 0)), sc.set(t.s * 0.85, t.s * 0.6, t.s * 0.8)); roots.setMatrixAt(i * 3 + k, m4); } });
  scene.add(roots);

  // ---- ferns + grass (alpha-tested crossed planes) ----
  const fernTex = canvasTex((g, w, h) => { g.clearRect(0, 0, w, h); for (let f = 0; f < 7; f++) { const a = -1.2 + f * 0.4; g.strokeStyle = '#2f5a2a'; g.lineWidth = 2; const x0 = w / 2, y0 = h; const x1 = x0 + Math.sin(a) * w * 0.48, y1 = h - Math.cos(a) * h * 0.95; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(x0 + Math.sin(a) * w * .2, h * .4, x1, y1); g.stroke(); for (let k = 1; k < 12; k++) { const tt = k / 12; const px = x0 + (x1 - x0) * tt, py = y0 + (y1 - y0) * tt; g.fillStyle = `hsl(${95 + f * 3},45%,${28 + tt * 18}%)`; g.beginPath(); g.ellipse(px, py, 7 * (1 - tt * .6), 2.5, a + 1.2, 0, 7); g.ellipse(px, py, 7 * (1 - tt * .6), 2.5, a - 1.2 + Math.PI, 0, 7); g.fill(); } } });
  const cross = (w, h) => { const a = new THREE.PlaneGeometry(w, h); a.translate(0, h / 2, 0); const b = a.clone().rotateY(Math.PI / 2); return mergeGeometries([a, b]); };
  const fernM = new THREE.MeshLambertMaterial({ map: fernTex, alphaTest: 0.5, side: THREE.DoubleSide });
  const ferns = new THREE.InstancedMesh(cross(1.6, 1.2), fernM, 420); let n = 0;
  for (let i = 0; i < 2000 && n < 420; i++) { const x = (rnd() - 0.5) * 190, z = (rnd() - 0.5) * 190; if (Math.hypot(x, z) > 90 || inClear(x, z, -1)) continue; const s = 0.7 + rnd() * 1.1; m4.compose(v.set(x, groundH(x, z) - 0.05, z), q.setFromEuler(e.set(0, rnd() * 6, 0)), sc.set(s, s, s)); ferns.setMatrixAt(n++, m4); }
  ferns.count = n; scene.add(ferns);
  const grassTex = canvasTex((g, w, h) => { for (let i = 0; i < 26; i++) { const x = rnd() * w; g.strokeStyle = `hsl(${85 + rnd() * 25},45%,${30 + rnd() * 20}%)`; g.lineWidth = 3; g.beginPath(); g.moveTo(x, h); g.quadraticCurveTo(x + (rnd() - .5) * 20, h * .5, x + (rnd() - .5) * 30, h * (0.1 + rnd() * .4)); g.stroke(); } }, 64, 64);
  const grass = new THREE.InstancedMesh(cross(0.9, 0.5), new THREE.MeshLambertMaterial({ map: grassTex, alphaTest: 0.5, side: THREE.DoubleSide }), 900); n = 0;
  for (let i = 0; i < 3000 && n < 900; i++) { const x = (rnd() - 0.5) * 180, z = (rnd() - 0.5) * 180; if (Math.hypot(x, z) > 90 || Math.abs(z - riverZ(x)) < 3.5) continue; m4.compose(v.set(x, groundH(x, z) - 0.03, z), q.setFromEuler(e.set(0, rnd() * 6, 0)), sc.setScalar(0.8 + rnd() * 0.8)); grass.setMatrixAt(n++, m4); }
  grass.count = n; scene.add(grass);

  // ---- glowing mushrooms ----
  const stemG = new THREE.CylinderGeometry(0.05, 0.08, 0.35, 6); stemG.translate(0, 0.175, 0);
  const capG = new THREE.SphereGeometry(0.22, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2); capG.scale(1, 0.6, 1); capG.translate(0, 0.33, 0);
  const NM = 170; const stems = new THREE.InstancedMesh(stemG, lambert(0xe8e0c8), NM); const caps = new THREE.InstancedMesh(capG, new THREE.MeshBasicMaterial({ color: 0xffffff }), NM); n = 0;
  const glowCols = [0x4fe3d6, 0x6ad1ff, 0x9a7dff, 0x58f0a0];
  for (let i = 0; i < 2000 && n < NM; i++) {
    const t = treeSpots[(rnd() * treeSpots.length) | 0]; const a = rnd() * 6.28, d = t.s * (1.3 + rnd() * 2);
    const x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d; if (Math.hypot(x, z) > 90) continue;
    const s = 0.5 + rnd() * 1.4; m4.compose(v.set(x, groundH(x, z) - 0.02, z), q.setFromEuler(e.set((rnd() - .5) * .3, 0, (rnd() - .5) * .3)), sc.setScalar(s));
    stems.setMatrixAt(n, m4); caps.setMatrixAt(n, m4); caps.setColorAt(n, new THREE.Color(glowCols[(rnd() * 4) | 0])); n++;
  }
  stems.count = caps.count = n; scene.add(stems, caps);

  // ---- rocks ----
  const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: 0x6d7465, flatShading: true }), 50); n = 0;
  for (let i = 0; i < 400 && n < 50; i++) { const x = (rnd() - 0.5) * 170, z = (rnd() - 0.5) * 170; if (Math.hypot(x, z) > 88 || inClear(x, z, 4)) continue; const s = 0.4 + rnd() * 1.4; m4.compose(v.set(x, groundH(x, z) - s * 0.3, z), q.setFromEuler(e.set(rnd(), rnd(), rnd())), sc.set(s * 1.3, s * 0.8, s)); rocks.setMatrixAt(n++, m4); if (s > 1) colliders.push({ x, z, r: s * 1.1 }); }
  rocks.count = n; scene.add(rocks);

  // ---- temple ruins (exterior) ----
  scene.add(buildRuins());

  // ---- god rays ----
  const rayGeo = []; for (let i = 0; i < 9; i++) { const g = new THREE.CylinderGeometry(1.2, 4.5, 40, 8, 1, true); g.translate(0, 20, 0); g.rotateZ(0.35); const x = (rnd() - .5) * 120, z = (rnd() - .5) * 120; g.translate(x, groundH(x, z), z); rayGeo.push(g); }
  const rayTex = canvasTex((g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,240,190,0)'); gr.addColorStop(0.5, 'rgba(255,240,190,0.5)'); gr.addColorStop(1, 'rgba(255,240,190,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }, 4, 64);
  const rays = new THREE.Mesh(mergeGeometries(rayGeo), new THREE.MeshBasicMaterial({ map: rayTex, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  scene.add(rays);

  // ---- mist wall ----
  const mistMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform float t; varying vec2 vUv;
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      void main(){ vec2 p=vec2(vUv.x*60.,vUv.y*6.); float f=n(p+vec2(t*.3,t*.1))*.6+n(p*2.3-vec2(t*.2,0.))*.4; float a=smoothstep(1.,.0,vUv.y)*(.55+f*.45);
      gl_FragColor=vec4(mix(vec3(.62,.66,.66),vec3(.85,.87,.86),f),a*.92); }` });
  const mist = new THREE.Mesh(new THREE.CylinderGeometry(95, 95, 30, 72, 1, true), mistMat); mist.position.y = 10; scene.add(mist);

  // ---- fireflies (points, shader animated) ----
  const FN = 320, fp = new Float32Array(FN * 3), fs = new Float32Array(FN);
  for (let i = 0; i < FN; i++) { const x = (rnd() - .5) * 170, z = (rnd() - .5) * 170; fp.set([x, groundH(x, z) + 0.5 + rnd() * 4, z], i * 3); fs[i] = rnd() * 10; }
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(fp, 3)); fg.setAttribute('seed', new THREE.BufferAttribute(fs, 1));
  const ffMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, map: { value: radialTexture('rgba(255,255,200,1)', 'rgba(180,255,150,0)') }, px: { value: 1 } },
    vertexShader: `attribute float seed; uniform float t; uniform float px; varying float vA; void main(){ vec3 p=position+vec3(sin(t*.5+seed)*1.5,sin(t*.8+seed*2.)*.6,cos(t*.4+seed)*1.5);
      vec4 mv=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv; vA=(.5+.5*sin(t*2.+seed*5.))*smoothstep(60.,8.,-mv.z); gl_PointSize=px*120./-mv.z; }`,
    fragmentShader: `uniform sampler2D map; varying float vA; void main(){ vec4 c=texture2D(map,gl_PointCoord); gl_FragColor=vec4(c.rgb*vec3(.9,1.,.6),c.a*vA); }` });
  const fireflies = new THREE.Points(fg, ffMat); fireflies.frustumCulled = false; scene.add(fireflies);

  // ---- butterflies (CPU animated, few) ----
  const bfTex = canvasTex((g, w, h) => { g.fillStyle = '#7ff0ff'; g.beginPath(); g.ellipse(w * .3, h * .4, w * .28, h * .3, -0.4, 0, 7); g.ellipse(w * .32, h * .72, w * .18, h * .2, 0.4, 0, 7); g.fill(); g.fillStyle = '#e9fff9'; g.beginPath(); g.arc(w * .28, h * .38, 5, 0, 7); g.fill(); }, 64, 64);
  const bfG = new THREE.PlaneGeometry(0.25, 0.25); bfG.translate(0.125, 0, 0);
  const bfM = new THREE.MeshBasicMaterial({ map: bfTex, transparent: true, side: THREE.DoubleSide, depthWrite: false });
  const BN = 24; const bfl = new THREE.InstancedMesh(bfG, bfM, BN * 2); const bfData = [];
  for (let i = 0; i < BN; i++) { const x = (rnd() - .5) * 120, z = (rnd() - .5) * 120; bfData.push({ x, z, y: groundH(x, z) + 1 + rnd() * 2, s: rnd() * 10 }); }
  scene.add(bfl);

  // ---- nest ----
  const nest = buildNest(); nest.position.set(CONFIG.NEST.x, groundH(CONFIG.NEST.x, CONFIG.NEST.z), CONFIG.NEST.z); scene.add(nest);

  // ---- boss arena props ----
  const hive = buildHive(); hive.position.set(CONFIG.HIVE.x, groundH(CONFIG.HIVE.x, CONFIG.HIVE.z) + 6.5, CONFIG.HIVE.z); scene.add(hive);
  const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 6, 7), trunkM); branch.rotation.z = Math.PI / 2 - 0.1; branch.position.set(CONFIG.HIVE.x - 1.2, hive.position.y + 2.2, CONFIG.HIVE.z + 0.4); scene.add(branch);
  const log = new THREE.Group(); const lm = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 6, 10), trunkM); lm.rotation.z = Math.PI / 2; log.add(lm);
  const wedge = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.8, 0.6), toon(0x8b6b4a)); wedge.position.set(0, -0.6, -1.0); log.add(wedge);
  log.position.set(CONFIG.LOG.x, groundH(CONFIG.LOG.x, CONFIG.LOG.z) + 0.9, CONFIG.LOG.z); log.rotation.y = Math.atan2(CONFIG.LOG_END.x - CONFIG.LOG.x, CONFIG.LOG_END.z - CONFIG.LOG.z) + Math.PI / 2; scene.add(log);
  colliders.push({ x: CONFIG.LOG.x, z: CONFIG.LOG.z, r: 1.6, log: true });

  return { ground, river, waterMat, mistMat, ffMat, fireflies, bfl, bfData, nest, hive, log, wedge, sun, hemi, rays,
    update(t, camPos) {
      waterMat.uniforms.t.value = t; mistMat.uniforms.t.value = t; ffMat.uniforms.t.value = t;
      bfData.forEach((b, i) => { const x = b.x + Math.sin(t * 0.3 + b.s) * 4, z = b.z + Math.cos(t * 0.25 + b.s) * 4, y = b.y + Math.sin(t * 1.2 + b.s) * 0.5; const f = Math.sin(t * 14 + b.s) * 1.1; const yaw = t * 0.3 + b.s;
        m4.compose(v.set(x, y, z), q.setFromEuler(e.set(0, yaw, f)), sc.set(1, 1, 1)); bfl.setMatrixAt(i * 2, m4);
        m4.compose(v.set(x, y, z), q.setFromEuler(e.set(0, yaw + Math.PI, -f)), sc.set(1, 1, 1)); bfl.setMatrixAt(i * 2 + 1, m4); });
      bfl.instanceMatrix.needsUpdate = true;
    } };
}

function buildRuins() {
  const g = new THREE.Group(); const T = CONFIG.TEMPLE;
  const tile = tileTexture(); const tileM = new THREE.MeshLambertMaterial({ map: tile });
  const stoneM = new THREE.MeshLambertMaterial({ color: 0xb9ae90 });
  const domeM = new THREE.MeshLambertMaterial({ color: 0x2aa3a0 });
  const stone = [], tiles = [];
  const plat = new THREE.BoxGeometry(14, 0.8, 10); plat.translate(T.x, groundH(T.x, T.z) + 0.2, T.z + 2); stone.push(plat);
  const step = new THREE.BoxGeometry(6, 0.4, 1.5); step.translate(T.x, groundH(T.x, T.z) - 0.05, T.z - 3.5); stone.push(step);
  // pillars
  [[-6, -2, 6], [6, -2, 4.2], [-6, 6, 2.5], [6, 6, 6], [-3, -2.5, 3], [3, -2.5, 6]].forEach(([x, z, h]) => {
    const p = new THREE.CylinderGeometry(0.55, 0.65, h, 10); p.translate(T.x + x, groundH(T.x, T.z) + 0.6 + h / 2, T.z + z); stone.push(p);
    const cap = new THREE.BoxGeometry(1.5, 0.5, 1.5); if (h > 4) { cap.translate(T.x + x, groundH(T.x, T.z) + 0.6 + h + 0.25, T.z + z); stone.push(cap); }
    colliders.push({ x: T.x + x, z: T.z + z, r: 0.8 });
  });
  // tiled arch wall at back
  const wall = new THREE.BoxGeometry(10, 6, 1); wall.translate(T.x, groundH(T.x, T.z) + 3.6, T.z + 7); tiles.push(wall);
  colliders.push({ x: T.x - 3, z: T.z + 7, r: 2.2 }, { x: T.x + 3, z: T.z + 7, r: 2.2 });
  const arch = new THREE.TorusGeometry(2.2, 0.45, 6, 14, Math.PI); arch.translate(T.x, groundH(T.x, T.z) + 4.3, T.z - 2); tiles.push(arch);
  // broken dome
  const dome = new THREE.SphereGeometry(4.2, 16, 10, 0, Math.PI * 1.45, 0, Math.PI / 2); dome.translate(T.x, groundH(T.x, T.z) + 6.6, T.z + 4.5);
  const domeMesh = new THREE.Mesh(dome, domeM); domeM.side = THREE.DoubleSide; g.add(domeMesh);
  // scattered tile blocks
  for (let i = 0; i < 12; i++) { const b = new THREE.BoxGeometry(0.8 + rnd(), 0.5 + rnd() * 0.6, 0.8 + rnd()); b.rotateY(rnd() * 3); b.rotateZ((rnd() - .5) * 0.6); const a = rnd() * 6.28, d = 8 + rnd() * 6; b.translate(T.x + Math.cos(a) * d, groundH(T.x + Math.cos(a) * d, T.z + Math.sin(a) * d) + 0.2, T.z + Math.sin(a) * d); (i % 2 ? tiles : stone).push(b); }
  // nest-side small arch ruin + a ruin by the arena path
  const a2 = new THREE.TorusGeometry(1.4, 0.35, 6, 12, Math.PI); a2.translate(0, groundH(0, 40) + 0.1, 40); tiles.push(a2);
  g.add(new THREE.Mesh(mergeGeometries(stone), stoneM), new THREE.Mesh(mergeGeometries(tiles.map(x => x.index ? x.toNonIndexed() : x)), tileM));
  return g;
}

function buildNest() {
  const g = new THREE.Group();
  const twigM = toon(0x7a5634), mossM = toon(0x5f8a3e);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.35, 8, 20), twigM); ring.rotation.x = Math.PI / 2; ring.position.y = 0.25; ring.scale.z = 0.8; g.add(ring);
  const tw = []; for (let i = 0; i < 26; i++) { const c = new THREE.CylinderGeometry(0.035, 0.035, 1.1, 4); c.rotateZ(Math.PI / 2); c.rotateY(i / 26 * Math.PI * 2 + rnd() * 0.4); c.rotateX((rnd() - .5) * 0.5); c.translate(Math.cos(i / 26 * 6.28) * 1.15, 0.3 + rnd() * 0.25, Math.sin(i / 26 * 6.28) * 1.15); tw.push(c); }
  g.add(new THREE.Mesh(mergeGeometries(tw), twigM));
  const bed = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 0.9, 0.25, 16), mossM); bed.position.y = 0.12; g.add(bed);
  g.userData.slots = []; for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; g.userData.slots.push(new THREE.Vector3(Math.cos(a) * 1.2, 0.6, Math.sin(a) * 1.2)); }
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTexture('rgba(255,220,150,.5)', 'rgba(255,200,120,0)'), blending: THREE.AdditiveBlending, depthWrite: false })); glow.scale.setScalar(4); glow.position.y = 0.6; g.add(glow);
  return g;
}

function buildHive() {
  const g = new THREE.Group(); const hm = toon(0xd9a441, { emissive: 0x2a1500 }), dm = toon(0x6b4a1a);
  for (let i = 0; i < 5; i++) { const r = 0.9 - Math.abs(i - 1.5) * 0.18; const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), i % 2 ? hm : toon(0xc8902e)); m.scale.y = 0.45; m.position.y = -i * 0.38; g.add(m); }
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.15, 8), basic(0x1a0d00)); hole.position.set(0, -0.8, 0.82); g.add(hole);
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 5), dm); rope.position.y = 1.1; g.add(rope); g.userData.rope = rope;
  return g;
}

// ---------- food & shiny item meshes ----------
export function foodMesh(type) {
  const g = new THREE.Group();
  if (type === 'berry') { const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(0.6, 1), lambert(0x2f5a33, { flatShading: true })); bush.scale.set(1, 0.7, 1); bush.position.y = 0.35; g.add(bush);
    const bm = basic(0x8a7dff); for (let i = 0; i < 7; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), bm); const a = i * 0.9; b.position.set(Math.cos(a) * 0.45, 0.45 + Math.sin(i * 2) * 0.15, Math.sin(a) * 0.45); g.add(b); } g.userData.tint = bm; }
  else if (type === 'fish') { const f = new THREE.Group(); const m = toon(0xcfe3ee, { emissive: 0x18242b }); const b = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), m); b.scale.set(0.55, 0.8, 1.6); f.add(b); const t = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.16, 4), m); t.rotation.x = Math.PI / 2; t.position.z = -0.3; t.scale.x = 0.25; f.add(t); f.rotation.z = Math.PI / 2; f.position.y = 0.12; g.add(f); g.userData.tint = m; }
  else if (type === 'meat') { const m = toon(0xb3423a); const c = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), m); c.scale.set(1.2, 0.8, 1); c.position.y = 0.18; g.add(c); const bone = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.5, 6), toon(0xf1e8d6)); bone.rotation.z = Math.PI / 2; bone.position.y = 0.18; g.add(bone); g.userData.tint = m; }
  else if (type === 'mushroom') { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.35, 7), toon(0xf1e4c8)); st.position.y = 0.17; g.add(st); const cm = toon(0xd8361e, { emissive: 0x501000 }); const cap = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 6, 0, 6.3, 0, Math.PI / 2), cm); cap.position.y = 0.33; cap.scale.y = 0.7; g.add(cap); for (let i = 0; i < 5; i++) { const d = new THREE.Mesh(new THREE.SphereGeometry(0.035, 5, 4), basic(0xffc04a)); const a = i * 1.3; d.position.set(Math.cos(a) * 0.15, 0.45, Math.sin(a) * 0.15); g.add(d); } g.userData.tint = cm; }
  else if (type === 'honey') { const m = toon(0xf2b631, { emissive: 0x3a2200 }); const h = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.14, 6), m); h.position.y = 0.1; g.add(h); const h2 = h.clone(); h2.position.set(0.22, 0.12, 0.12); h2.scale.setScalar(0.7); g.add(h2); g.userData.tint = m; }
  return bake(g);
}

export const SHINY_TYPES = [
  { k: 'tile', fa: 'تکه‌کاشی فیروزه‌ای' }, { k: 'coin', fa: 'سکه‌ی کهن' }, { k: 'crystal', fa: 'کریستال' }, { k: 'feather', fa: 'پر درخشان' }, { k: 'pearl', fa: 'مروارید رود' },
];
export function shinyMesh(k) {
  const g = new THREE.Group(); let m;
  if (k === 'tile') { m = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.06, 0.3), new THREE.MeshLambertMaterial({ map: tileTexture() })); }
  else if (k === 'coin') { m = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.04, 12), toon(0xf5c542, { emissive: 0x4a3000 })); m.rotation.x = Math.PI / 2; }
  else if (k === 'crystal') { m = new THREE.Mesh(new THREE.OctahedronGeometry(0.16), toon(0xa8f0ff, { emissive: 0x2a5a70 })); m.scale.y = 1.6; }
  else if (k === 'feather') { m = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.4, 4), toon(0xff8fbf, { emissive: 0x401030 })); m.rotation.z = 0.5; }
  else { m = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), toon(0xf4f0ff, { emissive: 0x404050 })); }
  m.position.y = 0.25; g.add(m);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTexture('rgba(255,250,210,.9)', 'rgba(255,250,210,0)'), blending: THREE.AdditiveBlending, depthWrite: false })); sp.scale.setScalar(0.9); sp.position.y = 0.25; g.add(sp);
  g.userData.spin = m; return g;
}

// ---------- egg temple (interior) ----------
export function buildEggTemple(scene) {
  scene.background = new THREE.Color(0x0c1416); scene.fog = new THREE.Fog(0x0c1416, 8, 26);
  scene.add(new THREE.HemisphereLight(0x8fb4c8, 0x201510, 0.55));
  const moon = new THREE.SpotLight(0xbfd8ff, 60, 30, 0.45, 0.6); moon.position.set(1, 14, -1); moon.target.position.set(0, 0, 0); scene.add(moon, moon.target);
  const tile = tileTexture().clone(); tile.needsUpdate = true; tile.repeat.set(6, 6);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(10, 40), new THREE.MeshLambertMaterial({ map: tile, color: 0x9aa9a6 })); floor.rotation.x = -Math.PI / 2; scene.add(floor);
  const wt = tileTexture().clone(); wt.needsUpdate = true; wt.repeat.set(12, 3);
  const walls = new THREE.Mesh(new THREE.CylinderGeometry(10, 10, 9, 40, 1, true), new THREE.MeshLambertMaterial({ map: wt, side: THREE.BackSide, color: 0x8a9a98 })); walls.position.y = 4.5; scene.add(walls);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2 - 0.25), new THREE.MeshLambertMaterial({ color: 0x1f6d70, side: THREE.BackSide })); dome.position.y = 9; scene.add(dome);
  const pm = new THREE.MeshLambertMaterial({ color: 0xa79f86 }); const pillars = [];
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; const h = i % 3 === 0 ? 3 + i * 0.3 : 9; const p = new THREE.CylinderGeometry(0.45, 0.55, h, 10); p.translate(Math.cos(a) * 8, h / 2, Math.sin(a) * 8); pillars.push(p); }
  scene.add(new THREE.Mesh(mergeGeometries(pillars), pm));
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 0.8, 8), pm); ped.position.y = 0.4; scene.add(ped);
  const moonShaft = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.4, 14, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xbfd8ff, transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  moonShaft.position.y = 7; scene.add(moonShaft);
  // egg
  const eggG = new THREE.LatheGeometry(Array.from({ length: 16 }, (_, i) => { const t = i / 15; return new THREE.Vector2(Math.sin(t * Math.PI) * 0.55 * (1 - t * 0.18), t * 1.45); }), 28);
  const eggTex = canvasTex((g, w, h) => { g.fillStyle = '#e4d9bf'; g.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(${120 + rnd() * 60},${70 + rnd() * 40},${40},${.35 + rnd() * .4})`; g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 2 + rnd() * 7, 2 + rnd() * 5, rnd() * 3, 0, 7); g.fill(); } }, 256, 256);
  const crackTex = canvasTex((g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 4; for (let k = 0; k < 6; k++) { let x = rnd() * w, y = h * (.3 + rnd() * .4); g.beginPath(); g.moveTo(x, y); for (let s = 0; s < 8; s++) { x += (rnd() - .5) * 40; y += (rnd() - .5) * 50; g.lineTo(x, y); } g.stroke(); } }, 256, 256);
  const eggMat = new THREE.MeshToonMaterial({ map: eggTex, emissive: 0xffaa55, emissiveMap: crackTex, emissiveIntensity: 0 });
  const egg = new THREE.Mesh(eggG, eggMat); egg.position.y = 0.8; const eggPivot = new THREE.Group(); eggPivot.add(egg); scene.add(eggPivot);
  const eggLight = new THREE.PointLight(0xffaa66, 0, 6); eggLight.position.y = 1.6; scene.add(eggLight);
  // heat sources
  const srcs = {};
  const place = (k, obj, a, col) => { obj.position.set(Math.cos(a) * 3.2, 0, Math.sin(a) * 3.2); scene.add(obj); const L = new THREE.PointLight(col, 4, 5); L.position.copy(obj.position).setY(1); scene.add(L); srcs[k] = { obj, light: L, col }; };
  { const g = new THREE.Group(); const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 0), toon(0x3a2a24, { emissive: 0xff4a10, emissiveIntensity: 0.6 })); r.position.y = 0.45; r.scale.y = 0.8; g.add(r); place('fire', g, Math.PI * 0.75, 0xff6a2a); }
  { const g = new THREE.Group(); const ring = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.15, 6, 14), pm); ring.rotation.x = Math.PI / 2; ring.position.y = 0.12; g.add(ring); const w = new THREE.Mesh(new THREE.CircleGeometry(0.55, 16), basic(0xbfe6ff)); w.rotation.x = -Math.PI / 2; w.position.y = 0.15; g.add(w); place('ice', g, Math.PI * 0.25, 0x9fd8ff); }
  { const g = new THREE.Group(); const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.4), toon(0x9a7aff, { emissive: 0x6a3aff, emissiveIntensity: 0.6 })); c.scale.y = 1.8; c.position.y = 0.75; g.add(c); const c2 = c.clone(); c2.scale.set(0.5, 1, 0.5); c2.position.set(0.35, 0.45, 0.1); c2.rotation.z = -0.5; g.add(c2); place('lightning', g, -Math.PI * 0.25, 0xb08aff); }
  { const g = new THREE.Group(); const r = new THREE.Mesh(new THREE.TorusKnotGeometry(0.35, 0.12, 40, 6, 2, 3), toon(0x5a4028)); r.position.y = 0.5; g.add(r); const mo = new THREE.Mesh(new THREE.IcosahedronGeometry(0.4, 1), toon(0x6fbf4a, { emissive: 0x1a4a10 })); mo.position.y = 0.25; mo.scale.y = 0.5; g.add(mo); place('nature', g, -Math.PI * 0.75, 0x8aff6a); }
  // rain through the hole
  const RN = 260, rp = new Float32Array(RN * 3); for (let i = 0; i < RN; i++) rp.set([(rnd() - .5) * 4, rnd() * 14, (rnd() - .5) * 4], i * 3);
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  const rain = new THREE.Points(rg, new THREE.PointsMaterial({ color: 0xbfd8ff, size: 0.05, transparent: true, opacity: 0.6 })); scene.add(rain);
  return { egg, eggPivot, eggMat, eggLight, srcs, rain, update(dt) { const p = rg.attributes.position; for (let i = 0; i < RN; i++) { let y = p.getY(i) - dt * 12; if (y < 0) y += 14; p.setY(i, y); } p.needsUpdate = true; } };
}

// ---------- memory flashback scene ----------
export function buildMemoryScene(scene) {
  scene.background = new THREE.Color(0x1a2440); scene.fog = new THREE.Fog(0x2a3560, 20, 120);
  scene.add(new THREE.HemisphereLight(0xc8d8ff, 0x302040, 1.2));
  const d = new THREE.DirectionalLight(0xffffff, 1); d.position.set(10, 20, 10); scene.add(d);
  const cm = new THREE.MeshLambertMaterial({ color: 0xc9cfe6, transparent: true, opacity: 0.85 }); const cl = [];
  for (let i = 0; i < 40; i++) { const g = new THREE.IcosahedronGeometry(3 + rnd() * 5, 1); g.scale(1.8, 0.6, 1.2); g.translate((rnd() - .5) * 120, -20 - rnd() * 80 + (rnd() - .5) * 10, (rnd() - .5) * 120); cl.push(g); }
  scene.add(new THREE.Mesh(mergeGeometries(cl), cm));
  const SN = 400, sp = new Float32Array(SN * 3); for (let i = 0; i < SN; i++) sp.set([(rnd() - .5) * 200, (rnd() - .5) * 200, (rnd() - .5) * 200], i * 3);
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.6, fog: false })));
}
