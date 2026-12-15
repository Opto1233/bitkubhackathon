import test from 'node:test';
import assert from 'node:assert/strict';
import { makeChain } from '../server/chain';
import { act, newPlayer, finish } from '../server/game';
import { readSlot } from '../survey';
import { dig, visible } from '../server/mine';

test('Solana survey persists, gives mineable ore, resets and cannot reroll', async () => {
  const p = newPlayer(),
    r = p.run;
  const chain = { ...makeChain(), readSlot: async () => 8 };
  const survey = () => act(p, 'guest', { action: 'survey', id: r.id, seq: r.seq }, chain);
  const { mine } = await survey();
  assert.deepEqual(mine.vein, { slot: 8, depth: 7, x: 8 });
  assert.deepEqual(visible(JSON.parse(JSON.stringify(r))).vein, mine.vein);
  await assert.rejects(survey(), /One Solana/);
  for (let i = 1; i <= 7; i++) dig(r, 'down', i * 1000);
  assert.equal(r.bag[2], 1);
  finish(p);
  assert.equal(p.pending[2], 1);
  assert.equal(
    (await act(p, 'guest', { action: 'start', id: r.id, seq: r.seq }, chain)).mine.vein,
    undefined,
  );
});
test('unavailable Solana RPC gives no fake slot', async () => {
  await assert.rejects(
    readSlot(async () => new Response('{}', { status: 429 })),
    /unavailable/,
  );
});
test('shield checks linked wallet, does not stack, and resets', async () => {
  const p = newPlayer(),
    r = p.run,
    limit = r.limit;
  const chain = {
    ...makeChain(),
    info: { network: 'KUB Mainnet' as const, chainId: 96 },
    holdsUsdt: async () => false,
  };
  const check = () => act(p, 'user', { action: 'shield', id: r.id, seq: r.seq }, chain);
  await assert.rejects(check(), /Link a KUB/);
  p.wallet = '0x1111111111111111111111111111111111111111';
  await assert.rejects(check(), /No USDT/);
  assert.equal(r.limit, limit);
  chain.holdsUsdt = async () => true;
  assert.equal((await check()).mine.shield, true);
  await assert.rejects(check(), /already active/);
  assert.equal(r.limit, limit + 5);
  delete p.wallet;
  finish(p);
  assert.equal(
    (await act(p, 'user', { action: 'start', id: r.id, seq: r.seq }, chain)).mine.shield,
    undefined,
  );
});

test('offline survey labels the recorded Solana slot and ignores caller data', async () => {
  const p = newPlayer();
  const chain = {
    ...makeChain(),
    readSlot: async () => {
      throw Error('offline');
    },
  };
  const result = await act(p, 'guest', { action: 'survey', id: p.run.id, seq: 0 }, chain);
  assert.equal(result.mine.vein?.archived, true);
  assert.equal(result.mine.vein?.slot, 481767546);
});
