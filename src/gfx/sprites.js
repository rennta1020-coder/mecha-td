// ドット絵の定義。1文字＝1ドット、'.' は透明。敵は左向き（左へ進む）で描く。
import { makeSprite, makeSilhouette, makeCanvasSprite } from './pixel.js';
import { FRAMES } from '../data/frames.js';

// 共通パレット（味方は青系、敵は赤・橙系）
export const PALETTE = {
  K: '#151a26', // 輪郭
  B: '#3f7fe0', // 味方 本体
  L: '#9cc8ff', // 味方 ハイライト
  D: '#24467f', // 味方 影
  Y: '#ffd44d', // バイザー
  G: '#6b7487', // 関節・金属
  g: '#a5adbd', // 明るい金属
  R: '#d9443a', // 敵 本体
  r: '#ff8a5c', // 敵 ハイライト
  M: '#7d2330', // 敵 影
  W: '#fff4d6', // 発光
  O: '#ff9d2e', // 自爆ロボ
  C: '#7fe8ff', // シールド
  E: '#3ddc84', // 修理
};

// 自機：胴体＋脚。脚は装備した脚部パーツで見た目が変わる
const PLAYER_BODY = [
  '......KKKKKK......',
  '.....KLLLLLLK.....',
  '.....KBYYYYBK.....',
  '.....KBBBBBBK.....',
  '......KKKKKK......',
  '...KKKKKKKKKKKK...',
  '..KLLBBBBBBBBDDK..',
  '..KLBBBBBBBBBBDK..',
  '..KBBBBLLBBBBBDK..',
  '..KBBBBBBBBBBBDK..',
  '...KDDBBBBBBDDK...',
  '....KKKKKKKKKK....',
];
const PLAYER_LEGS = {
  hover: [
    '....KGGK..KGGK....',
    '....KBBK..KBBK....',
    '...KBBBBKKBBBBK...',
    '...KLBBBKKLBBBK...',
    '..KBBBBBKKBBBBBK..',
    '..KDDDDDKKDDDDDK..',
    '..KKKKKKKKKKKKKK..',
    '...KGGGGGGGGGGK...',
    '....KKKKKKKKKK....',
    '..................',
  ],
  reverse: [
    '....KGGK..KGGK....',
    '....KBBK..KBBK....',
    '.....KBBK..KBBK...',
    '......KBBK..KBBK..',
    '.....KLBK..KLBK...',
    '....KBBK..KBBK....',
    '...KDDK..KDDK.....',
    '..KDDDDK.KDDDDK...',
    '..KKKKKK.KKKKKK...',
    '..................',
  ],
  std: [
    '....KGGK..KGGK....',
    '....KGGK..KGGK....',
    '....KBBK..KBBK....',
    '....KBBK..KBBK....',
    '...KLBBK..KLBBK...',
    '...KBBBK..KBBBK...',
    '...KDDDK..KDDDK...',
    '..KDDDDK..KDDDDK..',
    '..KKKKKK..KKKKKK..',
    '..................',
  ],
  light: [
    '.....KGK..KGK.....',
    '.....KGK..KGK.....',
    '.....KBK..KBK.....',
    '.....KBK..KBK.....',
    '....KLBK..KLBK....',
    '....KBBK..KBBK....',
    '....KDK....KDK....',
    '...KDDK....KDDK...',
    '...KKKK....KKKK...',
    '..................',
  ],
  heavy: [
    '...KGGGK.KGGGK....',
    '...KGGGK.KGGGK....',
    '..KBBBBKKBBBBK....',
    '..KLBBBKKLBBBK....',
    '..KLBBBKKLBBBK....',
    '..KBBBBKKBBBBK....',
    '.KDDDDDKKDDDDDK...',
    '.KDDDDDKKDDDDDK...',
    '.KKKKKKKKKKKKKK...',
    '..................',
  ],
};

const SCOUT_ROWS = [
  '...KKKKKK...',
  '..KrrRRRRK..',
  'KKKRRWWRRKKK',
  'KgKRRRRRRKgK',
  '.K.KMMMMK.K.',
  '....KKKK....',
];

const WALKER_BODY = [
  '....KKKKKK....',
  '...KrrrRRRK...',
  '..KrWWRRRRRK..',
  '.KKRWWRRRRMK..',
  'KgKRRRRRRRMK..',
  'KgKRRRRRRMMK..',
  '.KKMMMMMMMK...',
  '...KKKKKKKK...',
];
const LEGS_A = [
  '...KGK..KGK...',
  '..KGK....KGK..',
  '..KRRK..KRRK..',
  '.KMMMK..KMMMK.',
  '.KKKKK..KKKKK.',
];
const LEGS_B = [
  '....KGKKGK....',
  '....KGKKGK....',
  '...KRRKKRRK...',
  '..KMMMKKMMMK..',
  '..KKKKKKKKKK..',
];

