// 戦闘シーン：ウェーブの進行、敵、弾、拠点HP、自機HP、支援タレット、勝敗
import { VIEW_W, GROUND_Y, BASE, WAVE, PLAYER, TURRET, ENEMY, ATTR_MUL, DROP, CLEAR_CORES } from '../config.js';
import { generateItem, describeItem, rarityIndex } from '../data/parts.js';
import { Player } from './player.js';
import { ENEMY_CLASSES, overlap } from './enemies.js';
import { Turret } from './turrets.js';
import { threatMods } from '../run/run.js';
import { Effects, RARITY_GLOW, rainbow } from './effects.js';
import { sound } from '../audio/sound.js';
import { drawBackground, drawBase } from './stageArt.js';
import { drawText } from '../gfx/font.js';

const MAX_BULLETS = 500;
const BARRIER = { x: BASE.width / 2, y: GROUND_Y, r: 62 }; // バリアのドーム（中心と半径）

export class Battle {
  /**
   * @param stage ステージ定義（src/data/）
   * @param onEvent (type, info) => void  'prep' | 'wave' | 'boss' | 'loot' | 'won' | 'lost' を通知
   * @param lo 自機の性能（loadout.js の computeLoadout の結果）
   * @param opts ランから持ち越す状態など { baseHp, baseMaxHp, energy, turrets, threat, dropMul, creditMul, rarityBoost }
   */
  constructor(sprites, stage, onEvent = () => {}, lo, opts = {}) {
    this.sprites = sprites;
    this.stage = stage;
    this.onEvent = onEvent;
    this.lo = lo;
    this.opts = opts;
    this.threat = threatMods(opts.threat ?? 1);
    this.t = 0;
    this.buffs = {}; // スキルによる一時的な強化（名前 → 残り秒）
    this.player = new Player(lo);
    this.player.buffs = this.buffs;
    this.drones = Array.from({ length: lo.drones ?? 0 }, (_, i) => ({ a: (i / Math.max(1, lo.drones)) * Math.PI * 2, timer: i * 0.2 }));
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
    // 研究で増える：タレットの強化上限と、使えるタレットの種類
    this.turretMaxLevel = Math.min(TURRET.maxLevelCap, opts.turretMaxLevel ?? TURRET.maxLevel);
    this.turretResearch = opts.turretTypes ?? 0;
    (opts.turrets ?? []).forEach((t, i) => {
      if (!t) return;
      const tu = new Turret(t.type, i);
      tu.maxLevel = Math.max(this.turretMaxLevel, t.level);
      tu.level = t.level;
      tu.spent = t.spent;
      this.turrets[i] = tu;
    });
    this.energy = opts.energy ?? TURRET.startEnergy;
    if (!opts.runMode || opts.depth === 0) this.energy += lo.startEnergy ?? 0; // モジュールの「開始時エネルギー」
    this.fx = new Effects();
    this.baseMaxHp = opts.baseMaxHp ?? BASE.maxHp;
    this.baseHp = opts.baseHp ?? this.baseMaxHp;
    this.baseFlash = 0;
    this.waveIndex = -1;
    this.state = 'ready'; // 'ready' | 'prep' | 'wave' | 'won' | 'lost'
    this.timer = 0;
    this.spawnQueue = [];
    this.boss = null;
    this.bossWarn = 0;
    this.stats = { kills: 0, shots: 0, hits: 0, time: 0, deaths: 0 };
  }

  /** タレットへの補正（装備・カード・スキル「戦術指揮」） */
  get turretMods() {
    const m = this.lo.turretMods;
    return this.buffs.command > 0 ? { ...m, turretDmg: m.turretDmg * 1.6 } : m;
  }

