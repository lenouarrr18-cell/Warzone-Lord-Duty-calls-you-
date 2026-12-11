// IA des bots : ils comblent les salles quand on est peu, visent le trône et chassent le Seigneur.
import * as C from '../shared/constants.js';
import { FORT_HALF, MAP_HALF, inLava } from '../shared/map.js';
import { stepPhysics, raycastBoxes, collidesAny } from '../shared/physics.js';
import { dirFromAngles } from '../shared/weapons.js';

function angleDiff(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
function turnToward(a, b, maxStep) {
  const d = angleDiff(a, b);
  return a + Math.max(-maxStep, Math.min(maxStep, d));
}
function gauss() {
  return (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
}
const isInsideFort = (x, z) => Math.max(Math.abs(x), Math.abs(z)) < FORT_HALF - 0.8;

export class BotBrain {
  constructor() {
    this.skill = 0.35 + Math.random() * 0.5;
    this.reset();
  }

  reset() {
    this.react = 1;
    this.burstOn = true;
    this.burstUntil = 0;
    this.target = null;
    this.nextThink = 0;
    this.waypoint = null;
    this.reactAt = 0;
    this.strafe = Math.random() < 0.5 ? 1 : -1;
    this.strafeSwitch = 0;
    this.stuckCheckAt = 0;
    this.lastPos = null;
    this.stuck = 0;
    this.jumpNext = false;
    this.weapon = Math.random() < 0.65 ? 'rifle' : 'smg';
    this.nextPower = 0;
    this.lootId = null;
  }

  onHurt(attackerId) {
    if (!this.target) {
      this.target = attackerId;
      this.reactAt = performance.now() + (250 + (1 - this.skill) * 400) * this.react;
    }
  }

  // En Battle Royale, les bots voient moins loin et passent le début de manche à s'équiper.
  range(room) {
    if (!room.br) return C.BOT_MAX_RANGE;
    return performance.now() - room.br.startedAt < 40000 ? 18 : 32;
  }

  canSee(room, b, q) {
    const ex = b.x, ey = b.y + C.EYE_HEIGHT, ez = b.z;
    const dx = q.x - ex, dy = q.y + 1.3 - ey, dz = q.z - ez;
    const dist = Math.hypot(dx, dy, dz);
    if (dist > this.range(room)) return false;
    const d = [dx / dist, dy / dist, dz / dist];
    return raycastBoxes([ex, ey, ez], d, room.map.boxes, dist) >= dist - 0.3;
  }

  think(room, b, t) {
    let best = null;
    let bestScore = Infinity;
    for (const q of room.players.values()) {
      if (!q.alive || t < q.protectUntil || !room.isEnemy(b, q)) continue;
      const dist = Math.hypot(q.x - b.x, q.z - b.z);
      if (dist > this.range(room) && q.id !== this.target) continue;
      // Début de Battle Royale : on s'équipe, on ne riposte que si on est attaqué ou surpris de très près.
      if (room.br && t - room.br.startedAt < 40000 && q.id !== this.target && dist > 5) continue;
      const yawTo = Math.atan2(-(q.x - b.x), -(q.z - b.z));
      const inFov = Math.abs(angleDiff(b.yaw, yawTo)) < 1.1 || dist < 12 || q.id === this.target;
      if (!inFov || !this.canSee(room, b, q)) continue;
      const score = dist * (q.id === room.lordId ? 0.5 : 1) * (q.isBot ? 1.3 : 1) * (q.downed ? 2.5 : 1);
      if (score < bestScore) { bestScore = score; best = q; }
    }
    const newTarget = best ? best.id : null;
    if (newTarget && newTarget !== this.target) {
      this.reactAt = t + (300 + (1 - this.skill) * 550) * this.react;
    }
    // v0.9 : à distance, certains bots s'accroupissent pour tirer (plus durs à toucher, mais plus lents).
    if (newTarget !== this.target) this.crouchy = Math.random() < 0.45;
    this.target = newTarget;

    const reached = this.waypoint && Math.hypot(this.waypoint.x - b.x, this.waypoint.z - b.z) < (this.lootId ? 0.8 : 2.5);
    let stale = false;
    if (room.br && this.waypoint) {
      const z = room.br.safeCircle();
      // Waypoint hors de la prochaine zone, ou butin déjà ramassé : on change de plan.
      stale = Math.hypot(this.waypoint.x - z.x, this.waypoint.z - z.z) > z.r + 1 || (this.lootId && !room.br.loot.has(this.lootId));
    }
    // Escouades : aller relever un coéquipier à terre s'il n'y a pas d'ennemi en vue.
    if (room.squads && !best) {
      let mate = null;
      let md = 35;
      for (const q of room.players.values()) {
        if (q === b || q.team !== b.team || !q.alive || !q.downed) continue;
        const d = Math.hypot(q.x - b.x, q.z - b.z);
        if (d < md) { md = d; mate = q; }
      }
      if (mate) { this.waypoint = { x: mate.x, z: mate.z, revive: true }; this.lootId = null; return; }
    }
    if (this.waypoint?.revive && reached) return; // on reste à côté pendant la réanimation
    if (!this.waypoint || reached || stale || this.waypoint.revive) this.pickWaypoint(room, b);
  }

  // Battle Royale : rester dans la zone et ramasser du butin.
  pickBrWaypoint(room, b) {
    const br = room.br;
    const z = br.safeCircle();
    const cur = br.zone;
    this.lootId = null;
    const distSafe = Math.hypot(b.x - z.x, b.z - z.z);
    const urgent = br.outside(b, cur) || (br.stage === 'shrink' && distSafe > z.r * 0.9) || distSafe > z.r + 4;
    if (!urgent) {
      let best = null;
      let bd = 28;
      for (const l of br.loot.values()) {
        const useful = (l.k === 'med' && b.hp < 90) || (l.k === 'nade' && b.nades < C.NADE_MAX) || (l.k === 'armor' && b.armor < C.ARMOR_MAX)
          || (['rifle', 'sniper', 'smg', 'shotgun'].includes(l.k) && !b.owned.includes(l.k));
        if (!useful || Math.hypot(l.x - z.x, l.z - z.z) > z.r) continue;
        const d = Math.hypot(l.x - b.x, l.z - b.z);
        if (d < bd) { bd = d; best = l; }
      }
      if (best) { this.waypoint = { x: best.x, z: best.z }; this.lootId = best.id; return; }
      // Pas d'urgence : on fouille les environs au lieu de foncer au centre.
      for (let i = 0; i < 15; i++) {
        const x = b.x + (Math.random() * 2 - 1) * 16;
        const zz = b.z + (Math.random() * 2 - 1) * 16;
        if (Math.hypot(x - z.x, zz - z.z) > z.r * 0.9 || Math.abs(x) > MAP_HALF - 3 || Math.abs(zz) > MAP_HALF - 3) continue;
        if (!collidesAny(room.map.boxes, x, 0.01, zz)) { this.waypoint = { x, z: zz }; return; }
      }
    }
    for (let i = 0; i < 20; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * Math.max(1, z.r * 0.7);
      const x = z.x + Math.cos(a) * r;
      const zz = z.z + Math.sin(a) * r;
      if (Math.abs(x) < MAP_HALF - 3 && Math.abs(zz) < MAP_HALF - 3 && !collidesAny(room.map.boxes, x, 0.01, zz)) {
        this.waypoint = { x, z: zz };
        return;
      }
    }
    this.waypoint = { x: z.x, z: z.z };
  }

  pickWaypoint(room, b) {
    if (room.br) { this.pickBrWaypoint(room, b); return; }
    const lord = room.lordId ? room.players.get(room.lordId) : null;
    const allied = lord && room.teamMode && lord.team === b.team;
    const toThrone = room.lordId === b.id ? 0.95 : lord ? (allied ? 0.45 : 0.6) : 0.45;
    if (Math.random() < toThrone) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 4.5;
      this.waypoint = { x: Math.cos(a) * r, z: Math.sin(a) * r };
      return;
    }
    for (let i = 0; i < 15; i++) {
      const x = (Math.random() * 2 - 1) * (MAP_HALF - 6);
      const z = (Math.random() * 2 - 1) * (MAP_HALF - 6);
      if (!collidesAny(room.map.boxes, x, 0.01, z) && !collidesAny(room.map.boxes, x + 1, 0.01, z + 1)) {
        this.waypoint = { x, z };
        return;
      }
    }
    this.waypoint = { x: 0, z: 0 };
  }

  // Passe par les portes pour entrer / sortir de la forteresse.
  route(b, dest) {
    const F = FORT_HALF;
    const inB = isInsideFort(b.x, b.z);
    const inD = isInsideFort(dest.x, dest.z);
    if (inB === inD) return dest;
    const ref = inB ? dest : b;
    const horizontal = Math.abs(ref.x) > Math.abs(ref.z);
    const sign = horizontal ? Math.sign(ref.x) || 1 : Math.sign(ref.z) || 1;
    const outside = horizontal ? { x: sign * (F + 3), z: 0 } : { x: 0, z: sign * (F + 3) };
    const inside = horizontal ? { x: sign * (F - 3), z: 0 } : { x: 0, z: sign * (F - 3) };
    const near = (p) => Math.hypot(p.x - b.x, p.z - b.z) < 2;
    const lateral = horizontal ? Math.abs(b.z) : Math.abs(b.x);
    if (lateral < 1.6) return inB ? outside : inside; // aligné avec la porte : on traverse
    if (inB) return near(inside) ? outside : inside;
    return near(outside) ? inside : outside;
  }

  update(room, b, dt, t) {
    if (b.downed) {
      // À terre : on rampe vers le coéquipier debout le plus proche.
      let mate = null;
      let md = Infinity;
      for (const q of room.players.values()) {
        if (q === b || q.team !== b.team || !q.alive || q.downed) continue;
        const d = Math.hypot(q.x - b.x, q.z - b.z);
        if (d < md) { md = d; mate = q; }
      }
      let mx = 0, mz = 0;
      if (mate && md > 1.2) {
        mx = ((mate.x - b.x) / md) * C.DOWN_SPEED;
        mz = ((mate.z - b.z) / md) * C.DOWN_SPEED;
        b.yaw = Math.atan2(-(mate.x - b.x), -(mate.z - b.z));
      }
      stepPhysics(b, room.map.boxes, dt, mx, mz, false);
      return;
    }
    if (t >= this.nextThink) {
      this.nextThink = t + 140 + Math.random() * 120;
      this.think(room, b, t);
    }
    let mx = 0;
    let mz = 0;
    const target = this.target ? room.players.get(this.target) : null;
    const fx = -Math.sin(b.yaw), fz = -Math.cos(b.yaw);
    const rx = Math.cos(b.yaw), rz = -Math.sin(b.yaw);

    const fleeing = room.br && room.br.outside(b) && target && Math.hypot(target.x - b.x, target.z - b.z) > 15;
    if (target && target.alive && !fleeing) {
      const ex = b.x, ey = b.y + C.EYE_HEIGHT, ez = b.z;
      const dx = target.x - ex, dy = target.y + 1.15 - ey, dz = target.z - ez;
      const flat = Math.hypot(dx, dz);
      const dist = Math.hypot(flat, dy);
      const wantYaw = Math.atan2(-dx, -dz);
      const wantPitch = Math.atan2(dy, flat);
      const diff = room.botDiff();
      this.react = diff.react;
      b.yaw = turnToward(b.yaw, wantYaw, (2.5 + this.skill * 5) * diff.turn * dt);
      // Tir en rafales : des pauses laissent aux joueurs le temps de riposter.
      if (t >= this.burstUntil) {
        this.burstOn = !this.burstOn || diff.burst >= 1;
        const len = this.burstOn ? 350 + Math.random() * 500 : (350 + Math.random() * 500) * (1 - diff.burst) / Math.max(0.2, diff.burst);
        this.burstUntil = t + len;
      }
      b.pitch += (wantPitch - b.pitch) * Math.min(1, dt * 7);
      if (t > this.strafeSwitch) {
        this.strafe = -this.strafe;
        this.strafeSwitch = t + 500 + Math.random() * 1100;
      }
      // Sur le trône, on se bat sans le quitter.
      const holding = Math.hypot(b.x, b.z) < C.CAPTURE_RADIUS - 1.5 && this.waypoint && Math.hypot(this.waypoint.x, this.waypoint.z) < C.CAPTURE_RADIUS;
      const fwd = holding ? 0 : dist > 32 ? 1 : dist < 7 ? -0.6 : 0;
      const st = holding ? 0.35 : 0.8;
      mx = (fx * fwd + rx * this.strafe * st) * C.WALK_SPEED;
      mz = (fz * fwd + rz * this.strafe * st) * C.WALK_SPEED;
      const err = Math.abs(angleDiff(b.yaw, wantYaw));
      if (t >= this.reactAt && this.burstOn && err < 0.18 && this.canSee(room, b, target)) {
        // Précision qui se dégrade nettement avec la distance (équitable pour les joueurs mobiles).
        const spread = (0.05 - this.skill * 0.03 + dist * 0.0009) * diff.spread;
        const d = dirFromAngles(b.yaw + gauss() * spread, b.pitch + gauss() * spread);
        // Meilleure arme possédée selon la distance (jamais le lance-roquettes).
        const has = (w) => b.owned.includes(w);
        if (dist < 9 && has('shotgun')) b.weapon = 'shotgun';
        else if (dist > 40 && has('sniper')) b.weapon = 'sniper';
        else if (has(this.weapon)) b.weapon = this.weapon;
        else if (has('rifle')) b.weapon = 'rifle';
        else if (has('smg')) b.weapon = 'smg';
        else if (has('sniper') && dist > 20) b.weapon = 'sniper';
        else b.weapon = has('pistol') ? 'pistol' : b.owned[0];
        room.tryFire(b, [ex, ey, ez], d, null);
        // Grenade de temps en temps à moyenne distance.
        if (flat > 8 && flat < 18 && b.nades > 0 && Math.random() < 0.015) {
          const v2 = C.NADE_SPEED * C.NADE_SPEED;
          const angle = 0.5 * Math.asin(Math.min(1, (C.NADE_GRAVITY * flat) / v2)) - 0.08;
          room.throwNade(b, [ex, ey, ez], dirFromAngles(wantYaw, angle));
        }
      }
    } else {
      this.target = null;
      if (this.waypoint) {
        const goal = this.route(b, this.waypoint);
        const dx = goal.x - b.x, dz = goal.z - b.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.3) {
          const sp = dist > 25 ? C.SPRINT_SPEED : C.WALK_SPEED;
          mx = (dx / dist) * sp;
          mz = (dz / dist) * sp;
          b.yaw = turnToward(b.yaw, Math.atan2(-dx, -dz), 5 * dt);
        }
        b.pitch *= 0.9;
      }
    }

    // Pouvoirs du Seigneur : radar, puis frappe sur l'ennemi le plus proche repéré.
    if (room.lordId === b.id && t >= this.nextPower) {
      this.nextPower = t + 1200 + Math.random() * 1500;
      if (!room.usePower(b, 'radar')) {
        let best = null;
        let bd = Infinity;
        for (const q of room.players.values()) {
          if (!q.alive || !room.isEnemy(b, q)) continue;
          const d = Math.hypot(q.x - b.x, q.z - b.z);
          if (d > 14 && d < C.STRIKE_RANGE && d < bd) { bd = d; best = q; }
        }
        if (best) room.usePower(b, 'strike', best.x, best.z);
      }
    }

    // Détection de blocage.
    let jump = false;
    if (t >= this.stuckCheckAt) {
      const moving = Math.hypot(mx, mz) > 1;
      if (this.lastPos && moving && Math.hypot(b.x - this.lastPos.x, b.z - this.lastPos.z) < 0.6) {
        this.stuck++;
        jump = true;
        this.strafe = -this.strafe;
        if (this.stuck >= 2) { this.pickWaypoint(room, b); this.stuck = 0; }
      } else {
        this.stuck = 0;
      }
      this.lastPos = { x: b.x, z: b.z };
      this.stuckCheckAt = t + 800;
    }
    // v0.9 : accroupi en tirant de loin.
    const tgt = this.target ? room.players.get(this.target) : null;
    const far = tgt && Math.hypot(tgt.x - b.x, tgt.z - b.z) > 20;
    b.crouch = this.crouchy && far && !b.downed ? 1 : 0;
    if (b.crouch) { mx *= C.CROUCH_SPEED / C.WALK_SPEED; mz *= C.CROUCH_SPEED / C.WALK_SPEED; }
    // v0.9 : la lave, on la contourne (et on en sort au plus vite si on y est).
    if (room.map.lava?.length) {
      const sp = Math.hypot(mx, mz);
      const ahead = inLava(room.map, b.x + mx * 0.5, b.z + mz * 0.5, 1.3) || inLava(room.map, b.x, b.z, 0.6);
      if (ahead) {
        const ax = b.x - ahead.x, az = b.z - ahead.z;
        const al = Math.hypot(ax, az) || 1;
        const v = Math.max(sp, C.WALK_SPEED);
        // On glisse le long du bord : composante tangente conservée + poussée vers l'extérieur.
        const tx = -az / al, tz = ax / al;
        const tang = (mx * tx + mz * tz) >= 0 ? 1 : -1;
        mx = (ax / al) * v * 0.7 + tx * tang * v * 0.7;
        mz = (az / al) * v * 0.7 + tz * tang * v * 0.7;
      }
      if (this.waypoint && inLava(room.map, this.waypoint.x, this.waypoint.z, 1)) this.waypoint = null;
    }
    stepPhysics(b, room.map.boxes, dt, mx, mz, jump);
  }
}