const SHIELDBOT_BODY = [
  '......KKKKK.....',
  '.....KrRRRRK....',
  '.....KWRRRRK....',
  '.KKK.KRRRRMK....',
  'KCCK.KKKKKKK....',
  'KCgK.KRRRRRMK...',
  'KCgKKKRRRRRRMK..',
  'KCgKgKRRRRRRMK..',
  'KCgKKKRRRRRMMK..',
  'KCgK.KMMMMMMK...',
  'KCCK.KKKKKKKK...',
];
const SHIELDBOT_LEGS_A = [
  '.KKK..KGK.KGK...',
  '......KGK..KGK..',
  '.....KRRK..KRRK.',
  '....KMMMK.KMMMK.',
  '....KKKKK.KKKKK.',
];
const SHIELDBOT_LEGS_B = [
  '.KKK...KGKKGK...',
  '.......KGKKGK...',
  '......KRRKKRRK..',
  '.....KMMMKKMMMK.',
  '.....KKKKKKKKKK.',
];

const KAMIKAZE_ROWS = [
  '....KKKK....',
  '..KKOOOOKK..',
  '.KOOWWOOOOK.',
  '.KOOWWOOOOK.',
  'KOOOOOOOOOOK',
  'KOOOOOOOOMMK',
  '.KMMOOOOMMK.',
  '..KKKKKKKK..',
  '..KGK..KGK..',
  '...K....K...',
];

const TANK_ROWS = [
  'KKKKK...........................',
  'KggggKKKK.......................',
  '.KKKKKgggKKK..........KKK.......',
  '......KKKKgggKK......KRRK.......',
  '..........KKRRRRRRRRRRRRRK......',
  '.........KRRrrrrRRRRRRRRRRK.....',
  '........KRRWWRRRRRRRRRRRRMMK....',
  '........KRRWWRRRRRRRRRRRRRMK....',
  '......KKKKKKKKKKKKKKKKKKKKKKKK..',
  '.....KMMMMMMMMMMMMMMMMMMMMMMMMK.',
  '....KGGGGGGGGGGGGGGGGGGGGGGGGGGK',
  '....KGKGgKGgKGgKGgKGgKGgKGgKGgGK',
  '....KGGGGGGGGGGGGGGGGGGGGGGGGGGK',
  '.....KKKKKKKKKKKKKKKKKKKKKKKKKK.',
  '................................',
];

const FIGHTER_ROWS = [
  '..............KK......',
  '.............KrK......',
  '...KKKKKKKKKKKrRKKK...',
  '.KKWWrrRRRRRRRRRRRMKKK',
  'KRRRRRRRRRRRRRRRRRRRMK',
  '.KKMMMMMMMMMMMMMMMMKKK',
  '...KKKKKKKKKKKKMRK....',
  '..............KK......',
];

const BOMBER_ROWS = [
  '.........KKKKKKKKKKKK.........',
  '.......KKrrrrRRRRRRRRKK.......',
  '....KKKRRWWRRRRRRRRRRRRKKKK...',
  '..KKRRRRWWRRRRRRRRRRRRRRRRMMK.',
  '.KRRRRRRRRRRRRRRRRRRRRRRRRRMMK',
  'KRRRRRRRRRRRRRRRRRRRRRRRRRRMMK',
  '.KMMMMMMMMMMMMMMMMMMMMMMMMMMK.',
  '..KKKKKKKKKKKKKKKKKKKKKKKKKK..',
  '.......KGGK.......KGGK........',
  '.......KKKK.......KKKK........',
];

const TRANSPORT_ROWS = [
  '...KKKKKKKKKK.......KKKKKKKKKK..',
  '.........KK...............KK....',
  '......KKKKKKKKKKKKKKKKKKKKKKKK..',
  '....KKrrrRRRRRRRRRRRRRRRRRRRRMK.',
  '...KWWRRRRRRRRRRRRRRRRRRRRRRRMK.',
  '..KWWRRRRRRRRRRRRRRRRRRRRRRRRMK.',
  '..KRRRRKKKKKKKKKKKKKKKKRRRRRRMK.',
  '..KRRRRKggggggggggggggKRRRRRRMMK',
  '..KMMMMKKKKKKKKKKKKKKKKMMMMMMMMK',
  '...KKKKKKKKKKKKKKKKKKKKKKKKKKKK.',
];

