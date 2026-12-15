import type pg from 'pg';
import type { Store } from './http.js';
import { newPlayer } from './game.js';

export const schema = 'CREATE TABLE IF NOT EXISTS deep_miners(id TEXT PRIMARY KEY, data JSONB NOT NULL)';

export function postgresStore(pool: pg.Pool): Store {
  let initialized = false;
  return async (id, update) => {
    const db = await pool.connect();
    try {
      if (!initialized) {
        await db.query(schema);
        initialized = true;
      }
      await db.query('BEGIN');
      // Serialize moves across tabs and serverless instances, including the first move.
      const existing = await db.query('SELECT data FROM deep_miners WHERE id=$1 FOR UPDATE', [id]);
      let player = existing.rows[0]?.data;
      if (!player) {
        await db.query('INSERT INTO deep_miners VALUES ($1,$2) ON CONFLICT DO NOTHING', [
          id,
          newPlayer(),
        ]);
        player = (await db.query('SELECT data FROM deep_miners WHERE id=$1 FOR UPDATE', [id])).rows[0]
          .data;
      }
      const view = await update(player);
      await db.query('UPDATE deep_miners SET data=$2 WHERE id=$1', [id, player]);
      await db.query('COMMIT');
      return view;
    } catch (error) {
      await db.query('ROLLBACK');
      throw error;
    } finally {
      db.release();
    }
  };
}
