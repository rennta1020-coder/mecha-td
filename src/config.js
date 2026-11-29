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

// 武器の性能は src/data/parts.js（パーツごと）にある

// 敵の性能。hp と damage は自機の弾1発＝10 を基準にした値。
// energy は撃破時に得る支援タレット用エネルギー。air: true は空中の敵。
export const ENEMY = {
  walker: { class: 'normal', hp: 80, speed: 20, damage: 4, attackInterval: 1.5, windup: 0.4, width: 14, height: 13, energy: 6 },
  scout: { class: 'light', air: true, hp: 30, speed: 50, damage: 2, attackInterval: 1.2, width: 12, height: 6, energy: 4 },
  shieldbot: { class: 'normal', hp: 140, shield: 120, speed: 15, damage: 6, attackInterval: 1.6, windup: 0.4, width: 16, height: 16, energy: 11 },
  kamikaze: { class: 'light', hp: 40, speed: 55, baseDamage: 15, playerDamage: 25, width: 12, height: 10, energy: 7 },
  tank: { class: 'heavy', hp: 330, armor: 0, speed: 10, stopX: 330, shellInterval: 3.6, shellDamage: 8, width: 32, height: 15, energy: 24 },
  fighter: { class: 'light', air: true, hp: 60, speed: 120, missileInterval: 1.8, missileDamage: 12, width: 22, height: 8, energy: 12 },
  bomber: { class: 'normal', air: true, hp: 160, speed: 28, bombInterval: 2.4, bombDamage: 8, width: 30, height: 10, energy: 18 },
  transport: { class: 'heavy', air: true, hp: 180, speed: 32, dropX: 270, drops: 2, width: 32, height: 10, energy: 18 },
  boss: {
    class: 'heavy',
    hp: 3000, armor: 0, speed: 14, stopX: 375, width: 64, height: 46, energy: 120,
    shotInterval: 2.4, shotDamage: 10, mortarInterval: 5, mortarDamage: 8, spawnInterval: 12,
  },
};

// 属性ごとの相性（敵の分類 → 倍率）。分類は ENEMY の class、シールドに当たったときは shield。
// 自機の武器だけに掛かる（タレットは属性なし）
export const ATTR_MUL = {
  kinetic: { light: 1.5, heavy: 0.7 }, // 実弾：軽量機・戦闘機に強く、重装甲に弱い
  energy: { shield: 1.5, light: 0.7 }, // エネルギー：シールドに強く、軽量機に弱い
  blast: { heavy: 1.5, shield: 0.7 }, // 爆発：重装甲と集団に強く、シールドに弱い
};

// パーツのドロップ率（敵の分類ごと）。ボスは確定で2個、レア以上
// 作戦成功の報酬のコア結晶（ボス撃破の1個とは別）
export const CLEAR_CORES = 2;

export const DROP = { normal: 0.05, light: 0.04, heavy: 0.18, bossCount: 2, bossMinRarity: 2, eliteCore: 0.3 }; // eliteCore：エリートがコア結晶を落とす確率

// 支援タレット。防衛ライン上の設置スロットに、準備時間中だけ設置・強化・撤去できる
export const TURRET = {
  slots: [52, 96, 140], // 設置位置（x）
  startEnergy: 60,
  refundRate: 0.5, // 撤去で戻るエネルギーの割合（強化に使った分も含む）
  baseRepair: { cost: 80, amount: 20 }, // 準備中にエネルギーで拠点を直す
  maxLevel: 3, // 強化の上限（研究「タレット改良」で +1 ずつ、最大 10）
  maxLevelCap: 10,
  // Lv2〜Lv10 への強化費用（設置費用に対する倍率）
  upgradeCost: [1.2, 2.0, 2.4, 2.8, 3.2, 3.6, 4.0, 4.5, 5.0],
  // 1レベル上がるごとの伸び（Lv3 まで）
  perLevel: { damage: 1.35, range: 40, interval: 0.85, heal: 1.5, barrierHp: 25, barrierRegen: 1.5 },
  // Lv4 以降の伸び（強くなりすぎないよう緩やかに）
  perLevelHigh: { damage: 1.18, range: 12, interval: 0.94, heal: 1.2, barrierHp: 15, barrierRegen: 0.8 },
  types: {
    gun: { name: '対地機銃', cost: 50, range: 230, interval: 0.3, damage: 8, targets: 'ground' },
    // 対空砲は Lv2 から、敵の砲弾・爆弾・ミサイルも撃ち落とす
    aa: { name: '対空砲', cost: 60, range: 300, interval: 0.35, damage: 12, targets: 'air', interceptFrom: 2 },
    repair: { name: '修理ドローン', cost: 80, heal: 1.5 }, // 拠点HPを毎秒回復
    // 拠点の上にバリアを張り、砲弾・爆弾・弾を受け止める。攻撃を受けないと回復
    barrier: { name: 'バリア発生器', cost: 70, barrierHp: 40, barrierRegen: 3, regenDelay: 3 },
    // ここから下は研究「タレット開発」で解放（research = 必要な研究段階）
    // ミサイル砲台：地上・空中どちらも狙う追尾ミサイル。当たると爆発
    missile: { name: 'ミサイル砲台', cost: 90, range: 300, interval: 1.4, damage: 26, splash: 22, targets: 'both', research: 1 },
    // レーザー砲：地上の敵を一直線に貫く
    laser: { name: 'レーザー砲', cost: 100, range: 270, interval: 1.2, damage: 36, targets: 'ground', research: 2 },
    // EMPタワー：近くの敵をまとめて鈍足（動きと攻撃が半分の速さ）
    emp: { name: 'EMPタワー', cost: 80, range: 80, interval: 2.2, slow: 1.6, research: 3 },
  },
};

export const WAVE = {
  firstPrep: 5, // 最初のウェーブまでの準備時間（秒）
  prep: 20, // ウェーブ間の準備時間（秒）
  spawnX: 492, // 出現位置（画面右端の少し外）
};

export const STEP = 1 / 60; // 固定更新の間隔
