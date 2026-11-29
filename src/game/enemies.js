// 敵の種類ごとの動き。座標は中心（x, y）。地上の敵は地面に足をつけて歩く。
// battle 側の窓口：damageBase / damagePlayer / fireEnemyShot / spawnEnemy / player / fx
import { GROUND_Y, BASE, ENEMY } from '../config.js';

const groundY = (h) => GROUND_Y - h / 2;

class Enemy {
  constructor(type, x, y, hpMul = 1) {
    const d = ENEMY[type];
    this.type = type;
    this.d = d;
    this.air = !!d.air;
    this.w = d.width;
    this.h = d.height;
    this.x = x;
    this.y = y ?? groundY(d.height);
    this.maxHp = Math.round(d.hp * hpMul);
    this.hp = this.maxHp;
    this.armor = d.armor ?? 0;
    this.flash = 0;
    this.dead = false;
    this.escaped = false; // 画面外へ去った（撃破扱いにしない）
    this.t = Math.random() * 10;
    this.facing = -1; // -1 = 左向き（絵の向き）
  }

  get box() {
    return { x: this.x - this.w / 2, y: this.y - this.h / 2, w: this.w, h: this.h };
  }

  /**
   * @param calc ダメージ。数値か、敵の分類（normal/light/heavy/shield）を受け取って値を返す関数
   * @returns 'hit' | 'blocked'
   */
  hit(calc) {
    const dmg = typeof calc === 'function' ? calc(this.d.class) : calc;
    this.hp -= Math.max(1, dmg - this.armor);
    this.flash = 0.06;
    if (this.hp <= 0) this.dead = true;
    return 'hit';
  }

  update(dt) {
    this.t += dt;
    this.flash = Math.max(0, this.flash - dt);
  }

  spriteKey() {
    return this.type;
  }

  draw(ctx, sprites) {
    const key = this.spriteKey();
    const img = sprites[key];
    const left = Math.round(this.x - img.width / 2);
    const top = Math.round(this.y + this.h / 2 - img.height);
    ctx.save();
    if (this.facing === 1) {
      ctx.translate(left + img.width, top);
      ctx.scale(-1, 1);
    } else {
      ctx.translate(left, top);
    }
    if (this.elite) {
      // エリート：金色のふちどり
      const gold = sprites[`${key}Gold`];
      if (gold) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) ctx.drawImage(gold, dx, dy);
    }
    if (this.slowTime > 0 && Math.floor(this.t * 8) % 2 === 0) ctx.globalAlpha = 0.75;
    ctx.drawImage(img, 0, 0);
    ctx.globalAlpha = 1;
    // 被弾時は白く光らせる（大きい敵ほど控えめに）
    if (this.flash > 0) {
      ctx.globalAlpha = this.w > 40 ? 0.35 : 0.7;
      ctx.drawImage(sprites[`${key}Flash`], 0, 0);
    }
    ctx.restore();
    this.drawExtra?.(ctx, left, top);
    if (this.hp < this.maxHp && this.type !== 'boss') {
      const w = Math.min(20, Math.max(10, this.w - 2));
      const bx = Math.round(this.x - w / 2);
      const by = top - 4;
      ctx.fillStyle = '#151a26';
      ctx.fillRect(bx - 1, by - 1, w + 2, 3);
      ctx.fillStyle = '#ff8a5c';
      ctx.fillRect(bx, by, Math.max(1, Math.round((w * this.hp) / this.maxHp)), 1);
    }
  }
}

// ---------- 地上 ----------

/** 歩いて拠点の前で止まり、拠点を叩く。輸送機から落とされることもある */
export class Walker extends Enemy {
  constructor(x, y, hpMul, type = 'walker') {
    super(type, x, y, hpMul);
    this.speed = this.d.speed * (0.9 + Math.random() * 0.2);
    this.state = 'walk';
    this.attackTimer = 0;
    this.vy = 0;
    this.walkAnim = Math.random();
  }

  get windingUp() {
    return this.state === 'attack' && this.attackTimer <= this.d.windup;
  }

