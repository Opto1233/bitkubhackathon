import { bitkubOre, colors } from '../shared';
type Brush = CanvasRenderingContext2D;
const ink = '#19172b';
function box(c: Brush, x: number, y: number, w: number, h: number, color: string) {
  c.fillStyle = color;
  c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}
function stamp(c: Brush, rows: string[], palette: Record<string, string>, x: number, y: number) {
  rows.forEach((line, j) =>
    [...line].forEach((v, i) => {
      if (palette[v]) box(c, x + i, y + j, 1, 1, palette[v]);
    }),
  );
}
const palette: Record<string, string> = {
  k: ink,
  w: '#fff4d4',
  g: '#ffc33e',
  y: '#ffea7c',
  o: '#dc7627',
  b: '#94492c',
  d: '#542e32',
  s: '#96a7bc',
  h: '#526280',
  a: '#adbfd0',
  l: '#f9fcff',
  c: '#54e4f1',
  t: '#2b99ba',
  r: '#df5050',
  p: '#9a79ff',
  n: '#395384',
  f: '#fbad6b',
  v: '#536bc1',
  u: '#6fac34',
};
const icons: Record<string, string[]> = {
  mine: [
    '....kkkkkk.....',
    '..kkwllllsk....',
    '.kwssaaasask...',
    'ksskkkhhahask..',
    'kk....kgkhhsk..',
    '.....kgokkhsak.',
    '....kgok..khak.',
    '...kgok...khsk.',
    '..kgok.....khk.',
    '.kgok......khk.',
    'kgok........kk.',
    'kok............',
    'kk.............',
  ],
  pack: [
    '.....kkkkk.....',
    '....kgggggk....',
    '...kkdkkkdkk...',
    '..kyggggggook..',
    '..kggggggoobk..',
    '..kgoowwwobdk..',
    '.kkbobgggbbdkk.',
    'kookbdddddbkoobk',
    'kgokbyyyyobkogbk',
    'kbokogggggokbobk',
    'kdokobbgbbokbdbk',
    '.kkkgogggbbkkk.',
    '..kbooooobbdk..',
    '...kkkkkkkkk...',
  ],
  forge: [
    '.....k...k.....',
    '....krk.kok....',
    '..k.kogkgok....',
    '..krgoyyyrk....',
    '..krogyygork...',
    '...kkkkkkkkkkk.',
    'kkklwwwwwwwwwsk',
    'kssssssassssshk',
    '.kshhhhhhhhhhk.',
    '..kkkshhhkkkk..',
    '....ksahhk.....',
    '...kasshhhk....',
    '..kwsssshhhk...',
    '..kkkkkkkkkk...',
  ],
  market: [
    '..kkkkkkkkkkk..',
    '..krwrrwwrrwk..',
    '.krrwrrwwrrwwk.',
    '.krwwrrwwrrwwk.',
    'krrwwrrwwrrwwrk',
    'krrowrrwwrrwwrk',
    '.kkdkkkddkkdkk.',
    '..kgk.....kgk..',
    '..kgk..kykkgk..',
    '..kok.kyggkok..',
    '.kgggggggggggk.',
    '.kobbboobbbook.',
    '.kogggogggogok.',
    '.kkkkkkkkkkkkk.',
  ],
  city: [
    '.......k.......',
    '.......krrrk...',
    '.......krkk....',
    '...k..ksk..k...',
    '..kvk.klk.kvk..',
    '.kvvkkssskkvvk.',
    'kknnkksgskknnkk',
    'kssk.hsssh.kssk',
    'ksgkksswsskkgsk',
    'ksswsssssawsssk',
    'kshsskkksshshsk',
    'kssskgggksssssk',
    'kasskgogkssahsk',
    'kkkkkkkkkkkkkkk',
  ],
  sound: [
    '........k.....',
    '.......kwk....',
    '......kwwk..k.',
    '..kkkkwwwk...k',
    '.kwwwwwwwk.k.k',
    '.kwwwwwwwk.k.k',
    '.kwwwawwwk.k.k',
    '..kkkkaawk...k',
    '......kask..k.',
    '.......khk....',
    '........k.....',
  ],
  mute: [
    '.......k.......',
    '......kwk......',
    '.....kwwk.k...k',
    '..kkkwwwk..k.k.',
    '.kwwwwwwk...k..',
    '.kwwwwwwk..k.k.',
    '.kwwwwwwk.k...k',
    '..kkkswwk......',
    '.....kask......',
    '......kk.......',
  ],
  guest: [
    '....kkkkkk....',
    '...kgyyyggk...',
    '..kgggwwggok..',
    '..kggoacoook..',
    '.kyyyyyggggok.',
    '.kkkkkkkkkkkk.',
    '..kdbfffffkk..',
    '..kdfkffkfk...',
    '..kbfkffkfk...',
    '...kfffook....',
    '..kkbbffbkk...',
    '.kvvubbbuuvk..',
    '.kknnvvvnnkk..',
  ],
  arrow: [
    '......gg......',
    '.....gyyg.....',
    '....gywwyg....',
    '...gywwwwyg...',
    '..ggggyygggg..',
    '.....gyyg.....',
    '.....gyyg.....',
    '.....gyyg.....',
    '.....goog.....',
  ],
};
const cache = new Map<string, string>();
export function icon(name: string) {
  const existing = cache.get(name);
  if (existing) return existing;
  const el = document.createElement('canvas');
  const size = name === 'item' + bitkubOre ? 32 : 16;
  el.width = el.height = size;
  const ctx = el.getContext('2d')!;
  if (name.startsWith('item')) ore(ctx, size / 2, size / 2, Number(name.slice(4)));
  else {
    const rows = icons[name] || icons.mine;
    stamp(ctx, rows, palette, Math.floor((16 - rows[0].length) / 2), Math.floor((16 - rows.length) / 2));
  }
  const url = el.toDataURL();
  cache.set(name, url);
  return url;
}
const suit = [
  '.........kkkkkkk........',
  '.......kkgyyyyggkk......',
  '......kgyyyggggggok.....',
  '.....koyyggggggkkkkk....',
  '.....koyggggggkgwwck....',
  '.....kooggggggkglwck....',
  '....kgyyyyyyyyykkkkgk...',
  '....kgggggggggggggggk...',
  '.....kkbbbbbbbbbbkkk....',
  '......kdddfwffffffk.....',
  '.....kkdbffkkfffkkk.....',
  '.....kfbfffkkfffkkk.....',
  '.....kffbfffffffffk.....',
  '...kkkddbbffboooobk.....',
  '..kogkkbbbbbffffbk......',
  '..kggkvvvbbbbbbbk.......',
  '..kbbkvvvlvvvvvlk.......',
  '..kggknnvsgvvvsgk.......',
  '..kbbkfffnvvvvvnk.......',
  '...kkkfffnbbggbbk.......',
  '......kkkvvvnvvvk.......',
  '.......knnnnknnnk.......',
  '......kbbbdkkbbbdk......',
  '......kkkkkkkkkkkk......',
];
export function miner(c: Brush, x: number, y: number, facing: number, swing: number, t: number) {
  c.save();
  c.translate(Math.round(x), Math.round(y));
  c.scale(facing, 1);
  box(c, -9, -1, 20, 2, '#1b14266b');
  c.translate(0, Math.round(Math.sin(t / 350) * 0.6) - Math.round(swing * 2));
  stamp(c, suit, palette, -13, -24);
  c.save();
  c.translate(6, -5);
  c.rotate(1.26 * swing);
  stamp(c, icons.mine, palette, -1, -12);
  c.restore();
  box(c, 2, -7, 6, 4, ink);
  box(c, 3, -7, 4, 3, palette.f);
  c.restore();
}
// A cut emerald with the two opposing halves of the Bitkub mark on its face.
// The same pixel sprite is used on the mine wall and in the inventory.
const bitkubHalf = [
  '.......g.....',
  '......ggg....',
  '.....ggggg...',
  '....ggg.ggg..',
  '...ggg...ggg.',
  '..ggg.....ggg',
  '.ggg..ggg....',
  'ggg..ggggg...',
  'ggg..ggggg...',
  '.ggg..ggg....',
  '..ggg........',
  '...ggg.......',
  '....ggg......',
  '.....ggg.....',
  '......gg.....',
  '.......g.....',
];
function bitkubGem(c: Brush, x: number, y: number) {
  c.save();
  c.translate(x, y);
  for (let j = -15; j < 15; j++) {
    const inset = Math.max(0, Math.abs(j + 0.5) - 6.5);
    const left = -16 + inset;
    box(c, left, j, -2 * left, 1, '#071522');
    if (Math.abs(j + 0.5) > 13) continue;
    box(c, left + 1, j, -2 * left - 2, 1, j < -8 ? '#89ffcd' : '#008a69');
    box(c, left + 2, j, -2 * left - 4, 1, j < 0 ? '#00c386' : '#005947');
    if (Math.abs(j + 0.5) < 10) box(c, left + 3, j, -2 * left - 6, 1, '#062a2c');
  }
  for (let side = 0; side < 2; side++) {
    stamp(c, bitkubHalf, { g: '#27ff91' }, -12, -8);
    c.rotate(Math.PI);
  }
  box(c, -7, -13, 5, 1, '#effff9');
  box(c, -10, -10, 2, 2, '#effff9');
  box(c, 5, 10, 3, 1, '#00d595');
  c.restore();
}
export function ore(c: Brush, x: number, y: number, id: number) {
  if (id === bitkubOre) return bitkubGem(c, x, y);
  const fill = colors[id] || '#e79352';
  const dark = [
    '#566683',
    '#a44022',
    '#8592ba',
    '#0b8b9b',
    '#53329c',
    '#005947',
    '#9b2731',
    '#ad6430',
    '#429889',
  ][id];
  const shape =
    id === 0
      ? [
          '..kkkkk...',
          '.klggggk..',
          'klggggggk.',
          'kgggggggdk',
          'kgggggdddk',
          'kgggdddddk',
          '.kddddddk.',
          '..kkkkkk..',
        ]
      : id === 1
        ? [
            '...kkk...',
            '..kllgk..',
            '.klggggk.',
            'klgggggdk',
            'kgggggddk',
            '.kgdgddk.',
            '..kdddk..',
            '...kkk...',
          ]
        : [
            '....k....',
            '...klk...',
            '..klggk..',
            '.klgggdk.',
            'klgggggdk',
            'kgggggddk',
            '.kgggddk.',
            '..kgddk..',
            '...kdk...',
            '....k....',
          ];
  stamp(c, shape, { k: '#402430', d: dark, g: fill, l: '#fffbdc' }, x - 5, y - 4);
  if (id >= 6) box(c, x - 1, y - 1, 2, 3, ink);
}
export function random(seed: number) {
  let n = seed | 0;
  return () => {
    n = (Math.imul(n, 1664525) + 1013904223) | 0;
    return (n >>> 0) / 4294967296;
  };
}

