import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { D1Database } from '@cloudflare/workers-types';
import { getPlatformProxy } from 'wrangler';
import type { Command, Result } from '../shared.js';
import worker from '../worker.js';

test('Cloudflare D1 isolates saves and accepts each dig or return only once', async (t) => {
  const { env, dispose } = await getPlatformProxy<{ DB: D1Database }>({
    persist: false,
    remoteBindings: false,
    envFiles: [],
  });
  t.after(dispose);
  const url = 'https://example.com/api/game';
  const send = (cmd: Command, cookie = '') =>
    worker.fetch(
      new Request(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Dig-Deep': '1', cookie },
        body: JSON.stringify(cmd),
      }),
      env,
    );
  const response = await send({ action: 'state' });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const setCookie = response.headers.get('set-cookie')!;
  assert.match(setCookie, /HttpOnly.*SameSite=Lax.*Secure/);
  const cookie = 'other=1; ' + setCookie.split(';')[0];
  const initial: Result = await response.json();
  const state = async (): Promise<Result> => (await send({ action: 'state' }, cookie)).json();
  assert.equal((await state()).mine.id, initial.mine.id);
  assert.equal((await worker.fetch(new Request(url), env)).status, 409);
  assert.equal((await send({ action: 'answer', answer: 'x'.repeat(4096) }, cookie)).status, 409);
  const dig: Command = { action: 'dig', id: initial.mine.id, seq: 0, dir: 'down' };
  const digs = await Promise.all([send(dig, cookie), send(dig, cookie)]);
  assert.deepEqual(digs.map((r) => r.status).sort(), [200, 409]);
  const restored = await state();
  assert.equal(restored.mine.depth, 1);
  const back: Command = { action: 'return', id: restored.mine.id, seq: restored.mine.seq };
  const returns = await Promise.all([send(back, cookie), send(back, cookie)]);
  assert.deepEqual(returns.map((r) => r.status).sort(), [200, 409]);
  const secured = await state();
  assert.equal(secured.mine.result, 'escaped');
  assert.equal(secured.pending[1], 1);
  const other: Result = await (await send({ action: 'state' })).json();
  assert.notEqual(other.mine.id, initial.mine.id);
  assert.equal(other.pending[1], 0);
});
