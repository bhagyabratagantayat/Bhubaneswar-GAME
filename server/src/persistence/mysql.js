import mysql from 'mysql2/promise';

let pool = null;

export function initMysqlPool() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.log('[DB] DATABASE_URL not set; running with in-memory match state only.');
    return null;
  }
  pool = mysql.createPool(url);
  console.log('[DB] MySQL pool initialized from DATABASE_URL.');
  return pool;
}

export async function recordMatchSummary({
  matchId,
  roomCode,
  mapVersion,
  status,
  winner,
  endReason,
  players,
  createdAt,
  startedAt,
  endedAt,
}) {
  if (!pool) return;
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.execute(
      `INSERT INTO matches (id, room_code, map_version, status, winner, end_reason, player_count, created_at, started_at, ended_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE status=VALUES(status), winner=VALUES(winner), end_reason=VALUES(end_reason), ended_at=VALUES(ended_at)`,
      [matchId, roomCode, mapVersion, status, winner, endReason, players.length, createdAt, startedAt, endedAt]
    );
    for (const p of players) {
      await conn.execute(
        `INSERT INTO match_players (match_id, player_id, nickname, role, joined_at, left_at, outcome)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE left_at=VALUES(left_at), outcome=VALUES(outcome)`,
        [matchId, p.id, p.nickname, p.role, p.joinedAt, p.leftAt || null, winner === p.role ? 'win' : 'loss']
      );
    }
    const durationSec = startedAt && endedAt ? Math.max(0, Math.round((endedAt - startedAt) / 1000)) : 0;
    await conn.execute(
      `INSERT INTO match_summary (match_id, duration_sec, capture_or_escape, disconnect_reason)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE duration_sec=VALUES(duration_sec), capture_or_escape=VALUES(capture_or_escape)`,
      [matchId, durationSec, endReason || status, status === 'cancelled' ? endReason : null]
    );
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    console.error('[DB] Failed to persist match summary:', err.message);
  } finally {
    conn.release();
  }
}