  /** ランへ持ち越す状態 */
  exportRun() {
    return {
      baseHp: this.baseHp,
      energy: this.energy,
      turrets: this.turrets.map((t) => (t ? { type: t.type, level: t.level, spent: t.spent } : null)),
    };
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
  /** 研究で解放済みのタレットか */
  turretUnlocked(type) {
    return (TURRET.types[type].research ?? 0) <= this.turretResearch;
  }

  canBuild(slot, type) {
    if (!this.turretUnlocked(type)) return false;
    if (type === 'barrier' && this.turrets.some((t) => t?.type === 'barrier')) return false; // バリアは1基まで
    return this.state === 'prep' && !this.turrets[slot] && this.energy >= TURRET.types[type].cost;
  }

  build(slot, type) {
    if (!this.canBuild(slot, type)) return false;
    this.energy -= TURRET.types[type].cost;
    this.turrets[slot] = new Turret(type, slot);
    this.turrets[slot].maxLevel = this.turretMaxLevel;
    this.fx.spark(TURRET.slots[slot], GROUND_Y - 6, 8, '#9cc8ff');
    sound.play('build');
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
    if (t.type === 'barrier' && this.barrier) this.barrier.hp = t.stats(this.turretMods).barrierHp; // 強化したら満タンに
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
  spawnEnemy(type, x, y, hpMul = 1, elite = false) {
    const e = new ENEMY_CLASSES[type](x, y, (type === 'boss' ? 1 : hpMul) * this.threat.hp);
    if (elite) {
      // エリート個体：耐久2.5倍、報酬とドロップ率が高い
      e.elite = true;
      e.maxHp = Math.round(e.maxHp * 2.5);
      e.hp = e.maxHp;
    }
    this.enemies.push(e);
    if (type === 'boss') {
      this.boss = e;
      this.bossWarn = 3;
      this.hazard = 3;
      this.onEvent('boss', {});
      sound.play('bossWarn');
      sound.music('boss');
    }
    return e;
  }

  fireEnemyShot(shot) {
    sound.play('enemyShot');
    this.enemyShots.push({ gravity: 0, life: 6, homingLeft: shot.homing ?? 0, ...shot });
  }

  fireFriendly(b) {
    if (this.bullets.length >= MAX_BULLETS) return;
    if (!b.fromPlayer) sound.play('turret');
    this.bullets.push({ life: 1.2, ...b });
  }

  /** @param opts.ranged 遠くからの攻撃（バリアで防げる） */
  damageBase(dmg, x, y, opts = {}) {
    if (!this.playing) return;
    if (this.buffs.aegis > 0) {
      this.fx.spark(x, y, 4, '#ffe14d');
      return; // 絶対防壁
    }
    dmg *= this.lo.baseDamageMul * this.threat.damage;
    if (opts.ranged && this.#absorbByBarrier(dmg, x, y)) return;
    this.baseHp = Math.max(0, this.baseHp - dmg);
    this.baseFlash = 0.15;
    sound.play('baseHit');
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
  explodeAt(x, y, radius, damage, calcFor, slow = 0) {
    const hits = [];
    if (slow) {
      // EMP：青い衝撃波
      this.fx.spark(x, y, 24, '#7fe8ff', 160);
      this.empRings ??= [];
      this.empRings.push({ x, y, r: radius, life: 0.3 });
    } else this.fx.explode(x, y);
    sound.play('explode');
    for (const e of this.enemies) {
      if (e.dead) continue;
      const dx = Math.max(Math.abs(e.x - x) - e.w / 2, 0);
      const dy = Math.max(Math.abs(e.y - y) - e.h / 2, 0);
      if (Math.hypot(dx, dy) > radius) continue;
      e.hit(calcFor(damage, e), { vx: 0, vy: 0, blast: true });
      if (slow) e.slowTime = Math.max(e.slowTime ?? 0, slow);
      hits.push(e);
    }
    return hits;
  }

  healBase(amount) {
    if (this.playing) this.baseHp = Math.min(this.baseMaxHp, this.baseHp + amount);
  }

  damagePlayer(dmg) {
    const p = this.player;
    const hpBefore = p.hp + p.shield;
    if (p.takeDamage(dmg * this.threat.damage)) {
      sound.play('explode', { big: true });
      this.hitStop = 0.12;
      this.stats.deaths++;
      this.fx.explode(p.x, p.y - 11);
      this.fx.explode(p.x + 4, p.y - 4);
      this.fx.shake(4, 0.35);
    } else if (p.alive && p.invuln <= 0) {
      if (p.hp + p.shield < hpBefore) sound.play('hurt');
      this.fx.shake(2, 0.12);
    }
  }

  // ---------- 進行 ----------
  #enterPrep(time) {
    if (this.waveIndex >= 0) this.banner('WAVE CLEAR', '#5ee08a');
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
        this.spawnQueue.push({ at: (g.at ?? 0) + i * (g.interval ?? 1), type: g.type, hpMul: def.hpMul ?? 1, elite: !!g.elite });
      }
    }
    this.spawnQueue.sort((a, b) => a.at - b.at);
    this.timer = 0;
    if (this.lo.uniques.has('energySurge')) this.energy += 15;
    this.onEvent('wave', { wave: this.waveIndex + 1, total: this.totalWaves });
    this.banner('ENGAGE', '#ff8a5c');
    sound.play('wave');
  }

  update(dt, input) {
    this.t += dt;
    if (this.state === 'ready') return;
    // ヒットストップ：大きな撃破の瞬間だけ、ほんの少し時を止める（演出の粒は動かす）
    if (this.hitStop > 0) {
      this.hitStop -= dt;
      this.fx.update(dt * 0.25);
      return;
    }
    this.#updateBanners(dt);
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
        this.spawnEnemy(s.type, WAVE.spawnX + (ENEMY[s.type].width > 30 ? 20 : 0), undefined, s.hpMul, s.elite);
      }
    }

