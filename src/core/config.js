// Single source of truth for all game, timer, and security constants.

export const CONFIG = Object.freeze({
  GAME_NAME: 'CHOR DHARA',
  MIN_PLAYERS: 2,
  MAX_PLAYERS: 4,
  POLICE_PIECES_BY_PLAYER_COUNT: Object.freeze({
    2: 2,
    3: 2,
    4: 3,
  }),
  MAX_ROUNDS: 15,
  TURN_DURATION_MS: 30_000,
  CHOR_DISCONNECT_GRACE_MS: 60_000,
  TICKETS_INITIAL: Object.freeze({
    chor: Object.freeze({ auto: 5, bus: 3 }),
    police: Object.freeze({ auto: 5, bus: 3 }),
  }),
  MIN_START_DISTANCE_EDGES: 3,
  PHOTO_ROUNDS: Object.freeze([3, 6, 9, 12, 15]),
  MAX_FAKE_PHOTOS_PER_MATCH: 1,
  TRANSPORT_TYPES: Object.freeze(['walk', 'auto', 'bus']),
  SPOTS_COUNT: 30,

  // Security & server limits
  MAX_WS_MESSAGE_BYTES: 8192,
  BAD_ROOM_RATE_LIMIT_PER_MIN: 5,
  MAX_NICKNAME_LENGTH: 24,
  ROOM_CODE_LENGTH: 6,
  D1_WRITE_MAX_RETRIES: 3,

  // Client / 3D rendering
  MIN_FPS_TARGET: 30,
});
