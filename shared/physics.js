// Physique partagée : déplacement avec collisions (AABB) et raycasts pour les tirs.
import {
  PLAYER_RADIUS as R, PLAYER_HEIGHT as PH, GRAVITY, STEP_HEIGHT, JUMP_VELOCITY,
} from './constants.js';
import { MAP_HALF } from './map.js';

const EPS = 1e-4;

function overlaps(b, x, y, z) {
  return (
    x + R > b.min[0] && x - R < b.max[0] &&
    z + R > b.min[2] && z - R < b.max[2] &&
    y + PH > b.min[1] && y < b.max[1]
  );
}

// v0.9 — escalade : rebord saisissable devant le joueur (point d'arrivée) ou null.
export function findLedge(boxes, s, yaw, maxRise, stepH) {
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  for (const reach of [0.5, 0.75]) {
    const px = s.x + fx * reach, pz = s.z + fz * reach;
    let top = -1;
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (px + 0.05 < b.min[0] || px - 0.05 > b.max[0] || pz + 0.05 < b.min[2] || pz - 0.05 > b.max[2]) continue;
      if (b.max[1] <= s.y + stepH || b.max[1] > s.y + maxRise || b.min[1] > s.y + 1.2) continue;
      if (b.max[1] > top) top = b.max[1];
    }
    if (top < 0) continue;
    const tx = s.x + fx * (reach + 0.45), tz = s.z + fz * (reach + 0.45);
    // Place à l'arrivée, et rien au-dessus de la tête pendant la montée.
    if (collidesAny(boxes, tx, top + 0.01, tz) || collidesAny(boxes, s.x, top + 0.01, s.z)) continue;
    return { x: tx, y: top + 0.001, z: tz };
  }
  return null;
}

export function collidesAny(boxes, x, y, z) {
  for (let i = 0; i < boxes.length; i++) if (overlaps(boxes[i], x, y, z)) return boxes[i];
  return null;
}

function moveAxis(s, boxes, dx, dz) {
  if (!dx && !dz) return;
  const nx = s.x + dx;
  const nz = s.z + dz;
  const hit = collidesAny(boxes, nx, s.y, nz);
  if (!hit) { s.x = nx; s.z = nz; return; }
  // Marche : on monte automatiquement les petits obstacles (escaliers).
  const rise = hit.max[1] - s.y;
  if (rise > 0 && rise <= STEP_HEIGHT && !collidesAny(boxes, nx, hit.max[1] + EPS, nz)) {
    s.x = nx; s.z = nz; s.y = hit.max[1] + EPS;
    if (s.vy < 0) s.vy = 0;
    return;
  }
  // Bloqué : on se colle contre l'obstacle.
  let fx = s.x;
  let fz = s.z;
  if (dx) fx = dx > 0 ? hit.min[0] - R - EPS : hit.max[0] + R + EPS;
  if (dz) fz = dz > 0 ? hit.min[2] - R - EPS : hit.max[2] + R + EPS;
  if ((dx > 0 ? fx > s.x : fx < s.x) || (dz > 0 ? fz > s.z : fz < s.z)) {
    if (!collidesAny(boxes, fx, s.y, fz)) { s.x = fx; s.z = fz; }
  }
}

// s = { x, y, z, vy, onGround } ; mx/mz = vitesse horizontale voulue (m/s).
export function stepPhysics(s, boxes, dt, mx, mz, jump) {
  if (jump && s.onGround) { s.vy = JUMP_VELOCITY; s.onGround = false; }
  s.vy -= GRAVITY * dt;
  // Sous-pas pour éviter de traverser les murs fins.
  const dist = Math.hypot(mx, mz) * dt;
  const steps = Math.max(1, Math.ceil(dist / 0.3));
  for (let i = 0; i < steps; i++) {
    moveAxis(s, boxes, (mx * dt) / steps, 0);
    moveAxis(s, boxes, 0, (mz * dt) / steps);
  }
  let ny = s.y + s.vy * dt;
  s.onGround = false;
  if (ny <= 0) { ny = 0; s.vy = 0; s.onGround = true; }
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (overlaps(b, s.x, ny, s.z)) {
      if (s.vy <= 0) { ny = b.max[1]; s.vy = 0; s.onGround = true; }
      else { ny = b.min[1] - PH - EPS; s.vy = 0; }
    }
  }
  // Petite tolérance : posé sur une surface si on est pile dessus.
  if (!s.onGround && s.vy <= 0) {
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (Math.abs(ny - b.max[1]) < 0.02 && s.x + R > b.min[0] && s.x - R < b.max[0] && s.z + R > b.min[2] && s.z - R < b.max[2]) {
        s.onGround = true; s.vy = 0; break;
      }
    }
  }
  s.y = ny;
  const lim = MAP_HALF - R;
  s.x = Math.max(-lim, Math.min(lim, s.x));
  s.z = Math.max(-lim, Math.min(lim, s.z));
}

