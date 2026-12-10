// Définition des armes (partagée : le serveur valide, le client prédit).
export const WEAPONS = {
  rifle: {
    id: 'rifle',
    name: 'AR-7 « Lame »',
    damage: 24,
    headMult: 1.8,
    falloffStart: 35,
    falloffEnd: 80,
    minDamageMult: 0.65,
    rpm: 620,
    mag: 30,
    reload: 1.9,
    spread: 0.012,
    spreadMove: 0.03,
    adsMult: 0.35,
    range: 160,
    auto: true,
    kick: 0.011,
    zoomFov: 55,
    zoomSens: 0.7,
  },
  sniper: {
    id: 'sniper',
    name: 'Lance du Roi',
    damage: 95,
    headMult: 2.2,
    falloffStart: 999,
    falloffEnd: 1000,
    minDamageMult: 1,
    rpm: 48,
    mag: 5,
    reload: 2.6,
    spread: 0.06,      // tir à la hanche imprécis
    spreadMove: 0.05,
    adsMult: 0.004,    // quasi parfait dans la lunette
    range: 320,
    auto: false,
    kick: 0.05,
    zoomFov: 22,
    zoomSens: 0.35,
  },
};
export const WEAPON_ORDER = ['rifle', 'sniper'];

export function damageAt(w, dist) {
  if (dist <= w.falloffStart) return w.damage;
  if (dist >= w.falloffEnd) return w.damage * w.minDamageMult;
  const k = (dist - w.falloffStart) / (w.falloffEnd - w.falloffStart);
  return w.damage * (1 - k * (1 - w.minDamageMult));
}

export function dirFromAngles(yaw, pitch) {
  const cp = Math.cos(pitch);
  return [-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp];
}
