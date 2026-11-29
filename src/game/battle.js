// 戦闘シーン：ウェーブの進行、敵、弾、拠点HP、勝敗
import { VIEW_W, GROUND_Y, BASE, WEAPON, WAVE, PLAYER } from '../config.js';
import { Player } from './player.js';
import { Walker } from './enemies.js';
import { Effects } from './effects.js';
import { drawBackground, drawBase } from './stageArt.js';
import { drawText } from '../gfx/font.js';

const MAX_BULLETS = 300;
const ENEMY_TYPES = { walker: Walker };

export class Battle {
  /**
   * @param stage ステージ定義（src/data/）
   * @param onEvent (type, info) => void  'prep' | 'wave' | 'won' | 'lost' を通知
   */
  constructor(sprites, stage, onEvent = () => {}) {
    this.sprites = sprites;
    this.stage = stage;
    this.onEvent = onEvent;
    this.t = 0;
    this.player = new Player();
    this.bullets = [];
    this.enemies = [];
    this.fx = new Effects();
    this.baseHp = BASE.maxHp;
    this.baseFlash = 0;
    this.waveIndex = -1; // 0 始まり。準備中は「次のウェーブ - 1」
    this.state = 'ready'; // 'ready' | 'prep' | 'wave' | 'won' | 'lost'
    this.timer = 0;
    this.spawnQueue = [];
    this.stats = { kills: 0, shots: 0, hits: 0, time: 0 };
  }

  get totalWaves() {
    return this.stage.waves.length;
  }

  /** 画面に残っている敵＋これから出る敵 */
  get remaining() {
    return this.enemies.length + this.spawnQueue.length;
  }

  start() {
    this.#enterPrep(WAVE.firstPrep);
  }

  /** 準備時間を飛ばしてすぐにウェーブを始める */
  skipPrep() {
    if (this.state === 'prep') this.timer = 0;
  }

