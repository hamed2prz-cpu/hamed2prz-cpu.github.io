// Modes: «بی‌پایان» (endless waves) and «مسابقه با زمان» (90-second time attack). Uses game.js hooks: CS.mode.start/lap/finish.
(() => {
const CS = (window.CS = window.CS || {});
CS.mods = CS.mods || [];
if (!CS.startGame || !CS.collect) return; // game.js stopped early (no WebGL)
const $ = (id) => document.getElementById(id);
const fa = (n) => String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d]);
const NOGOAL = { carrots: 9999, rings: 9999, crows: 9999 }; // modes have no finish; keeps the goal toast quiet
const best = () => { const d = CS.save.data; d.best = d.best || {}; return d.best; };

function apply(L) {
  CS.level = L;
  if (CS.GOALS) Object.assign(CS.GOALS, L.goals);
  for (const m of CS.mods) m.level && m.level(L);
}

// endless: wave n cycles level visuals 1→5→1, enemy count and HP +15% per wave, all enemy types from wave 3
function waveLevel(n) {
  const B = CS.LEVELS[(n - 1) % CS.LEVELS.length], f = Math.pow(1.15, n - 1), m = B.mix || {};
  const sc = (k) => Math.round((k || 0) * f);
  const mix = n >= 3
    ? { bees: sc(Math.max(m.bees || 0, 4)), owls: sc(Math.max(m.owls || 0, 2)), bombers: sc(Math.max(m.bombers || 0, 2)) }
    : { bees: sc(m.bees), owls: sc(m.owls), bombers: sc(m.bombers) };
  return Object.assign({}, B, { name: "بی‌پایان · موج " + fa(n), crows: Math.min(14, sc(B.crows)), mix, boss: false, coin: 1, goals: NOGOAL });
}

const endless = {
  id: "endless", wave: 1, f: 1,
  start() { this.wave = 1; this.f = 1; apply(waveLevel(1)); },
  lap(S) {
    // 20 for wave 1, +2 per wave after, capped at 30 from wave 6 on
    const bonus = Math.min(30, 20 + 2 * (this.wave - 1));
    CS.addCoins("wave", bonus, true);
    this.wave++; this.f = Math.pow(1.15, this.wave - 1);
    apply(waveLevel(this.wave));
    $("wave").textContent = fa(this.wave);
    CS.sfx("goal");
    const mech = CS.level.mech;
    CS.toast("موج " + fa(this.wave) + "! دشمن‌ها قوی‌تر شدن 💪  +" + fa(bonus) + " 🪙" + (mech ? " · " + mech.tip : ""), mech ? 3400 : 2400);
  },
  finish(S) {
    const b = best(), done = this.wave - 1, rec = done > (b.endless || 0);
    if (rec) b.endless = done;
    const e = S.earn;
    return {
      noStars: true, title: rec && done > 0 ? "رکورد تازه! 🏆" : "پرواز تمام شد!",
      stats: `موج‌های پشت سر گذاشته: ${fa(done)} · بهترین: ${fa(b.endless || 0)} · امتیاز ${fa(S.score)}`,
      rows: [["هویج", e.carrots], ["حلقه", e.rings], ["دشمن", e.crows], ["کمبو", e.combo], ["جایزهٔ موج‌ها", e.wave]],
    };
  },
};

// time attack: level 1 visuals, rings +3s, kills +2s, coins = score / 20
const TIME = 90;
const timeAttack = {
  id: "timeattack", t: TIME,
  start() { this.t = TIME; apply(Object.assign({}, CS.LEVELS[0], { name: "مسابقه با زمان", boss: false, coin: 1, goals: NOGOAL })); },
  lap() {},
  finish(S) {
    const b = best(), rec = S.score > (b.timeattack || 0);
    if (rec) b.timeattack = S.score;
    S.coins = Math.floor(S.score / 20);
    return {
      noStars: true, title: this.t <= 0 ? "وقت تموم شد!" : "ای وای! هواپیما زمین خورد",
      stats: `امتیاز ${fa(S.score)}${rec && S.score > 0 ? " · رکورد تازه! 🏆" : ""} · بهترین: ${fa(b.timeattack || 0)} · حلقه ${fa(S.rings)} · دشمن ${fa(S.crows)}`,
      rows: [["امتیاز ÷ ۲۰", S.coins]],
    };
  },
};
const showTime = () => {
  const el = $("timer"), s = Math.max(0, Math.ceil(timeAttack.t));
  el.textContent = fa(s);
  el.classList.toggle("x-red", s < 10);
};
const addTime = (s) => {
  timeAttack.t += s;
  showTime();
  CS.toast("+" + fa(s) + " ثانیه ⏱️", 900);
};

// hooks into scoring
const collect = CS.collect, addCoins = CS.addCoins, addScore = CS.addScore;
const isTA = () => CS.mode === timeAttack;
CS.collect = (kind, pts, coins, flat) => {
  collect(kind, pts, coins, flat);
  if (isTA() && CS.isPlaying()) { if (kind === "rings") addTime(3); else if (kind === "crows") addTime(2); }
};
CS.addCoins = (...a) => { if (!isTA()) addCoins(...a); };
CS.addScore = (n) => {
  addScore(n);
  if (isTA() && CS.S) { CS.S.coins = Math.floor(CS.S.score / 20); CS.UI.coins(CS.S.coins); }
};

function hud() {
  const m = CS.mode;
  $("goals").hidden = !!m;
  $("waveHud").hidden = m !== endless;
  $("timer").hidden = m !== timeAttack;
  if (CS.gate) CS.gate.visible = !m;
  if (m === endless) $("wave").textContent = fa(endless.wave);
  if (m === timeAttack) showTime();
}

CS.mods.push({
  reset() {
    hud();
    if (CS.mode !== endless || endless.f === 1) return;
    for (const c of CS.enemy.crows) {
      if (c.state !== "alive" || c.kind === "boss") continue;
      c.maxHp *= endless.f; c.hp = c.maxHp;
    }
  },
  update(dt) {
    if (!isTA()) return;
    timeAttack.t -= dt;
    showTime();
    if (timeAttack.t <= 0) { timeAttack.t = 0; showTime(); CS.endGame(false); }
  },
});

// title cards with best records
function cards() {
  const b = best();
  $("endlessBest").textContent = b.endless ? "بهترین: " + fa(b.endless) + " موج" : "هنوز رکوردی نداری";
  $("timeBest").textContent = b.timeattack ? "بهترین امتیاز: " + fa(b.timeattack) : "هنوز رکوردی نداری";
}
const UI = CS.UI, bank = UI.bank, ready = UI.ready;
UI.bank = (n) => { bank(n); cards(); };
UI.ready = () => { ready(); $("endlessBtn").disabled = $("timeBtn").disabled = false; };
const play = (m) => { CS.mode = m; CS.startGame(); };
$("endlessBtn").addEventListener("click", () => play(endless));
$("timeBtn").addEventListener("click", () => play(timeAttack));
$("menuBtn").addEventListener("click", () => {
  if (!CS.mode) return;
  CS.mode = null;
  hud();
  if (CS.setLevel) CS.setLevel(CS.levelIndex || 0);
});
cards();
})();
