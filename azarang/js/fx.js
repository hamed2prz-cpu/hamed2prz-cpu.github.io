import * as THREE from 'three';
import { radialTexture } from './mats.js';

// One pooled additive point-particle system per scene (1 draw call).
export class Particles {
  constructor(max = 700, blending = THREE.AdditiveBlending) {
    this.max = max; this.n = 0;
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 3); this.size = new Float32Array(max); this.alpha = new Float32Array(max);
    this.vel = new Float32Array(max * 3); this.life = new Float32Array(max); this.maxLife = new Float32Array(max); this.grav = new Float32Array(max); this.drag = new Float32Array(max); this.grow = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo = g;
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending, uniforms: { map: { value: radialTexture() }, px: { value: 1 } },
      vertexShader: `attribute float size; attribute float alpha; attribute vec3 color; uniform float px; varying vec3 vC; varying float vA;
        void main(){ vC=color; vA=alpha; vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv; gl_PointSize=size*px*300./max(.1,-mv.z); }`,
      fragmentShader: `uniform sampler2D map; varying vec3 vC; varying float vA; void main(){ vec4 t=texture2D(map,gl_PointCoord); gl_FragColor=vec4(vC*t.rgb,t.a*vA); }`,
    });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 5;
  }
  emit(p, { vel = [0, 0, 0], spread = 0.5, color = 0xffffff, size = 0.2, life = 1, grav = 0, drag = 1, count = 1, grow = 0, jitter = 0 } = {}) {
    const c = new THREE.Color(color);
    for (let k = 0; k < count; k++) {
      let i = this.n < this.max ? this.n++ : (Math.random() * this.max) | 0;
      this.pos[i * 3] = p.x + (Math.random() - .5) * jitter; this.pos[i * 3 + 1] = p.y + (Math.random() - .5) * jitter; this.pos[i * 3 + 2] = p.z + (Math.random() - .5) * jitter;
      this.vel[i * 3] = vel[0] + (Math.random() - .5) * spread; this.vel[i * 3 + 1] = vel[1] + (Math.random() - .5) * spread; this.vel[i * 3 + 2] = vel[2] + (Math.random() - .5) * spread;
      this.col[i * 3] = c.r; this.col[i * 3 + 1] = c.g; this.col[i * 3 + 2] = c.b;
      this.size[i] = size * (0.7 + Math.random() * 0.6); this.life[i] = this.maxLife[i] = life * (0.7 + Math.random() * 0.6); this.grav[i] = grav; this.drag[i] = drag; this.grow[i] = grow; this.alpha[i] = 1;
    }
  }
  update(dt) {
    let w = 0;
    for (let i = 0; i < this.n; i++) {
      const l = this.life[i] - dt; if (l <= 0) continue;
      const d = Math.pow(this.drag[i], dt * 60);
      const vx = this.vel[i * 3] * d, vy = this.vel[i * 3 + 1] * d - this.grav[i] * dt, vz = this.vel[i * 3 + 2] * d;
      if (w !== i) { this.maxLife[w] = this.maxLife[i]; this.grav[w] = this.grav[i]; this.drag[w] = this.drag[i]; this.grow[w] = this.grow[i]; for (let k = 0; k < 3; k++) { this.col[w * 3 + k] = this.col[i * 3 + k]; } }
      this.pos[w * 3] = this.pos[i * 3] + vx * dt; this.pos[w * 3 + 1] = this.pos[i * 3 + 1] + vy * dt; this.pos[w * 3 + 2] = this.pos[i * 3 + 2] + vz * dt;
      this.vel[w * 3] = vx; this.vel[w * 3 + 1] = vy; this.vel[w * 3 + 2] = vz;
      this.life[w] = l; this.size[w] = this.size[i] * (1 + this.grow[i] * dt); const f = l / this.maxLife[w]; this.alpha[w] = Math.min(1, f * 2.5);
      w++;
    }
    this.n = w;
    this.geo.setDrawRange(0, w);
    for (const k of ['position', 'color', 'size', 'alpha']) this.geo.attributes[k].needsUpdate = true;
  }
}
