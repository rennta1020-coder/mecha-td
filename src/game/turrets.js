// 支援タレット：防衛ラインのスロットに設置する。
// 対地機銃・対空砲（Lv2 から敵の砲弾も迎撃）・修理ドローン・バリア発生器。Lv3 まで強化できる。
import { GROUND_Y, TURRET } from '../config.js';

const INTERCEPTABLE = new Set(['shell', 'bomb', 'missile']);

export class Turret {
  constructor(type, slot) {
    this.type = type;
    this.slot = slot;
    this.def = TURRET.types[type];
    this.level = 1;
    this.spent = this.def.cost; // 撤去時の払い戻し計算用
    this.x = TURRET.slots[slot];
    this.y = GROUND_Y - 8; // 砲身の付け根
    this.timer = 0;
    this.angle = type === 'aa' ? -Math.PI / 3 : 0; // 0 = 右向き水平、負 = 上向き
    this.t = Math.random() * 10;
    this.recoil = 0;
  }

  get upgradeCost() {
    if (this.level >= TURRET.maxLevel) return null;
    return Math.round(this.def.cost * TURRET.upgradeCost[this.level - 1]);
  }

  upgrade() {
    this.spent += this.upgradeCost;
    this.level++;
  }

  /** レベルと装備（モジュール等）の補正を掛けた性能 */
  stats(mods = {}) {
    const L = this.level - 1;
    const p = TURRET.perLevel;
    const d = this.def;
    return {
      damage: (d.damage ?? 0) * p.damage ** L * (mods.turretDmg ?? 1),
      range: ((d.range ?? 0) + p.range * L) * (mods.turretRange ?? 1),
      interval: ((d.interval ?? 1) * p.interval ** L) / (mods.turretRate ?? 1),
      heal: (d.heal ?? 0) * p.heal ** L * (mods.healMul ?? 1),
      barrierHp: ((d.barrierHp ?? 0) + p.barrierHp * L) * (mods.barrierMul ?? 1),
      barrierRegen: (d.barrierRegen ?? 0) + p.barrierRegen * L,
    };
  }

  update(dt, battle) {
    this.t += dt;
    this.recoil = Math.max(0, this.recoil - dt * 10);
    const st = this.stats(battle.turretMods);
    if (this.type === 'repair') {
      battle.healBase(st.heal * dt);
      if (battle.baseHp < battle.baseMaxHp && Math.random() < dt * 3) {
        battle.fx.particles.push({ x: this.x, y: GROUND_Y - 22, vx: -40 - Math.random() * 30, vy: -10, life: 0.5, color: '#3ddc84', size: 1 });
      }
      return;
    }
    if (this.type === 'barrier') return; // バリアは battle 側で処理

    const wantAir = this.def.targets === 'air';
    let target = null;
    let isShot = false;
    // 対空砲 Lv2 以上：拠点や自機に向かう砲弾・爆弾・ミサイルを優先して撃ち落とす
    if (wantAir && this.level >= this.def.interceptFrom) {
      for (const s of battle.enemyShots) {
        if (!INTERCEPTABLE.has(s.kind) || s.life <= 0 || s.targeted) continue;
        if (Math.hypot(s.x - this.x, s.y - this.y) > st.range * 0.8 || s.y > GROUND_Y - 12) continue;
        if (!target || s.x < target.x) target = s;
      }
      isShot = !!target;
    }
    if (!target) {
      for (const e of battle.enemies) {
        if (e.air !== wantAir || e.dead || e.x > 478) continue;
        if (Math.hypot(e.x - this.x, e.y - this.y) > st.range) continue;
        if (!target || e.x < target.x) target = e; // 拠点に近い敵を優先
      }
    }
    if (!target) return;

    const speed = 320;
    const lead = Math.hypot(target.x - this.x, target.y - this.y) / speed;
    let tx = target.x;
    let ty = target.y;
    if (isShot) {
      tx += target.vx * lead;
      ty += target.vy * lead + 0.5 * (target.gravity ?? 0) * lead * lead;
    } else {
      const vxGuess = target.type === 'fighter' ? target.facing * target.d.speed : -(target.d.speed ?? 0);
      tx += vxGuess * lead;
    }
    this.angle = Math.atan2(ty - this.y, tx - this.x);
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = isShot ? Math.min(st.interval, 0.25) : st.interval;
      if (isShot) target.targeted = true; // 同じ弾を何基も狙わない
      this.recoil = 1;
      const mx = this.x + Math.cos(this.angle) * 9;
      const my = this.y + Math.sin(this.angle) * 9;
      battle.fireFriendly({
        x: mx, y: my, vx: Math.cos(this.angle) * speed, vy: Math.sin(this.angle) * speed,
        damage: st.damage, only: wantAir ? 'air' : 'ground', intercept: isShot,
        color: wantAir ? '#7fe8ff' : '#ffe9a8', attr: 'kinetic',
      });
    }
  }

  draw(ctx, sprites) {
    if (this.type === 'repair') {
      const img = sprites.repair;
      const bob = Math.round(Math.sin(this.t * 3) * 2);
      ctx.drawImage(img, Math.round(this.x - img.width / 2), GROUND_Y - 26 + bob);
      ctx.fillStyle = '#151a26';
      ctx.fillRect(this.x - 5, GROUND_Y - 3, 10, 3);
      ctx.fillStyle = '#3ddc84';
      ctx.fillRect(this.x - 1, GROUND_Y - 2, 2, 1);
    } else if (this.type === 'barrier') {
      ctx.fillStyle = '#151a26';
      ctx.fillRect(this.x - 2, GROUND_Y - 22, 4, 16);
      ctx.fillStyle = '#6b7487';
      ctx.fillRect(this.x - 1, GROUND_Y - 21, 2, 14);
      ctx.fillStyle = Math.floor(this.t * 4) % 2 ? '#7fe8ff' : '#3fa8d0';
      ctx.fillRect(this.x - 3, GROUND_Y - 25, 6, 3);
      const img = sprites.turretBase;
      ctx.drawImage(img, Math.round(this.x - img.width / 2), GROUND_Y - img.height);
    } else {
      const back = this.recoil * 2;
      const len = 12 + this.level * 2;
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(this.angle);
      if (this.type === 'aa') {
        ctx.fillStyle = '#151a26';
        ctx.fillRect(-2 - back, -4, len + 2, 8);
        ctx.fillStyle = '#7fe8ff';
        ctx.fillRect(-1 - back, -3, len, 2);
        ctx.fillRect(-1 - back, 1, len, 2);
      } else {
        ctx.fillStyle = '#151a26';
        ctx.fillRect(-2 - back, -2, len + 2, 5);
        ctx.fillStyle = '#a5adbd';
        ctx.fillRect(-1 - back, -1, len, 3);
      }
      ctx.restore();
      const img = sprites.turretBase;
      ctx.drawImage(img, Math.round(this.x - img.width / 2), GROUND_Y - img.height);
    }
    // レベル表示（小さな星）
    for (let i = 1; i < this.level; i++) {
      ctx.fillStyle = '#ffd44d';
      ctx.fillRect(this.x - 6 + (i - 1) * 4, GROUND_Y - 1, 2, 1);
    }
  }
}
