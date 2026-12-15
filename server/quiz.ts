import { randomInt } from 'node:crypto';
import { NeuralNetwork } from '@nlpjs/neural';
import { quizAttempts, rareChance, type Quiz } from '../shared.js';

// Each row labels one answer concept. Equivalent names train the same output.
export const questions: [string, string, ...string[]][] = [
  ['Which planet is known as the Red Planet?', 'Mars'],
  ['Which planet is the largest in our solar system?', 'Jupiter'],
  ['What force keeps the Moon in orbit around Earth?', 'gravity', 'gravitation'],
  ['What is the largest ocean on Earth?', 'Pacific', 'Pacific Ocean'],
  ['Which mountain has the highest summit above sea level?', 'Everest', 'Mount Everest', 'Mt Everest'],
  [
    'What is the capital of Thailand?',
    'Bangkok',
    'Krung Thep',
    'Krung Thep Maha Nakhon',
    'กรุงเทพ',
    'กรุงเทพมหานคร',
  ],
  ['Which country is home to the pyramids of Giza?', 'Egypt'],
  ['Which continent contains the Sahara Desert?', 'Africa'],
  ['Which mineral ranks 10 on the Mohs hardness scale?', 'diamond', 'diamonds'],
  ['Which mineral forms the writing core of a standard pencil?', 'graphite'],
  ['Which metal has the chemical symbol Au?', 'gold'],
  ['Which metal forms the outer skin of the Statue of Liberty?', 'copper'],
  ['Which gas do humans need from the air to breathe?', 'oxygen', 'O2'],
  ['Which organ pumps blood around the human body?', 'heart', 'human heart'],
  ['What is a young frog called before it grows legs?', 'tadpole', 'pollywog'],
  ['What sweet food do bees make from flower nectar?', 'honey'],
  ['Which Australian animal eats mostly eucalyptus leaves?', 'koala', 'koala bear', 'koalas'],
  ['What is a six-sided polygon called?', 'hexagon'],
  ['What is the positive square root of 81?', 'nine', '9'],
  [
    'How many years are in a century?',
    'one hundred',
    'a hundred',
    'hundred',
    '100',
    '100 years',
    'one hundred years',
  ],
  [
    'Which keyboard instrument usually has 88 black and white keys?',
    'piano',
    'grand piano',
    'upright piano',
  ],
  ['In chess, which piece moves in an L shape?', 'knight', 'knights'],
  ['Which racket sport uses a shuttlecock?', 'badminton'],
  ['What instrument uses a magnetic needle to show direction?', 'compass', 'magnetic compass'],
  ['Which planet is closest to the Sun?', 'Mercury'],
  ['What is the capital of Japan?', 'Tokyo', '東京'],
  ['Which black-and-white bear mainly eats bamboo?', 'panda', 'giant panda', 'panda bear'],
  ['What is the longest side of a right triangle called?', 'hypotenuse'],
  ['What is molten rock called while it is still underground?', 'magma'],
  ['Which city is home to the Eiffel Tower?', 'Paris'],
  ['What is the hardest substance in the human body?', 'enamel', 'tooth enamel', 'dental enamel'],
  ['Which language is primarily spoken in Brazil?', 'Portuguese', 'Brazilian Portuguese', 'Português'],
];

function normalize(text: string) {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .trim()
    .replace(/[’]/g, "'")
    .replace(/[.!?]+$/g, '')
    .replace(/\s+/g, ' ')
    .replace(/^(?:i think )?(?:the answer is |my answer is |it is |it's )?/, '')
    .replace(/^(?:the|a|an) /, '')
    .replace(/^mt\. /, 'mt ')
    .trim();
}

// Character pairs retain spelling and word order while tolerating typos in longer names.
function features(text: string) {
  const padded = '^' + text + '$';
  const input: Record<string, number> = {};
  for (let i = 1; i < padded.length; i++) input['pair:' + padded.slice(i - 1, i + 1)] = 1;
  const scale = 1 / Math.sqrt(Object.keys(input).length);
  for (const key of Object.keys(input)) input[key] = scale;
  return input;
}

const classifier = new NeuralNetwork({ iterations: 240, errorThresh: 0.000001 });
classifier.train(
  questions.flatMap(([prompt, ...names]) =>
    names.map((name) => ({ input: features(normalize(name)), output: { [prompt]: 1 } })),
  ),
);

export function correctAnswer(prompt: string, answer: string): boolean {
  const text = normalize(answer);
  const scores = classifier.run(features(text));
  if (!(scores[prompt] >= 0.62) || scores[prompt] < Math.max(...Object.values(scores))) return false;

  // Reject ambiguous lists, negations and arbitrary text outside the training vocabulary.
  // Short words and numbers are too easy to change into a different answer with one edit.
  const question = questions.find((row) => row[0] === prompt);
  return !!question?.slice(1).some((alias) => {
    const name = normalize(alias);
    if (name === text) return true;
    if (name.length < 6 || !/^[a-z]+$/.test(text) || !/^[a-z]+$/.test(name)) return false;
    return name[0] === text[0] && Math.abs(name.length - text.length) <= 1;
  });
}

export function newQuiz(previous?: string): Quiz {
  const available = questions.filter(([prompt]) => prompt !== previous);
  return { prompt: available[randomInt(available.length)][0], remaining: quizAttempts, phase: 'answer' };
}

export function drawMineral() {
  // Common: stone, copper, iron. Rare: crystal, obsidian, starcore.
  return randomInt(100) < rareChance ? randomInt(3, 6) : randomInt(3);
}
