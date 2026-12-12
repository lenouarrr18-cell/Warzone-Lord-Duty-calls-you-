// Une salle de jeu : le serveur est l'autorité sur les dégâts, les morts, le trône et le score.
// v0.7 : salons privés (lobby + chef de salon), escouades (à terre / relever), armure, nouvelles armes, duel classé.
import { getMap, MAPS, FORT_HALF, inLava } from '../shared/map.js';
import * as C from '../shared/constants.js';
import { WEAPONS, WEAPON_ORDER, CLASSIC_LOADOUT, damageAt } from '../shared/weapons.js';
import { raycastBoxes, rayGround, rayPlayer, stepProjectile, surfaceHeight } from '../shared/physics.js';
import { BotBrain } from './bot.js';
import { BattleRoyale } from './battleroyale.js';
import { Garage } from './vehicles.js';
import { levelInfo, eloDelta, RATING_START } from '../shared/progression.js';

const COLORS = [
  '#e74c3c', '#3498db', '#2ecc71', '#f1c40f', '#9b59b6', '#e67e22', '#1abc9c', '#ff6b9d',
  '#ecf0f1', '#5d6d7e', '#c0392b', '#16a085', '#d35400', '#8e44ad', '#27ae60', '#2980b9',
  '#a3e048', '#f78fb3', '#63cdda', '#cf6a87',
];
const BOT_NAMES = [
  'Baron Rouge', 'Le Corbeau', 'Sire Mortier', 'Duchesse Kalash', 'Grognard',
  'Comte Shrapnel', 'Marquis Bazooka', 'Vicomte Ricochet', 'Dame Grenade', 'Chevalier Tonnerre',
  'Capitaine Fumée', 'Lady Gâchette', 'Sergent Béton', 'Prince Obus', 'Major Tempête',
];
const TEAM_PALETTES = [
  ['#f5c542', '#e8a317', '#ffd76a', '#d4a93a', '#f0b429', '#ffe08a', '#c99a2e', '#ffcf4d', '#e6c35c', '#b8860b', '#fff0a8', '#daa520'],
  ['#e74c3c', '#c0392b', '#ff6b6b', '#d35454', '#a93226', '#ff8a80', '#b03a2e', '#e55039', '#ff4757', '#c44569', '#ff9f9f', '#8e1b1b'],
];
// Variantes claires / foncées de la couleur de chaque escouade.
function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => Math.round(k >= 0 ? c + (255 - c) * k : c * (1 + k)));
  return `#${ch.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}
const SQUAD_PALETTES = C.SQUAD_COLORS.map((c) => [c, shade(c, -0.25), shade(c, 0.35), shade(c, -0.45), shade(c, 0.55), shade(c, 0.15)]);
let nextId = 1;

const r2 = (v) => Math.round(v * 100) / 100;
const r3 = (v) => Math.round(v * 1000) / 1000;
const now = () => performance.now();
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;

export function sanitizeName(name) {
  const s = String(name ?? '').replace(/[<>&"'`\u0000-\u001f]/g, '').trim().slice(0, 16);
  return s || 'Soldat';
}

export class Room {
  constructor(name, mode = 'ffa', opts = {}) {
    this.name = name;
    this.private = !!opts.private;
    this.hostId = null;
    this.cfg = { bots: 2, map: -1, squad: 3, diff: C.BOT_DIFF_PUBLIC };
    this.assist = 0; // aide adaptative (0 → 1) quand les humains meurent souvent face aux bots
    this.mapId = 0;
    this.map = getMap(0);
    this.players = new Map();
    this.lordId = null;
    this.capper = null;
    this.capProgress = 0;
    this.contested = false;
    this.phase = this.private ? 'lobby' : 'play';
    this.endAt = 0;
    this.emptySince = now();
    this.rosterTimer = 0;
    this.nades = [];
    this.shells = [];
    this.rockets = [];
    this.nadeId = 1;
    this.garage = new Garage(this);
    this.applyMode(mode);
  }

  applyMode(mode) {
    this.mode = C.MODES.includes(mode) ? mode : 'ffa';
    this.squads = this.mode === 'brsquad';
    this.duel = this.mode === 'duel';
    this.teamMode = ['coop', 'teams', 'duel', 'brsquad'].includes(this.mode);
    this.br = C.BR_MODES.includes(this.mode) ? new BattleRoyale(this) : null;
    this.garage.reset(this.map, !!this.br);
  }

  winTarget() {
    if (this.br) return 10;
    if (this.duel) return C.WIN_TRIBUTE_DUEL;
    return this.teamMode ? C.WIN_TRIBUTE_TEAM : C.WIN_TRIBUTE;
  }

  squadSize() { return this.private ? this.cfg.squad : 3; }
  teamCount() { return this.squads ? C.squadCount(this.squadSize()) : this.teamMode ? 2 : 0; }
  botScale() { return this.private ? C.BOT_SCALE[this.cfg.bots] : 1; }
  // Paramètres de difficulté effectifs, aide adaptative incluse.
  botDiff() {
    const base = C.BOT_DIFF[this.private ? this.cfg.diff : C.BOT_DIFF_PUBLIC] ?? C.BOT_DIFF[1];
    const a = this.assist;
    return { spread: base.spread * (1 + a * 0.8), react: base.react * (1 + a * 0.5), turn: base.turn * (1 - a * 0.3), dmg: base.dmg * (1 - a * 0.35), burst: base.burst * (1 - a * 0.3) };
  }

  humanCount() {
    let n = 0;
    for (const p of this.players.values()) if (!p.isBot) n++;
    return n;
  }

  pickColor(team) {
    const used = new Set([...this.players.values()].map((p) => p.color));
    const pal = this.squads && team >= 0 ? SQUAD_PALETTES[team % SQUAD_PALETTES.length] : team >= 0 ? TEAM_PALETTES[team] : COLORS;
    return pal.find((c) => !used.has(c)) ?? pal[Math.floor(Math.random() * pal.length)];
  }

  isEnemy(a, b) {
    return a !== b && (!this.teamMode || a.team !== b.team);
  }

  teamTribute(team) {
    let s = 0;
    for (const p of this.players.values()) if (p.team === team) s += p.tribute;
    return s;
  }

