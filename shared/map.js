// Carte procédurale déterministe : forteresse centrale (le trône), ville en ruines autour.
// Tout est fait de boîtes alignées (AABB) : simple à rendre, à collisionner et à raycaster.
import { mulberry32 } from './rng.js';

export const MAP_HALF = 70;      // la carte fait 140 m x 140 m
export const FORT_HALF = 13;     // la forteresse fait 26 m x 26 m
export const WALL_H = 4;
export const WALL_T = 1.2;
export const GATE = 5;
export const TOWER_H = 7;
export const TOWER_S = 3.5;

function addBox(list, cx, y0, cz, w, h, d, kind, extra) {
  list.push({
    min: [cx - w / 2, y0, cz - d / 2],
    max: [cx + w / 2, y0 + h, cz + d / 2],
    kind,
    ...extra,
  });
}

// Rotation d'un quart de tour (k fois) autour du centre.
function rot(x, z, k) {
  for (let i = 0; i < k; i++) [x, z] = [-z, x];
  return [x, z];
}
function addRotBox(list, k, cx, y0, cz, w, h, d, kind) {
  const [x, z] = rot(cx, cz, k);
  if (k % 2) addBox(list, x, y0, z, d, h, w, kind);
  else addBox(list, x, y0, z, w, h, d, kind);
}

function boxesOverlap2D(a, b, margin) {
  return (
    a.min[0] - margin < b.max[0] && a.max[0] + margin > b.min[0] &&
    a.min[2] - margin < b.max[2] && a.max[2] + margin > b.min[2]
  );
}

export function buildMap(seed) {
  const rnd = mulberry32(seed);
  const boxes = [];
  const H = MAP_HALF;

  // Murs d'enceinte de la carte.
  addBox(boxes, 0, 0, -H - 0.5, 2 * H + 2, 8, 1, 'boundary');
  addBox(boxes, 0, 0, H + 0.5, 2 * H + 2, 8, 1, 'boundary');
  addBox(boxes, -H - 0.5, 0, 0, 1, 8, 2 * H + 2, 'boundary');
  addBox(boxes, H + 0.5, 0, 0, 1, 8, 2 * H + 2, 'boundary');

  // La forteresse : 4 côtés identiques, chacun = 2 pans de mur + une porte + un escalier.
  const F = FORT_HALF;
  const L = F - GATE / 2;
  for (let k = 0; k < 4; k++) {
    addRotBox(boxes, k, -(GATE / 2 + L / 2), 0, -F, L, WALL_H, WALL_T, 'wall');
    addRotBox(boxes, k, GATE / 2 + L / 2, 0, -F, L, WALL_H, WALL_T, 'wall');
    // Escalier intérieur pour monter sur le chemin de ronde.
    for (let i = 0; i < 8; i++) {
      const x = -GATE / 2 - 1 - i * 0.8 - 0.4;
      const z = -F + WALL_T / 2 + 0.75;
      addRotBox(boxes, k, x, 0, z, 0.8, (i + 1) * 0.5, 1.5, 'stair');
    }
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addBox(boxes, sx * F, 0, sz * F, TOWER_S, TOWER_H, TOWER_S, 'tower', { tower: true });
    }
  }
  // Couverts dans la cour du trône.
  for (const [x, z] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) {
    addBox(boxes, x, 0, z, 1.6, 1.2, 1.6, 'crate');
  }

  // Points d'apparition en anneau.
  const spawns = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    spawns.push({ x: Math.round(Math.cos(a) * 54 * 10) / 10, z: Math.round(Math.sin(a) * 54 * 10) / 10 });
  }
  const nearSpawn = (b, m) => spawns.some(
    (s) => s.x > b.min[0] - m && s.x < b.max[0] + m && s.z > b.min[2] - m && s.z < b.max[2] + m,
  );
  const fortZone = { min: [-F - 9, 0, -F - 9], max: [F + 9, 0, F + 9] };

  // Bâtiments.
  const buildings = [];
  for (let tries = 0; tries < 400 && buildings.length < 26; tries++) {
    const w = 5 + Math.floor(rnd() * 8);
    const d = 5 + Math.floor(rnd() * 8);
    const h = 4 + Math.floor(rnd() * 8);
    const cx = (rnd() * 2 - 1) * (H - 8);
    const cz = (rnd() * 2 - 1) * (H - 8);
    const b = { min: [cx - w / 2, 0, cz - d / 2], max: [cx + w / 2, h, cz + d / 2], kind: 'building', tint: Math.floor(rnd() * 4) };
    if (boxesOverlap2D(b, fortZone, 0)) continue;
    if (nearSpawn(b, 4)) continue;
    if (buildings.some((o) => boxesOverlap2D(b, o, 4.5))) continue;
    buildings.push(b);
  }
  boxes.push(...buildings);

  // Caisses et murets de couverture.
  const covers = [];
  for (let tries = 0; tries < 600 && covers.length < 70; tries++) {
    const lowWall = rnd() < 0.35;
    const w = lowWall ? 3 + rnd() * 4 : 1 + rnd() * 1.2;
    const d = lowWall ? 0.6 : 1 + rnd() * 1.2;
    const h = lowWall ? 1.2 : 0.9 + rnd() * 1.1;
    const swap = lowWall && rnd() < 0.5;
    const cx = (rnd() * 2 - 1) * (H - 4);
    const cz = (rnd() * 2 - 1) * (H - 4);
    const ww = swap ? d : w;
    const dd = swap ? w : d;
    const b = { min: [cx - ww / 2, 0, cz - dd / 2], max: [cx + ww / 2, h, cz + dd / 2], kind: lowWall ? 'lowwall' : 'crate' };
    if (boxesOverlap2D(b, { min: [-F - 3, 0, -F - 3], max: [F + 3, 0, F + 3] }, 0)) continue;
    if (nearSpawn(b, 2)) continue;
    if (buildings.some((o) => boxesOverlap2D(b, o, 2))) continue;
    if (covers.some((o) => boxesOverlap2D(b, o, 2.5))) continue;
    covers.push(b);
  }
  boxes.push(...covers);

  // Arrondi pour que client et serveur aient exactement les mêmes valeurs.
  for (const b of boxes) {
    for (let i = 0; i < 3; i++) {
      b.min[i] = Math.round(b.min[i] * 1000) / 1000;
      b.max[i] = Math.round(b.max[i] * 1000) / 1000;
    }
  }

  return { seed, boxes, spawns };
}
