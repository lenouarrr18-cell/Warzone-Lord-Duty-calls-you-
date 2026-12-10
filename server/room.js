// Une salle de jeu : le serveur est l'autorité sur les dégâts, les morts, le trône et le score.
import { buildMap, FORT_HALF } from '../shared/map.js';
import * as C from '../shared/constants.js';
import { WEAPONS, WEAPON_ORDER, damageAt } from '../shared/weapons.js';
import { raycastBoxes, rayGround, rayPlayer, stepProjectile, surfaceHeight } from '../shared/physics.js';
import { BotBrain } from './bot.js';

const COLORS = [
  '#e74c3c', '#3498db', '#2ecc71', '#f1c40f', '#9b59b6', '#e67e22', '#1abc9c', '#ff6b9d',
  '#ecf0f1', '#5d6d7e', '#c0392b', '#16a085', '#d35400', '#8e44ad', '#27ae60', '#2980b9',
  '#a3e048', '#f78fb3', '#63cdda', '#cf6a87',
];
const BOT_NAMES = [
  'Baron Rouge', 'Le Corbeau', 'Sire Mortier', 'Duchesse Kalash', 'Grognard',
  'Comte Shrapnel', 'Marquis Bazooka', 'Vicomte Ricochet', 'Dame Grenade', 'Chevalier Tonnerre',
];
const MAP = buildMap(C.MAP_SEED);
let nextId = 1;

const r2 = (v) => Math.round(v * 100) / 100;
const r3 = (v) => Math.round(v * 1000) / 1000;
const now = () => performance.now();

