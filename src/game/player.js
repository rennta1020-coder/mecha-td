// 自機：横移動・ジャンプ・ブースト・照準・自動射撃。性能は装備（loadout）で決まる
import { rainbow } from './effects.js';
import { sound } from '../audio/sound.js';
import { GROUND_Y, PLAYER, AIM } from '../config.js';
import { ATTRS } from '../data/parts.js';

const DEG = Math.PI / 180;

export class Player {
  /** @param lo computeLoadout() の結果。省略時は初期装備相当 */
  constructor(lo) {
    this.lo = lo;
    this.x = 80; // 足元の中心
    this.y = GROUND_Y; // 足元
    this.vx = 0;
    this.vy = 0;
    this.onGround = true;
    this.boostEnergy = lo.boostMax;
    this.boosting = false;
    this.boostCooldown = 0;
    this.fireTimer = 0;
    this.shotCount = 0;
    this.subTimer = 1.5; // 副武器（battle 側が使う）
    this.skillTimer = 3; // 固有スキルの再使用までの残り（battle 側が使う）
    this.dashTime = 0; // ダッシュ中の残り時間
    this.aimDeg = 20; // 砲口の角度（向いている側を基準に、上が正）
    this.facing = 1; // 1 = 右向き、-1 = 左向き
    this.hp = lo.maxHp;
    this.shield = lo.maxShield;
    this.shieldDelay = 0;
    this.dead = false;
    this.respawnTimer = 0;
    this.invuln = 0;
    this.hurtFlash = 0;
    this.recoil = 0;
  }

  get alive() {
    return !this.dead;
  }

  get box() {
    return { x: this.x - PLAYER.width / 2 + 2, y: this.y - PLAYER.height, w: PLAYER.width - 4, h: PLAYER.height };
  }

  /** @returns true なら今の攻撃で撃破された */
  takeDamage(dmg) {
    if (this.dead || this.invuln > 0) return false;
    if (this.lo.dodge && Math.random() < this.lo.dodge) {
      this.dodged = 0.3; // 回避（MISS 表示用）
      sound.play('dodge');
      if (this.lo.uniques.has('dodgeCounter')) this.counterShots = 3;
      return false;
    }
    if (this.lo.armor) dmg = Math.max(1, dmg - this.lo.armor);
    if (this.boosting && this.lo.uniques.has('boostShield')) dmg *= 0.5;
    const absorbed = Math.min(this.shield, dmg);
    this.shield -= absorbed;
    this.hp -= dmg - absorbed;
    this.shieldDelay = PLAYER.shieldRegenDelay;
    this.hurtFlash = 0.1;
    if (this.hp <= 0 && this.lo.uniques.has('secondWind') && !this.secondWindUsed) {
      // 戦闘ごとに1度だけ踏みとどまる
      this.secondWindUsed = true;
      this.hp = 1;
      this.invuln = 1.5;
      this.endured = 0.6;
      sound.play('secondWind');
      return false;
    }
    if (this.hp <= 0) {
      this.hp = 0;
      this.dead = true;
      this.respawnTimer = Math.max(2, PLAYER.respawnTime - (this.lo.respawnCut ?? 0));
      this.boosting = false;
      return true;
    }
    return false;
  }

  addShield(v) {
    this.shield = Math.min(this.lo.maxShield, this.shield + v);
  }

  respawn() {
    this.dead = false;
    this.hp = this.lo.maxHp;
    this.shield = this.lo.maxShield;
    this.x = PLAYER.minX + 40;
    this.y = 120;
    this.vx = 0;
    this.vy = 0;
    this.onGround = false;
    this.invuln = PLAYER.invulnTime;
  }

  get muzzleOrigin() {
    return { x: this.x + 2 * this.facing, y: this.y - 14 }; // 肩の位置
  }

  /** 弾の飛ぶ向き（単位ベクトル） */
  get aimDir() {
    const a = this.aimDeg * DEG;
    return { x: Math.cos(a) * this.facing, y: -Math.sin(a) };
  }

  get muzzle() {
    const o = this.muzzleOrigin;
    const d = this.aimDir;
    return { x: o.x + d.x * 12, y: o.y + d.y * 12 };
  }

  get range() {
    return this.lo.main.range;
  }

