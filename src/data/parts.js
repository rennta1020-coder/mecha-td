// パーツの種類・レアリティ・ランダム効果（ハクスラ要素）。
// 同じ名前のパーツでも、入手するたびにアイテムレベルとランダム効果が変わる。

/** 装備枠 */
export const SLOTS = [
  { key: 'main', name: '主武器' },
  { key: 'sub', name: '副武器' },
  { key: 'legs', name: '脚部' },
  { key: 'gen', name: 'ジェネレーター' },
  { key: 'mod1', name: 'モジュール1', kind: 'module' },
  { key: 'mod2', name: 'モジュール2', kind: 'module' },
  { key: 'mod3', name: 'モジュール3', kind: 'module', minModules: 3 }, // 機体によって使える
  { key: 'mod4', name: 'モジュール4', kind: 'module', minModules: 4 },
];
export const MODULE_SLOTS = ['mod1', 'mod2', 'mod3', 'mod4'];
export const slotKind = (slotKey) => SLOTS.find((s) => s.key === slotKey)?.kind ?? slotKey;

/** 弾の属性 */
export const ATTRS = {
  kinetic: { name: '実弾', color: '#ffe9a8' },
  energy: { name: 'エネルギー', color: '#7fe8ff' },
  blast: { name: '爆発', color: '#ff9d2e' },
};

/**
 * パーツの元になる型。stats はアイテムレベル1・コモンのときの値。
 * scale に入っている項目だけがアイテムレベルで伸びる。
 */
export const BASES = {
  // ---- 主武器 ----
  mg: {
    kind: 'main', name: 'マシンガン', attr: 'kinetic', weight: 10, look: 'mg',
    stats: { damage: 10, interval: 0.18, speed: 380, range: 460, pellets: 1, spread: 0, pierce: 0 },
    scale: ['damage'], desc: '連射の速い基本の武器',
  },
  laser: {
    kind: 'main', name: 'レーザー', attr: 'energy', weight: 12, look: 'laser',
    stats: { damage: 6, interval: 0.09, speed: 640, range: 400, pellets: 1, spread: 0, pierce: 0 },
    scale: ['damage'], desc: '弾が速く、ほぼ一直線に届く',
  },
  shotgun: {
    kind: 'main', name: 'ショットガン', attr: 'kinetic', weight: 14, look: 'shotgun',
    stats: { damage: 8, interval: 0.55, speed: 340, range: 230, pellets: 5, spread: 0.26, pierce: 0 },
    scale: ['damage'], desc: '近距離で5発に散る。射程が短い',
  },
  railgun: {
    kind: 'main', name: 'レールガン', attr: 'energy', weight: 18, look: 'railgun',
    stats: { damage: 48, interval: 0.95, speed: 900, range: 480, pellets: 1, spread: 0, pierce: 99 },
    scale: ['damage'], desc: '遅いが強力。敵を貫通する',
  },
  // ---- 副武器（射程内に敵がいると自動で使う） ----
  missile: {
    kind: 'sub', name: '追尾ミサイル', attr: 'blast', weight: 8, look: 'missile',
    stats: { damage: 30, cooldown: 3.0, count: 2, splash: 14 }, scale: ['damage'],
    desc: '近くの敵を追いかけて爆発する',
  },
  grenade: {
    kind: 'sub', name: 'グレネード', attr: 'blast', weight: 7, look: 'grenade',
    stats: { damage: 42, cooldown: 2.4, count: 1, splash: 22 }, scale: ['damage'],
    desc: '照準の方へ放物線で投げ、範囲に爆発',
  },
  // ---- 脚部 ----
  legsStd: {
    kind: 'legs', name: '標準脚', weight: 0, look: 'std',
    stats: { speed: 90, jump: 250, capacity: 60, hp: 0 }, scale: ['capacity'], desc: 'バランス型',
  },
  legsLight: {
    kind: 'legs', name: '軽量脚', weight: 0, look: 'light',
    stats: { speed: 115, jump: 285, capacity: 46, hp: -10 }, scale: ['capacity'], desc: '速く高く跳ぶが、積める量が少ない',
  },
  legsHeavy: {
    kind: 'legs', name: '重量脚', weight: 0, look: 'heavy',
    stats: { speed: 74, jump: 215, capacity: 88, hp: 25 }, scale: ['capacity', 'hp'], desc: '遅いが頑丈で、重い武器も積める',
  },
  // ---- ジェネレーター ----
  genStd: {
    kind: 'gen', name: '標準ジェネレーター', weight: 8, look: 'std',
    stats: { boostMax: 100, boostRegen: 32, shield: 40 }, scale: ['shield'], desc: 'バランス型',
  },
  genCap: {
    kind: 'gen', name: '大容量ジェネレーター', weight: 12, look: 'cap',
    stats: { boostMax: 160, boostRegen: 30, shield: 30 }, scale: ['boostMax'], desc: '長くブーストできる',
  },
  genShield: {
    kind: 'gen', name: 'シールド型ジェネレーター', weight: 12, look: 'shield',
    stats: { boostMax: 80, boostRegen: 28, shield: 75 }, scale: ['shield'], desc: 'シールドが厚い',
  },
  // ---- モジュール（ランダム効果だけを持つ） ----
  module: { kind: 'module', name: '拡張モジュール', weight: 3, look: 'module', stats: {}, scale: [], desc: '効果はモジュールごとに違う' },
};

