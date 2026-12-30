// Graphics: quality tier, sky, sun, lights and shadows, puffy clouds, the cloud sea, height fog and per-level grading.
// Loaded after world.js and before game.js. Purely visual: no gameplay, hitbox or balance changes.
(() => {
const THREE = window.THREE;
const CS = (window.CS = window.CS || {});
CS.mods = CS.mods || [];
const V3 = THREE.Vector3;
const deg = THREE.MathUtils.degToRad;

// ---------------- per-level look (stylized, tuned to each level's palette)
// elev/az: sun in degrees (az 0 = straight ahead, +z); turb/ray/mie/g: THREE.Sky; mix: how much of the level's own
// gradient is laid over the physical sky; gain: sky brightness; exp: tone-mapping exposure; tint/sat: colour grade
const LOOK = {
  level1: { elev: 58, az: 200, turb: 2, ray: 1.1, mie: 0.003, g: 0.8, mix: 0.45, gain: 0.75, horizon: 0.12, exp: 1.0,
    tint: [1.0, 1.0, 0.98], sat: 1.08, hemiSky: "#c4e6ff", hemiGround: "#8fbf6a", rim: "#fff6e0", rimI: 0.55, glare: "#fff4d6", glareA: 0.55 },
  level2: { elev: 7, az: -28, turb: 8, ray: 2.6, mie: 0.008, g: 0.86, mix: 0.4, gain: 0.9, horizon: 0.1, exp: 1.05,
    tint: [1.06, 0.98, 0.92], sat: 1.1, hemiSky: "#ffc2a0", hemiGround: "#a0604a", rim: "#ffb070", rimI: 0.85, glare: "#ffb070", glareA: 0.6, glareS: 0.6, bloomK: 0.55, bloomT: 1.05 },
  level3: { elev: 16, az: 25, turb: 1.4, ray: 0.6, mie: 0.002, g: 0.75, mix: 0.55, gain: 0.8, horizon: 0.15, exp: 0.95,
    tint: [0.95, 1.0, 1.06], sat: 0.9, hemiSky: "#e6f4ff", hemiGround: "#a9bccb", rim: "#dff0ff", rimI: 0.6, glare: "#eaf6ff", glareA: 0.32, glareS: 0.6, bloomK: 0.6, bloomT: 1.05 },
  level4: { elev: 14, az: 30, turb: 12, ray: 0.4, mie: 0.01, g: 0.9, mix: 0.7, gain: 0.6, horizon: 0.3, exp: 1.0,
    tint: [0.94, 1.03, 1.0], sat: 0.94, hemiSky: "#7fb8a6", hemiGround: "#2f4a3a", rim: "#bff5e0", rimI: 0.5, glare: "#d8ffe8", glareA: 0.25 },
  level5: { night: true, elev: 40, az: 160, horizon: 0.2, exp: 1.1,
    tint: [0.96, 0.92, 1.08], sat: 1.05, hemiSky: "#5a4a9a", hemiGround: "#1a1430", rim: "#b9a8ff", rimI: 0.9 },
};
const lookOf = (L) => LOOK[(L && L.id) || "level1"] || LOOK.level1;

// ---------------- colour grade: a tint and saturation applied before tone mapping, on every tone-mapped material
const GRADE = { tint: { value: new THREE.Color(1, 1, 1) }, sat: { value: 1 } };
function gradeHook(sh) {
  if (sh.fragmentShader.indexOf("#include <tonemapping_fragment>") < 0) return;
  sh.uniforms.csTint = GRADE.tint;
  sh.uniforms.csSat = GRADE.sat;
  sh.fragmentShader = "uniform vec3 csTint;\nuniform float csSat;\n" + sh.fragmentShader.replace(
    "#include <tonemapping_fragment>",
    "gl_FragColor.rgb *= csTint;\n{ float csL = dot( gl_FragColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ); gl_FragColor.rgb = max( mix( vec3( csL ), gl_FragColor.rgb, csSat ), 0.0 ); }\n#include <tonemapping_fragment>"
  );
}
// wrap every material's onBeforeCompile (including ones other modules set, like the plane paint) so the grade always runs
Object.defineProperty(THREE.Material.prototype, "onBeforeCompile", {
  configurable: true,
  get() {
    let w = this._csObcW;
    if (!w) {
      const self = this;
      w = function (sh, r) { if (self._csObc) self._csObc.call(self, sh, r); gradeHook(sh); };
      w.toString = () => "csg|" + (self._csObc ? String(self._csObc) : "");
      Object.defineProperty(this, "_csObcW", { value: w, writable: true, configurable: true });
    }
    return w;
  },
  set(f) { Object.defineProperty(this, "_csObc", { value: f, writable: true, configurable: true }); },
});

// ---------------- height-aware fog: thinner up high, thicker toward the cloud floor
const SC = THREE.ShaderChunk;
SC.fog_pars_vertex = "#ifdef USE_FOG\n\tvarying float vFogDepth;\n\tvarying float vFogY;\n#endif";
SC.fog_vertex = "#ifdef USE_FOG\n\tvFogDepth = - mvPosition.z;\n\tvFogY = dot( viewMatrix[ 1 ].xyz, mvPosition.xyz - viewMatrix[ 3 ].xyz );\n#endif";
SC.fog_pars_fragment = "#ifdef USE_FOG\n\tuniform vec3 fogColor;\n\tvarying float vFogDepth;\n\tvarying float vFogY;\n\t#ifdef FOG_EXP2\n\t\tuniform float fogDensity;\n\t#else\n\t\tuniform float fogNear;\n\t\tuniform float fogFar;\n\t#endif\n#endif";
SC.fog_fragment = [
  "#ifdef USE_FOG",
  "\t#ifdef FOG_EXP2",
  "\t\tfloat fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );",
  "\t#else",
  "\t\tfloat fogFactor = smoothstep( fogNear, fogFar, vFogDepth );",
  "\t\tfloat fogHigh = 1.0 - 0.3 * smoothstep( 20.0, 120.0, vFogY );",
  "\t\tfloat fogLow = smoothstep( -20.0, -68.0, vFogY ) * smoothstep( 0.0, fogNear * 0.8, vFogDepth );",
  "\t\tfogFactor = clamp( max( fogFactor * fogHigh, fogLow * 0.75 ), 0.0, 1.0 );",
  "\t#endif",
  "\tgl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );",
  "#endif",
].join("\n");

// ---------------- quality tier
const ORDER = ["low", "mid", "high"];
let mobile = false;
try { mobile = (matchMedia && matchMedia("(pointer: coarse)").matches) || /Android|iPhone|iPad|iPod|Mobi/i.test(navigator.userAgent); } catch (e) {}
const DEF = mobile ? "mid" : "high";
let cap = "high"; // auto mode only lowers this, never raises it again this session
const lower = (a, b) => ORDER[Math.min(ORDER.indexOf(a), ORDER.indexOf(b))];
const setting = () => {
  const s = CS.save && CS.save.data && CS.save.data.settings && CS.save.data.settings.gfx;
  return ORDER.includes(s) ? s : "auto";
};
const wanted = () => { const s = setting(); return s === "auto" ? lower(DEF, cap) : s; };

const G = (CS.gfx = { tier: wanted(), attach, frame, look: lookOf });
let renderer = null, scene = null, camera = null, sun = null, hemi = null, rim = null, ready = false;
let L = CS.level || {}, LK = lookOf(L);

function attach(r) {
  renderer = r;
  applyTier(G.tier, true);
}

function applyTier(t, first) {
  G.tier = t;
  if (!renderer) return;
  const dpr = window.devicePixelRatio || 1;
  renderer.setPixelRatio(t === "low" ? 1 : t === "mid" ? Math.min(dpr, 1.5) : Math.min(dpr, 2));
  const sh = t !== "low";
  const changed = renderer.shadowMap.enabled !== sh;
  renderer.shadowMap.enabled = sh;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  if (sun) {
    sun.castShadow = sh;
    const size = t === "high" ? 2048 : 1024;
    if (sun.shadow.mapSize.x !== size) {
      sun.shadow.mapSize.set(size, size);
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    }
  }
  if (changed && scene && !first) scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => m && (m.needsUpdate = true)); });
  if (ready) {
    if ((t === "low") !== cloudsLow) buildClouds();
    seaMat.uniforms.uOct.value = t === "low" ? 2 : t === "mid" ? 4 : 5;
    sunFx();
  }
  GLOWK.value = t === "low" ? 0.55 : 1;
  grace = 2000; win = 0; cnt = 0;
  drawUI();
}

