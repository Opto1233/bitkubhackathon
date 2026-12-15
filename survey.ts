import { solanaClock } from './shared.js';

export async function readSlot(request: typeof fetch = (url, options) => fetch(url, options)) {
  for (const endpoint of [
    'https://api.mainnet-beta.solana.com',
    'https://solana-rpc.publicnode.com',
  ]) {
    try {
      const response = await request(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'getAccountInfo',
          params: [solanaClock, { commitment: 'finalized', encoding: 'base64' }],
        }),
        signal: AbortSignal.timeout(3000),
      });
      if (!response.ok) throw Error('RPC HTTP ' + response.status);
      const { result } = (await response.json()) as {
        result: { context: { slot: number }; value: { owner: string; data: [string, string] } };
      };
      const { value, context } = result;
      if (
        value.owner !== 'Sysvar1111111111111111111111111111111111111' ||
        value.data[1] !== 'base64'
      )
        throw Error();
      const bytes = Uint8Array.from(atob(value.data[0]), (c) => c.charCodeAt(0));
      const slot = Number(new DataView(bytes.buffer).getBigUint64(0, true));
      if (bytes.length !== 40 || !Number.isSafeInteger(slot) || slot <= 0 || slot !== context.slot)
        throw Error();
      return slot;
    } catch {
      /* Try the other public endpoint before reporting an unavailable scan. */
    }
  }
  throw new Error('Solana scan unavailable. Try again or keep digging.');
}