export function sanitizeName(name) {
  const s = String(name ?? '').replace(/[<>&"'`\u0000-\u001f]/g, '').trim().slice(0, 16);
  return s || 'Soldat';
}

export class Room {
  constructor(name) {
    this.name = name;
    this.map = MAP;
    this.players = new Map();
    this.lordId = null;
    this.capper = null;
    this.capProgress = 0;
    this.contested = false;
    this.phase = 'play';
    this.endAt = 0;
    this.emptySince = now();
    this.rosterTimer = 0;
    this.nades = [];
    this.shells = [];
    this.nadeId = 1;
  }

  humanCount() {
    let n = 0;
    for (const p of this.players.values()) if (!p.isBot) n++;
    return n;
  }

  pickColor() {
    const used = new Set([...this.players.values()].map((p) => p.color));
    return COLORS.find((c) => !used.has(c)) ?? COLORS[Math.floor(Math.random() * COLORS.length)];
  }

  makePlayer(name, isBot, ws) {
    const p = {
      id: nextId++, name, isBot, ws, color: this.pickColor(),
      x: 0, y: 0, z: 0, vy: 0, onGround: true, yaw: 0, pitch: 0,
      hp: C.MAX_HP, alive: false, respawnAt: 0, protectUntil: 0,
      weapon: 'rifle', ammo: {}, reloadUntil: 0, lastShot: 0,
      kills: 0, deaths: 0, tribute: 0,
      nades: C.NADE_COUNT, lastNade: 0, strikeReady: 0, radarReady: 0,
      history: [], lastStateAt: now(), msgBudget: 0,
      brain: isBot ? new BotBrain() : null,
    };
    for (const k of WEAPON_ORDER) p.ammo[k] = WEAPONS[k].mag;
    this.players.set(p.id, p);
    return p;
  }

  addHuman(ws, rawName) {
    const p = this.makePlayer(sanitizeName(rawName), false, ws);
    this.send(p, { t: 'welcome', id: p.id, room: this.name, st: now(), win: C.WIN_TRIBUTE });
    this.spawn(p);
    this.balanceBots();
    this.broadcastRoster();
    this.broadcast({ t: 'feed', msg: `${p.name} rejoint la bataille` });
    return p;
  }

  removePlayer(id) {
    const p = this.players.get(id);
    if (!p) return;
    this.players.delete(id);
    if (this.lordId === id) { this.lordId = null; this.capper = null; this.capProgress = 0; }
    if (this.capper === id) { this.capper = null; this.capProgress = 0; }
    if (!p.isBot) this.broadcast({ t: 'feed', msg: `${p.name} quitte la bataille` });
    if (this.humanCount() === 0) this.emptySince = now();
    this.balanceBots();
    this.broadcastRoster();
  }

  balanceBots() {
    const humans = this.humanCount();
    const target = humans === 0 ? 0 : Math.max(0, C.BOT_FILL - humans);
    const bots = [...this.players.values()].filter((p) => p.isBot);
    let i = bots.length;
    while (i < target) {
      const usedNames = new Set(bots.map((b) => b.name));
      const name = BOT_NAMES.find((n) => !usedNames.has(n)) ?? `Mercenaire ${i}`;
      const b = this.makePlayer(name, true, null);
      bots.push(b);
      this.spawn(b);
      i++;
    }
    while (bots.length > target) {
      const b = bots.pop();
      this.players.delete(b.id);
      if (this.lordId === b.id) { this.lordId = null; this.capper = null; this.capProgress = 0; }
      if (this.capper === b.id) { this.capper = null; this.capProgress = 0; }
    }
  }

  spawn(p) {
    let best = null;
    let bestScore = -Infinity;
    for (const s of this.map.spawns) {
      let minD = 200;
      for (const q of this.players.values()) {
        if (q === p || !q.alive) continue;
        minD = Math.min(minD, Math.hypot(q.x - s.x, q.z - s.z));
      }
      const score = minD + Math.random() * 8;
      if (score > bestScore) { bestScore = score; best = s; }
    }
    const t = now();
    p.x = best.x; p.y = 0; p.z = best.z; p.vy = 0; p.onGround = true;
    p.yaw = Math.atan2(p.x, p.z); // regarde vers la forteresse
    p.pitch = 0;
    p.hp = C.MAX_HP; p.alive = true;
    p.protectUntil = t + C.SPAWN_PROTECTION * 1000;
    p.reloadUntil = 0;
    for (const k of WEAPON_ORDER) p.ammo[k] = WEAPONS[k].mag;
    p.nades = C.NADE_COUNT;
    p.history = [];
    p.lastStateAt = t;
    if (p.brain) p.brain.reset();
    this.send(p, { t: 'spawn', x: p.x, y: p.y, z: p.z, yaw: r3(p.yaw) });
  }

  onMessage(p, msg) {
    // Limite anti-flood très simple.
    p.msgBudget++;
    if (p.msgBudget > 120) return;
    switch (msg.t) {
      case 'state': return this.onState(p, msg);
      case 'shoot': return this.onShoot(p, msg);
      case 'reload': return this.startReload(p);
      case 'nade': return this.onNade(p, msg);
      case 'power':
        if (Number.isFinite(msg.x) && Number.isFinite(msg.z)) this.usePower(p, msg.p, msg.x, msg.z);
        else this.usePower(p, msg.p, p.x, p.z);
        return;
      case 'weapon':
        if (WEAPONS[msg.w] && p.weapon !== msg.w) { p.weapon = msg.w; p.reloadUntil = 0; }
        return;
      case 'ping': return this.send(p, { t: 'pong', c: msg.c, s: now() });
      default:
    }
  }

  onState(p, m) {
    if (!p.alive || this.phase !== 'play') return;
    if (![m.x, m.y, m.z, m.yaw, m.pitch].every(Number.isFinite)) return;
    const t = now();
    const dt = (t - p.lastStateAt) / 1000;
    p.lastStateAt = t;
    const dist = Math.hypot(m.x - p.x, m.z - p.z);
    const maxDist = C.SPRINT_SPEED * 1.3 * Math.max(dt, 0.034) + 0.8;
    const out = Math.abs(m.x) > 71 || Math.abs(m.z) > 71 || m.y < -1 || m.y > 30;
    if (dist > maxDist || out) {
      this.send(p, { t: 'correct', x: r2(p.x), y: r2(p.y), z: r2(p.z) });
      return;
    }
    p.x = m.x; p.y = m.y; p.z = m.z;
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
    if (this.phase !== 'play' || !p.alive) return false;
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

  fire(p, o, d, w, rewindT) {
    let hitT = Math.min(raycastBoxes(o, d, this.map.boxes, w.range), rayGround(o, d), w.range);
    let target = null;
    let head = false;
    for (const q of this.players.values()) {
      if (q === p || !q.alive) continue;
      const pos = rewindT != null ? this.positionAt(q, rewindT) : q;
      const r = rayPlayer(o, d, pos.x, pos.y, pos.z);
      if (r && r.t < hitT) { hitT = r.t; target = q; head = r.head; }
    }
    const e = [o[0] + d[0] * hitT, o[1] + d[1] * hitT, o[2] + d[2] * hitT];
    this.broadcast(
      { t: 'shot', id: p.id, w: w.id, o: o.map(r2), e: e.map(r2), h: target ? 1 : 0 },
      p,
    );
    if (target) {
      let dmg = damageAt(w, hitT) * (head ? w.headMult : 1);
      if (p.isBot) dmg *= C.BOT_DAMAGE_MULT;
      this.damage(target, p, dmg, head);
    }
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

  damage(target, attacker, amount, head, cause = 'gun', src = null) {
    const t = now();
    if (!target.alive || t < target.protectUntil) return;
    target.hp -= amount;
    const kill = target.hp <= 0;
    if (attacker !== target) this.send(attacker, { t: 'hit', v: target.id, dmg: Math.round(amount), head: head ? 1 : 0, kill: kill ? 1 : 0 });
    const sx = src ? src[0] : attacker.x;
    const sz = src ? src[2] : attacker.z;
    this.send(target, { t: 'hurt', by: attacker.id, dmg: Math.round(amount), fx: r2(sx), fz: r2(sz) });
    if (target.brain && attacker !== target) target.brain.onHurt(attacker.id);
    if (kill) this.kill(target, attacker, head, cause);
  }

  kill(victim, killer, head, cause = 'gun') {
    victim.alive = false;
    victim.hp = 0;
    victim.deaths++;
    victim.respawnAt = now() + C.RESPAWN_TIME * 1000;
    const regicide = this.lordId === victim.id;
    const self = killer === victim;
    if (!self) {
      killer.kills++;
      killer.tribute += C.KILL_TRIBUTE;
    }
    if (regicide) {
      if (!self) killer.tribute += C.REGICIDE_BONUS;
      this.lordId = null;
      this.capper = null;
      this.capProgress = 0;
    }
    this.broadcast({ t: 'kill', k: killer.id, v: victim.id, head: head ? 1 : 0, reg: regicide ? 1 : 0, c: cause });
    this.broadcastRoster();
    this.checkWin(killer);
  }

  // ---------- Grenades et explosions ----------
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
    if (this.phase !== 'play' || !p.alive || p.nades <= 0 || t - p.lastNade < 900) return false;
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
    if (!owner || this.phase !== 'play') return;
    const c = [x, y, z];
    for (const q of [...this.players.values()]) {
      if (!q.alive) continue;
      const tx = q.x, ty = q.y + 1, tz = q.z;
      const dist = Math.hypot(tx - x, ty - y, tz - z);
      if (dist >= radius) continue;
      let dmg = maxDmg * Math.pow(1 - dist / radius, 0.7);
      if (dist > 0.3) {
        const d = [(tx - x) / dist, (ty - y) / dist, (tz - z) / dist];
        if (raycastBoxes(c, d, this.map.boxes, dist) < dist - 0.2) dmg *= 0.25;
      }
      if (q === owner) dmg *= 0.5;
      if (owner.isBot && q !== owner) dmg *= C.BOT_DAMAGE_MULT + 0.2;
      if (dmg >= 1) this.damage(q, owner, dmg, false, cause, c);
    }
  }

  // ---------- Pouvoirs du Seigneur ----------
  usePower(p, kind, tx, tz) {
    const t = now();
    if (this.phase !== 'play' || !p.alive || p.id !== this.lordId) return false;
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
  }

  checkWin(p) {
    if (this.phase !== 'play' || p.tribute < C.WIN_TRIBUTE) return;
    this.phase = 'end';
    this.endAt = now() + C.ROUND_END_DELAY * 1000;
    this.broadcast({ t: 'win', id: p.id, name: p.name });
    this.broadcastRoster();
  }

  resetRound() {
    this.phase = 'play';
    this.lordId = null;
    this.capper = null;
    this.capProgress = 0;
    this.nades = [];
    this.shells = [];
    for (const p of this.players.values()) {
      p.kills = 0; p.deaths = 0; p.tribute = 0;
      this.spawn(p);
    }
    this.broadcast({ t: 'round' });
    this.broadcastRoster();
  }

  updateCapture(dt) {
    const inZone = [];
    for (const p of this.players.values()) {
      if (p.alive && p.y < 2.5 && Math.hypot(p.x, p.z) < C.CAPTURE_RADIUS) inZone.push(p);
    }
    this.contested = inZone.length > 1;
    if (inZone.length === 1) {
      const p = inZone[0];
      if (p.id === this.lordId) {
        this.capper = p.id;
        this.capProgress = Math.min(C.CAPTURE_TIME, this.capProgress + dt * 2);
      } else if (this.capper !== p.id) {
        // Il faut d'abord « vider » la jauge de l'occupant précédent.
        this.capProgress -= dt * 3;
        if (this.capProgress <= 0) {
          this.capProgress = 0;
          if (this.lordId) {
            const old = this.players.get(this.lordId);
            this.broadcast({ t: 'dethrone', id: this.lordId, by: p.id, name: old?.name ?? '?' });
            this.lordId = null;
          }
          this.capper = p.id;
        }
      } else {
        this.capProgress += dt;
        if (this.capProgress >= C.CAPTURE_TIME) {
          this.capProgress = C.CAPTURE_TIME;
          this.lordId = p.id;
          p.strikeReady = now() + 3000;
          p.radarReady = now();
          this.broadcast({ t: 'crown', id: p.id, name: p.name });
        }
      }
    } else if (inZone.length === 0) {
      if (this.lordId) {
        this.capper = this.lordId;
        this.capProgress = Math.min(C.CAPTURE_TIME, this.capProgress + dt * 0.5);
      } else {
        this.capProgress = Math.max(0, this.capProgress - dt * 0.5);
        if (this.capProgress === 0) this.capper = null;
      }
    }

    // Le tribut du Seigneur.
    if (this.lordId) {
      const lord = this.players.get(this.lordId);
      if (lord && lord.alive) {
        const onThrone = inZone.includes(lord);
        lord.tribute += (onThrone ? C.TRIBUTE_IN_ZONE : C.TRIBUTE_OUT_ZONE) * dt;
        this.checkWin(lord);
      }
    }
  }

  update(dt) {
    const t = now();
    if (this.phase === 'end' && t >= this.endAt) this.resetRound();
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
      this.updateCapture(dt);
      this.updateProjectiles(dt, t);
    }

    const snap = [];
    for (const p of this.players.values()) {
      snap.push([p.id, r2(p.x), r2(p.y), r2(p.z), r3(p.yaw), r3(p.pitch), Math.max(0, Math.round(p.hp)), p.alive ? 1 : 0, WEAPON_ORDER.indexOf(p.weapon)]);
    }
    this.broadcast({
      t: 'snap', st: Math.round(t), p: snap,
      g: { l: this.lordId, c: this.capper, cp: r3(this.capProgress / C.CAPTURE_TIME), ct: this.contested ? 1 : 0, ph: this.phase },
      n: this.nades.map((n) => [n.id, r2(n.x), r2(n.y), r2(n.z)]),
    });

    this.rosterTimer += dt;
    if (this.rosterTimer >= 1) this.broadcastRoster();
  }

  broadcastRoster() {
    this.rosterTimer = 0;
    const list = [...this.players.values()].map((p) => [p.id, p.name, p.color, p.isBot ? 1 : 0, p.kills, p.deaths, Math.floor(p.tribute)]);
    this.broadcast({ t: 'roster', p: list });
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