  // Équipe d'un nouveau joueur humain.
  humanTeam(exclude = null) {
    if (this.mode === 'ffa' || this.mode === 'br') return -1;
    if (this.mode === 'coop') return 0;
    const others = [...this.players.values()].filter((p) => p !== exclude && p.team >= 0);
    if (this.squads) {
      // Les potes restent ensemble : on complète d'abord l'escouade qui a déjà des humains.
      const n = this.teamCount();
      const size = this.squadSize();
      const h = Array(n).fill(0);
      for (const p of others) if (!p.isBot && p.team < n) h[p.team]++;
      let best = -1;
      for (let t = 0; t < n; t++) if (h[t] < size && (best < 0 || h[t] > h[best])) best = t;
      if (best >= 0) return best;
      return h.indexOf(Math.min(...h));
    }
    const h = [0, 0];
    const all = [0, 0];
    for (const p of others) {
      if (p.team > 1) continue;
      all[p.team]++;
      if (!p.isBot) h[p.team]++;
    }
    if (h[0] !== h[1]) return h[0] < h[1] ? 0 : 1;
    return all[0] <= all[1] ? 0 : 1;
  }

  makePlayer(name, isBot, ws, team = -1, level = 0) {
    const p = {
      id: nextId++, name, isBot, ws, team, level, color: this.pickColor(team), lastSay: 0,
      x: 0, y: 0, z: 0, vy: 0, onGround: true, yaw: 0, pitch: 0,
      hp: C.MAX_HP, alive: false, respawnAt: 0, protectUntil: 0,
      weapon: 'rifle', ammo: {}, reloadUntil: 0, lastShot: 0, owned: [...CLASSIC_LOADOUT],
      kills: 0, deaths: 0, tribute: 0, armor: 0,
      downed: false, downedBy: null, reviveProg: 0,
      nades: C.NADE_COUNT, lastNade: 0, strikeReady: 0, radarReady: 0,
      history: [], lastStateAt: now(), msgBudget: 0,
      brain: isBot ? new BotBrain() : null,
    };
    for (const k of WEAPON_ORDER) p.ammo[k] = WEAPONS[k].mag;
    this.players.set(p.id, p);
    return p;
  }

  welcomeFor(p) {
    return {
      t: 'welcome', id: p.id, room: this.name, st: now(), mode: this.mode, team: p.team, map: this.mapId,
      win: this.winTarget(), loot: this.br && this.phase !== 'lobby' ? this.br.lootList() : null,
      lobby: this.phase === 'lobby' ? 1 : 0, priv: this.private ? 1 : 0, squad: this.squadSize(),
    };
  }

  addHuman(ws, rawName, rawLevel, rawSkin, account = null) {
    const level = account ? levelInfo(account.xp).level : Math.max(0, Math.min(99, Math.floor(Number(rawLevel) || 0)));
    const p = this.makePlayer(account ? account.name : sanitizeName(rawName), false, ws, this.humanTeam(), level);
    p.account = account;
    p.skin = Math.max(0, Math.min(C.SKIN_COUNT - 1, Math.floor(Number(rawSkin) || 0)));
    if (this.private && !this.players.has(this.hostId)) this.hostId = p.id;
    this.send(p, this.welcomeFor(p));
    if (this.phase === 'lobby') {
      p.alive = false;
      p.respawnAt = Infinity;
    } else if (this.br && (this.phase !== 'play' || !this.br.canJoin())) {
      // Manche de Battle Royale déjà lancée : on regarde jusqu'à la prochaine.
      p.alive = false;
      p.hp = 0;
      p.respawnAt = Infinity;
      this.send(p, { t: 'spectate' });
    } else this.spawn(p);
    this.balanceBots();
    this.broadcastRoster();
    this.broadcastLobby();
    this.broadcast({ t: 'feed', msg: `${p.name} rejoint ${this.phase === 'lobby' ? 'le salon' : 'la bataille'}` });
    return p;
  }

  removePlayer(id) {
    const p = this.players.get(id);
    if (!p) return;
    this.garage.exit(p, false);
    this.players.delete(id);
    if (this.lordId === id) { this.lordId = null; this.capper = null; this.capProgress = 0; this.capSide = null; }
    if (this.capper === id) { this.capper = null; }
    if (!p.isBot) this.broadcast({ t: 'feed', msg: `${p.name} quitte la bataille` });
    if (this.hostId === id) {
      const next = [...this.players.values()].find((q) => !q.isBot);
      this.hostId = next ? next.id : null;
      if (next) this.broadcast({ t: 'feed', msg: `${next.name} devient chef du salon 👑` });
    }
    if (this.humanCount() === 0) this.emptySince = now();
    if (this.squads && this.phase === 'play' && p.team >= 0) this.checkSquad(p.team);
    if (this.br && this.phase === 'play') this.br.checkEnd();
    this.balanceBots();
    this.broadcastRoster();
    this.broadcastLobby();
  }

  // Nombre de bots voulu par équipe (clé -1 = chacun pour soi).
  botTargets() {
    const want = { '-1': 0 };
    const humans = [...this.players.values()].filter((p) => !p.isBot);
    const n = humans.length;
    if (n === 0 || this.phase === 'lobby') return want;
    const scale = this.botScale();
    // Pendant une manche de Battle Royale, on ne rajoute pas de bots (ils arriveraient en plein combat).
    const frozen = this.br && this.phase === 'play' && !this.br.canJoin();
    if (frozen) {
      for (const p of this.players.values()) if (p.isBot) want[p.team] = (want[p.team] ?? 0) + 1;
      return want;
    }
    const hIn = (t) => humans.filter((p) => p.team === t).length;
    if (this.mode === 'ffa') want['-1'] = Math.max(0, Math.round(C.BOT_FILL * scale) - n);
    else if (this.mode === 'br') want['-1'] = Math.max(0, Math.round(C.BR_FILL * scale) - n);
    else if (this.mode === 'coop') {
      want[0] = scale ? Math.max(0, 3 - n) : 0;
      want[1] = Math.max(2, Math.round(Math.min(12, Math.max(4, n * 2 + 2)) * (scale || 0.5)));
    } else if (this.mode === 'teams') {
      const size = Math.max(Math.round(3 * scale), hIn(0), hIn(1));
      for (const t of [0, 1]) want[t] = size - hIn(t);
    } else if (this.duel) {
      for (const t of [0, 1]) want[t] = scale ? Math.max(0, 2 - hIn(t)) : 0;
    } else if (this.squads) {
      const count = this.teamCount();
      const size = this.squadSize();
      const withHumans = [];
      for (let t = 0; t < count; t++) if (hIn(t)) withHumans.push(t);
      // « Aucun » = aucun bot, même pour compléter une escouade.
      if (scale) {
        const nTeams = Math.min(count, Math.max(withHumans.length, Math.round(count * Math.min(1, scale))));
        const chosen = [...withHumans];
        for (let t = 0; t < count && chosen.length < nTeams; t++) if (!chosen.includes(t)) chosen.push(t);
        for (const t of chosen) want[t] = Math.max(0, size - hIn(t));
      }
    }
    return want;
  }

