// Mode Battle Royale « The Final Battle » : zone qui rétrécit, butin au sol, pas de réapparition.
// Le dernier survivant est couronné.
import * as C from '../shared/constants.js';
import { MAP_HALF, FORT_HALF, inLava } from '../shared/map.js';
import { collidesAny, surfaceHeight } from '../shared/physics.js';
import { WEAPONS } from '../shared/weapons.js';

const now = () => performance.now();
const r2 = (v) => Math.round(v * 100) / 100;

export class BattleRoyale {
  constructor(room) {
    this.room = room;
    this.loot = new Map();
    this.lootId = 1;
    this.reset();
  }

  reset() {
    const t = now();
    this.startedAt = t;
    this.zone = { x: 0, z: 0, r: C.BR_START_RADIUS };
    this.from = { ...this.zone };
    this.phase = 0;
    this.stage = 'wait';
    this.stageEnd = t + C.BR_PHASES[0].wait * 1000;
    this.target = this.nextCircle(this.zone, C.BR_PHASES[0].r);
    this.dmgAcc = 0;
    this.started = false;
    this.total = 0;
    this.spawnLoot();
  }

  // Cercle suivant : entièrement dans le précédent, et dans la carte.
  nextCircle(cur, r) {
    const room = this.room;
    for (let i = 0; i < 30; i++) {
      const maxOff = Math.max(0, Math.min(cur.r - r, MAP_HALF - r - 4)) * 0.7;
      const a = Math.random() * Math.PI * 2;
      const d = Math.random() * maxOff;
      let x = cur.x + Math.cos(a) * d;
      let z = cur.z + Math.sin(a) * d;
      const lim = Math.max(0, MAP_HALF - 4 - r);
      x = Math.max(-lim, Math.min(lim, x));
      z = Math.max(-lim, Math.min(lim, z));
      if (Math.hypot(x - cur.x, z - cur.z) + r > cur.r + 0.01) continue;
      // Le centre du dernier cercle doit être au sol, accessible.
      if (r < 10 && (collidesAny(room.map.boxes, x, 0.05, z) || surfaceHeight(room.map.boxes, x, z) > 0.1)) continue;
      return { x: r2(x), z: r2(z), r };
    }
    return { x: cur.x, z: cur.z, r };
  }

  spawnLoot() {
    this.loot.clear();
    const boxes = this.room.map.boxes;
    const weights = [['rifle', 0.16], ['smg', 0.11], ['sniper', 0.08], ['shotgun', 0.1], ['rocket', 0.03], ['med', 0.22], ['nade', 0.14], ['armor', 0.16]];
    const pick = () => {
      let x = Math.random();
      for (const [k, w] of weights) { if ((x -= w) <= 0) return k; }
      return 'med';
    };
    let tries = 0;
    while (this.loot.size < C.LOOT_COUNT && tries++ < 2000) {
      // Un peu de butin garanti dans la forteresse (le centre attire les combats).
      const inFort = this.loot.size < 6;
      const span = inFort ? FORT_HALF - 2.5 : MAP_HALF - 4;
      const x = (Math.random() * 2 - 1) * span;
      const z = (Math.random() * 2 - 1) * span;
      if (collidesAny(boxes, x, 0.05, z) || surfaceHeight(boxes, x, z) > 0.1 || inLava(this.room.map, x, z, 1.5)) continue;
      if ([...this.loot.values()].some((l) => Math.hypot(l.x - x, l.z - z) < 5)) continue;
      const id = this.lootId++;
      this.loot.set(id, { id, k: inFort && this.loot.size < 2 ? 'rifle' : pick(), x: r2(x), y: 0, z: r2(z) });
    }
  }

  lootList() { return [...this.loot.values()].map((l) => [l.id, l.k, l.x, l.y, l.z]); }

  // Équipement de départ : un simple pistolet.
  loadout(p) {
    p.owned = ['pistol'];
    p.weapon = 'pistol';
    p.nades = 0;
    p.armor = 0;
    for (const k of Object.keys(WEAPONS)) p.ammo[k] = WEAPONS[k].mag;
  }

