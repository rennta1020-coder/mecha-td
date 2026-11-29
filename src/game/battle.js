// 戦闘シーン：ウェーブの進行、敵、弾、拠点HP、自機HP、支援タレット、勝敗
import { VIEW_W, GROUND_Y, BASE, WEAPON, WAVE, PLAYER, TURRET, ENEMY } from '../config.js';
import { Player } from './player.js';
import { ENEMY_CLASSES, overlap } from './enemies.js';
import { Turret } from './turrets.js';
import { Effects } from './effects.js';
import { drawBackground, drawBase } from './stageArt.js';
import { drawText } from '../gfx/font.js';

const MAX_BULLETS = 400;

export class Battle {
  /**
   * @param stage ステージ定義（src/data/）
   * @param onEvent (type, info) => void  'prep' | 'wave' | 'boss' | 'won' | 'lost' を通知
   */
  constructor(sprites, stage, onEvent = () => {}) {
    this.sprites = sprites;
    this.stage = stage;
    this.onEvent = onEvent;
    this.t = 0;
    this.player = new Player();
    this.bullets = []; // 味方の弾（自機・タレット）
    this.enemyShots = []; // 敵の弾（ミサイル・砲弾・爆弾など）
    this.enemies = [];
    this.turrets = [null, null, null];
    this.energy = TURRET.startEnergy;
    this.fx = new Effects();
    this.baseMaxHp = BASE.maxHp;
    this.baseHp = BASE.maxHp;
    this.baseFlash = 0;
    this.waveIndex = -1;
    this.state = 'ready'; // 'ready' | 'prep' | 'wave' | 'won' | 'lost'
    this.timer = 0;
    this.spawnQueue = [];
    this.boss = null;
    this.bossWarn = 0;
    this.stats = { kills: 0, shots: 0, hits: 0, time: 0, deaths: 0 };
  }

  get totalWaves() {
    return this.stage.waves.length;
  }

  get remaining() {
    return this.enemies.length + this.spawnQueue.length;
  }

  get playing() {
    return this.state === 'prep' || this.state === 'wave';
  }

  start() {
    this.#enterPrep(WAVE.firstPrep);
  }

  skipPrep() {
    if (this.state === 'prep') this.timer = 0;
  }

  /** 次のウェーブに出てくる敵の種類と数 */
  preview(index = this.waveIndex + 1) {
    const def = this.stage.waves[index];
    if (!def) return [];
    const map = new Map();
    for (const g of def.groups) map.set(g.type, (map.get(g.type) ?? 0) + g.count);
    return [...map].map(([type, count]) => ({ type, count }));
  }

  // ---------- 支援タレット ----------
  canBuild(slot, type) {
    return this.state === 'prep' && !this.turrets[slot] && this.energy >= TURRET.types[type].cost;
  }

  build(slot, type) {
    if (!this.canBuild(slot, type)) return false;
    this.energy -= TURRET.types[type].cost;
    this.turrets[slot] = new Turret(type, slot);
    this.fx.spark(TURRET.slots[slot], GROUND_Y - 6, 8, '#9cc8ff');
    return true;
  }

  removeTurret(slot) {
    const t = this.turrets[slot];
    if (this.state !== 'prep' || !t) return false;
    this.energy += Math.floor(t.def.cost * TURRET.refundRate);
    this.turrets[slot] = null;
    return true;
  }

  canRepairBase() {
    return this.state === 'prep' && this.energy >= TURRET.baseRepair.cost && this.baseHp < this.baseMaxHp;
  }

  repairBase() {
    if (!this.canRepairBase()) return false;
    this.energy -= TURRET.baseRepair.cost;
    this.baseHp = Math.min(this.baseMaxHp, this.baseHp + TURRET.baseRepair.amount);
    this.fx.spark(BASE.width / 2, GROUND_Y - 40, 12, '#3ddc84');
    return true;
  }

