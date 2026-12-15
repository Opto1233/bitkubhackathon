import {
  erc20Abi,
  createPublicClient,
  createWalletClient,
  encodeAbiParameters,
  encodeFunctionData,
  http,
  keccak256,
  parseAbiParameters,
  parseSignature,
  type Address,
  type Hex,
  type Transport,
  type Abi,
  isAddress,
  zeroAddress,
} from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import artifact from './artifact.json' with { type: 'json' };
import { readSlot } from '../survey.js';
import { kubUsdt, type Economy, type View, type Action } from '../shared.js';
import { requireRule, RuleError } from './mine.js';

const abi = artifact.abi as Abi;
export interface Voucher {
  batch: Hex;
  wallet: Address;
  amounts: number[];
}
export interface LocalChain {
  transport: Transport;
  contract: Address;
  key: Hex;
  account: (session: string) => Promise<ReturnType<typeof privateKeyToAccount>>;
}
type ProfileData = readonly [
  bigint[],
  bigint[],
  bigint[],
  { id: bigint; maker: Address; give: number; amount: bigint; want: number; price: bigint }[],
  boolean,
];
export function makeChain(local?: LocalChain) {
  const chainId = local ? 1337 : Number(process.env.KUB_CHAIN_ID || 25925);
  const contract = local?.contract || (process.env.KUB_CONTRACT as Address);
  const key = local?.key || (process.env.KUB_ISSUER_KEY as Hex);
  const enabled = Boolean(
    contract && isAddress(contract) && key && (local || chainId === 25925 || chainId === 96),
  );
  const network: View['network'] = local
    ? 'Local EVM'
    : !enabled
      ? 'Offline'
      : chainId === 25925
        ? 'KUB Testnet'
        : 'KUB Mainnet';
  const transport =
    local?.transport ||
    http(chainId === 25925 ? 'https://rpc-testnet.kubchain.io' : 'https://rpc.kubchain.io', {
      timeout: 8000,
      retryCount: 1,
    });
  const client = createPublicClient({ transport });
  const info = { chainId, network };
  async function read(functionName: string, args: unknown[]) {
    requireRule(enabled, 'A game contract has not been configured.');
    return client.readContract({ abi, address: contract, functionName, args });
  }
  async function profile(address: Address, page = 0): Promise<Economy> {
    const [owned, gear, city, list, more] = (await read('profile', [
      address || zeroAddress,
      BigInt(page * 20),
    ])) as ProfileData;
    const offers = list.map((o) => ({
      ...o,
      id: Number(o.id),
      amount: Number(o.amount),
      price: Number(o.price),
    }));
    return {
      address,
      owned: owned.map(Number),
      gear: gear.map(Number),
      city: city.map(Number),
      offers,
      more,
    };
  }
  async function submit(
    session: string,
    from: Address,
    action: Action,
    values: number[],
    voucher?: Voucher,
  ) {
    requireRule(enabled && from, 'Connect first.');
    let args: unknown[] = values.map(BigInt);
    if (action === 'claim') {
      requireRule(
        voucher && voucher.wallet === from,
        'Use the account that reserved these rewards.',
      );
      const amounts = voucher.amounts.map(BigInt) as [
        bigint,
        bigint,
        bigint,
        bigint,
        bigint,
        bigint,
        bigint,
        bigint,
        bigint,
      ];
      const digest = keccak256(
        encodeAbiParameters(parseAbiParameters('uint256, address, address, bytes32, uint256[9]'), [
          BigInt(chainId),
          contract,
          from,
          voucher.batch,
          amounts,
        ]),
      );
      const signer = privateKeyToAccount(key);
      requireRule(
        ((await read('issuer', [])) as string).toLowerCase() === signer.address.toLowerCase(),
        'Incorrect contract issuer.',
      );
      const signature = parseSignature(await signer.signMessage({ message: { raw: digest } }));
      args = [voucher.batch, amounts, 27 + (signature.yParity ?? 0), signature.r, signature.s];
    }
    const data = encodeFunctionData({ abi, functionName: action, args });
    const tx = { from, to: contract, data };
    const gas = await client.estimateGas({ account: from, to: contract, data });
    if (!local) return { tx };
    const account = await local.account(session);
    requireRule(account.address === from, 'Wrong demo account.');
    const wallet = createWalletClient({ account, transport });
    const hash = await wallet.sendTransaction({
      chain: null,
      to: contract,
      data,
      gas: gas + 30000n,
      gasPrice: 2000000000n,
      type: 'legacy',
    });
    const receipt = await client.getTransactionReceipt({ hash });
    requireRule(receipt.status === 'success', 'Transaction reverted.');
    return { hash };
  }
  return {
    info,
    profile,
    readSlot,
    async holdsUsdt(address: Address) {
      requireRule(network === 'KUB Mainnet', 'USDT requires KUB Mainnet.');
      try {
        if ((await client.getChainId()) !== 96) throw Error();
        return (
          (await client.readContract({
            address: kubUsdt,
            abi: erc20Abi,
            functionName: 'balanceOf',
            args: [address],
          })) > 0n
        );
      } catch {
        throw new RuleError('USDT check unavailable. Try again or keep digging.');
      }
    },
    submit,
    claimed: async (batch: Hex) => Boolean(await read('claimed', [batch])),
    local,
  };
}
