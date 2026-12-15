import { randomInt } from 'node:crypto';
import { NeuralNetwork } from '@nlpjs/neural';
import { quizAttempts, rareChance, region, type Quiz } from '../shared.js';
import { questionPools } from './questions.js';

export const questions = questionPools.flat();
const bank = new Map(questions.map((row) => [row[0], row]));

export function solution(prompt: string) {
  const row = bank.get(prompt);
  if (!row) throw new Error('Unknown quiz prompt');
  return row[1];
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
const classifier = new NeuralNetwork({ iterations: 240, errorThresh: 0.000001 });
classifier.train(
  Array.from(aliases).flatMap(([prompt, names]) =>
    names.flatMap(trainingForms).map((name) => ({ input: features(name), output: { [prompt]: 1 } })),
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
  const scores = classifier.run(features(text));
  if (!(scores[prompt] >= 0.25) || scores[prompt] < Math.max(...Object.values(scores))) return false;
  return aliases.get(prompt)?.some((name) => closeSpelling(text, name)) ?? false;
}

export function newQuiz(depth: number, previous?: string): Quiz {
  const choices = questionPools[region(depth)].filter(([prompt]) => prompt !== previous);
  return { prompt: choices[randomInt(choices.length)][0], remaining: quizAttempts, phase: 'answer' };
}

export function drawMineral() {
  // Common: stone, copper, iron. Rare: crystal, obsidian, starcore.
  return randomInt(100) < rareChance ? randomInt(3, 6) : randomInt(3);
}