  // ---------- 敵・弾の窓口（enemies.js / turrets.js から呼ばれる） ----------
  spawnEnemy(type, x, y, hpMul = 1) {
    const e = new ENEMY_CLASSES[type](x, y, type === 'boss' ? 1 : hpMul);
    this.enemies.push(e);
    if (type === 'boss') {
      this.boss = e;
      this.bossWarn = 3;
      this.onEvent('boss', {});
    }
    return e;
  }

  fireEnemyShot(shot) {
    this.enemyShots.push({ gravity: 0, life: 6, homingLeft: shot.homing ?? 0, ...shot });
  }

  fireFriendly(b) {
    if (this.bullets.length >= MAX_BULLETS) return;
    this.bullets.push({ life: 1.2, ...b });
  }

  damageBase(dmg, x, y) {
    if (!this.playing) return;
    this.baseHp = Math.max(0, this.baseHp - dmg);
    this.baseFlash = 0.15;
    this.fx.spark(x, y, 6, '#ffd44d');
    this.fx.shake(2, 0.15);
  }

  healBase(amount) {
    if (this.playing) this.baseHp = Math.min(this.baseMaxHp, this.baseHp + amount);
  }

  damagePlayer(dmg) {
    const p = this.player;
    if (p.takeDamage(dmg)) {
      this.stats.deaths++;
      this.fx.explode(p.x, p.y - 11);
      this.fx.explode(p.x + 4, p.y - 4);
      this.fx.shake(4, 0.35);
    } else if (p.alive && p.invuln <= 0) {
      this.fx.shake(2, 0.12);
    }
  }

