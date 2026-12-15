import { networkInterfaces } from 'node:os';
import { preview } from 'vite';

// Keep Vite's development server, source files and local save data on loopback.
const host = Object.values(networkInterfaces())
  .flat()
  .find(
    (ip) =>
      ip?.family === 'IPv4' &&
      !ip.internal &&
      /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip.address),
  )?.address;
if (!host) throw Error('Connect this computer to a private Wi-Fi network to preview on a phone.');

const backend = 'http://127.0.0.1:' + Number(process.env.PORT || 5173);
const response = await fetch(backend + '/api/game', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'X-Dig-Deep': '1' },
  body: JSON.stringify({ action: 'state' }),
  signal: AbortSignal.timeout(5000),
}).catch(() => undefined);
if (!response?.ok || (await response.json()).network !== 'Local EVM') {
  throw Error('Start the local simulator with npm run dev in another terminal first.');
}

const server = await preview({
  preview: { host, port: 4173, cors: false, proxy: { '^/api/game$': backend } },
});
console.log('Open the network URL on a phone connected to the same Wi-Fi.');
server.printUrls();
