// セーブデータ（ブラウザ内に保存）。PC と iPhone は別々のデータになる。
import { starterLoadout, normalizeItem, generateShop } from './data/parts.js';

const KEY = 'mecha-td-save-v1';
const VERSION = 2;
export const INVENTORY_LIMIT = 120;

export function defaultSave() {
  const { items, equipped } = starterLoadout();
  return {
    version: VERSION,
    items,
    equipped,
    credits: 0, // クレジット：ショップで使う
    materials: 0, // 素材：分解で得て、強化に使う
    cores: 0, // コア結晶：機体の解放に使う
    frame: 'std',
    frames: ['std'], // 解放済みの機体
    shop: null,
    research: {}, // 研究ツリーの段階
    run: null, // 進行中のラン（マップ画面で保存される）
    lastThreat: 1,
    stats: { runs: 0, wins: 0, bestWave: 0, threatCleared: 0 },
  };
}

export function loadSave() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return withShop(defaultSave());
    const data = JSON.parse(raw);
    if (!Array.isArray(data?.items)) return withShop(defaultSave());
    // 古い版のセーブを今の形にそろえる
    const save = { ...defaultSave(), ...data, version: VERSION };
    save.items.forEach(normalizeItem);
    save.equipped = { ...defaultSave().equipped, ...data.equipped };
    save.stats = { ...defaultSave().stats, ...data.stats };
    return withShop(save);
  } catch {
    return withShop(defaultSave());
  }
}

export function writeSave(save) {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
    return true;
  } catch {
    return false; // 保存できない環境（プライベートブラウズ等）でも遊べるようにする
  }
}

export function resetSave(save) {
  const fresh = withShop(defaultSave());
  for (const k of Object.keys(save)) delete save[k];
  Object.assign(save, fresh);
}

/** ショップのレベル：勝った回数と到達ウェーブで上がる */
export function shopLevel(save) {
  return 1 + Math.min(14, save.stats.wins * 2 + Math.floor(save.stats.bestWave / 2));
}

export function refreshShop(save) {
  save.shop = { items: generateShop(Math.random, shopLevel(save)) };
}

function withShop(save) {
  if (!save.shop?.items) refreshShop(save);
  save.shop.items.forEach(normalizeItem);
  return save;
}

/** 入手したパーツを加える。上限を超えたら、装備していない低レアの古いものから手放す */
export function addItems(save, newItems) {
  save.items.push(...newItems);
  const equippedIds = new Set(Object.values(save.equipped).filter(Boolean));
  const order = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'unique'];
  while (save.items.length > INVENTORY_LIMIT) {
    let worst = -1;
    save.items.forEach((it, i) => {
      if (equippedIds.has(it.id)) return;
      if (worst < 0 || order.indexOf(it.rarity) < order.indexOf(save.items[worst].rarity)) worst = i;
    });
    if (worst < 0) break;
    save.items.splice(worst, 1);
  }
}
