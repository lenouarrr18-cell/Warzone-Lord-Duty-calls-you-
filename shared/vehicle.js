// v1.2 « Moteurs » — physique arcade du quad, partagée client (conduite prédite) / serveur (contrôle).
// Repère identique aux joueurs : yaw = 0 regarde vers -Z, avant = (-sin(yaw), -cos(yaw)).
import { GRAVITY } from './constants.js';
import { MAP_HALF } from './map.js';

export const QUAD_HP = 220;
export const QUAD_MAX_SPEED = 17;      // m/s en marche avant
export const QUAD_REVERSE = 6;         // m/s en marche arrière
export const QUAD_RESPAWN = 30;        // s après destruction
export const QUAD_COUNT = 4;
export const QUAD_COUNT_BR = 6;
export const QUAD_ENTER_DIST = 3;      // m pour monter
export const QUAD_HALF = 0.8;          // emprise au sol (carré, demi-côté)
export const QUAD_HEIGHT = 1.1;
export const QUAD_STEP = 0.45;         // marche franchissable
export const QUAD_SEAT = 0.55;         // hauteur des pieds du pilote assis au-dessus du sol du quad
export const QUAD_RUNOVER_SPEED = 7;   // m/s minimum pour renverser
export const QUAD_EXPLODE_RADIUS = 5;
export const QUAD_EXPLODE_DAMAGE = 90;

const ACCEL = 14, BRAKE = 24, DRAG = 0.6, ROLL = 2.2, TURN = 2.1;
const H = QUAD_HALF, EPS = 1e-4;

function hits(b, x, y, z) {
  return x + H > b.min[0] && x - H < b.max[0] && z + H > b.min[2] && z - H < b.max[2] &&
    y + QUAD_HEIGHT > b.min[1] && y < b.max[1];
}
export function quadCollides(boxes, x, y, z) {
  for (let i = 0; i < boxes.length; i++) if (hits(boxes[i], x, y, z)) return boxes[i];
  return null;
}

// Rayon / quad (boîte alignée englobante, suffisante pour un tir). Retourne la distance ou Infinity.
export function rayQuad(o, d, v, maxT = Infinity) {
  let tmin = 0, tmax = maxT;
  const mn = [v.x - H, v.y + 0.1, v.z - H], mx = [v.x + H, v.y + QUAD_HEIGHT, v.z + H];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) { if (o[i] < mn[i] || o[i] > mx[i]) return Infinity; continue; }
    const inv = 1 / d[i];
    let t1 = (mn[i] - o[i]) * inv, t2 = (mx[i] - o[i]) * inv;
    if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return Infinity;
  }
  return tmin;
}

// s = { x, y, z, yaw, speed, vy, steer } ; throttle ∈ [-1,1], steer ∈ [-1,1] (positif = à gauche).
// Retourne true si le quad a heurté un obstacle ce pas-ci.
export function stepQuad(s, boxes, dt, throttle, steer) {
  // Moteur / frein / marche arrière.
  if (throttle > 0) s.speed += (s.speed < 0 ? BRAKE : ACCEL) * throttle * dt;
  else if (throttle < 0) s.speed += (s.speed > 0 ? BRAKE : ACCEL * 0.6) * throttle * dt;
  else {
    const f = ROLL * dt;
    s.speed = Math.abs(s.speed) <= f ? 0 : s.speed - Math.sign(s.speed) * f;
  }
  s.speed -= s.speed * DRAG * 0.05 * dt * Math.abs(s.speed);
  s.speed = Math.max(-QUAD_REVERSE, Math.min(QUAD_MAX_SPEED, s.speed));
  // Direction : d'autant plus efficace qu'on roule (et inversée en marche arrière).
  s.steer = steer;
  const grip = Math.min(1, Math.abs(s.speed) / 4) * (1 - Math.min(0.45, Math.abs(s.speed) / QUAD_MAX_SPEED * 0.45));
  s.yaw += steer * TURN * grip * Math.sign(s.speed) * dt;
  // Déplacement par sous-pas, axe par axe : un mur pris de biais fait glisser, pris de face fait rebondir.
  const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw);
  const dist = Math.abs(s.speed) * dt;
  const n = Math.max(1, Math.ceil(dist / 0.25));
  let blockX = false, blockZ = false;
  for (let i = 0; i < n; i++) {
    for (let ax = 0; ax < 2; ax++) {
      if (ax === 0 ? blockX : blockZ) continue;
      const dx = ax === 0 ? fx * s.speed * dt / n : 0, dz = ax === 1 ? fz * s.speed * dt / n : 0;
      if (Math.abs(dx) + Math.abs(dz) < 1e-6) continue;
      const nx = s.x + dx, nz = s.z + dz;
      const hit = quadCollides(boxes, nx, s.y, nz);
      if (!hit) { s.x = nx; s.z = nz; continue; }
      const rise = hit.max[1] - s.y;
      if (rise > 0 && rise <= QUAD_STEP && !quadCollides(boxes, nx, hit.max[1] + EPS, nz)) {
        s.x = nx; s.z = nz; s.y = hit.max[1] + EPS; if (s.vy < 0) s.vy = 0; continue;
      }
      if (ax === 0) blockX = true; else blockZ = true;
    }
  }
  const head = (blockX ? Math.abs(fx) : 0) + (blockZ ? Math.abs(fz) : 0);
  let bumped = false;
  if (head > 0.75) { bumped = true; s.speed *= -0.25; }
  else if (head > 0) s.speed *= 1 - head * 0.25;
  // Gravité : on retombe sur le sol ou le dessus d'une boîte.
  s.vy = (s.vy || 0) - GRAVITY * dt;
  let ny = s.y + s.vy * dt;
  if (ny <= 0) { ny = 0; s.vy = 0; }
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (hits(b, s.x, ny, s.z)) {
      if (s.vy <= 0 && b.max[1] - ny <= QUAD_STEP + 0.6) { ny = b.max[1]; s.vy = 0; }
    }
  }
  s.y = ny;
  const lim = MAP_HALF - H;
  if (Math.abs(s.x) > lim || Math.abs(s.z) > lim) {
    s.x = Math.max(-lim, Math.min(lim, s.x));
    s.z = Math.max(-lim, Math.min(lim, s.z));
    s.speed *= 0.5;
  }
  return bumped;
}
