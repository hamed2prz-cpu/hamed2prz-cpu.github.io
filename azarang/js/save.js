const KEY = 'azarang_save_v1';
const ALBUM = 'azarang_album_v1';

export function defaultSave() {
  return {
    v: 1, phase: 'new', element: null, name: '', stage: 1,
    needs: { hp: 100, hunger: 75, energy: 100, mood: 70 },
    diet: { berry: { raw: 0, cooked: 0 }, fish: { raw: 0, cooked: 0 }, meat: { raw: 0, cooked: 0 }, mushroom: { raw: 0, cooked: 0 }, honey: { raw: 0, cooked: 0 } },
    shinies: 0, nest: [], pos: null, tut: {}, bossUnlocked: false, bossDone: false, day: 1, playTime: 0,
  };
}

export function loadSave() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s && s.v === 1) return Object.assign(defaultSave(), s);
  } catch (e) { /* ignore */ }
  return null;
}

export function writeSave(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); return true; } catch (e) { return false; }
}

export function clearSave() { try { localStorage.removeItem(KEY); } catch (e) {} }

export function loadAlbum() {
  try { return JSON.parse(localStorage.getItem(ALBUM) || '[]'); } catch (e) { return []; }
}

export function addToAlbum(photo) {
  const a = loadAlbum();
  a.unshift(photo);
  while (a.length > 12) a.pop();
  for (let i = 0; i < 6; i++) {
    try { localStorage.setItem(ALBUM, JSON.stringify(a)); return a; } catch (e) { a.pop(); }
  }
  return a;
}