// ---------------- glow: HDR emission added after tone mapping, so bloom picks it up (rings, carrots, lanterns, hearts)
// CS.glow(material, color, base, rim): base lights the whole surface, rim a fresnel edge. Lit materials only.
const GLOWK = { value: 1 };
function glowOBC(sh) {
  const u = this.userData && this.userData.csGlow;
  if (!u) return;
  sh.uniforms.csGlowC = u.c; sh.uniforms.csGlowB = u.b; sh.uniforms.csGlowR = u.r; sh.uniforms.csGlowK = GLOWK;
  sh.fragmentShader = "uniform vec3 csGlowC;\nuniform float csGlowB;\nuniform float csGlowR;\nuniform float csGlowK;\n" + sh.fragmentShader.replace(
    "#include <encodings_fragment>",
    "{ float csF = 1.0 - abs( dot( normalize( vViewPosition ), normal ) ); gl_FragColor.rgb += csGlowC * ( csGlowB + csGlowR * csF * csF * csF ) * csGlowK; }\n#include <encodings_fragment>"
  );
}
CS.glow = (m, color, base, rim) => {
  if (!m) return m;
  m.userData.csGlow = { c: { value: new THREE.Color(color) }, b: { value: base || 0 }, r: { value: rim || 0 } };
  m.onBeforeCompile = glowOBC;
  m.needsUpdate = true;
  return m;
};

