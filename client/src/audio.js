// Sons synthétisés en direct (aucun fichier audio à télécharger).
export class Sfx {
  constructor() { this.ctx = null; this.volume = 0.5; this.musicVolume = 0.35; this.music = null; }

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
    this.music = new Music(this);
  }

  setVolume(v) { this.volume = v; if (this.master) this.master.gain.value = v; }
  setMusicVolume(v) { this.musicVolume = v; this.music?.setVolume(v); }

  // Bruit de pas : plus fort de près, placé à gauche/droite (pan de -1 à 1).
  step(dist = 0, pan = 0, own = false) {
    if (!this.ctx) return;
    const vol = (own ? 0.07 : 0.32) / (1 + dist * 0.18);
    if (vol < 0.012) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.6 + Math.random() * 0.3;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 500 + Math.random() * 300;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    src.connect(f); f.connect(g);
    if (this.ctx.createStereoPanner) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      g.connect(p); p.connect(this.master);
    } else g.connect(this.master);
    src.start(t, Math.random() * 0.8, 0.12);
  }

  // v0.8 : glissade (frottement sur le sol, filtré qui descend).
  slide() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 0.8;
    f.frequency.setValueAtTime(1800, t);
    f.frequency.exponentialRampToValueAtTime(350, t + 0.7);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.16, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.75);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t, Math.random() * 0.2, 0.8);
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
    // Profil de chaque arme : filtre, volume et durée du souffle, fréquence du « boum ».
    const P = {
      sniper: [1600, 0.9, 0.45, 110, 0.8, 0.3],
      shotgun: [1300, 1, 0.38, 90, 0.9, 0.28],
      pistol: [3800, 0.5, 0.1, 210, 0.35, 0.09],
      rocket: [900, 0.7, 0.6, 70, 0.6, 0.5],
    }[kind] ?? [3200, 0.55, 0.14, 160, 0.45, 0.12];
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = (kind === 'rocket' ? 0.5 : 0.8) + Math.random() * 0.3;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = P[0] / (1 + dist * 0.02);
    src.connect(f);
    this.env(f, t, P[1] * vol, P[2]);
    src.start(t, Math.random() * 0.5, 0.7);
    const o = this.ctx.createOscillator();
    o.frequency.setValueAtTime(P[3], t);
    o.frequency.exponentialRampToValueAtTime(40, t + 0.15);
    this.env(o, t, P[4] * vol, P[5]);
    o.start(t); o.stop(t + 0.55);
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
  // v1.2 : moteur de quad (une seule voix continue ; level 0 = silence, rpm 0 → 1).
  engine(level, rpm) {
    if (!this.ctx) return;
    if (!this.eng) {
      if (level <= 0) return;
      const ctx = this.ctx;
      const o = ctx.createOscillator(), o2 = ctx.createOscillator();
      o.type = 'sawtooth'; o2.type = 'square';
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = 500; f.Q.value = 2;
      const g = ctx.createGain();
      g.gain.value = 0;
      o.connect(f); o2.connect(f); f.connect(g); g.connect(this.master);
      o.start(); o2.start();
      this.eng = { o, o2, f, g };
    }
    const t = this.ctx.currentTime, hz = 34 + rpm * 75;
    this.eng.o.frequency.setTargetAtTime(hz, t, 0.08);
    this.eng.o2.frequency.setTargetAtTime(hz * 0.502, t, 0.08);
    this.eng.f.frequency.setTargetAtTime(380 + rpm * 1000, t, 0.1);
    this.eng.g.gain.setTargetAtTime(Math.max(0, level) * 0.08, t, 0.12);
  }
  throwNade() { this.tone(250, 0.06, 'triangle', 0.1); }
  radar() { [880, 1320, 880, 1320].forEach((f, i) => this.tone(f, 0.12, 'sine', 0.1, i * 0.15)); }
  alarm() { this.tone(330, 0.2, 'sawtooth', 0.12); this.tone(247, 0.3, 'sawtooth', 0.12, 0.2); }
}

// ---------- Musique générée en direct ----------
const NOTE = (n) => 440 * 2 ** ((n - 69) / 12); // numéro MIDI -> fréquence
const TRACKS = {
  // Menu : nappes lentes La mineur – Fa – Do – Sol, arpège doux.
  menu: { bpm: 72, chords: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]] },
  // Bataille : Ré mineur, batterie + basse, plus intense quand ça chauffe au trône.
  battle: { bpm: 112, chords: [[50, 53, 57], [50, 53, 57], [46, 50, 53], [48, 52, 55]] },
};

