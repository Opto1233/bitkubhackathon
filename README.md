# Dig Deep

A 2D mining game. Each expedition starts at the surface with a new secret heat limit. Bring ore home before you overheat. Claim ore to trade, build the community foundry and craft permanent gear.

## Local play

Use Node 22.13+ and npm. Run `npm ci` and `npm run dev`, then open [the game](http://127.0.0.1:5173). Hold a block or use the arrow keys. Press R or tap Return to surface to secure the backpack.

The local server runs PostgreSQL through PGlite and deploys the Solidity contract on a private Ganache simulator. The demo account belongs to the browser session. Saves and simulated accounts live in the ignored `.data` directory. Use a regular window and a private window to play as two miners.

### Hidden blocks

Below 6 m, one of the next three fresh dirt blocks hides a general knowledge question. More appear after another 5–9 fresh dirt blocks. You need space in your backpack. Tap × to skip a question and resume mining without a mineral. Your backpack stays unchanged.

The five zones hold 1,128 questions (206, 227, 232, 232 and 231). Each guest sees every prompt in a zone before its cycle resets, even across expeditions. The picker alternates topics when possible. Each miss unlocks a stronger hint. The first clue stays visible, the second shows a partial spelling or number range, and the last narrows the missing letter or gives a simple calculation. Difficulty increases at 21, 41, 61 and 101 m. Answer checking runs locally on the server. It checks aliases first, then bounded spelling corrections, with a neural classifier for the original pool. No external API key is needed. Keep answers short. Numbers and chemical formulas need to match a known answer.

Keep prompts stable because saves reference them. The original questions live in `server/questions.ts`. Each additional row in `server/trivia.json` contains the topic, prompt, first-miss hint, review answer and optional aliases. The five arrays follow zone order. Factual references include [country data](https://github.com/mledoze/countries), [element data](https://github.com/Bowserinator/Periodic-Table-JSON) and [book metadata](https://github.com/benoitvallon/100-best-books). No remote downloads are needed to play.

After four misses, the game shows the correct answer until you choose **Keep mining**. Attempts, earned draws and answer reviews survive a refresh.

A correct answer earns one draw. The odds are 80% for stone, copper or iron, 19.5% for crystal or obsidian and 0.5% for legendary Bitkub Ore. The mineral goes in your backpack. Return to the surface to keep it. Four misses leave your haul unchanged.

### Bitkub Ore

Look for the green Bitkub mark from 41 m down. Each block has a 1 in 1,024 chance at 41–100 m and a 1 in 512 chance in the Abyss from 101 m. This ore never spreads into adjacent seams. The scanner prioritizes it over equipment parts.

Each ore you mine, collect with the magnet or draw adds 10 m to your current expedition’s hidden heat limit. Return safely to trade it or craft heat suit upgrades from level 7 onward. Bitkub Ore is an in-game material and carries no KUB payout. It uses the former Starcore item ID 5 to preserve existing balances, vouchers and offers.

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

## Cloudflare Workers and D1

The Cloudflare project `bitkubhackathon` builds from the repository root. Use `npm run build` and `npx wrangler deploy`. Wrangler serves `dist` and routes `/api/game` to `worker.ts`. The `DB` binding in `wrangler.jsonc` points to the game's D1 database. For a separate deployment, create a separate D1 database and replace the binding's name and ID. The first game request creates the table. This Worker uses D1 for saves and needs no PostgreSQL credentials.

Run `npm ci`, `npm run build` and `npx wrangler dev --local` for a local Worker with isolated D1 storage. Keep the nested Ganache `fsevents` dependency optional when updating the lockfile so Linux can install it. Run `npm test` for D1, PostgreSQL, gameplay and local blockchain tests.

Guest play works without KUB configuration. Wallet actions require a separately deployed contract and a server-side issuer. Never commit signing keys. Use separate storage for testnet and mainnet.

## Node and Vercel hosting

Serve the Vite build and the Node function at `/api/game` on the same origin. Set `DATABASE_URL` to a PostgreSQL database with permission to create the game table. The function creates the table on first use.

The contract source is [DigDeep.sol](contracts/DigDeep.sol). `npm run contract` outputs the ABI and bytecode in `server/artifact.json`. The constructor takes the public address of the reward issuer. For a configured contract, supply `KUB_CHAIN_ID` (testnet 25925), `KUB_CONTRACT`, and an issuer signing key in the server secret `KUB_ISSUER_KEY`. Keep signing material in the server secret store. A browser with an injected EVM wallet can link via a signed challenge and confirm transactions. A claim is bound to a chain, contract, wallet, item amounts and unique batch. The server validates dig actions and issues the claim. The contract manages balances, swaps, crafting and community progress.

Use separate databases and issuer accounts for each network. The local simulator and the hosted wallet flow have independent inventories.
