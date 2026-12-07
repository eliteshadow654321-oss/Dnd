// Optional Postgres storage, for hosts whose disk is wiped on restart (like free web hosting).
// Set DATABASE_URL and every table and uploaded picture is kept in the database instead of
// on disk. Without it, Emberhold keeps using the data folder as before.
import pg from 'pg';

let pool = null;
export const dbEnabled = () => !!pool;

export async function initDb(url = process.env.DATABASE_URL) {
  if (!url) return false;
  pool = new pg.Pool({ connectionString: url, max: 4, ssl: /localhost|127\.0\.0\.1/.test(url) ? false : { rejectUnauthorized: false } });
  await pool.query(`CREATE TABLE IF NOT EXISTS eh_rooms (code text PRIMARY KEY, data jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())`);
  await pool.query(`CREATE TABLE IF NOT EXISTS eh_uploads (name text PRIMARY KEY, type text NOT NULL, data bytea NOT NULL)`);
  return true;
}

/** Every saved table, to load into memory at start-up. */
export async function loadAllRooms() {
  const { rows } = await pool.query('SELECT code, data FROM eh_rooms');
  return rows.map((r) => r.data);
}

// writes for the same table go one after another, newest wins
const pending = new Map();
const running = new Set();
export function saveRoomDb(room) {
  pending.set(room.code, JSON.stringify(room));
  if (running.has(room.code)) return;
  running.add(room.code);
  (async () => {
    try {
      while (pending.has(room.code)) {
        const json = pending.get(room.code);
        pending.delete(room.code);
        await pool.query('INSERT INTO eh_rooms (code, data, updated_at) VALUES ($1, $2, now()) ON CONFLICT (code) DO UPDATE SET data = EXCLUDED.data, updated_at = now()', [room.code, json]);
      }
    } catch (err) {
      console.error('[db] could not save table', room.code, err.message);
    } finally {
      running.delete(room.code);
    }
  })();
}

export async function flushDb() {
  for (let i = 0; i < 50 && (running.size || pending.size); i++) await new Promise((r) => setTimeout(r, 100));
}

export async function saveUploadDb(name, type, buf) {
  await pool.query('INSERT INTO eh_uploads (name, type, data) VALUES ($1, $2, $3) ON CONFLICT (name) DO NOTHING', [name, type, buf]);
}

export async function getUploadDb(name) {
  const { rows } = await pool.query('SELECT type, data FROM eh_uploads WHERE name = $1', [name]);
  return rows[0] || null;
}