function pine(c: Brush, x: number, y: number, h: number, light: string, dark: string) {
  box(c, x - 1, y - h * 0.75, 3, h * 0.76, dark);
  for (let i = 0; i < 5; i++) {
    const size = Math.ceil(h * (0.21 + i * 0.025));
    for (let v = 0; v < size; v++) {
      const w = Math.ceil(v * 0.63);
      const top = y - h + i * h * 0.152 + v;
      box(c, x - w, top, w * 2 + 1, 1, dark);
      if (v < size - 2) box(c, x - w, top, w + Math.cos(v * 0.7) * w * 0.6, 1, light);
    }
  }
}
function mountain(c: Brush, x: number, y: number, h: number, w: number, colors: string[]) {
  for (let i = -w; i <= w; i++) {
    const progress = Math.abs(i) / w;
    const height = Math.floor(h * (1 - progress) + Math.sin(i / 3) * 1.5 + Math.cos(i / 7) * 2);
    if (height <= 0) continue;
    const top = y - height;
    box(c, x + i, top, 1, height, i > 0 ? colors[0] : colors[1]);
    const snow = Math.floor(h * (0.31 - progress) + Math.cos(i * 0.48) * 2 + Math.sin(i * 0.21) * 3);
    if (snow > 0) box(c, x + i, top, 1, snow, i > 0 ? '#c1e7ef' : '#fffce2');
    if (i > 0 && progress < 0.55)
      box(
        c,
        x + i,
        top + Math.max(0, snow),
        1,
        Math.min(height * 0.48, Math.abs(Math.sin(i / 6) * 7)),
        colors[1],
      );
  }
}
function cloud(c: Brush, x: number, y: number, s: number) {
  for (let i = -s; i < s; i++) {
    const h = Math.floor(
      Math.max(
        0,
        Math.min(s - Math.abs(i), s * (0.3 + 0.13 * Math.sin(i * 0.25) + 0.055 * Math.sin(i * 0.6))),
      ),
    );
    if (h > 0) {
      box(c, x + i, y - h, 1, h, '#fff9df');
      box(
        c,
        x + i,
        y - Math.min(h, 3 + Math.sin(i * 0.19)),
        1,
        Math.min(h, 3 + Math.sin(i * 0.19)),
        '#f7e2c1',
      );
    }
  }
}
function timber(c: Brush, x: number, y: number, w: number, h: number) {
  box(c, x, y, w, h, '#332034');
  box(c, x + 1, y + 1, w - 2, h - 2, '#88432f');
  box(c, x + 1, y + 1, w > h ? w - 2 : 1, w > h ? 1 : h - 2, '#e6994e');
  box(c, x + 1, y + 2, w > h ? w - 2 : 1, w > h ? 1 : h - 3, '#bd693d');
  box(c, x + w - 3, y + 2, 1, 1, '#4b2530');
}
function beam(c: Brush, x: number, y: number, len: number, sign: number) {
  for (let j = 0; j < len; j++) box(c, x + j * sign, y + j, 5, 1, '#4c2930');
  for (let j = 0; j < len; j++) box(c, x + 1 + j * sign, y + j, 2, 1, '#bb6638');
}
function mineEntrance(c: Brush, x: number, y: number) {
  for (let i = -37; i < 38; i++) {
    const h = Math.round(40 - (i * i) / 37 + Math.cos(i * 0.6) * 1.7);
    box(c, x + i, y - h, 1, h, '#352633');
    box(c, x + i, y - h + 1, 1, h - 1, '#696079');
    box(c, x + i, y - h + 3, 1, h - 3, '#433a54');
  }
  box(c, x - 16, y - 29, 33, 29, '#171326');
  box(c, x - 12, y - 24, 26, 24, '#0c0d19');
  for (const k of [-21, 16]) timber(c, x + k, y - 33, 6, 34);
  beam(c, x - 10, y - 31, 12, -1);
  beam(c, x + 6, y - 31, 12, 1);
  timber(c, x - 26, y - 36, 53, 8);
  for (const k of [-17, 18]) box(c, x + k, y - 33, 2, 2, '#3c2430');
  for (let i = 0; i < 4; i++) box(c, x - 11 - i, y - 8 + i * 2, 23 + i * 2, 1, '#ad6544');
  for (let i = 0; i < 9; i++) {
    box(c, x - 6 - i * 0.6, y - 9 + i, 2, 1, '#b3a396');
    box(c, x + 6 + i * 0.6, y - 9 + i, 2, 1, '#b3a396');
  }
  for (let i = 0; i < 3; i++) {
    const a = x + 27 + (i % 2) * 10,
      b = y - 10 - Math.floor(i / 2) * 10;
    timber(c, a, b, 11, 11);
    beam(c, a + 1, b + 2, 7, 1);
  }
}
function hoist(c: Brush, x: number, y: number) {
  for (const k of [-13, 10]) timber(c, x + k, y - 52, 5, 53);
  for (const k of [0, 1]) {
    beam(c, x - 10, y - 45 + 22 * k, 21, 1);
    beam(c, x + 10, y - 45 + 22 * k, 21, -1);
  }
  timber(c, x - 21, y - 52, 44, 6);
  timber(c, x - 18, y - 27, 38, 5);
  box(c, x + 17, y - 47, 1, 18, '#463143');
  timber(c, x + 14, y - 31, 7, 5);
  box(c, x - 8, y - 59, 18, 7, '#694039');
  for (let i = 0; i < 8; i++)
    box(
      c,
      x - 14 - i,
      y - 61 + i,
      30 + i * 2,
      1,
      i === 7 ? '#612337' : i % 3 === 0 ? '#ff9453' : '#ce4a39',
    );
  box(c, x + 1, y - 76, 2, 15, '#50303a');
  for (let i = 0; i < 14; i++)
    box(c, x + 3 + i, y - 76 + Math.floor(i / 4), 1, 8 - Math.floor(i / 2), '#ec483e');
  // Minecart
  const a = x + 20;
  box(c, a - 3, y - 2, 33, 2, '#36293a');
  for (const i of [3, 15]) {
    box(c, a + i, y - 6, 5, 5, ink);
    box(c, a + i + 1, y - 5, 3, 3, '#94a1ac');
  }
  for (const i of [6, 11, 16]) ore(c, a + i, y - 14, i === 11 ? 1 : 0);
  for (let i = 0; i < 10; i++)
    box(c, a + i / 4, y - 15 + i, 23 - i / 2, 1, i === 0 || i === 9 ? ink : '#47516a');
  box(c, a, y - 14, 23, 2, '#a4a9ae');
  for (const k of [4, 17]) box(c, a + k, y - 10, 2, 2, '#afb6c8');
}
export function backdrop(c: Brush, w: number, y: number) {
  const r = random(884);
  const sky = c.createLinearGradient(0, 0, 0, y);
  sky.addColorStop(0, '#4593db');
  sky.addColorStop(0.6, '#92dceb');
  sky.addColorStop(1, '#fff1af');
  c.fillStyle = sky;
  c.fillRect(0, 0, w, y + 1);
  for (let i = 0; i < 7; i++)
    cloud(c, (w * i) / 6 + 18, Math.floor(y * (0.23 + r() * 0.27)), Math.floor(16 + r() * 28));
  const sun = Math.floor(w * 0.59);
  for (let i = -10; i <= 10; i++) {
    const a = Math.round(Math.sqrt(101 - i * i));
    box(c, sun - a, y * 0.31 + i, 2 * a + 1, 1, '#fffaad');
  }
  for (let i = 0; i < 8; i++)
    mountain(c, Math.floor((i * w) / 7), y, Math.floor(y * (0.44 + r() * 0.34)), Math.floor(y * 0.83), [
      '#6f9acd',
      '#88bad7',
    ]);
  for (let i = 0; i < 7; i++)
    mountain(
      c,
      Math.floor((i * w) / 6 + 31),
      y,
      Math.floor(y * (0.25 + r() * 0.21)),
      Math.floor(y * 0.75),
      ['#478da8', '#5aa5bc'],
    );
  for (let i = 0; i < 3; i++) {
    for (let x = -10; x <= w + 10; x += 5 + i * 4) {
      const h = 10 + (1 + Math.sin(x / 26 + i)) * 6 + r() * 15 + i * 4;
      pine(
        c,
        x,
        y,
        Math.round(h),
        ['#499d94', '#318878', '#276659'][i],
        ['#3a8b89', '#28766e', '#155354'][i],
      );
    }
  }
  for (let x = 0; x < w; x += 2) box(c, x, y - 4 - r() * 3, 2, 8, '#72ae3e');
  for (const side of [0, 1]) {
    for (let j = 0; j < 3; j++)
      pine(
        c,
        side * w + (side ? -1 : 1) * (8 + j * 16),
        y,
        Math.floor((0.7 - j * 0.14) * y),
        '#348457',
        '#12524b',
      );
  }
  if (w >= 300) hoist(c, Math.floor(w * 0.25), y);
  else hoist(c, 36, y);
  mineEntrance(c, Math.floor(w * 0.76), y);
  const sign = Math.floor(w / 2) - 38;
  timber(c, sign, y - 15, 4, 16);
  timber(c, sign - 6, y - 18, 17, 9);
  box(c, sign - 2, y - 14, 8, 1, '#ffe49b');
  box(c, sign + 3, y - 15, 2, 3, '#ffe49b');
  const flowers = ['#ffffab', '#fffadc', '#ff9186'];
  for (let x = 2; x < w - 2; x += 3) {
    if (Math.abs(x - w / 2) < 17 || Math.abs(x - w * 0.76) < 30 || r() < 0.38) continue;
    const h = 2 + Math.floor(r() * 4);
    box(c, x, y - h, 1, h, '#b3d957');
    if (r() < 0.27) box(c, x - 1, y - h, 3, 2, flowers[Math.floor(r() * 3)]);
  }
}

