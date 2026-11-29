// マップの「イベント」マス。選択肢の effect は run.js が解釈する
export const EVENTS = [
  {
    title: '放棄された補給庫',
    text: '戦場の外れに、手つかずの補給庫が残っている。',
    choices: [
      { label: 'エネルギーを積み込む', desc: 'エネルギー +120', effect: { energy: 120 } },
      { label: '部品をあさる', desc: 'レア以上のパーツを1つ入手', effect: { part: 2 } },
    ],
  },
  {
    title: '故障した友軍機',
    text: '味方の機体が動けなくなっている。拠点の資材を分ければ修理できそうだ。',
    choices: [
      { label: '修理を手伝う', desc: '拠点HP -15、コア結晶 +1', effect: { baseHp: -15, cores: 1 } },
      { label: '先を急ぐ', desc: '何も起きない', effect: {} },
    ],
  },
  {
    title: '謎の信号',
    text: '暗号化された通信を拾った。敵の作戦データかもしれない。',
    choices: [
      { label: '解読する', desc: '強化カードを1枚選ぶ', effect: { card: true } },
      { label: '発信源を叩く', desc: 'クレジット +250、拠点HP -10', effect: { credits: 250, baseHp: -10 } },
    ],
  },
  {
    title: '闇の技術者',
    text: '怪しい技術者が、タレットの改造を持ちかけてきた。',
    choices: [
      { label: '頼む（200クレジット）', desc: 'タレットを1基ずつ無料で強化（最大まで）', effect: { credits: -200, upgradeAll: true }, needCredits: 200 },
      { label: '断る', desc: '何も起きない', effect: {} },
    ],
  },
  {
    title: '野戦病院',
    text: '仮設の整備拠点を見つけた。',
    choices: [
      { label: '拠点を直す', desc: '拠点HP +30', effect: { baseHp: 30 } },
      { label: '機体を調整する', desc: '強化カードを1枚選ぶ', effect: { card: true } },
    ],
  },
];
