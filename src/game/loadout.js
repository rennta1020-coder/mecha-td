// 装備から自機の性能を計算する
import { PLAYER } from '../config.js';
import { BASES, itemStats, affixValue, MODULE_SLOTS } from '../data/parts.js';
import { FRAMES, SKILLS } from '../data/frames.js';

/**
 * @param items  所持パーツの配列
 * @param equipped  { main, sub, legs, gen, mod1〜mod4 } → パーツの id
 * @param frameKey  機体（frames.js）
 */
export function computeLoadout(items, equipped, frameKey = 'std') {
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
    for (const e of item.effects ?? []) uniques.add(e);
  }
  const a = (k) => aff[k] ?? 0;

  const legs = eq.legs ? itemStats(eq.legs) : BASES.legsStd.stats;
  const gen = eq.gen ? itemStats(eq.gen) : BASES.genStd.stats;
  let weight = 0;
  for (const item of Object.values(eq)) if (item) weight += BASES[item.base].weight;
  const capacity = legs.capacity + frame.capacity;
  const over = Math.max(0, weight - capacity);
  const heavyMul = over > 0 ? Math.max(0.55, 1 - (over / capacity) * 1.5) : 1;

  const mainItem = eq.main;
  const main = mainItem
    ? { ...itemStats(mainItem), attr: BASES[mainItem.base].attr, look: BASES[mainItem.base].look }
    : { ...BASES.mg.stats, attr: 'kinetic', look: 'mg' };
  main.interval /= 1 + a('fireRate');

  const sub = eq.sub ? { ...itemStats(eq.sub), attr: BASES[eq.sub.base].attr, look: BASES[eq.sub.base].look } : null;
  if (sub) sub.cooldown *= Math.max(0.4, 1 - a('subCooldown'));

  const skill = SKILLS[frame.skill];
  const skillCdMul = Math.max(0.4, (1 - a('skillCooldown')) * (uniques.has('quickSkill') ? 0.7 : 1));
  return {
    frame: frameKey,
    skill: { key: frame.skill, ...skill, cooldown: skill.cooldown * skillCdMul },
    maxHp: Math.round((PLAYER.maxHp + (legs.hp ?? 0) + a('hp')) * frame.hpMul),
    maxShield: gen.shield * (1 + a('shield')),
    shieldRegenMul: 1 + a('shieldRegen'),
    speed: legs.speed * (1 + a('moveSpeed')) * heavyMul * frame.speedMul,
    jump: legs.jump * (over > 0 ? Math.sqrt(heavyMul) : 1),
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
    turretMods: { turretDmg: 1 + a('turretDamage') + (uniques.has('turretBoost') ? 0.3 : 0), turretRange: 1 + a('turretRange') },
    energyGain: 1 + a('energyGain'),
    creditGain: 1 + a('creditGain'),
    baseDamageMul: uniques.has('baseGuard') ? 0.8 : 1,
    uniques,
    look: {
      main: main.look,
      sub: sub?.look ?? null,
      legs: eq.legs ? BASES[eq.legs.base].look : 'std',
      gen: eq.gen ? BASES[eq.gen.base].look : 'std',
    },
  };
}
