import solc from 'solc';
import { readFileSync, writeFileSync } from 'node:fs';
const source = readFileSync('contracts/DigDeep.sol', 'utf8');
const out = JSON.parse(
  solc.compile(
    JSON.stringify({
      language: 'Solidity',
      sources: { 'DigDeep.sol': { content: source } },
      settings: {
        optimizer: { enabled: true, runs: 200 },
        evmVersion: 'istanbul',
        outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object'] } },
      },
    }),
  ),
);
for (const error of out.errors || []) console.error(error.formattedMessage);
if (!out.contracts || out.errors?.some((e) => e.severity === 'error')) process.exit(1);
const artifact = out.contracts['DigDeep.sol'].DigDeep;
writeFileSync(
  'server/artifact.json',
  JSON.stringify({ abi: artifact.abi, bytecode: '0x' + artifact.evm.bytecode.object }),
);
