// v1.2 « Moteurs » — affichage des quads (modèle Blender, roues qui tournent et braquent, épave fumante).
import * as THREE from 'three';
import { assets } from './assets.js';
import { QUAD_HP } from '../../shared/vehicle.js';

const WHEEL_R = 0.3;
const MAX_STEER = 0.45;

// Quad de secours en boîtes si vehicles.glb n'a pas pu être chargé.
function blockQuad() {
  const g = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({ color: '#4d5536', roughness: 0.6 });
  const dark = new THREE.MeshStandardMaterial({ color: '#151515', roughness: 0.9 });
  const add = (w, h, d, m, x, y, z, parent = g) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    b.position.set(x, y, z); b.castShadow = true; parent.add(b); return b;
  };
  add(1.1, 0.25, 1.8, body, 0, 0.6, 0);
  add(0.35, 0.15, 0.6, dark, 0, 0.8, 0.2);
  for (const [n, x, z] of [['wheel_fl', -0.5, -0.62], ['wheel_fr', 0.5, -0.62], ['wheel_rl', -0.5, 0.62], ['wheel_rr', 0.5, 0.62]]) {
    const w = new THREE.Group();
    w.name = n; w.position.set(x, WHEEL_R, z);
    add(0.24, 0.6, 0.6, dark, 0, 0, 0, w);
    g.add(w);
  }
  return g;
}

export function createQuad() {
  const root = assets.quad ? assets.quad.clone(true) : blockQuad();
  const group = new THREE.Group();
  group.add(root);
  const wheels = {};
  root.traverse((o) => { if (/^wheel_/.test(o.name)) wheels[o.name.slice(6)] = o; });
  // Chaque roue : un pivot de braquage (Y) qui porte la roue (rotation X).
  const pivots = {};
  for (const [k, w] of Object.entries(wheels)) {
    const p = new THREE.Group();
    p.position.copy(w.position);
    w.parent.add(p);
    w.position.set(0, 0, 0);
    p.add(w);
    pivots[k] = p;
  }
  // Épave : on assombrit tout le quad.
  const mats = [];
  root.traverse((o) => {
    if (o.isMesh) {
      o.material = o.material.clone();
      mats.push({ m: o.material, c: o.material.color.clone(), e: o.material.emissive?.clone() });
    }
  });
  let spin = 0, wreck = false;
  return {
    group,
    update(dt, speed, steer) {
      spin -= (speed * dt) / WHEEL_R;
      for (const w of Object.values(wheels)) w.rotation.x = spin;
      const a = steer * MAX_STEER;
      if (pivots.fl) pivots.fl.rotation.y = a;
      if (pivots.fr) pivots.fr.rotation.y = a;
    },
    setWreck(on) {
      if (on === wreck) return;
      wreck = on;
      for (const { m, c, e } of mats) {
        m.color.copy(c).multiplyScalar(on ? 0.12 : 1);
        if (e) m.emissive.copy(e).multiplyScalar(on ? 0 : 1);
      }
    },
    dispose() { for (const { m } of mats) m.dispose(); },
  };
}

// Tous les quads de la salle, d'après les instantanés du serveur (interpolés comme les joueurs).
export class Vehicles {
  constructor(scene) {
    this.scene = scene;
    this.map = new Map();
  }

  clear() {
    for (const v of this.map.values()) { this.scene.remove(v.view.group); v.view.dispose(); }
    this.map.clear();
  }

  onSnap(list, st) {
    const seen = new Set();
    for (const [id, x, y, z, yaw, hp, driver, alive, speed, steer] of list) {
      seen.add(id);
      let v = this.map.get(id);
      if (!v) {
        v = { id, view: createQuad(), buf: [], pos: new THREE.Vector3(x, y, z), yaw, speed: 0, steer: 0, smoke: 0 };
        v.view.group.position.set(x, y, z);
        this.scene.add(v.view.group);
        this.map.set(id, v);
      }
      if (v.alive === 0 && alive) v.buf = [];
      v.buf.push({ t: st, x, y, z, yaw });
      if (v.buf.length > 30) v.buf.shift();
      v.hp = hp; v.driver = driver; v.alive = alive; v.netSpeed = speed ?? 0; v.netSteer = steer ?? 0;
    }
    for (const [id, v] of this.map) {
      if (!seen.has(id)) { this.scene.remove(v.view.group); v.view.dispose(); this.map.delete(id); }
    }
  }

  // local : { id, x, y, z, yaw, speed, steer } du quad que l'on conduit (prédit localement).
  update(dt, renderT, local, fx) {
    for (const v of this.map.values()) {
      if (local && v.id === local.id) {
        v.pos.set(local.x, local.y, local.z);
        v.yaw = local.yaw; v.speed = local.speed; v.steer = local.steer;
      } else {
        const b = v.buf;
        if (!b.length) continue;
        let s = b[b.length - 1];
        if (renderT <= b[0].t) s = b[0];
        else {
          for (let i = b.length - 2; i >= 0; i--) {
            if (b[i].t <= renderT) {
              const a = b[i], c = b[i + 1];
              const k = (renderT - a.t) / (c.t - a.t || 1);
              let dy = c.yaw - a.yaw;
              while (dy > Math.PI) dy -= 2 * Math.PI;
              while (dy < -Math.PI) dy += 2 * Math.PI;
              s = { x: a.x + (c.x - a.x) * k, y: a.y + (c.y - a.y) * k, z: a.z + (c.z - a.z) * k, yaw: a.yaw + dy * k };
              break;
            }
          }
        }
        v.pos.set(s.x, s.y, s.z);
        v.yaw = s.yaw;
        v.speed += (v.netSpeed - v.speed) * Math.min(1, dt * 8);
        v.steer += (v.netSteer - v.steer) * Math.min(1, dt * 8);
      }
      const g = v.view.group;
      g.position.copy(v.pos);
      g.rotation.y = v.yaw;
      // Petit tangage : le nez se lève à l'accélération.
      const acc = dt > 0 ? (v.speed - (v.lastSpeed ?? v.speed)) / dt : 0;
      v.lastSpeed = v.speed;
      v.pitch = (v.pitch ?? 0) + (Math.max(-0.08, Math.min(0.08, acc * 0.006)) - (v.pitch ?? 0)) * Math.min(1, dt * 6);
      g.rotation.x = v.pitch;
      v.view.update(dt, v.alive ? v.speed : 0, v.alive ? v.steer : 0);
      v.view.setWreck(!v.alive);
      // Fumée quand il est très abîmé ou détruit.
      if (fx && (!v.alive || v.hp < QUAD_HP * 0.35)) {
        v.smoke += dt;
        if (v.smoke > (v.alive ? 0.25 : 0.12)) { v.smoke = 0; fx.impact(new THREE.Vector3(v.pos.x, v.pos.y + 0.9, v.pos.z)); }
      }
    }
  }

  // Quad libre le plus proche (pour monter).
  nearest(x, y, z, maxD) {
    let best = null, bd = maxD;
    for (const v of this.map.values()) {
      if (!v.alive || v.driver !== -1 || Math.abs(v.pos.y - y) > 2) continue;
      const d = Math.hypot(v.pos.x - x, v.pos.z - z);
      if (d < bd) { bd = d; best = v; }
    }
    return best;
  }

  ofDriver(id) {
    for (const v of this.map.values()) if (v.alive && v.driver === id) return v;
    return null;
  }
}
