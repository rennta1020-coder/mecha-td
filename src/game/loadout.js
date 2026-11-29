// 装備から自機の性能を計算する
import { PLAYER } from '../config.js';
import { BASES, itemStats, affixValue, implicitValues, MODULE_SLOTS, rarityIndex } from '../data/parts.js';
import { FRAMES, SKILLS } from '../data/frames.js';

/**
 * @param items  所持パーツの配列
 * @param equipped  { main, sub, legs, gen, mod1〜mod4 } → パーツの id
 * @param frameKey  機体（frames.js）
 */
/**
 * @param bonus  強化カードと研究の補正 { mods, specials, extra: { pellets, pierce, drones }, baseGuard, respawnCut }
 */
export function computeLoadout(items, equipped, frameKey = 'std', bonus = {}) {
  const frame = FRAMES[frameKey] ?? FRAMES.std;
  const byId = new Map(items.map((i) => [i.id, i]));
  const eq = {};
  for (const [slot, id] of Object.entries(equipped)) {
    // 機体のモジュール枠を超えた分は使わない
    const mi = MODULE_SLOTS.indexOf(slot);
    if (mi >= frame.modules) continue;
    eq[slot] = id ? byId.get(id) ?? null : null;
  }

  // ランダム効果の合計
  const aff = {};
  const uniques = new Set();
  for (const item of Object.values(eq)) {
    if (!item) continue;
    for (const k of Object.keys(item.affixes)) aff[k] = (aff[k] ?? 0) + affixValue(item, k);
    for (const [k, v] of Object.entries(implicitValues(item))) aff[k] = (aff[k] ?? 0) + v;
    for (const e of item.effects ?? []) uniques.add(e);
  }
  for (const [k, v] of Object.entries(bonus.mods ?? {})) aff[k] = (aff[k] ?? 0) + v;
  for (const sp of bonus.specials ?? []) uniques.add(sp);
  const extra = { pellets: 0, pierce: 0, drones: 0, ...bonus.extra };
  const a = (k) => aff[k] ?? 0;

  const legs = eq.legs ? itemStats(eq.legs) : BASES.legsStd.stats;
  const gen = eq.gen ? itemStats(eq.gen) : BASES.genStd.stats;
  let weight = 0;
  for (const item of Object.values(eq)) if (item) weight += BASES[item.base].weight;
  const capacity = legs.capacity + frame.capacity;
  const over = Math.max(0, weight - capacity);
  const heavyMul = over > 0 ? Math.max(0.55, 1 - (over / capacity) * 1.5) : 1;

  const mainItem = eq.main;
  const mainBase = mainItem ? BASES[mainItem.base] : BASES.mg;
  const main = { ...(mainItem ? itemStats(mainItem) : BASES.mg.stats), attr: mainBase.attr, look: mainBase.look, melee: !!mainBase.melee };
  main.interval /= 1 + a('fireRate');
  if (main.melee) {
    main.damage *= 1 + a('meleeDamage');
    main.range *= 1 + a('range') / 2; // 近接は射程の効果が半分
  } else {
    main.range *= 1 + a('range');
  }
  const blastMul = uniques.has('bigBlast') ? 1.5 : 1;
  if (main.splash) main.splash *= (1 + a('splashRadius')) * blastMul;
  if (!main.melee) {
    main.pellets = (main.pellets ?? 1) + extra.pellets;
    main.pierce = (main.pierce ?? 0) + extra.pierce;
  }

  const sub = eq.sub ? { ...itemStats(eq.sub), attr: BASES[eq.sub.base].attr, look: BASES[eq.sub.base].look, mode: BASES[eq.sub.base].mode } : null;
  if (sub && sub.mode !== 'drone') sub.cooldown *= Math.max(0.4, 1 - a('subCooldown'));
  if (sub) {
    sub.damage *= 1 + a('subDamage');
    if (sub.splash) sub.splash *= (1 + a('splashRadius')) * blastMul;
  }
  const drones = (sub?.mode === 'drone' ? sub.count : 0) + extra.drones;

  const skill = SKILLS[frame.skill];
  const skillCdMul = Math.max(0.35, (1 - a('skillCooldown') - (gen.skillCd ?? 0)) * (uniques.has('quickSkill') ? 0.7 : 1));
  return {
    frame: frameKey,
    skill: { key: frame.skill, ...skill, cooldown: skill.cooldown * skillCdMul },
    maxHp: Math.round((PLAYER.maxHp + (legs.hp ?? 0) + a('hp')) * frame.hpMul),
    maxShield: Math.max(5, gen.shield * (1 + a('shield'))),
    shieldRegenMul: 1 + a('shieldRegen'),
    speed: legs.speed * (1 + a('moveSpeed')) * heavyMul * frame.speedMul,
    jump: legs.jump * (1 + a('jump')) * (over > 0 ? Math.sqrt(heavyMul) : 1),
    boostMax: gen.boostMax * (1 + a('boost')),
    boostRegen: gen.boostRegen,
    weight,
    capacity,
    overweight: over > 0,
    main,
    sub,
    dmgMul: 1 + a('damage'),
    airMul: 1 + a('airDamage'),
    groundMul: 1 + a('groundDamage'),
    crit: a('crit'),
    turretMods: {
      turretDmg: 1 + a('turretDamage') + (uniques.has('turretBoost') ? 0.3 : 0),
      turretRange: 1 + a('turretRange'),
      turretRate: 1 + a('turretFireRate'),
      barrierMul: 1 + a('barrierHp'),
      healMul: 1 + a('repairPower'),
    },
    energyGain: 1 + a('energyGain'),
    creditGain: 1 + a('creditGain'),
    baseDamageMul: (uniques.has('baseGuard') ? 0.8 : 1) * (1 - (bonus.baseGuard ?? 0)) * Math.max(0.5, 1 - a('baseArmor')),
    critDamage: 1.5 + a('critDamage'),
    executeLow: a('executeLow'),
    eliteDamage: a('eliteDamage'),
    armor: a('armor'),
    dodge: Math.min(0.4, a('dodge')),
    regen: a('regen'),
    dropRate: 1 + a('dropRate'),
    startEnergy: Math.round(a('startEnergy')),
    drones,
    hover: !!legs.hover,
    respawnCut: (bonus.respawnCut ?? 0) + a('respawn'),
    uniques,
    // 武器の見た目の豪華さ（レア度 0〜5）
    mainRarity: mainItem ? rarityIndex(mainItem.rarity) : 0,
    subRarity: eq.sub ? rarityIndex(eq.sub.rarity) : 0,
    look: {
      main: main.look,
      sub: sub?.look ?? null,
      legs: eq.legs ? BASES[eq.legs.base].look : 'std',
      gen: eq.gen ? BASES[eq.gen.base].look : 'std',
    },
  };
}
