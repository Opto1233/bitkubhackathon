import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPublicClient, createWalletClient, custom, type Address, type Abi, type Hex } from 'viem';
import { privateKeyToAccount, generatePrivateKey } from 'viem/accounts';
import ganache from 'ganache';
import { makeChain } from '../server/chain';
import artifact from '../server/artifact.json' with { type: 'json' };
import { act, newPlayer, finish } from '../server/game';
import { dig } from '../server/mine';
import { bitkubOre, cityGoals, emptyBag } from '../shared';

test('signed claims, escrow races, city crafting and permanent gear on a private in-memory EVM', async (t) => {
  const keys = Array.from({ length: 4 }, () => generatePrivateKey());
  const provider = ganache.provider({
    logging: { quiet: true },
    wallet: { accounts: keys.map((secretKey) => ({ secretKey, balance: 10n ** 21n })) },
    chain: { chainId: 1337 },
  });
  t.after(async () => {
    await provider.disconnect();
  });
  const transport = custom(provider as any, { retryCount: 0 });
  const accounts = keys.map((key) => privateKeyToAccount(key));
  const issuer = accounts[0];
  const client = createPublicClient({ transport });
  const wallet = createWalletClient({ account: issuer, transport });
  const hash = await wallet.deployContract({
    chain: null,
    abi: artifact.abi as Abi,
    args: [issuer.address],
    bytecode: artifact.bytecode as Hex,
    gas: 4500000n,
    gasPrice: 2000000000n,
    type: 'legacy',
  });
  const receipt = await client.getTransactionReceipt({ hash });
  assert.equal(receipt.status, 'success');
  const chain = makeChain({
    key: keys[0],
    transport,
    contract: receipt.contractAddress as Address,
    account: async (id) => accounts[Number(id)],
  });
  const [, a, b, c] = accounts.map((a) => a.address);
  const voucher = { batch: generatePrivateKey(), wallet: a, amounts: [4, 1, 0, 0, 0, 0, 0, 0, 0] };
  await chain.submit('1', a, 'claim', [], voucher);
  await assert.rejects(chain.submit('1', a, 'claim', [], voucher));
  await assert.rejects(chain.submit('2', b, 'claim', [], voucher));
  for (const i of [2, 3]) {
    const amounts = [80, 80, 80, 80, 80, 80, 1, 1, 1];
    await chain.submit(String(i), accounts[i].address, 'claim', [], {
      batch: generatePrivateKey(),
      wallet: accounts[i].address,
      amounts,
    });
  }
  await chain.submit('2', b, 'createOffer', [1, 1, 0, 1]);
  assert.equal((await chain.profile(b)).owned[1], 79);
  await assert.rejects(chain.submit('3', c, 'cancelOffer', [1]));
  await chain.submit('2', b, 'cancelOffer', [1]);
  assert.equal((await chain.profile(b)).owned[1], 80);
  await chain.submit('2', b, 'createOffer', [1, 1, 0, 1]);
  const results = await Promise.allSettled([
    chain.submit('1', a, 'acceptOffer', [2]),
    chain.submit('3', c, 'acceptOffer', [2]),
  ]);
  assert.equal(results.filter((x) => x.status === 'fulfilled').length, 1);
  assert.equal((await chain.profile(b)).owned[0], 81);
  assert.equal((await chain.profile(b)).offers.length, 0);
  const player = newPlayer();
  player.wallet = a;
  const balances = (await chain.profile(a)).owned;
  player.pending = emptyBag();
  player.pending[0] = 4 - balances[0];
  player.pending[1] = 2 - balances[1];
  await act(player, '1', { action: 'claim' }, chain);
  assert.equal(player.voucher, undefined);
  await act(player, '1', { action: 'craft', args: [0] }, chain);
  assert.equal((await chain.profile(a)).gear[0], 1);
  dig(player.run, 'down', 1000);
  finish(player);
  const state = await act(
    player,
    '1',
    { action: 'start', id: player.run.id, seq: player.run.seq },
    chain,
  );
  assert.equal(state.mine.gear[0], 1);
  await assert.rejects(chain.submit('2', b, 'craft', [6]));
  for (const [ore, amount] of cityGoals.entries())
    await chain.submit('2', b, 'contribute', [ore, amount]);
  assert.deepEqual((await chain.profile(a)).city, cityGoals);
  await assert.rejects(chain.submit('3', c, 'contribute', [0, 1]));
  await chain.submit('2', b, 'craft', [6]);
  assert.equal((await chain.profile(b)).owned[6], 2);
  await chain.submit('3', c, 'craft', [4]);
  assert.equal((await chain.profile(c)).gear[4], 1);

  // The same item slot remains tradable and is spent by the seventh suit upgrade.
  await chain.submit('2', b, 'createOffer', [bitkubOre, 1, 0, 1]);
  const [offer] = (await chain.profile(c)).offers;
  await chain.submit('3', c, 'acceptOffer', [offer.id]);
  assert.equal((await chain.profile(c)).owned[bitkubOre], 81);
  const supplies = emptyBag();
  supplies[1] = 40;
  await chain.submit('3', c, 'claim', [], { wallet: c, batch: generatePrivateKey(), amounts: supplies });
  for (let i = 0; i < 7; i++) await chain.submit('3', c, 'craft', [1]);
  const upgraded = await chain.profile(c);
  assert.equal(upgraded.gear[1], 7);
  assert.equal(upgraded.owned[bitkubOre], 80);
});
