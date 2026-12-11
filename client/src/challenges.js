// Défis du jour : 3 défis tirés au sort selon la date (les mêmes pour tout le monde ce jour-là).
import { mulberry32 } from '../../shared/rng.js';

const KEY = 'lf_daily';
const POOL = [
  { ev: 'kill', n: 10, text: 'Fais 10 éliminations', xp: 300 },
  { ev: 'kill', n: 20, text: 'Fais 20 éliminations', xp: 500 },
  { ev: 'head', n: 4, text: 'Réussis 4 tirs à la tête', xp: 350 },
  { ev: 'nade', n: 2, text: 'Élimine 2 ennemis à la grenade', xp: 350 },
  { ev: 'crown', n: 1, text: 'Prends le trône 1 fois', xp: 300 },
  { ev: 'crown', n: 3, text: 'Prends le trône 3 fois', xp: 500 },
  { ev: 'regicide', n: 1, text: 'Détrône un Seigneur', xp: 400 },
  { ev: 'strike', n: 1, text: 'Élimine un ennemi avec une frappe royale', xp: 450 },
  { ev: 'sniper', n: 3, text: 'Fais 3 éliminations au sniper', xp: 350 },
  { ev: 'smg', n: 6, text: 'Fais 6 éliminations au PM', xp: 350 },
  { ev: 'round', n: 2, text: 'Joue 2 manches jusqu\'au bout', xp: 300 },
  { ev: 'win', n: 1, text: 'Gagne une manche', xp: 500 },
];

export function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function pick(date) {
  const seed = [...date].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const rnd = mulberry32(seed);
  const out = [];
  const usedEv = new Set();
  while (out.length < 3) {
    const c = POOL[Math.floor(rnd() * POOL.length)];
    if (usedEv.has(c.ev)) continue;
    usedEv.add(c.ev);
    out.push(c);
  }
  return out;
}

export class Daily {
  constructor() { this.load(); }
  load() {
    const date = today();
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { /* rien */ }
    this.date = date;
    this.list = pick(date);
    this.progress = saved?.date === date ? saved.progress : [0, 0, 0];
  }
  save() {
    try { localStorage.setItem(KEY, JSON.stringify({ date: this.date, progress: this.progress })); } catch { /* rien */ }
  }
  // Enregistre un événement ; renvoie la liste des défis accomplis à l'instant.
  track(ev, n = 1) {
    if (today() !== this.date) this.load();
    const done = [];
    this.list.forEach((c, i) => {
      if (c.ev !== ev || this.progress[i] >= c.n) return;
      this.progress[i] = Math.min(c.n, this.progress[i] + n);
      if (this.progress[i] >= c.n) done.push(c);
    });
    if (done.length || this.list.some((c) => c.ev === ev)) this.save();
    return done;
  }
}
