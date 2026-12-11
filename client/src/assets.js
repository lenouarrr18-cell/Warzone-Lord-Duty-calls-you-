// v0.8 — modèles 3D générés par Blender (tools/blender/*.py), compressés meshopt, chargés en glTF.
// Si le chargement échoue (vieux navigateur, réseau), le jeu retombe sur les modèles faits en code.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const ASSET_VERSION = '8';
const lib = { soldier: null, clips: {}, weapons: {}, hands: {}, ready: false };
export const assets = lib;

export async function loadAssets(onProgress) {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const load = (url) => new Promise((res, rej) => loader.load(`${url}?v=${ASSET_VERSION}`, res, undefined, rej));
  try {
    await MeshoptDecoder.ready;
    const [sol, wep] = await Promise.all([load('assets/soldier.glb'), load('assets/weapons.glb')]);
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
  } catch (e) {
    console.warn('Modèles glTF indisponibles, modèles de secours utilisés', e);
  }
  return lib.ready;
}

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
const ACC = ['helmet', 'goggles', 'beret', 'balaclava', 'plume', 'cape', 'skull', 'epaulettes', 'royal'];
const WEAPONS = ['rifle', 'smg', 'sniper', 'shotgun', 'pistol', 'rocket'];

// Soldat animé : même interface que le modèle de secours de models.js.
export function buildSoldier(color, skin, extras) {
  const root = SkeletonUtils.clone(lib.soldier);
  const group = new THREE.Group();
  group.add(root);
  const team = new THREE.MeshStandardMaterial({ color, roughness: 0.78 });
  const teamDark = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.55), roughness: 0.85 });
  const wanted = new Set(SKIN_PARTS[skin] ?? SKIN_PARTS[0]);
  root.traverse((o) => {
    if (o.name.startsWith('acc_') && ACC.includes(o.name.slice(4))) o.visible = wanted.has(o.name.slice(4));
    if (!o.isMesh) return;
    const swap = (m) => (m.name === 'Team' ? team : m.name === 'TeamDark' ? teamDark : m);
    o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
  });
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
  const ax = new THREE.Vector3(1, 0, 0);
  let kick = 0;
  let downed = false;
  let dead = false;
  const api = {
    group, skin, gltf: true, ...extras(group, color),
    setWeapon(idx) { guns.forEach((g, i) => { g.visible = i === idx; }); },
    setDowned(on) { downed = on; },
    fire() { kick = 1; },
    animate(dt, speed, pitch, crouch = 0) {
      if (dead) { dead = false; play('idle', 0.05); }
      let state = 'idle';
      if (downed) state = 'downed';
      else if (crouch === 2) state = 'slide';
      else if (crouch === 1) state = 'crouch';
      else if (speed > 0.8) state = 'run';
      play(state);
      act.run.timeScale = Math.max(0.6, speed / 7.2);
      act.downed.timeScale = speed > 0.3 ? 1.2 : 0.25;
      // Le mixeur ne réécrit un os que si sa valeur animée change : on retire d'abord notre ajout précédent.
      bones.spine.quaternion.copy(baseSpine);
      bones.chest.quaternion.copy(baseChest);
      mixer.update(dt);
      baseSpine.copy(bones.spine.quaternion);
      baseChest.copy(bones.chest.quaternion);
      // Visée verticale et recul répartis sur le dos (après l'animation).
      kick = Math.max(0, kick - dt * 9);
      if (!downed) {
        const p = Math.max(-1.2, Math.min(1.2, pitch)) * 0.5 + kick * 0.12;
        bones.spine.quaternion.multiply(qa.setFromAxisAngle(ax, p * 0.55));
        bones.chest.quaternion.multiply(qa.setFromAxisAngle(ax, p * 0.45));
      }
    },
    animateDead(dt) {
      if (!dead) { dead = true; play('death', 0.08); }
      bones.spine.quaternion.copy(baseSpine);
      bones.chest.quaternion.copy(baseChest);
      mixer.update(dt);
      baseSpine.copy(bones.spine.quaternion);
      baseChest.copy(bones.chest.quaternion);
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(root);
      team.dispose();
      teamDark.dispose();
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
