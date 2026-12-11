// Modèles 3D low-poly faits en code : soldats, armes en vue FPS, couronne.
import * as THREE from 'three';

const box = (w, h, d, mat, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
};

const GEAR = new THREE.MeshStandardMaterial({ color: '#2d3036', roughness: 0.8 });
const SKIN = new THREE.MeshStandardMaterial({ color: '#c9a27e', roughness: 0.9 });
const GUN = new THREE.MeshStandardMaterial({ color: '#3d4148', roughness: 0.45, metalness: 0.5 });
const GUN2 = new THREE.MeshStandardMaterial({ color: '#575c64', roughness: 0.6, metalness: 0.3 });
const WOOD = new THREE.MeshStandardMaterial({ color: '#6b4a2b', roughness: 0.8 });
const GOLD_SEE_THROUGH = new THREE.MeshBasicMaterial({ color: '#ffd23f', depthTest: false, transparent: true, opacity: 0.95 });

export function makeCrown() {
  const g = new THREE.Group();
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.22, 0.14, 10, 1, true), GOLD_SEE_THROUGH);
  g.add(band);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.18, 4), GOLD_SEE_THROUGH);
    spike.position.set(Math.cos(a) * 0.24, 0.15, Math.sin(a) * 0.24);
    g.add(spike);
  }
  g.traverse((o) => { o.renderOrder = 999; });
  return g;
}

function makeLabel(text, color) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.font = 'bold 30px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 6;
  g.strokeStyle = 'rgba(0,0,0,0.75)';
  g.strokeText(text, 128, 30);
  g.fillStyle = '#ffffff';
  g.fillText(text, 128, 30);
  g.fillStyle = color;
  g.fillRect(78, 52, 100, 6);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.set(1.6, 0.4, 1);
  return s;
}

// Soldat tourné vers -Z (même convention que la caméra).
const GOLD = new THREE.MeshStandardMaterial({ color: '#d9ad3c', metalness: 0.8, roughness: 0.3 });
const BONE = new THREE.MeshStandardMaterial({ color: '#ece6d6', roughness: 0.6 });
const BLACK = new THREE.MeshStandardMaterial({ color: '#16171a', roughness: 0.9 });
const PLUME = new THREE.MeshStandardMaterial({ color: '#c0262d', roughness: 0.8 });

// Accessoires selon le skin (voir SKINS dans shared/constants.js).
function addSkin(upper, skin, team, helmet) {
  if (skin === 1) { // béret
    helmet.scale.set(1.05, 0.55, 1.05);
    helmet.position.set(0.04, 0.97, 0.02);
    helmet.rotation.z = -0.25;
  }
  if (skin === 2) { // cagoule
    upper.add(box(0.32, 0.18, 0.04, BLACK, 0, 0.74, -0.15));
  }
  if (skin === 3) { // plumet
    const p = box(0.06, 0.34, 0.2, PLUME, 0, 1.18, 0.04);
    p.rotation.x = 0.35;
    upper.add(p);
  }
  if (skin === 4) { // cape
    const cape = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 1.1), team);
    cape.material = team.clone();
    cape.material.side = THREE.DoubleSide;
    cape.material.color.multiplyScalar(0.6);
    cape.userData.ownMat = true;
    cape.position.set(0, 0.15, 0.2);
    cape.rotation.x = -0.12;
    upper.add(cape);
  }
  if (skin === 5) { // masque de crâne
    upper.add(box(0.31, 0.22, 0.04, BONE, 0, 0.78, -0.16));
    upper.add(box(0.07, 0.06, 0.02, BLACK, -0.07, 0.82, -0.185));
    upper.add(box(0.07, 0.06, 0.02, BLACK, 0.07, 0.82, -0.185));
  }
  if (skin === 6 || skin === 7) { // épaulettes d'or
    upper.add(box(0.18, 0.08, 0.3, GOLD, 0.32, 0.6, 0));
    upper.add(box(0.18, 0.08, 0.3, GOLD, -0.32, 0.6, 0));
  }
  if (skin === 7) { // armure royale
    upper.add(box(0.62, 0.36, 0.38, GOLD, 0, 0.38, 0));
    upper.add(box(0.06, 0.12, 0.3, GOLD, 0, 1.1, 0.02));
  }
}

