// 研究ツリー（永続強化）。コア結晶で進める。levels は各段階の費用
export const RESEARCH = {
  baseHp: { name: '拠点装甲', desc: '拠点の最大HP +15', levels: [1, 2, 3] },
  startEnergy: { name: '初期エネルギー', desc: '出撃時のエネルギー +40', levels: [1, 1, 2] },
  respawn: { name: '高速再起動', desc: '自機の再出撃までの時間 -2秒', levels: [1, 2] },
  credits: { name: '戦利品の査定', desc: '獲得クレジット +20%', levels: [1, 2] },
  drops: { name: '回収ドローン', desc: 'パーツのドロップ率 +25%', levels: [2, 3] },
  turretStart: { name: '先行配備', desc: '出撃時に対地機銃が1基設置済み', levels: [2] },
  repair: { name: '整備班', desc: '修理工場での回復量 +50%', levels: [2] },
  cards: { name: '作戦立案', desc: '強化カードの選択肢 +1（4枚から選ぶ）', levels: [3] },
  turretTypes: { name: 'タレット開発', desc: '新しいタレットを解放（1段目 ミサイル砲台 → 2段目 レーザー砲 → 3段目 EMPタワー）', levels: [2, 3, 4] },
  turretLevel: { name: 'タレット改良', desc: 'タレットの強化上限 +1（Lv3 → 最大 Lv10）', levels: [1, 1, 2, 2, 3, 3, 4] },
};

export const researchLevel = (save, key) => save.research?.[key] ?? 0;

/** 研究の効果をまとめる */
export function researchBonuses(save) {
  const L = (k) => researchLevel(save, k);
  return {
    baseHp: 15 * L('baseHp'),
    startEnergy: 40 * L('startEnergy'),
    respawnCut: 2 * L('respawn'),
    creditMul: 1 + 0.2 * L('credits'),
    dropMul: 1 + 0.25 * L('drops'),
    turretStart: L('turretStart') > 0,
    repairMul: 1 + 0.5 * L('repair'),
    cardChoices: 3 + L('cards'),
    turretMaxLevel: 3 + L('turretLevel'),
    turretTypes: L('turretTypes'),
  };
}