    // 自機（射程内に敵がいれば撃つ）
    const p = this.player;
    const m = p.muzzle;
    const inRange = (r) => this.enemies.some((e) => e.x < VIEW_W + 4 && Math.hypot(e.x - m.x, e.y - m.y) < r);
    const melee = this.lo.main.melee;
    p.update(
      dt,
      input,
      (b) => {
        if (b.melee) this.#meleeSwing(b);
        else this.fireFriendly(b);
        sound.play('shoot', { look: this.lo.main.look, r: this.lo.mainRarity });
        this.stats.shots++;
      },
      playing && (melee ? this.#meleeTargets().length > 0 : inRange(p.range)),
    );
    this.#updatePlayerSpecials(dt, playing);
    this.#updateSubWeapon(dt, input, playing && p.alive && inRange(260));
    this.#updateSkill(dt, input, playing);
    this.#updateBarrier(dt);

    for (const t of this.turrets) t?.update(dt, this);
    for (const e of this.enemies) {
      // EMP・アースシェイカーで鈍足：動きも攻撃も半分の速さ
      if (e.slowTime > 0) e.slowTime -= dt;
      e.update(e.slowTime > 0 ? dt * 0.5 : dt, this);
    }
    for (const k of Object.keys(this.buffs)) this.buffs[k] = Math.max(0, this.buffs[k] - dt);
    this.#updateDrones(dt, playing);
    this.#updateBullets(dt);
    this.#updateEnemyShots(dt);

    for (const e of this.enemies) {
      if (e.dead && !e.noReward) {
        this.stats.kills++;
        const eliteMul = e.elite ? 3 : 1;
        this.energy += Math.round(e.d.energy * this.lo.energyGain * (e.elite ? 2 : 1));
        this.credits += Math.round(e.d.energy * (this.opts.runMode ? 0.5 : 2) * this.lo.creditGain * eliteMul * this.threat.credits * (this.opts.creditMul ?? 1));
        if (e.type === 'boss') this.cores++;
        sound.play(e.type === 'boss' || e.w > 25 ? 'explode' : 'kill', { big: e.type === 'boss' });
        if (this.lo.uniques.has('shieldOnKill')) p.addShield(8);
        if (this.lo.uniques.has('leech') && p.alive) p.hp = Math.min(this.lo.maxHp, p.hp + 3);
        if (this.lo.uniques.has('frenzy')) this.buffs.frenzy = 3;
        this.#rollDrop(e);
        this.fx.explode(e.x, e.y);
        if (e.w > 25) this.fx.explode(e.x + 8, e.y - 4);
        this.fx.shake(e.type === 'boss' ? 6 : 1, e.type === 'boss' ? 0.8 : 0.08);
        if (e.type === 'boss') {
          this.hitStop = 0.35;
          this.screenFlash = 0.7;
          this.banner('TARGET DESTROYED', '#ffd44d', 2.2);
        } else if (e.elite) {
          this.hitStop = 0.07;
          this.fx.ring(e.x, e.y, 26, '#ffd44d', 0.35);
        }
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
      sound.play('lose');
      this.hitStop = 0.25;
      this.banner('BASE DESTROYED', '#ff5a4a', 3);
      this.fx.explode(BASE.width / 2, GROUND_Y - 40);
      this.fx.explode(BASE.width / 2, GROUND_Y - 15);
      this.fx.shake(4, 0.5);
      this.onEvent('lost', this.result());
    } else if (this.state === 'wave' && this.remaining === 0) {
      if (this.waveIndex + 1 >= this.totalWaves) {
        this.#collectAllPickups();
        this.state = 'won';
        sound.play('win');
        this.banner('MISSION COMPLETE', '#ffd44d', 3);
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
    if (sub.mode === 'drone') return; // ドローンは #updateDrones で常に動く
    sound.play('sub', { look: sub.look });
    const ox = p.x - 2 * p.facing;
    const oy = p.y - 22;
    if (sub.mode === 'missile') {
      const targets = [...this.enemies].filter((e) => e.x < VIEW_W).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
      for (let i = 0; i < sub.count; i++) {
        const tg = targets[i % Math.max(1, targets.length)] ?? null;
        this.fireFriendly({
          kind: 'missile', x: ox, y: oy, vx: p.facing * 40 + (i - (sub.count - 1) / 2) * 25, vy: -90 - Math.random() * 30, speed: sub.count > 3 ? 190 : 170, target: tg,
          damage: sub.damage, attr: sub.attr, splash: sub.splash, life: 3, fromPlayer: true, small: sub.count > 3, rarity: this.lo.subRarity, isSub: true,
        });
      }
    } else {
      // 放物線で照準の位置へ（グレネード・迫撃砲・EMP）
      const tx = input.aim.x;
      const ty = Math.min(GROUND_Y, input.aim.y);
      const heavy = sub.look === 'mortar';
      const time = heavy ? 1.2 : Math.max(0.45, Math.min(1.1, Math.hypot(tx - ox, ty - oy) / 260));
      const g = heavy ? 320 : 260;
      this.fireFriendly({
        kind: 'grenade', look: sub.look, x: ox, y: oy, gravity: g, vx: (tx - ox) / time, vy: (ty - oy - 0.5 * g * time * time) / time,
        damage: sub.damage, attr: sub.attr, splash: sub.splash, slow: sub.slow, life: 3, fromPlayer: true, rarity: this.lo.subRarity, isSub: true,
      });
    }
  }

  // ---------- 支援ドローン（副武器・強化カード） ----------
  #updateDrones(dt, playing) {
    const p = this.player;
    const sub = this.lo.sub?.mode === 'drone' ? this.lo.sub : null;
    for (const d of this.drones) {
      d.a += dt * 2.2;
      d.x = p.x + Math.cos(d.a) * 18;
      d.y = p.y - 30 + Math.sin(d.a) * 8;
      d.timer -= dt;
      if (!playing || !p.alive || d.timer > 0) continue;
      let target = null;
      for (const e of this.enemies) {
        if (e.dead || e.x > VIEW_W) continue;
        const dist = Math.hypot(e.x - d.x, e.y - d.y);
        if (dist < 300 && (!target || dist < target.dist)) target = { e, dist };
      }
      if (!target) continue;
      sound.play('sub', { look: 'drone', gap: 0.15 });
      d.timer = sub?.cooldown ?? 0.5;
      const a = Math.atan2(target.e.y - d.y, target.e.x - d.x);
      this.fireFriendly({
        x: d.x, y: d.y, vx: Math.cos(a) * 420, vy: Math.sin(a) * 420, damage: sub?.damage ?? 8, attr: 'energy',
        life: 0.8, fromPlayer: true, color: '#7fe8ff', rarity: sub ? this.lo.subRarity : 0, isSub: true,
      });
    }
  }

  // ---------- 近接武器 ----------
  /** 向いている側の、腕の届く範囲にいる敵 */
  #meleeTargets() {
    const p = this.player;
    const reach = this.lo.main.range;
    const x0 = p.facing > 0 ? p.x - 4 : p.x - reach;
    const box = { x: x0, y: p.y - 40, w: reach + 4, h: 44 };
    return this.enemies.filter((e) => !e.dead && overlap(e.box, box));
  }

  #meleeSwing(b) {
    const p = this.player;
    const targets = this.#meleeTargets();
    for (const e of targets) {
      const crit = Math.random() < this.lo.crit + (this.buffs.focus > 0 ? 0.5 : 0);
      const hp0 = e.hp;
      e.hit(this.#playerCalc({ ...b, crit }, e), { vx: p.facing, vy: 1 });
      this.#damageNumber(e, hp0 - Math.max(0, e.hp), crit);
      this.stats.hits++;
      this.#onPlayerHit(e, { ...b, crit, main: true }, e.x, e.y);
      this.fx.rarityHit(e.x, e.y, this.lo.mainRarity, crit);
      this.fx.spark(e.x, e.y, crit ? 10 : 6, b.attr === 'energy' ? '#a8f0ff' : '#ffe9a8', 100);
    }
    if (b.armorPierce && targets.length) this.fx.shake(2, 0.1);
    this.slashes ??= [];
    const r = this.lo.mainRarity;
    this.slashes.push({ x: p.x, y: p.y - 16, facing: p.facing, reach: this.lo.main.range, life: 0.14 + (r >= 4 ? 0.06 : 0), max: 0.14 + (r >= 4 ? 0.06 : 0), rarity: r, color: r >= 2 ? RARITY_GLOW[r] : b.attr === 'energy' ? '#7fe8ff' : '#ffd44d' });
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
    for (const sl of this.slashes ?? []) sl.life -= dt;
    this.slashes = (this.slashes ?? []).filter((sl) => sl.life > 0);
    for (const r of this.empRings ?? []) r.life -= dt;
    this.empRings = (this.empRings ?? []).filter((r) => r.life > 0);
    this.screenFlash = Math.max(0, (this.screenFlash ?? 0) - dt);
  }

  #useSkill(input) {
    const p = this.player;
    const sk = this.lo.skill;
    p.skillTimer = sk.cooldown;
    sound.play('skill');
    if (this.lo.uniques.has('subOnSkill')) p.subTimer = 0;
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
    } else if (sk.key === 'overdrive') {
      this.buffs.overdrive = 6;
    } else if (sk.key === 'focus') {
      this.buffs.focus = 8;
    } else if (sk.key === 'command') {
      this.buffs.command = 10;
      this.healBase(10);
      for (const t of this.turrets) if (t) this.fx.spark(t.x, GROUND_Y - 12, 8, '#ffd44d');
    } else if (sk.key === 'flight') {
      this.buffs.flight = 8;
    } else if (sk.key === 'seraph') {
      // 照準の方向へ扇状に5本の光線
      const m = p.muzzle;
      const base = Math.atan2(p.aimDir.y, p.aimDir.x);
      for (const off of [-0.36, -0.18, 0, 0.18, 0.36]) {
        const a = base + off;
        const x1 = m.x + Math.cos(a) * 520;
        const y1 = m.y + Math.sin(a) * 520;
        for (const e of this.enemies) {
          const r = e.box;
          if (segmentHitsRect(m.x, m.y, x1, y1, r.x - 3, r.y - 3, r.w + 6, r.h + 6)) {
            e.hit(this.#playerCalc({ damage: 130, attr: 'energy' }, e), { vx: Math.cos(a), vy: 1 });
            this.fx.spark(e.x, e.y, 8, '#ffffff', 100);
          }
        }
        this.beams.push({ x0: m.x, y0: m.y, x1, y1, life: 0.25, color: '#7fe8ff' });
      }
      this.fx.shake(2, 0.2);
    } else if (sk.key === 'quake') {
      // 地上の敵すべてに大ダメージ＋鈍足
      for (const e of this.enemies) {
        if (e.air) continue;
        e.hit(this.#playerCalc({ damage: 180, attr: 'blast' }, e), { vx: 0, vy: 1, blast: true });
        e.slowTime = 5;
        this.fx.spark(e.x, GROUND_Y, 10, '#c89060', 120);
      }
      this.fx.shake(7, 0.7);
    } else if (sk.key === 'judgement') {
      // 画面内のすべての敵に大ダメージ、敵の弾を消す
      for (const e of this.enemies) {
        if (e.x > VIEW_W) continue;
        e.hit(this.#playerCalc({ damage: 400, attr: 'energy' }, e), { vx: 0, vy: 1 });
        this.fx.explode(e.x, e.y);
      }
      for (const s of this.enemyShots) s.life = 0;
      this.screenFlash = 0.5;
      this.fx.shake(8, 0.8);
    } else if (sk.key === 'aegis') {
      this.buffs.aegis = 8;
      p.addShield(9999);
    }
  }

  // ---------- バリア ----------
  #updateBarrier(dt) {
    const t = this.turrets.find((x) => x?.type === 'barrier');
    if (!t) {
      this.barrier = null;
      return;
    }
    const st = t.stats(this.turretMods);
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
    const ilvl = Math.max(1, (this.opts.depth ?? 0) + this.waveIndex + 1) + this.threat.ilvl;
    const rarityBoost = this.threat.rarityBoost + (e.elite ? 1 : 0) + (this.lo.uniques.has('treasure') ? 0.6 : 0);
    if (cls === 'boss') {
      for (let i = 0; i < DROP.bossCount; i++) {
        this.#spawnPickup(e.x + (i - 0.5) * 20, e.y - 10, generateItem(Math.random, { ilvl: ilvl + 1, minRarity: DROP.bossMinRarity, rarityBoost }));
      }
      return;
    }
    // エリートはときどきコア結晶を落とす
    if (e.elite && Math.random() < DROP.eliteCore) this.pickups.push({ x: e.x + 6, y: e.y, vy: -110, core: true, t: 0, color: '#c27bff' });
    const chance = (DROP[cls] ?? 0.04) * (this.opts.dropMul ?? 1) * (this.lo.dropRate ?? 1) * (e.elite ? 6 : 1);
    if (Math.random() < chance) {
      this.#spawnPickup(e.x, e.y, generateItem(Math.random, { ilvl, rarityBoost, minRarity: e.elite ? 1 : 0 }));
    }
  }

  #spawnPickup(x, y, item) {
    this.pickups.push({ x, y, vy: -80, item, t: 0, color: describeItem(item).rarity.color });
  }