// ---------------- post-processing: RenderPass → UnrealBloom → vignette (+ damage edge) → FXAA
// high: everything at full size · mid: bloom at half size, no vignette, FXAA · low: no composer, plain render.
// Colour: r147 writes linear into a plain render target, but fog, the sky gradient and the custom shaders work in
// display space. A target flagged as an XR target makes three use its encoding, so ours is sRGB: every material
// writes exactly what it writes to the canvas (tone mapped, sRGB, fog after), the passes work on display values,
// and FXAA writes them straight to the screen. No pass converts again, so there is no double gamma.
const BLOOM = { strength: 0.75, radius: 0.45, threshold: 0.97 }; // display space: tone-mapped surfaces stay under it, only HDR emitters pass
const post = { ok: null, composer: null, bloom: null, vig: null, fxaa: null, w: 0, h: 0, scale: 0, hurt: { value: 0 } };
const pv2 = new THREE.Vector2();
function makePost() {
  if (post.ok !== null) return post.ok;
  post.ok = false;
  const T = THREE;
  if (!renderer || !T.EffectComposer || !T.RenderPass || !T.ShaderPass || !T.UnrealBloomPass || !T.VignetteShader || !T.FXAAShader || !T.CopyShader || !T.LuminosityHighPassShader) return false;
  try {
    const ex = renderer.extensions, gl2 = renderer.capabilities.isWebGL2;
    // half-float targets on WebGL2 only: an 8-bit target tagged sRGB would get an SRGB8 format and convert twice
    const half = gl2 && (ex.has("EXT_color_buffer_float") || ex.has("EXT_color_buffer_half_float"));
    if (!half) return false;
    const type = T.HalfFloatType;
    renderer.getDrawingBufferSize(pv2);
    const rt = new T.WebGLRenderTarget(Math.max(2, pv2.x), Math.max(2, pv2.y), { type });
    const composer = new T.EffectComposer(renderer, rt);
    for (const t of [composer.renderTarget1, composer.renderTarget2]) { t.isXRRenderTarget = true; t.texture.encoding = T.sRGBEncoding; }
    const bloom = new T.UnrealBloomPass(new T.Vector2(pv2.x, pv2.y), BLOOM.strength, BLOOM.radius, BLOOM.threshold);
    bloom.highPassUniforms.smoothWidth.value = 0.06;
    for (const t of [bloom.renderTargetBright, ...bloom.renderTargetsHorizontal, ...bloom.renderTargetsVertical]) t.texture.type = type;
    const bs = bloom.setSize.bind(bloom);
    bloom.setSize = (w, h) => bs(Math.max(4, Math.round(w * (post.scale || 1))), Math.max(4, Math.round(h * (post.scale || 1))));
    // the provided vignette, plus a red edge flash when the plane takes damage
    const VS = T.VignetteShader, OLD = "gl_FragColor = vec4( mix( texel.rgb, vec3( 1.0 - darkness ), dot( uv, uv ) ), texel.a );";
    let frag = VS.fragmentShader;
    if (frag.indexOf(OLD) >= 0) {
      frag = frag.replace("uniform float darkness;", "uniform float darkness;\n\t\tuniform float uHurt;").replace(OLD, [
        "vec3 col = mix( texel.rgb, vec3( 1.0 - darkness ), dot( uv, uv ) );",
        // thin soft edge: full at the border, gone 18% of the screen in; uHurt is capped at HURT_MAX
        "float d = min( min( vUv.x, 1.0 - vUv.x ), min( vUv.y, 1.0 - vUv.y ) );",
        "float edge = 1.0 - smoothstep( 0.0, 0.18, d );",
        "edge *= edge;",
        "col = mix( col, vec3( 1.0, 0.16, 0.12 ), edge * clamp( uHurt, 0.0, 0.35 ) );",
        "gl_FragColor = vec4( col, texel.a );",
      ].join("\n"));
    }
    const vmat = new T.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, offset: { value: 0.55 }, darkness: { value: 1.0 }, uHurt: post.hurt },
      vertexShader: VS.vertexShader, fragmentShader: frag, depthTest: false, depthWrite: false,
    });
    const vig = new T.ShaderPass(vmat);
    const fxaa = new T.ShaderPass(T.FXAAShader);
    composer.addPass(new T.RenderPass(scene, camera));
    composer.addPass(bloom);
    composer.addPass(vig);
    composer.addPass(fxaa);
    Object.assign(post, { composer, bloom, vig, fxaa, w: 0, h: 0, scale: 0 });
    post.ok = true;
  } catch (e) {
    console.warn("post-processing off", e);
    post.ok = false;
  }
  return post.ok;
}
function render() {
  if (!renderer || !scene || !camera) return;
  const fl = Math.max(0, Math.min(1, CS.flashLevel || 0)); // world.js: lightning flash, a subtle exposure bump
  renderer.toneMappingExposure = (LK.exp || 1) * (1 + 0.25 * fl);
  if (G.tier === "low" || !makePost()) { renderer.render(scene, camera); return; }
  renderer.getDrawingBufferSize(pv2);
  const sc = G.tier === "high" ? 1 : 0.5;
  if (pv2.x !== post.w || pv2.y !== post.h || sc !== post.scale) {
    post.w = pv2.x; post.h = pv2.y; post.scale = sc;
    post.composer.setSize(pv2.x, pv2.y);
    post.fxaa.material.uniforms.resolution.value.set(1 / pv2.x, 1 / pv2.y);
  }
  const f = Math.max(0, Math.min(1, CS.flashLevel || 0)); // world.js: lightning flash
  post.bloom.strength = BLOOM.strength * (LK.bloomK || 1); // no bloom flare on lightning: it washed out the plane
  post.bloom.threshold = LK.bloomT || BLOOM.threshold;
  post.vig.uniforms.offset.value = G.tier === "high" ? 0.55 : 0;
  post.vig.enabled = G.tier === "high" || post.hurt.value > 0;
  try { post.composer.render(); }
  catch (e) { console.warn("post-processing failed, plain render", e); post.ok = false; renderer.render(scene, camera); }
}
G.render = render;
G.glowK = GLOWK;
// red screen-edge flash; true when the composer draws it (the DOM overlay is then not needed)
// set, never added, so repeated hits cannot stack past HURT_MAX; it fades to 0 in HURT_FADE seconds
const HURT_MAX = 0.35, HURT_FADE = 0.4;
G.hurt = () => { post.hurt.value = HURT_MAX; return G.tier !== "low" && post.ok === true; };

