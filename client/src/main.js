// Dekizone: The Final Battle — client (© 2026 lenouarrr18-cell, tous droits réservés) : boucle de jeu, prédiction locale, interpolation des autres joueurs.
import * as THREE from 'three';
import { getMap } from '../../shared/map.js';
import * as C from '../../shared/constants.js';
import { WEAPONS, WEAPON_ORDER, CLASSIC_LOADOUT, dirFromAngles } from '../../shared/weapons.js';
import { stepPhysics, raycastBoxes, rayGround, rayPlayer, collidesAny, surfaceHeight, findLedge } from '../../shared/physics.js';
import { Net } from './net.js';
import { Input } from './input.js';
import { buildWorld } from './world.js';
import { Graphics, QUALITY } from './graphics.js';
import { loadAssets } from './assets.js';
import { createSoldier, createViewModel, makeCrown, createGrenade, createLoot, createRocket } from './models.js';
import { Minimap } from './minimap.js';
import { Vehicles } from './vehicles.js';
import { stepQuad, QUAD_SEAT, QUAD_ENTER_DIST, QUAD_MAX_SPEED } from '../../shared/vehicle.js';
import { Hud, esc } from './hud.js';
import { Sfx } from './audio.js';
import { Effects } from './effects.js';
import { Profile, XP } from './profile.js';
import { Daily } from './challenges.js';
import { levelInfo, dailyList, tierOf } from '../../shared/progression.js';
import { MAPS } from '../../shared/map.js';

const $ = (id) => document.getElementById(id);
const bootStep = (t) => { const el = $('boot-step'); if (el) el.textContent = t; };
bootStep('Préparation du moteur 3D…');
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
document.body.classList.toggle('touch', isTouch);

// ---------- Rendu ----------
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: false, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, 1, 0.05, 500);
camera.rotation.order = 'YXZ';
scene.add(camera);
const gfx = new Graphics(renderer, scene, camera, isTouch);
const worldOpts = () => ({ shadows: gfx.shadowSize > 0, shadowSize: gfx.shadowSize || 1024, renderer });

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  gfx.resize();
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  $('rotate').classList.toggle('hidden', !(isTouch && h > w && playing));
}
window.addEventListener('resize', resize);

let map = getMap(0);
let world = buildWorld(scene, map, worldOpts());
gfx.setExposure(world.exposure);
// Changement de qualité : on reconstruit le décor (taille des ombres).
gfx.onShadowChange = () => {
  world.dispose();
  world = buildWorld(scene, map, worldOpts());
  gfx.setExposure(world.exposure);
};
const hud = new Hud();
const sfx = new Sfx();
const fx = new Effects(scene);
const input = new Input(canvas, $('touch'), isTouch);
bootStep('Chargement des modèles 3D…');
await loadAssets(undefined, gfx.level <= 1);
const view = createViewModel();
camera.add(view.group);
const minimap = new Minimap($('minimap'), map);

// Change de carte (rotation à chaque manche).
function loadMap(id) {
  if (map.id === id) return;
  world.dispose();
  map = getMap(id);
  world = buildWorld(scene, map, worldOpts());
  gfx.setExposure(world.exposure);
  minimap.setMap(map);
}

// Marqueur rouge au-dessus des ennemis repérés par le radar (visible à travers les murs).
const RADAR_MAT = new THREE.MeshBasicMaterial({ color: '#ff3b30', depthTest: false, transparent: true, opacity: 0.9 });
const RADAR_GEO = new THREE.OctahedronGeometry(0.28);
// Repère 📍 posé par un coéquipier.
const MARK_MAT = new THREE.MeshBasicMaterial({ color: '#3fd0ff', depthTest: false, transparent: true, opacity: 0.85 });
const MARK_GEO = new THREE.ConeGeometry(0.35, 0.9, 4);
MARK_GEO.rotateX(Math.PI);
const MODE_LABEL = {
  coop: '🤝 Potes contre bots', teams: '⚔️ Équipes', ffa: '👑 Chacun pour soi', br: '🪂 The Final Battle',
  brsquad: '🪖 Final Battle en escouades', duel: '🏅 Duel de Seigneurs',
};
const LOOT_TEXT = {
  rifle: '🔫 Fusil AR-7 ramassé', sniper: '🎯 Sniper ramassé', smg: '🔫 PM Guêpe-9 ramassé', shotgun: '💥 Fusil à pompe ramassé',
  rocket: '🚀 Lance-roquettes ramassé !', med: '❤️ +50 PV', nade: '💣 +2 grenades', armor: '🛡️ +50 armure',
};

// ---------- Écrans de chargement ----------
const TIPS = [
  'Le Seigneur gagne du tribut chaque seconde, et deux fois plus s\'il reste sur son trône.',
  'Dans la Final Battle, la prochaine zone est le cercle blanc en pointillés sur la mini-carte.',
  'L\'armure bleue encaisse les deux tiers des dégâts jusqu\'à ce qu\'elle soit cassée.',
  'En escouade, reste 4 secondes à côté d\'un coéquipier à terre pour le relever.',
  'Le fusil à pompe est redoutable à moins de 8 m, inutile au-delà de 25 m.',
  'Une roquette explose au contact : vise les pieds, pas la tête.',
  'Tuer le Seigneur (régicide) rapporte un gros bonus de tribut.',
  'Les bruits de pas te disent de quel côté arrive l\'ennemi : joue avec un casque !',
  'Le Duel de Seigneurs est classé : chaque victoire contre de vrais joueurs rapporte des points.',
  'Crée un salon privé et donne le code à tes potes pour jouer entre vous.',
  'Les grenades rebondissent sur les murs : lance-les par-dessus les couverts.',
  'Sur mobile, glisse le doigt sur le bouton FEU pour viser en tirant.',
  'Au Port de Minuit, les conteneurs empilés font d\'excellents couverts… et des pièges.',
  'Saute en avançant face à une caisse ou un muret : tu t\'y hisses (escalade).',
  'Au Volcan de Cendres, la lave brûle vite et l\'armure ne protège pas : saute par-dessus les petites coulées.',
  'Accroupi, ta tête est plus basse : idéal derrière un muret.',
  'En plein sprint, accroupis-toi pour glisser vers un couvert.',
];
const loadEl = { root: $('loading'), mode: $('load-mode'), map: $('load-map'), fill: $('load-fill'), steps: $('load-steps'), tip: $('load-tip') };
let loadSteps = [];
let loadShownAt = 0;
let loadHideTimer = null;
function showLoading(modeTxt, title, steps) {
  clearTimeout(loadHideTimer);
  loadEl.root.classList.remove('hidden', 'fade');
  loadEl.mode.textContent = modeTxt;
  loadEl.map.textContent = title;
  loadSteps = steps;
  loadEl.tip.textContent = `💡 ${TIPS[Math.floor(Math.random() * TIPS.length)]}`;
  loadShownAt = performance.now();
  setLoadStep(0);
}
function setLoadStep(i, title) {
  if (title) loadEl.map.textContent = title;
  loadEl.steps.innerHTML = loadSteps.map((t, k) => `<li class="${k < i ? 'done' : k === i ? 'now' : 'todo'}">${esc(t)}</li>`).join('');
  loadEl.fill.style.width = `${Math.round((i / loadSteps.length) * 100)}%`;
}
// Cache l'écran après un temps minimum (pour avoir le temps de lire l'astuce).
function hideLoading(minMs = 900) {
  if (loadEl.root.classList.contains('hidden')) return;
  setLoadStep(loadSteps.length);
  const wait = Math.max(0, minMs - (performance.now() - loadShownAt));
  clearTimeout(loadHideTimer);
  loadHideTimer = setTimeout(() => {
    loadEl.root.classList.add('fade');
    loadHideTimer = setTimeout(() => loadEl.root.classList.add('hidden'), 400);
  }, wait);
}
// Laisse le navigateur afficher l'écran avant un gros calcul (construction de carte).
const nextPaint = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

