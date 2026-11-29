// 背景と拠点の描画（シーン共通）
import { VIEW_W, VIEW_H, GROUND_Y, BASE } from '../config.js';

export function drawBackground(ctx, t) {
  // 空：色の帯でドット絵らしいグラデーション
  const bands = ['#121a33', '#16213f', '#1c2a4d', '#24365c', '#2f456b', '#3d5677'];
  const bh = Math.ceil(GROUND_Y / bands.length);
  bands.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.fillRect(0, i * bh, VIEW_W, bh);
  });
  // 遠景のビル群（ゆっくり流れる）
  ctx.fillStyle = '#1a2440';
  const off = (t * 4) % 60;
  for (let i = -1; i < 10; i++) {
    const x = Math.round(i * 60 - off);
    const h = 30 + (((i * 37) % 4) + 4) % 4 * 12 + (((i + 7) % 3) + 3) % 3 * 8;
    ctx.fillRect(x, GROUND_Y - h, 34, h);
    ctx.fillRect(x + 38, Math.round(GROUND_Y - h * 0.6), 18, Math.round(h * 0.6));
  }
  // 地面
  ctx.fillStyle = '#2b2f3a';
  ctx.fillRect(0, GROUND_Y, VIEW_W, VIEW_H - GROUND_Y);
  ctx.fillStyle = '#4a5061';
  ctx.fillRect(0, GROUND_Y, VIEW_W, 1);
  ctx.fillStyle = '#353a47';
  for (let x = 0; x < VIEW_W; x += 16) ctx.fillRect(x, GROUND_Y + 6, 8, 1);
}

/** @param flash 被弾直後の赤い点滅（0〜1） @param ratio 残りHPの割合 */
export function drawBase(ctx, flash = 0, ratio = 1) {
  const x = BASE.x;
  const w = BASE.width;
  ctx.fillStyle = '#151a26';
  ctx.fillRect(x, GROUND_Y - 70, w, 70);
  ctx.fillStyle = flash > 0 ? '#8a3a44' : '#3a4a6b';
  ctx.fillRect(x, GROUND_Y - 68, w - 2, 68);
  ctx.fillStyle = '#5a7099';
  ctx.fillRect(x, GROUND_Y - 68, w - 2, 2);
  const lamp = ratio > 0.5 ? '#4d8dff' : ratio > 0.25 ? '#ffd44d' : '#ff5a4a';
  for (let y = GROUND_Y - 60; y < GROUND_Y - 4; y += 10) {
    ctx.fillStyle = '#2a3550';
    ctx.fillRect(x + 4, y, w - 10, 6);
    ctx.fillStyle = lamp;
    ctx.fillRect(x + w - 8, y + 2, 2, 2);
  }
  // 損傷のひび
  if (ratio < 0.6) {
    ctx.fillStyle = '#151a26';
    ctx.fillRect(x + 20, GROUND_Y - 50, 1, 8);
    ctx.fillRect(x + 21, GROUND_Y - 42, 1, 6);
  }
  if (ratio < 0.3) {
    ctx.fillRect(x + 8, GROUND_Y - 30, 1, 10);
    ctx.fillRect(x + 9, GROUND_Y - 20, 2, 1);
  }
}