// ---------------- textures
function glowTex(stops) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d"), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [o, col] of stops) gr.addColorStop(o, col);
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.encoding = THREE.sRGBEncoding;
  return t;
}

// ---------------- sky (THREE.Sky with the level's gradient laid over it), night dome and stars
let sky = null, dome = null, stars = null, sunDisc = null, sunGlare = null;
const sunDir = new V3(0, 1, 0);
const skyU = {
  uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uBot: { value: new THREE.Color() },
  uFog: { value: new THREE.Color() }, uMix: { value: 0.5 }, uHorizon: { value: 0.15 }, uGain: { value: 1 },
};
function makeSky() {
  if (THREE.Sky) {
    sky = new THREE.Sky();
    sky.scale.setScalar(1000);
    sky.frustumCulled = false;
    sky.renderOrder = -10;
    const m = sky.material;
    Object.assign(m.uniforms, skyU);
    m.fragmentShader = m.fragmentShader
      .replace("const vec3 cameraPos = vec3( 0.0, 0.0, 0.0 );", "#define cameraPos cameraPosition")
      .replace("varying vec3 vWorldPosition;", "varying vec3 vWorldPosition;\nuniform vec3 uTop;\nuniform vec3 uMid;\nuniform vec3 uBot;\nuniform vec3 uFog;\nuniform float uMix;\nuniform float uHorizon;\nuniform float uGain;")
      .replace("gl_FragColor = vec4( retColor, 1.0 );", "gl_FragColor = vec4( retColor * uGain, 1.0 );")
      .replace("#include <encodings_fragment>", [
        "#include <encodings_fragment>",
        "float hY = direction.y;",
        "vec3 pal = mix( uMid, uTop, smoothstep( 0.0, 0.65, hY ) );",
        "pal = mix( uBot, pal, smoothstep( 0.0, 0.22, hY ) );",
        "gl_FragColor.rgb = mix( gl_FragColor.rgb, pal, uMix );",
        "gl_FragColor.rgb = mix( gl_FragColor.rgb, uFog, 1.0 - smoothstep( -0.04, uHorizon, hY ) );",
        // keep the sky itself under the bloom threshold: only the HDR sun disc core blooms
        "gl_FragColor.rgb = min( gl_FragColor.rgb, vec3( 0.93 ) );",
      ].join("\n"));
    sky.userData.gfxSet = true;
    scene.add(sky);
  }
  // gradient dome: the night sky, and the fallback when THREE.Sky is missing
  dome = new THREE.Mesh(new THREE.SphereGeometry(450, 32, 16), new THREE.ShaderMaterial({
    uniforms: skyU,
    vertexShader: "varying vec3 vDir;\nvoid main() {\n vDir = normalize( position );\n gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );\n gl_Position.z = gl_Position.w;\n}",
    fragmentShader: [
      "uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uBot; uniform vec3 uFog; uniform float uHorizon;",
      "varying vec3 vDir;",
      "void main() {",
      " float h = normalize( vDir ).y;",
      " vec3 c = mix( uMid, uTop, smoothstep( 0.0, 0.7, h ) );",
      " c = mix( uBot, c, smoothstep( -0.02, 0.3, h ) );",
      " c = mix( c, uFog, 1.0 - smoothstep( -0.04, uHorizon, h ) );",
      " gl_FragColor = vec4( c, 1.0 );",
      "}",
    ].join("\n"),
    side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
  }));
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  dome.userData.gfxSet = true;
  scene.add(dome);
  // stars on the upper half of the sky
  const N = 800, p = new Float32Array(N * 3), c = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const y = 0.06 + Math.random() * 0.94, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - y * y);
    p[i * 3] = Math.cos(a) * r * 400; p[i * 3 + 1] = y * 400; p[i * 3 + 2] = Math.sin(a) * r * 400;
    const b = 0.45 + Math.random() * 0.55;
    c[i * 3] = b * (0.9 + Math.random() * 0.1); c[i * 3 + 1] = b * 0.92; c[i * 3 + 2] = b;
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute("position", new THREE.BufferAttribute(p, 3));
  sg.setAttribute("color", new THREE.BufferAttribute(c, 3));
  stars = new THREE.Points(sg, new THREE.PointsMaterial({ size: 2, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false, fog: false, toneMapped: false }));
  stars.frustumCulled = false;
  scene.add(stars);
  // sun disc and its soft glare
  const spr = (tex, scale) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false }));
    s.scale.setScalar(scale); s.frustumCulled = false; s.renderOrder = 5;
    scene.add(s);
    return s;
  };
  sunDisc = spr(glowTex([[0, "rgba(255,255,255,1)"], [0.38, "rgba(255,255,250,1)"], [0.5, "rgba(255,250,235,0.55)"], [1, "rgba(255,240,210,0)"]]), 38);
  sunGlare = spr(glowTex([[0, "rgba(255,255,255,0.85)"], [0.15, "rgba(255,255,255,0.35)"], [0.45, "rgba(255,255,255,0.08)"], [1, "rgba(255,255,255,0)"]]), 320);
}
function sunFx() {
  const night = !!LK.night, t = G.tier;
  if (sky) sky.visible = !night;
  dome.visible = night || !sky;
  stars.visible = night;
  sunDisc.visible = !night && t !== "low";
  sunGlare.visible = !night && t !== "low";
  sunDisc.material.color.set(LK.glare || "#ffffff").multiplyScalar(1.7); // HDR: the disc blooms, the glare does not
  sunGlare.material.color.set(LK.glare || "#ffffff");
  sunGlare.material.opacity = LK.glareA || 0.5;
  sunGlare.scale.setScalar(320 * (LK.glareS || 1));
  sunDisc.material.opacity = Math.min(1, 0.55 + (LK.glareA || 0.5));
}