// ---------- Battle Royale : zone, butin, spectateur ----------
const zoneMat = new THREE.MeshBasicMaterial({ color: '#3fa9ff', transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false, fog: false });
const zoneWall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 70, 96, 1, true), zoneMat);
zoneWall.position.y = 30;
zoneWall.renderOrder = 5;
zoneWall.visible = false;
scene.add(zoneWall);
const nextRing = new THREE.Mesh(new THREE.RingGeometry(0.985, 1, 128), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
nextRing.rotation.x = -Math.PI / 2;
nextRing.position.y = 0.08;
nextRing.visible = false;
scene.add(nextRing);
const lootMeshes = new Map();
let spectating = false;
let specTarget = null;
let myPlace = 0;
function setLoot(list) {
  for (const m of lootMeshes.values()) scene.remove(m);
  lootMeshes.clear();
  for (const [id, k, x, y, z] of list ?? []) {
    const m = createLoot(k);
    m.position.set(x, y, z);
    m.userData.phase = Math.random() * 6;
    scene.add(m);
    lootMeshes.set(id, m);
  }
}

// ---------- État ----------
const settings = {
  sens: Number(localStorage.getItem('lf_sens')) || 1,
  fov: Number(localStorage.getItem('dz_fov')) || 75,
};
let net = null;
let myId = null;
let playing = false;
let joining = false; // entre l'arrivée dans la salle et l'entrée en jeu : la caméra du menu ne doit plus toucher au joueur
const showcase = { model: null, spot: null, mapId: -1, key: '', t: 0, w: 0 };
let winTribute = C.WIN_TRIBUTE;
let mode = 'ffa';
let myTeam = -1;
const profile = new Profile();
const daily = new Daily();
let token = localStorage.getItem('dz_token');
let account = null; // profil du compte (venu du serveur) ; null = invité
let roundXp = 0;
const myInfo = () => levelInfo(account ? account.xp : profile.xp);
let skin = Math.max(0, Math.min(C.SKIN_COUNT - 1, Number(localStorage.getItem('lf_skin')) || 0));
let marks = [];
let chatOpen = false;
const me = {
  x: 0, y: 0, z: 0, vy: 0, onGround: true, yaw: 0, pitch: 0,
  alive: false, hp: 100, weapon: 'rifle', ammo: {}, reloadUntil: 0, lastShot: 0,
  aiming: false, speed: 0,
  nades: C.NADE_COUNT, lastNade: 0, strikeReady: 0, radarReady: 0, radarUntil: 0, owned: [...CLASSIC_LOADOUT],
  armor: 0, downed: false, revive: 0,
  eye: C.EYE_HEIGHT, crouch: 0, slideT: 0, slideReady: 0, slideDir: [0, -1],
  veh: null, // v1.2 : quad conduit { id, x, y, z, yaw, speed, steer, vy } (prédit localement)
};
for (const k of WEAPON_ORDER) me.ammo[k] = WEAPONS[k].mag;
const remotes = new Map();
const vehicles = new Vehicles(scene);
let vehLook = 0;     // temps depuis le dernier mouvement de caméra (recentrage derrière le quad)
let vehReqAt = 0;
let driveDist = 5;
let vehPromptTxt = null;
const roster = new Map();
let game = { l: null, c: null, cp: 0, ct: 0, ph: 'play' };
let sendAcc = 0;
let deathCam = 0;
let lastFired = false;
let killerId = null;
// v1.0 : killcam — la caméra rejoint le tueur et le filme de face quelques secondes.
const KILLCAM_TIME = 3.2;
let killcam = null;
const nadeMeshes = new Map();
let strikes = [];
let shake = 0;
let mapAcc = 0;

const nameOf = (id) => roster.get(id)?.name ?? '???';
const colorOf = (id) => roster.get(id)?.color ?? '#ffffff';
const teamMode = () => ['coop', 'teams', 'duel', 'brsquad'].includes(mode);
const isBR = () => C.BR_MODES.includes(mode);
const isSquads = () => mode === 'brsquad';
let isPrivate = false;
let lobbyOpen = false;
let hostId = null;
let squadSize = 3;
const rocketMeshes = new Map();
const isAlly = (id) => teamMode() && roster.get(id)?.team === myTeam;
const feedName = (id) => `<b style="color:${colorOf(id)}">${esc(nameOf(id))}</b>`;

// ---------- Menu ----------
const BOT_LIKE = ['Loup', 'Faucon', 'Viper', 'Titan', 'Spectre', 'Rogue', 'Orage', 'Lynx'];
const params = new URLSearchParams(location.search);
$('name').value = localStorage.getItem('lf_name') || `${BOT_LIKE[Math.floor(Math.random() * BOT_LIKE.length)]}${Math.floor(Math.random() * 90 + 10)}`;
$('room').value = params.get('room') || localStorage.getItem('lf_room') || 'public';
$('sens').value = settings.sens;
const savedMode = params.get('mode') || localStorage.getItem('lf_mode') || 'coop';
for (const r of document.querySelectorAll('input[name=mode]')) r.checked = r.value === (C.MODES.includes(savedMode) ? savedMode : 'coop');
const chosenMode = () => document.querySelector('input[name=mode]:checked')?.value || 'coop';

function renderProfile() {
  const i = myInfo();
  const src = account ?? profile;
  $('pc-level').textContent = i.level;
  $('pc-title').textContent = i.title;
  $('pc-xp').textContent = `${i.into} / ${i.need} XP · ${src.kills} éliminations · ${src.wins} victoires`;
  $('pc-fill').style.width = `${(i.into / i.need) * 100}%`;
  // Rang du Duel de Seigneurs (comptes seulement).
  let rl = $('rank-line');
  if (!rl) { rl = document.createElement('div'); rl.id = 'rank-line'; rl.className = 'rank-line'; $('pc-fill').parentElement.after(rl); }
  if (account) {
    const t = tierOf(account.rating ?? 1000);
    rl.innerHTML = `🏅 Duel classé : <b>${t.icon} ${t.name}</b> · ${account.rating ?? 1000} pts${t.next ? ` (prochain rang à ${t.next})` : ''} · ${account.rgames ?? 0} duel${(account.rgames ?? 0) > 1 ? 's' : ''} cette saison`;
  } else rl.innerHTML = '🏅 Crée un compte pour avoir un rang au Duel de Seigneurs.';
  // Barre du compte
  if (account) {
    $('account-bar').innerHTML = `<span><span class="ok">✓</span> Connecté : <b>${esc(account.name)}</b>${account.rank ? ` · #${account.rank} mondial` : ''}</span><button id="logout" class="ghost">Se déconnecter</button>`;
    $('logout').onclick = logout;
  } else {
    $('account-bar').innerHTML = `<span>Invité · progression sur cet appareil</span><button id="login" class="ghost">Se connecter / Créer un compte</button>`;
    $('login').onclick = openAuth;
  }
  $('name-label').classList.toggle('hidden', !!account);
  document.querySelector('.pc-save').classList.toggle('hidden', !!account);
}

function renderSkins() {
  const lvl = myInfo().level;
  if (C.SKINS[skin].lvl > lvl) skin = 0;
  $('skins').innerHTML = C.SKINS.map((k, i) => {
    const locked = k.lvl > lvl;
    return `<button class="skin${i === skin ? ' on' : ''}${locked ? ' locked' : ''}" data-i="${i}" title="${esc(k.name)}">${k.icon}${locked ? `<small>${k.lvl}</small>` : ''}</button>`;
  }).join('');
  $('skin-name').textContent = `Skin : ${C.SKINS[skin].name}`;
}
$('skins').addEventListener('click', (e) => {
  const b = e.target.closest('.skin');
  if (!b) return;
  const i = Number(b.dataset.i);
  const k = C.SKINS[i];
  if (k.lvl > myInfo().level) { $('skin-name').textContent = `🔒 ${k.name} : débloqué au niveau ${k.lvl}`; return; }
  skin = i;
  localStorage.setItem('lf_skin', skin);
  renderSkins();
  refreshShowcase();
});

function renderDaily() {
  daily.load();
  const list = account ? dailyList(account.daily.date) : daily.list;
  const progress = account ? account.daily.progress : daily.progress;
  $('daily-list').innerHTML = list.map((c, i) => {
    const p = progress[i];
    const done = p >= c.n;
    return `<div class="dl${done ? ' done' : ''}"><span>${done ? '✅ ' : ''}${esc(c.text)}</span><em>${done ? 'fait' : `${p}/${c.n} · +${c.xp} XP`}</em><div class="bar"><span style="width:${(p / c.n) * 100}%"></span></div></div>`;
  }).join('');
}

function renderMenu() {
  renderProfile(); renderSkins(); renderDaily();
  const i = myInfo();
  const t = account ? tierOf(account.rating ?? 1000) : null;
  $('hero-rank').innerHTML = `<span class="lv">${i.level}</span><span>${esc(account?.name ?? ($('name').value || 'Soldat'))}${t ? ` · ${t.icon} ${t.name}` : ''}</span>`;
  refreshShowcase();
}
renderMenu();

// ---------- Comptes, classement mondial, amis ----------
async function api(path, body) {
  const headers = { 'content-type': 'application/json' };
  if (token) headers.authorization = `Bearer ${token}`;
  try {
    const r = await fetch(path, body ? { method: 'POST', headers, body: JSON.stringify(body) } : { headers });
    const data = await r.json().catch(() => ({}));
    return { ok: r.ok, status: r.status, ...data };
  } catch {
    return { ok: false, error: 'Pas de connexion au serveur.' };
  }
}

async function refreshAccount() {
  if (!token) { account = null; renderMenu(); return; }
  const r = await api('/api/me');
  if (r.ok) account = r.profile;
  else if (r.status === 401) { token = null; localStorage.removeItem('dz_token'); account = null; }
  renderMenu();
  refreshFriendBadge();
}

function setSession(r) {
  token = r.token;
  localStorage.setItem('dz_token', token);
  account = r.profile;
  closeModal();
  refreshAccount();
}

async function logout() {
  await api('/api/logout', {});
  token = null;
  account = null;
  localStorage.removeItem('dz_token');
  renderMenu();
  $('friend-badge').classList.add('hidden');
}

function openModal(html) {
  $('modal-body').innerHTML = html;
  $('modal').classList.remove('hidden');
}
function closeModal() { $('modal').classList.add('hidden'); }
$('modal-close').addEventListener('click', closeModal);
$('modal').addEventListener('click', (e) => { if (e.target === $('modal')) closeModal(); });

function openAuth() {
  openModal(`<h2>Ton compte Dekizone</h2>
    <p class="hint">Un compte garde ton niveau, tes skins et tes défis sur tous tes appareils, te place dans le classement mondial et te permet d'ajouter des amis.</p>
    <label>Pseudo<input id="au-name" maxlength="16" autocomplete="username" value="${esc($('name').value)}"></label>
    <label>Mot de passe<input id="au-pass" type="password" maxlength="100" autocomplete="current-password"></label>
    <div class="err" id="au-err"></div>
    <div class="btns"><button id="au-login" class="ghost">Se connecter</button><button id="au-register" class="btn-gold">Créer mon compte</button></div>
    <p class="hint">Pas d'e-mail demandé : retiens bien ton mot de passe. En créant ton compte, ta progression d'invité est reprise (jusqu'à 20 000 XP).</p>`);
  const go = async (kind) => {
    const name = $('au-name').value.trim();
    const password = $('au-pass').value;
    $('au-err').textContent = '…';
    const r = await api(`/api/${kind}`, { name, password, ...(kind === 'register' ? { import: profile.data() } : {}) });
    if (r.ok && r.token) setSession(r);
    else $('au-err').textContent = r.error || 'Erreur.';
  };
  $('au-login').onclick = () => go('login');
  $('au-register').onclick = () => go('register');
  $('au-pass').addEventListener('keydown', (e) => { if (e.key === 'Enter') go('login'); });
}

async function openBoard(kind = 'xp') {
  const tabs = `<div class="tabs"><button data-k="xp" class="${kind === 'xp' ? 'on' : ''}">⭐ Niveau (XP)</button><button data-k="ranked" class="${kind === 'ranked' ? 'on' : ''}">🏅 Duel classé</button></div>`;
  const bindTabs = () => $('modal-body').querySelectorAll('.tabs button').forEach((b) => { b.onclick = () => openBoard(b.dataset.k); });
  openModal(`<h2>🏆 Classement mondial</h2>${tabs}<p class="hint">Chargement…</p>`);
  bindTabs();
  const r = await api(kind === 'ranked' ? '/api/leaderboard?kind=ranked' : '/api/leaderboard');
  if (!r.ok) { $('modal-body').innerHTML = `<h2>🏆 Classement mondial</h2>${tabs}<p class="err">${esc(r.error || 'Erreur')}</p>`; bindTabs(); return; }
  const medal = (i) => (i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1);
  let table;
  if (kind === 'ranked') {
    const rows = r.list.map((p, i) => `<tr class="${account && p.name === account.name ? 'me' : ''}">
      <td class="rk">${medal(i)}</td><td>${p.online ? '🟢 ' : ''}<em>${p.level}</em> ${esc(p.name)}<br><small class="hint">${p.icon} ${esc(p.tier)}</small></td>
      <td>${p.rating}</td><td>${p.games}</td></tr>`).join('');
    table = r.list.length ? `<p class="hint">Saison ${esc(r.season)} · nouvelle saison le 1er du mois</p><table class="board"><tr><th>#</th><th>Joueur</th><th>Points</th><th>Duels</th></tr>${rows}</table>`
      : '<p class="hint">Aucun duel classé cette saison… lance le premier ! (mode 🏅 Duel de Seigneurs avec un compte)</p>';
  } else {
    const rows = r.list.map((p, i) => `<tr class="${account && p.name === account.name ? 'me' : ''}">
      <td class="rk">${medal(i)}</td>
      <td>${p.online ? '🟢 ' : ''}<em>${p.level}</em> ${esc(p.name)}<br><small class="hint">${esc(p.title)}</small></td>
      <td>${p.xp.toLocaleString('fr-FR')}</td><td>${p.kills}</td><td>${p.wins}</td></tr>`).join('');
    table = r.list.length ? `<table class="board"><tr><th>#</th><th>Joueur</th><th>XP</th><th>☠</th><th>🏆</th></tr>${rows}</table>` : '<p class="hint">Personne pour l\'instant… sois le premier !</p>';
  }
  $('modal-body').innerHTML = `<h2>🏆 Classement mondial</h2>${tabs}${table}
    ${account ? '' : '<p class="hint">Crée un compte pour apparaître dans le classement.</p>'}`;
  bindTabs();
}

async function refreshFriendBadge() {
  if (!account) return;
  const r = await api('/api/friends');
  const n = r.ok ? r.requests.length : 0;
  $('friend-badge').textContent = n;
  $('friend-badge').classList.toggle('hidden', !n);
}

async function openFriends() {
  if (!account) { openAuth(); return; }
  openModal('<h2>👥 Amis</h2><p class="hint">Chargement…</p>');
  const r = await api('/api/friends');
  if (!r.ok) { $('modal-body').innerHTML = `<h2>👥 Amis</h2><p class="err">${esc(r.error || 'Erreur')}</p>`; return; }
  const status = (f) => {
    if (!f.mutual) return '⏳ ne t\'a pas encore ajouté en retour';
    if (f.online) return `🟢 en jeu · salle « ${esc(f.room)} » · ${MODE_LABEL[f.mode] ?? ''}`;
    return '⚫ hors ligne';
  };
  const list = r.list.map((f) => `<div class="fr"><div class="who"><b>${esc(f.name)}</b> <span class="hint">niv. ${f.level}</span><small>${status(f)}</small></div>
    ${f.online && f.room ? `<button class="btn-gold" data-join="${esc(f.room)}" data-mode="${esc(f.mode)}">Rejoindre</button>` : ''}
    <button class="ghost" data-del="${esc(f.name)}">✕</button></div>`).join('');
  const reqs = r.requests.map((n) => `<div class="fr"><div class="who"><b>${esc(n)}</b><small>t'a ajouté en ami</small></div><button class="btn-gold" data-add="${esc(n)}">Ajouter en retour</button></div>`).join('');
  $('modal-body').innerHTML = `<h2>👥 Amis</h2>
    <div class="add-row"><input id="fr-name" maxlength="16" placeholder="Pseudo de ton pote"><button id="fr-add" class="btn-gold">Ajouter</button></div>
    <div class="err" id="fr-err"></div>
    ${reqs ? `<div class="daily-title">Demandes reçues</div>${reqs}` : ''}
    ${list || '<p class="hint">Ajoute tes potes avec leur pseudo. Quand vous vous êtes ajoutés tous les deux, tu vois s\'ils jouent et tu peux les rejoindre en un clic.</p>'}`;
  const add = async (name) => {
    const res = await api('/api/friends/add', { name });
    if (res.ok) { openFriends(); refreshFriendBadge(); } else $('fr-err').textContent = res.error || 'Erreur';
  };
  $('fr-add').onclick = () => add($('fr-name').value.trim());
  $('fr-name').addEventListener('keydown', (e) => { if (e.key === 'Enter') add($('fr-name').value.trim()); });
  $('modal-body').querySelectorAll('[data-add]').forEach((b) => { b.onclick = () => add(b.dataset.add); });
  $('modal-body').querySelectorAll('[data-del]').forEach((b) => {
    b.onclick = async () => { await api('/api/friends/remove', { name: b.dataset.del }); openFriends(); };
  });
  $('modal-body').querySelectorAll('[data-join]').forEach((b) => {
    b.onclick = () => {
      $('room').value = b.dataset.join;
      for (const radio of document.querySelectorAll('input[name=mode]')) radio.checked = radio.value === b.dataset.mode;
      closeModal();
      start();
    };
  });
}
$('open-board').addEventListener('click', () => openBoard());
$('open-friends').addEventListener('click', openFriends);
refreshAccount();
setInterval(() => { if (!playing) refreshFriendBadge(); }, 60000);

// Volumes
const volMusic = Number(localStorage.getItem('dz_music') ?? 0.35);
const volSfx = Number(localStorage.getItem('dz_sfx') ?? 0.5);
$('vol-music').value = volMusic;
$('vol-sfx').value = volSfx;
sfx.musicVolume = volMusic;
sfx.volume = volSfx;
$('vol-music').addEventListener('input', (e) => { const v = Number(e.target.value); sfx.setMusicVolume(v); localStorage.setItem('dz_music', v); });
$('vol-sfx').addEventListener('input', (e) => { const v = Number(e.target.value); sfx.setVolume(v); localStorage.setItem('dz_sfx', v); });
// La musique du menu démarre au premier geste (règle des navigateurs).
const firstGesture = () => {
  sfx.unlock();
  if (!playing) sfx.music?.play('menu');
  window.removeEventListener('pointerdown', firstGesture);
  window.removeEventListener('keydown', firstGesture);
};
window.addEventListener('pointerdown', firstGesture);
window.addEventListener('keydown', firstGesture);

$('save-code').addEventListener('click', async (e) => {
  const code = profile.exportCode();
  try { await navigator.clipboard.writeText(code); e.currentTarget.textContent = '✔ Code copié'; } catch { prompt('Garde ce code précieusement (il remet ta progression sur un autre appareil) :', code); }
  setTimeout(() => { $('save-code').textContent = '💾 Mon code de sauvegarde'; }, 2000);
});
$('load-code').addEventListener('click', () => {
  const code = prompt('Colle ton code de sauvegarde (WL1-…) :');
  if (!code) return;
  if (profile.importCode(code)) { renderMenu(); $('menu-status').textContent = '✔ Progression récupérée !'; }
  else $('menu-status').textContent = 'Code invalide.';
});

// Messages rapides
$('chat-menu').innerHTML = C.QUICK_CHAT.map((t, i) => `<button data-i="${i}"><kbd>${i + 1}</kbd>${esc(t)}</button>`).join('');
$('chat-menu').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (b) say(Number(b.dataset.i));
});
function setChat(open) {
  chatOpen = open;
  hud.chat(open);
}
function say(i) {
  net?.send({ t: 'say', i });
  setChat(false);
}
$('sens').addEventListener('input', (e) => {
  settings.sens = Number(e.target.value);
  localStorage.setItem('lf_sens', settings.sens);
});

