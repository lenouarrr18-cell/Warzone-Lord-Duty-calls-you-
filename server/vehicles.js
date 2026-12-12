// v1.2 « Moteurs » — quads : garage, montée/descente, dégâts, explosion, écrasement. Le serveur reste l'autorité.
import { inLava } from '../shared/map.js';
import { collidesAny } from '../shared/physics.js';
import {
  QUAD_HP, QUAD_MAX_SPEED, QUAD_REVERSE, QUAD_RESPAWN, QUAD_COUNT, QUAD_COUNT_BR, QUAD_ENTER_DIST, QUAD_SEAT,
  QUAD_RUNOVER_SPEED, QUAD_EXPLODE_RADIUS, QUAD_EXPLODE_DAMAGE, QUAD_HALF, quadCollides, rayQuad, stepQuad,
} from '../shared/vehicle.js';

const r2 = (v) => Math.round(v * 100) / 100;
const r3 = (v) => Math.round(v * 1000) / 1000;
const now = () => performance.now();

export class Garage {
  constructor(room) {
    this.room = room;
    this.list = [];
  }

  // Un quad garé près de certains points d'apparition, nez vers le centre.
  reset(map, br) {
    this.list = [];
    const count = br ? QUAD_COUNT_BR : QUAD_COUNT;
    const sp = map.spawns;
    for (let i = 0; i < count && i < sp.length * 2; i++) {
      const s = sp[Math.floor((i * sp.length) / count) % sp.length];
      const a = Math.atan2(s.z, s.x);
      // Emplacement libre (pas dans la lave) qui laisse le plus de piste devant le quad.
      let home = null, bestRun = -1;
      for (const [back, side] of [[6, 3], [6, -3], [9, 0], [4, 5], [4, -5], [12, 2], [12, -4], [3, 0], [16, 0]]) {
        const x = s.x - Math.cos(a) * back - Math.sin(a) * side;
        const z = s.z - Math.sin(a) * back + Math.cos(a) * side;
        if (quadCollides(map.boxes, x, 0, z) || inLava(map, x, z, 2)) continue;
        if (this.list.some((q) => Math.hypot(q.home.x - x, q.home.z - z) < 4)) continue;
        for (const dy of [0, 0.6, -0.6, 1.2, -1.2]) {
          const yaw = Math.atan2(x, z) + dy;
          const t = { x, y: 0, z, yaw, speed: 0, steer: 0, vy: 0 };
          let run = 0;
          for (let k = 0; k < 40; k++) { const px = t.x, pz = t.z; if (stepQuad(t, map.boxes, 1 / 20, 1, 0)) break; run += Math.hypot(t.x - px, t.z - pz); }
          if (inLava(map, t.x, t.z)) run *= 0.3;
          if (run > bestRun + 0.5) { bestRun = run; home = { x, z, yaw }; }
        }
      }
      if (!home) continue;
      const v = { id: i + 1, home };
      this.respawn(v);
      this.list.push(v);
    }
  }

  respawn(v) {
    Object.assign(v, { x: v.home.x, y: 0, z: v.home.z, yaw: v.home.yaw, speed: 0, steer: 0, hp: QUAD_HP, alive: true, driver: null, respawnAt: 0, lastDriven: 0 });
  }

  get(id) { return this.list.find((v) => v.id === id); }
  ofPlayer(p) { return p.veh ? this.get(p.veh) : null; }

  onMessage(p, m) {
    const room = this.room;
    if (room.phase !== 'play' || !p.alive) return;
    if (m.a === 1) {
      if (p.veh || p.downed) return;
      const v = this.get(m.id);
      if (!v || !v.alive || v.driver) return;
      if (Math.hypot(v.x - p.x, v.z - p.z) > QUAD_ENTER_DIST + 0.8 || Math.abs(v.y - p.y) > 2) return;
      v.driver = p.id;
      p.veh = v.id;
      p.x = v.x; p.y = v.y + QUAD_SEAT; p.z = v.z;
      p.reloadUntil = 0;
      room.send(p, { t: 'veh', in: 1, id: v.id, x: r2(v.x), y: r2(v.y), z: r2(v.z), yaw: r3(v.yaw) });
    } else if (m.a === 0) this.exit(p, true);
  }