export class Music {
  constructor(sfx) {
    this.sfx = sfx;
    this.ctx = sfx.ctx;
    this.out = this.ctx.createGain();
    this.out.gain.value = sfx.musicVolume;
    this.out.connect(this.ctx.destination);
    this.track = null;
    this.intensity = 0;
    this.step = 0;
    this.next = 0;
    this.timer = null;
  }

  setVolume(v) { this.out.gain.setTargetAtTime(v, this.ctx.currentTime, 0.1); }
  setIntensity(v) { this.intensity = Math.max(0, Math.min(1, v)); }

  play(name) {
    if (this.track === name) return;
    this.track = name;
    this.step = 0;
    this.next = this.ctx.currentTime + 0.1;
    // Fondu au changement de morceau.
    this.out.gain.cancelScheduledValues(this.ctx.currentTime);
    this.out.gain.setValueAtTime(0.0001, this.ctx.currentTime);
    this.out.gain.linearRampToValueAtTime(this.sfx.musicVolume, this.ctx.currentTime + 1.5);
    if (!this.timer) this.timer = setInterval(() => this.schedule(), 50);
  }

  stop() { this.track = null; clearInterval(this.timer); this.timer = null; }

  schedule() {
    if (!this.track || this.ctx.state !== 'running') return;
    const tr = TRACKS[this.track];
    const sixteenth = 60 / tr.bpm / 4;
    while (this.next < this.ctx.currentTime + 0.25) {
      this.playStep(tr, this.step, this.next, sixteenth);
      this.step = (this.step + 1) % 64;
      this.next += sixteenth;
    }
  }

  voice(type, freq, t, dur, vol, cutoff = 4000, attack = 0.005) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = cutoff;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f); f.connect(g); g.connect(this.out);
    o.start(t); o.stop(t + dur + 0.05);
  }

  noiseHit(t, dur, vol, type, freq) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.sfx.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.out);
    src.start(t, Math.random() * 0.5, dur + 0.05);
  }

  kick(t, vol) {
    const o = this.ctx.createOscillator();
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.connect(g); g.connect(this.out);
    o.start(t); o.stop(t + 0.32);
  }

  playStep(tr, step, t, s16) {
    const bar = Math.floor(step / 16);
    const i = step % 16;
    const chord = tr.chords[bar % tr.chords.length];
    if (this.track === 'menu') {
      if (i === 0) for (const n of chord) {
        this.voice('sawtooth', NOTE(n), t, s16 * 16, 0.035, 900, 0.8);
        this.voice('sawtooth', NOTE(n) * 1.004, t, s16 * 16, 0.03, 700, 0.8);
      }
      if (i === 0) this.voice('sine', NOTE(chord[0] - 12), t, s16 * 16, 0.12, 400, 0.3);
      if (i % 2 === 0) {
        const n = chord[(i / 2) % 3] + 12 + (i >= 8 ? 12 : 0);
        this.voice('triangle', NOTE(n), t, s16 * 3, 0.045, 3000);
      }
      return;
    }
    // Bataille
    const k = this.intensity;
    if (i === 0 || i === 8 || i === 10) this.kick(t, 0.5);
    if (i === 4 || i === 12) this.noiseHit(t, 0.16, 0.22, 'bandpass', 1800);
    if (i % 2 === 0 || k > 0.5) this.noiseHit(t, 0.04, i % 2 === 0 ? 0.06 : 0.035, 'highpass', 7000);
    const bassPat = [0, 0, 12, 0, 0, 0, 7, 0, 0, 0, 12, 0, 10, 0, 7, 0];
    if (i % 2 === 0 || k > 0.7) this.voice('sawtooth', NOTE(chord[0] - 12 + bassPat[i]), t, s16 * 1.6, 0.09, 300 + k * 900);
    if (i === 0) for (const n of chord) this.voice('sawtooth', NOTE(n), t, s16 * 14, 0.02 + k * 0.015, 600 + k * 1200, 0.3);
    if (k > 0.4 && (i === 0 || i === 3 || i === 6)) this.voice('square', NOTE(chord[(i / 3) % 3] + 12), t, s16 * 2, 0.04 * k, 2200);
  }
}
