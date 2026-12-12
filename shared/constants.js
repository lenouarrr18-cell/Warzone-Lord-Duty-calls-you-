// Constantes partagées client / serveur.
export const MAP_SEED = 1337;
export const TICK_RATE = 30;            // ticks serveur par seconde
export const STATE_RATE = 30;           // envois d'état client par seconde
export const INTERP_DELAY = 100;        // ms de retard d'interpolation des autres joueurs
export const MAX_REWIND_MS = 300;       // compensation de lag maximale

export const PLAYER_RADIUS = 0.4;
export const PLAYER_HEIGHT = 1.8;
export const EYE_HEIGHT = 1.6;
export const STEP_HEIGHT = 0.55;
export const WALK_SPEED = 6;
export const SPRINT_SPEED = 9;
export const JUMP_VELOCITY = 7.5;
export const GRAVITY = 22;

export const MAX_HP = 100;
export const RESPAWN_TIME = 3;          // s
export const SPAWN_PROTECTION = 1.5;    // s

// La Seigneurie
export const CAPTURE_RADIUS = 6.5;
export const CAPTURE_TIME = 5;          // s pour prendre le trône
export const TRIBUTE_IN_ZONE = 2;       // tribut / s quand le Seigneur est sur son trône
export const TRIBUTE_OUT_ZONE = 1;      // tribut / s ailleurs
export const KILL_TRIBUTE = 5;
export const REGICIDE_BONUS = 15;
export const WIN_TRIBUTE = 150;
export const ROUND_END_DELAY = 8;       // s

export const MAX_HUMANS_PER_ROOM = 16;
export const BOT_FILL = 6;              // combattants minimum (complété par des bots)
export const BOT_DAMAGE_MULT = 0.5;
export const BOT_MAX_RANGE = 65;

// Modes de jeu
export const MODES = ['coop', 'teams', 'ffa', 'br', 'brsquad', 'duel'];
export const BR_MODES = ['br', 'brsquad'];
export const TEAM_NAMES = ['Or', 'Sang'];
export const TEAM_COLORS = ['#f5c542', '#e74c3c'];
export const WIN_TRIBUTE_TEAM = 300;

// Messages rapides
export const QUICK_CHAT = ['Au trône !', 'Besoin d\'aide !', 'Ennemi repéré !', 'Je te couvre', 'Repliez-vous !', 'Bien joué !'];

// Grenades
export const NADE_COUNT = 2;
export const NADE_SPEED = 19;
export const NADE_GRAVITY = 20;
export const NADE_FUSE = 2.2;           // s
export const NADE_RADIUS = 6.5;
export const NADE_DAMAGE = 120;

// Pouvoirs du Seigneur
export const STRIKE_COOLDOWN = 25;      // s
export const STRIKE_DELAY = 1.6;        // s avant le premier obus
export const STRIKE_SHELLS = 4;
export const STRIKE_SPREAD = 4.5;
export const STRIKE_RADIUS = 5.5;
export const STRIKE_DAMAGE = 95;
export const STRIKE_RANGE = 90;
export const RADAR_COOLDOWN = 20;
export const RADAR_DURATION = 6;

// v0.4
export const GAME_TITLE = 'Dekizone: The Final Battle';
export const GAME_AUTHOR = 'lenouarrr18-cell';
export const SKINS = [
  { name: 'Standard', icon: '🪖', lvl: 1 },
  { name: 'Béret', icon: '🎖️', lvl: 2 },
  { name: 'Cagoule', icon: '🥷', lvl: 4 },
  { name: 'Plumet', icon: '🪶', lvl: 6 },
  { name: 'Cape', icon: '🦸', lvl: 10 },
  { name: 'Crâne', icon: '💀', lvl: 15 },
  { name: 'Épaulettes d\'or', icon: '⚜️', lvl: 20 },
  { name: 'Armure royale', icon: '👑', lvl: 30 },
];
export const SKIN_COUNT = SKINS.length;

