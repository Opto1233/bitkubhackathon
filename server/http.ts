import type { IncomingMessage, ServerResponse } from 'node:http';
import { Buffer } from 'node:buffer';
import { randomBytes, createHash } from 'node:crypto';
import { act, type Player, type Chain } from './game.js';
import { RuleError, requireRule } from './mine.js';
import type { Result } from '../shared.js';

export type Store = (id: string, update: (player: Player) => Promise<Result>) => Promise<Result>;

type GameRequest = {
  method?: string;
  guard?: string | string[] | null;
  cookie?: string | null;
  secure: boolean;
  body: () => Promise<unknown>;
};

export async function readBody(chunks: AsyncIterable<Uint8Array>) {
  const parts: Uint8Array[] = [];
  let length = 0;
  for await (const chunk of chunks) {
    length += chunk.byteLength;
    requireRule(length < 4096, 'Request too large.');
    parts.push(chunk);
  }
  return Buffer.concat(parts).toString('utf8');
}

// The Node and Worker entry points share the same session, input and error rules.
export async function gameRequest(req: GameRequest, store: Store, chain: Chain) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
  };
  try {
    requireRule(req.method === 'POST' && req.guard === '1', 'Open the game to play.');
    const body = await req.body();
    let command;
    try {
      command = typeof body === 'string' ? JSON.parse(body) : body;
    } catch {
      throw new RuleError('Invalid action.');
    }
    requireRule(command && typeof command.action === 'string', 'Invalid action.');
    const cookie = req.cookie?.match(/(?:^|;\s*)miner=([a-f0-9]{64})(?:;|$)/)?.[1];
    const token = cookie || randomBytes(32).toString('hex');
    const id = createHash('sha256').update(token).digest('hex');
    const state = await store(id, (player) => act(player, id, command, chain));
    if (!cookie)
      headers['Set-Cookie'] =
        'miner=' +
        token +
        '; HttpOnly; Path=/; SameSite=Lax; Max-Age=31536000' +
        (req.secure ? '; Secure' : '');
    return { status: 200, headers, body: JSON.stringify(state) };
  } catch (error) {
    const invalid = error instanceof RuleError;
    if (!invalid) console.error('Game request failed', error instanceof Error ? error.name : 'Error');
    return {
      status: invalid ? 409 : 503,
      headers,
      body: JSON.stringify({
        error: invalid ? error.message : 'The mine could not load your save. Please retry in a moment.',
      }),
    };
  }
}

export function handler(store: Store, chain: Chain) {
  return async (req: IncomingMessage & { body?: unknown }, res: ServerResponse) => {
    const result = await gameRequest(
      {
        method: req.method,
        guard: req.headers['x-dig-deep'],
        cookie: req.headers.cookie,
        secure: Boolean(process.env.VERCEL),
        body: async () => req.body ?? readBody(req),
      },
      store,
      chain,
    );
    res.statusCode = result.status;
    for (const [key, value] of Object.entries(result.headers)) res.setHeader(key, value);
    res.end(result.body);
  };
}