  /**
   * @param fire (bullet) => void  弾を1発出す
   * @param canFire 射程内に敵がいるとき true（いなければ撃たない）
   */
  update(dt, input, fire, canFire = true) {
    const b = PLAYER.boost;
    const lo = this.lo;
    this.hurtFlash = Math.max(0, this.hurtFlash - dt);
    if (this.dead) {
      input.consumeJump();
      this.respawnTimer -= dt;
      if (this.respawnTimer <= 0) this.respawn();
      return;
    }
    this.invuln = Math.max(0, this.invuln - dt);
    this.dodged = Math.max(0, (this.dodged ?? 0) - dt);
    if (this.lo.regen) this.hp = Math.min(this.lo.maxHp, this.hp + this.lo.regen * dt); // 自己修復
    if (this.shieldDelay > 0) this.shieldDelay -= dt;
    else this.shield = Math.min(lo.maxShield, this.shield + PLAYER.shieldRegen * lo.shieldRegenMul * dt);
    const move = input.moveX;

    // ジャンプ（地上でのみ）
    if (input.consumeJump() && this.onGround) {
      this.vy = -lo.jump;
      this.onGround = false;
      sound.play('jump');
    }
    // 上昇中にジャンプを離すと、その時点で上昇を弱める（短押しで低いジャンプ）
    const held = input.jumpHeld;
    if (this.wasJumpHeld && !held && this.vy < 0 && !this.boosting) this.vy *= PLAYER.jumpCut;
    this.wasJumpHeld = held;

    // ブースト
    const wantBoost = input.boostHeld;
    this.boosting = wantBoost && (this.boosting ? this.boostEnergy > 0 : this.boostEnergy >= b.minToStart);
    const flying = this.buffs?.flight > 0;
    if (flying && wantBoost) this.boosting = true;
    if (this.boosting && !this.wasBoosting) sound.play('boost');
    this.wasBoosting = this.boosting;
    if (this.boosting) {
      if (!flying) this.boostEnergy = Math.max(0, this.boostEnergy - b.drain * dt);
      this.boostCooldown = b.regenDelay;
      if (this.boostEnergy <= 0) this.boosting = false;
    } else if (this.boostCooldown > 0) {
      this.boostCooldown -= dt;
    } else {
      this.boostEnergy = Math.min(lo.boostMax, this.boostEnergy + lo.boostRegen * dt);
    }

    // 横移動（ブーストの速さも脚の速さに比例）
    const speedRatio = lo.speed / PLAYER.speed;
    if (this.dashTime > 0) {
      this.dashTime -= dt;
      this.vx = this.facing * 380;
      this.vy = 0;
    } else if (this.boosting && !this.onGround) this.vx = move * b.airSpeed * speedRatio * (flying ? 1.35 : 1);
    else if (this.boosting) this.vx = move * lo.speed * b.groundSpeedMul;
    else this.vx = move * lo.speed;

    // 縦移動
    if (this.dashTime > 0) this.vy = 0;
    else if (this.boosting && !this.onGround) this.vy += (b.airLift - this.vy) * Math.min(1, dt * 8);
    else if (this.lo.hover && this.vy > 0) this.vy = Math.min(70, this.vy + PLAYER.gravity * 0.35 * dt); // ホバー脚：ゆっくり降りる
    else this.vy = Math.min(PLAYER.maxFall, this.vy + PLAYER.gravity * dt);

    this.x = Math.max(PLAYER.minX, Math.min(PLAYER.maxX, this.x + this.vx * dt));
    this.y += this.vy * dt;
    if (this.y < 40) {
      this.y = 40;
      this.vy = Math.max(0, this.vy);
    }
    if (this.y >= GROUND_Y) {
      if (!this.onGround && this.vy > 160) this.landed = this.vy; // 着地の衝撃（衝撃波の固有効果用）
      this.y = GROUND_Y;
      this.vy = 0;
      this.onGround = true;
    } else {
      this.onGround = false;
    }

    // 照準：照準点が後ろ側なら振り向き、向いている側の可動範囲に角度を収める
    if (input.aim.x < this.x - AIM.turnMargin) this.facing = -1;
    else if (input.aim.x > this.x + AIM.turnMargin) this.facing = 1;
    const o = this.muzzleOrigin;
    const deg = Math.atan2(-(input.aim.y - o.y), (input.aim.x - o.x) * this.facing) / DEG;
    this.aimDeg = Math.max(AIM.minDeg, Math.min(AIM.maxDeg, deg));

    // 自動射撃（主武器）。近接武器は届く範囲に敵がいるときだけ振る
    const w = lo.main;
    const interval = w.interval / (this.buffs?.overdrive > 0 ? 2 : 1) / (this.buffs?.frenzy > 0 ? 1.4 : 1);
    this.fireTimer = Math.max(canFire ? -1 : 0, this.fireTimer - dt);
    if (this.burstLeft > 0) {
      // アサルトライフルの連射の続き
      this.burstTimer -= dt;
      if (this.burstTimer <= 0) {
        this.burstLeft--;
        this.burstTimer = w.burstGap;
        this.#shoot(w, fire);
      }
    } else if (canFire && this.fireTimer <= 0) {
      this.fireTimer += interval;
      this.shotCount++;
      if (w.melee) {
        fire({ melee: true, damage: w.damage, attr: w.attr, armorPierce: w.armorPierce });
        this.swing = 1;
      } else {
        this.#shoot(w, fire);
        if (w.burst > 1) {
          this.burstLeft = w.burst - 1;
          this.burstTimer = w.burstGap;
        }
      }
    }
    this.swing = Math.max(0, (this.swing ?? 0) - dt * 6);
    this.recoil = Math.max(0, this.recoil - dt * 12);
  }