export function createSoldier(color, skin = 0) {
  const group = new THREE.Group();
  const team = new THREE.MeshStandardMaterial({ color, roughness: 0.7 });
  const legL = box(0.22, 0.8, 0.26, GEAR, -0.13, 0.4, 0);
  const legR = box(0.22, 0.8, 0.26, GEAR, 0.13, 0.4, 0);
  legL.geometry.translate(0, -0.4, 0); legL.position.y = 0.8;
  legR.geometry.translate(0, -0.4, 0); legR.position.y = 0.8;
  group.add(legL, legR);

  const upper = new THREE.Group();
  upper.position.y = 0.85;
  group.add(upper);
  upper.add(box(0.56, 0.62, 0.32, team, 0, 0.32, 0));        // torse
  upper.add(box(0.6, 0.4, 0.36, GEAR, 0, 0.36, 0));          // gilet
  upper.add(box(0.3, 0.3, 0.3, SKIN, 0, 0.8, 0));            // tête
  const helmet = box(0.36, 0.14, 0.38, team, 0, 0.98, 0.02); // casque
  upper.add(helmet);
  if (skin !== 2 && skin !== 5) upper.add(box(0.32, 0.06, 0.04, GEAR, 0, 0.82, -0.16)); // lunettes
  addSkin(upper, skin, team, helmet);
  const armR = box(0.14, 0.14, 0.5, team, 0.24, 0.42, -0.22);
  const armL = box(0.14, 0.14, 0.5, team, -0.14, 0.42, -0.3);
  armL.rotation.y = 0.5;
  upper.add(armR, armL);
  const gun = new THREE.Group();
  gun.position.set(0.12, 0.42, -0.45);
  gun.add(box(0.08, 0.12, 0.6, GUN));
  const barrel = box(0.04, 0.04, 0.4, GUN, 0, 0.02, -0.45);
  gun.add(barrel);
  upper.add(gun);

  const label = makeLabel('', color);
  label.position.y = 2.25;
  group.add(label);
  const crown = makeCrown();
  crown.position.y = 2.6;
  crown.visible = false;
  group.add(crown);

  group.traverse((o) => { if (o.isMesh && o !== crown) o.castShadow = true; });

  let walk = 0;
  return {
    group, upper, crown, label, skin,
    setName(name) {
      group.remove(this.label);
      this.label.material.map.dispose();
      this.label = makeLabel(name, color);
      this.label.position.y = 2.25;
      group.add(this.label);
    },
    setWeapon(idx) {
      // 0 = fusil, 1 = PM (court), 2 = sniper (long)
      barrel.scale.z = idx === 2 ? 2.2 : idx === 1 ? 0.5 : 1;
      barrel.position.z = idx === 2 ? -0.7 : idx === 1 ? -0.35 : -0.45;
    },
    animate(dt, speed, pitch) {
      walk += dt * speed * 1.6;
      const a = speed > 0.5 ? Math.sin(walk) * 0.6 : 0;
      legL.rotation.x = a;
      legR.rotation.x = -a;
      upper.rotation.x = pitch * 0.6;
    },
    dispose() {
      group.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); if (o.userData.ownMat) o.material.dispose(); } });
      team.dispose();
      this.label.material.map.dispose();
    },
  };
}

