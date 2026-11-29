// ステージ1のウェーブ構成。
// 各グループは「ウェーブ開始から at 秒後」に始まり、interval 秒ごとに1体ずつ出る。
// hpMul はそのウェーブの敵の耐久力の倍率（ボスには掛からない）。

export const STAGE1 = {
  name: 'STAGE 1',
  waves: [
    // 1：地上だけ
    { groups: [{ type: 'walker', count: 5, interval: 2.2 }] },
    // 2：空の敵が初登場
    {
      groups: [
        { type: 'walker', count: 5, interval: 2.0 },
        { type: 'scout', count: 4, interval: 1.2, at: 3 },
      ],
    },
    // 3：シールドボット（ジャンプして上から撃つ）
    {
      groups: [
        { type: 'walker', count: 6, interval: 1.6 },
        { type: 'shieldbot', count: 2, interval: 4, at: 2 },
        { type: 'scout', count: 4, interval: 0.8, at: 8 },
      ],
    },
    // 4：戦闘機が自機を狙う／自爆ロボ
    {
      groups: [
        { type: 'fighter', count: 2, interval: 5 },
        { type: 'walker', count: 7, interval: 1.4, at: 1 },
        { type: 'kamikaze', count: 3, interval: 1.6, at: 6 },
      ],
    },
    // 5：輸送機と爆撃機
    {
      hpMul: 1.1,
      groups: [
        { type: 'transport', count: 2, interval: 7 },
        { type: 'bomber', count: 1, at: 4 },
        { type: 'walker', count: 6, interval: 1.3, at: 1 },
        { type: 'scout', count: 6, interval: 0.6, at: 9 },
      ],
    },
    // 6：重戦車
    {
      hpMul: 1.15,
      groups: [
        { type: 'tank', count: 1 },
        { type: 'shieldbot', count: 3, interval: 2.5, at: 2 },
        { type: 'fighter', count: 2, interval: 5, at: 4 },
        { type: 'kamikaze', count: 4, interval: 1.0, at: 10 },
      ],
    },
    // 7：総力戦
    {
      hpMul: 1.2,
      groups: [
        { type: 'walker', count: 8, interval: 1.0 },
        { type: 'bomber', count: 2, interval: 9, at: 2 },
        { type: 'tank', count: 1, at: 3 },
        { type: 'scout', count: 6, interval: 0.6, at: 8 },
        { type: 'fighter', count: 2, interval: 4, at: 10 },
      ],
    },
    // 8：ボス「多脚要塞」
    {
      groups: [
        { type: 'boss', count: 1 },
        { type: 'walker', count: 6, interval: 2.5, at: 6 },
        { type: 'kamikaze', count: 4, interval: 3, at: 14 },
        { type: 'fighter', count: 2, interval: 10, at: 20 },
      ],
    },
  ],
};
