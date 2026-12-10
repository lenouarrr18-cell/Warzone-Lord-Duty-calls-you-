// Rendu du monde : ciel, sol, bâtiments, forteresse, trône. Textures générées en code.
import * as THREE from 'three';
import { MAP_HALF, FORT_HALF, TOWER_H, TOWER_S } from '../../shared/map.js';
import { CAPTURE_RADIUS } from '../../shared/constants.js';

function canvasTex(size, draw, repeat = true) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

function noise(g, s, n, colors, min = 1, max = 3) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = colors[(Math.random() * colors.length) | 0];
    const r = min + Math.random() * (max - min);
    g.fillRect(Math.random() * s, Math.random() * s, r, r);
  }
}

const TEX = {
  ground: () => canvasTex(512, (g, s) => {
    g.fillStyle = '#6b6a4a'; g.fillRect(0, 0, s, s);
    noise(g, s, 9000, ['#5f5e40', '#77744f', '#6f7350', '#5a5639', '#817b57'], 1, 4);
    noise(g, s, 400, ['#4a4632', '#8a8463'], 4, 10);
  }),
  stone: () => canvasTex(256, (g, s) => {
    g.fillStyle = '#d8d2c6'; g.fillRect(0, 0, s, s);
    const rows = 8; const h = s / rows;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (s / 8);
      for (let c = -1; c < 4; c++) {
        const shade = 190 + Math.random() * 50;
        g.fillStyle = `rgb(${shade},${shade - 6},${shade - 16})`;
        g.fillRect(c * (s / 4) + off + 2, r * h + 2, s / 4 - 4, h - 4);
      }
    }
    noise(g, s, 1500, ['rgba(0,0,0,0.08)', 'rgba(255,255,255,0.08)'], 1, 3);
  }),
  facade: () => canvasTex(128, (g, s) => {
    g.fillStyle = '#e6e6e6'; g.fillRect(0, 0, s, s);
    noise(g, s, 600, ['rgba(0,0,0,0.06)', 'rgba(255,255,255,0.1)'], 1, 3);
    g.fillStyle = '#c9c9c9'; g.fillRect(0, s * 0.9, s, s * 0.1);
    g.fillStyle = '#3a4250'; g.fillRect(s * 0.25, s * 0.25, s * 0.5, s * 0.5);
    g.fillStyle = '#5a6577'; g.fillRect(s * 0.25, s * 0.25, s * 0.5, s * 0.12);
    g.strokeStyle = '#9a9a9a'; g.lineWidth = 4; g.strokeRect(s * 0.25, s * 0.25, s * 0.5, s * 0.5);
  }),
  roof: () => canvasTex(128, (g, s) => {
    g.fillStyle = '#7d7d78'; g.fillRect(0, 0, s, s);
    noise(g, s, 1200, ['#6e6e69', '#8a8a84', '#757570'], 1, 3);
  }),
  crate: () => canvasTex(128, (g, s) => {
    g.fillStyle = '#a07a45'; g.fillRect(0, 0, s, s);
    g.strokeStyle = '#5e4424'; g.lineWidth = 10; g.strokeRect(5, 5, s - 10, s - 10);
    g.beginPath(); g.moveTo(5, 5); g.lineTo(s - 5, s - 5); g.moveTo(s - 5, 5); g.lineTo(5, s - 5); g.stroke();
    noise(g, s, 400, ['rgba(0,0,0,0.1)', 'rgba(255,255,255,0.08)'], 1, 3);
  }),
  concrete: () => canvasTex(128, (g, s) => {
    g.fillStyle = '#bdbdb5'; g.fillRect(0, 0, s, s);
    noise(g, s, 1500, ['#aaa9a1', '#cacac2', '#b2b1a9'], 1, 3);
    g.fillStyle = 'rgba(0,0,0,0.15)'; g.fillRect(0, s - 6, s, 6);
  }),
  tiles: () => canvasTex(256, (g, s) => {
    g.fillStyle = '#8a8172'; g.fillRect(0, 0, s, s);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const v = 140 + Math.random() * 40;
      g.fillStyle = `rgb(${v},${v - 8},${v - 20})`;
      g.fillRect(x * 64 + 2, y * 64 + 2, 60, 60);
    }
  }),
};

// Construit une géométrie fusionnée pour une liste de boîtes, avec des UV en mètres
// (la texture se répète proprement quelle que soit la taille de la boîte).
function boxBatch(boxes, { texSize = 2, top = true, sides = true, colorOf = null }) {
  const pos = [], nor = [], uv = [], col = [];
  const c = new THREE.Color();
  const quad = (a, b, cc, d, n, u0, v0, u1, v1) => {
    pos.push(...a, ...b, ...cc, ...a, ...cc, ...d);
    for (let i = 0; i < 6; i++) nor.push(...n);
    uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
    for (let i = 0; i < 6; i++) col.push(c.r, c.g, c.b);
  };
  for (const b of boxes) {
    const [x0, y0, z0] = b.min;
    const [x1, y1, z1] = b.max;
    if (colorOf) c.set(colorOf(b)); else c.setRGB(1, 1, 1);
    const ts = texSize;
    const vy0 = y0 / ts, vy1 = y1 / ts;
    if (sides) {
      quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], -z1 / ts, vy0, -z0 / ts, vy1);
      quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], z0 / ts, vy0, z1 / ts, vy1);
      quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], x0 / ts, vy0, x1 / ts, vy1);
      quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], -x1 / ts, vy0, -x0 / ts, vy1);
    }
    if (top) {
      quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], x0 / ts, -z1 / ts, x1 / ts, -z0 / ts);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeBoundingSphere();
  return g;
}

