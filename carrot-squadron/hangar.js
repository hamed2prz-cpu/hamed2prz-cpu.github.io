// Hangar «آشیانه»: upgrades and paint bought with saved coins; run stats, shield bubble and plane tint.
(() => {
const THREE = window.THREE;
const CS = (window.CS = window.CS || {});
CS.mods = CS.mods || [];
const $ = (id) => document.getElementById(id);
const SAVE = CS.save;
const D = () => SAVE.data;
const fa = (n) => String(n).replace(".", "٫").replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d]);
const r2 = (n) => Math.round(n * 100) / 100;
const COST = [40, 90, 160, 260, 400];
const MAXL = COST.length;

// each upgrade: value at a level, and how to show it
const UPG = [
  { id: "hull", name: "بدنه", note: "جان بیشتر", v: (l) => 3 + l, f: (v) => fa(v) + " ❤️" },
  { id: "engine", name: "موتور", note: "سرعت و فرمان‌پذیری", v: (l) => 1 + 0.08 * l, f: (v) => fa(Math.round(v * 100)) + "٪" },
  { id: "ammo", name: "ذخیره هویج", note: "فاصلهٔ شلیک کوتاه‌تر", v: (l) => 0.35 * Math.pow(0.88, l), f: (v) => fa(r2(v)) + " ثانیه" },
  { id: "power", name: "قدرت شلیک", note: "آسیب هر هویج", v: (l) => 1 + 0.5 * l, f: (v) => fa(v) },
  { id: "magnet", name: "آهنربا", note: "شعاع جمع‌کردن", v: (l) => 1 + 0.25 * l, f: (v) => fa(Math.round(v * 100)) + "٪" },
  { id: "shield", name: "سپر", note: "یک ضربه را می‌گیرد", v: (l) => (l ? 20 - 3 * (l - 1) : 0), f: (v) => (v ? "شارژ " + fa(v) + " ثانیه" : "خاموش") },
];
const PAINT = [
  { id: "teal", name: "فیروزه‌ای", cost: 0, sw: "#2fb8b0", tint: null },
  { id: "red", name: "قرمز", cost: 60, sw: "#e0402e", tint: 0xe0301e },
  { id: "gold", name: "طلایی", cost: 120, sw: "#f2b31c", tint: 0xffb300 },
  { id: "purple", name: "بنفش", cost: 120, sw: "#8a4cf0", tint: 0x8a3cff },
];

const lv = (id) => Math.max(0, Math.min(MAXL, (D().upgrades && D().upgrades[id]) || 0));
const val = (id) => UPG.find((u) => u.id === id).v(lv(id));
CS.stats = () => ({
  maxHearts: val("hull"), speed: val("engine"), fireInt: val("ammo"),
  dmg: val("power"), magnet: val("magnet"), shield: val("shield"),
});

// ---- paint: luminance of the texture times the tint, live-updated uniforms
const tint = { u: { value: new THREE.Color(1, 1, 1) }, a: { value: 0 } };
function hookMat(m) {
  if (!m || m.userData.csTint) return;
  m.userData.csTint = true;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTint = tint.u; sh.uniforms.uAmt = tint.a;
    sh.fragmentShader = "uniform vec3 uTint;\nuniform float uAmt;\n" + sh.fragmentShader.replace(
      "#include <map_fragment>",
      "#include <map_fragment>\nfloat csL = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));\ndiffuseColor.rgb = mix(diffuseColor.rgb, uTint * (0.3 + csL * 1.4), uAmt);"
    );
  };
  m.customProgramCacheKey = () => "cs-tint";
  m.needsUpdate = true;
}
function applyPaint() {
  if (CS.plane) CS.plane.traverse((o) => { if (o.isMesh) [].concat(o.material).forEach(hookMat); });
  const p = PAINT.find((x) => x.id === D().paint) || PAINT[0];
  if (p.tint) { tint.u.value.setHex(p.tint); tint.a.value = 0.85; } else tint.a.value = 0;
}

// ---- shield bubble
const sh = { on: false, t: 0, rech: 0, mesh: null };
CS.shieldBlock = () => {
  if (!sh.on) return false;
  sh.on = false; sh.t = sh.rech;
  if (CS.burst) CS.burst(CS.rig.position, 0x7fe0ff, 30, 11);
  CS.sfx && CS.sfx("shield");
  CS.toast && CS.toast("سپر ضربه را گرفت! 🛡️");
  CS.shake && CS.shake(0.1);
  return true;
};
const hudShield = () => {
  const el = $("shieldHud");
  el.hidden = !sh.rech;
  if (!sh.rech) return;
  el.classList.toggle("x-off", !sh.on);
  el.lastChild.textContent = sh.on ? " آماده" : " " + fa(Math.ceil(sh.t)) + " ثانیه";
};

