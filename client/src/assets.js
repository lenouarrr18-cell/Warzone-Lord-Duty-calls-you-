// v0.8 — modèles 3D générés par Blender (tools/blender/*.py), compressés meshopt, chargés en glTF.
// v1.0 — soldat réaliste : corps et visage MakeHuman (CC0), peau et tissus cuits en textures (tools/blender/human_soldier.py).
// Si le chargement échoue (vieux navigateur, réseau), le jeu retombe sur les modèles faits en code.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const ASSET_VERSION = '12';
const lib = { quad: null, soldier: null, clips: {}, weapons: {}, hands: {}, ready: false };
export const assets = lib;

// lite : soldat allégé (≈10 k triangles, textures 1024²) pour les qualités Bas et Moyen.
export async function loadAssets(onProgress, lite = false) {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const load = (url) => new Promise((res, rej) => loader.load(`${url}?v=${ASSET_VERSION}`, res, undefined, rej));
  try {
    await MeshoptDecoder.ready;
    const [sol, wep] = await Promise.all([load(lite ? 'assets/soldier_lite.glb' : 'assets/soldier.glb'), load('assets/weapons.glb')]);
    onProgress?.();
    lib.soldier = sol.scene;
    for (const c of sol.animations) lib.clips[c.name] = c;
    // Un maillage à plusieurs matériaux devient un groupe de sous-maillages : on indexe les enfants directs.
    for (const o of wep.scene.children) {
      o.traverse((m) => { if (m.isMesh) m.castShadow = true; });
      if (o.name.startsWith('hands_')) lib.hands[o.name.slice(6)] = o;
      else lib.weapons[o.name] = o;
    }
    lib.soldier.traverse((o) => {
      if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; }
    });
    lib.ready = true;
    // v1.2 : véhicules (facultatifs : un quad en boîtes les remplace si le fichier manque).
    try {
      const veh = await load('assets/vehicles.glb');
      veh.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      lib.quad = veh.scene;
    } catch (e) { console.warn('Véhicules glTF indisponibles', e); }
  } catch (e) {
    console.warn('Modèles glTF indisponibles, modèles de secours utilisés', e);
  }
  return lib.ready;
}

const FLASH_GEO = (() => {
  const a = new THREE.PlaneGeometry(0.28, 0.28);
  const b = a.clone().rotateY(Math.PI / 2);
  const c = a.clone().rotateX(Math.PI / 2);
  const g = new THREE.BufferGeometry();
  const pos = [...a.attributes.position.array, ...b.attributes.position.array, ...c.attributes.position.array];
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex([...a.index.array, ...[...b.index.array].map((i) => i + 4), ...[...c.index.array].map((i) => i + 8)]);
  return g;
})();
const FLASH_MAT = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.6, 1.1), transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false });

const SKIN_PARTS = [
  ['helmet', 'goggles'],
  ['beret', 'goggles'],
  ['helmet', 'balaclava'],
  ['helmet', 'goggles', 'plume'],
  ['helmet', 'goggles', 'cape'],
  ['helmet', 'skull'],
  ['helmet', 'goggles', 'epaulettes'],
  ['helmet', 'goggles', 'epaulettes', 'royal'],
];
// Teintes multipliées à la texture de peau (claire), en espace linéaire.
const SKIN_TONES = [[1, 1, 1], [0.86, 0.74, 0.64], [0.66, 0.5, 0.38], [0.44, 0.3, 0.21], [0.27, 0.17, 0.12]].map((c) => new THREE.Color(...c));
const hashName = (s = '') => [...s].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
const CAPE_DIR = -1; // sens de rotation qui soulève la cape vers l'arrière
const ACC = ['helmet', 'goggles', 'beret', 'balaclava', 'plume', 'cape', 'skull', 'epaulettes', 'royal'];
const WEAPONS = ['rifle', 'smg', 'sniper', 'shotgun', 'pistol', 'rocket'];