// 支援タレットの台座（砲身はプログラムで回して描く）
const TURRET_BASE_ROWS = [
  '...KKKKKKKK...',
  '..KLLBBBBBDK..',
  '..KBBBBBBBDK..',
  '.KKKKKKKKKKKK.',
  'KGGGGGGGGGGGGK',
  'KgGGGGGGGGGGGK',
  'KKKKKKKKKKKKKK',
];

const REPAIR_ROWS = [
  '..KKKKKKKK..',
  'KKgGGGGGGgKK',
  '.KKBBBBBBKK.',
  '..KBEEEEBK..',
  '..KBEEEEBK..',
  '...KKKKKK...',
];

/** ボス「多脚要塞」：大きいので四角形を組み合わせて描く（64x46、左向き） */
function drawBoss(ctx, legPhase) {
  const px = (c, x, y, w, h) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };
  const { K, R, r, M, G, g, W } = PALETTE;
  // 脚（4本）
  [8, 22, 40, 54].forEach((lx, i) => {
    const up = (i + legPhase) % 2 === 0 ? 0 : 2;
    px(K, lx - 1, 26, 6, 10 - up);
    px(G, lx, 27, 4, 8 - up);
    px(K, lx - 3, 35 - up, 10, 11 + up);
    px(M, lx - 2, 36 - up, 8, 9 + up);
    px(R, lx - 2, 36 - up, 8, 2);
    px(K, lx - 4, 44, 12, 2);
  });
  // 胴体
  px(K, 4, 10, 58, 20);
  px(R, 5, 11, 56, 18);
  px(r, 5, 11, 56, 3);
  px(M, 5, 24, 56, 5);
  for (let x = 10; x < 58; x += 8) px(K, x, 20, 1, 4);
  // 正面のセンサー
  px(K, 0, 14, 10, 10);
  px(M, 1, 15, 8, 8);
  px(W, 2, 17, 3, 3);
  px(W, 5, 17, 2, 2);
  // 背中の主砲
  px(K, 20, 2, 26, 10);
  px(R, 21, 3, 24, 8);
  px(r, 21, 3, 24, 2);
  px(K, 2, 4, 20, 4);
  px(g, 3, 5, 18, 2);
  // 迫撃砲
  px(K, 48, 0, 8, 11);
  px(G, 49, 1, 6, 9);
}

export function loadSprites() {
  const s = {};
  const add = (name, rows, palette = PALETTE) => {
    s[name] = makeSprite(name, rows, palette);
    s[`${name}Flash`] = makeSilhouette(name, s[name]);
    s[`${name}Gold`] = makeSilhouette(`${name}-gold`, s[name], '#ffd44d');
  };
  // 自機：機体の色 × 脚の形
  for (const [fk, frame] of Object.entries(FRAMES)) {
    for (const [look, legs] of Object.entries(PLAYER_LEGS)) {
      add(`player_${fk}_${look}`, [...PLAYER_BODY, ...legs], { ...PALETTE, ...frame.palette });
    }
  }
  s.player = s.player_std_std;
  s.playerFlash = s.player_std_stdFlash;
  add('scout', SCOUT_ROWS);
  add('walker', [...WALKER_BODY, ...LEGS_A]);
  add('walkerB', [...WALKER_BODY, ...LEGS_B]);
  add('shieldbot', [...SHIELDBOT_BODY, ...SHIELDBOT_LEGS_A]);
  add('shieldbotB', [...SHIELDBOT_BODY, ...SHIELDBOT_LEGS_B]);
  // シールドが壊れた姿：盾の部分を消す
  const bare = (rows) => rows.map((r) => '.....' + r.slice(5));
  add('shieldbotBare', bare([...SHIELDBOT_BODY, ...SHIELDBOT_LEGS_A]));
  add('shieldbotBareB', bare([...SHIELDBOT_BODY, ...SHIELDBOT_LEGS_B]));
  add('kamikaze', KAMIKAZE_ROWS);
  add('tank', TANK_ROWS);
  add('fighter', FIGHTER_ROWS);
  add('bomber', BOMBER_ROWS);
  add('transport', TRANSPORT_ROWS);
  s.turretBase = makeSprite('turretBase', TURRET_BASE_ROWS, PALETTE);
  s.repair = makeSprite('repair', REPAIR_ROWS, PALETTE);
  for (const phase of [0, 1]) {
    const name = phase ? 'bossB' : 'boss';
    s[name] = makeCanvasSprite(name, 64, 46, (ctx) => drawBoss(ctx, phase));
    s[`${name}Flash`] = makeSilhouette(name, s[name]);
  }
  // 試射場（M0）の名前との互換
  s.drone = s.scout;
  s.droneFlash = s.scoutFlash;
  return s;
}
