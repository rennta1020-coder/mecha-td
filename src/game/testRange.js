// M0「試射場」：操作・照準・射撃・描画の確認用シーン。
// 本番の敵やウェーブは M1 以降で battle/ 側に作る。
import { VIEW_W, VIEW_H, GROUND_Y, BASE, PLAYER, WEAPON } from '../config.js';
import { Player } from './player.js';

const MAX_BULLETS = 300;

export class TestRange {
  constructor(sprites) {
    this.sprites = sprites;
    this.t = 0;
    this.player = new Player();
    this.bullets = [];
    this.particles = [];
    this.hits = 0;
    this.targets = [
      { kind: 'drone', x: 380, y: 80, baseY: 80, w: 12, h: 6, hp: 8, maxHp: 8, flash: 0, phase: 0, dead: 0 },
      { kind: 'drone', x: 300, y: 120, baseY: 120, w: 12, h: 6, hp: 8, maxHp: 8, flash: 0, phase: 2, dead: 0 },
      { kind: 'walker', x: 400, y: GROUND_Y - 11, baseY: GROUND_Y - 11, w: 14, h: 11, hp: 14, maxHp: 14, flash: 0, phase: 0, dead: 0 },
    ];
  }

  update(dt, input) {
    this.t += dt;
    this.player.update(dt, input, (x, y, vx, vy) => {
      if (this.bullets.length < MAX_BULLETS) this.bullets.push({ x, y, vx, vy, life: WEAPON.range / WEAPON.bulletSpeed });
    });

    // 訓練用ターゲットの動き
    for (const tg of this.targets) {
      tg.flash = Math.max(0, tg.flash - dt);
      if (tg.dead > 0) {
        tg.dead -= dt;
        if (tg.dead <= 0) tg.hp = tg.maxHp;
        continue;
      }
      if (tg.kind === 'drone') {
        tg.x = 330 + Math.sin(this.t * 0.7 + tg.phase) * 90;
        tg.y = tg.baseY + Math.sin(this.t * 2.1 + tg.phase) * 12;
      } else {
        tg.x = 360 + Math.sin(this.t * 0.4) * 70;
      }
    }

    // 弾の移動と当たり判定（前フレームからの通過区間も調べる）
    for (const b of this.bullets) {
      const px = b.x;
      const py = b.y;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      for (const tg of this.targets) {
        if (tg.dead > 0 || b.life <= 0) continue;
        if (segmentHitsRect(px, py, b.x, b.y, tg.x - tg.w / 2, tg.y - tg.h / 2, tg.w, tg.h)) {
          b.life = 0;
          tg.hp -= WEAPON.damage;
          tg.flash = 0.06;
          this.hits++;
          this.#spark(b.x, b.y, 3, '#fff4d6');
          if (tg.hp <= 0) {
            tg.dead = 1.2;
            this.#spark(tg.x, tg.y, 14, '#ff8a5c');
          }
        }
      }
      if (b.y >= GROUND_Y) {
        b.life = 0;
        this.#spark(b.x, GROUND_Y, 2, '#a5adbd');
      }
    }
    this.bullets = this.bullets.filter((b) => b.life > 0 && b.x < VIEW_W + 8 && b.x > -8 && b.y > -8);

    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 300 * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  #spark(x, y, n, color) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 30 + Math.random() * 90;
      this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, life: 0.25 + Math.random() * 0.3, color });
    }
  }

  draw(ctx, input, showHitboxes) {
    drawBackground(ctx, this.t);
    drawBase(ctx);

    // 自機の行動範囲（うっすら）
    ctx.fillStyle = 'rgba(77,141,255,0.08)';
    ctx.fillRect(PLAYER.minX - PLAYER.width / 2, GROUND_Y + 1, PLAYER.maxX - PLAYER.minX + PLAYER.width, 3);

    for (const tg of this.targets) {
      if (tg.dead > 0) continue;
      const img = tg.flash > 0 ? this.sprites[`${tg.kind}Flash`] : this.sprites[tg.kind];
      ctx.drawImage(img, Math.round(tg.x - img.width / 2), Math.round(tg.y - img.height / 2));
      // HPバー
      ctx.fillStyle = '#151a26';
      ctx.fillRect(Math.round(tg.x - 7), Math.round(tg.y - tg.h / 2) - 5, 14, 2);
      ctx.fillStyle = '#ff8a5c';
      ctx.fillRect(Math.round(tg.x - 7), Math.round(tg.y - tg.h / 2) - 5, Math.round((14 * tg.hp) / tg.maxHp), 2);
    }

    this.player.draw(ctx, this.sprites, this.t);

    ctx.fillStyle = '#ffe9a8';
    for (const b of this.bullets) ctx.fillRect(Math.round(b.x) - 1, Math.round(b.y) - 1, 3, 2);
    for (const p of this.particles) {
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
    }

    drawAim(ctx, this.player, input, this.t);
    drawHud(ctx, this.player, this.hits);

    if (showHitboxes) {
      ctx.strokeStyle = '#00ff88';
      ctx.lineWidth = 1;
      for (const tg of this.targets) {
        if (tg.dead <= 0) ctx.strokeRect(Math.round(tg.x - tg.w / 2) + 0.5, Math.round(tg.y - tg.h / 2) + 0.5, tg.w, tg.h);
      }
      const p = this.player;
      ctx.strokeRect(Math.round(p.x - PLAYER.width / 2) + 0.5, Math.round(p.y - PLAYER.height) + 0.5, PLAYER.width, PLAYER.height);
    }
  }
}

