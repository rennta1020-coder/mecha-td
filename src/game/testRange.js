// M0「試射場」：操作・照準・射撃・描画の確認用シーン。
// 本番の敵やウェーブは M1 以降で battle/ 側に作る。
import { VIEW_W, GROUND_Y, PLAYER, WEAPON } from '../config.js';
import { Player } from './player.js';
import { drawBackground, drawBase } from './stageArt.js';
import { drawAim } from './battle.js';
import { drawText } from '../gfx/font.js';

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
      { kind: 'walker', x: 400, y: GROUND_Y - 7, baseY: GROUND_Y - 7, w: 14, h: 13, hp: 14, maxHp: 14, flash: 0, phase: 0, dead: 0 },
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
  drawText(ctx, `TEST RANGE   HITS ${hits}`, 36, 6);
}