  #enterPrep(time) {
    this.state = 'prep';
    this.timer = time;
    this.onEvent('prep', { next: this.waveIndex + 2, total: this.totalWaves });
  }

  #enterWave() {
    this.waveIndex++;
    this.state = 'wave';
    const def = this.stage.waves[this.waveIndex];
    // 出現予定表を作る（何秒後に何を出すか）
    let at = 0;
    this.spawnQueue = [];
    for (const g of def.groups) {
      at += g.delay ?? 0;
      for (let i = 0; i < g.count; i++) {
        this.spawnQueue.push({ at, type: g.type, hpMul: def.hpMul ?? 1 });
        at += g.interval;
      }
    }
    this.timer = 0;
    this.onEvent('wave', { wave: this.waveIndex + 1, total: this.totalWaves });
  }

  damageBase(dmg, x, y) {
    if (this.state === 'won' || this.state === 'lost') return;
    this.baseHp = Math.max(0, this.baseHp - dmg);
    this.baseFlash = 0.15;
    this.fx.spark(x, y, 6, '#ffd44d');
    this.fx.shake(2, 0.15);
  }

  update(dt, input) {
    this.t += dt;
    if (this.state === 'ready') return;
    const playing = this.state === 'prep' || this.state === 'wave';
    if (playing) this.stats.time += dt;

    // ウェーブ進行
    if (this.state === 'prep') {
      this.timer -= dt;
      if (this.timer <= 0) this.#enterWave();
    } else if (this.state === 'wave') {
      this.timer += dt;
      while (this.spawnQueue.length && this.spawnQueue[0].at <= this.timer) {
        const s = this.spawnQueue.shift();
        this.enemies.push(new ENEMY_TYPES[s.type](WAVE.spawnX, s.hpMul));
      }
    }

    // 自機（射程内に敵がいれば撃つ）
    const m = this.player.muzzle;
    const canFire = playing && this.enemies.some((e) => e.x < VIEW_W && Math.hypot(e.x - m.x, e.y - e.h / 2 - m.y) < WEAPON.range);
    this.player.update(
      dt,
      input,
      (x, y, vx, vy) => {
        if (this.bullets.length >= MAX_BULLETS) return;
        this.bullets.push({ x, y, vx, vy, life: WEAPON.range / WEAPON.bulletSpeed });
        this.stats.shots++;
      },
      canFire,
    );

    for (const e of this.enemies) e.update(dt, this);
    this.#updateBullets(dt);

    for (const e of this.enemies) {
      if (e.dead) {
        this.stats.kills++;
        this.fx.explode(e.x, e.y - e.h / 2);
        this.fx.shake(1, 0.08);
      }
    }
    this.enemies = this.enemies.filter((e) => !e.dead);

    this.baseFlash = Math.max(0, this.baseFlash - dt);
    this.fx.update(dt);

    // 勝敗（同じフレームで両方満たしたら敗北を優先）
    if (playing && this.baseHp <= 0) {
      this.state = 'lost';
      this.fx.explode(BASE.width / 2, GROUND_Y - 40);
      this.fx.explode(BASE.width / 2, GROUND_Y - 15);
      this.fx.shake(4, 0.5);
      this.onEvent('lost', this.result());
    } else if (this.state === 'wave' && this.remaining === 0) {
      if (this.waveIndex + 1 >= this.totalWaves) {
        this.state = 'won';
        this.onEvent('won', this.result());
      } else {
        this.#enterPrep(WAVE.prep);
      }
    }
  }

  #updateBullets(dt) {
    for (const b of this.bullets) {
      const px = b.x;
      const py = b.y;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      for (const e of this.enemies) {
        if (e.dead || b.life <= 0) continue;
        const r = e.box;
        if (segmentHitsRect(px, py, b.x, b.y, r.x, r.y, r.w, r.h)) {
          b.life = 0;
          e.hit(WEAPON.damage);
          this.stats.hits++;
          this.fx.spark(b.x, b.y, 3, '#fff4d6');
        }
      }
      if (b.life > 0 && b.y >= GROUND_Y) {
        b.life = 0;
        this.fx.spark(b.x, GROUND_Y, 2, '#a5adbd');
      }
    }
    this.bullets = this.bullets.filter((b) => b.life > 0 && b.x < VIEW_W + 8 && b.x > -8 && b.y > -8);
  }

  result() {
    return {
      won: this.state === 'won',
      wave: Math.max(1, this.waveIndex + 1),
      total: this.totalWaves,
      kills: this.stats.kills,
      baseHp: this.baseHp,
      time: this.stats.time,
      accuracy: this.stats.shots ? this.stats.hits / this.stats.shots : 0,
    };
  }

  // ---------- 描画 ----------
  draw(ctx, input, showHitboxes) {
    const o = this.fx.offset;
    ctx.save();
    ctx.translate(o.x, o.y);

    drawBackground(ctx, this.t);
    if (this.state !== 'lost' || this.fx.shakeTime > 0.3) drawBase(ctx, this.baseFlash, this.baseHp / BASE.maxHp);
    else drawRuins(ctx);

    for (const e of this.enemies) e.draw(ctx, this.sprites, this.t);
    this.player.draw(ctx, this.sprites, this.t);

    ctx.fillStyle = '#ffe9a8';
    for (const b of this.bullets) ctx.fillRect(Math.round(b.x) - 1, Math.round(b.y) - 1, 3, 2);
    this.fx.draw(ctx);

    if (this.state === 'prep' || this.state === 'wave') drawAim(ctx, this.player, input, this.t);

    if (showHitboxes) {
      ctx.strokeStyle = '#00ff88';
      ctx.lineWidth = 1;
      for (const e of this.enemies) {
        const r = e.box;
        ctx.strokeRect(Math.round(r.x) + 0.5, Math.round(r.y) + 0.5, r.w, r.h);
      }
    }
    ctx.restore();

    this.#drawHud(ctx);
  }

  #drawHud(ctx) {
    // 拠点HP（左上）
    const ratio = this.baseHp / BASE.maxHp;
    drawText(ctx, 'BASE', 36, 6);
    ctx.fillStyle = '#151a26';
    ctx.fillRect(54, 5, 82, 7);
    ctx.fillStyle = ratio > 0.5 ? '#4d8dff' : ratio > 0.25 ? '#ffd44d' : '#ff5a4a';
    ctx.fillRect(55, 6, Math.round(80 * ratio), 5);
    drawText(ctx, `${Math.ceil(this.baseHp)}`, 140, 6);

    // ウェーブと残り敵数（中央上）
    const wave = this.state === 'prep' ? this.waveIndex + 2 : Math.max(1, this.waveIndex + 1);
    drawText(ctx, `WAVE ${Math.min(wave, this.totalWaves)}/${this.totalWaves}`, 240, 6, { align: 'center' });
    if (this.state === 'wave') drawText(ctx, `ENEMY ${this.remaining}`, 240, 14, { align: 'center', color: '#ff8a5c' });

    // 撃破数（右上、一時停止ボタンを避ける）
    drawText(ctx, `KILLS ${this.stats.kills}`, 420, 6, { align: 'right' });

    // ブーストゲージ（自機の頭上）
    const p = this.player;
    const w = 20;
    const x = Math.round(p.x - w / 2);
    const y = Math.round(p.y - PLAYER.height - 6);
    ctx.fillStyle = '#151a26';
    ctx.fillRect(x - 1, y - 1, w + 2, 4);
    ctx.fillStyle = p.boosting ? '#ffd44d' : p.boostEnergy >= PLAYER.boost.minToStart ? '#4d8dff' : '#7d2330';
    ctx.fillRect(x, y, Math.round((w * p.boostEnergy) / PLAYER.boost.max), 2);

    // 準備中のカウントダウン
    if (this.state === 'prep') {
      const n = this.waveIndex + 2;
      const label = n === this.totalWaves ? 'FINAL WAVE' : `WAVE ${n}`;
      drawText(ctx, label, 240, 92, { align: 'center', size: 3, color: '#ffd44d' });
      drawText(ctx, `${Math.ceil(this.timer)}`, 240, 116, { align: 'center', size: 2 });
    }
  }
}

