// 戦闘シーン：ウェーブの進行、敵、弾、拠点HP、自機HP、支援タレット、勝敗
import { VIEW_W, GROUND_Y, BASE, WAVE, PLAYER, TURRET, ENEMY, ATTR_MUL, DROP } from '../config.js';
import { generateItem, describeItem } from '../data/parts.js';
import { Player } from './player.js';
import { ENEMY_CLASSES, overlap } from './enemies.js';
import { Turret } from './turrets.js';
import { Effects } from './effects.js';
import { drawBackground, drawBase } from './stageArt.js';
import { drawText } from '../gfx/font.js';

const MAX_BULLETS = 500;
const BARRIER = { x: BASE.width / 2, y: GROUND_Y, r: 62 }; // バリアのドーム（中心と半径）

export class Battle {
  /**
   * @param stage ステージ定義（src/data/）
   * @param onEvent (type, info) => void  'prep' | 'wave' | 'boss' | 'loot' | 'won' | 'lost' を通知
   * @param lo 自機の性能（loadout.js の computeLoadout の結果）
   */
  constructor(sprites, stage, onEvent = () => {}, lo) {
    this.sprites = sprites;
    this.stage = stage;
    this.onEvent = onEvent;
    this.lo = lo;
    this.turretMods = lo.turretMods;
    this.t = 0;
    this.player = new Player(lo);
    this.pickups = []; // 落ちているパーツ
    this.loot = []; // この出撃で回収したパーツ
    this.barrier = null; // { hp, max, delay, flash }
    this.credits = 0; // この出撃で得たクレジット
    this.cores = 0; // この出撃で得たコア結晶
    this.beams = []; // チャージ砲の光線（見た目）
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
    if (type === 'barrier' && this.turrets.some((t) => t?.type === 'barrier')) return false; // バリアは1基まで
    return this.state === 'prep' && !this.turrets[slot] && this.energy >= TURRET.types[type].cost;
  }

  build(slot, type) {
    if (!this.canBuild(slot, type)) return false;
    this.energy -= TURRET.types[type].cost;
    this.turrets[slot] = new Turret(type, slot);
    this.fx.spark(TURRET.slots[slot], GROUND_Y - 6, 8, '#9cc8ff');
    return true;
  }

  canUpgrade(slot) {
    const t = this.turrets[slot];
    return this.state === 'prep' && !!t && t.upgradeCost !== null && this.energy >= t.upgradeCost;
  }

  upgradeTurret(slot) {
    if (!this.canUpgrade(slot)) return false;
    const t = this.turrets[slot];
    this.energy -= t.upgradeCost;
    t.upgrade();
    if (t.type === 'barrier' && this.barrier) this.barrier.hp = t.stats().barrierHp; // 強化したら満タンに
    this.fx.spark(t.x, GROUND_Y - 10, 12, '#ffd44d');
    return true;
  }