// ---------------- puffy clouds: 4–7 soft spheres merged per cloud, instanced per shape
let clouds = null, cloudsLow = false, cloudMat = null;
const pathClouds = [];
function cloudShape(rnd, low) {
  const puffs = low ? 4 : 4 + Math.floor(rnd() * 4), parts = [];
  for (let j = 0; j < puffs; j++) {
    const t = j / (puffs - 1) - 0.5;
    const s = (1 - Math.abs(t) * 0.85) * (0.75 + rnd() * 0.45);
    const g = new THREE.IcosahedronGeometry(1, low ? 1 : 2);
    g.scale(s, s * 0.85, s);
    g.translate(t * 2.6 + (rnd() - 0.5) * 0.4, s * 0.15 + (rnd() - 0.4) * 0.3, (rnd() - 0.5) * 0.9);
    parts.push(g);
  }
  const m = CS.mergeGeos(parts);
  const p = m.attributes.position, c = m.attributes.color;
  for (let i = 0; i < p.count; i++) {
    let y = p.getY(i);
    if (y < -0.25) { y = -0.25 + (y + 0.25) * 0.3; p.setY(i, y); } // flat-ish base
    const k = Math.min(1, Math.max(0, (y + 0.4) / 1.3)), e = k * k * (3 - 2 * k);
    c.setXYZ(i, 0.7 + 0.3 * e, 0.74 + 0.26 * e, 0.84 + 0.16 * e);
  }
  m.computeBoundingSphere();
  return m;
}
function buildClouds() {
  if (clouds) { scene.remove(clouds); clouds.traverse((o) => { if (o.isInstancedMesh) { o.geometry.dispose(); o.dispose(); } }); }
  clouds = new THREE.Group();
  cloudsLow = G.tier === "low";
  pathClouds.length = 0;
  const R = CS.rng(77), rr = (a, b) => a + R() * (b - a), LEN = CS.LEN || 1600;
  const K = 6, shapes = [];
  for (let i = 0; i < K; i++) shapes.push(cloudShape(R, cloudsLow));
  const lists = shapes.map(() => []);
  const N = cloudsLow ? 55 : 90;
  const q = new THREE.Quaternion(), e = new THREE.Euler(), v = new V3(), s = new V3();
  const put = (x, y, z, big) => {
    e.set(0, rr(-0.5, 0.5), 0); q.setFromEuler(e);
    v.set(x, y, z); s.set(big, big * rr(0.8, 1.05), big);
    lists[Math.floor(R() * K)].push(new THREE.Matrix4().compose(v, q, s));
  };
  for (let i = 0; i < N; i++) {
    const y = R() < 0.25 ? rr(10, 60) : R() < 0.5 ? rr(-45, -5) : rr(75, 110);
    put(rr(-170, 170), y, rr(-150, LEN + 360), rr(3, 7));
  }
  // a few low, small clouds right on the flight path that the plane flies through
  for (let z = 220; z < LEN - 120; z += rr(170, 260)) {
    const x = rr(-28, 28), y = rr(14, 48), big = rr(2.2, 3);
    put(x, y, z, big);
    pathClouds.push({ x, y, z, big });
  }
  shapes.forEach((g, i) => {
    if (!lists[i].length) return;
    const im = new THREE.InstancedMesh(g, cloudMat, lists[i].length);
    lists[i].forEach((m, k) => im.setMatrixAt(k, m));
    im.instanceMatrix.needsUpdate = true;
    im.frustumCulled = false;
    im.userData.gfxSet = true;
    clouds.add(im);
  });
  scene.add(clouds);
}

