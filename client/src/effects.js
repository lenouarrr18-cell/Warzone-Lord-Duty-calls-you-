// Effets visuels : traçantes, impacts.
import * as THREE from 'three';

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.tracers = [];
    this.impacts = [];
    this.impactGeo = new THREE.SphereGeometry(0.08, 6, 4);
    this.sphereGeo = new THREE.SphereGeometry(1, 16, 10);
    this.ringGeo = new THREE.RingGeometry(0.92, 1, 48);
    this.booms = [];
    this.markers = [];
  }

  explosion(pos, radius) {
    const fire = new THREE.Mesh(this.sphereGeo, new THREE.MeshBasicMaterial({ color: '#ffb347', transparent: true, opacity: 1, depthWrite: false, fog: false }));
    const smoke = new THREE.Mesh(this.sphereGeo, new THREE.MeshBasicMaterial({ color: '#4a4540', transparent: true, opacity: 0.7, depthWrite: false }));
    fire.position.copy(pos);
    smoke.position.copy(pos);
    this.scene.add(fire, smoke);
    this.booms.push({ fire, smoke, life: 0, radius });
  }

  // Cercle rouge au sol : zone de la frappe royale.
  strikeMarker(x, z, r, duration) {
    const mat = new THREE.MeshBasicMaterial({ color: '#ff2a1a', transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false, fog: false });
    const m = new THREE.Mesh(this.ringGeo, mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.08, z);
    m.scale.setScalar(r);
    const fillMat = new THREE.MeshBasicMaterial({ color: '#ff2a1a', transparent: true, opacity: 0.15, side: THREE.DoubleSide, depthWrite: false, fog: false });
    const fill = new THREE.Mesh(new THREE.CircleGeometry(r, 40), fillMat);
    fill.rotation.x = -Math.PI / 2;
    fill.position.set(x, 0.07, z);
    this.scene.add(m, fill);
    this.markers.push({ m, fill, life: duration, t: 0 });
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
    for (let i = this.booms.length - 1; i >= 0; i--) {
      const b = this.booms[i];
      b.life += dt;
      const k = b.life / 0.45;
      b.fire.scale.setScalar(0.3 + Math.min(1, k) * b.radius * 0.55);
      b.fire.material.opacity = Math.max(0, 1 - k);
      const sk = b.life / 1.6;
      b.smoke.scale.setScalar(0.5 + Math.min(1, sk) * b.radius * 0.7);
      b.smoke.position.y += dt * 1.2;
      b.smoke.material.opacity = Math.max(0, 0.6 * (1 - sk));
      if (sk >= 1) {
        this.scene.remove(b.fire, b.smoke);
        b.fire.material.dispose(); b.smoke.material.dispose();
        this.booms.splice(i, 1);
      }
    }
    for (let i = this.markers.length - 1; i >= 0; i--) {
      const mk = this.markers[i];
      mk.t += dt;
      mk.m.material.opacity = 0.35 + 0.35 * Math.abs(Math.sin(mk.t * 8));
      if (mk.t >= mk.life) {
        this.scene.remove(mk.m, mk.fill);
        mk.m.material.dispose(); mk.fill.material.dispose(); mk.fill.geometry.dispose();
        this.markers.splice(i, 1);
      }
    }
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
