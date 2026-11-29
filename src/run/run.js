// ラン（1回の出撃）：分岐マップ、ノードごとの戦闘の自動生成、持ち越す状態
import { BASE, TURRET } from '../config.js';
import { researchBonuses } from '../data/research.js';

export const NODE_KINDS = {
  battle: { name: '戦闘', icon: '⚔', color: '#e8ecf5' },
  elite: { name: 'エリート戦', icon: '☠', color: '#ff9d2e' },
  shop: { name: '闇市', icon: '¥', color: '#ffd44d' },
  repair: { name: '修理工場', icon: '✚', color: '#5ee08a' },
  event: { name: 'イベント', icon: '?', color: '#c27bff' },
  boss: { name: 'ボス', icon: '★', color: '#ff5a4a' },
};

export const MAX_THREAT = 10;
const LAYERS = 7; // 最初の戦闘 → 選択5層 → ボス

/** 脅威レベルによる強さの倍率 */
export function threatMods(threat) {
  const t = threat - 1;
  return { hp: 1 + 0.3 * t, damage: 1 + 0.15 * t, ilvl: 2 * t, credits: 1 + 0.25 * t, rarityBoost: 0.3 * t };
}

/** 新しいランを始める */
export function newRun(save, threat, rng = Math.random) {
  const rb = researchBonuses(save);
  const baseMaxHp = BASE.maxHp + rb.baseHp;
  return {
    threat,
    map: generateMap(rng),
    pos: null, // 今いるノードの id（null = 出発前）
    visited: [],
    baseMaxHp,
    baseHp: baseMaxHp,
    energy: TURRET.startEnergy + rb.startEnergy,
    turrets: [rb.turretStart ? { type: 'gun', level: 1, spent: TURRET.types.gun.cost } : null, null, null],
    cards: [],
    loot: [],
    creditsEarned: 0,
    cores: 0,
    kills: 0,
    time: 0,
    nodesCleared: 0,
  };
}

function generateMap(rng) {
  const layers = [];
  let id = 0;
  for (let L = 0; L < LAYERS; L++) {
    const count = L === 0 || L === LAYERS - 1 ? 1 : 2 + Math.floor(rng() * 2);
    const nodes = [];
    for (let i = 0; i < count; i++) {
      let kind;
      if (L === 0) kind = 'battle';
      else if (L === LAYERS - 1) kind = 'boss';
      else kind = pickKind(rng, L);
      nodes.push({ id: id++, layer: L, index: i, kind, next: [] });
    }
    layers.push(nodes);
  }
  // つなぐ：各ノードは次の層の近い位置の1〜2個へ。次の層のノードには必ず入り口がある
  for (let L = 0; L < LAYERS - 1; L++) {
    const cur = layers[L];
    const nxt = layers[L + 1];
    for (const n of cur) {
      const pos = cur.length === 1 ? (nxt.length - 1) / 2 : (n.index / (cur.length - 1)) * (nxt.length - 1);
      const a = Math.floor(pos);
      const b = Math.ceil(pos);
      n.next = [...new Set([a, b, rng() < 0.35 ? Math.min(nxt.length - 1, b + 1) : a])].map((i) => nxt[i].id);
    }
    for (const m of nxt) {
      if (!cur.some((n) => n.next.includes(m.id))) {
        const nearest = cur.reduce((p, n) => (Math.abs(n.index / Math.max(1, cur.length - 1) - m.index / Math.max(1, nxt.length - 1)) < Math.abs(p.index / Math.max(1, cur.length - 1) - m.index / Math.max(1, nxt.length - 1)) ? n : p));
        nearest.next.push(m.id);
      }
    }
  }
  // 同じ層に同じ種類ばかり並ばないよう、戦闘を最低1つは入れる
  for (let L = 1; L < LAYERS - 1; L++) {
    if (!layers[L].some((n) => n.kind === 'battle' || n.kind === 'elite')) layers[L][0].kind = 'battle';
  }
  return layers;
}

function pickKind(rng, layer) {
  const table = [
    ['battle', 42],
    ['elite', layer >= 2 ? 16 : 6],
    ['shop', 14],
    ['repair', layer >= 3 ? 16 : 8],
    ['event', 16],
  ];
  let x = rng() * table.reduce((a, [, w]) => a + w, 0);
  for (const [k, w] of table) if ((x -= w) < 0) return k;
  return 'battle';
}

export function findNode(run, id) {
  for (const layer of run.map) for (const n of layer) if (n.id === id) return n;
  return null;
}

/** 次に進めるノード */
export function nextNodes(run) {
  if (run.pos === null) return run.map[0];
  return findNode(run, run.pos).next.map((id) => findNode(run, id));
}

// ---------- 戦闘ノードの中身を作る ----------
const COST = { walker: 1, scout: 0.8, kamikaze: 1.2, shieldbot: 2.5, fighter: 3, transport: 4, bomber: 4, tank: 6 };
const INTERVAL = { walker: 1.4, scout: 0.7, kamikaze: 1.1, shieldbot: 2.4, fighter: 4, transport: 7, bomber: 7, tank: 9 };
const UNLOCK = [
  ['walker', 'scout'],
  ['kamikaze', 'shieldbot'],
  ['fighter', 'transport'],
  ['bomber', 'tank'],
];

/** ノードの戦闘（ウェーブ構成）を作る。depth はマップの層（0〜6） */
export function makeStage(kind, depth, rng = Math.random) {
  const pool = UNLOCK.slice(0, Math.min(UNLOCK.length, 1 + Math.ceil(depth / 1.5))).flat();
  const waves = [];
  const waveCount = 3;
  for (let w = 0; w < waveCount; w++) {
    const isBossWave = kind === 'boss' && w === waveCount - 1;
    let budget = isBossWave ? 6 + depth * 2.5 : 12 + depth * 6 + w * 5 + (kind === 'elite' ? 5 : 0);
    const counts = {};
    while (budget > 0.5) {
      const type = pool[Math.floor(rng() * pool.length)];
      if (COST[type] > budget + 0.5) {
        budget -= 0.5;
        continue;
      }
      counts[type] = (counts[type] ?? 0) + 1;
      budget -= COST[type];
    }
    const groups = Object.entries(counts).map(([type, count]) => ({
      type, count, interval: INTERVAL[type] * (0.8 + rng() * 0.4), at: Math.round(rng() * 6 * 10) / 10,
    }));
    if (kind === 'elite' || (kind === 'boss' && w === 1)) {
      // エリート個体：強いが、パーツを落としやすい
      const types = pool.filter((t) => t !== 'scout');
      groups.push({ type: types[Math.floor(rng() * types.length)], count: 1 + (w > 0 ? 1 : 0), interval: 6, at: 3 + w, elite: true });
    }
    if (isBossWave) groups.unshift({ type: 'boss', count: 1, at: 0 });
    waves.push({ hpMul: 1 + depth * 0.12, groups });
  }
  return { name: `NODE ${depth + 1}`, waves };
}
