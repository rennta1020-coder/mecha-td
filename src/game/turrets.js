// 支援タレット：防衛ライン上のスロットに設置する。対地機銃・対空砲・修理ドローン
import { GROUND_Y, TURRET } from '../config.js';

export class Turret {
  constructor(type, slot) {
    this.type = type;
    this.slot = slot;
    this.def = TURRET.types[type];
    this.x = TURRET.slots[slot];
    this.y = GROUND_Y - 8; // 砲身の付け根
    this.timer = 0;
    this.angle = type === 'aa' ? -Math.PI / 3 : 0; // 0 = 右向き水平、負 = 上向き
    this.t = Math.random() * 10;
    this.recoil = 0;
  }

  update(dt, battle) {
    this.t += dt;
    this.recoil = Math.max(0, this.recoil - dt * 10);
    if (this.type === 'repair') {
      battle.healBase(this.def.heal * dt);
      if (battle.baseHp < battle.baseMaxHp && Math.random() < dt * 3) {
        battle.fx.particles.push({ x: this.x, y: GROUND_Y - 22, vx: -40 - Math.random() * 30, vy: -10, life: 0.5, color: '#3ddc84', size: 1 });
      }
      return;
    }
    const wantAir = this.def.targets === 'air';
    let target = null;
    for (const e of battle.enemies) {
      if (e.air !== wantAir || e.dead || e.x > 478) continue;
      const d = Math.hypot(e.x - this.x, e.y - this.y);
      if (d > this.def.range) continue;
      if (!target || e.x < target.x) target = e; // 拠点に近い敵を優先
    }
    if (!target) return;
    // 弾の速さを考えて少し先を狙う
    const speed = 320;
    const lead = Math.hypot(target.x - this.x, target.y - this.y) / speed;
    const vxGuess = target.type === 'fighter' ? target.facing * target.d.speed : -(target.d.speed ?? 0);
    const tx = target.x + vxGuess * lead;
    const ty = target.y;
    this.angle = Math.atan2(ty - this.y, tx - this.x);
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = this.def.interval;
      this.recoil = 1;
      const mx = this.x + Math.cos(this.angle) * 9;
      const my = this.y + Math.sin(this.angle) * 9;
      battle.fireFriendly({
        x: mx, y: my, vx: Math.cos(this.angle) * speed, vy: Math.sin(this.angle) * speed,
        damage: this.def.damage, only: wantAir ? 'air' : 'ground', color: wantAir ? '#7fe8ff' : '#ffe9a8',
      });
    }
  }

  draw(ctx, sprites) {
    if (this.type === 'repair') {
      const img = sprites.repair;
      const bob = Math.round(Math.sin(this.t * 3) * 2);
      ctx.drawImage(img, Math.round(this.x - img.width / 2), GROUND_Y - 26 + bob);
      // 台座
      ctx.fillStyle = '#151a26';
      ctx.fillRect(this.x - 5, GROUND_Y - 3, 10, 3);
      ctx.fillStyle = '#3ddc84';
      ctx.fillRect(this.x - 1, GROUND_Y - 2, 2, 1);
      return;
    }
    // 砲身
    const back = this.recoil * 2;
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle);
    if (this.type === 'aa') {
      ctx.fillStyle = '#151a26';
      ctx.fillRect(-2 - back, -4, 14, 8);
      ctx.fillStyle = '#7fe8ff';
      ctx.fillRect(-1 - back, -3, 12, 2);
      ctx.fillRect(-1 - back, 1, 12, 2);
    } else {
      ctx.fillStyle = '#151a26';
      ctx.fillRect(-2 - back, -2, 14, 5);
      ctx.fillStyle = '#a5adbd';
      ctx.fillRect(-1 - back, -1, 12, 3);
    }
    ctx.restore();
    const img = sprites.turretBase;
    ctx.drawImage(img, Math.round(this.x - img.width / 2), GROUND_Y - img.height);
  }
}