// Arme en vue à la première personne, attachée à la caméra.
export function createViewModel() {
  const group = new THREE.Group();
  const hip = new THREE.Vector3(0.2, -0.2, -0.4);
  group.position.copy(hip);
  group.scale.setScalar(0.85);

  const rifle = new THREE.Group();
  rifle.add(box(0.07, 0.09, 0.38, GUN));
  rifle.add(box(0.03, 0.03, 0.3, GUN, 0, 0.015, -0.33));
  rifle.add(box(0.065, 0.075, 0.2, GUN2, 0, 0, -0.22));
  const mag = box(0.05, 0.15, 0.07, WOOD, 0, -0.1, -0.06);
  mag.rotation.x = 0.2;
  rifle.add(mag);
  rifle.add(box(0.05, 0.08, 0.18, GUN2, 0, -0.01, 0.25));
  rifle.add(box(0.035, 0.04, 0.09, GUN2, 0, 0.065, -0.02));
  rifle.add(box(0.012, 0.03, 0.01, GUN, 0, 0.07, -0.4));
  rifle.add(box(0.08, 0.06, 0.1, GEAR, 0, -0.07, 0.08));
  rifle.add(box(0.08, 0.06, 0.12, GEAR, 0, -0.05, -0.24));

  const sniper = new THREE.Group();
  sniper.add(box(0.07, 0.09, 0.46, GUN));
  sniper.add(box(0.025, 0.025, 0.56, GUN, 0, 0.015, -0.5));
  const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.3, 10), GUN2);
  scope.rotation.x = Math.PI / 2;
  scope.position.set(0, 0.09, -0.05);
  sniper.add(scope);
  sniper.add(box(0.06, 0.1, 0.24, WOOD, 0, -0.02, 0.3));
  sniper.add(box(0.045, 0.08, 0.06, GUN2, 0, -0.08, -0.02));
  sniper.add(box(0.08, 0.06, 0.1, GEAR, 0, -0.07, 0.1));
  sniper.add(box(0.08, 0.06, 0.12, GEAR, 0, -0.05, -0.26));
  sniper.visible = false;

  const smg = new THREE.Group();
  smg.add(box(0.065, 0.1, 0.3, GUN));
  smg.add(box(0.035, 0.035, 0.12, GUN2, 0, 0.015, -0.2));
  smg.add(box(0.04, 0.2, 0.05, GUN2, 0, -0.13, -0.05));
  smg.add(box(0.03, 0.04, 0.06, GUN2, 0, 0.07, 0.02));
  smg.add(box(0.04, 0.05, 0.16, GEAR, 0, -0.01, 0.2));
  smg.add(box(0.08, 0.06, 0.1, GEAR, 0, -0.07, 0.06));
  smg.add(box(0.08, 0.06, 0.1, GEAR, 0, -0.04, -0.17));
  smg.visible = false;

  group.add(rifle, smg, sniper);

  const flashMat = new THREE.MeshBasicMaterial({ color: '#ffd27a', transparent: true, opacity: 0.9, depthWrite: false, fog: false });
  const flash = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.22), flashMat);
  flash.visible = false;
  group.add(flash);
  const muzzle = new THREE.Object3D();
  group.add(muzzle);

  const muzzleZ = { rifle: -0.5, smg: -0.28, sniper: -0.8 };
  const aimPos = { rifle: new THREE.Vector3(0, -0.085, -0.3), smg: new THREE.Vector3(0, -0.09, -0.28), sniper: new THREE.Vector3(0, -0.09, -0.25) };

  let kick = 0;
  let bob = 0;
  let flashT = 0;
  let current = 'rifle';
  let switchT = 0;
  const target = new THREE.Vector3();

  const setWeapon = (w) => {
    current = w;
    rifle.visible = w === 'rifle';
    smg.visible = w === 'smg';
    sniper.visible = w === 'sniper';
    muzzle.position.set(0, 0.015, muzzleZ[w]);
    flash.position.set(0, 0.015, muzzleZ[w] - 0.05);
    switchT = 0.35;
  };
  setWeapon('rifle');
  switchT = 0;

  return {
    group, muzzle,
    setWeapon,
    fire() {
      kick = current === 'sniper' ? 1 : 0.6;
      flashT = 0.05;
      flash.rotation.z = Math.random() * Math.PI;
      flash.visible = true;
    },
    update(dt, { speed, aiming, onGround, reloading }) {
      bob += dt * (speed > 0.5 && onGround ? speed * 1.3 : 0);
      kick = Math.max(0, kick - dt * 8);
      switchT = Math.max(0, switchT - dt);
      flashT -= dt;
      if (flashT <= 0) flash.visible = false;
      target.copy(aiming ? aimPos[current] : hip);
      const bobAmt = aiming ? 0.002 : 0.012;
      target.x += Math.sin(bob) * bobAmt;
      target.y += Math.abs(Math.cos(bob)) * bobAmt - switchT * 0.6 - (reloading ? 0.12 : 0);
      target.z += kick * 0.06;
      group.position.lerp(target, Math.min(1, dt * 18));
      group.rotation.x = kick * 0.12 + (reloading ? -0.5 : 0) * 0.6;
      group.rotation.z = reloading ? 0.35 : 0;
    },
  };
}

const NADE_MAT = new THREE.MeshStandardMaterial({ color: '#3f5a2c', roughness: 0.6 });
const NADE_GEO = new THREE.SphereGeometry(0.1, 10, 8);
export function createGrenade() {
  const m = new THREE.Mesh(NADE_GEO, NADE_MAT);
  m.castShadow = true;
  return m;
}

// Butin du Battle Royale : petit objet flottant et lumineux.
const LOOT_COLORS = { rifle: '#ffd23f', sniper: '#5ec8ff', med: '#ff4d4d', nade: '#6ee36e' };
export function createLoot(kind) {
  const g = new THREE.Group();
  const glow = new THREE.MeshBasicMaterial({ color: LOOT_COLORS[kind] ?? '#ffffff', transparent: true, opacity: 0.35, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.62, 20), glow);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  g.add(ring);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 6, 1, true), glow);
  beam.position.y = 1.3;
  g.add(beam);
  const item = new THREE.Group();
  item.position.y = 0.7;
  g.add(item);
  const col = new THREE.MeshStandardMaterial({ color: LOOT_COLORS[kind], emissive: LOOT_COLORS[kind], emissiveIntensity: 0.35, roughness: 0.5 });
  if (kind === 'rifle' || kind === 'sniper') {
    item.add(box(0.1, 0.14, kind === 'sniper' ? 1.1 : 0.75, GUN));
    item.add(box(0.11, 0.05, 0.3, col, 0, 0.1, 0.05));
    item.add(box(0.08, 0.2, 0.1, GUN2, 0, -0.14, 0.1));
  } else if (kind === 'med') {
    item.add(box(0.42, 0.3, 0.3, new THREE.MeshStandardMaterial({ color: '#f4f4f4', roughness: 0.6 })));
    item.add(box(0.26, 0.08, 0.32, col));
    item.add(box(0.08, 0.26, 0.32, col));
  } else {
    for (const dx of [-0.13, 0.13]) {
      const n = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), col);
      n.position.x = dx;
      item.add(n);
    }
  }
  g.userData = { item, kind, mats: [glow, col] };
  return g;
}
