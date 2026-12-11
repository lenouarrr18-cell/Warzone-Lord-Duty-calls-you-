// Progression du joueur : XP, niveaux et titres (gardés dans le navigateur).
const KEY = 'lf_profile';
export const XP = { kill: 100, head: 25, regicide: 200, crown: 150, win: 400, round: 100 };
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

function checksum(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
}

export class Profile {
  constructor() {
    this.xp = 0;
    this.kills = 0;
    this.wins = 0;
    try { Object.assign(this, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* profil neuf */ }
    this.roundXp = 0;
  }
  save() {
    try { localStorage.setItem(KEY, JSON.stringify(this.data())); } catch { /* stockage indisponible */ }
  }
  data() { return { xp: this.xp, kills: this.kills, wins: this.wins }; }
  // Code de sauvegarde : permet de retrouver sa progression sur un autre appareil.
  exportCode() {
    const json = JSON.stringify(this.data());
    return `WL1-${btoa(json).replace(/=+$/, '')}-${checksum(json)}`;
  }
  importCode(code) {
    const m = /^WL1-([A-Za-z0-9+/]+)-([a-z0-9]+)$/.exec(String(code).trim());
    if (!m) return false;
    let json;
    try { json = atob(m[1]); } catch { return false; }
    if (checksum(json) !== m[2]) return false;
    let d;
    try { d = JSON.parse(json); } catch { return false; }
    if (![d.xp, d.kills, d.wins].every((v) => Number.isInteger(v) && v >= 0)) return false;
    Object.assign(this, { xp: d.xp, kills: d.kills, wins: d.wins });
    this.save();
    return true;
  }
  get info() { return levelInfo(this.xp); }
  // Ajoute de l'XP ; renvoie le nouveau niveau s'il y a eu une montée de niveau.
  add(amount) {
    const before = this.info.level;
    this.xp += amount;
    this.roundXp += amount;
    this.save();
    const after = this.info.level;
    return after > before ? after : 0;
  }
}
