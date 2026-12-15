import { stringToHex } from 'viem';
import type { Command, Result } from '../shared';

async function post(command: Command): Promise<Result> {
  const response = await fetch('/api/game', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Dig-Deep': '1' },
    body: JSON.stringify(command),
  });
  const result = await response.json();
  if (!response.ok) throw Error(result.error || 'Request failed.');
  return result;
}
type Wallet = { request: (request: { method: string; params?: unknown[] }) => Promise<any> };
async function wallet(chainId: number) {
  const provider = (window as Window & { ethereum?: Wallet }).ethereum;
  if (!provider) throw Error('Open the game in a browser with an EVM wallet.');
  const [address] = await provider.request({ method: 'eth_requestAccounts' });
  if (Number(await provider.request({ method: 'eth_chainId' })) !== chainId) {
    await provider.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: '0x' + chainId.toString(16) }],
    });
  }
  if (Number(await provider.request({ method: 'eth_chainId' })) !== chainId)
    throw Error('Select the correct KUB network first.');
  return { address, provider };
}
export async function request(command: Command, previous?: Result): Promise<Result> {
  if (command.action === 'connect' && previous && previous.network !== 'Local EVM') {
    if (previous.network === 'Offline')
      throw Error('The game contract is offline. Guest rewards are saved.');
    const { address, provider } = await wallet(previous.chainId);
    const challenge = await post({ action: 'challenge', address });
    const signature = await provider.request({
      method: 'personal_sign',
      params: [stringToHex(challenge.challenge!), address],
    });
    command = { ...command, signature };
  }
  const result = await post(command);
  if (!result.tx) return result;
  const { address, provider } = await wallet(result.chainId);
  if (address.toLowerCase() !== result.tx.from.toLowerCase())
    throw Error('Reconnect your linked account to continue.');
  const gasPrice = await provider.request({ method: 'eth_gasPrice' });
  const hash = await provider.request({
    method: 'eth_sendTransaction',
    params: [{ ...result.tx, gasPrice }],
  });
  for (let i = 0; i < 45; i++) {
    const receipt = await provider.request({ method: 'eth_getTransactionReceipt', params: [hash] });
    if (receipt) {
      if (Number(receipt.status) !== 1) throw Error('The transaction reverted. Refresh your pack.');
      return { ...(await post({ action: 'state', page: command.page })), hash };
    }
    await new Promise((resolve) => setTimeout(resolve, 1500));
  }
  throw Error('Transaction pending. Check again in your pack.');
}

let audio: AudioContext | undefined;
export function sound(pitch: number, duration = 0.09, delay = 0) {
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') void audio.resume();
    const osc = audio.createOscillator(),
      gain = audio.createGain();
    const start = audio.currentTime + delay;
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(pitch, start);
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.45, start + duration);
    gain.gain.setValueAtTime(0.18, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(start);
    osc.stop(start + duration);
  } catch {
    /* Silent play is supported on browsers without web audio. */
  }
}