// ---------- v0.8 : onglets du menu et réglages ----------
for (const b of document.querySelectorAll('.mtab[data-tab]')) {
  b.addEventListener('click', () => {
    for (const x of document.querySelectorAll('.mtab')) x.classList.toggle('active', x === b);
    for (const p of document.querySelectorAll('.tab-panel')) p.classList.toggle('hidden', p.dataset.panel !== b.dataset.tab);
  });
}
const QUALITY_HINT = [
  'Pas d\'effets ni d\'ombres, soldats allégés : le plus fluide, idéal pour les vieux téléphones.',
  'Ombres + bloom + anticrénelage SMAA, soldats allégés. Recommandé sur mobile récent.',
  'Ajoute l\'occlusion ambiante (N8AO) et des ombres plus fines. Recommandé sur PC.',
  'Tout au maximum : occlusion pleine résolution, ombres douces 4K. Pour les PC costauds.',
];
function renderQuality() {
  $('quality').innerHTML = QUALITY.map((q, i) => `<button data-q="${i}" class="${i === gfx.level ? 'on' : ''}">${q}</button>`).join('');
  $('quality-hint').textContent = QUALITY_HINT[gfx.level];
}
$('quality').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const lite = gfx.level <= 1;
  gfx.setLevel(Number(b.dataset.q));
  renderQuality();
  // Les soldats détaillés / allégés sont choisis au chargement : on le signale.
  if ((gfx.level <= 1) !== lite) $('quality-hint').textContent += ' (Soldats : au prochain lancement.)';
});
renderQuality();
$('fov').value = settings.fov;
$('fov-v').textContent = `${settings.fov}°`;
$('fov').addEventListener('input', (e) => {
  settings.fov = Number(e.target.value);
  $('fov-v').textContent = `${settings.fov}°`;
  localStorage.setItem('dz_fov', settings.fov);
});
const showFps = localStorage.getItem('dz_fps') !== '0';
$('show-fps').checked = showFps;
document.body.classList.toggle('nofps', !showFps);
$('show-fps').addEventListener('change', (e) => {
  document.body.classList.toggle('nofps', !e.target.checked);
  localStorage.setItem('dz_fps', e.target.checked ? '1' : '0');
});
setThirdPerson(thirdPerson);
$('tps').addEventListener('change', (e) => setThirdPerson(e.target.checked));
$('name').addEventListener('change', () => renderMenu());

function inviteLink() {
  const room = $('room').value.trim() || 'public';
  return `${location.origin}${location.pathname}?room=${encodeURIComponent(room)}&mode=${net ? mode : chosenMode()}`;
}
async function copyInvite(btn) {
  const link = inviteLink();
  try {
    if (navigator.share && isTouch) await navigator.share({ title: C.GAME_TITLE, text: 'Viens prendre le trône avec moi !', url: link });
    else { await navigator.clipboard.writeText(link); btn.textContent = 'Lien copié ✔'; }
  } catch {
    prompt('Copie ce lien et envoie-le à tes potes :', link);
  }
  setTimeout(() => { btn.textContent = btn.id === 'lobby-copy' ? 'Copier le lien 🔗' : 'Inviter des potes 🔗'; }, 2000);
}
$('invite').addEventListener('click', (e) => copyInvite(e.currentTarget));
$('pause-invite').addEventListener('click', (e) => { e.stopPropagation(); copyInvite(e.currentTarget); });

$('play').addEventListener('click', () => start());
$('name').addEventListener('keydown', (e) => { if (e.key === 'Enter') start(); });
// Salon privé : un code aléatoire (sans lettres ambiguës) que les potes tapent dans « Salle » ou reçoivent par lien.
$('create-private').addEventListener('click', () => {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789';
  let code = '';
  for (let i = 0; i < 5; i++) code += abc[Math.floor(Math.random() * abc.length)];
  $('room').value = code;
  start(true);
});

function start(priv = false) {
  if (net) return;
  sfx.unlock();
  const name = $('name').value.trim().slice(0, 16) || 'Soldat';
  const room = ($('room').value.trim() || 'public').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 20) || 'public';
  $('room').value = room;
  localStorage.setItem('lf_name', name);
  localStorage.setItem('lf_room', room);
  const m = chosenMode();
  localStorage.setItem('lf_mode', m);
  history.replaceState(null, '', `?room=${encodeURIComponent(room)}&mode=${m}`);
  $('menu-status').textContent = 'Connexion…';
  showLoading(priv ? '🔒 Salon privé' : MODE_LABEL[m], priv ? `Code ${room.toUpperCase()}` : `Salle « ${room} »`, ['Connexion au serveur', 'Construction de la carte', 'Déploiement sur le terrain']);
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  net = new Net(`${proto}://${location.host}/ws?room=${encodeURIComponent(room)}&mode=${m}${priv ? '&priv=1' : ''}`, handlers(name));
}