// ---------------- sea of clouds far below: one big plane with soft animated noise
let sea = null, seaMat = null;
function makeSea() {
  seaMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uNear: { value: 140 }, uFar: { value: 460 }, uOct: { value: 5 },
      uLight: { value: new THREE.Color() }, uDark: { value: new THREE.Color() }, uDeep: { value: new THREE.Color() }, uFog: skyU.uFog,
    },
    vertexShader: "varying vec3 vW;\nvarying float vD;\nvoid main() {\n vec4 w = modelMatrix * vec4( position, 1.0 );\n vW = w.xyz;\n vec4 mv = viewMatrix * w;\n vD = -mv.z;\n gl_Position = projectionMatrix * mv;\n}",
    fragmentShader: [
      "uniform float uTime; uniform float uNear; uniform float uFar; uniform float uOct;",
      "uniform vec3 uLight; uniform vec3 uDark; uniform vec3 uDeep; uniform vec3 uFog;",
      "varying vec3 vW; varying float vD;",
      "float hash( vec2 p ) { p = fract( p * vec2( 0.1031, 0.1030 ) ); p += dot( p, p.yx + 33.33 ); return fract( ( p.x + p.y ) * p.x ); }",
      "float noise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); vec2 u = f * f * ( 3.0 - 2.0 * f );",
      " return mix( mix( hash( i ), hash( i + vec2( 1.0, 0.0 ) ), u.x ), mix( hash( i + vec2( 0.0, 1.0 ) ), hash( i + vec2( 1.0, 1.0 ) ), u.x ), u.y ); }",
      "float fbm( vec2 p ) { float v = 0.0, a = 0.5, n = 0.0;",
      " for ( int i = 0; i < 5; i++ ) { if ( float( i ) >= uOct ) break; v += a * noise( p ); n += a; p = p * 2.03 + vec2( 17.1, 9.2 ); a *= 0.5; }",
      " return v / n; }",
      "void main() {",
      " vec2 p = vW.xz * 0.012 + vec2( uTime * 0.02, uTime * 0.008 );",
      " float n = fbm( p );",
      " float d = fbm( p * 2.7 - vec2( uTime * 0.03, 0.0 ) );",
      " float puff = smoothstep( 0.38, 0.72, n * 0.7 + d * 0.3 );",
      " vec3 col = mix( uDark, uLight, puff );",
      " col = mix( uDeep, col, smoothstep( 0.22, 0.42, n ) );",
      " float f = smoothstep( uNear * 0.6, uFar * 1.15, vD );",
      " col = mix( col, uFog, clamp( f * 0.92 + 0.08, 0.0, 1.0 ) );",
      " gl_FragColor = vec4( col, 1.0 );",
      "}",
    ].join("\n"),
    fog: false, toneMapped: false,
  });
  sea = new THREE.Mesh(new THREE.PlaneGeometry(2000, 2000), seaMat);
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -74;
  sea.frustumCulled = false;
  sea.userData.gfxSet = true;
  scene.add(sea);
}

