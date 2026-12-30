// Story mode: level configs, chapter select and the comic intro card. Loaded before world.js.
(() => {
const CS = (window.CS = window.CS || {});
const fa = (n) => String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d]);

// sky: [top, middle, bottom]; light: [hemi, sun, sun color]; colors as CSS hex
const LEVELS = (CS.LEVELS = [
  {
    id: "level1", name: "دشت هویج",
    intro: ["کلاغ‌های بادکنکی به دشت هویج رسیدن!", "هویج‌ها و حلقه‌های طلایی رو جمع کن.", "با پرتاب هویج، بادکنک کلاغ‌ها رو بترکون!"],
    sky: ["#3e9bea", "#9fd4ff", "#fff1d6"], fog: "#cfe9ff", fogNear: 140, fogFar: 460,
    grass: "#7ccd4e", dirt: "#a8774c", rock: "#8c7a6b", leaf: "#3fae5a", leaf2: "#ffa9c9", sea: "#4fb3e8", cloud: "#ffffff", cloudGlow: "#5a6a80",
    light: [0.85, 0.9, "#fff3dd"], density: 1, trees: 0, treeScale: 1,
    crows: 10, crowHp: 1, throwers: 0.6, acorn: 1, goals: { carrots: 20, rings: 8, crows: 6 }, coin: 1,
  },
  {
    id: "level2", name: "دره گردباد",
    intro: ["کلاغ‌های دزد انبار هویج دره رو غارت کردن…", "باد دره تنده و جزیره‌ها شلوغ‌ترن.", "این بار هر کلاغ دو ضربه می‌خوره تا بترکه!", "زنبورهای تیزپرواز زیگزاگ میان و بهت می‌زنن!"],
    sky: ["#ff7a45", "#ffb08a", "#ffd3e2"], fog: "#ffc6b4", fogNear: 130, fogFar: 440,
    grass: "#9cc24a", dirt: "#b5653a", rock: "#8a5a4a", leaf: "#e0782f", leaf2: "#ff9ec0", sea: "#e98a7f", cloud: "#ffe0d6", cloudGlow: "#7a4a5a",
    light: [0.8, 0.95, "#ffb27a"], density: 1.4, trees: 0, treeScale: 1,
    crows: 10, crowHp: 2, throwers: 0.5, acorn: 1, goals: { carrots: 22, rings: 8, crows: 8 }, coin: 1.3,
    mix: { bees: 6 },
    mech: { id: "tornado", line: "🌪️ گردبادها تو رو به پهلو پرت می‌کنن؛ ولی حلقه‌ها درست کنارشونن!", tip: "🌪️ مراقب گردبادها باش؛ حلقه‌ها کنارشونن!" },
  },
  {
    id: "level3", name: "جزایر یخی",
    intro: ["برف روی جزیره‌های شناور نشسته.", "کلاغ‌ها کلاه پشمی دارن و سه ضربه می‌خورن.", "بلوط‌ها روی یخ تندتر میان؛ حواست باشه!", "جغدهای زره‌پوش سه بلوط با هم پرت می‌کنن!"],
    sky: ["#9fd0f2", "#dff1fb", "#ffffff"], fog: "#e6f3fb", fogNear: 120, fogFar: 420,
    grass: "#f4f8ff", dirt: "#b9cbd8", rock: "#8fa3b3", leaf: "#2f6f5e", leaf2: "#e3f1fa", sea: "#7ec3e0", cloud: "#ffffff", cloudGlow: "#7d8ea6",
    light: [0.95, 0.8, "#f2f7ff"], density: 1.1, trees: 0, treeScale: 1, snow: true,
    crows: 10, crowHp: 3, throwers: 0.6, acorn: 1.2, goals: { carrots: 22, rings: 9, crows: 8 }, coin: 1.6,
    mix: { bees: 5, owls: 3 },
    mech: { id: "ice", line: "🧊 قندیل‌ها با درخشش آبی می‌افتن؛ هویج‌های یخ‌زده رو با دو شلیک آزاد کن!", tip: "🧊 درخشش آبی یعنی قندیل می‌افته! یخ هویج‌ها رو با دو شلیک بشکن" },
  },
  {
    id: "level4", name: "جنگل مه‌آلود",
    intro: ["مه غلیظی جنگل شناور رو پوشونده.", "کلاغ‌های بیشتری لای درخت‌های بلند کمین کردن.", "جزیره‌ها رو از دور نمی‌بینی؛ آروم و دقیق برو!", "زیر بالن‌های بمب‌افکن نرو؛ دایرهٔ نارنجی یعنی بمب!"],
    sky: ["#1f4f4a", "#3f7a6e", "#8fb8a4"], fog: "#4f7f72", fogNear: 70, fogFar: 300,
    grass: "#3f8a3a", dirt: "#5a4a32", rock: "#4f5a52", leaf: "#1f6a3a", leaf2: "#2f8a5a", sea: "#1f4a48", cloud: "#cfe3da", cloudGlow: "#2a4a44",
    light: [0.75, 0.6, "#e0ffe8"], density: 1.2, trees: 2, treeScale: 1.7,
    crows: 13, crowHp: 3, throwers: 0.6, acorn: 1.2, goals: { carrots: 24, rings: 9, crows: 10 }, coin: 2,
    mix: { bees: 5, owls: 3, bombers: 3 },
    mech: { id: "fog", line: "✨ دنبال کرم‌های شب‌تاب برو، چشم‌های قرمز توی مه رو ببین و فانوس بگیر تا مه کنار بره!", tip: "✨ دنبال شب‌تاب‌ها برو؛ 🏮 فانوس مه رو کنار می‌زنه" },
  },
  {
    id: "level5", name: "قلعه طوفانی کلاغ‌ها",
    intro: ["کاپیتان کلاغ‌ها توی قلعه منتظره…", "آسمون طوفانیه و رعد و برق می‌زنه.", "نبرد آخره، خلبان. هویج‌ها رو پس بگیر!", "دروازه فقط وقتی باز می‌شه که کشتی کاپیتان کلاغ رو شکست بدی!"],
    sky: ["#140a2e", "#3a1f5c", "#6a3f7a"], fog: "#2a1a45", fogNear: 100, fogFar: 380,
    grass: "#4a4a6a", dirt: "#3a2f4a", rock: "#2f2a3f", leaf: "#3a2a5a", leaf2: "#7a3f8a", sea: "#1a1438", cloud: "#5a4a7a", cloudGlow: "#1a1030",
    light: [0.6, 0.45, "#b9a8ff"], density: 1.3, trees: 0, treeScale: 1, lightning: true,
    crows: 12, crowHp: 4, throwers: 0.8, acorn: 1.3, goals: { carrots: 24, rings: 10, crows: 10 }, coin: 2.5,
    mix: { bees: 5, owls: 3, bombers: 3 }, boss: true,
    mech: { id: "storm", line: "⚡ دایرهٔ زرد یعنی صاعقه همون‌جا می‌زنه؛ سریع از زیرش در برو!", tip: "⚡ دایرهٔ زرد = صاعقه! از زیرش در برو" },
  },
]);
CS.levelIndex = 0;
CS.level = LEVELS[0];
CS.setLevel = (i) => {
  CS.levelIndex = i;
  CS.level = LEVELS[i];
  if (CS.GOALS) Object.assign(CS.GOALS, CS.level.goals);
  for (const m of CS.mods || []) m.level && m.level(CS.level);
};