  #shoot(w, fire) {
    const lo = this.lo;
    const m = this.muzzle;
    const base = Math.atan2(this.aimDir.y, this.aimDir.x);
    const pierce = lo.uniques.has('pierce3') && this.shotCount % 3 === 0 ? 99 : w.pierce;
    const pellets = w.pellets ?? 1;
    for (let i = 0; i < pellets; i++) {
      let spread = 0;
      if (pellets > 1) spread = (i / (pellets - 1) - 0.5) * Math.max(w.spread, 0.12) * 2;
      spread += (Math.random() - 0.5) * (w.spread && pellets === 1 ? w.spread * 2 : 0.05 * (pellets > 1 ? 1 : 0));
      const a = base + spread;
      const life = w.range / w.speed;
      fire({
        x: m.x, y: m.y, vx: Math.cos(a) * w.speed, vy: Math.sin(a) * w.speed,
        damage: w.damage, attr: w.attr, life, maxLife: life, pierce, look: w.look, splash: w.splash,
        fromPlayer: true, color: ATTRS[w.attr].color, main: true, rarity: lo.mainRarity ?? 0,
      });
    }
    this.recoil = 1;
    this.muzzleFlash = 0.06 + (lo.mainRarity ?? 0) * 0.012;
  }

  draw(ctx, sprites, t) {
    if (this.dead) return;
    if (this.invuln > 0 && Math.floor(t * 20) % 2 === 0) return; // 無敵中は点滅
    const look = this.lo.look;
    const key = `player_${this.lo.frame}_${look.legs}`;
    const s = this.hurtFlash > 0 ? sprites[`${key}Flash`] : sprites[key];
    const bob = this.onGround && this.vx !== 0 ? Math.round(Math.sin(t * 18)) : 0;
    const top = Math.round(this.y - s.height) + bob;

    // 左向きのときは左右反転して描く（機体の中心を軸に反転）
    ctx.save();
    ctx.translate(Math.round(this.x), 0);
    ctx.scale(this.facing, 1);
    const left = -Math.round(s.width / 2);

    // 背中のジェネレーター
    const genColor = { std: '#6b7487', cap: '#ffd44d', shield: '#7fe8ff' }[look.gen] ?? '#6b7487';
    ctx.fillStyle = '#151a26';
    ctx.fillRect(left + 1, top + 6, 4, 7);
    ctx.fillStyle = genColor;
    ctx.fillRect(left + 2, top + 7, 2, 5);

    // ブースト噴射
    if (this.boosting) {
      const flick = (Math.floor(t * 30) % 2) * 2;
      ctx.fillStyle = '#ffd44d';
      ctx.fillRect(left + 2, top + 12, 3, 5 + flick);
      ctx.fillStyle = '#ff8a3d';
      ctx.fillRect(left + 2, top + 17 + flick, 3, 2);
      if (!this.onGround) {
        ctx.fillStyle = '#ffd44d';
        ctx.fillRect(left + 5, top + s.height, 3, 3 + flick);
        ctx.fillRect(left + 11, top + s.height, 3, 3 + flick);
      }
    }

    ctx.drawImage(s, left, top);

    // ホバー脚の噴射
    if (look.legs === 'hover' && Math.floor(t * 20) % 2 === 0) {
      ctx.fillStyle = '#7fe8ff';
      ctx.fillRect(left + 4, top + s.height - 1, 4, 1);
      ctx.fillRect(left + 10, top + s.height - 1, 4, 1);
    }
    // 機体ごとの装備：重装型は肩の装甲、砲撃型は背中の砲身、名前付き機体は専用の飾り
    const f = this.lo.frame;
    if (f === 'archangel') {
      // 光の翼
      const flap = Math.round(Math.sin(t * 6) * 2);
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = 0.85;
      ctx.fillRect(left - 6, top + 4 + flap, 7, 2);
      ctx.fillRect(left - 9, top + 2 + flap, 6, 2);
      ctx.fillRect(left - 11, top + flap, 5, 2);
      ctx.fillStyle = '#ffe14d';
      ctx.fillRect(left - 4, top + 7 + flap, 5, 1);
      ctx.globalAlpha = 1;
    } else if (f === 'behemoth') {
      ctx.fillStyle = '#151a26';
      ctx.fillRect(left + 4, top - 3, 3, 4);
      ctx.fillRect(left + 11, top - 3, 3, 4);
      ctx.fillStyle = '#c89060';
      ctx.fillRect(left + 5, top - 2, 1, 2);
      ctx.fillRect(left + 12, top - 2, 1, 2);
      ctx.fillStyle = '#151a26';
      ctx.fillRect(left + 10, top + 4, 8, 7);
      ctx.fillStyle = '#7a4a2a';
      ctx.fillRect(left + 11, top + 5, 6, 5);
    } else if (f === 'ragnarok') {
      ctx.fillStyle = '#151a26';
      ctx.fillRect(left - 2, top - 5, 5, 16);
      ctx.fillStyle = '#ffd44d';
      ctx.fillRect(left - 1, top - 4, 1, 14);
      ctx.fillStyle = Math.floor(t * 4) % 2 ? '#ff3a3a' : '#ffd44d';
      ctx.fillRect(left + 8, top + 8, 2, 2);
    } else if (f === 'aegis') {
      // 腕の盾
      ctx.fillStyle = '#151a26';
      ctx.fillRect(left + 13, top + 6, 6, 10);
      ctx.fillStyle = '#e8f4ff';
      ctx.fillRect(left + 14, top + 7, 4, 8);
      ctx.fillStyle = '#7fe8ff';
      ctx.fillRect(left + 15, top + 9, 2, 4);
    } else if (f === 'sniper') {
      ctx.fillStyle = '#7fe8ff';
      ctx.fillRect(left + 11, top + 2, 2, 1);
    } else if (f === 'support') {
      ctx.fillStyle = '#151a26';
      ctx.fillRect(left + 2, top - 6, 1, 8);
      ctx.fillStyle = Math.floor(t * 3) % 2 ? '#3ddc84' : '#a0f0c8';
      ctx.fillRect(left + 1, top - 7, 3, 2);
    } else if (f === 'aerial') {
      ctx.fillStyle = '#151a26';
      ctx.fillRect(left - 3, top + 6, 6, 3);
      ctx.fillStyle = '#d0d8f0';
      ctx.fillRect(left - 2, top + 7, 4, 1);
    } else if (f === 'assault') {
      ctx.fillStyle = '#151a26';
      ctx.fillRect(left + 12, top + 4, 6, 4);
      ctx.fillStyle = '#ffb08a';
      ctx.fillRect(left + 13, top + 5, 4, 2);
    }
    if (this.lo.frame === 'heavy') {
      ctx.fillStyle = '#151a26';
      ctx.fillRect(left + 11, top + 5, 6, 5);
      ctx.fillStyle = '#4f9150';
      ctx.fillRect(left + 12, top + 6, 4, 3);
    } else if (this.lo.frame === 'artillery') {
      ctx.fillStyle = '#151a26';
      ctx.fillRect(left - 1, top - 3, 4, 13);
      ctx.fillRect(left - 1, top - 4, 12, 3);
      ctx.fillStyle = '#c8b0ff';
      ctx.fillRect(left, top - 3, 10, 1);
    }

    // 肩の副武器
    if (look.sub === 'missile') {
      ctx.fillStyle = '#151a26';
      ctx.fillRect(left + 4, top + 1, 8, 5);
      ctx.fillStyle = '#d9443a';
      ctx.fillRect(left + 5, top + 2, 6, 3);
      ctx.fillStyle = '#fff4d6';
      ctx.fillRect(left + 10, top + 2, 1, 1);
      ctx.fillRect(left + 10, top + 4, 1, 1);
    } else if (look.sub === 'grenade') {
      ctx.fillStyle = '#151a26';
      ctx.fillRect(left + 4, top + 2, 7, 4);
      ctx.fillStyle = '#3ddc84';
      ctx.fillRect(left + 5, top + 3, 5, 2);
    }

    // 腕（主武器）：角度に合わせて回す。武器ごとに形が違う
    const a = this.aimDeg * DEG;
    const back = this.recoil * 2;
    ctx.save();
    ctx.translate(2, Math.round(this.y - 14) + bob);
    ctx.rotate(-a);
    drawWeapon(ctx, look.main, back, this.swing ?? 0, t);
    const rr = this.lo.mainRarity ?? 0;
    if (rr >= 4) {
      // レジェンダリー：銃身に脈打つ橙の光。ユニーク：虹色の光が根元から先へ流れる
      for (let i = 0; i < 14; i++) {
        if (rr === 4) {
          ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 8 - i * 0.5);
          ctx.fillStyle = '#ff9d2e';
        } else {
          ctx.globalAlpha = 0.9;
          ctx.fillStyle = rainbow(t * 1.5 - i / 14);
        }
        ctx.fillRect(i - back, -1, 1, 1);
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    ctx.restore();
  }
}