  // Point de départ éparpillé sur la carte, loin des autres joueurs (l'escouade atterrit groupée).
  spawnPoint(p) {
    const boxes = this.room.map.boxes;
    if (this.room.squads) {
      const mate = [...this.room.players.values()].find((q) => q !== p && q.alive && q.team === p.team);
      if (mate) {
        for (let i = 0; i < 30; i++) {
          const a = Math.random() * Math.PI * 2;
          const r = 2.5 + Math.random() * 4;
          const x = mate.x + Math.cos(a) * r;
          const z = mate.z + Math.sin(a) * r;
          if (Math.abs(x) > MAP_HALF - 3 || Math.abs(z) > MAP_HALF - 3) continue;
          if (collidesAny(boxes, x, 0.05, z) || surfaceHeight(boxes, x, z) > 0.1 || inLava(this.room.map, x, z, 1.5)) continue;
          return { x: r2(x), z: r2(z) };
        }
      }
    }
    let best = null;
    let bestD = -1;
    for (let i = 0; i < 40; i++) {
      const x = (Math.random() * 2 - 1) * (MAP_HALF - 6);
      const z = (Math.random() * 2 - 1) * (MAP_HALF - 6);
      if (Math.max(Math.abs(x), Math.abs(z)) < FORT_HALF + 4) continue;
      if (collidesAny(boxes, x, 0.05, z) || collidesAny(boxes, x + 0.5, 0.05, z + 0.5) || surfaceHeight(boxes, x, z) > 0.1 || inLava(this.room.map, x, z, 2)) continue;
      let d = 200;
      for (const q of this.room.players.values()) if (q !== p && q.alive) d = Math.min(d, Math.hypot(q.x - x, q.z - z));
      if (d > bestD) { bestD = d; best = { x: r2(x), z: r2(z) }; }
      if (d > 40) break;
    }
    return best;
  }

  canJoin() { return now() - this.startedAt < C.BR_JOIN_WINDOW * 1000; }

  alivePlayers() { return [...this.room.players.values()].filter((p) => p.alive); }

  // Une « unité » = un joueur seul, ou une escouade entière.
  unitOf(p) { return this.room.squads ? `t${p.team}` : `p${p.id}`; }
  aliveUnits() { return new Set(this.alivePlayers().map((p) => this.unitOf(p))); }

  // Cercle sûr de la phase en cours (là où il faut aller).
  safeCircle() { return this.target; }

  outside(p, c = this.zone) { return Math.hypot(p.x - c.x, p.z - c.z) > c.r; }

  update(dt, t) {
    const room = this.room;
    if (room.phase !== 'play') return;
    if (!this.started && t - this.startedAt > 1500) {
      this.started = true;
      this.total = this.aliveUnits().size;
    }
    // Avancement de la zone.
    const ph = C.BR_PHASES[this.phase];
    if (this.stage === 'wait' && t >= this.stageEnd) {
      this.stage = 'shrink';
      this.from = { ...this.zone };
      this.stageEnd = t + ph.shrink * 1000;
      room.broadcast({ t: 'zone', s: 'shrink', p: this.phase });
    } else if (this.stage === 'shrink') {
      const k = Math.min(1, 1 - (this.stageEnd - t) / (ph.shrink * 1000));
      this.zone.x = this.from.x + (this.target.x - this.from.x) * k;
      this.zone.z = this.from.z + (this.target.z - this.from.z) * k;
      this.zone.r = this.from.r + (this.target.r - this.from.r) * k;
      if (k >= 1 && this.phase < C.BR_PHASES.length - 1) {
        this.phase++;
        this.stage = 'wait';
        this.stageEnd = t + C.BR_PHASES[this.phase].wait * 1000;
        this.target = this.nextCircle(this.zone, C.BR_PHASES[this.phase].r);
        room.broadcast({ t: 'zone', s: 'wait', p: this.phase });
      }
    }
    // Dégâts hors de la zone (une fois par seconde).
    this.dmgAcc += dt;
    if (this.dmgAcc >= 1) {
      this.dmgAcc -= 1;
      const dps = (this.stage === 'shrink' ? ph : C.BR_PHASES[Math.max(0, this.phase - (this.stage === 'wait' ? 1 : 0))]).dps;
      for (const p of this.alivePlayers()) {
        if (this.outside(p)) room.damage(p, p, dps, false, 'zone', [this.zone.x, 0, this.zone.z]);
      }
    }
    // Le trône reste en jeu : celui qui le prend devient Seigneur (couronne + pouvoirs), s'il ose rester visible.
    room.updateCapture(dt);
    // Ramassage du butin.
    for (const p of this.alivePlayers()) {
      if (p.downed) continue;
      for (const l of this.loot.values()) {
        if (Math.abs(l.x - p.x) > 1.6 || Math.abs(l.z - p.z) > 1.6 || Math.abs(l.y - p.y) > 2) continue;
        if (Math.hypot(l.x - p.x, l.z - p.z) > 1.6) continue;
        if (this.take(p, l.k)) {
          this.loot.delete(l.id);
          room.broadcast({ t: 'pick', id: l.id });
          room.send(p, { t: 'got', k: l.k, own: p.owned, w: p.weapon, nades: p.nades, hp: Math.round(p.hp), ar: Math.round(p.armor) });
          break;
        }
      }
    }
    this.checkEnd();
  }

