// 敵。M1 では地上を歩いて拠点を攻撃する「ウォーカー」のみ。
import { GROUND_Y, BASE, ENEMY } from '../config.js';

export class Walker {
  constructor(x, hpMul = 1) {
    const d = ENEMY.walker;
    this.kind = 'walker';
    this.x = x; // 中心
    this.y = GROUND_Y; // 足元
    this.w = d.width;
    this.h = d.height;
    this.maxHp = Math.round(d.hp * hpMul);
    this.hp = this.maxHp;
    this.speed = d.speed * (0.9 + Math.random() * 0.2); // 少しばらつかせて重なりを減らす
    this.state = 'walk'; // 'walk' | 'attack'
    this.attackTimer = 0;
    this.flash = 0;
    this.animT = Math.random();
    this.dead = false;
  }

  /** 当たり判定（左上と大きさ） */
  get box() {
    return { x: this.x - this.w / 2, y: this.y - this.h, w: this.w, h: this.h };
  }

  get windingUp() {
    return this.state === 'attack' && this.attackTimer <= ENEMY.walker.windup;
  }

  update(dt, battle) {
    const d = ENEMY.walker;
    this.flash = Math.max(0, this.flash - dt);
    if (this.state === 'walk') {
      this.x -= this.speed * dt;
      this.animT += dt * this.speed * 0.12;
      const stopX = BASE.width + this.w / 2 + 1;
      if (this.x <= stopX) {
        this.x = stopX;
        this.state = 'attack';
        this.attackTimer = d.attackInterval * 0.6;
      }
    } else {
      this.attackTimer -= dt;
      if (this.attackTimer <= 0) {
        this.attackTimer += d.attackInterval;
        battle.damageBase(d.damage, this.x - this.w / 2, this.y - 8);
      }
    }
  }

  hit(dmg) {
    this.hp -= dmg;
    this.flash = 0.06;
    if (this.hp <= 0) this.dead = true;
  }

  draw(ctx, sprites, t) {
    const frameB = this.state === 'walk' && Math.floor(this.animT) % 2 === 1;
    const key = frameB ? 'walkerB' : 'walker';
    const img = this.flash > 0 ? sprites[`${key}Flash`] : sprites[key];
    const left = Math.round(this.x - img.width / 2);
    const top = Math.round(this.y - img.height);
    ctx.drawImage(img, left, top);

    // 攻撃の予告：腕の先が点滅
    if (this.windingUp && Math.floor(t * 16) % 2 === 0) {
      ctx.fillStyle = '#ffd44d';
      ctx.fillRect(left - 1, top + 4, 2, 2);
    }

    // HPバー（減っているときだけ）
    if (this.hp < this.maxHp) {
      const w = 12;
      const bx = Math.round(this.x - w / 2);
      const by = top - 4;
      ctx.fillStyle = '#151a26';
      ctx.fillRect(bx - 1, by - 1, w + 2, 3);
      ctx.fillStyle = '#ff8a5c';
      ctx.fillRect(bx, by, Math.max(1, Math.round((w * this.hp) / this.maxHp)), 1);
    }
  }
}