function enterGame() {
  joining = false;
  lobbyOpen = false;
  $('lobby').classList.add('hidden');
  if (playing) return;
  playing = true;
  closeModal();
  sfx.music?.play('battle');
  input.enabled = true;
  $('menu').classList.add('hidden');
  $('hud').classList.remove('hidden');
  $('room-tag').textContent = `Salle : ${$('room').value} · ${MODE_LABEL[mode]}`;
  $('t-mark').classList.toggle('hidden', !teamMode());
  if (isTouch) {
    $('touch').classList.remove('hidden');
    const el = document.documentElement;
    el.requestFullscreen?.().then(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch(() => {});
  } else {
    canvas.requestPointerLock?.();
  }
  resize();
}

function leaveGame(reason) {
  playing = false;
  joining = false;
  lobbyOpen = false;
  isPrivate = false;
  $('lobby').classList.add('hidden');
  hideLoading(0);
  for (const m of rocketMeshes.values()) scene.remove(m);
  rocketMeshes.clear();
  me.downed = false;
  me.armor = 0;
  sfx.music?.play('menu');
  sfx.music?.setIntensity(0);
  setLoot([]);
  spectating = false;
  game = { l: null, c: null, cp: 0, ct: 0, ph: 'play' };
  refreshAccount();
  input.enabled = false;
  net = null;
  myId = null;
  for (const r of remotes.values()) { scene.remove(r.model.group); r.model.dispose(); }
  remotes.clear();
  vehicles.clear();
  me.veh = null;
  sfx.engine(0, 0);
  roster.clear();
  $('menu').classList.remove('hidden');
  $('hud').classList.add('hidden');
  $('touch').classList.add('hidden');
  $('pause').classList.add('hidden');
  $('menu-status').textContent = reason;
  hud.hideDeath();
  setChat(false);
  for (const mk of marks) scene.remove(mk.mesh);
  marks = [];
  renderMenu();
  me.alive = false;
  if (document.pointerLockElement) document.exitPointerLock();
  if (!menuCamOn) menuCam();
}

// ---------- Salon privé (lobby) ----------
const MAP_CHOICES = [[-1, '🔁 Rotation des cartes'], ...MAPS.map((mp) => [mp.id, mp.name])];
$('cfg-mode').innerHTML = C.MODES.map((m) => `<option value="${m}">${MODE_LABEL[m]}</option>`).join('');
$('cfg-map').innerHTML = MAP_CHOICES.map(([v, n]) => `<option value="${v}">${esc(n)}</option>`).join('');
$('cfg-bots').innerHTML = C.BOT_LEVELS.map((n, i) => `<option value="${i}">${n}</option>`).join('');
$('cfg-diff').innerHTML = C.BOT_DIFFS.map((n, i) => `<option value="${i}">${n}</option>`).join('');
$('cfg-squad').innerHTML = C.SQUAD_SIZES.map((n) => `<option value="${n}">${n === 2 ? 'Duos' : n === 3 ? 'Trios' : 'Escouades de 4'} (${n})</option>`).join('');
function showLobby() {
  lobbyOpen = true;
  playing = false;
  joining = false;
  if (!menuCamOn) menuCam();
  input.enabled = false;
  $('menu').classList.add('hidden');
  $('hud').classList.add('hidden');
  $('touch').classList.add('hidden');
  $('pause').classList.add('hidden');
  hud.hideDeath();
  $('lobby').classList.remove('hidden');
  if (document.pointerLockElement) document.exitPointerLock();
  sfx.music?.play('menu');
  hideLoading(500);
}
function renderLobby(m) {
  hostId = m.host;
  const iAmHost = m.host === myId;
  $('lobby-code').textContent = m.code;
  $('lobby-players').innerHTML = m.players.map(([id, nm, lvl, acc, team]) => {
    const sq = m.mode === 'brsquad' && team >= 0 ? `<span class="sq" style="background:${C.SQUAD_COLORS[team]}">${esc(C.SQUAD_NAMES[team])}</span>` : '';
    const tm = (m.mode === 'teams' || m.mode === 'duel') && team >= 0 ? `<span class="sq" style="background:${C.TEAM_COLORS[team]}">${C.TEAM_NAMES[team]}</span>` : '';
    return `<div class="lp"><em>${lvl}</em> ${esc(nm)}${acc ? ' <span class="acc-tag">✓</span>' : ''}${id === myId ? ' <i class="hint">(toi)</i>' : ''} ${sq}${tm}${id === m.host ? '<span class="host">👑 Chef</span>' : ''}</div>`;
  }).join('');
  for (const id of ['cfg-mode', 'cfg-map', 'cfg-bots', 'cfg-diff', 'cfg-squad']) $(id).disabled = !iAmHost;
  $('cfg-mode').value = m.mode;
  $('cfg-map').value = String(m.cfg.map);
  $('cfg-bots').value = String(m.cfg.bots);
  $('cfg-diff').value = String(m.cfg.diff ?? 1);
  $('cfg-squad').value = String(m.cfg.squad);
  $('cfg-squad-l').classList.toggle('hidden', m.mode !== 'brsquad');
  $('lobby-start').classList.toggle('hidden', !iAmHost);
  $('lobby-info').textContent = iAmHost
    ? `Tu es le chef du salon : choisis les réglages puis lance la partie. Tes potes rejoignent avec le code ${m.code.toUpperCase()} (case « Salle ») ou avec le lien.`
    : 'En attente du chef du salon… Il choisit le mode et lance la partie.';
}
const sendCfg = () => net?.send({ t: 'lobbycfg', mode: $('cfg-mode').value, map: Number($('cfg-map').value), bots: Number($('cfg-bots').value), diff: Number($('cfg-diff').value), squad: Number($('cfg-squad').value) });
for (const id of ['cfg-mode', 'cfg-map', 'cfg-bots', 'cfg-diff', 'cfg-squad']) $(id).addEventListener('change', sendCfg);
$('lobby-start').addEventListener('click', () => net?.send({ t: 'start' }));
$('lobby-quit').addEventListener('click', () => net?.close());
$('lobby-copy').addEventListener('click', (e) => copyInvite(e.currentTarget));

// Souris verrouillée = en jeu ; sinon écran pause.
document.addEventListener('pointerlockchange', () => {
  if (isTouch) return;
  const locked = document.pointerLockElement === canvas;
  $('pause').classList.toggle('hidden', locked || !playing);
});
$('pause').addEventListener('click', () => canvas.requestPointerLock?.());
$('pause-quit').addEventListener('click', (e) => { e.stopPropagation(); net?.close(); });

// ---------- Réseau ----------
function handlers(name) {
  return {
    open() { net.send({ t: 'join', name, lvl: profile.info.level, skin, ...(account && token ? { token } : {}) }); },
    close(e) {
      if (e.code === 4001) { token = null; account = null; localStorage.removeItem('dz_token'); }
      leaveGame(e.code === 4000 ? (e.reason || 'Salle pleine.') : e.code === 4001 ? 'Session expirée : reconnecte-toi à ton compte.' : 'Déconnecté du serveur.');
    },
    xp(m) {
      // XP calculée par le serveur (compte connecté).
      account = { ...m.profile, rank: account?.rank };
      for (const [amount, why] of m.lines) { hud.xp(`+${amount} XP · ${why}`); roundXp += amount; }
      m.challenges.forEach((c, k) => {
        roundXp += c.xp;
        setTimeout(() => { hud.banner(`🎯 DÉFI DU JOUR ACCOMPLI : ${c.text.toUpperCase()}`, 'gold'); hud.xp(`+${c.xp} XP · Défi du jour`); }, 1200 + k * 1500);
      });
      if (m.up) setTimeout(() => { hud.banner(`⭐ NIVEAU ${m.up} — ${m.profile.title.toUpperCase()}`, 'gold'); sfx.crown(); }, 900);
    },
    async welcome(m) {
      joining = true;
      myId = m.id;
      winTribute = m.win;
      mode = m.mode;
      isPrivate = !!m.priv;
      squadSize = m.squad ?? 3;
      setLoot(m.loot);
      myTeam = m.team;
      roundXp = 0;
      if (m.lobby) { showLobby(); return; }
      setLoadStep(1, getMap(m.map ?? 0).name);
      await nextPaint();
      loadMap(m.map ?? 0);
      setLoadStep(2);
      enterGame();
      hideLoading();
      welcomeBanner();
      if (mode !== chosenMode() && !isPrivate) hud.feed(`Cette salle est en mode ${MODE_LABEL[mode]}`);
    },
    mode(m) {
      mode = m.mode;
      myTeam = m.team;
      winTribute = m.win;
      squadSize = m.squad ?? squadSize;
    },
    lobby(m) {
      if (m.phase === 'lobby' && !lobbyOpen) {
        // Fin de manche dans un salon privé : retour au salon.
        mode = m.mode;
        setLoot([]);
        showLobby();
      }
      if (lobbyOpen) renderLobby(m);
      hostId = m.host;
    },
    down(m) {
      hud.feed(`${feedName(m.k)} 🩸 ${feedName(m.v)} <span class="say">à terre</span>`);
      if (m.v === myId) {
        me.downed = true;
        me.aiming = false;
        me.reloadUntil = 0;
        sfx.hurt();
        hud.banner('🩸 À TERRE — RAMPE VERS UN COÉQUIPIER !', 'red');
      } else if (isAlly(m.v)) hud.banner(`⛑ ${nameOf(m.v)} EST À TERRE — VA LE RELEVER !`, 'small');
    },
    revived(m) {
      hud.feed(`${feedName(m.by)} ⛑ relève ${feedName(m.v ?? m.id)}`);
      if (m.id === myId) { me.downed = false; me.hp = C.REVIVE_HP; hud.banner('⛑ TU ES RELEVÉ !', 'gold'); sfx.crown(); }
      if (m.by === myId) { hud.banner(`⛑ TU AS RELEVÉ ${nameOf(m.id).toUpperCase()}`, 'gold'); if (!account) { gainXp(XP.revive, 'Coéquipier relevé'); track('revive'); } }
    },
    rank(m) {
      account = { ...m.profile, rank: account?.rank };
      const sign = m.delta >= 0 ? '+' : '';
      hud.xp(`${sign}${m.delta} pts · Duel ${m.ranked ? 'classé' : 'contre des bots'}`);
      setTimeout(() => {
        if (m.up > 0) { hud.banner(`${m.icon} PROMOTION : ${m.tier.toUpperCase()} !`, 'gold big'); sfx.crown(); }
        else if (m.up < 0) hud.banner(`${m.icon} Tu redescends en ${m.tier}`, 'red');
        else hud.banner(`${m.icon} ${m.tier} · ${m.rating} pts (${sign}${m.delta})`, 'small');
      }, 2200);
    },
    spawn(m) {
      me.x = m.x; me.y = m.y; me.z = m.z; me.vy = 0; me.yaw = m.yaw; me.pitch = 0;
      me.alive = true; me.hp = C.MAX_HP; me.reloadUntil = 0;
      me.downed = false; me.armor = 0; me.revive = 0;
      me.veh = null;
      if (lobbyOpen) enterGame();
      for (const k of WEAPON_ORDER) me.ammo[k] = WEAPONS[k].mag;
      me.nades = m.nades ?? C.NADE_COUNT;
      me.owned = m.own ?? [...CLASSIC_LOADOUT];
      if (m.w) { me.weapon = m.w; view.setWeapon(m.w); }
      deathCam = 0;
      killerId = null;
      killcam = null;
      hud.hideKillcam();
      spectating = false;
      specTarget = null;
      myPlace = 0;
      hud.hideDeath();
    },
    spectate() {
      me.alive = false;
      spectating = true;
      hud.showDeath('🪂 FINAL BATTLE EN COURS', 'Tu entres dans la prochaine manche · en attendant, tu regardes (clic / tap pour changer de joueur)');
    },
    pick(m) {
      const mesh = lootMeshes.get(m.id);
      if (mesh) { scene.remove(mesh); lootMeshes.delete(m.id); }
    },
    got(m) {
      me.owned = m.own;
      me.nades = m.nades;
      me.hp = m.hp;
      me.armor = m.ar ?? me.armor;
      if (m.w !== me.weapon) { me.weapon = m.w; me.reloadUntil = 0; view.setWeapon(m.w); }
      hud.xp(LOOT_TEXT[m.k] ?? '+');
      if (m.k === 'rocket') hud.banner('🚀 LANCE-ROQUETTES ! [6] POUR LE RESSORTIR', 'gold');
      sfx.tone(m.k === 'med' ? 660 : m.k === 'armor' ? 440 : 520, 0.08, 'triangle', 0.15);
      sfx.tone(m.k === 'med' ? 990 : m.k === 'armor' ? 660 : 780, 0.12, 'triangle', 0.15, 0.07);
    },
    zone(m) {
      if (m.s === 'shrink') { hud.banner('⚠ LA ZONE SE RESSERRE !', 'red'); sfx.siren(); }
      else hud.feed('🗺️ Nouvelle zone affichée sur la minicarte');
    },
    placed(m) {
      myPlace = m.place;
      if (m.place <= 3) { gainXp(XP.top3, 'Top 3'); track('top3'); }
      setTimeout(() => {
        if (!me.alive && game.ph === 'play') hud.showDeath(`${m.sq ? 'Escouade éliminée' : 'Éliminé'} · #${m.place} sur ${m.total}`, 'Tu regardes la fin de la Final Battle (clic / tap pour changer de joueur)');
      }, 2500);
    },
    correct(m) {
      if (m.veh && me.veh) { Object.assign(me.veh, { x: m.x, y: m.y, z: m.z, speed: 0, vy: 0 }); return; }
      me.x = m.x; me.y = m.y; me.z = m.z; me.vy = 0; me.mantle = null;
    },
    // v1.2 : montée / descente du quad (réponse du serveur).
    veh(m) {
      if (m.in) {
        me.veh = { id: m.id, x: m.x, y: m.y, z: m.z, yaw: m.yaw, speed: 0, steer: 0, vy: 0 };
        me.aiming = false; me.reloadUntil = 0; me.slideT = 0; me.mantle = null;
        vehLook = 0;
        driveDist = 2.5;
        me.yaw = m.yaw; me.pitch = -0.15;
        sfx.tone(70, 0.35, 'sawtooth', 0.12); sfx.tone(110, 0.25, 'sawtooth', 0.1, 0.25);
        hud.banner(isTouch ? '🏍 EN SELLE ! Joystick pour conduire · 🏍 pour descendre' : '🏍 EN SELLE ! ZQSD/WASD pour conduire · [E] pour descendre', 'small');
      } else {
        me.veh = null;
        me.x = m.x; me.y = m.y; me.z = m.z; me.vy = 0; me.onGround = false; me.mantle = null;
        sfx.engine(0, 0);
      }
    },
    snap(m) {
      game = m.g;
      vehicles.onSnap(m.v ?? [], m.st);
      const seen = new Set();
      for (const [id, x, y, z, yaw, pitch, hp, alive, widx, rev, ar, cr] of m.p) {
        seen.add(id);
        if (id === myId) {
          me.hp = hp;
          me.armor = ar ?? 0;
          me.revive = rev ?? 0;
          if (!alive && me.alive) me.alive = false;
          if (alive === 1 && me.downed) me.downed = false;
          if (alive === 2 && !me.downed) me.downed = true;
          continue;
        }
        let r = remotes.get(id);
        if (!r) {
          const model = createSoldier(colorOf(id), roster.get(id)?.skin ?? 0);
          model.setName(nameOf(id));
          scene.add(model.group);
          r = { model, color: roster.get(id)?.color, buf: [], alive: true, hp: 100, widx: 0, name: nameOf(id), pos: new THREE.Vector3(x, y, z), lastPos: new THREE.Vector3(x, y, z), yaw, pitch };
          remotes.set(id, r);
          setAllyLabel(r, isAlly(id));
        }
        r.buf.push({ t: m.st, x, y, z, yaw, pitch });
        if (r.buf.length > 30) r.buf.shift();
        if (!r.alive && alive) r.buf = [{ t: m.st, x, y, z, yaw, pitch }]; // réapparition : pas d'interpolation
        r.alive = !!alive;
        r.hp = hp;
        r.rev = rev ?? 0;
        r.crouch = cr ?? 0;
        if (r.downed !== (alive === 2)) { r.downed = alive === 2; r.model.setDowned(r.downed); r.labelTxt = null; }
        if (r.widx !== widx) { r.widx = widx; r.model.setWeapon(widx); }
      }
      for (const [id, r] of remotes) {
        if (!seen.has(id)) { scene.remove(r.model.group); r.model.dispose(); remotes.delete(id); }
      }
      // Grenades en vol
      const live = new Set();
      for (const [id, x, y, z] of m.n ?? []) {
        live.add(id);
        let n = nadeMeshes.get(id);
        if (!n) { n = createGrenade(); n.position.set(x, y, z); scene.add(n); nadeMeshes.set(id, n); }
        n.userData.target = new THREE.Vector3(x, y, z);
      }
      for (const [id, n] of nadeMeshes) if (!live.has(id)) { scene.remove(n); nadeMeshes.delete(id); }
      // Roquettes en vol
      const liveR = new Set();
      for (const [id, x, y, z, dx, dy, dz] of m.r ?? []) {
        liveR.add(id);
        let rk = rocketMeshes.get(id);
        if (!rk) {
          rk = createRocket();
          rk.position.set(x, y, z);
          scene.add(rk);
          rocketMeshes.set(id, rk);
          if (Math.hypot(x - me.x, z - me.z) < 40) sfx.shot('rocket', Math.hypot(x - me.x, z - me.z));
        }
        rk.userData.target = new THREE.Vector3(x, y, z);
        rk.lookAt(x - dx, y - dy, z - dz);
      }
      for (const [id, rk] of rocketMeshes) if (!liveR.has(id)) { scene.remove(rk); rocketMeshes.delete(id); }
    },
    roster(m) {
      if (m.host !== undefined) hostId = m.host;
      roster.clear();
      for (const [id, name, color, bot, kills, deaths, tribute, team, level, sk, acc] of m.p) {
        roster.set(id, { id, name, color, bot: !!bot, kills, deaths, tribute, team, level, skin: sk ?? 0, acc: !!acc });
      }
      if (roster.has(myId)) { myTeam = roster.get(myId).team; view.setSleeve(roster.get(myId).color || '#56606c'); }
      for (const [id, r] of remotes) {
        const info = roster.get(id);
        if (info && (r.model.skin !== info.skin || r.color !== info.color)) {
          // Skin ou couleur reçus après la création : on reconstruit le soldat.
          scene.remove(r.model.group);
          r.model.dispose();
          r.model = createSoldier(info.color, info.skin);
          r.model.setWeapon(r.widx);
          r.name = null; r.ally = undefined; r.mark = null; r.ring = null;
          scene.add(r.model.group);
        }
        r.color = info?.color;
        const n = nameOf(id);
        if (r.name !== n) { r.name = n; r.model.setName(n); r.ally = undefined; }
        setAllyLabel(r, isAlly(id));
      }
    },
    shot(m) {
      const o = new THREE.Vector3(...m.o);
      const e = new THREE.Vector3(...m.e);
      const r = remotes.get(m.id);
      if (r) { r.model.fire(); r.model.muzzle(o); r.lastShotAt = performance.now(); }
      if (m.w === 'rocket') return; // la roquette est dessinée à part
      fx.tracer(o, e, m.w === 'sniper' ? '#9fd8ff' : '#ffe08a');
      if (m.w === 'shotgun') {
        // Gerbe de plombs (approximative, juste pour l'effet).
        for (let i = 0; i < 5; i++) {
          const j = new THREE.Vector3((Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 1.6).multiplyScalar(o.distanceTo(e) / 12);
          fx.tracer(o, e.clone().add(j), '#ffcf7a');
        }
      }
      if (!m.h) fx.impact(e);
      sfx.shot(m.w, Math.hypot(o.x - me.x, o.z - me.z));
    },
    hit(m) {
      hud.hitmarker(m.head, m.kill || m.down);
      sfx.hit(m.head);
      if (m.veh) {
        const q = vehicles.map.get(-m.v);
        if (q) damageNumber(q.pos, m.dmg, false, m.kill);
        if (m.kill) hud.banner('💥 QUAD DÉTRUIT', 'small');
        return;
      }
      const victim = remotes.get(m.v);
      if (victim) { victim.model.hurt(); damageNumber(victim.pos, m.dmg, m.head, m.kill || m.down); }
      if (m.down) hud.banner(`🩸 ${nameOf(m.v)} À TERRE`, 'small');
    },
    hurt(m) {
      if (m.ar !== undefined) me.armor = m.ar;
      hud.hurt();
      sfx.hurt();
      const yawTo = Math.atan2(-(m.fx - me.x), -(m.fz - me.z));
      hud.damageDir(-(yawTo - me.yaw));
    },
    throw(m) {
      const r = remotes.get(m.id);
      if (r && Math.hypot(r.pos.x - me.x, r.pos.z - me.z) < 30) sfx.throwNade();
    },
    boom(m) {
      const pos = new THREE.Vector3(m.x, m.y, m.z);
      const dist = pos.distanceTo(camera.position);
      fx.explosion(pos, m.k === 'strike' ? C.STRIKE_RADIUS : m.k === 'rocket' ? C.ROCKET_RADIUS : m.k === 'quad' ? 5 : C.NADE_RADIUS);
      sfx.boom(dist);
      shake = Math.max(shake, Math.max(0, 1 - dist / 25));
    },
    strike(m) {
      fx.strikeMarker(m.x, m.z, m.r, m.d);
      strikes.push({ x: m.x, z: m.z, r: m.r, until: performance.now() + m.d * 1000 });
      const near = Math.hypot(m.x - me.x, m.z - me.z) < m.r + 12;
      if (m.by === myId) { hud.banner('☄ FRAPPE ROYALE EN APPROCHE', 'gold'); sfx.whistle(); }
      else {
        if (near) { sfx.siren(); hud.banner('⚠ FRAPPE ROYALE — SORS DE LA ZONE ROUGE !', 'red'); }
        hud.feed(`${feedName(m.by)} ordonne une frappe royale ☄`);
        setTimeout(() => sfx.whistle(), 300);
      }
    },
    radar(m) {
      if (m.id === myId) {
        me.radarUntil = performance.now() + m.d * 1000;
        hud.banner('📡 RADAR DU ROI : TOUS LES ENNEMIS RÉVÉLÉS', 'gold');
      } else {
        hud.banner('📡 LE SEIGNEUR VOUS TRAQUE…', 'red');
      }
      sfx.radar();
    },
    kill(m) {
      const how = m.c === 'quad' ? ' 🏍 ' : m.c === 'nade' ? ' 💣 ' : m.c === 'strike' ? ' ☄ ' : m.c === 'rocket' ? ' 🚀 ' : m.c === 'bleed' ? ' 🩸 ' : m.head ? ' 🎯 ' : ' ☠ ';
      const icon = m.reg ? ` 👑${how.trim()} ` : m.k === m.v ? ' 💀 ' : how;
      if (m.c === 'zone') hud.feed(`${feedName(m.v)} 🌀 <span class="say">avalé par la zone</span>`);
      else if (m.c === 'lava') hud.feed(`${feedName(m.v)} 🌋 <span class="say">a fini dans la lave</span>`);
      else hud.feed(`${feedName(m.k)}${icon}${feedName(m.v)}`);
      if (m.v === myId) {
        me.alive = false;
        me.downed = false;
        me.veh = null;
        sfx.engine(0, 0);
        killerId = m.k === m.v ? null : m.k;
        const kr = killerId != null ? remotes.get(killerId) : null;
        killcam = kr && m.c !== 'zone' && m.c !== 'lava' ? { t: 0, from: camera.position.clone(), orbit: 0 } : null;
        if (killcam) {
          const dist = Math.round(Math.hypot(kr.pos.x - me.x, kr.pos.z - me.z));
          hud.killcam(nameOf(killerId), WEAPONS[WEAPON_ORDER[kr.widx]]?.name ?? '', dist, Math.max(0, Math.round(kr.hp)), !!m.head, kr.color || colorOf(killerId));
        }
        const sub = isBR() ? 'Pas de réapparition dans la Final Battle…' : m.reg ? 'Ton règne est terminé… Réapparition dans 3 s' : 'Réapparition dans 3 s';
        hud.showDeath(m.c === 'zone' ? 'La zone t\'a eu 🌀' : m.c === 'lava' ? 'Brûlé par la lave 🌋' : m.k === m.v ? 'Tu t\'es fait sauter tout seul 💀' : `Éliminé par ${nameOf(m.k)}`, sub);
        input.resetAim();
      }
      if (m.k === myId && m.v !== myId) {
        sfx.kill();
        if (!account) profile.kills++;
        gainXp(XP.kill, 'Élimination');
        track('kill');
        if (m.head) track('head');
        if (m.reg) track('regicide');
        if (m.c === 'nade' || m.c === 'strike' || m.c === 'rocket') track(m.c);
        else if (m.c === 'gun' && ['sniper', 'smg', 'shotgun'].includes(me.weapon)) track(me.weapon);
        if (m.head) gainXp(XP.head, 'Tir à la tête');
        if (m.reg) gainXp(XP.regicide, 'Régicide');
        if (m.reg) hud.banner(`👑 RÉGICIDE ! +${C.REGICIDE_BONUS + C.KILL_TRIBUTE} tribut`, 'gold');
        else hud.banner(`${m.head ? 'TIR À LA TÊTE · ' : ''}${nameOf(m.v)} éliminé${isBR() ? '' : ` · +${C.KILL_TRIBUTE}`}`, 'small');
      } else if (m.reg) {
        hud.banner(`⚔ ${nameOf(m.v)} a été détrôné par ${nameOf(m.k)} !`, 'small');
      }
    },
    crown(m) {
      sfx.crown();
      if (m.id === myId) {
        gainXp(XP.crown, 'Couronné');
        track('crown');
        me.strikeReady = performance.now() + 3000;
        me.radarReady = performance.now();
        hud.feed(isTouch ? 'Pouvoirs débloqués : boutons ☄ et 📡' : 'Pouvoirs débloqués : [F] Frappe royale · [V] Radar');
      }
      if (m.id === myId) hud.banner('👑 TU ES LE NOUVEAU SEIGNEUR !', 'gold');
      else if (isAlly(m.id)) hud.banner(`👑 ${m.name} PREND LE TRÔNE POUR TON ÉQUIPE !`, 'gold');
      else hud.banner(`👑 ${m.name} EST LE NOUVEAU SEIGNEUR`, teamMode() ? 'red' : 'gold');
      hud.feed(`${feedName(m.id)} s'empare du trône 👑`);
    },
    dethrone(m) {
      if (m.id === myId) { sfx.alarm(); hud.banner('⚠ ON TE PREND TON TRÔNE !', 'red'); }
      hud.feed(`${feedName(m.by)} renverse ${feedName(m.id)}`);
    },
    win(m) {
      sfx.crown();
      const won = teamMode() ? m.team === myTeam : m.id === myId;
      if (won && !account) profile.wins++;
      if (won) { gainXp(XP.win, 'Victoire'); track('win'); }
      if (won && m.br) { track('brwin'); gainXp(XP.top3, 'Top 3'); track('top3'); }
      if (won && m.duel) { gainXp(XP.duelwin, 'Duel gagné'); track('duelwin'); }
      gainXp(XP.round, 'Manche jouée');
      track('round');
      let title;
      if (mode === 'coop') title = won ? '🏆 VICTOIRE ! LES BOTS SONT ÉCRASÉS' : '💀 DÉFAITE… LES BOTS GARDENT LE TRÔNE';
      else if (mode === 'teams' || mode === 'duel') title = won ? `🏆 VICTOIRE DE L'ÉQUIPE ${C.TEAM_NAMES[m.team].toUpperCase()} !` : `💀 DÉFAITE — L'ÉQUIPE ${C.TEAM_NAMES[m.team].toUpperCase()} GAGNE`;
      else if (m.br && m.sq) title = won ? '👑 TOP 1 ! TON ESCOUADE REMPORTE THE FINAL BATTLE' : m.id ? `👑 ${m.name.toUpperCase()} REMPORTE THE FINAL BATTLE${myPlace ? ` · ton escouade finit #${myPlace}` : ''}` : '💀 PERSONNE N\'A SURVÉCU';
      else if (m.br) title = won ? '👑 TOP 1 ! TU REMPORTES THE FINAL BATTLE' : m.id ? `👑 ${m.name} REMPORTE THE FINAL BATTLE${myPlace ? ` · tu finis #${myPlace}` : ''}` : '💀 PERSONNE N\'A SURVÉCU';
      else title = won ? '🏆 VICTOIRE ! LA COURONNE EST À TOI' : `🏆 ${m.name} REMPORTE LA COURONNE`;
      hud.banner(title, won ? 'gold big' : 'red big');
      const next = isPrivate ? `Retour au salon dans ${C.ROUND_END_DELAY} s` : `Nouvelle manche dans ${C.ROUND_END_DELAY} s`;
      hud.showDeath(title, next);
      // Bilan après l'arrivée de l'XP du serveur.
      setTimeout(() => {
        const i = myInfo();
        hud.showDeath(title, `+${roundXp} XP cette manche · Niveau ${i.level} ${i.title} (${i.into}/${i.need}) · ${next}`);
      }, 600);
    },
    round(m) {
      roundXp = 0;
      if (m.mode) mode = m.mode;
      // Changement de carte : écran de chargement le temps de la construire.
      const changing = map.id !== (m.map ?? 0) || lobbyOpen;
      if (changing) {
        showLoading(MODE_LABEL[mode], getMap(m.map ?? 0).name, ['Fin de la manche', 'Construction de la carte', 'Déploiement sur le terrain']);
        setLoadStep(1);
      }
      loadMap(m.map ?? 0);
      if (lobbyOpen) enterGame();
      if (changing) hideLoading(1100);
      vehicles.clear();
      me.veh = null;
      hud.feed(`🗺️ Carte : <b>${esc(map.name)}</b>`);
      hud.hideDeath();
      strikes = [];
      myPlace = 0;
      setLoot(isBR() ? m.loot : []);
      welcomeBanner(true);
    },
    feed(m) { hud.feed(esc(m.msg)); },
    say(m) {
      const t = C.QUICK_CHAT[m.i];
      if (!t) return;
      hud.feed(`${feedName(m.id)} 💬 <span class="say">${esc(t)}</span>`);
      sfx.radar();
    },
    mark(m) {
      const mesh = new THREE.Mesh(MARK_GEO, MARK_MAT);
      mesh.renderOrder = 999;
      mesh.position.set(m.x, m.y + 1.6, m.z);
      scene.add(mesh);
      marks.push({ mesh, x: m.x, z: m.z, until: performance.now() + 6000 });
      if (marks.length > 6) scene.remove(marks.shift().mesh);
      hud.feed(`${feedName(m.id)} 📍 <span class="say">a posé un repère</span>`);
      sfx.radar();
    },
  };
}

function welcomeBanner(newRound = false) {
  if (mode === 'coop') hud.banner('🤝 TOI ET TES POTES CONTRE L\'ARMÉE DES BOTS', 'small');
  else if (mode === 'teams') hud.banner(`⚔️ TU ES DANS L'ÉQUIPE ${C.TEAM_NAMES[myTeam]?.toUpperCase()}`, 'small');
  else if (mode === 'duel') hud.banner(`🏅 DUEL DE SEIGNEURS — ÉQUIPE ${C.TEAM_NAMES[myTeam]?.toUpperCase()} · ${account ? 'PARTIE CLASSÉE' : 'CONNECTE-TOI POUR ÊTRE CLASSÉ'}`, 'small');
  else if (mode === 'br') hud.banner('🪂 THE FINAL BATTLE — RAMASSE DES ARMES, RESTE DANS LA ZONE, SOIS LE DERNIER DEBOUT', 'small');
  else if (mode === 'brsquad') hud.banner(`🪖 ESCOUADE ${C.SQUAD_NAMES[myTeam]?.toUpperCase() ?? ''} — RESTEZ GROUPÉS, RELEVEZ-VOUS, SOYEZ LES DERNIERS`, 'small');
  else if (newRound) hud.banner('NOUVELLE MANCHE — PRENEZ LE TRÔNE !', 'small');
}

// ---------- Progression & équipe ----------
function track(ev) {
  if (account) return; // avec un compte, le serveur compte les défis
  for (const c of daily.track(ev)) {
    setTimeout(() => {
      hud.banner(`🎯 DÉFI DU JOUR ACCOMPLI : ${c.text.toUpperCase()}`, 'gold');
      gainXp(c.xp, 'Défi du jour');
    }, 1200);
  }
}

function gainXp(amount, why) {
  if (account) return; // avec un compte, le serveur donne l'XP
  roundXp += amount;
  const up = profile.add(amount);
  hud.xp(`+${amount} XP · ${why}`);
  if (up) {
    const i = profile.info;
    setTimeout(() => { hud.banner(`⭐ NIVEAU ${up} — ${i.title.toUpperCase()}`, 'gold'); sfx.crown(); }, 900);
    net?.send({ t: 'lvl', lvl: up });
  }
}

// Nom des coéquipiers visible à travers les murs et de loin, en cyan.
function setAllyLabel(r, ally) {
  if (r.ally === ally) return;
  r.ally = ally;
  const lbl = r.model.label;
  lbl.material.depthTest = !ally;
  lbl.renderOrder = ally ? 997 : 0;
  if (ally && !r.ring) {
    r.ring = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.6, 24), new THREE.MeshBasicMaterial({ color: '#3fd0ff', transparent: true, opacity: 0.7, depthTest: false, side: THREE.DoubleSide }));
    r.ring.rotation.x = -Math.PI / 2;
    r.ring.position.y = 0.05;
    r.ring.renderOrder = 996;
    r.model.group.add(r.ring);
  }
  if (r.ring) r.ring.visible = ally;
}

