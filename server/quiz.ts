import { createHash, randomInt } from 'node:crypto';
import { NeuralNetwork } from '@nlpjs/neural';
import { bitkubChance, bitkubOre, commonChance, quizAttempts, region, type Quiz } from '../shared.js';
import { hints, originalPools, questionPools, topics } from './questions.js';

export const questions = questionPools.flat();
const bank = new Map(questions.map((row) => [row[0], row]));

export function solution(prompt: string) {
  const row = bank.get(prompt);
  if (!row) throw new Error('Unknown quiz prompt');
  return row[1];
}

export function visibleQuiz(quiz?: Quiz): Quiz | undefined {
  if (quiz?.phase !== 'answer' || quiz.remaining === quizAttempts) return quiz;
  const hint = hints.get(quiz.prompt);
  if (quiz.remaining === quizAttempts - 1) return { ...quiz, hint };
  return { ...quiz, hint, extraHint: strongerHint(solution(quiz.prompt), quiz.remaining === 1) };
}

// Derive the current clue from the saved attempt count. Future clues stay on the server.
function strongerHint(answer: string, finalTry: boolean) {
  const number = answer.replaceAll(',', '').match(/^(\d+)(?: years|°)?$/);
  if (number) {
    const value = Number(number[1]);
    const start = Math.floor(value / 5) * 5;
    return finalTry ? `One less than ${value + 1}.` : `Try a number from ${start} to ${start + 4}.`;
  }

  // Keep spaces, punctuation and accents so names stay readable.
  const letters = answer.match(/\p{L}/gu)!;
  const gap = Math.min(letters.length - 1, Math.ceil(letters.length / 2));
  let index = 0;
  const pattern = answer.replace(/\p{L}/gu, (letter) => {
    const position = index++;
    return position < gap || (finalTry && position !== gap) ? letter : '_';
  });
  if (!finalTry) return pattern;

  // Even a two-letter answer gets a new clue on the last try.
  const missing = letters[gap].toUpperCase();
  const options = 'AEIOU'.includes(missing) ? 'AEIOU' : 'STNRL';
  const alternative = options[(options.indexOf(missing) + 1) % options.length];
  return `${pattern} · Fill in ${[missing, alternative].sort().join(' or ')}`;
}