CS.mods.push({
  init(ctx) {
    sh.mesh = new THREE.Mesh(
      new THREE.SphereGeometry(4.6, 24, 16),
      // fresnel bubble: nearly clear in the middle, a bright HDR rim that blooms, a slow shimmer band
      new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(0x7fe0ff) } },
        vertexShader: "varying vec3 vN;\nvarying vec3 vV;\nvarying vec3 vP;\nvoid main() {\n vP = position;\n vec4 mv = modelViewMatrix * vec4( position, 1.0 );\n vN = normalize( normalMatrix * normal );\n vV = -mv.xyz;\n gl_Position = projectionMatrix * mv;\n}",
        fragmentShader: [
          "uniform float uTime; uniform vec3 uColor;",
          "varying vec3 vN; varying vec3 vV; varying vec3 vP;",
          "void main() {",
          " float f = 1.0 - abs( dot( normalize( vN ), normalize( vV ) ) );",
          " float rim = pow( f, 2.6 );",
          " float band = 0.5 + 0.5 * sin( vP.y * 2.4 - uTime * 3.5 );",
          " float a = 0.05 + rim * 0.75 + band * rim * 0.2;",
          " gl_FragColor = vec4( uColor * ( 0.4 + rim * 1.8 + band * 0.15 ), clamp( a, 0.0, 1.0 ) );",
          "}",
        ].join("\n"),
        transparent: true, depthWrite: false,
      })
    );
    sh.mesh.visible = false;
    ctx.rig.add(sh.mesh);
    applyPaint();
  },
  reset(full) {
    if (!full) return;
    sh.rech = CS.stats().shield;
    sh.on = sh.rech > 0; sh.t = 0;
    hudShield();
  },
  end() { if (sh.mesh) sh.mesh.visible = false; },
  update(dt, t) {
    if (!sh.rech) { sh.mesh.visible = false; return; }
    if (!sh.on) {
      const before = Math.ceil(sh.t);
      sh.t -= dt;
      if (sh.t <= 0) { sh.on = true; CS.sfx && CS.sfx("heart"); CS.toast && CS.toast("سپر دوباره آماده است 🛡️", 1200); }
      if (sh.on || Math.ceil(sh.t) !== before) hudShield();
      if (sh.on) hudShield();
    }
    sh.mesh.visible = sh.on;
    if (sh.on) { sh.mesh.scale.setScalar(1 + 0.04 * Math.sin(t * 5)); sh.mesh.material.uniforms.uTime.value = t; }
  },
});

// ---- hangar screen
let tab = "up", back = "title";
const btn = (label, onClick, enabled) => {
  const b = document.createElement("button");
  b.type = "button"; b.className = "x-buy"; b.textContent = label;
  b.disabled = !enabled;
  if (enabled) b.addEventListener("click", onClick);
  return b;
};
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

function flash(node) {
  for (const n of [node, $("hBal")]) {
    if (!n) continue;
    n.classList.remove("x-flash"); void n.offsetWidth; n.classList.add("x-flash");
  }
}
function spend(cost) {
  if ((D().coins || 0) < cost) return false;
  D().coins -= cost;
  return true;
}

