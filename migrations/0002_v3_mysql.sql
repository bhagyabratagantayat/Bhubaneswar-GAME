-- Optional MySQL 8 schema for CHOR DHARA V3 durable match summaries.

CREATE TABLE IF NOT EXISTS players (
  id VARCHAR(64) PRIMARY KEY,
  nickname VARCHAR(32) NOT NULL,
  created_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS matches (
  id VARCHAR(64) PRIMARY KEY,
  room_code VARCHAR(12) NOT NULL,
  map_version VARCHAR(16) NOT NULL,
  status VARCHAR(16) NOT NULL,
  winner VARCHAR(16) NULL,
  end_reason VARCHAR(64) NULL,
  player_count INT NOT NULL,
  created_at BIGINT NOT NULL,
  started_at BIGINT NULL,
  ended_at BIGINT NULL
);

CREATE TABLE IF NOT EXISTS match_players (
  match_id VARCHAR(64) NOT NULL,
  player_id VARCHAR(64) NOT NULL,
  nickname VARCHAR(32) NOT NULL,
  role VARCHAR(16) NOT NULL,
  joined_at BIGINT NOT NULL,
  left_at BIGINT NULL,
  outcome VARCHAR(16) NULL,
  PRIMARY KEY (match_id, player_id)
);

CREATE TABLE IF NOT EXISTS match_summary (
  match_id VARCHAR(64) PRIMARY KEY,
  duration_sec INT NOT NULL,
  capture_or_escape VARCHAR(32) NOT NULL,
  disconnect_reason VARCHAR(64) NULL
);

CREATE TABLE IF NOT EXISTS match_events (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  match_id VARCHAR(64) NOT NULL,
  event_type VARCHAR(32) NOT NULL,
  payload_json TEXT NULL,
  created_at BIGINT NOT NULL
);
