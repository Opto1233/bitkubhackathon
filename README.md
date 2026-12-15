# Dig Deep

A 2D mining game. Each expedition starts at the surface with a new secret heat limit. Bring ore home before you overheat. Claim ore to trade, build the community foundry and craft permanent gear.

## Local play

Use Node 22.13+ and npm. Run `npm ci` and `npm run dev`, then open [the game](http://127.0.0.1:5173). Hold a block or use the arrow keys. Press R or tap Return to surface to secure the backpack.

The local server runs PostgreSQL through PGlite and deploys the Solidity contract on a private Ganache simulator. The demo account belongs to the browser session. Saves and simulated accounts live in the ignored `.data` directory. Use a regular window and a private window to play as two miners.

### Hidden blocks

Below 6 m, one of the next three fresh dirt blocks hides a general knowledge question. More appear after another 5–9 fresh dirt blocks. You need space in your backpack. Mining pauses until you answer correctly or use all four tries.

The five mine zones have 14 questions each. Difficulty increases at 21, 41, 61 and 101 m. A neural classifier runs on the game server without an external API key. It uses the answers and aliases in `server/questions.ts` and accepts common phrasing, spelling mistakes and swapped letters. Keep answers short. Numbers and chemical formulas need to match a known answer.

After four misses, the game shows the correct answer until you choose **Keep mining**. Attempts, earned draws and answer reviews survive a refresh.

A correct answer earns one draw. There is an 80% chance of stone, copper or iron and a 20% chance of crystal, obsidian or starcore. The mineral goes in your backpack. Return to the surface to keep it. Four misses leave your haul unchanged.

### Play on a phone

Keep `npm run dev` running in simulator mode. Run `npm run mobile` in a second terminal and open the printed network URL on a phone connected to the same Wi-Fi. The preview serves the built game and forwards game actions to the local simulator. Each browser has its own guest save. Press Ctrl+C in the second terminal to stop sharing.

## Two-player demo

1. Mine straight down three blocks as the first player, return, then mine one block on a second expedition and return. Claim both hauls in Pack.
2. As the second player, dig straight down six blocks, return and claim. In Market offer three stone for one copper.
3. Accept the offer as the first player. Craft a pickaxe in Forge. Start a new expedition to use it.

## Checks

- `npm test` runs game, PostgreSQL and Solidity regression tests.
- `npm run smoke` uses Chrome with two temporary profiles against the running local simulator.
- `npm run build` compiles the contract, checks TypeScript and creates the Vite client bundle.

## Hosted configuration

Serve the Vite build and the Node function at `/api/game` on the same origin. Set `DATABASE_URL` to a PostgreSQL database with permission to create the game table. The function creates the table on first use.

The contract source is [DigDeep.sol](contracts/DigDeep.sol). `npm run contract` outputs the ABI and bytecode in `server/artifact.json`. The constructor takes the public address of the reward issuer. For a configured contract, supply `KUB_CHAIN_ID` (testnet 25925), `KUB_CONTRACT`, and an issuer signing key in the server secret `KUB_ISSUER_KEY`. Keep signing material in the server secret store. A browser with an injected EVM wallet can link via a signed challenge and confirm transactions. A claim is bound to a chain, contract, wallet, item amounts and unique batch. The server validates dig actions and issues the claim. The contract manages balances, swaps, crafting and community progress.

Use separate databases and issuer accounts for each network. The local simulator and the hosted wallet flow have independent inventories.