function render(flashId) {
  $("hBal").textContent = "🪙 " + fa(D().coins || 0);
  document.querySelectorAll("#hTabs button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === tab)));
  const list = $("hList");
  list.innerHTML = "";
  let flashNode = null;
  if (tab === "up") {
    // «پیشنهاد»: the cheapest upgrade the player can afford right now
    let tip = null, tipCost = Infinity;
    for (const u of UPG) { const c = COST[lv(u.id)]; if (c != null && c <= (D().coins || 0) && c < tipCost) { tip = u.id; tipCost = c; } }
    for (const u of UPG) {
      const l = lv(u.id), row = el("div", "x-up"), info = el("div");
      info.append(el("h3", null, u.name));
      if (tip === u.id) info.append(el("span", "x-tip", "پیشنهاد"));
      info.append(el("small", null, u.note));
      const bar = el("div", "x-bar");
      for (let i = 0; i < MAXL; i++) bar.append(el("i", i < l ? "on" : ""));
      bar.setAttribute("aria-label", "سطح " + fa(l) + " از " + fa(MAXL));
      const cur = u.f(u.v(l));
      info.append(bar, el("p", "x-val", l < MAXL ? cur + "  ←  " + u.f(u.v(l + 1)) : cur + " · حداکثر"));
      const cost = COST[l];
      row.append(info, l < MAXL
        ? btn(fa(cost) + " 🪙", () => {
            if (!spend(cost)) return;
            D().upgrades[u.id] = l + 1;
            SAVE.saveNow(); CS.sfx && CS.sfx("buy");
            render(u.id);
          }, (D().coins || 0) >= cost)
        : btn("تکمیل ✓", null, false));
      if (flashId === u.id) flashNode = row;
      list.append(row);
    }
  } else if (tab === "wpn" && CS.weapons) {
    const WP = CS.weapons, wd = WP.data(), coins = D().coins || 0, UPN = WP.upCost.length;
    for (const w of WP.list) {
      const has = wd.owned.includes(w.id), l = WP.level(w.id), row = el("div", "x-up"), info = el("div");
      info.append(el("h3", null, w.emoji + " " + w.name), el("p", "x-val", w.desc));
      const bar = el("div", "x-bar");
      for (let i = 0; i < UPN; i++) bar.append(el("i", i < l ? "on" : ""));
      bar.setAttribute("aria-label", "سطح " + fa(l) + " از " + fa(UPN));
      info.append(bar, el("p", "x-val", "آسیب " + fa(Math.round(WP.mul(w) * 100)) + "٪" + (l < UPN ? "  ←  " + fa(Math.round(w.dmg * (1 + 0.25 * (l + 1)) * 100)) + "٪" : " · حداکثر")));
      const bs = el("div", "x-wbtns");
      if (!has) {
        bs.append(btn("خرید " + fa(w.cost) + " 🪙", () => {
          if (!spend(w.cost)) return;
          wd.owned.push(w.id); wd.equipped = w.id;
          SAVE.saveNow(); CS.sfx && CS.sfx("buy"); render(w.id);
        }, coins >= w.cost));
      } else {
        bs.append(wd.equipped === w.id ? btn("مجهز ✓", null, false)
          : btn("مجهز", () => { wd.equipped = w.id; SAVE.save(); CS.sfx && CS.sfx("throw", w.pitch); render(w.id); }, true));
        const uc = WP.upCost[l];
        bs.append(l < UPN ? btn("ارتقا " + fa(uc) + " 🪙", () => {
          if (!spend(uc)) return;
          wd.lv[w.id] = l + 1;
          SAVE.saveNow(); CS.sfx && CS.sfx("buy"); render(w.id);
        }, coins >= uc) : btn("تکمیل ✓", null, false));
      }
      row.append(info, bs);
      if (flashId === w.id) flashNode = row;
      list.append(row);
    }
  } else if (tab === "abl" && CS.abilities) {
    const ad = CS.abilities.data(), coins = D().coins || 0;
    for (const a of CS.abilities.list) {
      const has = ad.owned.includes(a.id), row = el("div", "x-up"), info = el("div");
      info.append(el("h3", null, a.emoji + " " + a.name), el("p", "x-val", a.desc), el("small", null, "شارژ دوباره: " + fa(a.cd) + " ثانیه"));
      let b;
      if (!has) b = btn("خرید " + fa(a.cost) + " 🪙", () => {
          if (!spend(a.cost)) return;
          ad.owned.push(a.id); ad.equipped = a.id;
          SAVE.saveNow(); CS.sfx && CS.sfx("buy"); render(a.id);
        }, coins >= a.cost);
      else if (ad.equipped === a.id) b = btn("مجهز ✓", null, false);
      else b = btn("مجهز", () => { ad.equipped = a.id; SAVE.save(); CS.sfx && CS.sfx("ready"); render(a.id); }, true);
      row.append(info, b);
      if (flashId === a.id) flashNode = row;
      list.append(row);
    }
  } else {
    const owned = D().paints || (D().paints = ["teal"]);
    for (const p of PAINT) {
      const row = el("div", "x-up"), info = el("div", "x-paint");
      const sw = el("span", "x-sw"); sw.style.background = p.sw;
      const has = p.cost === 0 || owned.includes(p.id), on = (D().paint === p.id) || (p.id === "teal" && !PAINT.some((x) => x.id === D().paint));
      info.append(sw, el("h3", null, p.name));
      let b;
      if (on) b = btn("انتخاب‌شده ✓", null, false);
      else if (has) b = btn("انتخاب", () => { D().paint = p.id; SAVE.save(); applyPaint(); CS.sfx && CS.sfx("carrot"); render(p.id); }, true);
      else b = btn(fa(p.cost) + " 🪙", () => {
          if (!spend(p.cost)) return;
          owned.push(p.id); D().paint = p.id;
          SAVE.saveNow(); applyPaint(); CS.sfx && CS.sfx("buy");
          render(p.id);
        }, (D().coins || 0) >= p.cost);
      row.append(info, b);
      if (flashId === p.id) flashNode = row;
      list.append(row);
    }
  }
  if (flashNode) flash(flashNode);
}

function open(from) {
  back = from;
  CS.sfx && CS.sfx("tick");
  render();
  CS.UI.show("hangar");
}
function close() {
  const c = D().coins || 0;
  CS.UI.bank(c);
  $("coinTotal").textContent = fa(c);
  CS.UI.show(back);
}
$("hangarBtn").addEventListener("click", () => open("title"));
$("endHangarBtn").addEventListener("click", () => open("end"));
$("hBack").addEventListener("click", close);
document.querySelectorAll("#hTabs button").forEach((b) => b.addEventListener("click", () => { tab = b.dataset.tab; render(); }));
CS.hangar = { open, applyPaint, render: () => render() };
})();
