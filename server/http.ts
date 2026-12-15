import type { IncomingMessage, ServerResponse } from 'node:http';
import { randomBytes, createHash } from 'node:crypto';
import { act, type Player, type Chain } from './game.js';
import { RuleError, requireRule } from './mine.js';
import type { Result } from '../shared.js';
export type Store = (id: string, update: (player: Player) => Promise<Result>) => Promise<Result>;
export function handler(store: Store, chain: Chain) {
  return async (req: IncomingMessage & { body?: unknown }, res: ServerResponse) => {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    try {
      requireRule(req.method === 'POST' && req.headers['x-dig-deep'] === '1', 'Open the game to play.');
      const cookie = req.headers.cookie?.match(/(?:^|;\s*)miner=([a-f0-9]{64})(?:;|$)/)?.[1];
      const token = cookie || randomBytes(32).toString('hex');
      if (!cookie)
        res.setHeader(
          'Set-Cookie',
          'miner=' +
            token +
            '; HttpOnly; Path=/; SameSite=Lax; Max-Age=31536000' +
            (process.env.VERCEL ? '; Secure' : ''),
        );
      const id = createHash('sha256').update(token).digest('hex');
      let body = req.body;
      if (!body) {
        let raw = '';
        for await (const chunk of req) {
          raw += chunk;
          requireRule(raw.length < 4096, 'Request too large.');
        }
        body = raw;
      }
      const command = typeof body === 'string' ? JSON.parse(body) : body;
      requireRule(command && typeof command.action === 'string', 'Invalid action.');
      const state = await store(id, (player) => act(player, id, command, chain));
      res.end(JSON.stringify(state));
    } catch (error) {
      const invalid = error instanceof RuleError;
      res.statusCode = invalid ? 409 : 503;
      if (!invalid) console.error('Game request failed', error instanceof Error ? error.name : 'Error');
      res.end(
        JSON.stringify({
          error: invalid
            ? error.message
            : 'Action unavailable. Refresh your pack and check your resources or connection.',
        }),
      );
    }
  };
}
