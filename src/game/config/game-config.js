// Single source of truth for CHOR DHARA V3 real-time 3D chase configuration.

export const GAME_CONFIG = Object.freeze({
  GAME_NAME: 'CHOR DHARA',
  VERSION: '3.0.0',

  // Players & Match
  MIN_PLAYERS: 2,
  MAX_PLAYERS: 4,
  MATCH_DURATION_SEC: 300, // 5 minutes prototype match
  TICK_RATE_HZ: 20,
  INPUT_SEND_RATE_HZ: 20,

  // Room & Security
  ROOM_CODE_LENGTH: 6,
  ROOM_CODE_ALPHABET: 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789',
  MAX_NICKNAME_LENGTH: 24,
  BAD_ROOM_RATE_LIMIT_PER_MIN: 5,

  // Character Physics & Movement (m/s, m)
  PLAYER_RADIUS: 0.45,
  PLAYER_HEIGHT_STAND: 1.75,
  PLAYER_HEIGHT_CROUCH: 1.05,
  WALK_SPEED: 6.2,
  SPRINT_SPEED: 9.8,
  CROUCH_SPEED: 3.6,
  SLIDE_SPEED: 12.0,
  JUMP_VELOCITY: 7.4,
  GRAVITY: 20.0,

  // Stamina & Slide
  MAX_STAMINA: 100,
  SPRINT_STAMINA_DRAIN_PER_SEC: 24,
  STAMINA_REGEN_PER_SEC: 18,
  SLIDE_DURATION_MS: 550,
  SLIDE_COOLDOWN_MS: 1400,
  SLIDE_STAMINA_COST: 18,

  // Capture Rules (Server-Authoritative)
  CAPTURE_RANGE_METERS: 2.6,
  CAPTURE_HOLD_MS: 1400,
  CAPTURE_COOLDOWN_MS: 600,
  MAX_SPEED_TOLERANCE: 1.25,

  // Driveable Vehicles
  VEHICLE_ENTER_RADIUS: 3.5,
  CAR_MAX_SPEED: 18.0,
  CAR_ACCEL: 12.5,
  CAR_TURN_SPEED: 2.2,
  AUTO_MAX_SPEED: 13.5,
  AUTO_ACCEL: 10.5,
  AUTO_TURN_SPEED: 2.7,

  // Graphics Quality Presets
  QUALITY_PRESETS: Object.freeze({
    low: Object.freeze({ pixelRatioCap: 1.0, shadows: true, trees: true, lamps: true }),
    medium: Object.freeze({ pixelRatioCap: 1.35, shadows: true, trees: true, lamps: true }),
    high: Object.freeze({ pixelRatioCap: 1.75, shadows: true, trees: true, lamps: true }),
    ultra: Object.freeze({ pixelRatioCap: 2.0, shadows: true, trees: true, lamps: true }),
  }),
});