  take(p, k) {
    if (k === 'armor') {
      if (p.armor >= C.ARMOR_MAX) return false;
      p.armor = Math.min(C.ARMOR_MAX, p.armor + C.ARMOR_PICK);
      return true;
    }
    if (WEAPONS[k]) {
      if (p.owned.includes(k)) return false;
      p.owned.push(k);
      p.weapon = k;
      p.ammo[k] = WEAPONS[k].mag;
      p.reloadUntil = 0;
      return true;
    }
    if (k === 'med') {
      if (p.hp >= C.MAX_HP) return false;
      p.hp = Math.min(C.MAX_HP, p.hp + C.MED_HEAL);
      return true;
    }
    if (k === 'nade') {
      if (p.nades >= C.NADE_MAX) return false;
      p.nades = Math.min(C.NADE_MAX, p.nades + 2);
      return true;
    }
    return false;
  }

  // Appelé à chaque mort : classement du joueur (ou de l'escouade) éliminé.
  onDeath(victim) {
    const room = this.room;
    if (room.squads) {
      const team = victim.team;
      if (this.alivePlayers().some((q) => q.team === team)) return; // l'escouade est encore en jeu
      const place = this.aliveUnits().size + 1;
      for (const q of room.players.values()) {
        if (q.team !== team) continue;
        q.place = place;
        room.send(q, { t: 'placed', place, total: Math.max(this.total, place), sq: 1 });
        if (place <= 3) room.reward(q, [['top3', 'Top 3']]);
      }
      return;
    }
    const left = this.alivePlayers().length;
    victim.place = left + 1;
    room.send(victim, { t: 'placed', place: victim.place, total: Math.max(this.total, victim.place) });
    if (victim.place <= 3) room.reward(victim, [['top3', 'Top 3']]);
  }

  checkEnd() {
    const room = this.room;
    if (!this.started || room.phase !== 'play') return;
    const alive = this.alivePlayers();
    if (this.aliveUnits().size > 1) return;
    const w = alive.find((q) => !q.downed) ?? alive[0] ?? null;
    room.phase = 'end';
    room.endAt = now() + C.ROUND_END_DELAY * 1000;
    const team = room.squads && w ? w.team : -1;
    const winners = w ? [...room.players.values()].filter((q) => (room.squads ? q.team === team : q === w)) : [];
    for (const q of winners) q.place = 1;
    const name = room.squads && w ? `Escouade ${C.SQUAD_NAMES[team] ?? team + 1}` : w ? w.name : null;
    room.broadcast({ t: 'win', id: w ? w.id : null, name, team, br: 1, sq: room.squads ? 1 : 0 });
    for (const q of room.players.values()) {
      if (!q.account) continue;
      if (winners.includes(q)) room.reward(q, [['win', 'Victoire'], ['brwin', ''], ['top3', 'Top 3'], ['round', 'Manche jouée']]);
      else room.reward(q, [['round', 'Manche jouée']]);
    }
    room.broadcastRoster();
  }

  // État envoyé dans chaque instantané.
  snapshot(t) {
    return [
      this.room.squads ? this.aliveUnits().size : this.alivePlayers().length, r2(this.zone.x), r2(this.zone.z), r2(this.zone.r),
      this.target.x, this.target.z, this.target.r,
      this.stage === 'shrink' ? 1 : 0, Math.max(0, Math.ceil((this.stageEnd - t) / 1000)), this.phase,
    ];
  }
}