  balanceBots() {
    const want = this.botTargets();
    const teams = new Set([...Object.keys(want).map(Number), ...[...this.players.values()].filter((p) => p.isBot).map((p) => p.team)]);
    for (const team of teams) {
      const target = want[team] ?? 0;
      const bots = [...this.players.values()].filter((p) => p.isBot && p.team === team);
      while (bots.length < target) {
        const usedNames = new Set([...this.players.values()].map((b) => b.name));
        const name = BOT_NAMES.find((nm) => !usedNames.has(nm)) ?? `Mercenaire ${nextId}`;
        const b = this.makePlayer(name, true, null, team);
        b.skin = Math.floor(Math.random() * 6);
        bots.push(b);
        if (this.phase !== 'lobby') this.spawn(b);
      }
      while (bots.length > target) {
        const b = bots.pop();
        this.players.delete(b.id);
        if (this.lordId === b.id) { this.lordId = null; this.capper = null; this.capProgress = 0; this.capSide = null; }
        if (this.capper === b.id) { this.capper = null; this.capProgress = 0; this.capSide = null; }
      }
    }
  }

  spawn(p) {
    let best = null;
    let bestScore = -Infinity;
    for (const s of this.map.spawns) {
      let minD = 200;
      for (const q of this.players.values()) {
        if (!q.alive || !this.isEnemy(p, q)) continue;
        minD = Math.min(minD, Math.hypot(q.x - s.x, q.z - s.z));
      }
      const score = minD + Math.random() * 8;
      if (score > bestScore) { bestScore = score; best = s; }
    }
    if (this.br) best = this.br.spawnPoint(p) ?? best;
    const t = now();
    p.x = best.x; p.y = 0; p.z = best.z; p.vy = 0; p.onGround = true;
    p.yaw = Math.atan2(p.x, p.z); // regarde vers la forteresse
    p.pitch = 0;
    this.garage.exit(p, false);
    p.hp = C.MAX_HP; p.alive = true;
    p.armor = 0; p.downed = false; p.downedBy = null; p.reviveProg = 0;
    p.protectUntil = t + C.SPAWN_PROTECTION * 1000;
    p.reloadUntil = 0;
    for (const k of WEAPON_ORDER) p.ammo[k] = WEAPONS[k].mag;
    p.nades = C.NADE_COUNT;
    p.owned = [...CLASSIC_LOADOUT];
    if (!p.owned.includes(p.weapon)) p.weapon = 'rifle';
    p.history = [];
    p.lastStateAt = t;
    if (p.brain) p.brain.reset();
    if (this.br) this.br.loadout(p);
    this.send(p, { t: 'spawn', x: p.x, y: p.y, z: p.z, yaw: r3(p.yaw), own: p.owned, w: p.weapon, nades: p.nades });
  }

  onMessage(p, msg) {
    // Limite anti-flood très simple.
    p.msgBudget++;
    if (p.msgBudget > 120) return;
    switch (msg.t) {
      case 'state': return this.onState(p, msg);
      case 'shoot': return p.downed ? undefined : this.onShoot(p, msg);
      case 'reload': return p.downed ? undefined : this.startReload(p);
      case 'nade': return p.downed ? undefined : this.onNade(p, msg);
      case 'say': return this.onSay(p, msg);
      case 'mark': return this.onMark(p, msg);
      case 'lobbycfg': return this.onLobbyCfg(p, msg);
      case 'start': return this.onStart(p);
      case 'lvl':
        if (!p.account && msg.lvl > p.level && msg.lvl <= Math.min(99, p.level + 1)) { p.level = msg.lvl; this.broadcastRoster(); }
        return;
      case 'power':
        if (p.downed) return;
        if (Number.isFinite(msg.x) && Number.isFinite(msg.z)) this.usePower(p, msg.p, msg.x, msg.z);
        else this.usePower(p, msg.p, p.x, p.z);
        return;
      case 'weapon':
        if (WEAPONS[msg.w] && p.weapon !== msg.w && p.owned.includes(msg.w) && !p.downed) { p.weapon = msg.w; p.reloadUntil = 0; }
        return;
      case 'veh': return this.garage.onMessage(p, msg);
      case 'ping': return this.send(p, { t: 'pong', c: msg.c, s: now() });
      default:
    }
  }

  // ---------- Salon privé ----------
  lobbyState() {
    return {
      t: 'lobby', code: this.name, host: this.hostId, mode: this.mode, cfg: this.cfg, phase: this.phase,
      players: [...this.players.values()].filter((q) => !q.isBot).map((q) => [q.id, q.name, q.level, q.account ? 1 : 0, q.team]),
    };
  }

  broadcastLobby() {
    if (this.private) this.broadcast(this.lobbyState());
  }

  onLobbyCfg(p, m) {
    if (!this.private || p.id !== this.hostId || this.phase !== 'lobby') return;
    if (C.MODES.includes(m.mode) && m.mode !== this.mode) {
      this.applyMode(m.mode);
      for (const q of this.players.values()) q.team = -1;
      for (const q of this.players.values()) { q.team = this.humanTeam(q); q.color = null; }
      for (const q of this.players.values()) q.color = this.pickColor(q.team);
      for (const q of this.players.values()) this.send(q, { t: 'mode', mode: this.mode, team: q.team, win: this.winTarget(), squad: this.squadSize() });
    }
    const map = Math.floor(Number(m.map));
    if (map >= -1 && map < MAPS.length) this.cfg.map = map;
    const bots = Math.floor(Number(m.bots));
    if (bots >= 0 && bots < C.BOT_LEVELS.length) this.cfg.bots = bots;
    const diff = Math.floor(Number(m.diff));
    if (diff >= 0 && diff < C.BOT_DIFFS.length) this.cfg.diff = diff;
    const sq = Math.floor(Number(m.squad));
    if (C.SQUAD_SIZES.includes(sq) && sq !== this.cfg.squad) {
      this.cfg.squad = sq;
      if (this.squads) {
        for (const q of this.players.values()) q.team = -1;
        for (const q of this.players.values()) { q.team = this.humanTeam(q); q.color = this.pickColor(q.team); }
        for (const q of this.players.values()) this.send(q, { t: 'mode', mode: this.mode, team: q.team, win: this.winTarget(), squad: this.squadSize() });
      }
    }
    this.broadcastRoster();
    this.broadcastLobby();
  }