// Rayon / boîte (méthode des slabs). Retourne la distance ou Infinity.
export function rayBox(o, d, b, maxT) {
  let tmin = 0;
  let tmax = maxT;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) {
      if (o[i] < b.min[i] || o[i] > b.max[i]) return Infinity;
    } else {
      const inv = 1 / d[i];
      let t1 = (b.min[i] - o[i]) * inv;
      let t2 = (b.max[i] - o[i]) * inv;
      if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return Infinity;
    }
  }
  return tmin;
}

export function raycastBoxes(o, d, boxes, maxT) {
  let best = maxT;
  for (let i = 0; i < boxes.length; i++) {
    const t = rayBox(o, d, boxes[i], best);
    if (t < best) best = t;
  }
  return best;
}

export function rayGround(o, d) {
  if (d[1] >= 0) return Infinity;
  return -o[1] / d[1];
}

function raySphere(o, d, cx, cy, cz, r) {
  const ox = o[0] - cx, oy = o[1] - cy, oz = o[2] - cz;
  const b = ox * d[0] + oy * d[1] + oz * d[2];
  const c = ox * ox + oy * oy + oz * oz - r * r;
  const disc = b * b - c;
  if (disc < 0) return Infinity;
  const t = -b - Math.sqrt(disc);
  return t >= 0 ? t : Infinity;
}

// Hitbox joueur : sphère pour la tête, boîte pour le corps. (px,py,pz) = pieds.
const BODY = { min: [0, 0, 0], max: [0, 0, 0] };
export function rayPlayer(o, d, px, py, pz, drop = 0) {
  const th = raySphere(o, d, px, py + 1.62 - drop, pz, 0.26);
  BODY.min[0] = px - 0.36; BODY.min[1] = py; BODY.min[2] = pz - 0.36;
  BODY.max[0] = px + 0.36; BODY.max[1] = py + 1.42 - drop; BODY.max[2] = pz + 0.36;
  const tb = rayBox(o, d, BODY, 1000);
  if (th === Infinity && tb === Infinity) return null;
  return th <= tb ? { t: th, head: true } : { t: tb, head: false };
}

function pointInBoxes(boxes, x, y, z) {
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (x > b.min[0] && x < b.max[0] && y > b.min[1] && y < b.max[1] && z > b.min[2] && z < b.max[2]) return true;
  }
  return false;
}

// Projectile qui rebondit (grenades). n = { x, y, z, vx, vy, vz }.
export function stepProjectile(n, boxes, dt, gravity) {
  n.vy -= gravity * dt;
  const steps = 3;
  const h = dt / steps;
  for (let s = 0; s < steps; s++) {
    const nx = n.x + n.vx * h;
    if (pointInBoxes(boxes, nx, n.y, n.z)) { n.vx *= -0.4; n.vz *= 0.8; } else n.x = nx;
    const nz = n.z + n.vz * h;
    if (pointInBoxes(boxes, n.x, n.y, nz)) { n.vz *= -0.4; n.vx *= 0.8; } else n.z = nz;
    const ny = n.y + n.vy * h;
    if (ny < 0.08 || pointInBoxes(boxes, n.x, ny, n.z)) {
      n.vy = Math.abs(n.vy) < 1.5 ? 0 : n.vy * -0.35;
      n.vx *= 0.7; n.vz *= 0.7;
      if (ny < 0.08) n.y = 0.08;
    } else n.y = ny;
  }
  const lim = MAP_HALF - 0.2;
  n.x = Math.max(-lim, Math.min(lim, n.x));
  n.z = Math.max(-lim, Math.min(lim, n.z));
}

// Hauteur du sol (dessus de la boîte la plus haute) en un point.
export function surfaceHeight(boxes, x, z) {
  let h = 0;
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (x > b.min[0] && x < b.max[0] && z > b.min[2] && z < b.max[2] && b.max[1] > h && b.kind !== 'boundary') h = b.max[1];
  }
  return h;
}