function normalize(text: string) {
  return text
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’']/g, '')
    .replace(/(\d),(?=\d{3}\b)/g, '$1')
    .replace(/([a-z])-(?=[a-z])/g, '$1 ')
    .replace(/[“”",!?;:]/g, ' ')
    .replace(/\.(?!\d)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Allow conversational wrappers and restating the prompt on either side of an answer.
// Match the whole remaining phrase so listing several guesses doesn't win a draw.
function response(prompt: string, answer: string) {
  const text = normalize(answer)
    .replace(
      /^(?:i (?:think|guess|believe|would say|say)|id (?:say|go with)|im (?:guessing|pretty sure)|maybe|probably|pretty sure) /,
      '',
    )
    .replace(
      /^(?:(?:the|my) (?:answer|best guess|guess) (?:is |would be |might be )?|(?:it|that|this) (?:is|could be|would be|might be|must be|should be) |its |thats )/,
      '',
    )
    .replace(/^(?:maybe|probably|definitely) /, '')
    .replace(/ (?:i think|i guess|for sure|is my (?:answer|guess))$/, '');
  const parts = text.split(' is ');
  if (parts.length !== 2) return text;
  const words = new Set(normalize(prompt).split(' '));
  const repeatsPrompt = (part: string) => part.split(' ').every((word) => words.has(word));
  if (repeatsPrompt(parts[0])) return parts[1];
  if (repeatsPrompt(parts[1])) return parts[0];
  return text;
}

function compact(text: string) {
  return text.replace(/^(?:the|an|a) /, '').replace(/\s/g, '');
}

// Letters plus adjacent pairs help classify names even when two letters are swapped.
function features(text: string) {
  const padded = '^' + text + '$';
  const input: Record<string, number> = {};
  for (let i = 1; i < padded.length; i++) {
    input['pair:' + padded.slice(i - 1, i + 1)] = 1;
    if (i <= text.length) input['letter:' + padded[i]] = 0.65;
  }
  const scale = 1 / Math.hypot(...Object.values(input));
  for (const key of Object.keys(input)) input[key] *= scale;
  return input;
}

const aliases = new Map(
  questions.map(
    ([prompt, ...names]) =>
      [prompt, [...new Set(names.map((name) => compact(normalize(name))))]] as const,
  ),
);
// One swap can break every interior letter pair of a short answer (e.g. Mras).
// Include these swaps in training, but still check distance against real names.
function trainingForms(name: string) {
  if (!/^[a-z]{4,5}$/.test(name)) return [name];
  const forms = new Set([name]);
  for (let i = 1; i < name.length; i++) {
    forms.add(name.slice(0, i - 1) + name[i] + name[i - 1] + name.slice(i + 1));
  }
  return [...forms];
}
// Keep the neural model bounded. Multiple later prompts may share the same answer.
const trained = new Set(originalPools.flat().map(([prompt]) => prompt));
const knownAnswers = new Set(Array.from(aliases.values()).flat());
const classifier = new NeuralNetwork({ iterations: 240, errorThresh: 0.000001 });
classifier.train(
  Array.from(aliases)
    .filter(([prompt]) => trained.has(prompt))
    .flatMap(([prompt, names]) =>
      names
        .flatMap(trainingForms)
        .map((name) => ({ input: features(name), output: { [prompt]: 1 } })),
    ),
);

// Bounded spelling tolerance, including adjacent transpositions. Numbers, formulas
// and very short names require a known form, so e.g. 101 can't pass for 100.
function closeSpelling(text: string, name: string) {
  if (text === name) return true;
  if (Math.min(name.length, text.length) < 4 || !/^[a-z]+$/.test(name) || !/^[a-z]+$/.test(text))
    return false;
  if (name.length <= 6 && text[0] !== name[0] && !text.startsWith(name[1] + name[0])) return false;
  const max = name.length >= 8 ? 2 : 1;
  if (Math.abs(text.length - name.length) > max) return false;
  const costs = Array.from({ length: text.length + 1 }, (_, i) =>
    Array.from({ length: name.length + 1 }, (_, j) => i || j),
  );
  for (let i = 1; i <= text.length; i++) {
    for (let j = 1; j <= name.length; j++) {
      costs[i][j] = Math.min(
        costs[i - 1][j] + 1,
        costs[i][j - 1] + 1,
        costs[i - 1][j - 1] + Number(text[i - 1] !== name[j - 1]),
      );
      if (i > 1 && j > 1 && text[i - 1] === name[j - 2] && text[i - 2] === name[j - 1])
        costs[i][j] = Math.min(costs[i][j], costs[i - 2][j - 2] + 1);
    }
  }
  return costs[text.length][name.length] <= max;
}

export function correctAnswer(prompt: string, answer: string) {
  const phrase = response(prompt, answer);
  if (!phrase || /\b(?:not|no|never|isnt|or|neither|nor)\b/.test(phrase)) return false;
  const text = compact(phrase);
  const names = aliases.get(prompt);
  if (!names) return false;
  if (names.includes(text)) return true;
  // Never auto-correct another valid answer, e.g. Iran to Iraq.
  if (knownAnswers.has(text) || !names.some((name) => closeSpelling(text, name))) return false;
  if (!trained.has(prompt)) return true;
  const scores = classifier.run(features(text));
  return scores[prompt] >= 0.25 && scores[prompt] >= Math.max(...Object.values(scores));
}

// Compact, stable IDs keep saves small and survive reordering the question bank.
const decks = questionPools.map((pool) =>
  pool.map(([prompt]) => ({
    prompt,
    topic: topics.get(prompt),
    id: createHash('sha256').update(prompt).digest('hex').slice(0, 12),
  })),
);
export type QuizHistory = Record<number, string[]>;

export function newQuiz(depth: number, previous?: string, history: QuizHistory = {}): Quiz {
  const zone = region(depth);
  const deck = decks[zone];
  const seen = new Set(history[zone]);
  const last = deck.find((card) => card.id === history[zone]?.at(-1));
  // Older saves only recorded the previous prompt.
  if (!last && previous) {
    const prior = deck.find((card) => card.prompt === previous);
    if (prior) seen.add(prior.id);
  }
  let available = deck.filter((card) => !seen.has(card.id));
  if (!available.length) {
    seen.clear();
    available = deck.filter((card) => card !== last && card.prompt !== previous);
  }
  const previousTopic = topics.get(previous ?? '') ?? last?.topic;
  const varied = available.filter((card) => card.topic !== previousTopic);
  const choices = varied.length ? varied : available;
  const card = choices[randomInt(choices.length)];
  history[zone] = [...seen, card.id];
  return { prompt: card.prompt, remaining: quizAttempts, phase: 'answer' };
}

export function drawMineral(roll = randomInt(1000)) {
  // Roll in tenths of a percent, then choose uniformly within the tier.
  if (roll < bitkubChance * 10) return bitkubOre;
  return roll < (100 - commonChance) * 10 ? randomInt(3, bitkubOre) : randomInt(3);
}