function segmentHitsRect(x0, y0, x1, y1, rx, ry, rw, rh) {
  // 線分を細かく刻んで判定（弾は小さく速度も一定なので十分）
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 2));
  for (let i = 0; i <= steps; i++) {
    const x = x0 + ((x1 - x0) * i) / steps;
    const y = y0 + ((y1 - y0) * i) / steps;
    if (x >= rx && x <= rx + rw && y >= ry && y <= ry + rh) return true;
  }
  return false;
}

function drawBackground(ctx, t) {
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
    const h = 30 + ((i * 37) % 4) * 12 + ((i + 7) % 3) * 8;
    ctx.fillRect(x, GROUND_Y - h, 34, h);
    ctx.fillRect(x + 38, GROUND_Y - h * 0.6, 18, h * 0.6);
  }
  // 地面
  ctx.fillStyle = '#2b2f3a';
  ctx.fillRect(0, GROUND_Y, VIEW_W, VIEW_H - GROUND_Y);
  ctx.fillStyle = '#4a5061';
  ctx.fillRect(0, GROUND_Y, VIEW_W, 1);
  ctx.fillStyle = '#353a47';
  for (let x = 0; x < VIEW_W; x += 16) ctx.fillRect(x, GROUND_Y + 6, 8, 1);
}

function drawBase(ctx) {
  const x = BASE.x;
  const w = BASE.width;
  ctx.fillStyle = '#151a26';
  ctx.fillRect(x, GROUND_Y - 70, w, 70);
  ctx.fillStyle = '#3a4a6b';
  ctx.fillRect(x, GROUND_Y - 68, w - 2, 68);
  ctx.fillStyle = '#5a7099';
  ctx.fillRect(x, GROUND_Y - 68, w - 2, 2);
  for (let y = GROUND_Y - 60; y < GROUND_Y - 4; y += 10) {
    ctx.fillStyle = '#2a3550';
    ctx.fillRect(x + 4, y, w - 10, 6);
    ctx.fillStyle = '#4d8dff';
    ctx.fillRect(x + w - 8, y + 2, 2, 2);
  }
}

function drawAim(ctx, player, input, t) {
  const m = player.muzzle;
  const ax = Math.round(input.aim.x);
  const ay = Math.round(input.aim.y);
  // 点線の照準線
  const d = Math.hypot(ax - m.x, ay - m.y);
  const n = Math.floor(d / 6);
  ctx.fillStyle = 'rgba(255,233,168,0.45)';
  for (let i = 1; i < n; i++) {
    ctx.fillRect(Math.round(m.x + ((ax - m.x) * i) / n), Math.round(m.y + ((ay - m.y) * i) / n), 1, 1);
  }
  // 照準マーク
  const blink = Math.floor(t * 4) % 2 ? '#ffe9a8' : '#ffffff';
  ctx.fillStyle = blink;
  ctx.fillRect(ax - 5, ay, 3, 1);
  ctx.fillRect(ax + 3, ay, 3, 1);
  ctx.fillRect(ax, ay - 5, 1, 3);
  ctx.fillRect(ax, ay + 3, 1, 3);
}

function drawHud(ctx, player, hits) {
  // ブーストゲージ（自機の頭上）
  const p = player;
  const w = 20;
  const x = Math.round(p.x - w / 2);
  const y = Math.round(p.y - PLAYER.height - 6);
  ctx.fillStyle = '#151a26';
  ctx.fillRect(x - 1, y - 1, w + 2, 4);
  ctx.fillStyle = p.boosting ? '#ffd44d' : p.boostEnergy >= PLAYER.boost.minToStart ? '#4d8dff' : '#7d2330';
  ctx.fillRect(x, y, Math.round((w * p.boostEnergy) / PLAYER.boost.max), 2);

  // 左上：表示テスト
  ctx.fillStyle = '#e8ecf5';
  ctx.font = '8px monospace';
  ctx.textBaseline = 'top';
  ctx.fillText(`M0 TEST RANGE   HITS ${hits}`, 36, 6);
}
