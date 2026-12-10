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
export const BOT_DAMAGE_MULT = 0.55;