// ---------------- level look
function setLevel(Lv) {
  L = Lv || L; LK = lookOf(L);
  const t = LK.tint;
  GRADE.tint.value.setRGB(t[0], t[1], t[2]);
  GRADE.sat.value = LK.sat || 1;
  if (renderer) renderer.toneMappingExposure = LK.exp || 1;
  // sun direction
  sunDir.setFromSphericalCoords(1, deg(90 - LK.elev), deg(LK.az));
  // fog colour (world.js set it from the level) graded, and the sky's horizon matched to it
  if (scene.fog) {
    scene.fog.color.set(L.fog);
    scene.fog.color.setRGB(scene.fog.color.r * t[0], scene.fog.color.g * t[1], scene.fog.color.b * t[2]);
    skyU.uFog.value.copy(scene.fog.color);
  }
  scene.background = null;
  skyU.uTop.value.set(L.sky[0]); skyU.uMid.value.set(L.sky[1]); skyU.uBot.value.set(L.sky[2]);
  skyU.uHorizon.value = LK.horizon || 0.15;
  skyU.uMix.value = LK.mix == null ? 1 : LK.mix;
  skyU.uGain.value = LK.gain || 1;
  if (sky) {
    const u = sky.material.uniforms;
    u.turbidity.value = LK.turb || 2; u.rayleigh.value = LK.ray || 1;
    u.mieCoefficient.value = LK.mie || 0.005; u.mieDirectionalG.value = LK.g || 0.8;
    u.sunPosition.value.copy(sunDir);
  }
  // lights: hemisphere tinted to sky/ground, rim light from ahead so plane and enemies pop
  if (hemi) { hemi.color.set(LK.hemiSky); hemi.groundColor.set(LK.hemiGround); }
  rim.color.set(LK.rim); rim.intensity = LK.rimI;
  // clouds and cloud sea take the level's cloud colours
  cloudMat.color.set(L.cloud);
  cloudMat.emissive.set(L.cloudGlow).multiplyScalar(0.6);
  const su = seaMat.uniforms;
  su.uLight.value.set(L.cloud).multiplyScalar(0.96);
  su.uDeep.value.set(L.sea);
  su.uDark.value.set(L.cloud).lerp(su.uDeep.value, 0.4);
  sunFx();
  buildClouds();
  grace = 2000; win = 0; cnt = 0;
}

