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
  // ---- 主武器（mode: gun = 弾を撃つ / melee = 近接） ----
  mg: {
    kind: 'main', name: 'マシンガン', attr: 'kinetic', weight: 10, look: 'mg',
    stats: { damage: 10, interval: 0.18, speed: 380, range: 460, pellets: 1, spread: 0, pierce: 0 },
    scale: ['damage'], desc: '連射の速い基本の武器',
    names: ['ヴァルキリー', 'ストームブリンガー', 'ハウリングファング'], uniqueName: 'ゲイルフォース',
  },
  rifle: {
    kind: 'main', name: 'アサルトライフル', attr: 'kinetic', weight: 12, look: 'rifle',
    stats: { damage: 13, interval: 0.55, speed: 440, range: 470, pellets: 1, spread: 0, pierce: 0, burst: 3, burstGap: 0.07 },
    scale: ['damage'], desc: '3発ずつ素早く撃つ',
    names: ['レギオン', 'ブラックハウンド', 'アイアンクロス'], uniqueName: 'エクスキューショナー',
  },
  gatling: {
    kind: 'main', name: 'ガトリング', attr: 'kinetic', weight: 20, look: 'gatling',
    stats: { damage: 6, interval: 0.065, speed: 400, range: 380, pellets: 1, spread: 0.07, pierce: 0 },
    scale: ['damage'], desc: '弾幕を張る。重く、少しばらつく',
    names: ['ヘルストーム', 'タイフーン', 'ベルセルク'], uniqueName: 'アポカリプス',
  },
  shotgun: {
    kind: 'main', name: 'ショットガン', attr: 'kinetic', weight: 14, look: 'shotgun',
    stats: { damage: 8, interval: 0.55, speed: 340, range: 230, pellets: 5, spread: 0.26, pierce: 0 },
    scale: ['damage'], desc: '近距離で5発に散る。射程が短い',
    names: ['ケルベロス', 'デッドリーローズ', 'ブレイクスルー'], uniqueName: 'ラストオーダー',
  },
  sniper: {
    kind: 'main', name: 'スナイパーライフル', attr: 'kinetic', weight: 14, look: 'sniper',
    stats: { damage: 75, interval: 1.3, speed: 1000, range: 520, pellets: 1, spread: 0, pierce: 1 },
    scale: ['damage'], desc: '一撃が重い。1体貫通する',
    names: ['ホークアイ', 'サイレントムーン', 'ロングボウ'], uniqueName: 'ウィリアム・テル',
  },
  laser: {
    kind: 'main', name: 'レーザー', attr: 'energy', weight: 12, look: 'laser',
    stats: { damage: 6, interval: 0.09, speed: 640, range: 400, pellets: 1, spread: 0, pierce: 0 },
    scale: ['damage'], desc: '弾が速く、ほぼ一直線に届く',
    names: ['アルテミス', 'スターライト', 'ルミナス'], uniqueName: 'ソル・インヴィクタス',
  },
  pulse: {
    kind: 'main', name: 'パルスライフル', attr: 'energy', weight: 12, look: 'pulse',
    stats: { damage: 13, interval: 0.3, speed: 520, range: 420, pellets: 2, spread: 0.05, pierce: 0 },
    scale: ['damage'], desc: '2発並べて撃つエネルギー銃',
    names: ['パルサー', 'オーロラ', 'ネビュラ'], uniqueName: 'スーパーノヴァ',
  },
  railgun: {
    kind: 'main', name: 'レールガン', attr: 'energy', weight: 18, look: 'railgun',
    stats: { damage: 48, interval: 0.95, speed: 900, range: 480, pellets: 1, spread: 0, pierce: 99 },
    scale: ['damage'], desc: '遅いが強力。敵を貫通する',
    names: ['グングニル', 'ライトニングボルト', 'トールハンマー'], uniqueName: 'ブリューナク',
  },
  plasma: {
    kind: 'main', name: 'プラズマキャノン', attr: 'energy', weight: 16, look: 'plasma',
    stats: { damage: 32, interval: 0.85, speed: 260, range: 380, pellets: 1, spread: 0, pierce: 0, splash: 16 },
    scale: ['damage'], desc: '遅い光弾が当たると爆ぜる',
    names: ['プロミネンス', 'イフリート', 'フレア'], uniqueName: 'ヘリオス',
  },
  rocket: {
    kind: 'main', name: 'ロケットランチャー', attr: 'blast', weight: 18, look: 'rocket',
    stats: { damage: 45, interval: 1.1, speed: 230, range: 440, pellets: 1, spread: 0, pierce: 0, splash: 22 },
    scale: ['damage'], desc: '爆発で周りの敵もまとめて倒す',
    names: ['ハルバード', 'メテオフォール', 'ドラグーン'], uniqueName: 'カタストロフ',
  },
  flamer: {
    kind: 'main', name: '火炎放射器', attr: 'blast', weight: 12, look: 'flamer',
    stats: { damage: 4, interval: 0.05, speed: 220, range: 120, pellets: 1, spread: 0.25, pierce: 2 },
    scale: ['damage'], desc: '射程は短いが、炎が敵を貫いて焼く',
    names: ['サラマンダー', 'インフェルノ', 'ブレイズ'], uniqueName: 'ムスペルヘイム',
  },
  blade: {
    kind: 'main', name: 'ビームブレード', attr: 'energy', weight: 6, look: 'blade', melee: true,
    stats: { damage: 40, interval: 0.35, range: 46 },
    scale: ['damage'], desc: '近接武器。前方の敵をまとめて斬る',
    names: ['ムラマサ', 'クサナギ', 'アロンダイト'], uniqueName: 'エクスカリバー',
  },
  pile: {
    kind: 'main', name: 'パイルバンカー', attr: 'kinetic', weight: 12, look: 'pile', melee: true,
    stats: { damage: 150, interval: 1.0, range: 36, armorPierce: true },
    scale: ['damage'], desc: '近接武器。装甲を無視する一撃',
    names: ['ジャガーノート', 'タイタンフィスト', 'ガイアブレイカー'], uniqueName: 'アトラス',
  },
  // ---- 副武器（射程内に敵がいると自動で使う） ----
  missile: {
    kind: 'sub', name: '追尾ミサイル', attr: 'blast', weight: 8, look: 'missile', mode: 'missile',
    stats: { damage: 30, cooldown: 3.0, count: 2, splash: 14 }, scale: ['damage'],
    desc: '近くの敵を追いかけて爆発する',
    names: ['スウォーム', 'ホーネット', 'ファルコン'], uniqueName: 'ワルキューレ',
  },
  micro: {
    kind: 'sub', name: 'マイクロミサイル', attr: 'blast', weight: 9, look: 'missile', mode: 'missile',
    stats: { damage: 12, cooldown: 3.5, count: 6, splash: 8 }, scale: ['damage'],
    desc: '小型ミサイルを6発ばらまく',
    names: ['スターダスト', 'レインメーカー', 'ミラージュ'], uniqueName: 'ミリオンフェザー',
  },
  grenade: {
    kind: 'sub', name: 'グレネード', attr: 'blast', weight: 7, look: 'grenade', mode: 'lob',
    stats: { damage: 42, cooldown: 2.4, count: 1, splash: 22 }, scale: ['damage'],
    desc: '照準の方へ放物線で投げ、範囲に爆発',
    names: ['ペイロード', 'ボムバード', 'クラスター'], uniqueName: 'ノヴァバースト',
  },
  mortar: {
    kind: 'sub', name: '迫撃砲', attr: 'blast', weight: 12, look: 'mortar', mode: 'lob',
    stats: { damage: 85, cooldown: 4.2, count: 1, splash: 32 }, scale: ['damage'],
    desc: '照準の位置に大きな砲弾を落とす',
    names: ['アースクエイク', 'フォートレス', 'バスティオン'], uniqueName: 'ギガントマキア',
  },
  emp: {
    kind: 'sub', name: 'EMPグレネード', attr: 'energy', weight: 6, look: 'emp', mode: 'lob',
    stats: { damage: 15, cooldown: 6, count: 1, splash: 42, slow: 3 }, scale: ['damage', 'slow'],
    desc: '範囲の敵の動きと攻撃を3秒間遅くする',
    names: ['テンペスト', 'スパークル', 'ヴォルテクス'], uniqueName: 'ゼウス',
  },
  drone: {
    kind: 'sub', name: '支援ドローン', attr: 'energy', weight: 8, look: 'drone', mode: 'drone',
    stats: { damage: 8, cooldown: 0.5, count: 2 }, scale: ['damage'],
    desc: '2機のドローンが自機の周りで自動射撃',
    names: ['ファミリア', 'ガーディアン', 'ツインバード'], uniqueName: 'セラフィム',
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
  legsHover: {
    kind: 'legs', name: 'ホバー脚', weight: 0, look: 'hover',
    stats: { speed: 108, jump: 210, capacity: 56, hp: 0, hover: 1 }, scale: ['capacity'], desc: '滑るように動き、落ちるのがゆっくり',
  },
  legsReverse: {
    kind: 'legs', name: '逆関節脚', weight: 0, look: 'reverse',
    stats: { speed: 96, jump: 330, capacity: 52, hp: 0 }, scale: ['capacity'], desc: 'とても高く跳べる',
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
  genPower: {
    kind: 'gen', name: '高出力ジェネレーター', weight: 14, look: 'power',
    stats: { boostMax: 90, boostRegen: 30, shield: 35, skillCd: 0.2 }, scale: ['shield'], desc: 'スキルの再使用が20%早い',
  },
  genCool: {
    kind: 'gen', name: '冷却ジェネレーター', weight: 9, look: 'cool',
    stats: { boostMax: 110, boostRegen: 58, shield: 30 }, scale: ['boostRegen'], desc: 'ブーストの回復がとても速い',
  },
  // ---- モジュール（ランダム効果だけを持つ） ----
  module: { kind: 'module', name: '拡張モジュール', weight: 3, look: 'module', stats: {}, scale: [], desc: '効果はモジュールごとに違う' },
};

// 武器以外のレジェンダリー・ユニークの名前（種類ごと）
const KIND_NAMES = {
  legs: { names: ['ヘルメス', 'スレイプニル', 'ペガサス', 'グリフォン', '金剛'], uniqueName: 'オリンポス' },
  gen: { names: ['リアクター・ゼロ', 'ブレイブハート', 'アトム', 'ヘリオス・コア'], uniqueName: 'エターナル・エンジン' },
  module: { names: ['オラクル', 'アカシック', 'ミネルヴァ'], uniqueName: 'パンドラ' },
};

/** レジェンダリー以上に付けるコードネーム */
export function codenameFor(baseKey, rarityKey, rng = Math.random) {
  const base = BASES[baseKey];
  const src = base.names ? base : KIND_NAMES[base.kind];
  if (!src) return null;
  if (rarityKey === 'unique') return src.uniqueName;
  if (rarityKey === 'legendary') return src.names[Math.floor(rng() * src.names.length)];
  return null;
}

// レアリティ（6段階）。effects は特殊効果の数。レジェンダリー以上はコードネーム付き
export const RARITIES = [
  { key: 'common', name: 'コモン', color: '#e8ecf5', affixes: 0, effects: 0, weight: 55 },
  { key: 'uncommon', name: 'アンコモン', color: '#5ee08a', affixes: 1, effects: 0, weight: 28 },
  { key: 'rare', name: 'レア', color: '#5aa8ff', affixes: 2, effects: 0, weight: 12 },
  { key: 'epic', name: 'エピック', color: '#c27bff', affixes: 3, effects: 0, weight: 4 },
  { key: 'legendary', name: 'レジェンダリー', color: '#ff9d2e', affixes: 3, effects: 1, weight: 0.8 },
  { key: 'unique', name: 'ユニーク', color: '#ffe14d', affixes: 4, effects: 2, weight: 0.2 },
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
  const code = codenameFor(key, r.key, rng);
  if (code) item.codename = code;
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

/** 主武器の1秒あたりのダメージの目安 */
export function weaponDps(st) {
  return (st.damage * (st.pellets ?? 1) * (st.burst ?? 1)) / st.interval;
}

/** 古いセーブのパーツを今の形にそろえる */
export function normalizeItem(it) {
  if (!it.effects) it.effects = it.unique ? [it.unique] : [];
  delete it.unique;
  delete it.epithet;
  it.up ??= 0;
  if (!it.codename && rarityIndex(it.rarity) >= 4) it.codename = codenameFor(it.base, it.rarity);
  return it;
}

/** 表示用：名前・説明の行 */
export function describeItem(item) {
  const base = BASES[item.base];
  const st = itemStats(item);
  const lines = [];
  if (base.kind === 'main') {
    lines.push(`${ATTRS[base.attr].name}${base.melee ? '・近接' : ''}・威力 ${Math.round(st.damage)}${(st.pellets ?? 1) > 1 ? `×${st.pellets}` : ''}${st.burst ? `×${st.burst}連射` : ''}・毎秒 ${Math.round(weaponDps(st))}`);
  } else if (base.kind === 'sub') {
    const every = base.mode === 'drone' ? `${st.count}機・${st.cooldown}秒ごとに射撃` : `${st.cooldown}秒ごと`;
    lines.push(`${ATTRS[base.attr].name}・威力 ${Math.round(st.damage)}${st.count > 1 && base.mode !== 'drone' ? `×${st.count}` : ''}・${every}`);
  } else if (base.kind === 'legs') {
    lines.push(`速さ ${st.speed}・ジャンプ ${st.jump}・積載 ${Math.round(st.capacity)}${st.hp ? `・HP ${st.hp > 0 ? '+' : ''}${Math.round(st.hp)}` : ''}`);
  } else if (base.kind === 'gen') {
    lines.push(`ブースト ${Math.round(st.boostMax)}・シールド ${Math.round(st.shield)}`);
  }
  for (const a of Object.keys(item.affixes)) lines.push(AFFIXES[a].label(affixValue(item, a)));
  for (const e of item.effects ?? []) lines.push(`★ ${SPECIALS[e].label}`);
  const name = `${item.codename ? `《${item.codename}》` : base.name}${item.up ? ` +${item.up}` : ''}`;
  return { name, typeName: base.name, coded: !!item.codename, kind: base.kind, weight: base.weight, desc: base.desc, lines, rarity: rarityOf(item.rarity) };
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