  update(dt, battle) {
    super.update(dt);
    const floor = groundY(this.h);
    if (this.y < floor) {
      // 投下中
      this.vy += 400 * dt;
      this.y = Math.min(floor, this.y + this.vy * dt);
      if (this.y === floor) battle.fx.spark(this.x, GROUND_Y, 4, '#a5adbd');
      return;
    }
    if (this.state === 'walk') {
      this.x -= this.speed * dt;
      this.walkAnim += dt * this.speed * 0.12;
      const stopX = BASE.width + this.w / 2 + 1;
      if (this.x <= stopX) {
        this.x = stopX;
        this.state = 'attack';
        this.attackTimer = this.d.attackInterval * 0.6;
      }
    } else {
      this.attackTimer -= dt;
      if (this.attackTimer <= 0) {
        this.attackTimer += this.d.attackInterval;
        battle.damageBase(this.d.damage, this.x - this.w / 2, this.y);
      }
    }
  }

  spriteKey() {
    const b = this.state === 'walk' && Math.floor(this.walkAnim) % 2 === 1;
    return b ? `${this.type}B` : this.type;
  }

  drawExtra(ctx, left, top) {
    if (this.windingUp && Math.floor(this.t * 16) % 2 === 0) {
      ctx.fillStyle = '#ffd44d';
      ctx.fillRect(left - 1, top + 4, 2, 2);
    }
  }
}

/**
 * 前面にシールド。正面からの平らな弾はシールドが受け止める（シールドにも耐久がある）。
 * 上から撃ち下ろすか、後ろから撃つか、シールドを壊せば本体に当たる。
 */
export class Shieldbot extends Walker {
  constructor(x, y, hpMul) {
    super(x, y, hpMul, 'shieldbot');
    this.shieldHp = Math.round(this.d.shield * hpMul);
  }

  hit(calc, bullet) {
    if (this.shieldHp > 0 && bullet) {
      const steep = bullet.vy > Math.abs(bullet.vx) * 0.36; // 約20度より急な撃ち下ろしは素通し
      const frontal = bullet.vx > 0 && !steep;
      if (frontal || bullet.blast) {
        this.shieldHp -= typeof calc === 'function' ? calc('shield') : calc;
        this.shieldFlash = 0.08;
        if (this.shieldHp <= 0) this.shieldBroke = true;
        return 'blocked';
      }
    }
    return super.hit(calc);
  }

  spriteKey() {
    return this.shieldHp > 0 ? super.spriteKey() : super.spriteKey().replace('shieldbot', 'shieldbotBare');
  }

  update(dt, battle) {
    this.shieldFlash = Math.max(0, (this.shieldFlash ?? 0) - dt);
    if (this.shieldBroke) {
      this.shieldBroke = false;
      battle.fx.spark(this.x - this.w / 2, this.y, 12, '#7fe8ff', 120);
    }
    super.update(dt, battle);
  }

  drawExtra(ctx, left, top) {
    super.drawExtra(ctx, left, top);
    if (this.shieldFlash > 0) {
      ctx.fillStyle = '#7fe8ff';
      ctx.fillRect(left - 1, top + 3, 1, 9);
    }
  }
}

/** 高速で突っ込み、自機に触れるか拠点に届くと爆発 */
export class Kamikaze extends Enemy {
  constructor(x, y, hpMul) {
    super('kamikaze', x, y, hpMul);
  }

  update(dt, battle) {
    super.update(dt);
    this.x -= this.d.speed * dt;
    this.y = groundY(this.h) - Math.abs(Math.sin(this.t * 14)) * 1.5;
    const p = battle.player;
    if (p.alive && overlap(this.box, p.box)) {
      battle.damagePlayer(this.d.playerDamage);
      this.#blow(battle);
    } else if (this.x - this.w / 2 <= BASE.width) {
      battle.damageBase(this.d.baseDamage, this.x, this.y);
      this.#blow(battle);
    }
  }

  #blow(battle) {
    this.dead = true;
    this.noReward = true;
    battle.fx.explode(this.x, this.y);
    battle.fx.shake(3, 0.2);
  }

  drawExtra(ctx, left, top) {
    if (Math.floor(this.t * 10) % 2 === 0) {
      ctx.fillStyle = '#ff5a4a';
      ctx.fillRect(left + 5, top - 1, 2, 2);
    }
  }
}

/** 遠くで止まり、拠点へ砲弾を撃ち込む。装甲が厚い */
export class Tank extends Enemy {
  constructor(x, y, hpMul) {
    super('tank', x, y, hpMul);
    this.timer = this.d.shellInterval * 0.5;
  }

