// 支援タレット：防衛ラインのスロットに設置する。
// 対地機銃・対空砲（Lv2 から敵の砲弾も迎撃）・修理ドローン・バリア発生器。
// 研究で、ミサイル砲台・レーザー砲・EMPタワーが増え、強化の上限が Lv3 から最大 Lv10 まで上がる。
import { GROUND_Y, TURRET } from '../config.js';

/** 強化の費用（level → level+1）。上限なら null */
export function upgradeCostFor(type, level, maxLevel = TURRET.maxLevel) {
  if (level >= maxLevel) return null;
  return Math.round(TURRET.types[type].cost * TURRET.upgradeCost[level - 1]);
}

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
    this.maxLevel = TURRET.maxLevel; // 研究で上がる（battle が設定する）
  }

  get upgradeCost() {
    return upgradeCostFor(this.type, this.level, this.maxLevel);
  }

  upgrade() {
    this.spent += this.upgradeCost;
    this.level++;
  }

  /** レベルと装備（モジュール等）の補正を掛けた性能 */
  stats(mods = {}) {
    // Lv3 までは大きく、Lv4 以降は緩やかに伸びる
    const L = this.level - 1;
    const lo = Math.min(L, 2);
    const hi = Math.max(0, L - 2);
    const p = TURRET.perLevel;
    const q = TURRET.perLevelHigh;
    const mul = (k) => p[k] ** lo * q[k] ** hi;
    const add = (k) => p[k] * lo + q[k] * hi;
    const d = this.def;
    return {
      damage: (d.damage ?? 0) * mul('damage') * (mods.turretDmg ?? 1),
      range: ((d.range ?? 0) + (this.type === 'emp' ? add('range') / 3 : add('range'))) * (mods.turretRange ?? 1),
      interval: ((d.interval ?? 1) * mul('interval')) / (mods.turretRate ?? 1),
      heal: (d.heal ?? 0) * mul('heal') * (mods.healMul ?? 1),
      barrierHp: ((d.barrierHp ?? 0) + add('barrierHp')) * (mods.barrierMul ?? 1),
      barrierRegen: (d.barrierRegen ?? 0) + add('barrierRegen'),
      slow: (d.slow ?? 0) * (1 + 0.12 * L), // EMP の鈍足の長さ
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
    if (this.type === 'emp') return this.#updateEmp(dt, battle, st);

    const both = this.def.targets === 'both';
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
        if ((!both && e.air !== wantAir) || e.dead || e.x > 478) continue;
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
      if (this.type === 'missile') {
        // 追尾ミサイル（2発）。当たった場所で爆発
        for (let i = 0; i < 2; i++) {
          battle.fireFriendly({
            kind: 'missile', x: mx, y: my - i * 3, vx: Math.cos(this.angle) * 60, vy: -80 - i * 30, speed: 210, target,
            damage: st.damage, attr: 'blast', splash: this.def.splash, life: 3, small: true,
          });
        }
        return;
      }
      if (this.type === 'laser') {
        // 貫通する光線
        battle.fireFriendly({
          x: mx, y: my, vx: Math.cos(this.angle) * 620, vy: Math.sin(this.angle) * 620, damage: st.damage, only: 'ground',
          pierce: 99, look: 'laser', color: '#ff6bd5', attr: 'energy', life: st.range / 620,
        });
        return;
      }
      battle.fireFriendly({
        x: mx, y: my, vx: Math.cos(this.angle) * speed, vy: Math.sin(this.angle) * speed,
        damage: st.damage, only: wantAir ? 'air' : 'ground', intercept: isShot,
        color: wantAir ? '#7fe8ff' : '#ffe9a8', attr: 'kinetic',
      });
    }
  }

  /** EMPタワー：近くに敵がいたら電磁パルスを出して、まとめて遅くする */
  #updateEmp(dt, battle, st) {
    this.timer -= dt;
    if (this.timer > 0) return;
    const near = battle.enemies.filter((e) => !e.dead && Math.abs(e.x - this.x) < st.range + e.w / 2 && e.x < 478);
    if (!near.length) return;
    this.timer = st.interval;
    this.pulse = 0.35;
    for (const e of near) e.slowTime = Math.max(e.slowTime ?? 0, st.slow);
    // 小さな光の輪と、地面を左右に走る電撃（効く範囲がわかるように）
    battle.fx.ring(this.x, GROUND_Y - 24, 14, '#7fe8ff', 0.3);
    for (let dx = 6; dx <= st.range; dx += 6) {
      for (const sgn of [-1, 1]) battle.fx.glow(this.x + sgn * dx, GROUND_Y - 3 - Math.random() * 6, Math.random() < 0.3 ? '#ffffff' : '#7fe8ff', { speed: 6, vy: -12, life: 0.15 + (dx / st.range) * 0.25 });
    }
    battle.fx.spark(this.x, GROUND_Y - 20, 8, '#c8f8ff', 60);
  }

  draw(ctx, sprites) {
    this.pulse = Math.max(0, (this.pulse ?? 0) - 1 / 60);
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
    } else if (this.type === 'emp') {
      // 電磁コイルの塔：パルスの瞬間に明るく光る
      const on = this.pulse > 0 || Math.floor(this.t * 3) % 2 === 0;
      ctx.fillStyle = '#151a26';
      ctx.fillRect(this.x - 4, GROUND_Y - 26, 8, 20);
      ctx.fillStyle = '#4a5061';
      ctx.fillRect(this.x - 3, GROUND_Y - 25, 6, 18);
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = on ? '#7fe8ff' : '#3fa8d0';
        ctx.fillRect(this.x - 4, GROUND_Y - 23 + i * 4, 8, 1);
      }
      ctx.fillStyle = this.pulse > 0 ? '#ffffff' : '#7fe8ff';
      ctx.fillRect(this.x - 2, GROUND_Y - 29, 4, 3);
      const img = sprites.turretBase;
      ctx.drawImage(img, Math.round(this.x - img.width / 2), GROUND_Y - img.height);
    } else {
      const back = this.recoil * 2;
      const len = 12 + Math.min(this.level, 6) * 2;
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(this.angle);
      if (this.type === 'missile') {
        // 2連の発射筒
        ctx.fillStyle = '#151a26';
        ctx.fillRect(-3 - back, -6, 14, 12);
        ctx.fillStyle = '#6b7487';
        ctx.fillRect(-2 - back, -5, 12, 4);
        ctx.fillRect(-2 - back, 1, 12, 4);
        ctx.fillStyle = '#ff8a3d';
        ctx.fillRect(9 - back, -4, 1, 2);
        ctx.fillRect(9 - back, 2, 1, 2);
      } else if (this.type === 'laser') {
        // 細長い砲身と、先端の集光レンズ
        ctx.fillStyle = '#151a26';
        ctx.fillRect(-2 - back, -3, len + 6, 6);
        ctx.fillStyle = '#4a5061';
        ctx.fillRect(-1 - back, -2, len + 4, 4);
        ctx.fillStyle = '#ff6bd5';
        ctx.fillRect(-1 - back, -1, len + 4, 1);
        ctx.fillStyle = Math.floor(this.t * 8) % 2 ? '#ffffff' : '#ff6bd5';
        ctx.fillRect(len + 3 - back, -2, 2, 4);
      } else if (this.type === 'aa') {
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
    // レベル表示：足もとに点を並べる（Lv4 以降は橙、Lv7 以降は赤）
    const n = this.level - 1;
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = i >= 6 ? '#ff5a4a' : i >= 3 ? '#ff9d2e' : '#ffd44d';
      ctx.fillRect(Math.round(this.x - n + i * 2), GROUND_Y - 1, 1, 1);
    }
  }
}
