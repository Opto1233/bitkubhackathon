import { createServer as viteServer, loadEnv } from 'vite';
import { createServer } from 'node:http';
import pg from 'pg';
import { createPgConfig } from '@electric-sql/pglite/node-postgres';
import { postgresStore } from './server/store';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHmac } from 'node:crypto';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import {
  createPublicClient,
  createWalletClient,
  custom,
  keccak256,
  type Address,
  type Hex,
  type Abi,
} from 'viem';
import { makeChain, type LocalChain } from './server/chain';
import { handler } from './server/http';
import artifact from './server/artifact.json' with { type: 'json' };

Object.assign(process.env, loadEnv('development', process.cwd(), 'KUB_'));
mkdirSync('.data', { recursive: true });
const pool = new pg.Pool({ ...createPgConfig('.data/postgres'), max: 1, idleTimeoutMillis: 0 });
const persist = postgresStore(pool);

async function sandbox(): Promise<LocalChain> {
  const ganache = (await import('ganache')).default;
  const provider = ganache.provider({
    logging: { quiet: true },
    database: { dbPath: '.data/chain' },
    wallet: { totalAccounts: 0 },
    chain: { chainId: 1337 },
  });
  const transport = custom(provider as any, { retryCount: 0 });
  const client = createPublicClient({ transport });
  const file = '.data/local-issuer';
  if (!existsSync(file)) writeFileSync(file, generatePrivateKey(), { mode: 0o600 });
  const key = readFileSync(file, 'utf8') as Hex;
  const issuer = privateKeyToAccount(key);
  const fund = async (address: Address) => {
    if ((await client.getBalance({ address })) < 10n ** 17n)
      await provider.request({
        method: 'evm_setAccountBalance',
        params: [address, '0x56bc75e2d63100000'],
      });
  };
  const marker = '.data/contract-' + keccak256(artifact.bytecode as Hex);
  let contract = existsSync(marker) ? (readFileSync(marker, 'utf8') as Address) : undefined;
  if (!contract || !(await client.getCode({ address: contract }))) {
    await fund(issuer.address);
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
    if (!receipt.contractAddress || receipt.status !== 'success')
      throw Error('Local contract deployment failed');
    contract = receipt.contractAddress;
    writeFileSync(marker, contract);
  }
  return {
    transport,
    contract,
    key,
    account: async (session) => {
      const privateKey = ('0x' + createHmac('sha256', key).update(session).digest('hex')) as Hex;
      const account = privateKeyToAccount(privateKey);
      await fund(account.address);
      return account;
    },
  };
}

const chain = makeChain(process.env.KUB_CONTRACT ? undefined : await sandbox());
const play = handler(persist, chain);
// Keep the preview's live reload on the same loopback port as its game.
const server = createServer();
const app = await viteServer({
  server: {
    watch: { ignored: ['**/.data/**'] },
    middlewareMode: true,
    hmr: { server },
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.data/**', '**/server/**'] },
  },
  appType: 'spa',
});
const port = Number(process.env.PORT || 5173);
server
  .on('request', (req, res) => {
    if (req.url === '/api/game') return void play(req, res);
    app.middlewares(req, res);
  })
  .listen(port, '127.0.0.1', () =>
    console.log('Dig Deep · ' + chain.info.network + ' · http://127.0.0.1:' + port),
  );