function mesh(scene, geo, mat, shadows) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = shadows;
  m.receiveShadow = shadows;
  scene.add(m);
  return m;
}

const BUILDING_TINTS = ['#c9c1b0', '#a9b3b8', '#c4a789', '#9ea596'];

export function buildWorld(scene, map, { shadows }) {
  // Ciel dégradé.
  const skyGeo = new THREE.SphereGeometry(350, 24, 12);
  const top = new THREE.Color('#27466f');
  const mid = new THREE.Color('#7f9cc0');
  const hor = new THREE.Color('#f2b37a');
  const colors = [];
  const p = skyGeo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / 350;
    const c = y > 0.25 ? mid.clone().lerp(top, (y - 0.25) / 0.75) : hor.clone().lerp(mid, Math.max(0, y) / 0.25);
    colors.push(c.r, c.g, c.b);
  }
  skyGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const sky = new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  scene.add(sky);
  scene.fog = new THREE.Fog('#d9b896', 60, 230);

  // Lumières.
  scene.add(new THREE.HemisphereLight('#c7d8f0', '#5b4a3a', 1.1));
  const sun = new THREE.DirectionalLight('#ffe2b8', 2.2);
  sun.position.set(-60, 90, 40);
  if (shadows) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const s = sun.shadow.camera;
    s.left = -85; s.right = 85; s.top = 85; s.bottom = -85; s.near = 10; s.far = 250;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.04;
  }
  scene.add(sun);

  // Sol.
  const groundTex = TEX.ground();
  groundTex.repeat.set(36, 36);
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(MAP_HALF * 2 + 60, MAP_HALF * 2 + 60),
    new THREE.MeshStandardMaterial({ map: groundTex, roughness: 1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = shadows;
  scene.add(ground);

  const court = TEX.tiles();
  court.repeat.set(FORT_HALF / 2, FORT_HALF / 2);
  const courtMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(FORT_HALF * 2, FORT_HALF * 2),
    new THREE.MeshStandardMaterial({ map: court, roughness: 0.9 }),
  );
  courtMesh.rotation.x = -Math.PI / 2;
  courtMesh.position.y = 0.01;
  courtMesh.receiveShadow = shadows;
  scene.add(courtMesh);

  // Boîtes par type.
  const by = (k) => map.boxes.filter((b) => b.kind === k);
  const stoneMat = new THREE.MeshStandardMaterial({ map: TEX.stone(), vertexColors: true, roughness: 0.95 });
  mesh(scene, boxBatch([...by('wall'), ...by('tower'), ...by('stair')], { texSize: 2, colorOf: (b) => (b.kind === 'tower' ? '#b8ad99' : b.kind === 'stair' ? '#c9bfae' : '#d4cab8') }), stoneMat, shadows);
  const buildings = by('building');
  mesh(scene, boxBatch(buildings, { texSize: 3, top: false, colorOf: (b) => BUILDING_TINTS[b.tint ?? 0] }), new THREE.MeshStandardMaterial({ map: TEX.facade(), vertexColors: true, roughness: 0.9 }), shadows);
  mesh(scene, boxBatch(buildings, { texSize: 4, sides: false }), new THREE.MeshStandardMaterial({ map: TEX.roof(), roughness: 1 }), shadows);
  mesh(scene, boxBatch(by('crate'), { texSize: 1.4 }), new THREE.MeshStandardMaterial({ map: TEX.crate(), roughness: 0.9 }), shadows);
  mesh(scene, boxBatch([...by('lowwall'), ...by('boundary')], { texSize: 2, colorOf: (b) => (b.kind === 'boundary' ? '#7d7f84' : '#d0d0c8') }), new THREE.MeshStandardMaterial({ map: TEX.concrete(), vertexColors: true, roughness: 1 }), shadows);

  // Créneaux décoratifs sur les murs et les tours.
  const merlons = [];
  for (const b of [...by('wall'), ...by('tower')]) {
    const alongX = b.max[0] - b.min[0] > b.max[2] - b.min[2];
    const len = alongX ? b.max[0] - b.min[0] : b.max[2] - b.min[2];
    const n = Math.floor(len / 1.4);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const outer = 0.25;
      if (alongX) {
        const x = b.min[0] + t * len;
        const zc = b.max[2] > 0 ? b.max[2] - outer : b.min[2] + outer;
        merlons.push({ min: [x - 0.35, b.max[1], zc - 0.25], max: [x + 0.35, b.max[1] + 0.6, zc + 0.25] });
      } else {
        const z = b.min[2] + t * len;
        const xc = b.max[0] > 0 ? b.max[0] - outer : b.min[0] + outer;
        merlons.push({ min: [xc - 0.25, b.max[1], z - 0.35], max: [xc + 0.25, b.max[1] + 0.6, z + 0.35] });
      }
    }
  }
  mesh(scene, boxBatch(merlons, { texSize: 2, colorOf: () => '#cfc5b2' }), stoneMat, shadows);

  // Le trône : estrade, siège, mât et bannière.
  const throne = new THREE.Group();
  const gold = new THREE.MeshStandardMaterial({ color: '#d4a93a', metalness: 0.8, roughness: 0.3 });
  const darkStone = new THREE.MeshStandardMaterial({ color: '#5b544c', roughness: 0.9 });
  const dais = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.6, 0.25, 8), darkStone);
  dais.position.y = 0.12;
  throne.add(dais);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 0.8), gold);
  seat.position.y = 0.5;
  throne.add(seat);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.4, 0.15), gold);
  back.position.set(0, 1.2, 0.35);
  throne.add(back);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 8, 6), darkStone);
  pole.position.set(0, 4, 0.8);
  throne.add(pole);
  const flagMat = new THREE.MeshStandardMaterial({ color: '#dddddd', side: THREE.DoubleSide, roughness: 0.8 });
  const flagGeo = new THREE.PlaneGeometry(2.2, 1.3, 10, 4);
  flagGeo.translate(1.1, 0, 0);
  const flag = new THREE.Mesh(flagGeo, flagMat);
  flag.position.set(0.06, 7.2, 0.8);
  throne.add(flag);
  throne.traverse((o) => { if (o.isMesh) { o.castShadow = shadows; o.receiveShadow = shadows; } });
  scene.add(throne);

  // Bannières sur les tours (elles prennent la couleur du Seigneur).
  const bannerMat = new THREE.MeshStandardMaterial({ color: '#888888', side: THREE.DoubleSide, roughness: 0.8 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    for (const face of ['x', 'z']) {
      const bn = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 3.2), bannerMat);
      const off = TOWER_S / 2 + 0.03;
      if (face === 'x') { bn.position.set(sx * (FORT_HALF + off), TOWER_H - 2.2, sz * FORT_HALF); bn.rotation.y = Math.PI / 2; }
      else { bn.position.set(sx * FORT_HALF, TOWER_H - 2.2, sz * (FORT_HALF + off)); }
      scene.add(bn);
    }
  }

  // Cercle de capture au sol.
  const ringMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(CAPTURE_RADIUS - 0.3, CAPTURE_RADIUS, 64), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  scene.add(ring);
  const fillMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false });
  const fill = new THREE.Mesh(new THREE.CircleGeometry(CAPTURE_RADIUS - 0.3, 64), fillMat);
  fill.rotation.x = -Math.PI / 2;
  fill.position.y = 0.03;
  scene.add(fill);

  // Colonne de lumière visible de loin au-dessus du trône.
  const beamMat = new THREE.MeshBasicMaterial({ color: '#ffd76a', transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 120, 12, 1, true), beamMat);
  beam.position.y = 60;
  scene.add(beam);

  const neutral = new THREE.Color('#dddddd');
  const tmp = new THREE.Color();
  let time = 0;
  const flagPos = flagGeo.attributes.position;
  const flagBase = Float32Array.from(flagPos.array);

  return {
    sun,
    update(dt, game, colorOf) {
      time += dt;
      const lordColor = game.l ? colorOf(game.l) : null;
      const capColor = game.c ? colorOf(game.c) : null;
      flagMat.color.lerp(tmp.set(lordColor ?? '#dddddd'), 0.1);
      bannerMat.color.lerp(tmp.set(lordColor ?? '#888888'), 0.1);
      if (game.ct) {
        const pulse = 0.5 + 0.5 * Math.sin(time * 10);
        ringMat.color.set('#ff7a1a');
        ringMat.opacity = 0.4 + pulse * 0.5;
        fillMat.color.set('#ff7a1a');
        fillMat.opacity = 0.1 + pulse * 0.1;
      } else {
        ringMat.color.lerp(tmp.set(capColor ?? '#ffffff'), 0.2);
        ringMat.opacity = 0.35 + game.cp * 0.5;
        fillMat.color.copy(ringMat.color);
        fillMat.opacity = 0.06 + game.cp * 0.18;
      }
      beamMat.color.lerp(lordColor ? tmp.set(lordColor) : neutral, 0.1);
      beamMat.opacity = game.l ? 0.22 : 0.1;
      // Le drapeau monte avec la jauge de capture et ondule.
      flag.position.y = 1.6 + game.cp * 5.6;
      for (let i = 0; i < flagPos.count; i++) {
        const x = flagBase[i * 3];
        flagPos.setZ(i, Math.sin(time * 4 + x * 2.2) * 0.12 * (x / 2.2));
      }
      flagPos.needsUpdate = true;
    },
  };
}