function placeMark() {
  if (!teamMode() || !me.alive) return;
  const o = [me.x, me.y + me.eye, me.z];
  const d = dirFromAngles(me.yaw, me.pitch);
  const t = Math.min(raycastBoxes(o, d, map.boxes, 120), rayGround(o, d), 120);
  net.send({ t: 'mark', x: o[0] + d[0] * t, y: o[1] + d[1] * t, z: o[2] + d[2] * t });
}

// ---------- Tir local ----------
const tmpV = new THREE.Vector3();
const tmpV2 = new THREE.Vector3();

function currentSpread() {
  const w = WEAPONS[me.weapon];
  const moving = me.speed > 1 || !me.onGround;
  let s = w.spread + (moving ? w.spreadMove : 0);
  if (me.aiming) s *= w.adsMult;
  return s;
}

function gauss() { return (Math.random() + Math.random() + Math.random() - 1.5) / 1.5; }

function shoot() {
  const w = WEAPONS[me.weapon];
  const now = performance.now();
  me.lastShot = now;
  me.ammo[me.weapon]--;
  const spread = currentSpread();
  const o = [me.x, me.y + me.eye, me.z];
  const aim = tpsActive() ? tpsAim() : { yaw: me.yaw, pitch: me.pitch };
  const d = dirFromAngles(aim.yaw + gauss() * spread, aim.pitch + gauss() * spread);
  let t = Math.min(raycastBoxes(o, d, map.boxes, w.range), rayGround(o, d), w.range);
  let hitPlayer = false;
  for (const [id, r] of remotes) {
    if (!r.alive || isAlly(id)) continue;
    const h = rayPlayer(o, d, r.pos.x, r.pos.y, r.pos.z);
    if (h && h.t < t) { t = h.t; hitPlayer = true; }
  }
  const end = tmpV2.set(o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t);
  if (tpsActive() && myModel) { myModel.muzzle(tmpV); myModel.fire(); } else view.muzzle.getWorldPosition(tmpV);
  if (w.pellets) {
    // Fusil à pompe : on dessine quelques plombs (les dégâts sont calculés par le serveur).
    for (let i = 0; i < 6; i++) {
      const pd = dirFromAngles(aim.yaw + gauss() * w.pelletSpread * 1.3, aim.pitch + gauss() * w.pelletSpread * 1.3);
      const pt = Math.min(raycastBoxes(o, pd, map.boxes, w.range), rayGround(o, pd), w.range);
      const pe = new THREE.Vector3(o[0] + pd[0] * pt, o[1] + pd[1] * pt, o[2] + pd[2] * pt);
      fx.tracer(tmpV, pe, '#ffcf7a');
      if (pt < w.range) fx.impact(pe);
    }
  } else if (!w.rocket) {
    fx.tracer(tmpV, end, me.weapon === 'sniper' ? '#9fd8ff' : '#ffe08a');
    if (!hitPlayer && t < w.range) fx.impact(end);
  }
  net.send({ t: 'shoot', w: me.weapon, o, d: d.map((v) => Math.round(v * 10000) / 10000), ct: Math.round(net.serverNow() - C.INTERP_DELAY) });
  sfx.shot(me.weapon, 0);
  view.fire();
  me.pitch = Math.min(1.5, me.pitch + w.kick);
  me.yaw += (Math.random() - 0.5) * w.kick * 0.6;
}

function startReload() {
  const w = WEAPONS[me.weapon];
  if (me.reloadUntil || me.ammo[me.weapon] >= w.mag) return;
  me.reloadUntil = performance.now() + w.reload * 1000;
  net.send({ t: 'reload' });
  sfx.reload();
}

