// Audio: WebAudio synth for the engine and every sound effect, with mute.
(() => {
const CS = (window.CS = window.CS || {});
let ac = null, master = null, engGain = null, noiseBuf = null, muted = false;

function setup() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ac = new AC();
  master = ac.createGain();
  master.gain.value = muted ? 0 : 0.8;
  master.connect(ac.destination);
  // engine: two detuned saws through a lowpass
  engGain = ac.createGain();
  engGain.gain.value = 0;
  const lp = ac.createBiquadFilter();
  lp.type = "lowpass"; lp.frequency.value = 380;
  lp.connect(engGain); engGain.connect(master);
  for (const f of [72, 108.5]) {
    const o = ac.createOscillator();
    o.type = "sawtooth"; o.frequency.value = f; o.connect(lp); o.start();
  }
  const lfo = ac.createOscillator(), lg = ac.createGain();
  lfo.frequency.value = 7; lg.gain.value = 60; lfo.connect(lg); lg.connect(lp.frequency); lfo.start();
  noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}

function tone(freq, start, dur, type = "sine", vol = 0.25, to = null) {
  const t = ac.currentTime + start;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master);
  o.start(t); o.stop(t + dur + 0.05);
}
function noise(start, dur, vol = 0.3, freq = 1200, q = 1) {
  const t = ac.currentTime + start;
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noiseBuf;
  f.type = "bandpass"; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(master);
  s.start(t); s.stop(t + dur + 0.05);
}

const SFX = {
  carrot: () => { tone(880, 0, 0.08, "square", 0.12, 1320); },
  ring: () => { [660, 880, 1320].forEach((f, i) => tone(f, i * 0.07, 0.22, "triangle", 0.22)); },
  throw: (k = 1) => { tone(700 * k, 0, 0.16, "sine", 0.15, 220 * k); noise(0, 0.12, 0.12, 2500 * k, 0.8); },
  pop: () => {
    const r = 0.85 + Math.random() * 0.35;
    noise(0, 0.18, 0.5, 900 * r, 0.7); tone(320 * r, 0, 0.2, "sine", 0.25, 90 * r);
    tone(1200 * r, 0, 0.07, "triangle", 0.14, 1800 * r);
  },
  tick: () => { tone(1900, 0, 0.035, "square", 0.06); },
  combo: () => { [880, 1175, 1568].forEach((f, i) => tone(f, 0.05 + i * 0.05, 0.12, "triangle", 0.14)); },
  hit: () => { tone(220, 0, 0.35, "sawtooth", 0.25, 55); noise(0, 0.25, 0.35, 500, 0.6); },
  acorn: () => { tone(420, 0, 0.1, "triangle", 0.08, 260); },
  heart: () => { [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.06, 0.2, "sine", 0.22)); },
  goal: () => { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, i * 0.09, 0.3, "triangle", 0.2)); },
  win: () => { [[523, 0], [659, 0.15], [784, 0.3], [1046, 0.45], [784, 0.7], [1046, 0.85]].forEach(([f, s]) => tone(f, s, s > 0.8 ? 0.7 : 0.22, "triangle", 0.25)); },
  buy: () => {
    noise(0, 0.08, 0.25, 4000, 1.2);
    [[988, 0], [1319, 0.07], [1976, 0.14], [2637, 0.24]].forEach(([f, s]) => tone(f, s, 0.25, "triangle", 0.2));
    tone(392, 0, 0.3, "sine", 0.25, 784);
  },
  ready: () => { [[1568, 0], [2093, 0.09]].forEach(([f, s]) => tone(f, s, 0.35, "sine", 0.16)); tone(3136, 0.09, 0.25, "triangle", 0.05); },
  shield: () => { tone(1400, 0, 0.3, "sine", 0.2, 500); noise(0, 0.2, 0.25, 3000, 2); },
  wind: () => { noise(0, 0.9, 0.35, 380, 0.6); tone(160, 0, 0.8, "sine", 0.08, 90); },
  warn: () => { tone(1250, 0, 0.09, "triangle", 0.12); tone(1250, 0.14, 0.09, "triangle", 0.12); },
  ice: () => { noise(0, 0.15, 0.3, 4200, 3); tone(2400, 0, 0.12, "triangle", 0.1, 3200); },
  bolt: () => { noise(0, 0.6, 0.6, 700, 0.4); tone(90, 0, 0.5, "sawtooth", 0.2, 40); },
  lose: () => { [[392, 0], [330, 0.25], [262, 0.5], [196, 0.8]].forEach(([f, s]) => tone(f, s, 0.4, "triangle", 0.22)); },
};

CS.sfx = (name, k) => {
  if (!ac || muted || !SFX[name]) return;
  try { SFX[name](k); } catch (e) { /* audio is optional */ }
};
CS.audioEngine = (on) => {
  if (!ac) return;
  engGain.gain.setTargetAtTime(on ? 0.05 : 0, ac.currentTime, 0.2);
};
CS.audioStart = () => {
  if (!ac) setup();
  if (!ac) return;
  if (ac.state === "suspended") ac.resume();
  CS.audioEngine(true);
};
CS.toggleMute = () => {
  muted = !muted;
  if (master) master.gain.setTargetAtTime(muted ? 0 : 0.8, ac.currentTime, 0.05);
  CS.UI && CS.UI.muteIcon(muted);
};
})();