export function lantern(c: Brush, x: number, y: number, t: number) {
  box(c, x, y - 6, 1, 6, ink);
  box(c, x - 3, y - 3, 7, 9, ink);
  box(c, x - 2, y - 1, 5, 5, '#ff9325');
  box(c, x - 1, y, 3, 3, '#fff8a1');
  const radius = 15 + Math.sin(t / 130);
  const glow = c.createRadialGradient(x, y, 0, x, y, radius);
  glow.addColorStop(0, '#ffca51bf');
  glow.addColorStop(1, '#ff900000');
  c.fillStyle = glow;
  c.fillRect(x - 18, y - 18, 36, 36);
}
const dirt = [
  ['#3a2130', '#653441', '#874437', '#a55839', '#bb7142', '#e49a52'],
  ['#242133', '#38334a', '#524960', '#675772', '#847693', '#a38b96'],
  ['#181731', '#292451', '#373670', '#474689', '#5c609e', '#8481bc'],
  ['#251326', '#47182f', '#682c3e', '#853138', '#ae4438', '#c76141'],
  ['#190e25', '#2d173d', '#482554', '#582c64', '#733275', '#954b81'],
];
export function tile(c: Brush, z: number, id: number, seed: number, grass: boolean) {
  // The luminous gem is a transparent overlay, drawn separately from the stone.
  if (id === bitkubOre) return ore(c, 16, 16, id);
  const r = random(seed * 3459 + 532);
  const k = dirt[z],
    tone = r() > 0.5 ? 2 : 3;
  box(c, 0, 0, 32, 32, k[0]);
  box(c, 1, 1, 30, 29, k[tone]);
  box(c, 3, 0, 26, 1, k[1]);
  box(c, 1, 3, 1, 26, k[1]);
  box(c, 30, 3, 1, 24, k[1]);
  box(c, 2, 28, 28, 2, k[1]);
  box(c, 2, 1, 26, 2, k[4]);
  box(c, 2, 3, 2, 10, k[4]);
  for (let j = 0; j < 28; j++) {
    const a = 2 + Math.floor(r() * 25),
      b = 3 + Math.floor(r() * 24);
    const size = 1 + Math.floor(r() * 4);
    const color = r() < 0.5 ? k[4] : k[1];
    box(c, a, b, size, 1, color);
    if (size >= 3) {
      box(c, a - 1, b + 1, size + 1, 1, color);
      box(c, a, b + 2, size, 1, k[2]);
    }
  }
  if (id >= 0) {
    const spots = [
      [11, 11],
      [21, 15],
      [13, 22],
    ];
    if (r() < 0.5)
      spots.forEach((p) => {
        p[0] = 32 - p[0];
      });
    for (const [a, b] of spots) ore(c, a + Math.floor(r() * 3) - 1, b + Math.floor(r() * 3) - 1, id);
  }
  if (grass) {
    box(c, 0, 0, 32, 5, '#7abb36');
    for (let a = 0; a < 32; a += 2) {
      const len = Math.floor(3 + r() * 5);
      box(c, a, 0, 2, len + 2, '#573229');
      box(c, a, 0, 2, len, '#4e8e2a');
      box(c, a, 0, 2, len - 2, '#83c737');
      box(c, a, 0, 2, 1 + Math.floor(r() * 2), '#cbef54');
    }
  }
}