  // Descente : à gauche, à droite, derrière, devant, sinon sur le quad.
  exit(p, notify) {
    const v = this.ofPlayer(p);
    p.veh = null;
    if (!v) return;
    v.driver = null;
    v.speed = 0;
    v.steer = 0;
    if (!notify) return;
    const boxes = this.room.map.boxes;
    const fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw);
    let spot = { x: v.x, y: v.y + 1.15, z: v.z };
    for (const [f, s] of [[0, 1.6], [0, -1.6], [-2, 0], [2, 0], [0, 2.6], [0, -2.6]]) {
      const x = v.x + fx * f - fz * s, z = v.z + fz * f + fx * s;
      if (Math.abs(x) > 69 || Math.abs(z) > 69) continue;
      if (!collidesAny(boxes, x, v.y + 0.05, z)) { spot = { x, y: v.y + 0.05, z }; break; }
    }
    p.x = spot.x; p.y = spot.y; p.z = spot.z; p.vy = 0;
    this.room.send(p, { t: 'veh', in: 0, id: v.id, x: r2(p.x), y: r2(p.y), z: r2(p.z) });
  }

  // État du pilote : la position envoyée est celle du quad. Retourne false si elle est refusée.
  onDriverState(p, m, dt) {
    const v = this.ofPlayer(p);
    if (!v || !v.alive) { this.exit(p, true); return false; }
    const vy = Number.isFinite(m.vy) ? m.vy : v.yaw;
    const dist = Math.hypot(m.x - v.x, m.z - v.z);
    const maxDist = QUAD_MAX_SPEED * 1.25 * Math.max(dt, 0.034) + 0.8;
    const out = Math.abs(m.x) > 71 || Math.abs(m.z) > 71 || m.y < -1 || m.y > 30;
    if (dist > maxDist || out) {
      this.room.send(p, { t: 'correct', x: r2(v.x), y: r2(v.y), z: r2(v.z), veh: 1 });
      return false;
    }
    v.x = m.x; v.y = m.y; v.z = m.z; v.yaw = vy;
    v.speed = Math.max(-QUAD_REVERSE, Math.min(QUAD_MAX_SPEED, Number.isFinite(m.sp) ? m.sp : 0));
    v.steer = Math.max(-1, Math.min(1, Number.isFinite(m.st) ? m.st : 0));
    v.lastDriven = now();
    p.x = v.x; p.y = v.y + QUAD_SEAT; p.z = v.z;
    p.crouch = 1;
    p.yaw = m.yaw;
    p.pitch = Math.max(-1.55, Math.min(1.55, m.pitch));
    return true;
  }

  // Premier quad touché par un rayon (sauf celui du tireur ou d'un allié).
  trace(p, o, d, maxT) {
    let best = maxT, hit = null;
    for (const v of this.list) {
      if (!v.alive || v.driver === p.id) continue;
      const drv = v.driver != null ? this.room.players.get(v.driver) : null;
      if (drv && !this.room.isEnemy(p, drv)) continue;
      const t = rayQuad(o, d, v, best);
      if (t < best) { best = t; hit = v; }
    }
    return { t: best, v: hit };
  }

  damage(v, attacker, amount) {
    if (!v.alive || amount <= 0) return;
    v.hp -= amount;
    if (attacker) this.room.send(attacker, { t: 'hit', v: -v.id, dmg: Math.round(amount), head: 0, kill: v.hp <= 0 ? 1 : 0, down: 0, veh: 1 });
    if (v.hp <= 0) this.destroy(v, attacker);
  }

  destroy(v, attacker) {
    v.alive = false;
    v.hp = 0;
    v.respawnAt = now() + QUAD_RESPAWN * 1000;
    const drv = v.driver != null ? this.room.players.get(v.driver) : null;
    if (drv) this.exit(drv, true);
    const owner = attacker ?? drv;
    const x = v.x, y = v.y + 0.6, z = v.z;
    if (owner) this.room.explode(x, y, z, QUAD_EXPLODE_RADIUS, QUAD_EXPLODE_DAMAGE, owner.id, 'quad');
    else this.room.broadcast({ t: 'boom', x: r2(x), y: r2(y), z: r2(z), k: 'quad' });
  }

  // Souffle d'une explosion sur les quads proches.
  blast(x, y, z, radius, maxDmg, owner, cause) {
    if (cause === 'quad') radius *= 0.8;
    for (const v of this.list) {
      if (!v.alive) continue;
      const dist = Math.hypot(v.x - x, v.y + 0.5 - y, v.z - z);
      if (dist >= radius + QUAD_HALF) continue;
      const drv = v.driver != null ? this.room.players.get(v.driver) : null;
      if (owner && drv && drv !== owner && !this.room.isEnemy(owner, drv)) continue;
      const k = Math.max(0, 1 - Math.max(0, dist - QUAD_HALF) / radius);
      this.damage(v, owner, maxDmg * 1.3 * Math.pow(k, 0.7));
    }
  }

  update(dt, t) {
    const room = this.room;
    for (const v of this.list) {
      if (!v.alive) {
        if (t >= v.respawnAt) this.respawn(v);
        continue;
      }
      const drv = v.driver != null ? room.players.get(v.driver) : null;
      if (v.driver != null && (!drv || !drv.alive || drv.veh !== v.id)) { v.driver = null; v.speed = 0; }
      if (!drv) continue;
      // Pilote inactif (onglet en arrière-plan…) : le quad s'arrête.
      if (t - v.lastDriven > 400) v.speed = 0;
      // Lave : le quad brûle.
      if (inLava(room.map, v.x, v.z) && v.y < 0.2) this.damage(v, null, 60 * dt);
      // Écrasement.
      if (Math.abs(v.speed) < QUAD_RUNOVER_SPEED) continue;
      for (const q of room.players.values()) {
        if (!q.alive || q === drv || q.veh || !room.isEnemy(drv, q)) continue;
        if (Math.hypot(q.x - v.x, q.z - v.z) > QUAD_HALF + 0.55 || Math.abs(q.y - v.y) > 1.4) continue;
        if (t < (q.runoverAt ?? 0)) continue;
        q.runoverAt = t + 700;
        room.damage(q, drv, 35 + Math.abs(v.speed) * 4.5, false, 'quad', [v.x, v.y, v.z]);
      }
    }
  }

  snapshot() {
    return this.list.map((v) => [v.id, r2(v.x), r2(v.y), r2(v.z), r3(v.yaw), Math.max(0, Math.round(v.hp)), v.driver ?? -1, v.alive ? 1 : 0, r2(v.speed), Math.round(v.steer * 100) / 100]);
  }
}
