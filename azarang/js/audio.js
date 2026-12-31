// WebAudio synth for SFX/ambience/music + decoded Pichak voice lines.
let ctx = null, master, sfxBus, musicBus, ambBus, noiseBuf;
const voices = {};
let amb = null, musicTimer = null, hbTimer = null, curVoice = null;
export const audioState = { muted: false, voice: true };

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = audioState.muted ? 0 : 0.9; master.connect(ctx.destination);
  sfxBus = ctx.createGain(); sfxBus.gain.value = 0.8; sfxBus.connect(master);
  musicBus = ctx.createGain(); musicBus.gain.value = 0.32; musicBus.connect(master);
  ambBus = ctx.createGain(); ambBus.gain.value = 0.5; ambBus.connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}

export function suspendAudio(b) { if (!ctx) return; if (b) ctx.suspend(); else ctx.resume(); }
export function setMuted(m) { audioState.muted = m; if (master) master.gain.value = m ? 0 : 0.9; }

function noise(dur, { type = 'bandpass', f = 1000, q = 1, gain = 0.5, attack = 0.005, f2 = null, bus = sfxBus, when = 0 } = {}) {
  if (!ctx) return;
  const t = ctx.currentTime + when;
  const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
  const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
  if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(fl); fl.connect(g); g.connect(bus);
  src.start(t, Math.random()); src.stop(t + dur + 0.05);
}

function tone(freq, dur, { type = 'sine', gain = 0.3, f2 = null, attack = 0.01, when = 0, bus = sfxBus, lp = null } = {}) {
  if (!ctx) return;
  const t = ctx.currentTime + when;
  const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let last = o;
  if (lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; o.connect(f); last = f; }
  last.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + 0.05);
}

export function sfx(name) {
  if (!ctx) return;
  switch (name) {
    case 'bite': noise(0.12, { type: 'highpass', f: 1800, gain: 0.5 }); tone(140, 0.12, { type: 'triangle', gain: 0.35, f2: 60 }); break;
    case 'breath': noise(0.5, { f: 600, f2: 2400, q: 0.8, gain: 0.45, attack: 0.03 }); for (let i = 0; i < 5; i++) noise(0.04, { type: 'highpass', f: 4000, gain: 0.25, when: 0.05 + i * 0.07 }); break;
    case 'eat': for (let i = 0; i < 3; i++) noise(0.07, { f: 900 + i * 300, q: 2, gain: 0.45, when: i * 0.13 }); break;
    case 'crack': noise(0.08, { type: 'highpass', f: 2500, gain: 0.6 }); tone(900, 0.06, { type: 'square', gain: 0.08, f2: 300 }); break;
    case 'hatch': [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.9, { gain: 0.18, when: i * 0.09 })); noise(1.2, { f: 3000, gain: 0.15, attack: 0.3 }); break;
    case 'sneeze': noise(0.12, { f: 800, f2: 1600, gain: 0.3, attack: 0.08 }); noise(0.18, { type: 'highpass', f: 2000, gain: 0.5, when: 0.22 }); tone(600, 0.15, { gain: 0.1, f2: 1200, when: 0.22 }); break;
    case 'hurt': tone(220, 0.18, { type: 'square', gain: 0.12, f2: 110, lp: 900 }); break;
    case 'hit': tone(90, 0.2, { type: 'sine', gain: 0.5, f2: 40 }); noise(0.1, { f: 500, gain: 0.3 }); break;
    case 'growl': tone(70, 0.8, { type: 'sawtooth', gain: 0.18, f2: 55, lp: 400, attack: 0.1 }); break;
    case 'howl': {
      if (!ctx) break; const t = ctx.currentTime;
      const o = ctx.createOscillator(); o.type = 'sawtooth'; const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1200;
      const g = ctx.createGain(); const lfo = ctx.createOscillator(); const lg = ctx.createGain(); lfo.frequency.value = 6; lg.gain.value = 12; lfo.connect(lg); lg.connect(o.frequency);
      o.frequency.setValueAtTime(280, t); o.frequency.exponentialRampToValueAtTime(620, t + 0.9); o.frequency.exponentialRampToValueAtTime(420, t + 2.6);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22, t + 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.8);
      o.connect(f); f.connect(g); g.connect(sfxBus); o.start(t); lfo.start(t); o.stop(t + 3); lfo.stop(t + 3); break;
    }
    case 'pickup': tone(988, 0.15, { gain: 0.2 }); tone(1480, 0.25, { gain: 0.2, when: 0.08 }); break;
    case 'mutate': [392, 494, 587, 784, 988].forEach((f, i) => tone(f, 0.7, { type: 'triangle', gain: 0.12, when: i * 0.06 })); break;
    case 'jump': noise(0.2, { f: 400, f2: 1400, gain: 0.2 }); break;
    case 'land': tone(80, 0.1, { gain: 0.25, f2: 50 }); break;
    case 'crash': noise(1.2, { type: 'lowpass', f: 900, f2: 120, gain: 0.8 }); tone(55, 1, { gain: 0.6, f2: 30 }); break;
    case 'win': [392, 523, 659, 784, 1046].forEach((f, i) => tone(f, 1.2, { type: 'triangle', gain: 0.16, when: i * 0.14 })); break;
    case 'ui': tone(660, 0.06, { gain: 0.1 }); break;
    case 'heart': tone(55, 0.18, { gain: 0.7, f2: 40 }); tone(52, 0.16, { gain: 0.5, f2: 38, when: 0.22 }); break;
    case 'zap': noise(0.3, { type: 'highpass', f: 3000, gain: 0.35 }); tone(1600, 0.25, { type: 'square', gain: 0.06, f2: 200 }); break;
    case 'sleep': [523, 440, 392, 330].forEach((f, i) => tone(f, 0.8, { gain: 0.12, when: i * 0.25 })); break;
  }
}

