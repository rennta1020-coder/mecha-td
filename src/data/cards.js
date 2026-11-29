// 強化カード（ラン中だけ有効）。戦闘ノードを突破するたびに3枚から1枚選ぶ。
// mods は装備のランダム効果と同じ名前の補正に足し込まれる。tag が同じカードを3枚集めるとシナジーが発動
export const CARDS = {
  rapid: { name: '連射強化', tag: 'fire', rarity: 'common', desc: '連射 +20%', mods: { fireRate: 0.2 } },
  power: { name: '威力強化', tag: 'fire', rarity: 'common', desc: '攻撃力 +20%', mods: { damage: 0.2 } },
  weak: { name: 'ウィークポイント', tag: 'fire', rarity: 'common', desc: 'クリティカル率 +12%', mods: { crit: 0.12 } },
  antiAir: { name: '対空照準', tag: 'fire', rarity: 'common', desc: '対空ダメージ +30%', mods: { airDamage: 0.3 } },
  antiGround: { name: '対地照準', tag: 'fire', rarity: 'common', desc: '対地ダメージ +30%', mods: { groundDamage: 0.3 } },
  split: { name: '弾分裂', tag: 'fire', rarity: 'rare', desc: '主武器の弾が1発増える', extra: { pellets: 1 } },
  pierce: { name: '貫通弾', tag: 'fire', rarity: 'rare', desc: '主武器の弾が敵を1体貫通', extra: { pierce: 1 } },
  burst: { name: '炸裂弾', tag: 'fire', rarity: 'epic', desc: '命中すると小爆発', specials: ['burst'] },
  overcharge: { name: 'オーバーチャージ', tag: 'fire', rarity: 'epic', desc: '攻撃力 +40%、シールド -30%', mods: { damage: 0.4, shield: -0.3 } },
  turret: { name: 'タレット過給', tag: 'guard', rarity: 'common', desc: 'タレット攻撃力 +30%', mods: { turretDamage: 0.3 } },
  turretRange: { name: '射程延長', tag: 'guard', rarity: 'common', desc: 'タレット射程 +20%', mods: { turretRange: 0.2 } },
  energy: { name: 'エネルギー効率', tag: 'guard', rarity: 'common', desc: '獲得エネルギー +40%', mods: { energyGain: 0.4 } },
  fortify: { name: '拠点補強', tag: 'guard', rarity: 'common', desc: '拠点の最大HP +20、そのぶん回復', run: { baseMaxHp: 20 } },
  lastStand: { name: '最後の砦', tag: 'guard', rarity: 'epic', desc: '拠点HPが半分を切ると攻撃力 +40%', specials: ['lastStand'] },
  shield: { name: 'シールド増幅', tag: 'move', rarity: 'common', desc: 'シールド +40%', mods: { shield: 0.4 } },
  agile: { name: '高機動', tag: 'move', rarity: 'common', desc: '移動速度 +15%、ブースト量 +30%', mods: { moveSpeed: 0.15, boost: 0.3 } },
  loader: { name: '副武器ローダー', tag: 'move', rarity: 'rare', desc: '副武器の再使用 -25%', mods: { subCooldown: 0.25 } },
  skill: { name: 'スキル加速', tag: 'move', rarity: 'rare', desc: 'スキルの再使用 -25%', mods: { skillCooldown: 0.25 } },
  vamp: { name: 'リチャージ', tag: 'move', rarity: 'rare', desc: '撃破するとシールド回復', specials: ['shieldOnKill'] },
  wingman: { name: '僚機ドローン', tag: 'move', rarity: 'rare', desc: '支援ドローンが1機ついてくる', extra: { drones: 1 } },
};

export const CARD_RARITY = {
  common: { name: 'コモン', color: '#e8ecf5', weight: 60 },
  rare: { name: 'レア', color: '#5aa8ff', weight: 30 },
  epic: { name: 'エピック', color: '#c27bff', weight: 10 },
};

export const TAGS = {
  fire: { name: '火力', color: '#ff8a5c', synergy: '攻撃力 +15%', mods: { damage: 0.15 } },
  guard: { name: '防衛', color: '#5aa8ff', synergy: 'タレット攻撃力 +25%・拠点の被ダメージ -10%', mods: { turretDamage: 0.25 }, baseGuard: 0.1 },
  move: { name: '機動', color: '#5ee08a', synergy: '移動速度 +10%・シールド回復 +50%', mods: { moveSpeed: 0.1, shieldRegen: 0.5 } },
};

/** カードの候補を n 枚引く（重複なし）。elite はレア以上が出やすい */
export function drawCards(rng, n, { elite = false } = {}) {
  const pool = Object.keys(CARDS);
  const out = [];
  while (out.length < n && pool.length) {
    const ws = pool.map((k) => CARD_RARITY[CARDS[k].rarity].weight * (elite && CARDS[k].rarity !== 'common' ? 2.5 : 1));
    let x = rng() * ws.reduce((a, b) => a + b, 0);
    let i = 0;
    while ((x -= ws.at(i)) >= 0 && i < ws.length - 1) i++;
    out.push(pool.splice(i, 1)[0]);
  }
  return out;
}

/** 選んだカードをまとめて、装備計算に渡す補正にする（シナジー込み） */
export function cardBonuses(cardKeys) {
  const mods = {};
  const specials = new Set();
  const extra = { pellets: 0, pierce: 0, drones: 0 };
  let baseGuard = 0;
  const add = (m) => {
    for (const [k, v] of Object.entries(m ?? {})) mods[k] = (mods[k] ?? 0) + v;
  };
  const tagCount = {};
  for (const key of cardKeys) {
    const c = CARDS[key];
    add(c.mods);
    for (const s of c.specials ?? []) specials.add(s);
    for (const [k, v] of Object.entries(c.extra ?? {})) extra[k] += v;
    tagCount[c.tag] = (tagCount[c.tag] ?? 0) + 1;
  }
  const synergies = Object.keys(TAGS).filter((t) => (tagCount[t] ?? 0) >= 3);
  for (const t of synergies) {
    add(TAGS[t].mods);
    baseGuard += TAGS[t].baseGuard ?? 0;
  }
  return { mods, specials, extra, baseGuard, synergies, tagCount };
}
