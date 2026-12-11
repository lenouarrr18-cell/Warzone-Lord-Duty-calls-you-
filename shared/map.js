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

// Cartes en rotation : même forteresse au centre (le trône), terrain et ambiance différents.
export const MAPS = [
  { id: 0, name: 'Forteresse du Crépuscule', seed: 1337, theme: 'dusk', buildings: 26, bMin: 5, bRange: 8, bHigh: 8, covers: 70, lowWall: 0.35 },
  { id: 1, name: 'Citadelle des Neiges', seed: 4242, theme: 'snow', buildings: 38, bMin: 4, bRange: 5, bHigh: 6, covers: 95, lowWall: 0.55 },
  { id: 2, name: 'Port de Minuit', seed: 9031, theme: 'night', buildings: 44, bMin: 3, bRange: 4, bHigh: 3, covers: 80, lowWall: 0.4, containers: true },
  { id: 3, name: 'Volcan de Cendres', seed: 6661, theme: 'ash', buildings: 22, bMin: 5, bRange: 7, bHigh: 5, covers: 85, lowWall: 0.5, lava: 11 },
];

const BUILT = new Map();
// Carte construite (mise en cache) à partir de son numéro.
// Dans une coulée de lave ? (marge > 0 pour l'éviter de loin)
export function inLava(map, x, z, margin = 0) {
  for (const l of map.lava ?? []) if (Math.hypot(x - l.x, z - l.z) < l.r + margin) return l;
  return null;
}

export function getMap(id) {
  const def = MAPS[id] ?? MAPS[0];
  if (!BUILT.has(def.id)) BUILT.set(def.id, buildMap(def.seed, def));
  return BUILT.get(def.id);
}

export function buildMap(seed, def = MAPS[0]) {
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
  for (let tries = 0; tries < 500 && buildings.length < def.buildings; tries++) {
    let w = def.bMin + Math.floor(rnd() * def.bRange);
    let d = def.bMin + Math.floor(rnd() * def.bRange);
    let h = 4 + Math.floor(rnd() * def.bHigh);
    let kind = 'building';
    if (def.containers && rnd() < 0.6) {
      // Conteneurs du port : longs, bas, parfois empilés (on grimpe dessus par les caisses).
      kind = 'container';
      w = 6 + Math.floor(rnd() * 3) * 2;
      d = 2.6;
      h = rnd() < 0.3 ? 5.2 : 2.6;
      if (rnd() < 0.5) [w, d] = [d, w];
    }
    const cx = (rnd() * 2 - 1) * (H - 8);
    const cz = (rnd() * 2 - 1) * (H - 8);
    const b = { min: [cx - w / 2, 0, cz - d / 2], max: [cx + w / 2, h, cz + d / 2], kind, tint: Math.floor(rnd() * 4) };
    if (boxesOverlap2D(b, fortZone, 0)) continue;
    if (nearSpawn(b, 4)) continue;
    if (buildings.some((o) => boxesOverlap2D(b, o, 4.5))) continue;
    buildings.push(b);
  }
  boxes.push(...buildings);

  // Caisses et murets de couverture.
  const covers = [];
  for (let tries = 0; tries < 800 && covers.length < def.covers; tries++) {
    const lowWall = rnd() < def.lowWall;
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

  // v0.9 — coulées de lave (Volcan de Cendres) : disques au sol qui brûlent, loin des abris et des apparitions.
  const lava = [];
  for (let tries = 0; tries < 600 && lava.length < (def.lava ?? 0); tries++) {
    const r = 2.6 + rnd() * 2.6;
    const x = (rnd() * 2 - 1) * (H - 8);
    const z = (rnd() * 2 - 1) * (H - 8);
    const zone = { min: [x - r, 0, z - r], max: [x + r, 0, z + r] };
    if (boxesOverlap2D(zone, { min: [-F - 4, 0, -F - 4], max: [F + 4, 0, F + 4] }, 0)) continue;
    if (nearSpawn(zone, 5)) continue;
    if (boxes.some((o) => o.kind !== 'boundary' && boxesOverlap2D(zone, o, 1.2))) continue;
    if (lava.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + r + 6)) continue;
    lava.push({ x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, r: Math.round(r * 100) / 100 });
  }

  // Arrondi pour que client et serveur aient exactement les mêmes valeurs.
  for (const b of boxes) {
    for (let i = 0; i < 3; i++) {
      b.min[i] = Math.round(b.min[i] * 1000) / 1000;
      b.max[i] = Math.round(b.max[i] * 1000) / 1000;
    }
  }

  return { id: def.id, name: def.name, theme: def.theme, seed, boxes, spawns, lava };
}
