// セーブデータ（ブラウザ内に保存）。PC と iPhone は別々のデータになる。
import { starterLoadout } from './data/parts.js';

const KEY = 'mecha-td-save-v1';
export const INVENTORY_LIMIT = 80;

export function defaultSave() {
  const { items, equipped } = starterLoadout();
  return { version: 1, items, equipped, credits: 0, stats: { runs: 0, wins: 0 } };
}

export function loadSave() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultSave();
    const data = JSON.parse(raw);
    if (data?.version !== 1 || !Array.isArray(data.items)) return defaultSave();
    return { ...defaultSave(), ...data };
  } catch {
    return defaultSave();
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

/** 入手したパーツを加える。上限を超えたら、装備していない低レアの古いものから手放す */
export function addItems(save, newItems) {
  save.items.push(...newItems);
  const equippedIds = new Set(Object.values(save.equipped).filter(Boolean));
  const order = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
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