// レアリティ（6段階）。effects は特殊効果の数、named はユニーク専用の名前が付く
export const RARITIES = [
  { key: 'common', name: 'コモン', color: '#e8ecf5', affixes: 0, effects: 0, weight: 55 },
  { key: 'uncommon', name: 'アンコモン', color: '#5ee08a', affixes: 1, effects: 0, weight: 28 },
  { key: 'rare', name: 'レア', color: '#5aa8ff', affixes: 2, effects: 0, weight: 12 },
  { key: 'epic', name: 'エピック', color: '#c27bff', affixes: 3, effects: 0, weight: 4 },
  { key: 'legendary', name: 'レジェンダリー', color: '#ff9d2e', affixes: 3, effects: 1, weight: 0.8 },
  { key: 'unique', name: 'ユニーク', color: '#ffe14d', affixes: 4, effects: 2, weight: 0.2, named: true },
];
export const rarityOf = (key) => RARITIES.find((r) => r.key === key) ?? RARITIES[0];
export const rarityIndex = (key) => Math.max(0, RARITIES.findIndex((r) => r.key === key));

/**
 * ランダム効果。kinds はその効果が付くパーツの種類。値は [最小, 最大]（％の効果は小数）。
 * モジュールにはどの効果も付く。
 */
export const AFFIXES = {
  damage: { label: (v) => `攻撃力 +${pct(v)}`, range: [0.05, 0.15], kinds: ['main', 'sub', 'module'] },
  fireRate: { label: (v) => `連射 +${pct(v)}`, range: [0.05, 0.12], kinds: ['main', 'module'] },
  airDamage: { label: (v) => `対空ダメージ +${pct(v)}`, range: [0.1, 0.25], kinds: ['main', 'sub', 'module'] },
  groundDamage: { label: (v) => `対地ダメージ +${pct(v)}`, range: [0.1, 0.25], kinds: ['main', 'sub', 'module'] },
  crit: { label: (v) => `クリティカル率 +${pct(v)}`, range: [0.03, 0.08], kinds: ['main', 'module'] },
  hp: { label: (v) => `HP +${Math.round(v)}`, range: [10, 30], kinds: ['legs', 'gen', 'module'], flat: true },
  shield: { label: (v) => `シールド +${pct(v)}`, range: [0.1, 0.25], kinds: ['gen', 'module'] },
  shieldRegen: { label: (v) => `シールド回復 +${pct(v)}`, range: [0.15, 0.35], kinds: ['gen', 'module'] },
  moveSpeed: { label: (v) => `移動速度 +${pct(v)}`, range: [0.05, 0.12], kinds: ['legs', 'module'] },
  boost: { label: (v) => `ブースト量 +${pct(v)}`, range: [0.1, 0.25], kinds: ['gen', 'legs', 'module'] },
  subCooldown: { label: (v) => `副武器の再使用 -${pct(v)}`, range: [0.08, 0.18], kinds: ['sub', 'module'] },
  skillCooldown: { label: (v) => `スキルの再使用 -${pct(v)}`, range: [0.08, 0.18], kinds: ['gen', 'module'] },
  turretDamage: { label: (v) => `タレット攻撃力 +${pct(v)}`, range: [0.1, 0.2], kinds: ['module', 'gen'] },
  turretRange: { label: (v) => `タレット射程 +${pct(v)}`, range: [0.08, 0.15], kinds: ['module'] },
  energyGain: { label: (v) => `獲得エネルギー +${pct(v)}`, range: [0.1, 0.2], kinds: ['module'] },
  creditGain: { label: (v) => `獲得クレジット +${pct(v)}`, range: [0.1, 0.25], kinds: ['module'] },
};