// ---------------- per frame
const fadeEl = document.getElementById("cloudFade");
let fade = 0, flagT = 0, grace = 2000, win = 0, cnt = 0;
const fwd = new V3(), center = new V3(), rimDir = new V3(0.25, 0.55, 1).normalize();
function flagShadows() {
  scene.traverse((o) => {
    if (!o.isMesh || o.userData.gfxSet) return;
    o.userData.gfxSet = true;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!m || m.isMeshBasicMaterial || m.isShaderMaterial || m.transparent || o.isInstancedMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
  });
}
function frame(dt, raw, time) {
  if (!ready) return;
  if (post.hurt.value > 0) post.hurt.value = Math.max(0, Math.min(HURT_MAX, post.hurt.value) - dt * (HURT_MAX / HURT_FADE));
  // quality: follow the saved choice, and in auto drop one tier when frames run slow
  const w = wanted();
  if (w !== G.tier) applyTier(w);
  if (setting() === "auto" && raw > 0 && raw < 250 && !document.hidden && CS.isPlaying && CS.isPlaying()) {
    if (grace > 0) grace -= raw;
    else {
      win += raw; cnt++;
      if (win >= 3000) {
        const avg = win / cnt;
        win = 0; cnt = 0;
        if (avg > 22 && G.tier !== "low") {
          cap = ORDER[ORDER.indexOf(G.tier) - 1];
          applyTier(wanted());
        }
      }
    }
  } else if (raw > 0) { win = 0; cnt = 0; }

  // shadow camera, sun and rim follow the view, a little ahead of the camera
  camera.getWorldDirection(fwd);
  center.copy(camera.position).addScaledVector(fwd, 22);
  sun.target.position.copy(center);
  sun.position.copy(center).addScaledVector(sunDir, 160);
  rim.target.position.copy(center);
  rim.position.copy(center).addScaledVector(rimDir, 100);
  if (sky) sky.position.copy(camera.position);
  dome.position.copy(camera.position);
  stars.position.copy(camera.position);
  if (sunDisc.visible) {
    sunDisc.position.copy(camera.position).addScaledVector(sunDir, 600);
    sunGlare.position.copy(sunDisc.position);
    sunGlare.material.rotation = time * 0.02;
  }
  sea.position.x = camera.position.x;
  sea.position.z = camera.position.z;
  const su = seaMat.uniforms;
  su.uTime.value = time;
  if (scene.fog) { su.uNear.value = scene.fog.near; su.uFar.value = scene.fog.far; }

  // a soft white veil while the camera is inside a flight-path cloud
  let inside = 0;
  const c = camera.position;
  for (const pc of pathClouds) {
    if (Math.abs(pc.z - c.z) > 12) continue;
    const dx = (c.x - pc.x) / (pc.big * 2), dy = (c.y - pc.y) / (pc.big * 1.0), dz = (c.z - pc.z) / (pc.big * 1.2);
    inside = Math.max(inside, 1 - Math.sqrt(dx * dx + dy * dy + dz * dz));
  }
  fade += (Math.max(0, inside) - fade) * (1 - Math.exp(-8 * dt));
  if (fadeEl) fadeEl.style.opacity = fade > 0.005 ? String(Math.min(0.6, fade * 1.2)) : "0";

  if (renderer.shadowMap.enabled && (flagT -= dt) <= 0) { flagT = 1; flagShadows(); }
}

// ---------------- pause settings: «کیفیت گرافیک: خودکار / کم / متوسط / زیاد»
const NAME = { low: "کم", mid: "متوسط", high: "زیاد" };
const opts = Array.from(document.querySelectorAll(".x-gfxopt"));
const nowEl = document.getElementById("gfxNow");
function drawUI() {
  const s = setting();
  for (const b of opts) b.setAttribute("aria-pressed", b.dataset.gfx === s ? "true" : "false");
  if (nowEl) nowEl.textContent = s === "auto" ? "اکنون: " + NAME[G.tier] : "";
}
for (const b of opts) b.addEventListener("click", () => {
  const d = CS.save && CS.save.data;
  if (!d) return;
  if (!d.settings || typeof d.settings !== "object") d.settings = {};
  d.settings.gfx = b.dataset.gfx;
  if (CS.save.save) CS.save.save();
  applyTier(wanted());
});
drawUI();

CS.mods.push({
  init(ctx) {
    scene = ctx.scene; camera = ctx.camera;
    renderer = renderer || ctx.renderer;
    hemi = ctx.lights && ctx.lights.hemi;
    sun = ctx.lights && ctx.lights.sun;
    scene.add(sun.target);
    const s = sun.shadow;
    s.camera.left = -45; s.camera.right = 45; s.camera.top = 45; s.camera.bottom = -45;
    s.camera.near = 1; s.camera.far = 360;
    s.camera.updateProjectionMatrix();
    s.bias = -0.0006; s.normalBias = 0.05;
    rim = new THREE.DirectionalLight(0xffffff, 0.6);
    scene.add(rim); scene.add(rim.target);
    cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x3a4250, vertexColors: true });
    makeSky();
    makeSea();
    ready = true;
    applyTier(wanted(), true);
    setLevel(CS.level);
    flagShadows();
  },
  level: (Lv) => { if (ready) setLevel(Lv); },
});
})();