// progress: story[id] = best stars of a won chapter
const data = () => (CS.save && CS.save.data) || { story: {}, best: {} };
const won = (i) => { const d = data(), id = LEVELS[i].id; return !!((d.story || {})[id] || ((d.best || {})[id] || {}).stars > 0); };
const unlocked = (i) => i === 0 || won(i - 1);
const starsOf = (i) => { const d = data(), id = LEVELS[i].id; return Math.max((d.story || {})[id] || 0, ((d.best || {})[id] || {}).stars || 0); };
const sky = (L) => `linear-gradient(180deg, ${L.sky[0]}, ${L.sky[1]} 60%, ${L.sky[2]})`;

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

function openChapters() {
  const list = $("chList");
  list.innerHTML = "";
  LEVELS.forEach((L, i) => {
    const open = unlocked(i), st = starsOf(i);
    const b = el("button", "x-ch" + (open ? "" : " x-locked"));
    b.type = "button";
    b.style.background = sky(L);
    if (L.lightning || L.light[0] < 0.8) b.classList.add("x-dark");
    b.append(el("span", "x-chno", "فصل " + fa(i + 1)), el("span", "x-chname", L.name));
    b.append(el("span", "x-chstar", open ? "⭐".repeat(st) + "☆".repeat(3 - st) : "🔒"));
    b.setAttribute("aria-label", "فصل " + fa(i + 1) + "، " + L.name + (open ? "، " + fa(st) + " ستاره" : "، قفل"));
    if (open) b.addEventListener("click", () => openIntro(i));
    else b.disabled = true;
    list.append(b);
  });
  CS.UI.show("chapters");
}

let pick = 0;
function openIntro(i) {
  if (i >= LEVELS.length || !unlocked(i)) return openChapters();
  pick = i;
  const L = LEVELS[i];
  $("intro").style.background = sky(L);
  $("inNo").textContent = "فصل " + fa(i + 1) + " از " + fa(LEVELS.length);
  $("inName").textContent = L.name;
  const ul = $("inLines");
  ul.innerHTML = "";
  L.intro.forEach((t, k) => { const li = el("li", null, t); li.style.animationDelay = 0.25 + k * 0.45 + "s"; ul.append(li); });
  if (L.mech) { const li = el("li", "x-mechline", L.mech.line); li.style.animationDelay = 0.25 + L.intro.length * 0.45 + "s"; ul.append(li); }
  const g = L.goals;
  $("inGoals").textContent = `مأموریت: ${fa(g.carrots)} هویج · ${fa(g.rings)} حلقه · ${fa(g.crows)} دشمن · سکه ×${fa(String(L.coin).replace(".", "٫"))}`;
  CS.UI.show("intro");
}
CS.story = { openChapters, openIntro, unlocked };

$("startBtn").addEventListener("click", openChapters);
$("chBack").addEventListener("click", () => CS.UI.show("title"));
$("inBack").addEventListener("click", openChapters);
$("inGo").addEventListener("click", () => CS.startGame && CS.startGame(pick));
$("nextBtn").addEventListener("click", () => openIntro(CS.levelIndex + 1));
})();