/** レジェンダリー以上だけが持つ、戦い方が変わる特殊効果 */
export const SPECIALS = {
  pierce3: { label: '3発ごとに貫通弾', kinds: ['main'] },
  burst: { label: '命中すると小爆発', kinds: ['main'] },
  shieldOnKill: { label: '撃破するとシールド回復', kinds: ['main', 'sub', 'gen', 'module'] },
  doubleSub: { label: '副武器を2回続けて撃つ', kinds: ['sub'] },
  boostShield: { label: 'ブースト中は被ダメージ半減', kinds: ['legs', 'gen'] },
  turretBoost: { label: 'タレット攻撃力 +30%', kinds: ['gen', 'module'] },
  baseGuard: { label: '拠点が受けるダメージ -20%', kinds: ['legs', 'gen', 'module'] },
  quickSkill: { label: 'スキルの再使用 -30%', kinds: ['gen', 'module', 'legs'] },
};

// ユニークに付く名前（頭に付ける）
const EPITHETS = ['轟雷の', '不屈の', '紅蓮の', '蒼穹の', '鋼鉄の', '疾風の', '星砕きの', '夜明けの'];

/** 強化（+1〜+10）。1段ごとに基本性能 +5%、ランダム効果 +3% */
export const UPGRADE = { max: 10, statPer: 0.05, affixPer: 0.03 };

function pct(v) {
  return `${Math.round(v * 100)}%`;
}

let nextId = Date.now() % 1e9;

/**
 * パーツを1つ作る。
 * @param rng () => [0,1) の乱数
 * @param opts { ilvl, baseKey?, kind?, minRarity? }
 */
export function generateItem(rng, { ilvl = 1, baseKey, kind, minRarity = 0, rarityBoost = 0, rarity: fixedRarity } = {}) {
  const pool = Object.keys(BASES).filter((k) => !kind || BASES[k].kind === kind);
  const key = baseKey ?? pool[Math.floor(rng() * pool.length)];
  const base = BASES[key];
  const rarity = fixedRarity ?? rollRarity(rng, minRarity, rarityBoost);
  const r = RARITIES[rarity];
  const affixPool = Object.keys(AFFIXES).filter((a) => AFFIXES[a].kinds.includes(base.kind));
  const affixes = {};
  const count = base.kind === 'module' ? Math.max(1, r.affixes) : r.affixes;
  for (let i = 0; i < count && affixPool.length; i++) {
    const a = affixPool.splice(Math.floor(rng() * affixPool.length), 1)[0];
    const [lo, hi] = AFFIXES[a].range;
    const lvl = 1 + (ilvl - 1) * 0.04; // 高レベルほど少し強い効果
    affixes[a] = round((lo + (hi - lo) * rng()) * lvl);
  }
  const effects = [];
  const sp = Object.keys(SPECIALS).filter((k) => SPECIALS[k].kinds.includes(base.kind));
  for (let i = 0; i < r.effects && sp.length; i++) effects.push(sp.splice(Math.floor(rng() * sp.length), 1)[0]);
  const item = { id: `p${nextId++}`, base: key, rarity: r.key, ilvl, affixes, effects, up: 0 };
  if (r.named) item.epithet = EPITHETS[Math.floor(rng() * EPITHETS.length)];
  return item;
}

function rollRarity(rng, min, boost) {
  const ws = RARITIES.map((r, i) => (i < min ? 0 : r.weight * (i >= 2 ? 1 + boost : 1)));
  let x = rng() * ws.reduce((a, b) => a + b, 0);
  for (let i = 0; i < ws.length; i++) {
    if ((x -= ws.at(i)) < 0) return i;
  }
  return 0;
}

function round(v) {
  return Math.round(v * 1000) / 1000;
}

