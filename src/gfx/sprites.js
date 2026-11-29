// M0用の仮ドット絵。M1以降で描き込みを増やす。
import { makeSprite, makeSilhouette } from './pixel.js';

// 共通パレット（味方は青系、敵は赤・橙系）
export const PALETTE = {
  K: '#151a26', // 輪郭
  B: '#3f7fe0', // 味方 本体
  L: '#9cc8ff', // 味方 ハイライト
  D: '#24467f', // 味方 影
  Y: '#ffd44d', // バイザー
  G: '#6b7487', // 関節
  g: '#a5adbd', // 明るい金属
  R: '#d9443a', // 敵 本体
  r: '#ff8a5c', // 敵 ハイライト
  M: '#7d2330', // 敵 影
  W: '#fff4d6', // 発光
};

const PLAYER_ROWS = [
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
];

const DRONE_ROWS = [
  '...KKKKKK...',
  '..KrrRRRRK..',
  'KKKRRWWRRKKK',
  'KgKRRRRRRKgK',
  '.K.KMMMMK.K.',
  '....KKKK....',
];

// ウォーカー（左向きに歩く）。上半身は共通、脚だけ2コマ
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
const WALKER_LEGS_A = [
  '...KGK..KGK...',
  '..KGK....KGK..',
  '..KRRK..KRRK..',
  '.KMMMK..KMMMK.',
  '.KKKKK..KKKKK.',
];
const WALKER_LEGS_B = [
  '....KGKKGK....',
  '....KGKKGK....',
  '...KRRKKRRK...',
  '..KMMMKKMMMK..',
  '..KKKKKKKKKK..',
];
const WALKER_ROWS = [...WALKER_BODY, ...WALKER_LEGS_A];
const WALKER_ROWS_B = [...WALKER_BODY, ...WALKER_LEGS_B];

export function loadSprites() {
  const player = makeSprite('player', PLAYER_ROWS, PALETTE);
  const drone = makeSprite('drone', DRONE_ROWS, PALETTE);
  const walker = makeSprite('walker', WALKER_ROWS, PALETTE);
  const walkerB = makeSprite('walkerB', WALKER_ROWS_B, PALETTE);
  return {
    player,
    drone,
    walker,
    walkerB,
    droneFlash: makeSilhouette('drone', drone),
    walkerFlash: makeSilhouette('walker', walker),
    walkerBFlash: makeSilhouette('walkerB', walkerB),
  };
}
