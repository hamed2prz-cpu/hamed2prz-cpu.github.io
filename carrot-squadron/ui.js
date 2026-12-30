// UI: Persian HUD, screens and input (touch joystick + keyboard).
(() => {
const CS = (window.CS = window.CS || {});
const $ = (id) => document.getElementById(id);
const fa = (n) => String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d]);

const input = { x: 0, y: 0, jx: 0, jy: 0, keys: new Set(), fire: false };
CS.input = input;

let toastTimer = 0;
const UI = {
  fa,
  show(id) {
    for (const s of ["title", "pause", "end", "hangar", "chapters", "intro"]) $(s).hidden = s !== id;
    $("hud").hidden = !(id === "hud" || id === "pause");
  },
  ready() {
    const b = $("startBtn");
    b.disabled = false;
    b.textContent = "📖 حالت داستانی";
  },
  loading(p) {
    $("startBtn").textContent = "در حال بارگذاری… " + fa(Math.round(p * 100)) + "٪";
  },
  hearts(n, max) {
    let s = "";
    for (let i = 0; i < max; i++) s += i < n ? "❤️" : "🤍";
    $("hearts").textContent = s;
  },
  score(n) { $("score").textContent = fa(n); },
  coins(n) { $("coins").textContent = fa(n); },
  bank(n) { $("titleCoins").textContent = "🪙 " + fa(n) + " سکه"; },
  // results: { win, stars, rows: [[label, coins]], earned, total, stats }
  results(r) {
    $("endTitle").textContent = r.title || (r.win ? "آفرین، خلبان!" : "ای وای! هواپیما زمین خورد");
    $("stars").hidden = !!r.noStars;
    [...$("stars").children].forEach((sp, i) => {
      sp.classList.remove("on");
      if (i < r.stars) setTimeout(() => sp.classList.add("on"), 500 + i * 380);
    });
    $("stars").setAttribute("aria-label", fa(r.stars) + " از ۳ ستاره");
    $("endStats").textContent = r.stats;
    $("nextBtn").hidden = !r.next;
    const list = $("coinRows");
    list.innerHTML = "";
    const cells = r.rows.map(([label, n]) => {
      const row = document.createElement("div"); row.className = "x-row";
      const a = document.createElement("span"); a.textContent = label;
      const b = document.createElement("b"); b.textContent = "۰";
      row.append(a, b); list.append(row);
      return [b, n || 0];
    });
    const earned = $("coinEarned"), total = $("coinTotal");
    earned.textContent = "۰";
    total.textContent = fa(r.total - r.earned);
    UI.show("end");
    clearInterval(UI._cu);
    const seq = [...cells, [earned, r.earned], [total, r.total, r.total - r.earned]];
    let i = 0, t0 = 0;
    UI._cu = setInterval(() => {
      const s = seq[i];
      if (!s) return clearInterval(UI._cu);
      const [el, to, from = 0] = s;
      t0 += 1;
      const k = Math.min(1, t0 / 14);
      el.textContent = fa(Math.round(from + (to - from) * k));
      if (k >= 1) { i++; t0 = 0; CS.sfx && to && CS.sfx("carrot"); }
    }, 30);
  },
  goals(s, g) {
    const row = (id, have, need, word) => {
      const el = $(id);
      el.textContent = fa(Math.min(have, need)) + " از " + fa(need) + " " + word;
      el.classList.toggle("done", have >= need);
    };
    row("g-carrots", s.carrots, g.carrots, "هویج");
    row("g-rings", s.rings, g.rings, "حلقه");
    row("g-crows", s.crows, g.crows, "دشمن");
  },
  progress(p) { $("progress").style.width = Math.max(0, Math.min(1, p)) * 100 + "%"; },
  toast(msg, ms = 1600) {
    const t = $("toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), ms);
  },
  hurt() {
    const h = $("hurt");
    h.style.opacity = "1"; // the shadow itself carries the 0.35 cap, so repeat hits never stack
    clearTimeout(this._hurtT);
    this._hurtT = setTimeout(() => (h.style.opacity = "0"), 60);
  },
  muteIcon(m) {
    $("muteBtn").textContent = m ? "🔇" : "🔊";
    $("muteBtn").setAttribute("aria-label", m ? "پخش صدا" : "قطع صدا");
  },
};
CS.UI = UI;

// keyboard
addEventListener("keydown", (e) => {
  const k = e.code;
  if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(k)) e.preventDefault();
  if (k === "Space") input.fire = true;
  if ((k === "KeyP" || k === "Escape") && !e.repeat) CS.togglePause && CS.togglePause();
  if (k === "KeyM" && !e.repeat) CS.toggleMute && CS.toggleMute();
  input.keys.add(k);
});
addEventListener("keyup", (e) => input.keys.delete(e.code));
addEventListener("blur", () => input.keys.clear());

input.read = () => {
  const K = input.keys;
  let kx = (K.has("KeyD") || K.has("ArrowRight") ? 1 : 0) - (K.has("KeyA") || K.has("ArrowLeft") ? 1 : 0);
  let ky = (K.has("KeyW") || K.has("ArrowUp") ? 1 : 0) - (K.has("KeyS") || K.has("ArrowDown") ? 1 : 0);
  input.x = Math.max(-1, Math.min(1, kx + input.jx));
  input.y = Math.max(-1, Math.min(1, ky + input.jy));
  input.hold = K.has("Space") || !!input.btn;
};

// floating touch joystick
const zone = $("joyzone"), joy = $("joy"), knob = $("knob");
let jid = null, cx = 0, cy = 0;
const homeJoy = () => { joy.style.left = "90px"; joy.style.top = "calc(100% - 110px)"; };
zone.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  jid = e.pointerId;
  zone.setPointerCapture(jid);
  const r = zone.getBoundingClientRect();
  cx = e.clientX; cy = e.clientY;
  joy.style.left = cx - r.left + "px";
  joy.style.top = cy - r.top + "px";
});
zone.addEventListener("pointermove", (e) => {
  if (e.pointerId !== jid) return;
  let dx = e.clientX - cx, dy = e.clientY - cy;
  const d = Math.hypot(dx, dy), R = 50;
  if (d > R) { dx *= R / d; dy *= R / d; }
  knob.style.transform = `translate(${dx}px, ${dy}px)`;
  input.jx = dx / R;
  input.jy = -dy / R;
});
const endJoy = (e) => {
  if (e.pointerId !== jid) return;
  jid = null; input.jx = input.jy = 0;
  knob.style.transform = "";
  homeJoy();
};
zone.addEventListener("pointerup", endJoy);
zone.addEventListener("pointercancel", endJoy);

const bomb = $("bombBtn");
let bid = null;
bomb.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  input.fire = true; input.btn = true; bid = e.pointerId;
  try { bomb.setPointerCapture(bid); } catch (err) {}
});
const endBomb = (e) => { if (e.pointerId === bid) { bid = null; input.btn = false; } };
bomb.addEventListener("pointerup", endBomb);
bomb.addEventListener("pointercancel", endBomb);
bomb.addEventListener("lostpointercapture", endBomb);
addEventListener("blur", () => { input.btn = false; bid = null; });

$("pauseBtn").addEventListener("click", () => CS.togglePause && CS.togglePause());
$("muteBtn").addEventListener("click", () => CS.toggleMute && CS.toggleMute());
document.addEventListener("gesturestart", (e) => e.preventDefault());
})();