  update(dt, battle) {
    super.update(dt);
    if (this.x > this.d.stopX) {
      this.x -= this.d.speed * dt;
      return;
    }
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = this.d.shellInterval;
      const mx = this.x - this.w / 2;
      const my = this.y - this.h / 2;
      battle.fireEnemyShot(lob(mx, my, 15, GROUND_Y - 30, 1.7, 200, { kind: 'shell', damage: this.d.shellDamage }));
      battle.fx.spark(mx, my, 4, '#ffd44d');
    }
  }
}

// ---------- 空中 ----------

/** 小型ドローン。拠点の上空にとどまり、つつくように攻撃 */
export class Scout extends Enemy {
  constructor(x, y, hpMul) {
    super('scout', x, y ?? 60 + Math.random() * 70, hpMul);
    this.baseY = this.y;
    this.timer = this.d.attackInterval;
  }

  update(dt, battle) {
    super.update(dt);
    const hoverX = BASE.width + 6;
    if (this.x > hoverX) {
      this.x -= this.d.speed * dt;
      this.y = this.baseY + Math.sin(this.t * 3) * 8;
    } else {
      // 拠点の上で降下して攻撃
      this.baseY += (GROUND_Y - 80 - this.baseY) * Math.min(1, dt * 2);
      this.y = this.baseY + Math.sin(this.t * 5) * 4;
      this.x = hoverX + Math.sin(this.t * 2) * 6;
      this.timer -= dt;
      if (this.timer <= 0) {
        this.timer = this.d.attackInterval;
        battle.damageBase(this.d.damage, this.x - 6, this.y + 4, { ranged: true });
      }
    }
  }
}

/** 戦闘機。画面を行き来しながら自機を狙ってミサイルを撃つ */
export class Fighter extends Enemy {
  constructor(x, y, hpMul) {
    super('fighter', x, y ?? 40 + Math.random() * 50, hpMul);
    this.baseY = this.y;
    this.timer = 1;
  }

  update(dt, battle) {
    super.update(dt);
    this.x += this.facing * this.d.speed * dt;
    this.y = this.baseY + Math.sin(this.t * 1.5) * 10;
    if (this.facing === -1 && this.x < 70) this.facing = 1;
    if (this.facing === 1 && this.x > 450) this.facing = -1;
    this.timer -= dt;
    const p = battle.player;
    if (this.timer <= 0 && p.alive && this.x < 470) {
      this.timer = this.d.missileInterval;
      const dx = p.x - this.x;
      const dy = p.y - 11 - this.y;
      const len = Math.hypot(dx, dy) || 1;
      battle.fireEnemyShot({
        kind: 'missile', x: this.x, y: this.y + 3, vx: (dx / len) * 95, vy: (dy / len) * 95,
        damage: this.d.missileDamage, homing: 1.1, speed: 95,
      });
    }
  }
}

/** 爆撃機。拠点の真上まで来て爆弾を落とす。優先して落としたい */
export class Bomber extends Enemy {
  constructor(x, y, hpMul) {
    super('bomber', x, y ?? 45 + Math.random() * 20, hpMul);
    this.timer = 0.5;
  }

  update(dt, battle) {
    super.update(dt);
    const overBase = BASE.width / 2;
    if (this.x > overBase + 20) {
      this.x -= this.d.speed * dt;
    } else {
      this.x = overBase + 20 + Math.sin(this.t * 0.8) * 10;
      this.timer -= dt;
      if (this.timer <= 0) {
        this.timer = this.d.bombInterval;
        battle.fireEnemyShot({ kind: 'bomb', x: this.x - 4, y: this.y + 6, vx: -12, vy: 10, gravity: 220, damage: this.d.bombDamage });
      }
    }
  }
}

/** 輸送機。途中でウォーカーを投下して去っていく。投下前に落とせば増援は来ない */
export class Transport extends Enemy {
  constructor(x, y, hpMul) {
    super('transport', x, y ?? 35 + Math.random() * 15, hpMul);
    this.dropped = false;
    this.hpMul = hpMul;
  }

  update(dt, battle) {
    super.update(dt);
    this.x -= this.d.speed * dt;
    if (!this.dropped && this.x <= this.d.dropX) {
      this.dropped = true;
      for (let i = 0; i < this.d.drops; i++) {
        battle.spawnEnemy('walker', this.x + i * 16 - 4, this.y + 8, this.hpMul);
      }
    }
    if (this.x < -40) this.escaped = true;
  }