function throwNade() {
  const now = performance.now();
  if (me.nades <= 0 || now - me.lastNade < 900) return;
  me.nades--;
  me.lastNade = now;
  const d = dirFromAngles(me.yaw, Math.min(1.4, me.pitch + 0.15));
  net.send({ t: 'nade', o: [me.x, me.y + me.eye, me.z], d: d.map((v) => Math.round(v * 10000) / 10000) });
  sfx.throwNade();
  view.fire();
}

function isLord() { return (game.l === myId || window.__lf?.fakeLord === true) && me.alive; }

function useStrike() {
  const now = performance.now();
  if (!isLord() || now < me.strikeReady) return;
  // Point visé : premier obstacle ou le sol, dans la limite de portée.
  const o = [me.x, me.y + me.eye, me.z];
  const d = dirFromAngles(me.yaw, me.pitch);
  let t = Math.min(raycastBoxes(o, d, map.boxes, C.STRIKE_RANGE), rayGround(o, d), C.STRIKE_RANGE);
  const x = o[0] + d[0] * t;
  const z = o[2] + d[2] * t;
  me.strikeReady = now + C.STRIKE_COOLDOWN * 1000;
  net.send({ t: 'power', p: 'strike', x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100 });
}

function useRadar() {
  const now = performance.now();
  if (!isLord() || now < me.radarReady) return;
  me.radarReady = now + C.RADAR_COOLDOWN * 1000;
  net.send({ t: 'power', p: 'radar' });
}

// Aide à la visée (tactile uniquement) : ralentit la visée et attire doucement vers l'ennemi proche du viseur.
function assistTarget() {
  const o = [me.x, me.y + me.eye, me.z];
  let best = null;
  let bestErr = me.aiming ? 0.14 : 0.09;
  for (const [id, r] of remotes) {
    if (!r.alive || isAlly(id)) continue;
    const dx = r.pos.x - o[0], dy = r.pos.y + 1.2 - o[1], dz = r.pos.z - o[2];
    const flat = Math.hypot(dx, dz);
    const dist = Math.hypot(flat, dy);
    if (dist > 70 || dist < 0.5) continue;
    const yaw = Math.atan2(-dx, -dz);
    const pitch = Math.atan2(dy, flat);
    let dyaw = yaw - me.yaw;
    while (dyaw > Math.PI) dyaw -= Math.PI * 2;
    while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    const err = Math.hypot(dyaw * Math.cos(me.pitch), pitch - me.pitch);
    if (err >= bestErr) continue;
    const dir = [dx / dist, dy / dist, dz / dist];
    if (raycastBoxes(o, dir, map.boxes, dist) < dist - 0.5) continue;
    bestErr = err;
    best = { yaw, pitch };
  }
  return best;
}

function setWeapon(id) {
  if (me.weapon === id || !me.owned.includes(id)) return;
  me.weapon = id;
  me.reloadUntil = 0;
  view.setWeapon(id);
  net.send({ t: 'weapon', w: id });
}

// ---------- Interpolation ----------
function lerpAngle(a, b, k) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
}

function updateRemotes(dt) {
  const renderT = net ? net.serverNow() - C.INTERP_DELAY : 0;
  for (const [id, r] of remotes) {
    const b = r.buf;
    if (!b.length) continue;
    let s;
    if (renderT <= b[0].t) s = b[0];
    else if (renderT >= b[b.length - 1].t) s = b[b.length - 1];
    else {
      for (let i = b.length - 2; i >= 0; i--) {
        if (b[i].t <= renderT) {
          const a = b[i];
          const c = b[i + 1];
          const k = (renderT - a.t) / (c.t - a.t || 1);
          s = { x: a.x + (c.x - a.x) * k, y: a.y + (c.y - a.y) * k, z: a.z + (c.z - a.z) * k, yaw: lerpAngle(a.yaw, c.yaw, k), pitch: a.pitch + (c.pitch - a.pitch) * k };
          break;
        }
      }
    }
    r.lastPos.copy(r.pos);
    r.pos.set(s.x, s.y, s.z);
    const speed = dt > 0 ? Math.hypot(r.pos.x - r.lastPos.x, r.pos.z - r.lastPos.z) / dt : 0;
    // Bruits de pas des autres joueurs (gauche/droite selon leur position).
    if (r.alive && !r.driving && speed > 2.5 && speed < 15) {
      r.stepAcc = (r.stepAcc ?? 0) + dt * speed;
      if (r.stepAcc > 2.3) {
        r.stepAcc = 0;
        const dx = r.pos.x - me.x, dz = r.pos.z - me.z;
        const d = Math.hypot(dx, dz) || 1;
        if (d < 30) sfx.step(d, (dx * Math.cos(me.yaw) - dz * Math.sin(me.yaw)) / d);
      }
    }
    const g = r.model.group;
    g.position.copy(r.pos);
    g.rotation.y = s.yaw;
    // v1.2 : pilote assis sur son quad.
    const qv = r.alive ? vehicles.ofDriver(id) : null;
    if (qv) { g.position.copy(qv.pos); g.rotation.y = qv.yaw; }
    if (r.model.setDriving && r.driving !== !!qv) { r.driving = !!qv; r.model.setDriving(r.driving); }
    if (r.alive) {
      // Vitesse dans le repère du soldat : avant/arrière et pas chassés.
      const vx = dt > 0 ? (r.pos.x - r.lastPos.x) / dt : 0, vz = dt > 0 ? (r.pos.z - r.lastPos.z) / dt : 0;
      const fwd = -vx * Math.sin(s.yaw) - vz * Math.cos(s.yaw);
      const side = vx * Math.cos(s.yaw) - vz * Math.sin(s.yaw);
      r.fwd = (r.fwd ?? 0) + (fwd - (r.fwd ?? 0)) * Math.min(1, dt * 10);
      r.side = (r.side ?? 0) + (side - (r.side ?? 0)) * Math.min(1, dt * 10);
      r.model.animate(dt, Math.min(speed, 10), s.pitch, r.crouch ?? 0, r.fwd, r.side);
    }
    else r.model.animateDead(dt);
    const isLord = game.l === id && r.alive;
    r.model.crown.visible = isLord;
    const dist = Math.hypot(r.pos.x - me.x, r.pos.z - me.z);
    if (isLord) {
      r.model.crown.rotation.y += dt * 2;
      r.model.crown.scale.setScalar(Math.max(1, dist / 14));
      r.model.crown.position.y = 2.6 + Math.max(0, dist / 14 - 1) * 0.3;
    }
    if (r.downed) {
      // Nom + état « à terre » (et progression de la réanimation).
      const txt = `${r.name} · ${r.rev ? `⛑ ${Math.floor(r.rev / 10) * 10}%` : '🩸 À TERRE'}`;
      if (r.labelTxt !== txt) { r.labelTxt = txt; r.model.setName(txt); r.ally = undefined; setAllyLabel(r, isAlly(id)); }
    } else if (r.labelTxt) { r.labelTxt = null; r.model.setName(r.name); r.ally = undefined; setAllyLabel(r, isAlly(id)); }
    r.model.label.visible = r.alive && (r.ally ? dist < 150 : dist < 45);
    if (r.ally) { const k = Math.max(1, dist / 20); r.model.label.scale.set(1.6 * k, 0.4 * k, 1); }
    const revealed = r.alive && !r.ally && performance.now() < me.radarUntil;
    if (revealed && !r.mark) {
      r.mark = new THREE.Mesh(RADAR_GEO, RADAR_MAT);
      r.mark.renderOrder = 998;
      r.mark.position.y = 2.3;
      r.model.group.add(r.mark);
    }
    if (r.mark) {
      r.mark.visible = revealed && !isLord;
      r.mark.rotation.y += dt * 3;
      r.mark.scale.setScalar(Math.max(1, dist / 14));
    }
  }
  const tNow = performance.now();
  marks = marks.filter((mk) => {
    if (mk.until > tNow) {
      mk.mesh.position.y += Math.sin(tNow / 200) * 0.004;
      mk.mesh.rotation.y += dt * 2;
      mk.mesh.scale.setScalar(Math.max(1, mk.mesh.position.distanceTo(camera.position) / 14));
      return true;
    }
    scene.remove(mk.mesh);
    return false;
  });
  for (const n of nadeMeshes.values()) {
    if (n.userData.target) n.position.lerp(n.userData.target, Math.min(1, dt * 20));
    n.rotation.x += dt * 8;
  }
  for (const rk of rocketMeshes.values()) {
    if (rk.userData.target) rk.position.lerp(rk.userData.target, Math.min(1, dt * 25));
    if (Math.random() < 0.5) fx.impact(rk.position.clone());
  }
}

// Zone de la Final Battle : mur bleu, prochain cercle au sol, alerte hors zone, butin animé.
function updateZone(dt) {
  const br = game.br;
  zoneWall.visible = !!br && playing;
  nextRing.visible = !!br && playing && !br[7];
  const warn = $('zone-warn');
  if (!br || !playing) { warn.classList.add('hidden'); return; }
  const [, x, z, r, tx, tz, tr] = br;
  zoneWall.position.x = x; zoneWall.position.z = z;
  zoneWall.scale.set(Math.max(0.1, r), 1, Math.max(0.1, r));
  zoneMat.opacity = 0.16 + Math.sin(performance.now() / 300) * 0.04;
  nextRing.position.x = tx; nextRing.position.z = tz;
  nextRing.scale.setScalar(Math.max(0.5, tr));
  const out = me.alive && Math.hypot(me.x - x, me.z - z) > r;
  warn.classList.toggle('hidden', !out);
  const tNow = performance.now() / 1000;
  for (const m of lootMeshes.values()) {
    m.userData.item.rotation.y += dt * 1.8;
    m.userData.item.position.y = 0.7 + Math.sin(tNow * 2 + m.userData.phase) * 0.12;
  }
}

// Spectateur : suit un survivant (clic / tap pour changer). Renvoie false s'il n'y a personne à suivre.
// ---------- v1.1 : vue à la 3ᵉ personne ----------
let thirdPerson = localStorage.getItem('dz_tps') === '1';
let myModel = null;
let myModelKey = '';
let tpsDist = 2.4;
const tpsEye = new THREE.Vector3();
const tpsWant = new THREE.Vector3();
const myLast = new THREE.Vector3();
const myVel = { fwd: 0, side: 0 };
// En visant, on repasse en vue FPS (précision, lunette du sniper).
function tpsActive() { return thirdPerson && playing && me.alive && !me.aiming; }
function setThirdPerson(on) {
  thirdPerson = on;
  localStorage.setItem('dz_tps', on ? '1' : '0');
  $('tps').checked = on;
  $('t-view')?.classList.toggle('on', on);
}
// Ramène `to` devant le premier obstacle rencontré depuis `from` (avec une petite marge). Résultat dans `out`.
function clipCamera(from, to, out, margin = 0.25) {
  const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-4) { out.copy(to); return len; }
  const o = [from.x, from.y, from.z], d = [dx / len, dy / len, dz / len];
  const t = Math.min(raycastBoxes(o, d, map.boxes, len), rayGround(o, d), len);
  const k = t >= len ? len : Math.max(0.2, t - margin);
  out.set(from.x + d[0] * k, from.y + d[1] * k, from.z + d[2] * k);
  return k;
}
function placeTpsCamera(dt) {
  const eyeH = me.downed ? C.DOWN_EYE : me.eye;
  tpsEye.set(me.x, me.y + eyeH, me.z);
  const d = dirFromAngles(me.yaw, me.pitch);
  const rx = Math.cos(me.yaw), rz = -Math.sin(me.yaw);
  // Par-dessus l'épaule droite : le réticule reste dégagé du soldat.
  tpsEye.x += rx * 0.45; tpsEye.z += rz * 0.45; tpsEye.y += 0.12;
  tpsWant.set(tpsEye.x - d[0] * 2.4, tpsEye.y - d[1] * 2.4 + 0.15, tpsEye.z - d[2] * 2.4);
  const k = clipCamera(tpsEye, tpsWant, tmpV, 0.3);
  // Rapprochement immédiat contre un mur, recul en douceur.
  tpsDist = k < tpsDist ? k : tpsDist + (k - tpsDist) * Math.min(1, dt * 4);
  const f = tpsDist / (tpsWant.distanceTo(tpsEye) || 1);
  camera.position.lerpVectors(tpsEye, tpsWant, f);
  camera.rotation.set(me.pitch, me.yaw, 0);
}
// Son propre soldat, visible seulement en 3ᵉ personne.
function updateMyModel(dt) {
  const driving = !!me.veh && me.alive && playing;
  const show = tpsActive() || driving;
  const info = roster.get(myId);
  const key = `${info?.color ?? colorOf(myId)}|${info?.skin ?? 0}`;
  if (show && (!myModel || myModelKey !== key)) {
    if (myModel) { scene.remove(myModel.group); myModel.dispose(); }
    myModel = createSoldier(info?.color ?? '#56606c', info?.skin ?? 0);
    myModel.setName(nameOf(myId));
    myModel.label.visible = false;
    myModelKey = key;
    scene.add(myModel.group);
    myLast.set(me.x, me.y, me.z);
  }
  if (!myModel) return;
  myModel.group.visible = show;
  if (!show) { myLast.set(me.x, me.y, me.z); return; }
  myModel.label.visible = false;
  myModel.setDriving?.(driving);
  if (driving) {
    myModel.group.position.set(me.veh.x, me.veh.y, me.veh.z);
    myModel.group.rotation.y = me.veh.yaw;
    myLast.set(me.x, me.y, me.z);
    myModel.animate(dt, 0, 0, 0, 0, 0);
    return;
  }
  myModel.group.position.set(me.x, me.y, me.z);
  myModel.group.rotation.y = me.yaw;
  const vx = dt > 0 ? (me.x - myLast.x) / dt : 0, vz = dt > 0 ? (me.z - myLast.z) / dt : 0;
  myLast.set(me.x, me.y, me.z);
  const fwd = -vx * Math.sin(me.yaw) - vz * Math.cos(me.yaw);
  const side = vx * Math.cos(me.yaw) - vz * Math.sin(me.yaw);
  myVel.fwd += (fwd - myVel.fwd) * Math.min(1, dt * 10);
  myVel.side += (side - myVel.side) * Math.min(1, dt * 10);
  myModel.setWeapon(Math.max(0, WEAPON_ORDER.indexOf(me.weapon)));
  myModel.setDowned(me.downed);
  myModel.animate(dt, Math.min(me.speed, 10), me.pitch, me.crouch, myVel.fwd, myVel.side);
}
// Visée en 3ᵉ personne : on vise le point sous le réticule (vu depuis la caméra), tir depuis les yeux.
function tpsAim() {
  const o = [camera.position.x, camera.position.y, camera.position.z];
  const d = dirFromAngles(me.yaw, me.pitch);
  let t = Math.min(raycastBoxes(o, d, map.boxes, 300), rayGround(o, d), 300);
  for (const [id, r] of remotes) {
    if (!r.alive || isAlly(id)) continue;
    const h = rayPlayer(o, d, r.pos.x, r.pos.y, r.pos.z, r.crouch ? C.CROUCH_DROP : 0);
    if (h && h.t < t) t = h.t;
  }
  const dx = o[0] + d[0] * t - me.x, dy = o[1] + d[1] * t - (me.y + me.eye), dz = o[2] + d[2] * t - me.z;
  const len = Math.hypot(dx, dy, dz) || 1;
  return { yaw: Math.atan2(-dx, -dz), pitch: Math.asin(Math.max(-1, Math.min(1, dy / len))) };
}