  removeTurret(slot) {
    const t = this.turrets[slot];
    if (this.state !== 'prep' || !t) return false;
    this.energy += Math.floor(t.spent * TURRET.refundRate);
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

  /** @param opts.ranged 遠くからの攻撃（バリアで防げる） */
  damageBase(dmg, x, y, opts = {}) {
    if (!this.playing) return;
    dmg *= this.lo.baseDamageMul;
    if (opts.ranged && this.#absorbByBarrier(dmg, x, y)) return;
    this.baseHp = Math.max(0, this.baseHp - dmg);
    this.baseFlash = 0.15;
    this.fx.spark(x, y, 6, '#ffd44d');
    this.fx.shake(2, 0.15);
  }

  #absorbByBarrier(dmg, x, y) {
    const b = this.barrier;
    if (!b || b.hp <= 0) return false;
    b.hp = Math.max(0, b.hp - dmg);
    b.delay = TURRET.types.barrier.regenDelay;
    b.flash = 0.15;
    this.fx.spark(x, y, 6, '#7fe8ff');
    if (b.hp <= 0) this.fx.spark(BARRIER.x + 30, BARRIER.y - 40, 16, '#7fe8ff', 140);
    return true;
  }

  /** 範囲爆発（自機の副武器・固有効果） */
  explodeAt(x, y, radius, damage, calcFor) {
    this.fx.explode(x, y);
    for (const e of this.enemies) {
      if (e.dead) continue;
      const dx = Math.max(Math.abs(e.x - x) - e.w / 2, 0);
      const dy = Math.max(Math.abs(e.y - y) - e.h / 2, 0);
      if (Math.hypot(dx, dy) > radius) continue;
      e.hit(calcFor(damage, e), { vx: 0, vy: 0, blast: true });
    }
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
    const inRange = (r) => this.enemies.some((e) => e.x < VIEW_W + 4 && Math.hypot(e.x - m.x, e.y - m.y) < r);
    p.update(
      dt,
      input,
      (b) => {
        this.fireFriendly(b);
        this.stats.shots++;
      },
      playing && inRange(p.range),
    );
    this.#updateSubWeapon(dt, input, playing && p.alive && inRange(260));
    this.#updateSkill(dt, input, playing);
    this.#updateBarrier(dt);

    for (const t of this.turrets) t?.update(dt, this);
    for (const e of this.enemies) e.update(dt, this);
    this.#updateBullets(dt);
    this.#updateEnemyShots(dt);

    for (const e of this.enemies) {
      if (e.dead && !e.noReward) {
        this.stats.kills++;
        this.energy += Math.round(e.d.energy * this.lo.energyGain);
        this.credits += Math.round(e.d.energy * 2 * this.lo.creditGain);
        if (e.type === 'boss') this.cores++;
        if (this.lo.uniques.has('shieldOnKill')) p.addShield(8);
        this.#rollDrop(e);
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

    this.#updatePickups(dt);
    this.baseFlash = Math.max(0, this.baseFlash - dt);
    this.fx.update(dt);

    if (playing && this.baseHp <= 0) {
      this.#collectAllPickups();
      this.state = 'lost';
      this.fx.explode(BASE.width / 2, GROUND_Y - 40);
      this.fx.explode(BASE.width / 2, GROUND_Y - 15);
      this.fx.shake(4, 0.5);
      this.onEvent('lost', this.result());
    } else if (this.state === 'wave' && this.remaining === 0) {
      if (this.waveIndex + 1 >= this.totalWaves) {
        this.#collectAllPickups();
        this.state = 'won';
        this.onEvent('won', this.result());
      } else {
        this.#enterPrep(WAVE.prep);
      }
    }
  }

  // ---------- 副武器 ----------
  #updateSubWeapon(dt, input, ready) {
    const p = this.player;
    const sub = this.lo.sub;
    if (!sub) return;
    if (p.pendingSub > 0) {
      p.pendingSub -= dt;
      if (p.pendingSub <= 0) this.#fireSub(input);
    }
    p.subTimer = Math.max(ready ? -1 : 0, p.subTimer - dt);
    if (!ready || p.subTimer > 0) return;
    p.subTimer = sub.cooldown;
    this.#fireSub(input);
    if (this.lo.uniques.has('doubleSub')) p.pendingSub = 0.3;
  }

  #fireSub(input) {
    const p = this.player;
    const sub = this.lo.sub;
    const ox = p.x - 2 * p.facing;
    const oy = p.y - 22;
    if (sub.look === 'missile') {
      const targets = [...this.enemies].filter((e) => e.x < VIEW_W).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
      for (let i = 0; i < sub.count; i++) {
        const tg = targets[i % Math.max(1, targets.length)] ?? null;
        this.fireFriendly({
          kind: 'missile', x: ox, y: oy, vx: p.facing * 40 + (i - 0.5) * 30, vy: -90, speed: 170, target: tg,
          damage: sub.damage, attr: sub.attr, splash: sub.splash, life: 3, fromPlayer: true,
        });
      }
    } else {
      // グレネード：照準の位置へ放物線で投げる
      const tx = input.aim.x;
      const ty = Math.min(GROUND_Y, input.aim.y);
      const time = Math.max(0.45, Math.min(1.1, Math.hypot(tx - ox, ty - oy) / 260));
      const g = 260;
      this.fireFriendly({
        kind: 'grenade', x: ox, y: oy, gravity: g, vx: (tx - ox) / time, vy: (ty - oy - 0.5 * g * time * time) / time,
        damage: sub.damage, attr: sub.attr, splash: sub.splash, life: 3, fromPlayer: true,
      });
    }
  }

  // ---------- 固有スキル ----------
  get skillReady() {
    return this.player.skillTimer <= 0;
  }

  #updateSkill(dt, input, playing) {
    const p = this.player;
    p.skillTimer = Math.max(0, p.skillTimer - dt);
    const want = input.consumeSkill?.();
    if (want && playing && p.alive && p.skillTimer <= 0) this.#useSkill(input);
    // ダッシュ中：触れた敵にダメージ
    if (p.dashTime > 0) {
      for (const e of this.enemies) {
        if (e.dead || p.dashHit.has(e) || !overlap(e.box, p.box)) continue;
        p.dashHit.add(e);
        e.hit(60 * this.lo.dmgMul, { vx: 0, vy: 1 });
        this.fx.spark(e.x, e.y, 8, '#a8f0ff');
      }
    }
    for (const b of this.beams) b.life -= dt;
    this.beams = this.beams.filter((b) => b.life > 0);
  }