  onStart(p) {
    if (!this.private || p.id !== this.hostId || this.phase !== 'lobby') return;
    this.startRound();
  }

  toLobby() {
    this.phase = 'lobby';
    for (const p of [...this.players.values()]) if (p.isBot) this.players.delete(p.id);
    for (const p of this.players.values()) {
      p.alive = false; p.downed = false; p.respawnAt = Infinity;
      p.kills = 0; p.deaths = 0; p.tribute = 0;
    }
    this.lordId = null; this.capper = null; this.capSide = null; this.capProgress = 0;
    this.nades = []; this.shells = []; this.rockets = [];
    this.broadcastRoster();
    this.broadcastLobby();
  }

  onState(p, m) {
    if (!p.alive || this.phase !== 'play') return;
    if (![m.x, m.y, m.z, m.yaw, m.pitch].every(Number.isFinite)) return;
    const t = now();
    const dt = (t - p.lastStateAt) / 1000;
    p.lastStateAt = t;
    if (p.veh) { this.garage.onDriverState(p, m, dt); return; }
    const dist = Math.hypot(m.x - p.x, m.z - p.z);
    const crouch = p.downed ? 0 : [0, 1, 2].includes(m.c) ? m.c : 0;
    const maxDist = (p.downed ? C.DOWN_SPEED * 2 : crouch === 2 ? C.SLIDE_SPEED * 1.2 : C.SPRINT_SPEED * 1.3) * Math.max(dt, 0.034) + 0.8;
    const out = Math.abs(m.x) > 71 || Math.abs(m.z) > 71 || m.y < -1 || m.y > 30;
    if (dist > maxDist || out) {
      this.send(p, { t: 'correct', x: r2(p.x), y: r2(p.y), z: r2(p.z) });
      return;
    }
    p.x = m.x; p.y = m.y; p.z = m.z;
    p.crouch = crouch;
    p.yaw = m.yaw;
    p.pitch = Math.max(-1.55, Math.min(1.55, m.pitch));
  }

  startReload(p) {
    const w = WEAPONS[p.weapon];
    if (!p.alive || p.reloadUntil || p.ammo[p.weapon] >= w.mag) return;
    p.reloadUntil = now() + w.reload * 1000;
  }

  finishReload(p, t) {
    if (p.reloadUntil && t >= p.reloadUntil) {
      p.ammo[p.weapon] = WEAPONS[p.weapon].mag;
      p.reloadUntil = 0;
    }
  }

  onShoot(p, m) {
    if (!WEAPONS[m.w] || !Array.isArray(m.o) || !Array.isArray(m.d)) return;
    if (![...m.o, ...m.d, m.ct].every(Number.isFinite)) return;
    if (!p.owned.includes(m.w)) return;
    if (p.weapon !== m.w) { p.weapon = m.w; p.reloadUntil = 0; }
    const t = now();
    const eye = [p.x, p.y + C.EYE_HEIGHT, p.z];
    const o = Math.hypot(m.o[0] - eye[0], m.o[1] - eye[1], m.o[2] - eye[2]) < 2 ? m.o : eye;
    const len = Math.hypot(m.d[0], m.d[1], m.d[2]);
    if (len < 0.5) return;
    const d = [m.d[0] / len, m.d[1] / len, m.d[2] / len];
    const rewindT = Math.max(t - C.MAX_REWIND_MS, Math.min(t, m.ct));
    this.tryFire(p, o, d, rewindT, 0.75);
  }

  // Tir validé par le serveur (cadence, munitions), utilisé par les humains et les bots.
  tryFire(p, o, d, rewindT, tolerance = 1) {
    if (this.phase !== 'play' || !p.alive || p.downed || p.veh) return false;
    const t = now();
    this.finishReload(p, t);
    if (p.reloadUntil) return false;
    const w = WEAPONS[p.weapon];
    if (t - p.lastShot < (60000 / w.rpm) * tolerance) return false;
    if (p.ammo[p.weapon] <= 0) { this.startReload(p); return false; }
    p.ammo[p.weapon]--;
    p.lastShot = t;
    this.fire(p, o, d, w, rewindT);
    return true;
  }

  // Premier joueur ennemi touché par un rayon (avec retour dans le temps pour compenser la latence).
  traceRay(p, o, d, maxT, rewindT) {
    let hitT = Math.min(raycastBoxes(o, d, this.map.boxes, maxT), rayGround(o, d), maxT);
    let target = null;
    let head = false;
    for (const q of this.players.values()) {
      if (!q.alive || !this.isEnemy(p, q)) continue;
      const pos = rewindT != null ? this.positionAt(q, rewindT) : q;
      // Un joueur à terre est plus bas : on décale la boîte de tir.
      const r = rayPlayer(o, d, pos.x, pos.y - (q.downed ? 1 : 0), pos.z, q.crouch ? C.CROUCH_DROP : 0);
      if (r && r.t < hitT) { hitT = r.t; target = q; head = r.head; }
    }
    return { hitT, target, head };
  }

  fire(p, o, d, w, rewindT) {
    if (w.rocket) {
      // Le lance-roquettes tire un projectile (pas instantané).
      this.rockets.push({ id: this.nadeId++, owner: p.id, x: o[0] + d[0] * 0.8, y: o[1] + d[1] * 0.8 - 0.1, z: o[2] + d[2] * 0.8, d, dist: 0 });
      this.broadcast({ t: 'shot', id: p.id, w: w.id, o: o.map(r2), e: o.map(r2), h: 0 }, p);
      return;
    }
    if (w.pellets) {
      // Fusil à pompe : plusieurs plombs, dégâts additionnés par cible.
      const per = new Map();
      const vehDmg = new Map();
      for (let i = 0; i < w.pellets; i++) {
        const pd = [d[0] + gauss() * w.pelletSpread, d[1] + gauss() * w.pelletSpread, d[2] + gauss() * w.pelletSpread];
        const l = Math.hypot(...pd);
        const dd = pd.map((v) => v / l);
        const { hitT, target, head } = this.traceRay(p, o, dd, w.range, rewindT);
        const vh = this.garage.trace(p, o, dd, hitT);
        if (vh.v) { vehDmg.set(vh.v, (vehDmg.get(vh.v) ?? 0) + damageAt(w, vh.t)); continue; }
        if (!target) continue;
        const cur = per.get(target) ?? { dmg: 0, head: false };
        cur.dmg += damageAt(w, hitT) * (head ? w.headMult : 1);
        cur.head ||= head;
        per.set(target, cur);
      }
      const { hitT } = this.traceRay(p, o, d, w.range, rewindT);
      const e = [o[0] + d[0] * hitT, o[1] + d[1] * hitT, o[2] + d[2] * hitT];
      this.broadcast({ t: 'shot', id: p.id, w: w.id, o: o.map(r2), e: e.map(r2), h: per.size ? 1 : 0 }, p);
      for (const [target, { dmg, head }] of per) this.damage(target, p, this.scaleDmg(p, target, dmg), head);
      for (const [v, dmg] of vehDmg) this.garage.damage(v, p, dmg * C.QUAD_GUN_MULT);
      return;
    }
    const tr = this.traceRay(p, o, d, w.range, rewindT);
    const vh = this.garage.trace(p, o, d, tr.hitT);
    const hitT = vh.v ? vh.t : tr.hitT, target = vh.v ? null : tr.target, head = tr.head;
    const e = [o[0] + d[0] * hitT, o[1] + d[1] * hitT, o[2] + d[2] * hitT];
    this.broadcast({ t: 'shot', id: p.id, w: w.id, o: o.map(r2), e: e.map(r2), h: target || vh.v ? 1 : 0 }, p);
    if (vh.v) this.garage.damage(vh.v, p, this.scaleDmg(p, vh.v, damageAt(w, hitT)) * C.QUAD_GUN_MULT);
    if (target) this.damage(target, p, this.scaleDmg(p, target, damageAt(w, hitT) * (head ? w.headMult : 1)), head);
  }

