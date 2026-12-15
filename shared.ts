// Keep the former Starcore slot in existing bags, market offers and Solidity recipes.
export const bitkubOre = 5;
export const bitkubHeatBonus = 10;
export const items = [
  'Stone',
  'Copper',
  'Iron',
  'Crystal',
  'Obsidian',
  'Bitkub Ore',
  'Drill head',
  'Coil',
  'Prism lens',
];
export const colors = [
  '#b3c9e3',
  '#ff984a',
  '#edf6ff',
  '#40ebed',
  '#ae8afb',
  '#47ffa6',
  '#ff7072',
  '#f7bf76',
  '#92f3bc',
];
export const equipment = ['Pickaxe', 'Heat suit', 'Backpack', 'Ore scanner', 'Mining magnet'];
export const effects = [
  'Dig faster through hard rock',
  'Withstand deeper heat',
  'Carry 40 more items',
  'Reveal deeper deposits',
  'Gather ore on either side',
];
export const maxLevels = [3, Infinity, Infinity, 1, 1];
export const zones = [
  'Grassland Caves',
  'Iron Caverns',
  'Crystal Caves',
  'Volcanic Depths',
  'The Abyss',
];
export const region = (depth: number) =>
  depth <= 20 ? 0 : depth <= 40 ? 1 : depth <= 60 ? 2 : depth <= 100 ? 3 : 4;
export const width = 17;
export const emptyBag = () => items.map(() => 0);
export const count = (bag: number[]) => bag.reduce((sum, v) => sum + v, 0);
export const capacity = (gear: number[]) => 90 + 40 * gear[2];
export const cityGoals = [60, 35, 15];
export function recipe(id: number, level: number): number[][] {
  const n = level + 1;
  switch (id) {
    case 0:
      return level === 0
        ? [
            [0, 4],
            [1, 2],
          ]
        : level === 1
          ? [
              [1, 8],
              [2, 4],
            ]
          : [
              [2, 12],
              [3, 4],
              [6, 1],
            ];
    case 1:
      return [
        [1, 4 * n],
        [2, 2 * n],
        ...(level >= 2 ? [[3, n]] : []),
        ...(level >= 4 ? [[4, n]] : []),
        ...(level >= 6 ? [[bitkubOre, 1]] : []),
      ];
    case 2:
      return [
        [0, 6 * n],
        [1, 2 * n],
      ];
    case 3:
      return [
        [2, 4],
        [3, 2],
        [8, 1],
      ];
    case 4:
      return [
        [4, 2],
        [6, 1],
        [7, 1],
        [8, 1],
      ];
    default:
      return [
        [1, 22],
        [2, 12],
        [3, 6],
      ];
  }
}
export type Dir = 'left' | 'right' | 'down';
export type Cell = number; // -2 cleared, -1 ordinary dirt, otherwise item id
export const quizAttempts = 4;
export const commonChance = 80;
export const bitkubChance = 0.5;
export const rareChance = 100 - commonChance - bitkubChance;
export const answerLimit = 80;
export const quizLevels = ['Easy', 'Medium', 'Hard', 'Expert', 'Master'] as const;
export type Quiz = { prompt: string; remaining: number } & (
  { phase: 'answer'; hint?: string; extraHint?: string } | { phase: 'draw' } | { phase: 'review'; solution: string }
);
export const solanaClock = 'SysvarC1ock11111111111111111111111111111111';
// Builder Hub kits/defi-master.md §12, Bridged Tether USD on KUB (6 decimals).
export const kubUsdt = '0x21CdC3706B8C7B1836Df0E533Dd884069521350B';
export const shieldMeters = 5;
export type Mine = {
  vein?: { archived?: boolean; slot: number; depth: number; x: number };
  shield?: boolean;
  quiz?: Quiz;
  id: string;
  seq: number;
  x: number;
  depth: number;
  rows: Cell[][];
  top: number;
  bag: number[];
  gear: number[];
  delay: number;
  result: 'mining' | 'escaped' | 'overheated';
};
export type Offer = {
  id: number;
  maker: string;
  give: number;
  amount: number;
  want: number;
  price: number;
};
export type Economy = {
  address: string;
  owned: number[];
  gear: number[];
  city: number[];
  offers: Offer[];
  more: boolean;
};
export type View = {
  mine: Mine;
  best: number;
  pending: number[];
  wallet: string;
  economy?: Economy;
  network: 'Local EVM' | 'KUB Testnet' | 'KUB Mainnet' | 'Offline';
  chainId: number;
  hash?: string;
  warning?: string;
};
export type Action =
  | 'state'
  | 'survey'
  | 'shield'
  | 'dig'
  | 'answer'
  | 'draw'
  | 'skipQuiz'
  | 'dismissReview'
  | 'return'
  | 'start'
  | 'connect'
  | 'challenge'
  | 'logout'
  | 'claim'
  | 'createOffer'
  | 'acceptOffer'
  | 'cancelOffer'
  | 'craft'
  | 'contribute';
export type Command = {
  action: Action;
  dir?: Dir;
  answer?: string;
  seq?: number;
  id?: string;
  address?: string;
  signature?: string;
  args?: number[];
  page?: number;
};
export type Result = View & {
  drawn?: number;
  minedBitkub?: number;
  challenge?: string;
  tx?: { to: string; data: string; from: string };
};
