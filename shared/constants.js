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
export const MODES = ['coop', 'teams', 'ffa'];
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
export const GAME_TITLE = 'Warzon Lord : Duty calls you';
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
