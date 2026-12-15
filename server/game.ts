import { randomBytes } from 'node:crypto';
import { verifyMessage, getAddress, isAddress, type Address, type Hex } from 'viem';
import type { Command, Result } from '../shared.js';
import { width, shieldMeters, bitkubOre, count, capacity, answerLimit, emptyBag } from '../shared.js';
import { correctAnswer, drawMineral, solution } from './quiz.js';
import { collect, dig, expedition, visible, requireRule, type Run } from './mine.js';
import { makeChain, type Voucher } from './chain.js';
export type Player = {
  run: Run;
  best: number;
  pending: number[];
  wallet?: Address;
  voucher?: Voucher;
  challenge?: { message: string; time: number; wallet: Address };
};
export function newPlayer(): Player {
  return { run: expedition(), best: 0, pending: emptyBag() };
}
export type Chain = ReturnType<typeof makeChain>;
const transactionLengths: Record<string, number> = {
  claim: 0,
  createOffer: 4,
  acceptOffer: 1,
  cancelOffer: 1,
  craft: 1,
  contribute: 2,
};
export function finish(player: Player) {
  requireRule(player.run.result === 'mining', 'The expedition already ended.');
  requireRule(!player.run.quiz, 'Finish the hidden block before returning.');
  player.run.result = 'escaped';
  player.pending = player.pending.map((n, i) => n + player.run.bag[i]);
}
export async function act(
  player: Player,
  session: string,
  cmd: Command,
  chain: Chain,
): Promise<Result> {
  const { action } = cmd;
  const now = Date.now();
  const extra: Partial<Result> = {};
  const run = player.run;
  const miningAction =
    action === 'survey' ||
    action === 'shield' ||
    action === 'dig' ||
    action === 'answer' ||
    action === 'skipQuiz' ||
    action === 'draw' ||
    action === 'dismissReview';
  if (miningAction || action === 'return' || action === 'start') {
    requireRule(
      cmd.id === run.id && cmd.seq === run.seq,
      'Your mine changed in another tab. Refreshing.',
    );
  }
  const page = cmd.page ?? 0;
  requireRule(Number.isSafeInteger(page) && page >= 0 && page < 1000000, 'Invalid market page.');
  if (action === 'survey' || action === 'shield') {
    requireRule(run.result === 'mining' && !run.quiz, 'Resume mining first.');
    if (action === 'survey') {
      requireRule(!run.vein, 'One Solana scan per expedition.');
      // Finalized Solana Clock snapshot captured on 2026-12-15. Never trust client slots.
      const liveSlot = await chain.readSlot().catch(() => undefined);
      const slot = liveSlot ?? 481767546;
      run.vein = {
        ...(!liveSlot ? { archived: true } : {}),
        slot,
        depth: Math.max(7, run.depth + 4) + (slot % 4),
        x: Math.min(width - 2, Math.max(1, run.x + (Math.floor(slot / 4) % 5) - 2)),
      };
    } else {
      requireRule(
        player.wallet && chain.info.network === 'KUB Mainnet',
        'Link a KUB Mainnet wallet first.',
      );
      requireRule(!run.shield, 'Heat shield already active.');
      requireRule(
        await chain.holdsUsdt(player.wallet),
        'No USDT detected on the linked KUB wallet.',
      );
      run.shield = true;
      run.limit += shieldMeters;
    }
    run.seq++;
  } else if (action === 'dig') {
    const before = run.bag[bitkubOre];
    dig(run, cmd.dir!, now);
    if (run.bag[bitkubOre] > before) extra.minedBitkub = run.bag[bitkubOre] - before;
    player.best = Math.max(player.best, run.depth);
  } else if (action === 'answer') {
    const quiz = run.quiz;
    requireRule(run.result === 'mining' && quiz?.phase === 'answer', 'No question is waiting.');
    const text = cmd.answer;
    requireRule(
      typeof text === 'string' && text.trim() && text.length <= answerLimit,
      'Enter a short answer first.',
    );
    if (correctAnswer(quiz.prompt, text)) {
      run.quiz = { prompt: quiz.prompt, remaining: quiz.remaining, phase: 'draw' };
    } else if (--quiz.remaining === 0) {
      run.quiz = { ...quiz, phase: 'review', solution: solution(quiz.prompt) };
    }
    run.seq++;
  } else if (action === 'skipQuiz' || action === 'dismissReview') {
    const skip = action === 'skipQuiz';
    requireRule(
      run.result === 'mining' && run.quiz?.phase === (skip ? 'answer' : 'review'),
      skip ? 'No question to skip.' : 'No answer to review.',
    );
    delete run.quiz;
    run.seq++;
  } else if (action === 'draw') {
    requireRule(run.result === 'mining' && run.quiz?.phase === 'draw', 'Answer correctly to draw.');
    requireRule(count(run.bag) < capacity(run.gear), 'Backpack full.');
    const mineral = drawMineral();
    collect(run, mineral);
    delete run.quiz;
    run.seq++;
    extra.drawn = mineral;
  } else if (action === 'return') {
    finish(player);
  } else if (action === 'challenge') {
    requireRule(
      !chain.local && chain.info.network !== 'Offline' && isAddress(cmd.address || ''),
      'Select a wallet.',
    );
    const wallet = getAddress(cmd.address!);
    const message = [
      'Link this wallet to your Dig Deep mining session.',
      wallet,
      chain.info.network,
      randomBytes(20).toString('hex'),
    ].join('\n');
    player.challenge = { message, wallet, time: now };
    extra.challenge = message;
  } else if (action === 'connect') {
    if (chain.local) player.wallet = (await chain.local.account(session)).address;
    else {
      const proof = player.challenge;
      requireRule(
        proof &&
          now - proof.time < 300000 &&
          cmd.signature &&
          (await verifyMessage({
            message: proof.message,
            address: proof.wallet,
            signature: cmd.signature as Hex,
          })),
        'Wallet verification expired. Try again.',
      );
      player.wallet = proof.wallet;
      delete player.challenge;
    }
  } else if (action === 'logout') {
    delete player.wallet;
    delete player.challenge;
  } else if (action === 'start') {
    requireRule(run.result !== 'mining', 'Finish the current expedition first.');
    const gear = player.wallet ? (await chain.profile(player.wallet)).gear : undefined;
    player.run = expedition(gear);
    player.run.quizHistory = run.quizHistory;
    player.run.previousPrompt = run.previousPrompt;
  } else if (action !== 'state') {
    requireRule(
      Object.hasOwn(transactionLengths, action) && player.wallet,
      'Connect to access the market and forge.',
    );
    const args = cmd.args ?? [];
    requireRule(
      Array.isArray(args) &&
        args.length === transactionLengths[action] &&
        args.every((n) => Number.isSafeInteger(n) && n >= 0),
      'Invalid quantities.',
    );
    if (action === 'claim' && !player.voucher) {
      requireRule(count(player.pending) > 0, 'No ore waiting to claim.');
      player.voucher = {
        batch: ('0x' + randomBytes(32).toString('hex')) as Hex,
        wallet: player.wallet,
        amounts: player.pending,
      };
      player.pending = emptyBag();
    }
    Object.assign(extra, await chain.submit(session, player.wallet, action, args, player.voucher));
  }
  if (!miningAction && action !== 'challenge' && player.wallet) {
    try {
      if (player.voucher && (await chain.claimed(player.voucher.batch))) delete player.voucher;
      extra.economy = await chain.profile(player.wallet, page);
    } catch {
      extra.warning = 'Chain refresh failed. Reopen your pack to retry.';
    }
  }
  if (player.voucher && player.wallet && player.voucher.wallet !== player.wallet)
    extra.warning =
      'A pending claim belongs to ' +
      player.voucher.wallet +
      '. Reconnect that account to finish it.';
  const pending = player.pending.map((v, i) => v + (player.voucher?.amounts[i] || 0));
  return {
    mine: visible(player.run),
    best: player.best,
    pending,
    wallet: player.wallet || '',
    ...chain.info,
    ...extra,
  };
}