  scaleDmg(p, target, dmg) {
    if (p.isBot) dmg *= this.botDiff().dmg;
    if (this.br && p.isBot && target.isBot) dmg *= 0.3; // manches plus longues entre bots
    return dmg;
  }

  positionAt(q, t) {
    const h = q.history;
    if (!h.length || t >= h[h.length - 1].t) return q;
    if (t <= h[0].t) return h[0];
    for (let i = h.length - 2; i >= 0; i--) {
      if (h[i].t <= t) {
        const a = h[i];
        const b = h[i + 1];
        const k = (t - a.t) / (b.t - a.t || 1);
        return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k };
      }
    }
    return q;
  }

  // Peut-on mettre ce joueur « à terre » au lieu de l'éliminer ? (escouades : il faut un coéquipier debout)
  canDown(p) {
    if (!this.squads || p.downed) return false;
    for (const q of this.players.values()) if (q !== p && q.team === p.team && q.alive && !q.downed) return true;
    return false;
  }

  // v0.9 — la lave brûle ceux qui marchent dedans (pas ceux qui sautent par-dessus).
  updateLava(dt) {
    if (!this.map.lava?.length) return;
    for (const p of this.players.values()) {
      if (!p.alive || p.y > 0.35) continue;
      const l = inLava(this.map, p.x, p.z);
      if (!l) { p.lavaAcc = 0; continue; }
      // Brûlure par à-coups (2 fois par seconde) plutôt qu'un message à chaque tick.
      p.lavaAcc = (p.lavaAcc ?? 0.45) + dt;
      if (p.lavaAcc >= 0.5) { p.lavaAcc -= 0.5; this.damage(p, p, C.LAVA_DPS * 0.5, false, 'lava', [l.x, 0, l.z]); }
    }
  }

  damage(target, attacker, amount, head, cause = 'gun', src = null) {
    const t = now();
    if (!target.alive || t < target.protectUntil) return;
    // L'armure encaisse une partie des dégâts (pas ceux de la zone ni de l'hémorragie).
    if (target.armor > 0 && !target.downed && cause !== 'zone' && cause !== 'lava') {
      const a = Math.min(target.armor, amount * C.ARMOR_ABSORB);
      target.armor -= a;
      amount -= a;
    }
    target.hp -= amount;
    const fatal = target.hp <= 0;
    const down = fatal && this.canDown(target);
    const kill = fatal && !down;
    if (attacker !== target) this.send(attacker, { t: 'hit', v: target.id, dmg: Math.round(amount), head: head ? 1 : 0, kill: kill ? 1 : 0, down: down ? 1 : 0 });
    const sx = src ? src[0] : attacker.x;
    const sz = src ? src[2] : attacker.z;
    this.send(target, { t: 'hurt', by: attacker.id, dmg: Math.round(amount), fx: r2(sx), fz: r2(sz), ar: Math.round(target.armor) });
    if (target.brain && attacker !== target) target.brain.onHurt(attacker.id);
    if (down) this.knock(target, attacker, cause);
    else if (kill) this.kill(target, target.downed && target.downedBy && attacker === target ? this.players.get(target.downedBy) ?? attacker : attacker, head, cause);
  }

  // Escouades : joueur à terre (il rampe et peut être relevé par un coéquipier).
  knock(p, attacker, cause) {
    this.garage.exit(p, true);
    p.downed = true;
    p.hp = C.MAX_HP;
    p.downedBy = attacker !== p ? attacker.id : null;
    p.reviveProg = 0;
    p.reloadUntil = 0;
    this.broadcast({ t: 'down', k: attacker.id, v: p.id, c: cause });
    this.checkSquad(p.team);
  }

  // Si toute l'escouade est à terre, elle est éliminée.
  checkSquad(team) {
    if (!this.squads) return;
    const members = [...this.players.values()].filter((q) => q.team === team);
    if (members.some((q) => q.alive && !q.downed)) return;
    for (const q of members) {
      if (q.alive && q.downed) this.kill(q, this.players.get(q.downedBy) ?? q, false, 'bleed');
    }
  }

  kill(victim, killer, head, cause = 'gun') {
    if (!victim.alive) return;
    this.garage.exit(victim, false);
    victim.alive = false;
    victim.hp = 0;
    victim.downed = false;
    victim.deaths++;
    victim.respawnAt = now() + C.RESPAWN_TIME * 1000;
    const regicide = this.lordId === victim.id;
    const self = killer === victim;
    if (!victim.isBot && killer.isBot) this.assist = Math.min(C.ASSIST_MAX, this.assist + C.ASSIST_PER_DEATH);
    else if (victim.isBot && !killer.isBot) this.assist = Math.max(0, this.assist - C.ASSIST_PER_KILL);
    if (!self) {
      killer.kills++;
      killer.tribute += this.br ? 1 : C.KILL_TRIBUTE; // en Battle Royale, le « tribut » compte les éliminations
    }
    if (regicide) {
      if (!self && !this.br) killer.tribute += C.REGICIDE_BONUS;
      this.lordId = null;
      this.capper = null;
      this.capSide = null;
      this.capProgress = 0;
    }
    this.broadcast({ t: 'kill', k: killer.id, v: victim.id, head: head ? 1 : 0, reg: regicide ? 1 : 0, c: cause });
    if (!self && killer.account) {
      const ev = [['kill', 'Élimination']];
      if (head) ev.push(['head', 'Tir à la tête']);
      if (regicide) ev.push(['regicide', 'Régicide']);
      if (cause === 'nade' || cause === 'strike' || cause === 'rocket') ev.push([cause, '']);
      else if (cause === 'gun' && ['sniper', 'smg', 'shotgun'].includes(killer.weapon)) ev.push([killer.weapon, '']);
      this.reward(killer, ev);
    }
    if (this.br) {
      victim.respawnAt = Infinity;
      this.br.onDeath(victim);
    }
    if (this.squads && victim.team >= 0) this.checkSquad(victim.team);
    this.broadcastRoster();
    this.checkWin(killer);
  }

  // ---------- Grenades, roquettes et explosions ----------
  onNade(p, m) {
    if (!Array.isArray(m.o) || !Array.isArray(m.d) || ![...m.o, ...m.d].every(Number.isFinite)) return;
    const eye = [p.x, p.y + C.EYE_HEIGHT, p.z];
    const o = Math.hypot(m.o[0] - eye[0], m.o[1] - eye[1], m.o[2] - eye[2]) < 2 ? m.o : eye;
    const len = Math.hypot(m.d[0], m.d[1], m.d[2]);
    if (len < 0.5) return;
    this.throwNade(p, o, [m.d[0] / len, m.d[1] / len, m.d[2] / len]);
  }

  throwNade(p, o, d) {
    const t = now();
    if (this.phase !== 'play' || !p.alive || p.downed || p.nades <= 0 || t - p.lastNade < 900) return false;
    p.nades--;
    p.lastNade = t;
    let x = o[0] + d[0] * 0.6, y = o[1] + d[1] * 0.6, z = o[2] + d[2] * 0.6;
    if (raycastBoxes(o, d, this.map.boxes, 0.7) < 0.7) { [x, y, z] = o; }
    this.nades.push({
      id: this.nadeId++, owner: p.id, x, y, z,
      vx: d[0] * C.NADE_SPEED, vy: d[1] * C.NADE_SPEED + 2.5, vz: d[2] * C.NADE_SPEED,
      explodeAt: t + C.NADE_FUSE * 1000,
    });
    this.broadcast({ t: 'throw', id: p.id });
    return true;
  }

  explode(x, y, z, radius, maxDmg, ownerId, cause) {
    this.broadcast({ t: 'boom', x: r2(x), y: r2(y), z: r2(z), k: cause });
    const owner = this.players.get(ownerId);
    if (this.phase !== 'play') return;
    this.garage.blast(x, y, z, radius, maxDmg, owner ?? null, cause);
    if (!owner) return;
    const c = [x, y, z];
    for (const q of [...this.players.values()]) {
      if (!q.alive || (q !== owner && !this.isEnemy(owner, q))) continue;
      const tx = q.x, ty = q.y + (q.downed ? 0.3 : 1), tz = q.z;
      const dist = Math.hypot(tx - x, ty - y, tz - z);
      if (dist >= radius) continue;
      let dmg = maxDmg * Math.pow(1 - dist / radius, 0.7);
      if (dist > 0.3) {
        const d = [(tx - x) / dist, (ty - y) / dist, (tz - z) / dist];
        if (raycastBoxes(c, d, this.map.boxes, dist) < dist - 0.2) dmg *= 0.25;
      }
      if (q === owner) dmg *= 0.5;
      if (owner.isBot && q !== owner) dmg *= this.botDiff().dmg + 0.2;
      if (dmg >= 1) this.damage(q, owner, dmg, false, cause, c);
    }
  }

  updateRockets(dt) {
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i];
      const step = C.ROCKET_SPEED * dt;
      const o = [r.x, r.y, r.z];
      let hit = Math.min(raycastBoxes(o, r.d, this.map.boxes, step), rayGround(o, r.d));
      const owner = this.players.get(r.owner);
      for (const q of this.players.values()) {
        if (!q.alive || q.id === r.owner || (owner && !this.isEnemy(owner, q))) continue;
        const h = rayPlayer(o, r.d, q.x, q.y - (q.downed ? 1 : 0), q.z, q.crouch ? C.CROUCH_DROP : 0);
        if (h && h.t < hit) hit = h.t;
      }
      if (owner) { const vh = this.garage.trace(owner, o, r.d, hit); if (vh.v) hit = vh.t; }
      r.dist += step;
      if (hit <= step || r.dist > WEAPONS.rocket.range) {
        const k = Math.max(0, Math.min(hit, step) - 0.15);
        this.rockets.splice(i, 1);
        this.explode(r.x + r.d[0] * k, r.y + r.d[1] * k + 0.1, r.z + r.d[2] * k, C.ROCKET_RADIUS, C.ROCKET_DAMAGE, r.owner, 'rocket');
      } else {
        r.x += r.d[0] * step; r.y += r.d[1] * step; r.z += r.d[2] * step;
      }
    }
  }

  // ---------- Pouvoirs du Seigneur ----------
  usePower(p, kind, tx, tz) {
    const t = now();
    if (this.phase !== 'play' || !p.alive || p.downed || p.id !== this.lordId) return false;
    if (kind === 'strike') {
      if (t < p.strikeReady) return false;
      const dx = tx - p.x, dz = tz - p.z;
      const d = Math.hypot(dx, dz);
      if (d > C.STRIKE_RANGE) { tx = p.x + (dx / d) * C.STRIKE_RANGE; tz = p.z + (dz / d) * C.STRIKE_RANGE; }
      p.strikeReady = t + C.STRIKE_COOLDOWN * 1000;
      for (let i = 0; i < C.STRIKE_SHELLS; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = i === 0 ? 0 : Math.random() * C.STRIKE_SPREAD;
        this.shells.push({ owner: p.id, x: tx + Math.cos(a) * r, z: tz + Math.sin(a) * r, at: t + C.STRIKE_DELAY * 1000 + i * 420 });
      }
      this.broadcast({ t: 'strike', by: p.id, x: r2(tx), z: r2(tz), r: C.STRIKE_SPREAD + C.STRIKE_RADIUS, d: C.STRIKE_DELAY + C.STRIKE_SHELLS * 0.42 });
      return true;
    }
    if (kind === 'radar') {
      if (t < p.radarReady) return false;
      p.radarReady = t + C.RADAR_COOLDOWN * 1000;
      this.broadcast({ t: 'radar', id: p.id, d: C.RADAR_DURATION });
      return true;
    }
    return false;
  }

  updateProjectiles(dt, t) {
    for (let i = this.nades.length - 1; i >= 0; i--) {
      const n = this.nades[i];
      stepProjectile(n, this.map.boxes, dt, C.NADE_GRAVITY);
      if (t >= n.explodeAt) {
        this.nades.splice(i, 1);
        this.explode(n.x, n.y + 0.3, n.z, C.NADE_RADIUS, C.NADE_DAMAGE, n.owner, 'nade');
      }
    }
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const s = this.shells[i];
      if (t >= s.at) {
        this.shells.splice(i, 1);
        const y = surfaceHeight(this.map.boxes, s.x, s.z) + 0.3;
        this.explode(s.x, y, s.z, C.STRIKE_RADIUS, C.STRIKE_DAMAGE, s.owner, 'strike');
      }
    }
    this.updateRockets(dt);
  }

  // À terre : hémorragie, et réanimation par un coéquipier tout proche.
  updateDowned(dt) {
    if (!this.squads) return;
    for (const p of [...this.players.values()]) {
      if (!p.alive || !p.downed) continue;
      let helper = null;
      for (const q of this.players.values()) {
        if (q !== p && q.team === p.team && q.alive && !q.downed && Math.hypot(q.x - p.x, q.z - p.z) < C.REVIVE_RADIUS && Math.abs(q.y - p.y) < 1.5) { helper = q; break; }
      }
      if (helper) {
        p.reviveProg += dt;
        if (p.reviveProg >= C.REVIVE_TIME) {
          p.downed = false;
          p.hp = C.REVIVE_HP;
          p.reviveProg = 0;
          p.downedBy = null;
          p.protectUntil = now() + 800;
          this.broadcast({ t: 'revived', id: p.id, by: helper.id });
          this.reward(helper, [['revive', 'Coéquipier relevé']]);
        }
        continue;
      }
      p.reviveProg = Math.max(0, p.reviveProg - dt * 0.5);
      p.hp -= C.DOWN_BLEED * dt;
      if (p.hp <= 0) this.kill(p, this.players.get(p.downedBy) ?? p, false, 'bleed');
    }
  }

  checkWin(p) {
    if (this.phase !== 'play' || this.br) return;
    if (this.teamMode ? this.teamTribute(p.team) < this.winTarget() : p.tribute < this.winTarget()) return;
    this.phase = 'end';
    this.endAt = now() + C.ROUND_END_DELAY * 1000;
    this.broadcast({ t: 'win', id: p.id, name: p.name, team: p.team, duel: this.duel ? 1 : 0 });
    for (const q of this.players.values()) {
      if (!q.account) continue;
      const won = this.teamMode ? q.team === p.team : q === p;
      const ev = won ? [['win', 'Victoire'], ['round', 'Manche jouée']] : [['round', 'Manche jouée']];
      if (won && this.duel) ev.push(['duelwin', 'Duel gagné']);
      this.reward(q, ev);
    }
    if (this.duel) this.rateDuel(p.team);
    this.broadcastRoster();
  }

  // Duel de Seigneurs classé : cote Elo par équipe (les bots et invités comptent pour 1000).
  rateDuel(winTeam) {
    if (!this.accounts) return;
    const ratingOf = (q) => (q.account ? this.accounts.ratingOf(q.account) : RATING_START);
    const avg = (t) => {
      const m = [...this.players.values()].filter((q) => q.team === t);
      return m.length ? m.reduce((s, q) => s + ratingOf(q), 0) / m.length : RATING_START;
    };
    const teamAvg = [avg(0), avg(1)];
    const hasAccount = (t) => [...this.players.values()].some((q) => q.team === t && q.account);
    for (const q of this.players.values()) {
      if (!q.account || q.team < 0 || q.team > 1) continue;
      // Contre des bots seulement, la cote bouge beaucoup moins (on ne peut pas « farmer »).
      const k = hasAccount(1 - q.team) ? 32 : 10;
      const delta = eloDelta(teamAvg[q.team], teamAvg[1 - q.team], q.team === winTeam, k);
      const msg = this.accounts.rate(q.account, delta);
      msg.ranked = k === 32 ? 1 : 0;
      this.send(q, msg);
    }
  }

  // XP des joueurs connectés à un compte : calculée ici, jamais par le client.
  reward(p, events) {
    if (!p.account || !this.accounts) return;
    const msg = this.accounts.reward(p.account, events);
    if (!msg) return;
    this.send(p, msg);
    if (msg.up) { p.level = msg.up; this.broadcastRoster(); }
  }

  // ---------- Communication ----------
  onSay(p, m) {
    const i = Math.floor(m.i);
    const t = now();
    if (!(i >= 0 && i < C.QUICK_CHAT.length) || t - p.lastSay < 1200) return;
    p.lastSay = t;
    const msg = { t: 'say', id: p.id, i };
    for (const q of this.players.values()) if (!this.teamMode || q.team === p.team || this.phase === 'lobby') this.send(q, msg);
  }

  onMark(p, m) {
    if (!this.teamMode || ![m.x, m.y, m.z].every(Number.isFinite)) return;
    const t = now();
    if (t - (p.lastMark ?? 0) < 1500) return;
    p.lastMark = t;
    const msg = { t: 'mark', id: p.id, x: r2(m.x), y: r2(m.y), z: r2(m.z) };
    for (const q of this.players.values()) if (q.team === p.team) this.send(q, msg);
  }

  // Nouvelle manche (rotation des cartes, ou carte choisie dans le salon privé).
  startRound() {
    this.phase = 'play';
    this.lordId = null;
    this.capper = null;
    this.capSide = null;
    this.capProgress = 0;
    this.nades = [];
    this.shells = [];
    this.rockets = [];
    this.mapId = this.private && this.cfg.map >= 0 ? this.cfg.map : (this.mapId + 1) % MAPS.length;
    this.map = getMap(this.mapId);
    if (this.br) this.br.reset();
    this.garage.reset(this.map, !!this.br);
    this.broadcast({ t: 'round', map: this.mapId, loot: this.br ? this.br.lootList() : null, mode: this.mode });
    for (const p of this.players.values()) { p.alive = false; p.downed = false; } // espacement calculé seulement entre nouveaux arrivants
    this.balanceBots();
    for (const p of this.players.values()) {
      p.kills = 0; p.deaths = 0; p.tribute = 0;
      p.brain?.reset?.();
      this.spawn(p);
    }
    this.broadcastRoster();
    this.broadcastLobby();
  }

  sideOf(p) { return this.teamMode ? `t${p.team}` : `p${p.id}`; }

  updateCapture(dt) {
    const inZone = [];
    for (const p of this.players.values()) {
      if (p.alive && !p.downed && p.y < 2.5 && Math.hypot(p.x, p.z) < C.CAPTURE_RADIUS) inZone.push(p);
    }
    const sides = new Set(inZone.map((p) => this.sideOf(p)));
    this.contested = sides.size > 1;
    const lord = this.lordId ? this.players.get(this.lordId) : null;
    const lordSide = lord ? this.sideOf(lord) : null;
    if (sides.size === 1) {
      const side = [...sides][0];
      // Occupant affiché : on garde le preneur actuel s'il est toujours là.
      const p = inZone.find((q) => q.id === this.capper) ?? inZone.find((q) => q.id === this.lordId) ?? inZone[0];
      const boost = 1 + 0.3 * (inZone.length - 1); // à plusieurs, on prend le trône plus vite
      if (side === lordSide) {
        this.capSide = side;
        this.capper = this.lordId;
        this.capProgress = Math.min(C.CAPTURE_TIME, this.capProgress + dt * 2);
      } else if (this.capSide !== side) {
        // Il faut d'abord « vider » la jauge de l'occupant précédent.
        this.capProgress -= dt * 3 * boost;
        if (this.capProgress <= 0) {
          this.capProgress = 0;
          if (this.lordId) {
            this.broadcast({ t: 'dethrone', id: this.lordId, by: p.id, name: lord?.name ?? '?' });
            this.lordId = null;
          }
          this.capSide = side;
          this.capper = p.id;
        }
      } else {
        this.capper = p.id;
        this.capProgress += dt * boost;
        if (this.capProgress >= C.CAPTURE_TIME) {
          this.capProgress = C.CAPTURE_TIME;
          this.lordId = p.id;
          p.strikeReady = now() + 3000;
          p.radarReady = now();
          this.broadcast({ t: 'crown', id: p.id, name: p.name, team: p.team });
          this.reward(p, [['crown', 'Couronné']]);
        }
      }
    } else if (inZone.length === 0) {
      if (this.lordId) {
        this.capSide = lordSide;
        this.capper = this.lordId;
        this.capProgress = Math.min(C.CAPTURE_TIME, this.capProgress + dt * 0.5);
      } else {
        this.capProgress = Math.max(0, this.capProgress - dt * 0.5);
        if (this.capProgress === 0) { this.capper = null; this.capSide = null; }
      }
    }

    // Le tribut du Seigneur (pas en Battle Royale : là, le trône donne seulement les pouvoirs).
    if (lord && lord.alive && this.lordId === lord.id && !this.br) {
      const onThrone = inZone.includes(lord);
      lord.tribute += (onThrone ? C.TRIBUTE_IN_ZONE : C.TRIBUTE_OUT_ZONE) * dt;
      this.checkWin(lord);
    }
  }

  update(dt) {
    this.assist = Math.max(0, this.assist - C.ASSIST_DECAY * dt);
    const t = now();
    if (this.phase === 'lobby') {
      for (const p of this.players.values()) p.msgBudget = Math.max(0, p.msgBudget - 4);
      this.rosterTimer += dt;
      if (this.rosterTimer >= 2) { this.broadcastRoster(); this.broadcastLobby(); }
      return;
    }
    if (this.phase === 'end' && t >= this.endAt) {
      if (this.private) this.toLobby();
      else this.startRound();
      if (this.phase === 'lobby') return;
    }
    for (const p of this.players.values()) {
      p.msgBudget = Math.max(0, p.msgBudget - 4);
      if (!p.alive) {
        if (this.phase === 'play' && t >= p.respawnAt) this.spawn(p);
        continue;
      }
      this.finishReload(p, t);
      if (p.brain && this.phase === 'play') p.brain.update(this, p, dt, t);
      p.history.push({ t, x: p.x, y: p.y, z: p.z });
      while (p.history.length && p.history[0].t < t - 1000) p.history.shift();
    }
    if (this.phase === 'play') {
      this.updateDowned(dt);
      if (this.br) this.br.update(dt, t);
      else this.updateCapture(dt);
      this.updateProjectiles(dt, t);
      this.updateLava(dt);
      this.garage.update(dt, t);
    }

    const snap = [];
    for (const p of this.players.values()) {
      snap.push([
        p.id, r2(p.x), r2(p.y), r2(p.z), r3(p.yaw), r3(p.pitch), Math.max(0, Math.round(p.hp)),
        p.alive ? (p.downed ? 2 : 1) : 0, WEAPON_ORDER.indexOf(p.weapon),
        p.downed ? Math.round((p.reviveProg / C.REVIVE_TIME) * 100) : 0, Math.round(p.armor),
        p.alive && !p.downed ? p.crouch | 0 : 0,
      ]);
    }
    const nTeams = this.teamCount();
    this.broadcast({
      t: 'snap', st: Math.round(t), p: snap,
      g: {
        l: this.lordId, c: this.capper, cp: r3(this.capProgress / C.CAPTURE_TIME), ct: this.contested ? 1 : 0, ph: this.phase,
        ts: this.teamMode && !this.squads ? [Math.floor(this.teamTribute(0)), Math.floor(this.teamTribute(1))] : null,
        br: this.br ? this.br.snapshot(t) : null,
        sq: this.squads ? nTeams : 0,
      },
      n: this.nades.map((n) => [n.id, r2(n.x), r2(n.y), r2(n.z)]),
      r: this.rockets.map((r) => [r.id, r2(r.x), r2(r.y), r2(r.z), r3(r.d[0]), r3(r.d[1]), r3(r.d[2])]),
      v: this.garage.snapshot(),
    });

    this.rosterTimer += dt;
    if (this.rosterTimer >= 1) this.broadcastRoster();
  }

  broadcastRoster() {
    this.rosterTimer = 0;
    const list = [...this.players.values()].map((p) => [p.id, p.name, p.color, p.isBot ? 1 : 0, p.kills, p.deaths, Math.floor(p.tribute), p.team, p.level, p.skin ?? 0, p.account ? 1 : 0]);
    this.broadcast({ t: 'roster', p: list, host: this.hostId });
  }

  send(p, obj) {
    if (p.ws && p.ws.readyState === 1) p.ws.send(JSON.stringify(obj));
  }

  broadcast(obj, except) {
    const data = JSON.stringify(obj);
    for (const p of this.players.values()) {
      if (p !== except && p.ws && p.ws.readyState === 1) p.ws.send(data);
    }
  }
}

export { FORT_HALF };