/** アイテムレベル・レアリティ・強化値を反映した基本性能 */
export function itemStats(item) {
  const base = BASES[item.base];
  const mul = (1 + 0.06 * (item.ilvl - 1)) * (1 + 0.04 * rarityIndex(item.rarity)) * (1 + UPGRADE.statPer * (item.up ?? 0));
  const out = { ...base.stats };
  for (const k of base.scale) out[k] = round(out[k] * mul);
  return out;
}

/** 古いセーブのパーツを今の形にそろえる */
export function normalizeItem(it) {
  if (!it.effects) it.effects = it.unique ? [it.unique] : [];
  delete it.unique;
  it.up ??= 0;
  return it;
}

/** 表示用：名前・説明の行 */
export function describeItem(item) {
  const base = BASES[item.base];
  const st = itemStats(item);
  const lines = [];
  if (base.kind === 'main') {
    const dps = (st.damage * st.pellets) / st.interval;
    lines.push(`${ATTRS[base.attr].name}・威力 ${Math.round(st.damage)}${st.pellets > 1 ? `×${st.pellets}` : ''}・毎秒 ${Math.round(dps)}`);
  } else if (base.kind === 'sub') {
    lines.push(`${ATTRS[base.attr].name}・威力 ${Math.round(st.damage)}${st.count > 1 ? `×${st.count}` : ''}・${st.cooldown}秒ごと`);
  } else if (base.kind === 'legs') {
    lines.push(`速さ ${st.speed}・ジャンプ ${st.jump}・積載 ${Math.round(st.capacity)}${st.hp ? `・HP ${st.hp > 0 ? '+' : ''}${Math.round(st.hp)}` : ''}`);
  } else if (base.kind === 'gen') {
    lines.push(`ブースト ${Math.round(st.boostMax)}・シールド ${Math.round(st.shield)}`);
  }
  for (const a of Object.keys(item.affixes)) lines.push(AFFIXES[a].label(affixValue(item, a)));
  for (const e of item.effects ?? []) lines.push(`★ ${SPECIALS[e].label}`);
  const name = `${item.epithet ?? ''}${base.name}${item.up ? ` +${item.up}` : ''}`;
  return { name, kind: base.kind, weight: base.weight, desc: base.desc, lines, rarity: rarityOf(item.rarity) };
}

/** 強化値を反映したランダム効果の値 */
export function affixValue(item, key) {
  return round(item.affixes[key] * (1 + UPGRADE.affixPer * (item.up ?? 0)));
}

// ---------- 経済（分解・強化・ショップ） ----------
const DISMANTLE_BASE = [2, 5, 12, 30, 70, 150]; // レアリティごとの素材
const UPGRADE_BASE = [3, 6, 12, 24, 45, 70];
const PRICE_BASE = [80, 160, 350, 800, 1800, 4000]; // クレジット

/** 分解して得られる素材 */
export function dismantleValue(item) {
  return Math.round(DISMANTLE_BASE[rarityIndex(item.rarity)] * (1 + 0.1 * item.ilvl) * (1 + 0.3 * (item.up ?? 0)));
}

/** 次の強化に必要な素材（最大なら null） */
export function upgradeCost(item) {
  const up = item.up ?? 0;
  if (up >= UPGRADE.max) return null;
  return Math.round(UPGRADE_BASE[rarityIndex(item.rarity)] * (up + 1) * (1 + 0.05 * item.ilvl));
}

export function shopPrice(item) {
  return Math.round((PRICE_BASE[rarityIndex(item.rarity)] * (1 + 0.08 * item.ilvl)) / 10) * 10;
}

/** ショップの品ぞろえ（ユニークは並ばない） */
export function generateShop(rng, level, count = 6) {
  const out = [];
  for (let i = 0; i < count; i++) {
    let it;
    do it = generateItem(rng, { ilvl: Math.max(1, level + Math.floor(rng() * 3) - 1), rarityBoost: 0.5 });
    while (it.rarity === 'unique');
    out.push(it);
  }
  return out;
}

/** 初期装備 */
export function starterLoadout() {
  const mk = (base) => ({ id: `start-${base}`, base, rarity: 'common', ilvl: 1, affixes: {}, effects: [], up: 0 });
  const items = [mk('mg'), mk('legsStd'), mk('genStd')];
  return {
    items,
    equipped: { main: items[0].id, sub: null, legs: items[1].id, gen: items[2].id, mod1: null, mod2: null, mod3: null, mod4: null },
  };
}
