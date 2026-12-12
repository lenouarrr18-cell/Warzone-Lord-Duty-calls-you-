// Minicarte : vue du dessus, nord en haut. Ennemis visibles seulement s'ils tirent (ou radar).
import { MAP_HALF } from '../../shared/map.js';
import { CAPTURE_RADIUS } from '../../shared/constants.js';

const KIND_COLORS = {
  boundary: '#2a2c30', wall: '#b9ad97', tower: '#d8cbb0', stair: '#9c917e',
  building: '#5d6168', crate: '#7a6142', lowwall: '#6d706a', container: '#8a5a48',
};

export class Minimap {
  constructor(canvas, map) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.map = map;
    this.base = null;
    this.size = 0;
  }

  setMap(map) { this.map = map; this.size = 0; }

  // Pré-dessine la carte statique à la bonne taille.
  prepare() {
    const css = this.canvas.clientWidth || 150;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const size = Math.round(css * dpr);
    if (size === this.size) return;
    this.size = size;
    this.canvas.width = this.canvas.height = size;
    const off = document.createElement('canvas');
    off.width = off.height = size;
    const g = off.getContext('2d');
    g.fillStyle = { snow: '#cdd6e0', night: '#23262d', ash: '#2b2422' }[this.map.theme] ?? '#3d3f2e';
    g.fillRect(0, 0, size, size);
    const k = size / (MAP_HALF * 2);
    for (const b of this.map.boxes) {
      if (b.kind === 'boundary') continue;
      g.fillStyle = KIND_COLORS[b.kind] ?? '#777';
      g.fillRect((b.min[0] + MAP_HALF) * k, (b.min[2] + MAP_HALF) * k, (b.max[0] - b.min[0]) * k, (b.max[2] - b.min[2]) * k);
    }
    // Coulées de lave (Volcan de Cendres).
    g.fillStyle = '#ff5a12';
    for (const l of this.map.lava ?? []) {
      g.beginPath();
      g.arc((l.x + MAP_HALF) * k, (l.z + MAP_HALF) * k, l.r * k, 0, Math.PI * 2);
      g.fill();
    }
    this.base = off;
    this.k = k;
  }

  toPx(x, z) { return [(x + MAP_HALF) * this.k, (z + MAP_HALF) * this.k]; }

  draw(s) {
    this.prepare();
    const g = this.g;
    const size = this.size;
    g.drawImage(this.base, 0, 0);
    const [cx, cz] = this.toPx(0, 0);
    // Zone du trône
    g.beginPath();
    g.arc(cx, cz, CAPTURE_RADIUS * this.k, 0, Math.PI * 2);
    g.fillStyle = s.game.ct ? 'rgba(255,122,26,0.55)' : `${s.capColor ?? '#ffffff'}66`;
    g.fill();
    g.lineWidth = Math.max(1, size / 120);
    g.strokeStyle = s.game.ct ? '#ff7a1a' : s.capColor ?? '#ffffff';
    g.stroke();
    // Frappes royales
    for (const st of s.strikes) {
      const [x, z] = this.toPx(st.x, st.z);
      g.beginPath();
      g.arc(x, z, st.r * this.k, 0, Math.PI * 2);
      g.fillStyle = 'rgba(255,40,26,0.35)';
      g.fill();
      g.strokeStyle = '#ff2a1a';
      g.stroke();
    }
    const dot = Math.max(3, size / 36);
    // Battle Royale : butin proche, zone actuelle (bleue) et prochaine zone (blanche).
    if (s.zone) {
      g.fillStyle = '#ffd23f';
      for (const l of s.loot ?? []) {
        const [x, z] = this.toPx(l.x, l.z);
        g.fillRect(x - dot * 0.35, z - dot * 0.35, dot * 0.7, dot * 0.7);
      }
      const z = s.zone;
      g.save();
      g.beginPath();
      g.rect(0, 0, size, size);
      const [zx, zz] = this.toPx(z.x, z.z);
      g.arc(zx, zz, Math.max(0, z.r) * this.k, 0, Math.PI * 2, true);
      g.fillStyle = 'rgba(40,110,255,0.32)';
      g.fill('evenodd');
      g.restore();
      g.lineWidth = Math.max(1.5, size / 80);
      g.strokeStyle = '#3fa9ff';
      g.beginPath();
      g.arc(zx, zz, Math.max(0, z.r) * this.k, 0, Math.PI * 2);
      g.stroke();
      const [tx, tz] = this.toPx(z.tx, z.tz);
      g.setLineDash([dot * 0.6, dot * 0.5]);
      g.strokeStyle = '#ffffff';
      g.beginPath();
      g.arc(tx, tz, Math.max(0.5, z.tr) * this.k, 0, Math.PI * 2);
      g.stroke();
      g.setLineDash([]);
    }
    // v1.2 : quads libres
    g.fillStyle = '#7dff6a';
    g.strokeStyle = '#0b1a08';
    g.lineWidth = 1;
    for (const q of s.quads ?? []) {
      const [x, z] = this.toPx(q.x, q.z);
      g.fillRect(x - dot * 0.55, z - dot * 0.4, dot * 1.1, dot * 0.8);
      g.strokeRect(x - dot * 0.55, z - dot * 0.4, dot * 1.1, dot * 0.8);
    }
    // Repères 📍 des coéquipiers
    for (const mk of s.marks ?? []) {
      const [x, z] = this.toPx(mk.x, mk.z);
      g.strokeStyle = '#3fd0ff';
      g.lineWidth = Math.max(1.5, size / 90);
      g.beginPath();
      g.arc(x, z, dot * 1.3, 0, Math.PI * 2);
      g.stroke();
    }
    // Coéquipiers (toujours visibles)
    for (const a of s.allies ?? []) {
      const [x, z] = this.toPx(a.x, a.z);
      g.fillStyle = '#3fd0ff';
      g.strokeStyle = '#002a3a';
      g.lineWidth = Math.max(1, size / 150);
      g.beginPath();
      g.arc(x, z, dot * (a.lord ? 1.1 : 0.8), 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
    // Ennemis
    for (const e of s.enemies) {
      const [x, z] = this.toPx(e.x, e.z);
      if (e.lord) {
        g.fillStyle = '#ffd23f';
        g.strokeStyle = '#000';
        g.beginPath();
        g.moveTo(x - dot * 1.2, z + dot * 0.6);
        g.lineTo(x - dot * 1.2, z - dot * 0.6);
        g.lineTo(x - dot * 0.6, z);
        g.lineTo(x, z - dot);
        g.lineTo(x + dot * 0.6, z);
        g.lineTo(x + dot * 1.2, z - dot * 0.6);
        g.lineTo(x + dot * 1.2, z + dot * 0.6);
        g.closePath();
        g.fill();
        g.stroke();
      } else {
        g.fillStyle = '#ff3b30';
        g.beginPath();
        g.arc(x, z, dot * 0.75, 0, Math.PI * 2);
        g.fill();
      }
    }
    // Moi : flèche dans la direction du regard.
    const [mx, mz] = this.toPx(s.me.x, s.me.z);
    g.save();
    g.translate(mx, mz);
    g.rotate(-s.me.yaw);
    g.fillStyle = s.meColor ?? '#ffffff';
    g.strokeStyle = '#000';
    g.lineWidth = Math.max(1, size / 150);
    g.beginPath();
    g.moveTo(0, -dot * 1.6);
    g.lineTo(dot, dot);
    g.lineTo(0, dot * 0.4);
    g.lineTo(-dot, dot);
    g.closePath();
    g.fill();
    g.stroke();
    g.restore();
  }
}
