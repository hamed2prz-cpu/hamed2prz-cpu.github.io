// Save: persistent player data (coins, upgrades, weapons, story).
// The page's backend keeps one save per signed-in player; localStorage (when allowed) or memory is the offline fallback.
// The network never blocks play: every call times out after 5 s, failed saves stay dirty and retry at most every 15 s.
(() => {
const CS = (window.CS = window.CS || {});
const KEY = "cs-save-v1";
const BAK = "cs-save-v1-bak";
const VERSION = 1;
const TIMEOUT = 5000, DEBOUNCE = 2000, RETRY = 15000;
const reducedMotion = () => {
  try { return !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches); } catch (e) { return false; }
};
const defaults = () => ({
  v: VERSION,
  updatedAt: 0,
  settings: { shake: !reducedMotion(), gfx: "auto" },
  coins: 0,
  upgrades: {},
  weapons: { owned: ["carrot"], equipped: "carrot", lv: {} },
  ability: { owned: [], equipped: null },
  paint: "teal",
  paints: ["teal"],
  best: {},
  story: {},
  runs: 0,
});

// ---- validation: known ids, whole non-negative numbers, levels within their ranges
const UPGRADES = ["hull", "engine", "ammo", "power", "magnet", "shield"], UPG_MAX = 5;
const WEAPONS = ["carrot", "triple", "pea", "radish"], WPN_MAX = 3;
const ABILITIES = ["turbo", "cloud", "magnet"];
const PAINTS = ["teal", "red", "gold", "purple"];
const LEVELS = ["level1", "level2", "level3", "level4", "level5"];
const isObj = (o) => !!o && typeof o === "object" && !Array.isArray(o);
const int = (n, max) => {
  n = Number(n);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(max, Math.floor(n));
};
const ids = (arr, known) => (Array.isArray(arr) ? arr.filter((x, i) => typeof x === "string" && known.includes(x) && arr.indexOf(x) === i) : []);
function sanitize(d) {
  const out = defaults();
  out.updatedAt = int(d.updatedAt, Number.MAX_SAFE_INTEGER);
  out.settings.shake = isObj(d.settings) && typeof d.settings.shake === "boolean" ? d.settings.shake : !reducedMotion();
  out.settings.gfx = isObj(d.settings) && ["auto", "low", "mid", "high"].includes(d.settings.gfx) ? d.settings.gfx : "auto";
  out.coins = int(d.coins, 1e9);
  const up = isObj(d.upgrades) ? d.upgrades : {};
  for (const id of UPGRADES) { const l = int(up[id], UPG_MAX); if (l) out.upgrades[id] = l; }
  const w = isObj(d.weapons) ? d.weapons : {};
  out.weapons.owned = ids(w.owned, WEAPONS);
  if (!out.weapons.owned.includes("carrot")) out.weapons.owned.unshift("carrot");
  out.weapons.equipped = out.weapons.owned.includes(w.equipped) ? w.equipped : "carrot";
  const wl = isObj(w.lv) ? w.lv : {};
  for (const id of out.weapons.owned) { const l = int(wl[id], WPN_MAX); if (l) out.weapons.lv[id] = l; }
  const a = isObj(d.ability) ? d.ability : {};
  out.ability.owned = ids(a.owned, ABILITIES);
  out.ability.equipped = out.ability.owned.includes(a.equipped) ? a.equipped : null;
  out.paints = ids(d.paints, PAINTS);
  if (!out.paints.includes("teal")) out.paints.unshift("teal");
  out.paint = out.paints.includes(d.paint) ? d.paint : "teal";
  const best = isObj(d.best) ? d.best : {};
  for (const id of LEVELS) {
    if (!isObj(best[id])) continue;
    out.best[id] = { score: int(best[id].score, 1e9), stars: int(best[id].stars, 3) };
  }
  if (best.endless != null) out.best.endless = int(best.endless, 1e6);
  if (best.timeattack != null) out.best.timeattack = int(best.timeattack, 1e9);
  const story = isObj(d.story) ? d.story : {};
  for (const id of LEVELS) { const s = int(story[id], 3); if (s) out.story[id] = s; }
  out.runs = int(d.runs, 1e9);
  return out;
}
// fill every missing field from the defaults, validate, and stamp the current version
const migrate = (src) => {
  // sanitize rebuilds from the defaults, so every missing or bad field falls back to its default
  const d = sanitize(isObj(src) ? src : {});
  d.v = VERSION;
  return d;
};

// ---- status chip on the title and hangar screens
const LABEL = { saved: "☁️ ذخیره شد", saving: "در حال ذخیره…", local: "ذخیره فقط روی این دستگاه", signin: "ذخیره فقط روی این دستگاه · برای ذخیرهٔ ابری وارد Hark شو" };
let status = "";
function setStatus(s) {
  status = s;
  document.querySelectorAll("[data-cloud]").forEach((el) => {
    el.hidden = false;
    el.dataset.cloud = s;
    el.textContent = LABEL[s];
  });
}

// ---- local copy
function writeLocal() {
  try { localStorage.setItem(KEY, JSON.stringify(save.data)); return true; } catch (e) { return false; }
}

// ---- backend
const app = () => (window.Hark && window.Hark.app) || null;
const withTimeout = (p, ms) => new Promise((res, rej) => {
  const t = setTimeout(() => { const e = new Error("timeout"); e.code = "timeout"; rej(e); }, ms);
  Promise.resolve(p).then((v) => { clearTimeout(t); res(v); }, (e) => { clearTimeout(t); rej(e); });
});
const cloud = { ready: false, on: false, dirty: false, busy: false, timer: 0, lastFail: 0 };

function schedule(delay) {
  if (!cloud.ready || !cloud.on) return;
  const wait = Math.max(delay, cloud.lastFail ? cloud.lastFail + RETRY - Date.now() : 0);
  clearTimeout(cloud.timer);
  cloud.timer = setTimeout(push, Math.max(0, wait));
}
function failed(e) {
  cloud.dirty = true;
  cloud.lastFail = Date.now();
  const code = e && e.code;
  // this reader cannot keep a save in the backend: stay on this device
  if (code === "sign_in" || code === "not_viewer" || code === "daily_limit" || code === "refused") cloud.on = false;
  setStatus(code === "sign_in" ? "signin" : "local");
  if (cloud.on) schedule(RETRY);
}
function push() {
  const A = app();
  if (!A || !cloud.on || !cloud.ready || !cloud.dirty) return;
  if (cloud.busy) { schedule(DEBOUNCE); return; }
  cloud.busy = true;
  cloud.dirty = false;
  const snap = JSON.parse(JSON.stringify(save.data));
  setStatus("saving");
  withTimeout(A.run("put_save", { data: snap, updatedAt: snap.updatedAt }), TIMEOUT).then((r) => {
    cloud.busy = false;
    if (!r || r.outcome !== "saved") { const e = new Error("refused"); e.code = r && r.outcome === "refused" ? "refused" : "failed"; return failed(e); }
    cloud.lastFail = 0;
    if (cloud.dirty) { setStatus("saving"); schedule(DEBOUNCE); } else setStatus("saved");
  }, (e) => { cloud.busy = false; failed(e); });
}

// show a save adopted from the backend on screens that are already drawn
function refreshUI() {
  try {
    if (CS.UI && CS.UI.bank) CS.UI.bank(save.data.coins || 0);
    if (CS.hangar) {
      CS.hangar.applyPaint && CS.hangar.applyPaint();
      const h = document.getElementById("hangar");
      if (h && !h.hidden && CS.hangar.render) CS.hangar.render();
    }
  } catch (e) {}
}

function boot() {
  const A = app();
  if (!A) { cloud.ready = true; setStatus("local"); return; }
  setStatus("saving");
  withTimeout(A.load(), TIMEOUT).then((r) => {
    cloud.ready = true;
    const d = r && r.outcome === "saved" && isObj(r.data) ? r.data : null;
    if (!d) { setStatus("local"); return; }
    // anonymous reader: the backend refuses their saves, so never send one
    if (d.anonymous) { setStatus("signin"); return; }
    cloud.on = true;
    const remote = isObj(d.save) && isObj(d.save.data) ? d.save : null;
    const remoteAt = remote ? int(remote.updatedAt, Number.MAX_SAFE_INTEGER) : -1;
    const localAt = save.data.updatedAt || 0;
    if (remote && remoteAt >= localAt) {
      const next = migrate(Object.assign({}, remote.data, { updatedAt: remoteAt }));
      save.data = next;
      writeLocal();
      refreshUI();
      cloud.dirty = false;
      setStatus("saved");
    } else if (localAt > 0) {
      cloud.dirty = true;
      schedule(0);
    } else setStatus("saved");
  }, () => {
    cloud.ready = true;
    // offline or slow: keep playing locally; saving to the backend stays off until a load says who the reader is
    cloud.on = false;
    setStatus("local");
    setTimeout(retryBoot, RETRY);
  });
}
function retryBoot() {
  const A = app();
  if (!A) return;
  withTimeout(A.load(), TIMEOUT).then((r) => {
    const d = r && r.outcome === "saved" && isObj(r.data) ? r.data : null;
    if (!d) { cloud.on = false; setStatus("local"); return; }
    if (d.anonymous) { cloud.on = false; setStatus("signin"); return; }
    cloud.on = true;
    cloud.lastFail = 0;
    const remote = isObj(d.save) && isObj(d.save.data) ? d.save : null;
    const remoteAt = remote ? int(remote.updatedAt, Number.MAX_SAFE_INTEGER) : -1;
    if (remote && remoteAt >= (save.data.updatedAt || 0)) {
      save.data = migrate(Object.assign({}, remote.data, { updatedAt: remoteAt }));
      writeLocal();
      refreshUI();
      setStatus("saved");
    } else if ((save.data.updatedAt || 0) > 0) { cloud.dirty = true; schedule(0); }
    else setStatus("saved");
  }, () => setTimeout(retryBoot, RETRY));
}

const save = (CS.save = {
  data: defaults(),
  migrate,
  load() {
    let raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { return save.data; /* storage blocked: keep in-memory data */ }
    let parsed = null;
    if (raw) {
      try { parsed = JSON.parse(raw); } catch (e) {
        try { localStorage.setItem(BAK, raw); } catch (e2) {}
        parsed = null;
      }
    }
    save.data = migrate(parsed);
    return save.data;
  },
  // stamp, keep locally, and send to the backend about 2 s after the last change
  save() {
    save.data.updatedAt = Math.max(Date.now(), (save.data.updatedAt || 0) + 1);
    const ok = writeLocal();
    if (cloud.on) { cloud.dirty = true; if (!cloud.busy) setStatus("saving"); schedule(DEBOUNCE); }
    return ok;
  },
  // same, but send right away (results screen, hangar purchases)
  saveNow() {
    const ok = save.save();
    schedule(0);
    return ok;
  },
  status: () => status,
});
save.load();
boot();
const leaving = () => { if (cloud.dirty && !cloud.lastFail) push(); };
addEventListener("pagehide", leaving);
document.addEventListener("visibilitychange", () => { if (document.hidden) leaving(); });
})();