  /** 戦闘が終わったら、まだ落ちているパーツもすべて回収する */
  #collectAllPickups() {
    for (const pk of this.pickups) {
      if (pk.core) this.cores++;
      else this.loot.push(pk.item);
    }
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
          if (pk.core) {
            this.cores++;
            this.onEvent('core', {});
            sound.play('loot', { r: 3 });
            continue;
          }
          this.loot.push(pk.item);
          this.onEvent('loot', { item: pk.item });
          sound.play('loot', { r: rarityIndex(pk.item.rarity) });
        }
      }
    }
    this.pickups = this.pickups.filter((pk) => !pk.done);
  }

  /** 爆発のダメージ計算。自機の弾は装備の補正込み、タレットの弾は属性の相性だけ */
  #splashCalc(b) {
    if (b.fromPlayer) return (dmg, en) => this.#playerCalc({ ...b, damage: dmg }, en);
    return (dmg) => (cls) => dmg * (ATTR_MUL[b.attr]?.[cls] ?? 1);
  }

  /** 自機の弾が敵に与えるダメージ（属性・装備の補正・クリティカル込み） */
  #playerCalc(b, e) {
    const lo = this.lo;
    let mul = lo.dmgMul * (e.air ? lo.airMul : lo.groundMul);
    if (b.crit) mul *= lo.critDamage ?? 1.5;
    if (lo.executeLow && e.hp < e.maxHp * 0.3) mul *= 1 + lo.executeLow;
    if (lo.eliteDamage && (e.elite || e.type === 'boss')) mul *= 1 + lo.eliteDamage;
    if (lo.uniques.has('lastStand') && this.baseHp < this.baseMaxHp / 2) mul *= 1.4;
    const p = this.player;
    if (lo.uniques.has('airShot') && !p.onGround) mul *= 1.25;
    if (lo.uniques.has('overcharge') && p.shield >= lo.maxShield - 0.01) mul *= 1.2;
    return (cls) => {
      const attr = ATTR_MUL[b.attr]?.[cls] ?? 1;
      return b.damage * mul * (b.armorPierce ? Math.max(1, attr) : attr); // パイルバンカーは相性の不利を受けない
    };
  }

  /** 画面中央に大きな文字を一瞬出す（WAVE CLEAR・ボス撃破など） */
  banner(text, color, life = 1.4) {
    this.banners = [{ text, color, life, max: life }];
  }

  #updateBanners(dt) {
    for (const b of this.banners ?? []) b.life -= dt;
    this.banners = (this.banners ?? []).filter((b) => b.life > 0);
    for (const d of this.dmgNums ?? []) {
      d.life -= dt;
      d.y -= dt * 22;
    }
    this.dmgNums = (this.dmgNums ?? []).filter((d) => d.life > 0);
    this.hazard = Math.max(0, (this.hazard ?? 0) - dt);
    // 自機の再出撃：光の柱が降りてくる
    const p = this.player;
    if (p.alive && this.wasDead) {
      this.beam = 0.5;
      this.fx.ring(p.x, p.y - 12, 20, '#9cc8ff', 0.4);
      for (let i = 0; i < 12; i++) this.fx.glow(p.x + (Math.random() - 0.5) * 10, p.y - Math.random() * 30, '#c8f8ff', { speed: 10, vy: -30, life: 0.5 });
    }
    this.wasDead = !p.alive;
    this.beam = Math.max(0, (this.beam ?? 0) - dt);
  }

  /** ダメージの数字。クリティカルと大きな一撃だけ出す（数字だらけにならないように） */
  #damageNumber(e, dmg, crit) {
    if (dmg <= 0 || (!crit && dmg < 40)) return;
    this.dmgNums ??= [];
    if (this.dmgNums.length > 14) this.dmgNums.shift();
    this.dmgNums.push({ x: e.x + (Math.random() - 0.5) * 8, y: e.y - e.h / 2 - 4, text: String(Math.round(dmg)), crit, life: 0.7 });
  }

  /** 自機の攻撃が当たったときの固有効果（凍結・即撃破・連鎖・クリティカル爆発） */
  #onPlayerHit(e, b, x, y, fromBlast = false) {
    const u = this.lo.uniques;
    if (u.has('chill') && !e.dead && Math.random() < 0.2) {
      e.slowTime = Math.max(e.slowTime ?? 0, 2);
      this.fx.spark(e.x, e.y - 4, 5, '#c8f8ff', 50);
    }
    if (u.has('executioner') && !e.dead && e.type !== 'boss' && e.hp < e.maxHp * 0.15) {
      e.hp = 0;
      e.dead = true;
      this.fx.spark(e.x, e.y, 10, '#ff4d6d', 110);
    }
    if (fromBlast || !b.main) return;
    if (u.has('chain') && Math.random() < 0.3) {
      let best = null;
      for (const o of this.enemies) {
        if (o === e || o.dead || o.x > VIEW_W) continue;
        const d = Math.hypot(o.x - x, o.y - y);
        if (d < 80 && (!best || d < best.d)) best = { o, d };
      }
      if (best) {
        best.o.hit(this.#playerCalc({ ...b, damage: b.damage * 0.5, crit: false, attr: 'energy' }, best.o), { vx: 1, vy: 0 });
        this.fx.bolt(x, y, best.o.x, best.o.y);
        this.fx.spark(best.o.x, best.o.y, 4, '#a8f0ff');
      }
    }
    if (u.has('critBlast') && b.crit) {
      this.explodeAt(x, y, 24, b.damage * 0.8, (dmg, en) => this.#playerCalc({ ...b, damage: dmg, crit: false, attr: 'blast' }, en));
      this.fx.ring(x, y, 22, '#ffd44d', 0.25);
    }
  }

  /** レア度の高い副武器の爆発に光の輪を重ねる */
  #blastFx(b) {
    const r = b.rarity ?? 0;
    if (r < 3) return;
    const c = r === 5 ? 'rainbow' : RARITY_GLOW[r];
    this.fx.ring(b.x, Math.min(b.y, GROUND_Y - 2), (b.splash ?? 20) * 0.9, c, 0.3);
    if (r === 5) for (let i = 0; i < 16; i++) this.fx.glow(b.x, Math.min(b.y, GROUND_Y - 2), null, { speed: 70, life: 0.6, rainbow: true, twinkle: true });
  }

  /** レジェンダリー：火の粉を散らす。ユニーク：虹色の光の粒を振りまく */
  #bulletParticles(b, dt) {
    const sp = Math.hypot(b.vx, b.vy) || 1;
    const back = { vx: (-b.vx / sp) * 12, vy: (-b.vy / sp) * 12 };
    if (b.rarity === 4) {
      if (Math.random() < dt * 30) this.fx.glow(b.x, b.y, Math.random() < 0.5 ? '#ff9d2e' : '#ffd44d', { ...back, speed: 10, life: 0.3, g: 40 });
    } else if (Math.random() < dt * 70) {
      this.fx.glow(b.x, b.y, null, { ...back, speed: 14, life: 0.45, rainbow: true, twinkle: true, size: Math.random() < 0.25 ? 2 : 1 });
    }
  }

  /** 着地の衝撃波・回避の反撃弾・レア武器の輝き */
  #updatePlayerSpecials(dt, playing) {
    const p = this.player;
    const u = this.lo.uniques;
    if (p.landed) {
      if (u.has('landShock') && playing && p.alive) {
        const power = Math.min(1.6, p.landed / 300);
        this.explodeAt(p.x, GROUND_Y - 4, 34, 30 * power * this.lo.dmgMul, (dmg, en) => dmg * (ATTR_MUL.blast?.[en.d.class] ?? 1));
        this.fx.ring(p.x, GROUND_Y - 2, 34, '#ffd44d', 0.3);
        this.fx.shake(2, 0.12);
      }
      p.landed = 0;
    }
    if (p.counterShots > 0 && p.alive) {
      const tg = this.enemies.filter((e) => !e.dead && e.x < VIEW_W).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
      for (let i = 0; i < p.counterShots && tg; i++) {
        const a = Math.atan2(tg.y - (p.y - 14), tg.x - p.x) + (i - 1) * 0.12;
        this.fireFriendly({ x: p.x, y: p.y - 14, vx: Math.cos(a) * 380, vy: Math.sin(a) * 380, damage: this.lo.main.damage * 0.8, attr: 'energy', life: 1, fromPlayer: true, color: '#a8f0ff', rarity: 3 });
      }
      p.counterShots = 0;
    }
    if (p.endured > 0) {
      p.endured = 0;
      this.fx.ring(p.x, p.y - 12, 26, '#ffffff', 0.4);
      this.fx.spark(p.x, p.y - 12, 14, '#ffe14d', 120);
    }
    // 武器の輝き：レジェンダリーは銃口から火の粉、ユニークは機体のまわりに虹色の光
    p.muzzleFlash = Math.max(0, (p.muzzleFlash ?? 0) - dt);
    const r = this.lo.mainRarity;
    if (p.alive && r >= 4) {
      const m = p.muzzle;
      if (r === 4 && Math.random() < dt * 8) this.fx.glow(m.x, m.y, '#ff9d2e', { speed: 8, vy: -10, life: 0.4 });
      if (r === 5 && Math.random() < dt * 22) {
        this.fx.glow(p.x + (Math.random() - 0.5) * 18, p.y - Math.random() * 26, null, { speed: 6, vy: -14, life: 0.7, rainbow: true, twinkle: true });
      }
    }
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
      if ((b.rarity ?? 0) >= 4) this.#bulletParticles(b, dt);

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
          const hits = this.explodeAt(b.x, b.y, b.splash, b.damage, this.#splashCalc(b), b.slow);
          if (b.fromPlayer) for (const en of hits) this.#onPlayerHit(en, b, en.x, en.y, true);
          this.#blastFx(b);
          break;
        }
        if (b.fromPlayer && b.crit === undefined) b.crit = Math.random() < this.lo.crit + (this.buffs.focus > 0 ? 0.5 : 0);
        const calc = b.fromPlayer ? this.#playerCalc(b, e) : b.damage;
        const hp0 = e.hp;
        const res = e.hit(calc, b);
        if (b.fromPlayer && res !== 'blocked') this.#damageNumber(e, hp0 - Math.max(0, e.hp), b.crit);
        if (res === 'blocked') {
          b.life = 0;
          this.fx.spark(b.x, b.y, 3, '#7fe8ff');
          if (b.fromPlayer) sound.play('shieldBlock');
          continue;
        }
        if (b.fromPlayer) this.stats.hits++;
        this.fx.spark(b.x, b.y, b.crit ? 6 : 3, b.crit ? '#ffd44d' : '#fff4d6');
        if (b.fromPlayer) {
          sound.play('hit', { crit: b.crit });
          this.fx.rarityHit(b.x, b.y, b.rarity ?? 0, b.crit);
          this.#onPlayerHit(e, b, b.x, b.y);
        }
        if (b.fromPlayer && b.main && this.lo.uniques.has('burst')) {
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
        if (b.splash) {
          const hits = this.explodeAt(b.x, GROUND_Y - 2, b.splash, b.damage, this.#splashCalc(b), b.slow);
          if (b.fromPlayer) for (const en of hits) this.#onPlayerHit(en, b, en.x, en.y, true);
          this.#blastFx(b);
        } else this.fx.spark(b.x, GROUND_Y, 2, '#a5adbd');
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
    // 固定ステージ：勝てばクリア報酬つき、負けたらクレジットは半分。ランのマスでは得た分をそのまま返す
    const run = this.opts.runMode;
    const credits = run ? this.credits : won ? this.credits + 300 + this.totalWaves * 20 : Math.floor(this.credits / 2);
    return {
      credits,
      cores: this.cores + (won && !run ? CLEAR_CORES : 0),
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
    if (this.player.alive && this.player.muzzleFlash > 0) drawMuzzleFlash(ctx, this.player, this.lo.mainRarity, this.t);
    for (const e of this.enemies) if (e.air) e.draw(ctx, this.sprites);

    for (const b of this.bullets) drawFriendly(ctx, b, this.t);
    for (const bm of this.beams) {
      const w = Math.max(1, Math.round(bm.life * 26));
      const len = Math.hypot(bm.x1 - bm.x0, bm.y1 - bm.y0);
      ctx.save();
      ctx.translate(bm.x0, bm.y0);
      ctx.rotate(Math.atan2(bm.y1 - bm.y0, bm.x1 - bm.x0));
      ctx.fillStyle = bm.color ?? '#c8b0ff';
      ctx.fillRect(0, -w / 2 - 1, len, w + 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, -w / 4, len, Math.max(1, w / 2));
      ctx.restore();
    }
    // 近接武器の斬撃
    for (const sl of this.slashes ?? []) {
      ctx.fillStyle = sl.color;
      ctx.globalAlpha = Math.min(1, (sl.life / (sl.max ?? 0.14)) * 1.2);
      const thick = (sl.rarity ?? 0) >= 4;
      for (let i = 0; i <= 10; i++) {
        const a = -1.1 + (i / 10) * 2.0;
        const r = sl.reach;
        if (sl.rarity === 5) ctx.fillStyle = rainbow(i / 10 + this.t * 2);
        if (thick) {
          // レジェンダリー以上：二重の太い斬撃
          ctx.fillRect(Math.round(sl.x + Math.cos(a) * (r + 3) * sl.facing), Math.round(sl.y + Math.sin(a) * (r + 3) * 0.7), 2, 2);
          ctx.fillRect(Math.round(sl.x + Math.cos(a) * (r - 9) * sl.facing), Math.round(sl.y + Math.sin(a) * (r - 9) * 0.7), 2, 1);
        }
        ctx.fillRect(Math.round(sl.x + Math.cos(a) * r * sl.facing), Math.round(sl.y + Math.sin(a) * r * 0.7), 2, 2);
        ctx.fillRect(Math.round(sl.x + Math.cos(a) * (r - 5) * sl.facing), Math.round(sl.y + Math.sin(a) * (r - 5) * 0.7), 1, 1);
      }
      ctx.globalAlpha = 1;
    }
    for (const r of this.empRings ?? []) {
      ctx.fillStyle = '#7fe8ff';
      const rr = r.r * (1 - r.life / 0.3) + 4;
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        ctx.fillRect(Math.round(r.x + Math.cos(a) * rr), Math.round(r.y + Math.sin(a) * rr * 0.6), 2, 1);
      }
    }
    // 支援ドローン
    for (const d of this.drones) {
      if (!this.player.alive || d.x === undefined) continue;
      ctx.fillStyle = '#151a26';
      ctx.fillRect(Math.round(d.x) - 3, Math.round(d.y) - 2, 7, 4);
      ctx.fillStyle = '#7fe8ff';
      ctx.fillRect(Math.round(d.x) - 2, Math.round(d.y) - 1, 5, 2);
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
      if (pk.core) {
        // コア結晶：またたく紫のひし形
        ctx.fillStyle = '#151a26';
        ctx.fillRect(x - 1, y - 5, 3, 11);
        ctx.fillRect(x - 3, y - 3, 7, 7);
        ctx.fillStyle = '#c27bff';
        ctx.fillRect(x, y - 4, 1, 9);
        ctx.fillRect(x - 2, y - 2, 5, 5);
        ctx.fillStyle = Math.floor(this.t * 6) % 2 ? '#ffffff' : '#e8c8ff';
        ctx.fillRect(x - 1, y - 2, 1, 2);
        continue;
      }
      ctx.fillStyle = '#151a26';
      ctx.fillRect(x - 3, y - 3, 7, 7);
      ctx.fillStyle = pk.color;
      ctx.fillRect(x - 2, y - 2, 5, 5);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x - 1, y - 1, 1, 1);
    }
    for (const s of this.enemyShots) drawShot(ctx, s, this.t);
    this.fx.draw(ctx, this.t);

    // 再出撃の光の柱
    if (this.beam > 0) {
      const p = this.player;
      ctx.globalAlpha = this.beam * 1.6;
      ctx.fillStyle = '#c8f8ff';
      const w = Math.round(4 + this.beam * 16);
      ctx.fillRect(Math.round(p.x - w / 2), 0, w, Math.round(p.y));
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(Math.round(p.x - 1), 0, 3, Math.round(p.y));
      ctx.globalAlpha = 1;
    }
    for (const d of this.dmgNums ?? []) {
      ctx.globalAlpha = Math.min(1, d.life * 3);
      drawText(ctx, d.text, d.x, d.y, { align: 'center', color: d.crit ? '#ffd44d' : '#e8ecf5', size: d.crit && d.text.length < 4 ? 2 : 1 });
    }
    ctx.globalAlpha = 1;
    if (this.buffs.aegis > 0) drawBarrier(ctx, { hp: 1, max: 1, flash: 0 }, this.t, '#ffe14d');
    if (this.playing && this.player.alive) drawAim(ctx, this.player, input, this.t);
    if (this.screenFlash > 0) {
      ctx.fillStyle = '#fff4d6';
      ctx.globalAlpha = this.screenFlash;
      ctx.fillRect(-10, -10, VIEW_W + 20, 300);
      ctx.globalAlpha = 1;
    }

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
    // 拠点が危ない：画面の端が赤く脈打つ
    const baseRatio = this.baseHp / this.baseMaxHp;
    if (this.playing && baseRatio < 0.3) {
      ctx.globalAlpha = (0.15 + 0.15 * Math.sin(this.t * 6)) * (1 - baseRatio / 0.3 + 0.4);
      ctx.fillStyle = '#ff2a3a';
      for (let i = 0; i < 6; i++) {
        ctx.globalAlpha *= 0.75;
        ctx.fillRect(0, i * 2, VIEW_W, 2);
        ctx.fillRect(0, 268 - i * 2, VIEW_W, 2);
        ctx.fillRect(i * 2, 0, 2, 270);
        ctx.fillRect(VIEW_W - 2 - i * 2, 0, 2, 270);
      }
      ctx.globalAlpha = 1;
    }
    // ボス接近：上下に黄黒の警告帯が流れる
    if (this.hazard > 0) {
      const a = Math.min(1, this.hazard * 2, (3 - this.hazard) * 4);
      ctx.globalAlpha = a * 0.9;
      for (const y of [52, 92]) {
        ctx.fillStyle = '#151a26';
        ctx.fillRect(0, y, VIEW_W, 8);
        ctx.fillStyle = '#ffb21e';
        const off = Math.floor(this.t * 40) % 16;
        for (let x = -16; x < VIEW_W + 16; x += 16) {
          for (let k = 0; k < 8; k++) ctx.fillRect(x + (y === 92 ? -off : off) + k, y + k, 6, 1);
        }
      }
      ctx.globalAlpha = a * 0.18;
      ctx.fillStyle = '#ff2a3a';
      ctx.fillRect(0, 0, VIEW_W, 270);
      ctx.globalAlpha = 1;
    }
    if (this.bossWarn > 0 && Math.floor(this.bossWarn * 4) % 2 === 0) {
      drawText(ctx, 'WARNING', 240, 68, { align: 'center', size: 3, color: '#ff5a4a' });
    }
    // 大きな文字の告知：横から滑り込んで、少し止まって消える
    for (const b of this.banners ?? []) {
      const k = 1 - b.life / b.max;
      const slide = k < 0.15 ? (1 - k / 0.15) * 200 : 0;
      ctx.globalAlpha = Math.min(1, b.life * 3);
      ctx.fillStyle = '#0b0e17';
      ctx.fillRect(0, 120, VIEW_W, 24);
      ctx.fillStyle = b.color;
      ctx.fillRect(0, 120, VIEW_W, 1);
      ctx.fillRect(0, 143, VIEW_W, 1);
      drawText(ctx, b.text, 240 - slide, 126, { align: 'center', size: 2, color: b.color });
      ctx.globalAlpha = 1;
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
    }
    if (p.alive && p.dodged > 0) drawText(ctx, 'MISS', Math.round(p.x), Math.round(p.y - PLAYER.height - 14), { align: 'center', color: '#a8f0ff' });
    if (!p.alive && this.playing) {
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

/** 武器のレア度ごとの飾り：軌跡と光。コモン=なし → アンコモン=短い軌跡 → レア=長い軌跡 → エピック=光のにじみ
 *  → レジェンダリー=太く長い炎の尾と大きな光 → ユニーク=虹色の長い尾・光の輪・またたく粒 */
function drawRarityTrail(ctx, b, t) {
  const r = b.rarity ?? 0;
  if (r === 0) return;
  const sp = Math.hypot(b.vx, b.vy) || 1;
  const dx = -b.vx / sp, dy = -b.vy / sp;
  const len = [0, 3, 6, 8, 13, 18][r];
  const fat = r >= 4 ? 2 : 1;
  for (let i = 1; i <= len; i++) {
    const k = 1 - i / (len + 1);
    ctx.globalAlpha = k * (r >= 4 ? 0.95 : 0.6);
    if (r === 5) ctx.fillStyle = rainbow(i / len + t * 2 + b.x / 200);
    else if (r === 4) ctx.fillStyle = i < len * 0.35 ? '#fff4d6' : i < len * 0.7 ? '#ffd44d' : '#ff9d2e';
    else ctx.fillStyle = RARITY_GLOW[r];
    const w = i < len / 2 ? fat : 1;
    ctx.fillRect(Math.round(b.x + dx * i - w / 2), Math.round(b.y + dy * i - w / 2), w, w);
  }
  if (r >= 3) {
    // にじむ光（大きさはレア度で増す）
    const g = r === 3 ? 2 : r === 4 ? 3 : 4;
    const pulse = r === 5 ? 0.35 + 0.2 * Math.sin(t * 20 + b.x) : 0.3;
    ctx.globalAlpha = pulse;
    ctx.fillStyle = r === 5 ? rainbow(t * 1.5 + b.x / 120) : RARITY_GLOW[r];
    ctx.fillRect(Math.round(b.x) - g, Math.round(b.y) - g + 1, g * 2 + 1, g * 2 - 1);
    ctx.fillRect(Math.round(b.x) - g + 1, Math.round(b.y) - g, g * 2 - 1, g * 2 + 1);
  }
  ctx.globalAlpha = 1;
}

/** 弾の芯。レジェンダリーは白く大きく、ユニークは虹色に輝く十字 */
function drawRarityCore(ctx, b, t) {
  const r = b.rarity ?? 0;
  if (r < 4) return;
  const x = Math.round(b.x), y = Math.round(b.y);
  ctx.fillStyle = r === 5 ? rainbow(t * 3 + b.x / 80) : '#ffd44d';
  ctx.fillRect(x - 2, y - 1, 5, 3);
  ctx.fillRect(x - 1, y - 2, 3, 5);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x - 1, y - 1, 3, 3);
  if (r === 5 && Math.floor(t * 12 + b.x) % 4 === 0) {
    // ときどき十字にきらめく
    ctx.fillRect(x - 4, y, 9, 1);
    ctx.fillRect(x, y - 4, 1, 9);
  }
}

/** 銃口の光。レア度が高いほど大きく、ユニークは虹色 */
function drawMuzzleFlash(ctx, p, r, t) {
  const m = p.muzzle;
  const x = Math.round(m.x), y = Math.round(m.y);
  const sz = 1 + Math.min(r, 5);
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = r === 5 ? rainbow(t * 4) : r >= 2 ? RARITY_GLOW[r] : '#fff4d6';
  ctx.fillRect(x - sz, y - 1, sz * 2 + 1, 3);
  ctx.fillRect(x - 1, y - sz, 3, sz * 2 + 1);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x - 1, y - 1, 3, 3);
  ctx.globalAlpha = 1;
}