// ---------- v1.2 : conduite du quad ----------
function nearQuad() {
  if (!playing || !me.alive || me.veh || me.downed || game.ph !== 'play') return null;
  return vehicles.nearest(me.x, me.y, me.z, QUAD_ENTER_DIST);
}
function toggleVehicle() {
  const t = performance.now();
  if (!net || t - vehReqAt < 400) return;
  if (me.veh) { vehReqAt = t; net.send({ t: 'veh', a: 0 }); return; }
  const q = nearQuad();
  if (q) { vehReqAt = t; net.send({ t: 'veh', a: 1, id: q.id }); }
}
function drive(inp, dt) {
  const v = me.veh;
  me.aiming = false; me.crouch = 1; me.slideT = 0; me.mantle = null;
  const throttle = Math.max(-1, Math.min(1, inp.moveY));
  const steer = Math.max(-1, Math.min(1, -inp.moveX));
  const before = Math.abs(v.speed);
  if (stepQuad(v, map.boxes, dt, throttle, steer) && before > 5) {
    shake = Math.max(shake, Math.min(0.8, before / 20));
    sfx.tone(60, 0.18, 'sawtooth', 0.18);
  }
  me.x = v.x; me.y = v.y + QUAD_SEAT; me.z = v.z; me.vy = 0; me.onGround = true;
  me.speed = Math.abs(v.speed);
  // La caméra se replace derrière le quad quand on ne la bouge plus.
  if (inp.lookX || inp.lookY) vehLook = 0; else vehLook += dt;
  if (vehLook > 0.9 && Math.abs(v.speed) > 1) {
    const k = Math.min(1, dt * 2.4);
    me.yaw = lerpAngle(me.yaw, v.yaw, k);
    me.pitch += (-0.15 - me.pitch) * k;
  }
  if (inp.veh) toggleVehicle();
  if (inp.view) setThirdPerson(!thirdPerson);
  lastFired = inp.fire;
}
function placeDriveCamera(dt) {
  const v = me.veh;
  tpsEye.set(v.x, v.y + 1.75, v.z);
  const d = dirFromAngles(me.yaw, me.pitch);
  const dist = 4.6 + Math.min(1.6, Math.abs(v.speed) * 0.09);
  tpsWant.set(tpsEye.x - d[0] * dist, tpsEye.y - d[1] * dist + 0.5, tpsEye.z - d[2] * dist);
  const k = clipCamera(tpsEye, tpsWant, tmpV, 0.3);
  driveDist = k < driveDist ? k : driveDist + (k - driveDist) * Math.min(1, dt * 3);
  const f = driveDist / (tpsWant.distanceTo(tpsEye) || 1);
  camera.position.lerpVectors(tpsEye, tpsWant, f);
  camera.rotation.set(me.pitch - 0.05, me.yaw, 0);
}

// Killcam : on monte d'abord au-dessus de son corps, puis la caméra file se placer face au tueur
// (légèrement de trois quarts, à hauteur d'épaule) et tourne lentement autour de lui.
const kcTarget = new THREE.Vector3();
const kcLook = new THREE.Vector3();
function updateKillcam(dt, k) {
  killcam.t += dt;
  const t = killcam.t;
  if (t > KILLCAM_TIME - 0.05) { hud.hideKillcam(); deathCam = 1; }
  killcam.orbit += dt * 0.22;
  const yaw = k.model.group.rotation.y;
  const a = yaw + 0.55 + killcam.orbit;
  // Devant le tueur = direction de son regard (-sin, -cos).
  kcTarget.set(k.pos.x - Math.sin(a) * 2.5, k.pos.y + 1.72, k.pos.z - Math.cos(a) * 2.5);
  kcLook.set(k.pos.x, k.pos.y + 1.42, k.pos.z);
  const rise = Math.min(1, t / 0.5);
  const fly = Math.max(0, Math.min(1, (t - 0.45) / 0.9));
  const e = fly * fly * (3 - 2 * fly);
  tmpV.set(me.x, me.y + C.EYE_HEIGHT + rise * 1.6, me.z);
  // Le point de vue final ne doit pas être derrière un mur : on le rapproche du tueur si besoin.
  clipCamera(kcLook, kcTarget, kcTarget);
  camera.position.lerpVectors(tmpV, kcTarget, e);
  // Pendant le vol, une petite parabole pour ne pas traverser le décor bas.
  camera.position.y += Math.sin(e * Math.PI) * 1.2;
  camera.lookAt(kcLook);
  me.yaw = camera.rotation.y;
  me.pitch = camera.rotation.x;
}

function spectate(inp, dt) {
  let alive = [...remotes.entries()].filter(([, r]) => r.alive);
  if (!alive.length) return false;
  // En escouade, on regarde d'abord ses coéquipiers encore en vie.
  const mates = alive.filter(([id]) => isAlly(id));
  if (mates.length) alive = mates;
  if (inp.firePressed || specTarget == null || !remotes.get(specTarget)?.alive) {
    const ids = alive.map(([id]) => id);
    const pref = specTarget == null && killerId != null && ids.includes(killerId) ? killerId : null;
    const i = ids.indexOf(specTarget);
    specTarget = pref ?? ids[(i + 1) % ids.length];
    hud.feed(`👁 Tu regardes ${feedName(specTarget)}`);
  }
  const r = remotes.get(specTarget);
  const yaw = r.model.group.rotation.y;
  tmpV.set(r.pos.x + Math.sin(yaw) * 4.2, r.pos.y + 2.6, r.pos.z + Math.cos(yaw) * 4.2);
  camera.position.lerp(tmpV, Math.min(1, dt * 6));
  camera.lookAt(r.pos.x, r.pos.y + 1.4, r.pos.z);
  return true;
}

// ---------- Boucle principale ----------
let last = performance.now();
let fpsAcc = 0;
let fpsN = 0;

function update(dt) {
  const inp = input.poll();
  const w = WEAPONS[me.weapon];
  const now = performance.now();

  // Regard
  const zoomK = me.aiming ? w.zoomSens : 1;
  const assist = isTouch && playing && me.alive ? assistTarget() : null;
  const friction = assist ? 0.55 : 1;
  me.yaw -= inp.lookX * 0.0022 * settings.sens * zoomK * friction;
  me.pitch -= inp.lookY * 0.0022 * settings.sens * zoomK * friction;
  if (assist && (inp.touchLook || inp.moving || inp.fire)) {
    const k = Math.min(1, dt * 2.2);
    me.yaw = lerpAngle(me.yaw, assist.yaw, k * 0.6);
    me.pitch += (assist.pitch - me.pitch) * k * 0.6;
  }
  me.pitch = Math.max(-1.5, Math.min(1.5, me.pitch));

  // Messages rapides (même mort)
  if (playing) {
    if (inp.chat) setChat(!chatOpen);
    if (chatOpen && inp.weapon >= 0) { say(inp.weapon); inp.weapon = -1; }
    if (inp.mark) placeMark();
  }

  if (playing && me.alive && game.ph === 'play' && me.veh) {
    drive(inp, dt);
  } else if (playing && me.alive && game.ph === 'play') {
    if (inp.veh) toggleVehicle();
    // Déplacement (prédiction locale, même physique que le serveur)
    let f = inp.moveY;
    let s = inp.moveX;
    const len = Math.hypot(f, s);
    if (len > 1) { f /= len; s /= len; }
    me.aiming = inp.aim && !me.reloadUntil && !me.downed;
    const sprint = inp.sprint && f > 0.3 && !me.aiming && !inp.fire && !me.downed && !inp.crouch;
    const fx_ = -Math.sin(me.yaw), fz_ = -Math.cos(me.yaw);
    const rx = Math.cos(me.yaw), rz = -Math.sin(me.yaw);
    // v0.8 : glissade = s'accroupir en plein sprint (élan qui retombe, hitbox basse).
    if (inp.crouchPressed && !me.downed && me.onGround && (sprint || (inp.sprint && f > 0.3)) && now >= me.slideReady) {
      me.slideT = C.SLIDE_TIME;
      me.slideDir = [fx_, fz_];
      me.slideReady = now + (C.SLIDE_TIME + C.SLIDE_COOLDOWN) * 1000;
      sfx.slide?.();
      if (input.touchCrouch) { input.touchCrouch = false; $('t-crouch').classList.remove('on'); }
    }
    if (me.downed || (inp.jump && me.slideT > 0)) me.slideT = 0; // sauter coupe la glissade (et garde l'élan)
    me.crouch = me.slideT > 0 ? 2 : inp.crouch && !me.downed ? 1 : 0;
    let speed = me.downed ? C.DOWN_SPEED : me.crouch ? C.CROUCH_SPEED : sprint ? C.SPRINT_SPEED : C.WALK_SPEED;
    if (me.aiming) speed *= 0.55;
    let mx = (fx_ * f + rx * s) * speed;
    let mz = (fz_ * f + rz * s) * speed;
    if (me.slideT > 0) {
      const k = me.slideT / C.SLIDE_TIME;
      const v = C.CROUCH_SPEED + (C.SLIDE_SPEED - C.CROUCH_SPEED) * k * k;
      mx = me.slideDir[0] * v + rx * s * 1.5;
      mz = me.slideDir[1] * v + rz * s * 1.5;
      me.slideT -= dt;
    }
    const eyeT = me.downed ? C.DOWN_EYE : me.crouch === 2 ? C.CROUCH_EYE - 0.12 : me.crouch ? C.CROUCH_EYE : C.EYE_HEIGHT;
    me.eye += (eyeT - me.eye) * Math.min(1, dt * 12);
    const px = me.x, pz = me.z;
    // v0.9 : escalade (saut + avancer face à un rebord).
    if (!me.mantle && inp.jump && f > 0.3 && !me.downed && me.crouch !== 2) {
      const ledge = findLedge(map.boxes, me, me.yaw, C.MANTLE_HEIGHT, C.STEP_HEIGHT);
      if (ledge && (me.onGround || me.vy < 4)) {
        me.mantle = { t: 0, x0: me.x, y0: me.y, z0: me.z, ...ledge };
        me.slideT = 0;
        sfx.step(0, 0, true);
      }
    }
    if (me.mantle) {
      const M = me.mantle;
      M.t += dt / C.MANTLE_TIME;
      const k = Math.min(1, M.t);
      // D'abord on monte, puis on bascule par-dessus le rebord.
      const up = Math.min(1, k / 0.65);
      const fwdK = Math.max(0, (k - 0.45) / 0.55);
      me.y = M.y0 + (M.y - M.y0) * (1 - (1 - up) * (1 - up));
      me.x = M.x0 + (M.x - M.x0) * fwdK;
      me.z = M.z0 + (M.z - M.z0) * fwdK;
      me.vy = 0;
      if (k >= 1) { me.mantle = null; me.onGround = true; sfx.step(0, 0, true); }
    } else stepPhysics(me, map.boxes, dt, mx, mz, inp.jump && !me.downed && me.crouch !== 1);
    me.speed = Math.hypot(me.x - px, me.z - pz) / dt;
    if (me.onGround && me.speed > 2.5) {
      me.stepAcc = (me.stepAcc ?? 0) + dt * me.speed;
      if (me.stepAcc > 2.4) { me.stepAcc = 0; sfx.step(0, 0, true); }
    }

    // Armes (impossible à terre)
    if (me.downed) { lastFired = inp.fire; } else {
    if (inp.weapon >= 0 && inp.weapon < WEAPON_ORDER.length) setWeapon(WEAPON_ORDER[inp.weapon]);
    if (inp.swap) {
      const own = WEAPON_ORDER.filter((w) => me.owned.includes(w));
      setWeapon(own[(own.indexOf(me.weapon) + 1) % own.length]);
    }
    if (inp.reload) startReload();
    if (inp.nade) throwNade();
    if (inp.strike) useStrike();
    if (inp.radar) useRadar();
    if (inp.view) setThirdPerson(!thirdPerson);
    if (me.reloadUntil && now >= me.reloadUntil) { me.ammo[me.weapon] = w.mag; me.reloadUntil = 0; }
    const wantFire = w.auto ? inp.fire : (inp.firePressed || (inp.fire && !lastFired));
    lastFired = inp.fire;
    if (wantFire && !me.reloadUntil) {
      if (me.ammo[me.weapon] > 0) {
        if (now - me.lastShot >= 60000 / w.rpm) shoot();
      } else if (inp.firePressed || !w.auto) { sfx.empty(); startReload(); }
      else startReload();
    }
    }
  } else {
    me.aiming = false;
    me.speed = 0;
    me.crouch = 0;
    me.slideT = 0;
    me.mantle = null;
    me.eye = C.EYE_HEIGHT;
  }

  // Caméra
  const WEAPON = WEAPONS[me.weapon];
  if (me.veh && me.alive && playing) {
    placeDriveCamera(dt);
  } else if (tpsActive()) {
    placeTpsCamera(dt);
  } else if (me.alive || !playing) {
    camera.position.set(me.x, me.y + (me.downed && playing ? C.DOWN_EYE : playing ? me.eye : C.EYE_HEIGHT), me.z);
    camera.rotation.set(me.pitch, me.yaw, 0);
  } else if (killcam && killcam.t < KILLCAM_TIME && killerId != null && remotes.get(killerId)) {
    updateKillcam(dt, remotes.get(killerId));
  } else if (isBR() && (spectating || deathCam >= 1) && spectate(inp, dt)) {
    // Spectateur (Battle Royale) : caméra derrière un survivant.
  } else {
    // Caméra de mort : on prend de la hauteur et on regarde son tueur.
    deathCam = Math.min(1, deathCam + dt * 0.8);
    camera.position.set(me.x, me.y + C.EYE_HEIGHT * (1 - deathCam * 0.6) + deathCam * 4, me.z);
    const k = killerId != null ? remotes.get(killerId) : null;
    if (k) {
      tmpV.copy(k.pos).add(new THREE.Vector3(0, 1.2, 0));
      const dx = tmpV.x - camera.position.x, dy = tmpV.y - camera.position.y, dz = tmpV.z - camera.position.z;
      const ty = Math.atan2(-dx, -dz);
      const tp = Math.atan2(dy, Math.hypot(dx, dz));
      me.yaw = lerpAngle(me.yaw, ty, Math.min(1, dt * 3));
      me.pitch += (tp - me.pitch) * Math.min(1, dt * 3);
    }
    camera.rotation.set(me.pitch, me.yaw, 0);
  }
  if (playing && me.crouch === 2) camera.rotation.z = 0.06; // léger roulis pendant la glissade
  if (shake > 0) {
    camera.rotation.x += (Math.random() - 0.5) * shake * 0.05;
    camera.rotation.y += (Math.random() - 0.5) * shake * 0.05;
    shake = Math.max(0, shake - dt * 2.5);
  }
  const targetFov = me.aiming ? WEAPON.zoomFov * (settings.fov / 75) : settings.fov + (me.veh ? Math.abs(me.veh.speed) / QUAD_MAX_SPEED * 12 : 0);
  camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 14);
  camera.updateProjectionMatrix();
  const scoped = me.aiming && me.weapon === 'sniper' && camera.fov < 35;
  view.group.visible = me.alive && !scoped && !me.downed && !tpsActive() && !me.veh;
  updateMyModel(dt);
  view.update(dt, { speed: me.speed, aiming: me.aiming, onGround: me.onGround, reloading: !!me.reloadUntil || !!me.mantle });

  // Envoi de l'état
  if (playing && net && me.alive) {
    sendAcc += dt;
    if (sendAcc >= 1 / C.STATE_RATE) {
      sendAcc = 0;
      const r2 = (v) => Math.round(v * 100) / 100;
      const st = { t: 'state', c: me.crouch, x: r2(me.x), y: r2(me.y), z: r2(me.z), yaw: Math.round(me.yaw * 1000) / 1000, pitch: Math.round(me.pitch * 1000) / 1000 };
      if (me.veh) Object.assign(st, { x: r2(me.veh.x), y: r2(me.veh.y), z: r2(me.veh.z), vy: Math.round(me.veh.yaw * 1000) / 1000, sp: r2(me.veh.speed), st: r2(me.veh.steer) });
      net.send(st);
    }
  }

  vehicles.update(dt, net ? net.serverNow() - C.INTERP_DELAY : 0, me.veh, fx);
  updateRemotes(dt);
  updateVehicleUi();
  world.update(dt, game, colorOf, camera);
  updateZone(dt);
  if (playing) {
    const brHeat = game.br ? Math.max(game.br[7] ? 0.7 : 0, game.br[0] <= 3 ? 1 : 0, game.br[3] < 20 ? 0.8 : 0) : 0;
    sfx.music?.setIntensity(Math.max(brHeat, game.ct ? 1 : 0, isLord() ? 0.8 : 0, game.cp * 0.7, me.alive && me.hp < 35 ? 0.6 : 0));
  }
  fx.update(dt);
  if (playing) {
    hud.update(dt, {
      me, game, roster, myId, winTribute, weapon: WEAPON,
      reloading: !!me.reloadUntil, scoped, spread: currentSpread(),
      showScore: inp.score, ping: Math.round(net?.rtt ?? 0),
      nades: me.nades, lord: isLord(),
      teamMode: teamMode(), myTeam, teamNames: isSquads() ? C.SQUAD_NAMES : C.TEAM_NAMES, br: game.br, duel: mode === 'duel',
      strikeIn: Math.max(0, Math.ceil((me.strikeReady - now) / 1000)),
      radarIn: Math.max(0, Math.ceil((me.radarReady - now) / 1000)),
    });
    mapAcc += dt;
    if (mapAcc >= 1 / 20) {
      mapAcc = 0;
      strikes = strikes.filter((st) => st.until > now);
      const radarOn = now < me.radarUntil;
      const enemies = [];
      const allies = [];
      for (const [id, r] of remotes) {
        if (!r.alive) continue;
        const lord = game.l === id;
        if (r.ally) { allies.push({ x: r.pos.x, z: r.pos.z, lord, color: colorOf(id) }); continue; }
        if (lord || radarOn || now - (r.lastShotAt ?? -1e9) < 1800) enemies.push({ x: r.pos.x, z: r.pos.z, lord });
      }
      minimap.draw({
        me, game, enemies, allies, strikes, marks,
        zone: game.br ? { x: game.br[1], z: game.br[2], r: game.br[3], tx: game.br[4], tz: game.br[5], tr: game.br[6] } : null,
        loot: game.br ? [...lootMeshes.values()].filter((l) => Math.hypot(l.position.x - me.x, l.position.z - me.z) < 35).map((l) => ({ x: l.position.x, z: l.position.z })) : null,
        capColor: game.c ? colorOf(game.c) : null,
        meColor: colorOf(myId),
        quads: [...vehicles.map.values()].filter((q) => q.alive && q.driver === -1).map((q) => ({ x: q.pos.x, z: q.pos.z })),
      });
    }
  }
}

