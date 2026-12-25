CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY,
  room_code TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('waiting', 'active', 'completed', 'cancelled')),
  winner TEXT CHECK (winner IN ('chor', 'police') OR winner IS NULL),
  cancel_reason TEXT,
  player_count INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  ended_at INTEGER
);

CREATE TABLE IF NOT EXISTS match_players (
  match_id TEXT NOT NULL,
  player_id TEXT NOT NULL,
  nickname TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('chor', 'police')),
  is_host INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (match_id, player_id)
);

CREATE TABLE IF NOT EXISTS moves (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  match_id TEXT NOT NULL,
  round INTEGER NOT NULL,
  side TEXT NOT NULL CHECK (side IN ('chor', 'police')),
  player_id TEXT NOT NULL,
  piece_id TEXT NOT NULL,
  from_spot TEXT NOT NULL,
  to_spot TEXT NOT NULL,
  transport TEXT NOT NULL,
  move_type TEXT NOT NULL,
  is_fake_photo INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS player_statistics (
  player_id TEXT PRIMARY KEY,
  matches_played INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0
);
