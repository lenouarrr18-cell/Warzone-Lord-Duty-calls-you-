// Sons synthétisés en direct (aucun fichier audio à télécharger).
export class Sfx {
  constructor() { this.ctx = null; this.volume = 0.5; }

  unlock() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.volume;
    this.master.connect(this.ctx.destination);
    const len = this.ctx.sampleRate;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  }

  env(node, t0, peak, decay) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(peak, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + decay);
    node.connect(g);
    g.connect(this.master);
    return g;
  }

  shot(kind, dist = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const vol = 1 / (1 + dist * 0.06);
    if (vol < 0.03) return;
    const sniper = kind === 'sniper';
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.8 + Math.random() * 0.3;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = (sniper ? 1600 : 3200) / (1 + dist * 0.02);
    src.connect(f);
    this.env(f, t, (sniper ? 0.9 : 0.55) * vol, sniper ? 0.45 : 0.14);
    src.start(t, Math.random() * 0.5, 0.5);
    const o = this.ctx.createOscillator();
    o.frequency.setValueAtTime(sniper ? 110 : 160, t);
    o.frequency.exponentialRampToValueAtTime(40, t + 0.15);
    this.env(o, t, (sniper ? 0.8 : 0.45) * vol, sniper ? 0.3 : 0.12);
    o.start(t); o.stop(t + 0.35);
  }

  tone(freq, dur, type = 'square', vol = 0.15, when = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    this.env(o, t, vol, dur);
    o.start(t); o.stop(t + dur + 0.05);
  }

  hit(head) { this.tone(head ? 1800 : 1200, 0.06, 'square', 0.08); }
  kill() { this.tone(880, 0.1, 'triangle', 0.2); this.tone(1320, 0.18, 'triangle', 0.2, 0.08); }
  hurt() { this.tone(90, 0.15, 'sawtooth', 0.2); }
  reload() { this.tone(400, 0.05, 'square', 0.05); this.tone(600, 0.05, 'square', 0.05, 0.12); }
  empty() { this.tone(300, 0.03, 'square', 0.05); }
  crown() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.25, 'triangle', 0.18, i * 0.12)); }
  boom(dist = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const vol = 1.2 / (1 + dist * 0.05);
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.5;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(900 / (1 + dist * 0.02), t);
    f.frequency.exponentialRampToValueAtTime(120, t + 1.2);
    src.connect(f);
    this.env(f, t, vol, 1.3);
    src.start(t, Math.random() * 0.3, 1.4);
    const o = this.ctx.createOscillator();
    o.frequency.setValueAtTime(80, t);
    o.frequency.exponentialRampToValueAtTime(25, t + 0.6);
    this.env(o, t, vol, 0.7);
    o.start(t); o.stop(t + 0.8);
  }
  siren() { for (let i = 0; i < 3; i++) { this.tone(520, 0.18, 'sawtooth', 0.09, i * 0.4); this.tone(780, 0.18, 'sawtooth', 0.09, i * 0.4 + 0.2); } }
  whistle() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(1800, t);
    o.frequency.exponentialRampToValueAtTime(500, t + 1.2);
    this.env(o, t, 0.08, 1.3);
    o.start(t); o.stop(t + 1.4);
  }
  throwNade() { this.tone(250, 0.06, 'triangle', 0.1); }
  radar() { [880, 1320, 880, 1320].forEach((f, i) => this.tone(f, 0.12, 'sine', 0.1, i * 0.15)); }
  alarm() { this.tone(330, 0.2, 'sawtooth', 0.12); this.tone(247, 0.3, 'sawtooth', 0.12, 0.2); }
}