function drawWeapon(ctx, look, back, swing, t) {
  const r = (c, x, y, w, h) => {
    ctx.fillStyle = c;
    ctx.fillRect(x - back, y, w, h);
  };
  if (look === 'blade') {
    // ビームブレード：振るたびに刃が前へ伸びる
    const len = 16 + Math.round(swing * 6);
    r('#151a26', -2, -2, 7, 4);
    r('#6b7487', -1, -1, 5, 2);
    r(Math.floor(t * 20) % 2 ? '#7fe8ff' : '#c8f8ff', 5, -2, len, 3);
    r('#ffffff', 5, -1, len, 1);
    return;
  }
  if (look === 'pile') {
    const out = Math.round(swing * 10);
    r('#151a26', -3, -4, 15, 8);
    r('#6b7487', -2, -3, 13, 6);
    r('#a5adbd', -2, -3, 13, 1);
    r('#151a26', 11, -2, 4 + out, 4);
    r('#ffd44d', 12, -1, 3 + out, 2);
    return;
  }
  if (look === 'rifle') {
    r('#151a26', -3, -3, 19, 6);
    r('#4a5061', -2, -2, 17, 4);
    r('#a5adbd', -2, -2, 17, 1);
    r('#151a26', 4, 2, 3, 3);
    return;
  }
  if (look === 'gatling') {
    r('#151a26', -3, -4, 20, 8);
    r('#6b7487', -2, -3, 18, 6);
    const spin = Math.floor(t * 30) % 2;
    r('#a5adbd', 6, -3 + spin, 12, 1);
    r('#a5adbd', 6, 0 + spin, 12, 1);
    return;
  }
  if (look === 'sniper') {
    r('#151a26', -3, -2, 26, 4);
    r('#4a5061', -2, -1, 24, 2);
    r('#151a26', 2, -5, 7, 3);
    r('#7fe8ff', 3, -4, 5, 1);
    return;
  }
  if (look === 'pulse') {
    r('#151a26', -3, -4, 18, 8);
    r('#3f7fe0', -2, -3, 16, 2);
    r('#3f7fe0', -2, 1, 16, 2);
    r('#7fe8ff', 13, -3, 2, 6);
    return;
  }
  if (look === 'plasma') {
    r('#151a26', -3, -4, 17, 8);
    r('#43307a', -2, -3, 15, 6);
    r(Math.floor(t * 8) % 2 ? '#c8b0ff' : '#ffffff', 11, -2, 3, 4);
    return;
  }
  if (look === 'rocket') {
    r('#151a26', -4, -4, 20, 8);
    r('#4f6a3a', -3, -3, 18, 6);
    r('#151a26', 13, -3, 2, 6);
    r('#ff8a3d', -4, -1, 1, 2);
    return;
  }
  if (look === 'flamer') {
    r('#151a26', -3, -3, 16, 6);
    r('#7d2330', -2, -2, 14, 4);
    r('#ffd44d', 12, -1, 2, 2);
    return;
  }
  if (look === 'laser') {
    r('#151a26', -3, -3, 18, 6);
    r('#3f7fe0', -2, -2, 14, 4);
    r('#7fe8ff', 12, -1, 3, 2);
  } else if (look === 'shotgun') {
    r('#151a26', -3, -4, 14, 8);
    r('#6b7487', -2, -3, 12, 6);
    r('#a5adbd', -2, -3, 12, 1);
    r('#151a26', 9, -3, 2, 6);
  } else if (look === 'railgun') {
    r('#151a26', -4, -3, 24, 6);
    r('#24467f', -3, -2, 22, 4);
    r('#7fe8ff', -3, -1, 22, 1);
    r('#9cc8ff', 16, -2, 3, 4);
  } else {
    r('#151a26', -3, -3, 17, 6);
    r('#6b7487', -2, -2, 15, 4);
    r('#a5adbd', -2, -2, 15, 1);
  }
}