  // ---------- 進行 ----------
  #enterPrep(time) {
    this.state = 'prep';
    this.timer = time;
    this.onEvent('prep', { next: this.waveIndex + 2, total: this.totalWaves, preview: this.preview() });
  }

  #enterWave() {
    this.waveIndex++;
    this.state = 'wave';
    const def = this.stage.waves[this.waveIndex];
    // 出現予定表：各グループは at 秒後に始まり、interval 秒ごとに1体
    this.spawnQueue = [];
    for (const g of def.groups) {
      for (let i = 0; i < g.count; i++) {
        this.spawnQueue.push({ at: (g.at ?? 0) + i * (g.interval ?? 1), type: g.type, hpMul: def.hpMul ?? 1 });
      }
    }
    this.spawnQueue.sort((a, b) => a.at - b.at);
    this.timer = 0;
    this.onEvent('wave', { wave: this.waveIndex + 1, total: this.totalWaves });
  }

  update(dt, input) {
    this.t += dt;
    if (this.state === 'ready') return;
    const playing = this.playing;
    if (playing) this.stats.time += dt;
    this.bossWarn = Math.max(0, this.bossWarn - dt);

    if (this.state === 'prep') {
      this.timer -= dt;
      if (this.timer <= 0) this.#enterWave();
    } else if (this.state === 'wave') {
      this.timer += dt;
      while (this.spawnQueue.length && this.spawnQueue[0].at <= this.timer) {
        const s = this.spawnQueue.shift();
        this.spawnEnemy(s.type, WAVE.spawnX + (ENEMY[s.type].width > 30 ? 20 : 0), undefined, s.hpMul);
      }
    }

    // 自機（射程内に敵がいれば撃つ）
    const p = this.player;
    const m = p.muzzle;
    const canFire = playing && this.enemies.some((e) => e.x < VIEW_W + 4 && Math.hypot(e.x - m.x, e.y - m.y) < WEAPON.range);
    p.update(
      dt,
      input,
      (x, y, vx, vy) => {
        this.fireFriendly({ x, y, vx, vy, damage: WEAPON.damage, life: WEAPON.range / WEAPON.bulletSpeed, fromPlayer: true });
        this.stats.shots++;
      },
      canFire,
    );

    for (const t of this.turrets) t?.update(dt, this);
    for (const e of this.enemies) e.update(dt, this);
    this.#updateBullets(dt);
    this.#updateEnemyShots(dt);

    for (const e of this.enemies) {
      if (e.dead && !e.noReward) {
        this.stats.kills++;
        this.energy += e.d.energy;
        this.fx.explode(e.x, e.y);
        if (e.w > 25) this.fx.explode(e.x + 8, e.y - 4);
        this.fx.shake(e.type === 'boss' ? 6 : 1, e.type === 'boss' ? 0.8 : 0.08);
      }
    }
    if (this.boss?.dead) {
      for (let i = 0; i < 6; i++) this.fx.explode(this.boss.x + (Math.random() - 0.5) * 50, this.boss.y + (Math.random() - 0.5) * 30);
      this.boss = null;
    }
    this.enemies = this.enemies.filter((e) => !e.dead && !e.escaped);

    this.baseFlash = Math.max(0, this.baseFlash - dt);
    this.fx.update(dt);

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
      if (b.life <= 0) continue;
      for (const e of this.enemies) {
        if (e.dead || b.life <= 0) continue;
        if (b.only === 'air' && !e.air) continue;
        if (b.only === 'ground' && e.air) continue;
        const r = e.box;
        if (!segmentHitsRect(px, py, b.x, b.y, r.x, r.y, r.w, r.h)) continue;
        b.life = 0;
        if (e.hit(b.damage, b) === 'blocked') {
          this.fx.spark(b.x, b.y, 3, '#7fe8ff');
        } else {
          if (b.fromPlayer) this.stats.hits++;
          this.fx.spark(b.x, b.y, 3, '#fff4d6');
        }
      }
      // 自機の弾はミサイル・爆弾・砲弾を撃ち落とせる
      if (b.life > 0 && b.fromPlayer) {
        for (const s of this.enemyShots) {
          if (s.kind !== 'bullet' && Math.abs(s.x - b.x) < 4 && Math.abs(s.y - b.y) < 4) {
            s.life = 0;
            b.life = 0;
            this.fx.spark(s.x, s.y, 8, '#ffd44d');
            break;
          }
        }
      }
      if (b.life > 0 && b.y >= GROUND_Y) {
        b.life = 0;
        this.fx.spark(b.x, GROUND_Y, 2, '#a5adbd');
      }
    }
    this.bullets = this.bullets.filter((b) => b.life > 0 && b.x < VIEW_W + 8 && b.x > -8 && b.y > -8);
  }

  #updateEnemyShots(dt) {
    const p = this.player;
    for (const s of this.enemyShots) {
      s.life -= dt;
      if (s.homingLeft > 0 && p.alive) {
        // ミサイル：しばらく自機の方へ曲がる
        s.homingLeft -= dt;
        const want = Math.atan2(p.y - 11 - s.y, p.x - s.x);
        const cur = Math.atan2(s.vy, s.vx);
        let diff = want - cur;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const a = cur + Math.max(-2.2 * dt, Math.min(2.2 * dt, diff));
        s.vx = Math.cos(a) * s.speed;
        s.vy = Math.sin(a) * s.speed;
      }
      s.vy += s.gravity * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.kind === 'missile' && Math.random() < dt * 30) {
        this.fx.particles.push({ x: s.x, y: s.y, vx: 0, vy: -5, life: 0.3, color: '#6b7487', size: 1 });
      }
      if (p.alive && p.invuln <= 0 && overlap({ x: s.x - 1, y: s.y - 1, w: 3, h: 3 }, p.box)) {
        this.damagePlayer(s.damage);
        this.fx.spark(s.x, s.y, 6, '#ff8a5c');
        s.life = 0;
        continue;
      }
      if (s.x <= BASE.width && s.y >= GROUND_Y - 70 && (s.kind === 'shell' || s.kind === 'bomb')) {
        this.damageBase(s.damage, s.x, s.y);
        this.fx.explode(s.x + 4, s.y);
        s.life = 0;
        continue;
      }
      if (s.y >= GROUND_Y) {
        s.life = 0;
        this.fx.spark(s.x, GROUND_Y, s.kind === 'bullet' ? 2 : 8, '#ff8a5c');
      }
    }
    this.enemyShots = this.enemyShots.filter((s) => s.life > 0 && s.x > -10 && s.x < VIEW_W + 10 && s.y > -40);
  }

  result() {
    return {
      won: this.state === 'won',
      wave: Math.max(1, this.waveIndex + 1),
      total: this.totalWaves,
      kills: this.stats.kills,
      baseHp: this.baseHp,
      time: this.stats.time,
      deaths: this.stats.deaths,
      accuracy: this.stats.shots ? this.stats.hits / this.stats.shots : 0,
    };
  }

  // ---------- 描画 ----------
  draw(ctx, input, showHitboxes) {
    const o = this.fx.offset;
    ctx.save();
    ctx.translate(o.x, o.y);

    drawBackground(ctx, this.t);
    if (this.state !== 'lost' || this.fx.shakeTime > 0.3) drawBase(ctx, this.baseFlash, this.baseHp / this.baseMaxHp);
    else drawRuins(ctx);

    // 設置スロット（準備中だけ番号を出す）
    TURRET.slots.forEach((x, i) => {
      ctx.fillStyle = '#353a47';
      ctx.fillRect(x - 8, GROUND_Y, 16, 2);
      if (this.state === 'prep' && !this.turrets[i]) {
        ctx.fillStyle = Math.floor(this.t * 3) % 2 ? '#4d8dff' : '#2a4a80';
        ctx.fillRect(x - 6, GROUND_Y - 1, 12, 1);
        drawText(ctx, `${i + 1}`, x, GROUND_Y - 9, { align: 'center', color: '#9cc8ff' });
      }
    });
    for (const t of this.turrets) t?.draw(ctx, this.sprites);

    for (const e of this.enemies) if (!e.air) e.draw(ctx, this.sprites);
    this.player.draw(ctx, this.sprites, this.t);
    for (const e of this.enemies) if (e.air) e.draw(ctx, this.sprites);

    for (const b of this.bullets) {
      ctx.fillStyle = b.color ?? '#ffe9a8';
      ctx.fillRect(Math.round(b.x) - 1, Math.round(b.y) - 1, 3, 2);
    }
    for (const s of this.enemyShots) drawShot(ctx, s, this.t);
    this.fx.draw(ctx);

    if (this.playing && this.player.alive) drawAim(ctx, this.player, input, this.t);

    if (showHitboxes) {
      ctx.strokeStyle = '#00ff88';
      ctx.lineWidth = 1;
      for (const e of this.enemies) {
        const r = e.box;
        ctx.strokeRect(Math.round(r.x) + 0.5, Math.round(r.y) + 0.5, r.w, r.h);
      }
      const pb = this.player.box;
      ctx.strokeRect(Math.round(pb.x) + 0.5, Math.round(pb.y) + 0.5, pb.w, pb.h);
    }
    ctx.restore();

    this.#drawHud(ctx);
  }

  #drawHud(ctx) {
    const bar = (x, y, w, ratio, color) => {
      ctx.fillStyle = '#151a26';
      ctx.fillRect(x - 1, y - 1, w + 2, 7);
      ctx.fillStyle = color;
      ctx.fillRect(x, y, Math.round(w * Math.max(0, ratio)), 5);
    };
    // 拠点と自機（左上）
    const ratio = this.baseHp / this.baseMaxHp;
    drawText(ctx, 'BASE', 36, 6);
    bar(55, 6, 80, ratio, ratio > 0.5 ? '#4d8dff' : ratio > 0.25 ? '#ffd44d' : '#ff5a4a');
    drawText(ctx, `${Math.ceil(this.baseHp)}`, 140, 6);
    const p = this.player;
    drawText(ctx, 'MECH', 36, 15);
    bar(55, 15, 50, p.hp / PLAYER.maxHp, '#3ddc84');
    ctx.fillStyle = '#7fe8ff';
    ctx.fillRect(55, 15, Math.round((50 * p.shield) / PLAYER.maxShield), 1);
    drawText(ctx, `EN ${this.energy}`, 112, 15, { color: '#9cc8ff' });

    // ウェーブと残り敵数（中央上）
    const wave = this.state === 'prep' ? this.waveIndex + 2 : Math.max(1, this.waveIndex + 1);
    drawText(ctx, `WAVE ${Math.min(wave, this.totalWaves)}/${this.totalWaves}`, 240, 6, { align: 'center' });
    if (this.state === 'wave' && !this.boss) drawText(ctx, `ENEMY ${this.remaining}`, 240, 14, { align: 'center', color: '#ff8a5c' });

    drawText(ctx, `KILLS ${this.stats.kills}`, 420, 6, { align: 'right' });

    // ボスのHP
    if (this.boss) {
      const b = this.boss;
      drawText(ctx, 'FORTRESS', 160, 24, { color: '#ff8a5c' });
      bar(196, 24, 150, b.hp / b.maxHp, b.enraged ? '#ff5a4a' : '#ff8a5c');
    }
    if (this.bossWarn > 0 && Math.floor(this.bossWarn * 4) % 2 === 0) {
      drawText(ctx, 'WARNING', 240, 70, { align: 'center', size: 3, color: '#ff5a4a' });
    }

    // ブースト（自機の頭上）
    if (p.alive) {
      const w = 20;
      const x = Math.round(p.x - w / 2);
      const y = Math.round(p.y - PLAYER.height - 6);
      ctx.fillStyle = '#151a26';
      ctx.fillRect(x - 1, y - 1, w + 2, 4);
      ctx.fillStyle = p.boosting ? '#ffd44d' : p.boostEnergy >= PLAYER.boost.minToStart ? '#4d8dff' : '#7d2330';
      ctx.fillRect(x, y, Math.round((w * p.boostEnergy) / PLAYER.boost.max), 2);
    } else if (this.playing) {
      drawText(ctx, 'MECH DOWN', 240, 100, { align: 'center', size: 2, color: '#ff5a4a' });
      drawText(ctx, `REBOOT ${Math.ceil(p.respawnTimer)}`, 240, 116, { align: 'center' });
    }

    if (this.state === 'prep') {
      const n = this.waveIndex + 2;
      const label = n === this.totalWaves ? 'FINAL WAVE' : `WAVE ${n}`;
      drawText(ctx, label, 240, 56, { align: 'center', size: 3, color: '#ffd44d' });
      drawText(ctx, `${Math.ceil(this.timer)}`, 240, 80, { align: 'center', size: 2 });
    }
  }
}

function drawShot(ctx, s, t) {
  const x = Math.round(s.x);
  const y = Math.round(s.y);
  if (s.kind === 'missile') {
    ctx.fillStyle = '#e8ecf5';
    ctx.fillRect(x - 2, y - 1, 4, 2);
    ctx.fillStyle = Math.floor(t * 20) % 2 ? '#ffd44d' : '#ff8a3d';
    ctx.fillRect(x - Math.sign(s.vx) * 3, y - 1, 2, 2);
  } else if (s.kind === 'bomb') {
    ctx.fillStyle = '#151a26';
    ctx.fillRect(x - 2, y - 2, 4, 5);
    ctx.fillStyle = '#ff5a4a';
    ctx.fillRect(x - 1, y - 1, 2, 1);
  } else if (s.kind === 'shell') {
    ctx.fillStyle = '#151a26';
    ctx.fillRect(x - 2, y - 2, 4, 4);
    ctx.fillStyle = '#ffd44d';
    ctx.fillRect(x - 1, y - 1, 2, 2);
  } else {
    ctx.fillStyle = Math.floor(t * 16) % 2 ? '#ff5aa8' : '#ffffff';
    ctx.fillRect(x - 1, y - 1, 3, 3);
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
