import type { D1Database } from '@cloudflare/workers-types';
import type { Store } from './http.js';
import { newPlayer, type Player } from './game.js';
import { requireRule } from './mine.js';

const schema = `CREATE TABLE IF NOT EXISTS deep_miners (
  id TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 0
) WITHOUT ROWID`;

// Never hold a transaction open across a wallet or RPC call. Guard each save with
// the revision we read, including actions like returning that don't increment seq.
export function d1Store(db: D1Database): Store {
  let initialized = false;
  return async (id, update) => {
    if (!initialized) {
      await db.prepare(schema).run();
      initialized = true;
    }
    const row = await db
      .prepare('SELECT data, revision FROM deep_miners WHERE id = ?')
      .bind(id)
      .first<{ data: string; revision: number }>();
    const player: Player = row ? JSON.parse(row.data) : newPlayer();
    const view = await update(player);
    const data = JSON.stringify(player);
    if (data === row?.data) return view;

    const save = row
      ? db
          .prepare(
            'UPDATE deep_miners SET data = ?, revision = revision + 1 WHERE id = ? AND revision = ?',
          )
          .bind(data, id, row.revision)
      : db
          .prepare('INSERT INTO deep_miners (id, data) VALUES (?, ?) ON CONFLICT(id) DO NOTHING')
          .bind(id, data);
    const result = await save.run();
    requireRule(result.meta.changes === 1, 'Your mine changed in another tab. Refreshing.');
    return view;
  };
}
