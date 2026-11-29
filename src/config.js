// ゲーム全体の定数。数値調整はまずここを触る。

export const VIEW_W = 480; // 論理解像度（ドット）
export const VIEW_H = 270;
export const GROUND_Y = 205; // 地面の高さ

export const BASE = {
  x: 0,
  width: 30, // 左端の拠点の幅
};

export const PLAYER = {
  width: 18,
  height: 22,
  minX: 40, // 自機が動ける範囲（左端）
  maxX: 170, // 自機が動ける範囲（右端）＝画面左側およそ3分の1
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
  minDeg: -30, // 水平から下に30度まで
  maxDeg: 80, // 水平から上に80度まで
};

export const WEAPON = {
  interval: 0.18, // 発射間隔（秒）
  bulletSpeed: 380,
  damage: 1,
  range: 460,
};

export const STEP = 1 / 60; // 固定更新の間隔