export function heartbeat(on) {
  clearInterval(hbTimer); hbTimer = null;
  if (on) { sfx('heart'); hbTimer = setInterval(() => sfx('heart'), 1100); }
}

// --- Ambience ---
export function ambience(kind) {
  if (!ctx) return;
  if (amb) { amb.stop(); amb = null; }
  const nodes = [];
  const t = ctx.currentTime;
  const loopNoise = (type, f, q, g) => {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const gn = ctx.createGain(); gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(g, t + 1.5);
    s.connect(fl); fl.connect(gn); gn.connect(ambBus); s.start(); nodes.push(s); return { s, fl, gn };
  };
  let iv = null;
  if (kind === 'rain' || kind === 'temple') {
    loopNoise('bandpass', kind === 'rain' ? 1400 : 900, 0.6, kind === 'rain' ? 0.35 : 0.12);
    loopNoise('lowpass', 300, 0.5, 0.15);
    iv = setInterval(() => { if (Math.random() < 0.8) noise(0.03, { type: 'highpass', f: 3000 + Math.random() * 3000, gain: 0.08 + Math.random() * 0.1, bus: ambBus }); }, 90);
  } else if (kind === 'forest' || kind === 'boss') {
    const w = loopNoise('lowpass', 500, 0.7, kind === 'boss' ? 0.25 : 0.14);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.08; const lg = ctx.createGain(); lg.gain.value = 250; lfo.connect(lg); lg.connect(w.fl.frequency); lfo.start(); nodes.push(lfo);
    iv = setInterval(() => {
      if (kind === 'forest' && Math.random() < 0.35) { const f = 1800 + Math.random() * 1600; const n = 2 + (Math.random() * 4 | 0); for (let i = 0; i < n; i++) tone(f * (1 + Math.random() * 0.2), 0.09, { gain: 0.04, f2: f * 1.4, when: i * 0.12, bus: ambBus }); }
      if (Math.random() < 0.2) tone(4200 + Math.random() * 400, 0.05, { gain: 0.015, bus: ambBus, when: 0 });
    }, 900);
  }
  amb = { stop() { clearInterval(iv); nodes.forEach(n => { try { n.stop(); } catch (e) {} }); } };
}

// --- Music: gentle plucks in a Shur-like mode over a drone ---
const SHUR = [0, 1.5, 3, 5, 7, 8, 10, 12, 13.5, 15];
export function music(kind) {
  clearInterval(musicTimer); musicTimer = null;
  if (!ctx || !kind) return;
  const root = kind === 'boss' ? 110 : 146.83; // A2 / D3
  const tempo = kind === 'boss' ? 260 : 620;
  let step = 0;
  const pluck = (f, g) => {
    tone(f, 1.6, { type: 'triangle', gain: g, bus: musicBus, attack: 0.005, lp: 2200 });
    tone(f * 2, 0.5, { type: 'sine', gain: g * 0.25, bus: musicBus, attack: 0.005 });
  };
  musicTimer = setInterval(() => {
    step++;
    if (step % 16 === 1) { tone(root / 2, 4.5, { type: 'sine', gain: 0.22, bus: musicBus, attack: 1.2 }); tone(root * 0.75, 4.5, { type: 'sine', gain: 0.08, bus: musicBus, attack: 1.5 }); }
    if (kind === 'boss') {
      if (step % 2 === 0) tone(root / 2, 0.2, { type: 'sawtooth', gain: 0.1, bus: musicBus, lp: 500 });
      if (Math.random() < 0.6) pluck(root * Math.pow(2, SHUR[(Math.random() * 7) | 0] / 12), 0.1);
    } else if (Math.random() < 0.55) {
      const i = Math.min(SHUR.length - 1, Math.max(0, Math.round(4 + Math.sin(step * 0.7) * 3 + (Math.random() * 3 - 1.5))));
      pluck(root * 2 * Math.pow(2, SHUR[i] / 12), 0.09);
    }
  }, tempo);
}

// --- Voice lines ---
export async function preloadVoices(ids) {
  if (!ctx) return;
  await Promise.all(ids.map(async id => {
    if (voices[id]) return;
    try { const r = await fetch(`audio/${id}.mp3`); if (!r.ok) return; const b = await r.arrayBuffer(); voices[id] = await ctx.decodeAudioData(b); } catch (e) { /* missing voice is fine: subtitles carry the line */ }
  }));
}
export function voice(id) {
  if (!ctx || !audioState.voice) return;
  const play = () => {
    if (!voices[id]) return;
    if (curVoice) { try { curVoice.stop(); } catch (e) {} }
    const s = ctx.createBufferSource(); s.buffer = voices[id];
    const g = ctx.createGain(); g.gain.value = 1.4; s.connect(g); g.connect(master); s.start(); curVoice = s;
  };
  if (voices[id]) play(); else preloadVoices([id]).then(play);
}
