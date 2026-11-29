// ステージ1のウェーブ構成。
// 各ウェーブは「出現グループ」の並び。グループ内の敵は interval 秒おきに1体ずつ出る。
// delay はそのグループが始まるまでの待ち時間（前のグループの最後の出現から）。

export const STAGE1 = {
  name: 'STAGE 1',
  waves: [
    { groups: [{ type: 'walker', count: 5, interval: 2.2 }] },
    { groups: [{ type: 'walker', count: 7, interval: 1.8 }] },
    {
      groups: [
        { type: 'walker', count: 5, interval: 1.5 },
        { type: 'walker', count: 5, interval: 0.7, delay: 3 },
      ],
    },
    { hpMul: 1.25, groups: [{ type: 'walker', count: 12, interval: 1.2 }] },
    {
      hpMul: 1.4,
      groups: [
        { type: 'walker', count: 8, interval: 1.0 },
        { type: 'walker', count: 8, interval: 0.5, delay: 4 },
      ],
    },
    {
      hpMul: 1.5,
      groups: [
        { type: 'walker', count: 10, interval: 0.9 },
        { type: 'walker', count: 10, interval: 0.45, delay: 4 },
      ],
    },
  ],
};