function drawFriendly(ctx, b, t) {
  drawRarityTrail(ctx, b, t);
  drawFriendlyBody(ctx, b, t);
  if (b.kind !== 'grenade' && b.kind !== 'missile' && b.look !== 'flamer') drawRarityCore(ctx, b, t);
}

function drawFriendlyBody(ctx, b, t) {
  const x = Math.round(b.x);
  const y = Math.round(b.y);
  if (b.kind === 'missile') {
    ctx.fillStyle = '#e8ecf5';
    ctx.fillRect(x - 1, y - 1, 3, 2);
    ctx.fillStyle = Math.floor(t * 20) % 2 ? '#ffd44d' : '#ff8a3d';
    ctx.fillRect(x - Math.sign(b.vx || 1) * 2, y - 1, 1, 2);
  } else if (b.kind === 'grenade') {
    const big = b.look === 'mortar' ? 1 : 0;
    ctx.fillStyle = '#151a26';
    ctx.fillRect(x - 2 - big, y - 2 - big, 4 + big * 2, 4 + big * 2);
    ctx.fillStyle = b.look === 'emp' ? '#7fe8ff' : b.look === 'mortar' ? '#ffd44d' : '#3ddc84';
    ctx.fillRect(x - 1, y - 1, 2, 2);
  } else if (b.look === 'rocket') {
    ctx.fillStyle = '#e8ecf5';
    ctx.fillRect(x - 2, y - 1, 5, 3);
    ctx.fillStyle = Math.floor(t * 20) % 2 ? '#ffd44d' : '#ff8a3d';
    ctx.fillRect(x - Math.sign(b.vx || 1) * 4, y, 2, 1);
  } else if (b.look === 'plasma') {
    ctx.fillStyle = '#c8b0ff';
    ctx.fillRect(x - 2, y - 2, 5, 5);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x - 1, y - 1, 3, 3);
  } else if (b.look === 'flamer') {
    const age = 1 - b.life / (b.maxLife ?? 1);
    ctx.fillStyle = age < 0.3 ? '#fff4d6' : age < 0.6 ? '#ffd44d' : '#ff5a2a';
    const sz = 2 + Math.floor(age * 3);
    ctx.fillRect(x - 1, y - 1, sz, sz);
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

function drawBarrier(ctx, b, t, color) {
  // 拠点を覆う半円のドーム。残量が減るほど薄く、受けた瞬間は明るく
  const alpha = 0.25 + 0.5 * (b.hp / b.max) + (b.flash > 0 ? 0.3 : 0);
  ctx.fillStyle = color ?? (b.flash > 0 ? '#e8ffff' : '#7fe8ff');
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