// v0.6 — Battle Royale « The Final Battle »
export const BR_FILL = 10;              // combattants minimum (complété par des bots)
export const BR_JOIN_WINDOW = 15;       // s après le début d'une manche pendant lesquelles on peut encore entrer
export const BR_START_RADIUS = 100;     // la zone couvre toute la carte au départ
// Phases de la zone : attente (s), durée du rétrécissement (s), rayon visé (m), dégâts/s hors zone.
export const BR_PHASES = [
  { wait: 25, shrink: 20, r: 56, dps: 3 },
  { wait: 15, shrink: 15, r: 32, dps: 6 },
  { wait: 12, shrink: 12, r: 16, dps: 10 },
  { wait: 8, shrink: 10, r: 7, dps: 15 },
  { wait: 6, shrink: 12, r: 0, dps: 25 },
];
export const LOOT_COUNT = 48;
export const LOOT_KINDS = ['rifle', 'sniper', 'smg', 'shotgun', 'rocket', 'med', 'nade', 'armor'];
export const MED_HEAL = 50;
export const NADE_MAX = 4;

// v0.7 — Escouades, armure, salons privés, duel classé
export const ARMOR_MAX = 100;
export const ARMOR_PICK = 50;           // armure par gilet ramassé
export const ARMOR_ABSORB = 0.66;       // part des dégâts encaissée par l'armure
export const SQUAD_NAMES = ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Écho'];
export const SQUAD_COLORS = ['#3fd0ff', '#ff9f1a', '#b56cff', '#5be36b', '#ff5c8a'];
export const SQUAD_SIZES = [2, 3, 4];
export const squadCount = (size) => (size === 2 ? 5 : size === 3 ? 4 : 3);
export const DOWN_BLEED = 4;            // PV perdus par seconde à terre (100 PV → 25 s)
export const REVIVE_TIME = 4;           // s à côté d'un coéquipier à terre pour le relever
export const REVIVE_RADIUS = 1.9;
export const REVIVE_HP = 30;
export const DOWN_SPEED = 1.6;
export const DOWN_EYE = 0.7;
export const WIN_TRIBUTE_DUEL = 100;
export const DUEL_MAX_HUMANS = 4;
export const ROCKET_SPEED = 42;
export const ROCKET_RADIUS = 4.5;
export const ROCKET_DAMAGE = 115;

// v1.2 — véhicules (le reste dans shared/vehicle.js)
export const QUAD_GUN_MULT = 0.7;      // les balles abîment moins un quad qu'un soldat
// Réglages des salons privés : nombre de bots (index 0..3).
export const BOT_LEVELS = ['Aucun', 'Peu', 'Normal', 'Beaucoup'];
export const BOT_SCALE = [0, 0.5, 1, 1.5];

// v0.8 — difficulté des bots. « Difficile » correspond à l'ancien comportement (v0.7).
// spread : multiplicateur de dispersion ; react : multiplicateur du temps de réaction ;
// turn : vitesse de visée ; dmg : multiplicateur de dégâts ; burst : part du temps passée à tirer.
export const BOT_DIFFS = ['Facile', 'Normal', 'Difficile'];
export const BOT_DIFF = [
  { spread: 2.6, react: 2.0, turn: 0.5, dmg: 0.28, burst: 0.45 },
  { spread: 1.7, react: 1.45, turn: 0.7, dmg: 0.38, burst: 0.65 },
  { spread: 1.0, react: 1.0, turn: 1.0, dmg: 0.5, burst: 1.0 },
];
export const BOT_DIFF_PUBLIC = 1; // salons publics : Normal + aide adaptative
// Aide adaptative : chaque mort d'humain tué par un bot l'augmente, chaque bot tué la réduit.
export const ASSIST_PER_DEATH = 0.18;
export const ASSIST_PER_KILL = 0.06;
export const ASSIST_DECAY = 0.004; // par seconde
export const ASSIST_MAX = 1;

// v0.8 — s'accroupir (C / ⤓) et glissade (accroupi en sprintant).
export const CROUCH_SPEED = 3.4;
export const CROUCH_EYE = 1.12;
export const CROUCH_DROP = 0.48;      // la hitbox (tête + corps) descend d'autant
export const SLIDE_SPEED = 11;
export const SLIDE_TIME = 0.8;        // s
export const SLIDE_COOLDOWN = 1.1;    // s

// v0.9 — escalade : saut + avancer face à un rebord jusqu'à 2,1 m au-dessus des pieds.
export const MANTLE_HEIGHT = 2.1;
export const MANTLE_TIME = 0.42;      // s

// v0.9 — Volcan de Cendres : les coulées de lave brûlent.
export const LAVA_DPS = 14;
