// Effets visuels : traçantes, impacts.
import * as THREE from 'three';

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.tracers = [];
    this.impacts = [];
    this.impactGeo = new THREE.SphereGeometry(0.08, 6, 4);
  }

  tracer(from, to, color = '#ffe08a') {
    const geo = new THREE.BufferGeometry().setFromPoints([from.clone(), to.clone()]);
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false, fog: false });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, life: 0.08, max: 0.08 });
  }

  impact(pos, color = '#fff2c0') {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1, depthWrite: false });
    const m = new THREE.Mesh(this.impactGeo, mat);
    m.position.copy(pos);
    this.scene.add(m);
    this.impacts.push({ m, life: 0.25, max: 0.25 });
  }

  update(dt) {
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      t.line.material.opacity = Math.max(0, t.life / t.max);
      if (t.life <= 0) {
        this.scene.remove(t.line);
        t.line.geometry.dispose();
        t.line.material.dispose();
        this.tracers.splice(i, 1);
      }
    }
    for (let i = this.impacts.length - 1; i >= 0; i--) {
      const p = this.impacts[i];
      p.life -= dt;
      const k = Math.max(0, p.life / p.max);
      p.m.material.opacity = k;
      p.m.scale.setScalar(1 + (1 - k) * 2);
      if (p.life <= 0) {
        this.scene.remove(p.m);
        p.m.material.dispose();
        this.impacts.splice(i, 1);
      }
    }
  }
}
