// 自機：横移動・ジャンプ・ブースト・照準・自動射撃
import { GROUND_Y, PLAYER, AIM, WEAPON } from '../config.js';

const DEG = Math.PI / 180;

export class Player {
  constructor() {
    this.x = 80; // 足元の中心
    this.y = GROUND_Y; // 足元
    this.vx = 0;
    this.vy = 0;
    this.onGround = true;
    this.boostEnergy = PLAYER.boost.max;
    this.boosting = false;
    this.boostCooldown = 0; // 回復が始まるまでの残り
    this.fireTimer = 0;
    this.aimDeg = 20; // 砲口の角度（上が正）
  }

  get muzzleOrigin() {
    // 肩の位置
    return { x: this.x + 2, y: this.y - 14 };
  }

  get muzzle() {
    const o = this.muzzleOrigin;
    const a = this.aimDeg * DEG;
    return { x: o.x + Math.cos(a) * 12, y: o.y - Math.sin(a) * 12 };
  }

  update(dt, input, spawnBullet) {
    const b = PLAYER.boost;
    const move = input.moveX;

    // ジャンプ（地上でのみ）
    if (input.consumeJump() && this.onGround) {
      this.vy = PLAYER.jumpVelocity;
      this.onGround = false;
    }
    // 上昇中にジャンプを離すと、その時点で上昇を弱める（短押しで低いジャンプ）
    const held = input.jumpHeld;
    if (this.wasJumpHeld && !held && this.vy < 0 && !this.boosting) {
      this.vy *= PLAYER.jumpCut;
    }
    this.wasJumpHeld = held;

    // ブースト
    const wantBoost = input.boostHeld;
    if (wantBoost && (this.boosting ? this.boostEnergy > 0 : this.boostEnergy >= b.minToStart)) {
      this.boosting = true;
    } else {
      this.boosting = false;
    }
    if (this.boosting) {
      this.boostEnergy = Math.max(0, this.boostEnergy - b.drain * dt);
      this.boostCooldown = b.regenDelay;
      if (this.boostEnergy <= 0) this.boosting = false;
    } else if (this.boostCooldown > 0) {
      this.boostCooldown -= dt;
    } else {
      this.boostEnergy = Math.min(b.max, this.boostEnergy + b.regen * dt);
    }

    // 横移動
    if (this.boosting && !this.onGround) {
      this.vx = move * b.airSpeed;
    } else if (this.boosting) {
      this.vx = move * PLAYER.speed * b.groundSpeedMul;
    } else {
      this.vx = move * PLAYER.speed;
    }

    // 縦移動
    if (this.boosting && !this.onGround) {
      // 空中：ゆっくり上昇しながら滞空
      this.vy += (b.airLift - this.vy) * Math.min(1, dt * 8);
    } else {
      this.vy = Math.min(PLAYER.maxFall, this.vy + PLAYER.gravity * dt);
    }

    this.x = Math.max(PLAYER.minX, Math.min(PLAYER.maxX, this.x + this.vx * dt));
    this.y += this.vy * dt;
    const ceiling = 40;
    if (this.y < ceiling) {
      this.y = ceiling;
      this.vy = Math.max(0, this.vy);
    }
    if (this.y >= GROUND_Y) {
      this.y = GROUND_Y;
      this.vy = 0;
      this.onGround = true;
    } else {
      this.onGround = false;
    }

    // 照準：肩から照準点への角度を、前方の可動範囲に収める
    const o = this.muzzleOrigin;
    let deg = Math.atan2(-(input.aim.y - o.y), input.aim.x - o.x) / DEG;
    deg = Math.max(AIM.minDeg, Math.min(AIM.maxDeg, deg));
    this.aimDeg = deg;

    // 自動射撃
    this.fireTimer -= dt;
    if (this.fireTimer <= 0) {
      this.fireTimer += WEAPON.interval;
      const m = this.muzzle;
      const a = this.aimDeg * DEG;
      spawnBullet(m.x, m.y, Math.cos(a) * WEAPON.bulletSpeed, -Math.sin(a) * WEAPON.bulletSpeed);
      this.recoil = 1;
    }
    this.recoil = Math.max(0, (this.recoil ?? 0) - dt * 12);
  }

  draw(ctx, sprites, t) {
    const s = sprites.player;
    const bob = this.onGround && this.vx !== 0 ? Math.round(Math.sin(t * 18)) : 0;
    const left = Math.round(this.x - s.width / 2);
    const top = Math.round(this.y - s.height) + bob;

    // ブースト噴射
    if (this.boosting) {
      const flick = (Math.floor(t * 30) % 2) * 2;
      ctx.fillStyle = '#ffd44d';
      ctx.fillRect(left + 3, top + 12, 3, 5 + flick);
      ctx.fillStyle = '#ff8a3d';
      ctx.fillRect(left + 3, top + 17 + flick, 3, 2);
      if (!this.onGround) {
        ctx.fillStyle = '#ffd44d';
        ctx.fillRect(left + 5, top + s.height, 3, 3 + flick);
        ctx.fillRect(left + 11, top + s.height, 3, 3 + flick);
      }
    }

    ctx.drawImage(s, left, top);

    // 腕（砲身）：角度に合わせて回す
    const o = this.muzzleOrigin;
    const a = this.aimDeg * DEG;
    const back = this.recoil * 2;
    ctx.save();
    ctx.translate(Math.round(o.x), Math.round(o.y) + bob);
    ctx.rotate(-a);
    ctx.fillStyle = '#151a26';
    ctx.fillRect(-3 - back, -3, 17, 6);
    ctx.fillStyle = '#6b7487';
    ctx.fillRect(-2 - back, -2, 15, 4);
    ctx.fillStyle = '#a5adbd';
    ctx.fillRect(-2 - back, -2, 15, 1);
    ctx.restore();
  }
}