  #useSkill(input) {
    const p = this.player;
    const sk = this.lo.skill;
    p.skillTimer = sk.cooldown;
    this.onEvent('skill', { name: sk.name });
    if (sk.key === 'repair') {
      this.healBase(20);
      p.addShield(9999);
      this.fx.spark(BASE.width / 2, GROUND_Y - 40, 20, '#3ddc84', 120);
    } else if (sk.key === 'dash') {
      p.dashTime = 0.42;
      p.invuln = Math.max(p.invuln, 0.5);
      p.dashHit = new Set();
    } else if (sk.key === 'salvo') {
      const targets = this.enemies.filter((e) => e.x < VIEW_W);
      for (let i = 0; i < 10; i++) {
        this.fireFriendly({
          kind: 'missile', x: p.x, y: p.y - 22, vx: (Math.random() - 0.5) * 120, vy: -120 - Math.random() * 60, speed: 190,
          target: targets[i % Math.max(1, targets.length)] ?? null, damage: 35, attr: 'blast', splash: 14, life: 3.5, fromPlayer: true,
        });
      }
    } else if (sk.key === 'beam') {
      const m = p.muzzle;
      const d = p.aimDir;
      const x1 = m.x + d.x * 520;
      const y1 = m.y + d.y * 520;
      for (const e of this.enemies) {
        const r = e.box;
        // 太さ8ドットの光線：敵の箱を広げて線分と交差するか調べる
        if (segmentHitsRect(m.x, m.y, x1, y1, r.x - 4, r.y - 4, r.w + 8, r.h + 8)) {
          e.hit(this.#playerCalc({ damage: 200, attr: 'energy' }, e), { vx: d.x, vy: 1 });
          this.fx.spark(e.x, e.y, 10, '#c8b0ff', 120);
        }
      }
      // 砲弾やミサイルも消し飛ばす
      for (const s of this.enemyShots) {
        if (s.kind !== 'bullet' && segmentHitsRect(m.x, m.y, x1, y1, s.x - 5, s.y - 5, 10, 10)) s.life = 0;
      }
      this.beams.push({ x0: m.x, y0: m.y, x1, y1, life: 0.3 });
      this.fx.shake(3, 0.25);
    }
  }