// v1.2 : invite « monter / descendre » et bruit de moteur (le sien ou celui du quad le plus proche).
function updateVehicleUi() {
  const near = nearQuad();
  const txt = !playing || !me.alive ? '' : me.veh ? (isTouch ? '' : '[E] Descendre du quad') : near ? (isTouch ? '' : '[E] Monter sur le quad') : '';
  if (txt !== vehPromptTxt) {
    vehPromptTxt = txt;
    $('veh-prompt').textContent = txt;
    $('veh-prompt').classList.toggle('hidden', !txt);
  }
  const btn = $('t-veh');
  if (btn) {
    const show = playing && me.alive && (!!me.veh || !!near);
    btn.classList.toggle('hidden', !show);
    btn.classList.toggle('on', !!me.veh);
  }
  let level = 0, rpm = 0;
  if (me.veh && me.alive) { level = 1; rpm = Math.min(1, Math.abs(me.veh.speed) / QUAD_MAX_SPEED); }
  else if (playing) {
    for (const q of vehicles.map.values()) {
      if (!q.alive || q.driver === -1) continue;
      const d = Math.hypot(q.pos.x - me.x, q.pos.z - me.z);
      const l = Math.max(0, 1 - d / 35) * 0.7;
      if (l > level) { level = l; rpm = Math.min(1, Math.abs(q.speed) / QUAD_MAX_SPEED); }
    }
  }
  sfx.engine(level, rpm);
}

// v0.9 : chiffres de dégâts flottants au-dessus de la cible touchée.
const dmgNums = [];
const projV = new THREE.Vector3();
function damageNumber(pos, dmg, head, kill) {
  const el = document.createElement('div');
  el.className = `dmgnum${head ? ' head' : ''}${kill ? ' kill' : ''}`;
  el.textContent = kill ? `${dmg} ✖` : String(dmg);
  $('hud').appendChild(el);
  dmgNums.push({ el, x: pos.x + (Math.random() - 0.5) * 0.5, y: pos.y + 1.9, z: pos.z, t: 0 });
  if (dmgNums.length > 14) dmgNums.shift().el.remove();
}
function updateDamageNumbers(dt) {
  for (let i = dmgNums.length - 1; i >= 0; i--) {
    const d = dmgNums[i];
    d.t += dt;
    if (d.t > 0.9) { d.el.remove(); dmgNums.splice(i, 1); continue; }
    projV.set(d.x, d.y + d.t * 0.8, d.z).project(camera);
    const vis = projV.z < 1;
    d.el.style.opacity = vis ? String(Math.min(1, (0.9 - d.t) * 3)) : '0';
    d.el.style.transform = `translate(${(projV.x * 0.5 + 0.5) * innerWidth}px, ${(-projV.y * 0.5 + 0.5) * innerHeight}px) translate(-50%, -50%) scale(${1 + Math.max(0, 0.15 - d.t) * 3})`;
  }
}

function frame(t) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (t - last) / 1000);
  last = t;
  update(dt);
  updateDamageNumbers(dt);
  gfx.render(dt);
  fpsAcc += dt; fpsN++;
  if (fpsAcc >= 1) {
    $('fps').textContent = `${fpsN} FPS`;
    fpsAcc = 0; fpsN = 0;
  }
}

// Vue d'ambiance derrière le menu : la caméra tourne autour de la forteresse.
let menuAngle = 0;
let menuCamOn = false;
// v0.8 : vitrine 3D — ton soldat (skin choisi) posé dans le décor, la caméra le cadre à gauche du menu.
function findShowcaseSpot() {
  for (let r = 9; r <= 33; r += 3) {
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2 + 0.4;
      const sx = Math.sin(a) * r, sz = Math.cos(a) * r;
      const sy = surfaceHeight(map.boxes, sx, sz);
      if (sy > 0.05 || collidesAny(map.boxes, sx, sy, sz)) continue;
      // Caméra un peu plus loin du centre, qui regarde le soldat (et la forteresse derrière lui).
      const ca = a + 0.25;
      const cx = sx + Math.sin(ca) * 3.6, cz = sz + Math.cos(ca) * 3.6;
      if (collidesAny(map.boxes, cx, 0, cz) || surfaceHeight(map.boxes, cx, cz) > 0.05) continue;
      const o = [cx, 1.55, cz];
      const dx = sx - cx, dy = 1.1 - 1.55, dz = sz - cz;
      const len = Math.hypot(dx, dy, dz);
      if (raycastBoxes(o, [dx / len, dy / len, dz / len], map.boxes, len) < len - 0.3) continue;
      return { x: sx, z: sz, cx, cz, yaw: Math.atan2(-(cx - sx), -(cz - sz)) };
    }
  }
  return null;
}
function refreshShowcase() {
  if (playing || joining) return;
  const name = account?.name ?? ($('name').value || 'Soldat');
  const key = `${skin}|${name}|${map.id}`;
  if (showcase.key === key && showcase.model) return;
  showcase.key = key;
  if (showcase.model) { scene.remove(showcase.model.group); showcase.model.dispose(); showcase.model = null; }
  if (showcase.mapId !== map.id) { showcase.spot = findShowcaseSpot(); showcase.mapId = map.id; }
  if (!showcase.spot) return;
  const m = createSoldier('#c9a13b', skin);
  m.setName(name);
  m.group.position.set(showcase.spot.x, 0, showcase.spot.z);
  m.group.rotation.y = showcase.spot.yaw - 0.45;
  scene.add(m.group);
  showcase.model = m;
}
function hideShowcase() {
  if (!showcase.model) return;
  scene.remove(showcase.model.group);
  showcase.model.dispose();
  showcase.model = null;
  showcase.key = '';
}
let menuLast = 0;
const menuCam = (now = performance.now()) => {
  if (playing || joining) { menuCamOn = false; hideShowcase(); return; }
  menuCamOn = true;
  const dt = Math.min(0.05, (now - (menuLast || now)) / 1000);
  menuLast = now;
  if (window.__lf?.hold) { requestAnimationFrame(menuCam); return; }
  refreshShowcase();
  const sp = showcase.spot;
  if (sp && showcase.model) {
    showcase.t += dt;
    // Change d'arme de temps en temps pour montrer l'arsenal.
    const w = Math.floor(showcase.t / 4) % 5;
    if (w !== showcase.w) { showcase.w = w; showcase.model.setWeapon(w); }
    showcase.model.animate(dt, 0, Math.sin(showcase.t * 0.5) * 0.08);
    const wide = innerWidth > 760;
    me.x = sp.cx; me.z = sp.cz; me.y = 1.55 - C.EYE_HEIGHT;
    const toS = Math.atan2(-(sp.x - sp.cx), -(sp.z - sp.cz));
    me.yaw = toS - (wide ? 0.42 : 0) + Math.sin(showcase.t * 0.25) * 0.03;
    me.pitch = -0.1 + Math.sin(showcase.t * 0.33) * 0.01;
  } else {
    menuAngle += 0.0015;
    me.x = Math.sin(menuAngle) * 38;
    me.z = Math.cos(menuAngle) * 38;
    me.y = 10;
    me.yaw = menuAngle;
    me.pitch = -0.28;
  }
  requestAnimationFrame(menuCam);
};
menuCam();
resize();
if (params.has('debug')) window.__lf = { lootMeshes, get game() { return game; }, get killcam() { return killcam; }, loadMap, mapRef: () => map, profile, roster, me, remotes, camera, scene, createSoldier, makeCrown, fx, hud, hold: false, fakeLord: false, get net() { return net; }, rocketMeshes, damageNumber, vehicles };
requestAnimationFrame(frame);
// Fin de l'écran de démarrage, une fois la première image affichée.
bootStep('Prêt !');
requestAnimationFrame(() => requestAnimationFrame(() => {
  const b = $('boot');
  if (!b) return;
  b.classList.add('ready');
  setTimeout(() => b.classList.add('fade'), 250);
  setTimeout(() => b.remove(), 750);
}));
