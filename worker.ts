import type { D1Database } from '@cloudflare/workers-types';
import { makeChain } from './server/chain.js';
import { d1Store } from './server/d1.js';
import { gameRequest, readBody, type Store } from './server/http.js';

const stores = new WeakMap<D1Database, Store>();

export default {
  async fetch(request: Request, env: { DB: D1Database }): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname !== '/api/game') return new Response('Not found', { status: 404 });
    if (!env.DB) return Response.json({ error: 'Mine storage is unavailable.' }, { status: 503 });
    let store = stores.get(env.DB);
    if (!store) {
      store = d1Store(env.DB);
      stores.set(env.DB, store);
    }
    const result = await gameRequest(
      {
        method: request.method,
        guard: request.headers.get('X-Dig-Deep'),
        cookie: request.headers.get('Cookie'),
        secure: url.protocol === 'https:',
        body: async () => (request.body ? readBody(request.body) : ''),
      },
      store,
      makeChain(),
    );
    return new Response(result.body, { status: result.status, headers: result.headers });
  },
};
