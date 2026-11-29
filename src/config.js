// ゲーム全体の定数。数値調整はまずここを触る。

export const VIEW_W = 480; // 論理解像度（ドット）
export const VIEW_H = 270;
export const GROUND_Y = 205; // 地面の高さ

export const BASE = {
  x: 0,
  width: 30, // 左端の拠点の幅
  maxHp: 100,
};

export const PLAYER = {
  width: 18,
  height: 22,
  minX: 9, // 自機が動ける範囲（左端）＝画面の端から端まで
  maxX: 471, // 自機が動ける範囲（右端）
  speed: 90, // 通常の横移動（ドット/秒）
  maxHp: 100,
  maxShield: 40, // シールドは先に減り、攻撃を受けないと回復する
  shieldRegenDelay: 3, // 被弾後、シールド回復が始まるまで（秒）
  shieldRegen: 15, // シールド回復（/秒）
  respawnTime: 8, // 撃破されてから拠点で再出撃するまで（秒）
  invulnTime: 2, // 再出撃直後の無敵時間（秒）
  jumpVelocity: -250,
  jumpCut: 0.45, // ジャンプボタンを早く離したときの上昇の残り具合
  gravity: 720,
  maxFall: 420,
  boost: {
    max: 100, // ブーストゲージ量
    drain: 45, // 使用中の消費（/秒）
    regen: 32, // 回復（/秒）
    regenDelay: 0.35, // 使用後に回復が始まるまで（秒）
    minToStart: 8, // これ以下では使い始められない
    groundSpeedMul: 2.2, // 地上：高速移動の倍率
    airLift: -55, // 空中：滞空中の上昇速度
    airSpeed: 150, // 空中：空中ダッシュの横速度
  },
};

export const AIM = {
  // 機体の向いている側を基準にした砲口の可動範囲。照準が後ろにあれば機体が振り向く
  minDeg: -30, // 水平から下に30度まで
  maxDeg: 80, // 水平から上に80度まで
  turnMargin: 3, // 振り向きのチラつき防止（ドット）
};

export const WEAPON = {
  interval: 0.18, // 発射間隔（秒）
  bulletSpeed: 380,
  damage: 10,
  range: 460,
};

// 敵の性能。hp と damage は自機の弾1発＝10 を基準にした値。
// energy は撃破時に得る支援タレット用エネルギー。air: true は空中の敵。
export const ENEMY = {
  walker: { hp: 80, speed: 20, damage: 4, attackInterval: 1.5, windup: 0.4, width: 14, height: 13, energy: 10 },
  scout: { air: true, hp: 30, speed: 50, damage: 2, attackInterval: 1.2, width: 12, height: 6, energy: 6 },
  shieldbot: { hp: 140, shield: 120, speed: 15, damage: 6, attackInterval: 1.6, windup: 0.4, width: 16, height: 16, energy: 18 },
  kamikaze: { hp: 40, speed: 55, baseDamage: 15, playerDamage: 25, width: 12, height: 10, energy: 12 },
  tank: { hp: 360, armor: 3, speed: 10, stopX: 330, shellInterval: 3.6, shellDamage: 8, width: 32, height: 15, energy: 40 },
  fighter: { air: true, hp: 60, speed: 120, missileInterval: 1.8, missileDamage: 12, width: 22, height: 8, energy: 20 },
  bomber: { air: true, hp: 160, speed: 28, bombInterval: 2.4, bombDamage: 8, width: 30, height: 10, energy: 30 },
  transport: { air: true, hp: 180, speed: 32, dropX: 270, drops: 2, width: 32, height: 10, energy: 30 },
  boss: {
    hp: 3000, armor: 2, speed: 14, stopX: 375, width: 64, height: 46, energy: 200,
    shotInterval: 2.4, shotDamage: 10, mortarInterval: 5, mortarDamage: 8, spawnInterval: 12,
  },
};

// 支援タレット。防衛ライン上の設置スロットに、準備時間中だけ設置・撤去できる
export const TURRET = {
  slots: [52, 96, 140], // 設置位置（x）
  startEnergy: 60,
  refundRate: 0.5, // 撤去で戻るエネルギーの割合
  baseRepair: { cost: 80, amount: 20 }, // 準備中にエネルギーで拠点を直す
  types: {
    gun: { name: '対地機銃', cost: 50, range: 230, interval: 0.3, damage: 8, targets: 'ground' },
    aa: { name: '対空砲', cost: 60, range: 300, interval: 0.35, damage: 12, targets: 'air' },
    repair: { name: '修理ドローン', cost: 80, heal: 1.5 }, // 拠点HPを毎秒回復
  },
};

export const WAVE = {
  firstPrep: 5, // 最初のウェーブまでの準備時間（秒）
  prep: 10, // ウェーブ間の準備時間（秒）
  spawnX: 492, // 出現位置（画面右端の少し外）
};

export const STEP = 1 / 60; // 固定更新の間隔
