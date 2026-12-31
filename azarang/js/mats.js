import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

let grad = null;
export function gradientMap() {
  if (grad) return grad;
  const d = new Uint8Array([70, 70, 70, 255, 150, 150, 150, 255, 215, 215, 215, 255, 255, 255, 255, 255]);
  grad = new THREE.DataTexture(d, 4, 1, THREE.RGBAFormat);
  grad.minFilter = grad.magFilter = THREE.NearestFilter; grad.needsUpdate = true;
  return grad;
}
export const toon = (color, opts = {}) => new THREE.MeshToonMaterial(Object.assign({ color, gradientMap: gradientMap() }, opts));
export const basic = (color, opts = {}) => new THREE.MeshBasicMaterial(Object.assign({ color }, opts));
export const lambert = (color, opts = {}) => new THREE.MeshLambertMaterial(Object.assign({ color }, opts));

// Persian turquoise tile texture (8-point stars)
let tileTex = null;
export function tileTexture() {
  if (tileTex) return tileTex;
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#1f6f78'; g.fillRect(0, 0, 256, 256);
  const star = (cx, cy, r, col) => {
    g.fillStyle = col; g.beginPath();
    for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8; const rr = i % 2 ? r * 0.62 : r; g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
    g.closePath(); g.fill();
  };
  for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
    const cx = 64 + x * 128, cy = 64 + y * 128;
    star(cx, cy, 52, '#e9dcc0'); star(cx, cy, 40, '#2bb3b1'); star(cx, cy, 20, '#0f3d63');
    g.fillStyle = '#d6a64a'; g.beginPath(); g.arc(cx, cy, 6, 0, 7); g.fill();
  }
  g.strokeStyle = '#0b2c3a'; g.lineWidth = 4; g.strokeRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(10,40,50,.5)'; g.lineWidth = 2; g.beginPath(); g.moveTo(128, 0); g.lineTo(128, 256); g.moveTo(0, 128); g.lineTo(256, 128); g.stroke();
  // wear
  for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${60 + Math.random() * 40},${80 + Math.random() * 40},60,${Math.random() * 0.25})`; g.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 10, 2 + Math.random() * 6); }
  tileTex = new THREE.CanvasTexture(c); tileTex.wrapS = tileTex.wrapT = THREE.RepeatWrapping; tileTex.colorSpace = THREE.SRGBColorSpace;
  return tileTex;
}

export function radialTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)', size = 64) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d');
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2); gr.addColorStop(0, inner); gr.addColorStop(1, outer);
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c); return t;
}

// Blob shadow (shared)
let shadowMat = null;
export function blobShadow(r = 0.5) {
  if (!shadowMat) shadowMat = new THREE.MeshBasicMaterial({ map: radialTexture('rgba(0,0,0,0.55)', 'rgba(0,0,0,0)'), transparent: true, depthWrite: false });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), shadowMat); m.rotation.x = -Math.PI / 2; m.position.y = 0.03; m.renderOrder = 1;
  return m;
}

// Merge sibling meshes that share a material (keeps groups, so animation hierarchy survives). Cuts draw calls.
export function bake(root, exclude = new Set()) {
  const groups = []; root.traverse(o => { if (!o.isMesh) groups.push(o); });
  for (const g of groups) {
    const byMat = new Map();
    for (const ch of g.children) if (ch.isMesh && !ch.isInstancedMesh && !exclude.has(ch) && ch.children.length === 0) { if (!byMat.has(ch.material)) byMat.set(ch.material, []); byMat.get(ch.material).push(ch); }
    for (const [mat, list] of byMat) {
      if (list.length < 2) continue;
      const geos = list.map(m => { m.updateMatrix(); let geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); geo.applyMatrix4(m.matrix);
        for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
        if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
        return geo; });
      const merged = mergeGeometries(geos); if (!merged) continue;
      const idx = g.children.indexOf(list[0]);
      list.forEach(m => g.remove(m));
      const mm = new THREE.Mesh(merged, mat); g.add(mm);
      // keep the merged mesh at the first original's slot (order matters for berry bushes)
      g.children.splice(g.children.indexOf(mm), 1); g.children.splice(Math.min(idx, g.children.length), 0, mm);
    }
  }
  return root;
}
