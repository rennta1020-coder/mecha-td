// 装備から自機の性能を計算する
import { PLAYER } from '../config.js';
import { BASES, itemStats } from '../data/parts.js';

/**
 * @param items  所持パーツの配列
 * @param equipped  { main, sub, legs, gen, mod1, mod2 } → パーツの id
 */
export function computeLoadout(items, equipped) {
  const byId = new Map(items.map((i) => [i.id, i]));
  const eq = {};
  for (const [slot, id] of Object.entries(equipped)) eq[slot] = id ? byId.get(id) ?? null : null;

  // ランダム効果の合計
  const aff = {};
  const uniques = new Set();
  for (const item of Object.values(eq)) {
    if (!item) continue;
    for (const [k, v] of Object.entries(item.affixes)) aff[k] = (aff[k] ?? 0) + v;
    if (item.unique) uniques.add(item.unique);
  }
  const a = (k) => aff[k] ?? 0;

  const legs = eq.legs ? itemStats(eq.legs) : BASES.legsStd.stats;
  const gen = eq.gen ? itemStats(eq.gen) : BASES.genStd.stats;
  let weight = 0;
  for (const item of Object.values(eq)) if (item) weight += BASES[item.base].weight;
  const capacity = legs.capacity;
  const over = Math.max(0, weight - capacity);
  const heavyMul = over > 0 ? Math.max(0.55, 1 - (over / capacity) * 1.5) : 1;

  const mainItem = eq.main;
  const main = mainItem
    ? { ...itemStats(mainItem), attr: BASES[mainItem.base].attr, look: BASES[mainItem.base].look }
    : { ...BASES.mg.stats, attr: 'kinetic', look: 'mg' };
  main.interval /= 1 + a('fireRate');

  const sub = eq.sub ? { ...itemStats(eq.sub), attr: BASES[eq.sub.base].attr, look: BASES[eq.sub.base].look } : null;
  if (sub) sub.cooldown *= Math.max(0.4, 1 - a('subCooldown'));

  return {
    maxHp: PLAYER.maxHp + (legs.hp ?? 0) + a('hp'),
    maxShield: gen.shield * (1 + a('shield')),
    shieldRegenMul: 1 + a('shieldRegen'),
    speed: legs.speed * (1 + a('moveSpeed')) * heavyMul,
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
    turretMods: { turretDmg: 1 + a('turretDamage'), turretRange: 1 + a('turretRange') },
    energyGain: 1 + a('energyGain'),
    uniques,
    look: {
      main: main.look,
      sub: sub?.look ?? null,
      legs: eq.legs ? BASES[eq.legs.base].look : 'std',
      gen: eq.gen ? BASES[eq.gen.base].look : 'std',
    },
  };
}
