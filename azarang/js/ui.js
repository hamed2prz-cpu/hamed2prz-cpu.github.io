import { FOODS, MUTATION_AT } from './config.js';
import { loadAlbum } from './save.js';
export const $ = id => document.getElementById(id);
const faNum = n => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
export { faNum };

export function show(id, on = true) { $(id).classList.toggle('hidden', !on); }

export function toast(text, cls = '') {
  const d = document.createElement('div'); d.textContent = text; if (cls) d.className = cls;
  $('toasts').appendChild(d); setTimeout(() => d.remove(), 2900);
  while ($('toasts').children.length > 3) $('toasts').firstChild.remove();
}

let bubbleT = 0;
export function bubble(text, dur = 4.5) { const b = $('bubble'); b.querySelector('span').textContent = text; b.classList.remove('hidden'); bubbleT = dur; }
export function bubbleTick(dt, sx, sy, visible) {
  const b = $('bubble'); if (bubbleT <= 0) return;
  bubbleT -= dt; if (bubbleT <= 0) { b.classList.add('hidden'); return; }
  const w = b.offsetWidth || 200;
  const x = Math.max(w / 2 + 8, Math.min(innerWidth - w / 2 - 8, sx)), y = Math.max((b.offsetHeight || 60) + 58, Math.min(innerHeight - 140, sy));
  b.style.left = x + 'px'; b.style.top = y + 'px'; b.style.opacity = visible ? 1 : 0.92;
}
export const bubbleOpen = () => bubbleT > 0;

export function setBar(id, v) {
  const el = $(id); el.querySelector('i').style.width = Math.max(0, Math.min(100, v)) + '%';
  el.classList.toggle('low', v < 22);
}

export function setObjective(t) { $('objective').textContent = t || ''; }

export function setBuffs(buffs) {
  $('buffs').innerHTML = buffs.map(b => `<span>${b.fa} ${faNum(Math.ceil(b.t))}</span>`).join('');
}

export function setCtx(list) {
  const key = list.map(l => l.label).join('|');
  const el = $('ctxbtns'); if (el.dataset.k === key) return; el.dataset.k = key; el.innerHTML = '';
  list.forEach(l => { const b = document.createElement('button'); b.textContent = l.label; b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); l.fn(); el.dataset.k = ''; }); el.appendChild(b); });
}

export function renderJournal(save) {
  const html = Object.entries(FOODS).map(([k, f]) => {
    const d = save.diet[k]; const tot = d.raw + d.cooked; const known = tot > 0;
    const prog = Math.min(1, tot / MUTATION_AT);
    return `<div class="jf ${known ? '' : 'unk'}"><div class="t">${f.icon} ${known ? f.fa : '؟؟؟'}</div>
      ${known ? `<div>خام: ${faNum(d.raw)} بار — ${f.rawBuffFa}</div><div>پخته: ${d.cooked ? faNum(d.cooked) + ' بار — ' + f.cooked.buffFa : 'هنوز امتحان نشده 🔥'}</div>` : '<div>هنوز نخوردی</div>'}
      <div class="pr"><i style="width:${prog * 100}%"></i></div>
      <div class="${tot >= MUTATION_AT ? 'mu' : ''}">${tot >= MUTATION_AT ? '✦ جهش: ' + f.mutFa : 'جهش: ' + faNum(Math.min(tot, MUTATION_AT)) + '/' + faNum(MUTATION_AT)}</div></div>`;
  }).join('');
  $('jlist').innerHTML = html;
}

export function renderAlbum() {
  const a = loadAlbum();
  $('agrid').innerHTML = a.length ? a.map(p => `<figure><img src="${p.img}" alt=""><figcaption>${p.cap}</figcaption></figure>`).join('') : '<div class="empty">هنوز عکسی نیست. از منوی مکث «حالت عکس» رو بزن.</div>';
}

let subT = null;
export function subtitle(id, text, dur = 4) {
  const el = $(id); el.textContent = text; el.classList.add('on');
  clearTimeout(subT); if (dur) subT = setTimeout(() => el.classList.remove('on'), dur * 1000);
}
export function clearSub(id) { $(id).classList.remove('on'); }
export function flash(op = 1, ms = 600) { const f = $('flash'); f.style.transition = 'none'; f.style.opacity = op; requestAnimationFrame(() => { f.style.transition = `opacity ${ms}ms`; f.style.opacity = 0; }); }
export function fade(on) { $('fade').classList.toggle('on', on); return new Promise(r => setTimeout(r, 850)); }