function drawRuins(ctx) {
  ctx.fillStyle = '#151a26';
  ctx.fillRect(0, GROUND_Y - 22, 26, 22);
  ctx.fillStyle = '#2a3550';
  ctx.fillRect(0, GROUND_Y - 20, 10, 20);
  ctx.fillRect(12, GROUND_Y - 12, 12, 12);
}

function segmentHitsRect(x0, y0, x1, y1, rx, ry, rw, rh) {
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 2));
  for (let i = 0; i <= steps; i++) {
    const x = x0 + ((x1 - x0) * i) / steps;
    const y = y0 + ((y1 - y0) * i) / steps;
    if (x >= rx && x <= rx + rw && y >= ry && y <= ry + rh) return true;
  }
  return false;
}

export function drawAim(ctx, player, input, t) {
  const m = player.muzzle;
  const ax = Math.round(input.aim.x);
  const ay = Math.round(input.aim.y);
  const d = Math.hypot(ax - m.x, ay - m.y);
  const n = Math.floor(d / 6);
  ctx.fillStyle = 'rgba(255,233,168,0.45)';
  for (let i = 1; i < n; i++) {
    ctx.fillRect(Math.round(m.x + ((ax - m.x) * i) / n), Math.round(m.y + ((ay - m.y) * i) / n), 1, 1);
  }
  ctx.fillStyle = Math.floor(t * 4) % 2 ? '#ffe9a8' : '#ffffff';
  ctx.fillRect(ax - 5, ay, 3, 1);
  ctx.fillRect(ax + 3, ay, 3, 1);
  ctx.fillRect(ax, ay - 5, 1, 3);
  ctx.fillRect(ax, ay + 3, 1, 3);
}