// Soldat animé : même interface que le modèle de secours de models.js.
export function buildSoldier(color, skin, extras) {
  const root = SkeletonUtils.clone(lib.soldier);
  const group = new THREE.Group();
  group.add(root);
  // « Team » : uniforme texturé (camouflage clair) multiplié par la couleur d'équipe ; « TeamGear » : casque uni.
  const owned = [];
  const recolor = (m, c, rough) => {
    const n = m.clone();
    n.color.set(c);
    if (rough !== undefined) n.roughness = rough;
    owned.push(n);
    return n;
  };
  const cache = new Map();
  const teamCol = new THREE.Color(color);
  const swap = (m) => {
    if (!cache.has(m)) {
      let n = m;
      if (m.name === 'Team') n = recolor(m, teamCol.clone().lerp(new THREE.Color('#ffffff'), 0.12));
      else if (m.name === 'TeamGear') n = recolor(m, teamCol.clone().multiplyScalar(0.8), 0.6);
      else if (m.name === 'TeamDark') n = recolor(m, teamCol.clone().multiplyScalar(0.55));
      else if (m.name === 'Skin') n = recolor(m, '#ffffff');
      cache.set(m, n);
    }
    return cache.get(m);
  };
  const wanted = new Set(SKIN_PARTS[skin] ?? SKIN_PARTS[0]);
  root.traverse((o) => {
    if (o.name.startsWith('acc_') && ACC.includes(o.name.slice(4))) o.visible = wanted.has(o.name.slice(4));
    if (!o.isMesh) return;
    o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
  });
  const skinMat = owned.find((m) => m.name === 'Skin');
  const bones = {};
  root.traverse((o) => { if (o.isBone) bones[o.name] = o; });
  const socket = root.getObjectByName('gun_socket');
  const guns = WEAPONS.map((w) => {
    const g = lib.weapons[w].clone();
    g.visible = false;
    socket.add(g);
    return g;
  });
  guns[0].visible = true;
  let gunIdx = 0;
  // v0.9 : flash de bouche sur l'arme (le bloom le fait briller), et point de départ des traçantes.
  const MUZZLE = [0.68, 0.36, 0.86, 0.62, 0.18, 0.76];
  const flash = new THREE.Mesh(FLASH_GEO, FLASH_MAT);
  flash.visible = false;
  socket.add(flash);
  let flashT = 0;

  const mixer = new THREE.AnimationMixer(root);
  const act = {};
  for (const [n, c] of Object.entries(lib.clips)) {
    act[n] = mixer.clipAction(c);
    if (n === 'death') { act[n].setLoop(THREE.LoopOnce, 1); act[n].clampWhenFinished = true; }
  }
  let current = act.idle;
  current.play();
  const play = (name, fade = 0.18) => {
    const next = act[name];
    if (!next || next === current) return;
    next.reset().setEffectiveWeight(1).play();
    current.crossFadeTo(next, fade, false);
    current = next;
  };

  const qa = new THREE.Quaternion();
  const baseSpine = bones.spine.quaternion.clone();
  const baseChest = bones.chest.quaternion.clone();
  // v1.1 : la cape se soulève quand on court et ondule doucement.
  const cape = bones.cape;
  const baseCape = cape?.quaternion.clone();
  let capeSwing = 0;
  let capeT = Math.random() * 10;
  const ax = new THREE.Vector3(1, 0, 0);
  let kick = 0;
  let flinch = 0;
  const flinchDir = new THREE.Vector3(0, 1, 0);
  let downed = false;
  let driving = false;
  let dead = false;
  const ex = extras(group, color);
  const api = {
    group, skin, gltf: true, ...ex,
    // Teint de peau stable pour un même pseudo.
    setName(name) {
      ex.setName.call(this, name);
      if (skinMat) skinMat.color.copy(SKIN_TONES[hashName(name) % SKIN_TONES.length]);
    },
    setWeapon(idx) { gunIdx = idx; guns.forEach((g, i) => { g.visible = i === idx; }); },
    // Position (monde) du bout du canon, pour les traçantes.
    muzzle(out) {
      root.updateMatrixWorld();
      return socket.localToWorld(out.set(0, 0.015, -(MUZZLE[gunIdx] ?? 0.6)));
    },
    hurt() {
      flinch = 1;
      flinchDir.set(Math.random() - 0.5, (Math.random() - 0.5) * 0.6, Math.random() - 0.5).normalize();
    },
    setDowned(on) { downed = on; },
    // v1.2 : assis sur un quad, mains au guidon.
    setDriving(on) { driving = on; },
    fire() {
      kick = 1;
      flashT = 0.05;
      flash.position.set(0, 0.015, -(MUZZLE[gunIdx] ?? 0.6) - 0.06);
      flash.rotation.z = Math.random() * Math.PI;
      flash.visible = true;
    },
    // fwd/side : vitesse dans le repère du soldat (avant / droite), pour courir en arrière et en pas chassés.
    animate(dt, speed, pitch, crouch = 0, fwd = speed, side = 0) {
      if (dead) { dead = false; play('idle', 0.05); }
      let state = 'idle';
      const lateral = Math.abs(side) > Math.abs(fwd) * 1.2;
      if (downed) state = 'downed';
      else if (driving) state = act.drive ? 'drive' : 'crouch';
      else if (crouch === 2) state = 'slide';
      else if (crouch === 1) state = 'crouch';
      else if (speed > 0.8) state = lateral && act.strafe ? 'strafe' : 'run';
      play(state);
      act.run.timeScale = Math.max(0.6, speed / 7.2) * (fwd < -0.3 ? -0.8 : 1);
      if (act.strafe) act.strafe.timeScale = Math.max(0.6, speed / 5.5) * (side < 0 ? -1 : 1);
      flashT -= dt;
      if (flashT <= 0) flash.visible = false;
      act.downed.timeScale = speed > 0.3 ? 1.2 : 0.25;
      // Le mixeur ne réécrit un os que si sa valeur animée change : on retire d'abord notre ajout précédent.
      bones.spine.quaternion.copy(baseSpine);
      bones.chest.quaternion.copy(baseChest);
      if (cape) cape.quaternion.copy(baseCape);
      mixer.update(dt);
      baseSpine.copy(bones.spine.quaternion);
      baseChest.copy(bones.chest.quaternion);
      if (cape) {
        baseCape.copy(cape.quaternion);
        capeT += dt;
        const target = Math.min(1.0, Math.abs(speed) * 0.11) + Math.sin(capeT * 2.6) * (0.04 + Math.abs(speed) * 0.012);
        capeSwing += (target - capeSwing) * Math.min(1, dt * 5);
        cape.quaternion.multiply(qa.setFromAxisAngle(ax, CAPE_DIR * capeSwing));
      }
      // Visée verticale et recul répartis sur le dos (après l'animation).
      kick = Math.max(0, kick - dt * 9);
      flinch = Math.max(0, flinch - dt * 6);
      if (!downed && !driving) {
        const p = Math.max(-1.2, Math.min(1.2, pitch)) * 0.5 + kick * 0.12;
        bones.spine.quaternion.multiply(qa.setFromAxisAngle(ax, p * 0.55));
        bones.chest.quaternion.multiply(qa.setFromAxisAngle(ax, p * 0.45));
        // Réaction à l'impact : le buste encaisse le coup.
        if (flinch > 0) bones.chest.quaternion.multiply(qa.setFromAxisAngle(flinchDir, flinch * 0.35));
      }
    },
    animateDead(dt) {
      if (!dead) { dead = true; play('death', 0.08); }
      bones.spine.quaternion.copy(baseSpine);
      bones.chest.quaternion.copy(baseChest);
      if (cape) cape.quaternion.copy(baseCape);
      mixer.update(dt);
      if (cape) baseCape.copy(cape.quaternion);
      baseSpine.copy(bones.spine.quaternion);
      baseChest.copy(bones.chest.quaternion);
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(root);
      for (const m of owned) m.dispose();
      this.label.material.map.dispose();
    },
  };
  return api;
}

// Arme de la vue FPS (clone du modèle + gants) ; null si les modèles ne sont pas chargés.
export function viewWeapon(w, sleeve) {
  if (!lib.ready || !lib.weapons[w]) return null;
  const g = new THREE.Group();
  const gun = lib.weapons[w].clone();
  gun.traverse((m) => { m.castShadow = false; });
  g.add(gun);
  const hands = lib.hands[w]?.clone();
  if (hands) {
    hands.traverse((m) => { if (m.isMesh) { if (m.material.name === 'Team') m.material = sleeve; m.castShadow = false; } });
    g.add(hands);
  }
  return g;
}