  // ---------- バリア ----------
  #updateBarrier(dt) {
    const t = this.turrets.find((x) => x?.type === 'barrier');
    if (!t) {
      this.barrier = null;
      return;
    }
    const st = t.stats();
    if (!this.barrier) this.barrier = { hp: st.barrierHp, max: st.barrierHp, delay: 0, flash: 0 };
    const b = this.barrier;
    b.max = st.barrierHp;
    b.flash = Math.max(0, b.flash - dt);
    if (b.delay > 0) b.delay -= dt;
    else b.hp = Math.min(b.max, b.hp + st.barrierRegen * dt);
  }

  // ---------- ドロップ ----------
  #rollDrop(e) {
    const cls = e.type === 'boss' ? 'boss' : e.d.class;
    const ilvl = Math.max(1, this.waveIndex + 1);
    if (cls === 'boss') {
      for (let i = 0; i < DROP.bossCount; i++) {
        this.#spawnPickup(e.x + (i - 0.5) * 20, e.y - 10, generateItem(Math.random, { ilvl: ilvl + 1, minRarity: DROP.bossMinRarity }));
      }
      return;
    }
    if (Math.random() < (DROP[cls] ?? 0.04)) {
      this.#spawnPickup(e.x, e.y, generateItem(Math.random, { ilvl }));
    }
  }

  #spawnPickup(x, y, item) {
    this.pickups.push({ x, y, vy: -80, item, t: 0, color: describeItem(item).rarity.color });
  }

  /** 戦闘が終わったら、まだ落ちているパーツもすべて回収する */
  #collectAllPickups() {
    for (const pk of this.pickups) this.loot.push(pk.item);
    this.pickups = [];
  }

  #updatePickups(dt) {
    for (const pk of this.pickups) {
      pk.t += dt;
      if (pk.t < 1.1) {
        // 落下して地面で止まる
        pk.vy += 300 * dt;
        pk.y = Math.min(GROUND_Y - 4, pk.y + pk.vy * dt);
      } else {
        // 画面上部へ吸い込まれて回収
        pk.x += (60 - pk.x) * Math.min(1, dt * 6);
        pk.y += (10 - pk.y) * Math.min(1, dt * 6);
        if (Math.hypot(pk.x - 60, pk.y - 10) < 6 && !pk.done) {
          pk.done = true;
          this.loot.push(pk.item);
          this.onEvent('loot', { item: pk.item });
        }
      }
    }
    this.pickups = this.pickups.filter((pk) => !pk.done);
  }

  /** 自機の弾が敵に与えるダメージ（属性・装備の補正・クリティカル込み） */
  #playerCalc(b, e) {
    const lo = this.lo;
    let mul = lo.dmgMul * (e.air ? lo.airMul : lo.groundMul);
    if (b.crit) mul *= 1.5;
    return (cls) => b.damage * mul * (ATTR_MUL[b.attr]?.[cls] ?? 1);
  }

  #updateBullets(dt) {
    for (const b of this.bullets) {
      const px = b.x;
      const py = b.y;
      if (b.kind === 'missile') {
        // 追尾ミサイル：狙った敵へ曲がる（いなくなったら別の敵へ）
        if (!b.target || b.target.dead) b.target = this.enemies.find((e) => !e.dead && e.x < VIEW_W) ?? null;
        if (b.target) {
          const want = Math.atan2(b.target.y - b.y, b.target.x - b.x);
          const cur = Math.atan2(b.vy, b.vx);
          let d = want - cur;
          while (d > Math.PI) d -= Math.PI * 2;
          while (d < -Math.PI) d += Math.PI * 2;
          const a = cur + Math.max(-5 * dt, Math.min(5 * dt, d));
          const sp = Math.min(b.speed, Math.hypot(b.vx, b.vy) + 300 * dt);
          b.vx = Math.cos(a) * sp;
          b.vy = Math.sin(a) * sp;
        }
        if (Math.random() < dt * 40) this.fx.particles.push({ x: b.x, y: b.y, vx: 0, vy: -4, life: 0.25, color: '#a5adbd', size: 1 });
      }
      b.vy += (b.gravity ?? 0) * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.life <= 0) continue;

      for (const e of this.enemies) {
        if (e.dead || b.life <= 0) continue;
        if (b.only === 'air' && !e.air) continue;
        if (b.only === 'ground' && e.air) continue;
        if (b.hitIds?.has(e)) continue;
        const r = e.box;
        if (!segmentHitsRect(px, py, b.x, b.y, r.x, r.y, r.w, r.h)) continue;
        if (b.splash) {
          // 副武器：当たった場所で爆発
          b.life = 0;
          this.explodeAt(b.x, b.y, b.splash, b.damage, (dmg, en) => this.#playerCalc({ ...b, damage: dmg }, en));
          break;
        }
        if (b.fromPlayer && b.crit === undefined) b.crit = Math.random() < this.lo.crit;
        const calc = b.fromPlayer ? this.#playerCalc(b, e) : b.damage;
        const res = e.hit(calc, b);
        if (res === 'blocked') {
          b.life = 0;
          this.fx.spark(b.x, b.y, 3, '#7fe8ff');
          continue;
        }
        if (b.fromPlayer) this.stats.hits++;
        this.fx.spark(b.x, b.y, b.crit ? 6 : 3, b.crit ? '#ffd44d' : '#fff4d6');
        if (b.fromPlayer && this.lo.uniques.has('burst')) {
          this.explodeAt(b.x, b.y, 14, b.damage * 0.3, (dmg, en) => this.#playerCalc({ ...b, damage: dmg, attr: 'blast' }, en));
        }
        if ((b.pierce ?? 0) > 0) {
          b.pierce--;
          (b.hitIds ??= new Set()).add(e);
        } else {
          b.life = 0;
        }
      }
      // ミサイル・爆弾・砲弾の撃ち落とし（自機の弾と、対空砲の迎撃弾）
      if (b.life > 0 && (b.fromPlayer || b.intercept) && !b.splash) {
        for (const s of this.enemyShots) {
          if (s.kind !== 'bullet' && s.life > 0 && Math.abs(s.x - b.x) < 5 && Math.abs(s.y - b.y) < 5) {
            s.life = 0;
            b.life = 0;
            this.fx.spark(s.x, s.y, 8, '#ffd44d');
            break;
          }
        }
      }
      if (b.life > 0 && b.y >= GROUND_Y) {
        b.life = 0;
        if (b.splash) this.explodeAt(b.x, GROUND_Y - 2, b.splash, b.damage, (dmg, en) => this.#playerCalc({ ...b, damage: dmg }, en));
        else this.fx.spark(b.x, GROUND_Y, 2, '#a5adbd');
      }
    }
    this.bullets = this.bullets.filter((b) => b.life > 0 && b.x < VIEW_W + 8 && b.x > -8 && b.y > -30);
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
      // バリアは拠点を狙う砲弾・爆弾を受け止める（自機を狙う弾は素通り）
      if (this.barrier?.hp > 0 && (s.kind === 'shell' || s.kind === 'bomb') && Math.hypot(s.x - BARRIER.x, s.y - BARRIER.y) < BARRIER.r) {
        this.#absorbByBarrier(s.damage, s.x, s.y);
        s.life = 0;
        continue;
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
    const won = this.state === 'won';
    // 勝てばクリア報酬つき、負けたらクレジットは半分
    const credits = won ? this.credits + 300 + this.totalWaves * 20 : Math.floor(this.credits / 2);
    return {
      credits,
      cores: this.cores + (won ? 1 : 0),
      won: this.state === 'won',
      wave: Math.max(1, this.waveIndex + 1),
      total: this.totalWaves,
      kills: this.stats.kills,
      baseHp: this.baseHp,
      time: this.stats.time,
      deaths: this.stats.deaths,
      loot: this.loot,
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
    if (this.barrier?.hp > 0) drawBarrier(ctx, this.barrier, this.t);

    for (const e of this.enemies) if (!e.air) e.draw(ctx, this.sprites);
    this.player.draw(ctx, this.sprites, this.t);
    for (const e of this.enemies) if (e.air) e.draw(ctx, this.sprites);

    for (const b of this.bullets) drawFriendly(ctx, b, this.t);
    for (const bm of this.beams) {
      const w = Math.max(1, Math.round(bm.life * 26));
      const len = Math.hypot(bm.x1 - bm.x0, bm.y1 - bm.y0);
      ctx.save();
      ctx.translate(bm.x0, bm.y0);
      ctx.rotate(Math.atan2(bm.y1 - bm.y0, bm.x1 - bm.x0));
      ctx.fillStyle = '#c8b0ff';
      ctx.fillRect(0, -w / 2 - 1, len, w + 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, -w / 4, len, Math.max(1, w / 2));
      ctx.restore();
    }
    for (const pk of this.pickups) {
      const x = Math.round(pk.x);
      const y = Math.round(pk.y);
      if (pk.t < 1.1) {
        ctx.fillStyle = pk.color;
        ctx.globalAlpha = 0.35;
        ctx.fillRect(x - 1, y - 30, 3, 30); // 光の柱
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = '#151a26';
      ctx.fillRect(x - 3, y - 3, 7, 7);
      ctx.fillStyle = pk.color;
      ctx.fillRect(x - 2, y - 2, 5, 5);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x - 1, y - 1, 1, 1);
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
    bar(55, 15, 50, p.hp / this.lo.maxHp, '#3ddc84');
    ctx.fillStyle = '#7fe8ff';
    ctx.fillRect(55, 15, Math.round((50 * p.shield) / this.lo.maxShield), 1);
    drawText(ctx, `EN ${this.energy}`, 112, 15, { color: '#9cc8ff' });

    // ウェーブと残り敵数（中央上）
    const wave = this.state === 'prep' ? this.waveIndex + 2 : Math.max(1, this.waveIndex + 1);
    drawText(ctx, `WAVE ${Math.min(wave, this.totalWaves)}/${this.totalWaves}`, 240, 6, { align: 'center' });
    if (this.state === 'wave' && !this.boss) drawText(ctx, `ENEMY ${this.remaining}`, 240, 14, { align: 'center', color: '#ff8a5c' });

    drawText(ctx, `KILLS ${this.stats.kills}`, 420, 6, { align: 'right' });
    if (this.loot.length) drawText(ctx, `PARTS ${this.loot.length}`, 420, 14, { align: 'right', color: '#5aa8ff' });
    // 固有スキルの溜まり具合
    const sk = this.lo.skill;
    const ready = this.player.skillTimer <= 0;
    drawText(ctx, ready ? 'SKILL READY' : 'SKILL', 420, 22, { align: 'right', color: ready ? '#ffd44d' : '#9cc8ff' });
    if (!ready) bar(372, 30, 48, 1 - this.player.skillTimer / sk.cooldown, '#9cc8ff');
    if (this.barrier) {
      drawText(ctx, 'SHLD', 36, 24, { color: '#7fe8ff' });
      bar(55, 24, 50, this.barrier.hp / this.barrier.max, '#7fe8ff');
    }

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
      ctx.fillRect(x, y, Math.round((w * p.boostEnergy) / this.lo.boostMax), 2);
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

function drawFriendly(ctx, b, t) {
  const x = Math.round(b.x);
  const y = Math.round(b.y);
  if (b.kind === 'missile') {
    ctx.fillStyle = '#e8ecf5';
    ctx.fillRect(x - 1, y - 1, 3, 2);
    ctx.fillStyle = Math.floor(t * 20) % 2 ? '#ffd44d' : '#ff8a3d';
    ctx.fillRect(x - Math.sign(b.vx || 1) * 2, y - 1, 1, 2);
  } else if (b.kind === 'grenade') {
    ctx.fillStyle = '#151a26';
    ctx.fillRect(x - 2, y - 2, 4, 4);
    ctx.fillStyle = '#3ddc84';
    ctx.fillRect(x - 1, y - 1, 2, 2);
  } else if (b.look === 'laser' || b.look === 'railgun') {
    // 光線：進行方向に長く伸ばす
    const len = b.look === 'railgun' ? 14 : 7;
    const sp = Math.hypot(b.vx, b.vy) || 1;
    ctx.fillStyle = b.look === 'railgun' ? '#e8ffff' : b.color;
    for (let i = 0; i < len; i++) ctx.fillRect(Math.round(b.x - (b.vx / sp) * i), Math.round(b.y - (b.vy / sp) * i), b.look === 'railgun' ? 2 : 1, b.look === 'railgun' ? 2 : 1);
  } else {
    ctx.fillStyle = b.crit ? '#ffd44d' : b.color ?? '#ffe9a8';
    ctx.fillRect(x - 1, y - 1, 3, 2);
  }
}

function drawBarrier(ctx, b, t) {
  // 拠点を覆う半円のドーム。残量が減るほど薄く、受けた瞬間は明るく
  const alpha = 0.25 + 0.5 * (b.hp / b.max) + (b.flash > 0 ? 0.3 : 0);
  ctx.fillStyle = b.flash > 0 ? '#e8ffff' : '#7fe8ff';
  ctx.globalAlpha = Math.min(1, alpha);
  const steps = 40;
  for (let i = 0; i <= steps; i++) {
    if ((i + Math.floor(t * 8)) % 3 === 0) continue; // 点線にして向こうが見えるように
    const ang = -Math.PI / 2 + (Math.PI / 2) * (i / steps);
    ctx.fillRect(Math.round(BARRIER.x + Math.cos(ang) * BARRIER.r), Math.round(BARRIER.y + Math.sin(ang) * BARRIER.r), 2, 2);
  }
  ctx.globalAlpha = 1;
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
