// Progression partagée client/serveur : XP, niveaux, titres et défis du jour.
import { mulberry32 } from './rng.js';

export const XP = { kill: 100, head: 25, regicide: 200, crown: 150, win: 400, round: 100, top3: 150, revive: 75, duelwin: 150 };
const TITLES = [[1, 'Recrue'], [3, 'Soldat'], [6, 'Sergent'], [10, 'Chevalier'], [15, 'Baron'], [20, 'Vicomte'], [26, 'Comte'], [33, 'Marquis'], [40, 'Duc'], [50, 'Roi']];

export const xpForLevel = (l) => 300 + 120 * l; // XP pour passer du niveau l au niveau l+1

export function levelInfo(xp) {
  let level = 1;
  let rest = xp;
  while (rest >= xpForLevel(level)) { rest -= xpForLevel(level); level++; }
  return { level, into: rest, need: xpForLevel(level), title: titleOf(level) };
}

export function titleOf(level) {
  let t = TITLES[0][1];
  for (const [l, name] of TITLES) if (level >= l) t = name;
  return t;
}

// ---------- Défis du jour (date UTC : les mêmes pour tout le monde) ----------
export const POOL = [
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
  { ev: 'brwin', n: 1, text: 'Gagne une Final Battle (Battle Royale)', xp: 600 },
  { ev: 'top3', n: 2, text: 'Finis 2 fois dans le top 3 d\'une Final Battle', xp: 400 },
  { ev: 'revive', n: 3, text: 'Relève 3 coéquipiers en escouade', xp: 400 },
  { ev: 'duelwin', n: 2, text: 'Gagne 2 Duels de Seigneurs', xp: 500 },
  { ev: 'rocket', n: 2, text: 'Élimine 2 ennemis au lance-roquettes', xp: 400 },
  { ev: 'shotgun', n: 4, text: 'Fais 4 éliminations au fusil à pompe', xp: 350 },
];

// ---------- Duel de Seigneurs classé ----------
export const RATING_START = 1000;
export const TIERS = [
  { min: 0, name: 'Bronze', icon: '🥉' },
  { min: 1100, name: 'Argent', icon: '🥈' },
  { min: 1250, name: 'Or', icon: '🥇' },
  { min: 1400, name: 'Platine', icon: '💠' },
  { min: 1550, name: 'Diamant', icon: '💎' },
  { min: 1700, name: 'Légende', icon: '🔥' },
];
export function tierOf(rating) {
  let t = TIERS[0];
  for (const x of TIERS) if (rating >= x.min) t = x;
  const i = TIERS.indexOf(t);
  const next = TIERS[i + 1];
  return { ...t, index: i, next: next ? next.min : null };
}
// Saison classée = le mois en cours (UTC).
export const season = () => new Date().toISOString().slice(0, 7);
// Variation Elo : ma moyenne contre celle des adversaires.
export function eloDelta(mine, theirs, won, k = 32) {
  const expected = 1 / (1 + 10 ** ((theirs - mine) / 400));
  return Math.round(k * ((won ? 1 : 0) - expected));
}

export function today() {
  return new Date().toISOString().slice(0, 10);
}

export function dailyList(date = today()) {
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

// state = { date, progress: [a, b, c] } (modifié sur place). Renvoie les défis accomplis à l'instant.
export function trackDaily(state, ev, n = 1) {
  const date = today();
  if (state.date !== date) { state.date = date; state.progress = [0, 0, 0]; }
  const done = [];
  dailyList(date).forEach((c, i) => {
    if (c.ev !== ev || state.progress[i] >= c.n) return;
    state.progress[i] = Math.min(c.n, state.progress[i] + n);
    if (state.progress[i] >= c.n) done.push(c);
  });
  return done;
}