  drawExtra(ctx, left, top) {
    // 回転翼のちらつき
    if (Math.floor(this.t * 20) % 2 === 0) {
      ctx.fillStyle = '#a5adbd';
      ctx.fillRect(left + 1, top, 14, 1);
      ctx.fillRect(left + 19, top, 14, 1);
    }
  }
}

// ---------- ボス ----------

/** 多脚要塞。自機に3方向弾、拠点に迫撃砲、ときどきドローンを放つ。HPが半分を切ると攻撃が激しくなる */
export class Boss extends Enemy {
  constructor(x, y, hpMul) {
    super('boss', x, groundY(ENEMY.boss.height), hpMul);
    this.shot = 2;
    this.mortar = 3;
    this.spawn = 6;
    this.legT = 0;
  }

  get enraged() {
    return this.hp < this.maxHp / 2;
  }

  update(dt, battle) {
    super.update(dt);
    const d = this.d;
    if (this.x > d.stopX) {
      this.x -= d.speed * dt;
      this.legT += dt * 3;
      if (Math.floor(this.legT) !== Math.floor(this.legT - dt * 3)) battle.fx.shake(1, 0.08);
      return;
    }
    const rate = this.enraged ? 1.45 : 1;
    this.shot -= dt * rate;
    this.mortar -= dt * rate;
    this.spawn -= dt * rate;
    const p = battle.player;
    if (this.shot <= 0) {
      this.shot = d.shotInterval;
      if (p.alive) {
        const sx = this.x - this.w / 2 + 2;
        const sy = this.y - this.h / 2 + 6;
        const base = Math.atan2(p.y - 11 - sy, p.x - sx);
        const spread = this.enraged ? [-0.24, -0.12, 0, 0.12, 0.24] : [-0.16, 0, 0.16];
        for (const a of spread) {
          battle.fireEnemyShot({ kind: 'bullet', x: sx, y: sy, vx: Math.cos(base + a) * 120, vy: Math.sin(base + a) * 120, damage: d.shotDamage });
        }
        battle.fx.spark(sx, sy, 5, '#ffd44d');
      }
    }
    if (this.mortar <= 0) {
      this.mortar = d.mortarInterval;
      const mx = this.x + 20;
      const my = this.y - this.h / 2;
      battle.fireEnemyShot(lob(mx, my, 15, GROUND_Y - 30, 2.0, 200, { kind: 'shell', damage: d.mortarDamage }));
    }
    if (this.spawn <= 0) {
      this.spawn = d.spawnInterval;
      battle.spawnEnemy('scout', this.x, this.y - 20);
      battle.spawnEnemy('scout', this.x + 10, this.y - 30);
    }
  }

  spriteKey() {
    return Math.floor(this.legT) % 2 ? 'bossB' : 'boss';
  }

  drawExtra(ctx, left, top) {
    if (this.enraged && Math.floor(this.t * 6) % 2 === 0) {
      ctx.fillStyle = '#ff5a4a';
      ctx.fillRect(left + 2, top + 17, 3, 3);
    }
  }
}

export const ENEMY_CLASSES = {
  walker: Walker,
  shieldbot: Shieldbot,
  kamikaze: Kamikaze,
  tank: Tank,
  scout: Scout,
  fighter: Fighter,
  bomber: Bomber,
  transport: Transport,
  boss: Boss,
};

/** 敵の日本語名（防衛準備画面の予告用） */
export const ENEMY_NAMES = {
  walker: 'ウォーカー',
  shieldbot: 'シールドボット',
  kamikaze: '自爆ロボ',
  tank: '重戦車',
  scout: 'スカウトドローン',
  fighter: '戦闘機',
  bomber: '爆撃機',
  transport: '輸送機',
  boss: '多脚要塞',
};

export function overlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

/** (x0,y0) から (tx,ty) へ time 秒で届く放物線の弾 */
function lob(x0, y0, tx, ty, time, gravity, extra) {
  return {
    x: x0, y: y0, gravity,
    vx: (tx - x0) / time,
    vy: (ty - y0 - 0.5 * gravity * time * time) / time,
    ...extra,
  };
}
