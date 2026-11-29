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
  damage: 1,
  range: 460,
};

export const ENEMY = {
  walker: {
    hp: 8,
    speed: 20, // ドット/秒
    damage: 4, // 拠点への1回の攻撃
    attackInterval: 1.5, // 攻撃の間隔（秒）
    windup: 0.4, // 攻撃前の予告（秒）
    width: 14,
    height: 13,
    reward: 10, // 撃破時のクレジット（M4で使用）
  },
};

export const WAVE = {
  firstPrep: 5, // 最初のウェーブまでの準備時間（秒）
  prep: 10, // ウェーブ間の準備時間（秒）
  spawnX: 492, // 出現位置（画面右端の少し外）
};

export const STEP = 1 / 60; // 固定更新の間隔
