// 背景と拠点の描画（シーン共通）
import { VIEW_W, VIEW_H, GROUND_Y, BASE } from '../config.js';

// 決まった乱数（毎フレーム同じ場所に同じ星や窓が出るように）
const hash = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const STARS = Array.from({ length: 46 }, (_, i) => ({ x: Math.floor(hash(i) * 480), y: Math.floor(hash(i + 99) * 110), b: hash(i + 7) }));

export function drawBackground(ctx, t) {
  // 空：色の帯でドット絵らしいグラデーション
  const bands = ['#0e1530', '#121a37', '#16213f', '#1c2a4d', '#24365c', '#2f456b', '#3d5677'];
  const bh = Math.ceil(GROUND_Y / bands.length);
  bands.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.fillRect(0, i * bh, VIEW_W, bh);
  });
  // 星：ゆっくりまたたく
  for (const st of STARS) {
    const tw = Math.sin(t * (1 + st.b * 2) + st.x) > 0.6 - st.b * 0.6;
    ctx.fillStyle = tw ? (st.b > 0.8 ? '#ffffff' : '#9fb4e0') : '#45577f';
    ctx.fillRect(st.x, st.y, 1, 1);
  }
  // 月（HUD の文字と重ならない位置）
  const mx = 432, my = 46;
  ctx.fillStyle = '#2c3c64';
  ctx.fillRect(mx - 3, my - 3, 22, 22);
  ctx.fillRect(mx - 6, my, 28, 16);
  ctx.fillStyle = '#e9eefb';
  ctx.fillRect(mx, my, 16, 16);
  ctx.fillRect(mx - 2, my + 3, 20, 10);
  ctx.fillStyle = '#c2cbe3';
  ctx.fillRect(mx + 4, my + 4, 3, 3);
  ctx.fillRect(mx + 10, my + 9, 2, 2);
  // 遠景のビル群（ゆっくり流れる）
  ctx.fillStyle = '#1a2440';
  const off = (t * 4) % 60;
  for (let i = -1; i < 10; i++) {
    const x = Math.round(i * 60 - off);
    const h = 30 + (((i * 37) % 4) + 4) % 4 * 12 + (((i + 7) % 3) + 3) % 3 * 8;
    ctx.fillRect(x, GROUND_Y - h, 34, h);
    ctx.fillRect(x + 38, Math.round(GROUND_Y - h * 0.6), 18, Math.round(h * 0.6));
  }
  // 近い側のビル：明かりのついた窓。少し速く流れて奥行きが出る
  const off2 = (t * 9) % 96;
  const base = Math.floor((t * 9) / 96);
  for (let i = -1; i < 7; i++) {
    const id = i + base;
    const x = Math.round(i * 96 - off2 + hash(id) * 30);
    const w = 22 + Math.floor(hash(id + 3) * 14);
    const h = 18 + Math.floor(hash(id + 5) * 26);
    ctx.fillStyle = '#141c33';
    ctx.fillRect(x, GROUND_Y - h, w, h);
    ctx.fillStyle = '#1d2747';
    ctx.fillRect(x, GROUND_Y - h, w, 1);
    for (let wy = GROUND_Y - h + 4; wy < GROUND_Y - 4; wy += 5) {
      for (let wx = x + 3; wx < x + w - 3; wx += 5) {
        const lit = hash(id * 31 + wx * 7 + wy * 13);
        if (lit < 0.22) {
          ctx.fillStyle = lit < 0.05 && Math.sin(t * 2 + wx) > 0.9 ? '#3d5677' : lit < 0.1 ? '#ffd480' : '#7c6a45';
          ctx.fillRect(wx, wy, 2, 2);
        }
      }
    }
    // ときどき屋上の赤い航空灯
    if (hash(id + 11) > 0.6 && Math.floor(t * 1.5 + id) % 2 === 0) {
      ctx.fillStyle = '#ff5a4a';
      ctx.fillRect(x + Math.floor(w / 2), GROUND_Y - h - 2, 1, 2);
    }
  }
  // 地平線のもや
  ctx.fillStyle = '#3d5677';
  ctx.globalAlpha = 0.25;
  ctx.fillRect(0, GROUND_Y - 10, VIEW_W, 10);
  ctx.globalAlpha = 0.15;
  ctx.fillRect(0, GROUND_Y - 20, VIEW_W, 10);
  ctx.globalAlpha = 1;
  // 地面：舗装の継ぎ目と小石
  ctx.fillStyle = '#2b2f3a';
  ctx.fillRect(0, GROUND_Y, VIEW_W, VIEW_H - GROUND_Y);
  ctx.fillStyle = '#5a6275';
  ctx.fillRect(0, GROUND_Y, VIEW_W, 1);
  ctx.fillStyle = '#3a3f4d';
  ctx.fillRect(0, GROUND_Y + 1, VIEW_W, 1);
  ctx.fillStyle = '#353a47';
  for (let x = 0; x < VIEW_W; x += 16) ctx.fillRect(x, GROUND_Y + 6, 8, 1);
  ctx.fillStyle = '#242832';
  for (let i = 0; i < 60; i++) ctx.fillRect(Math.floor(hash(i + 500) * 480), GROUND_Y + 10 + Math.floor(hash(i + 600) * 54), 1 + Math.floor(hash(i + 700) * 2), 1);
  ctx.fillStyle = '#3a3f4d';
  for (let x = 0; x < VIEW_W; x += 40) ctx.fillRect(x + 12, GROUND_Y + 26, 18, 1);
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
