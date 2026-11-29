// 機体（フレーム）と固有スキル。コア結晶で解放する。
// rarity はパーツと同じ6段階の色分け。レジェンダリー以上は名前付きで、解放には脅威レベルの突破が必要
export const FRAMES = {
  std: {
    name: '汎用型', rarity: 'common', cost: 0, hpMul: 1, speedMul: 1, capacity: 0, modules: 2, skill: 'repair',
    desc: '初期機体。すべてが平均的',
    palette: { B: '#3f7fe0', L: '#9cc8ff', D: '#24467f' },
  },
  light: {
    name: '軽量型', rarity: 'common', cost: 2, hpMul: 0.85, speedMul: 1.15, capacity: -6, modules: 2, skill: 'dash',
    desc: '速いが打たれ弱い。積める量も少なめ',
    palette: { B: '#25a8bf', L: '#a8f0ff', D: '#156478' },
  },
  heavy: {
    name: '重装型', rarity: 'uncommon', cost: 3, hpMul: 1.3, speedMul: 0.9, capacity: 20, modules: 3, skill: 'salvo',
    desc: '遅いがHPと積載量が大きい',
    palette: { B: '#4f9150', L: '#a8dca0', D: '#2b5a32' },
  },
  assault: {
    name: '強襲型', rarity: 'uncommon', cost: 3, hpMul: 1.1, speedMul: 1.05, capacity: 6, modules: 2, skill: 'overdrive',
    desc: '前に出て戦う。連射を一気に上げられる',
    palette: { B: '#c0603a', L: '#ffb08a', D: '#6e2f1a' },
  },
  sniper: {
    name: '狙撃型', rarity: 'rare', cost: 4, hpMul: 0.9, speedMul: 1, capacity: 4, modules: 3, skill: 'focus',
    desc: '急所を狙い撃つ。クリティカルに強い',
    palette: { B: '#5f6f8a', L: '#c8d4e8', D: '#323b4d' },
  },
  support: {
    name: '支援型', rarity: 'rare', cost: 4, hpMul: 1, speedMul: 1, capacity: 8, modules: 3, skill: 'command',
    desc: 'タレットと拠点を支える指揮官機',
    palette: { B: '#3aa37a', L: '#a0f0c8', D: '#1d5a40' },
  },
  artillery: {
    name: '砲撃型', rarity: 'rare', cost: 4, hpMul: 1, speedMul: 0.95, capacity: 10, modules: 4, skill: 'beam',
    desc: '強力なチャージ砲を持つ',
    palette: { B: '#7a5ad0', L: '#c8b0ff', D: '#43307a' },
  },
  aerial: {
    name: '飛行型', rarity: 'epic', cost: 6, hpMul: 0.9, speedMul: 1.1, capacity: 0, modules: 3, skill: 'flight',
    desc: '空中戦が得意。しばらく飛び続けられる',
    palette: { B: '#d0d8f0', L: '#ffffff', D: '#7d88a8' },
  },
  archangel: {
    name: 'アークエンジェル', rarity: 'legendary', cost: 9, req: 2, hpMul: 1, speedMul: 1.2, capacity: 10, modules: 3, skill: 'seraph',
    desc: '白銀の熾天使。光の翼で戦場を舞う',
    palette: { B: '#f0f0ff', L: '#ffffff', D: '#c8a640', Y: '#7fe8ff' },
  },
  behemoth: {
    name: 'ベヒモス', rarity: 'legendary', cost: 9, req: 2, hpMul: 1.6, speedMul: 0.85, capacity: 32, modules: 3, skill: 'quake',
    desc: '大地を揺るがす重戦機',
    palette: { B: '#7a4a2a', L: '#c89060', D: '#3e2414', Y: '#ff5a4a' },
  },
  ragnarok: {
    name: 'ラグナロク', rarity: 'unique', cost: 14, req: 4, hpMul: 1.15, speedMul: 1, capacity: 20, modules: 4, skill: 'judgement',
    desc: '終焉を告げる漆黒の決戦兵器',
    palette: { B: '#2a2a38', L: '#ffd44d', D: '#121218', Y: '#ff3a3a' },
  },
  aegis: {
    name: 'イージス・ゼロ', rarity: 'unique', cost: 14, req: 4, hpMul: 1.35, speedMul: 0.95, capacity: 18, modules: 4, skill: 'aegis',
    desc: 'あらゆる攻撃から拠点を守る守護神',
    palette: { B: '#e8f4ff', L: '#ffffff', D: '#3a7fb0', Y: '#7fe8ff' },
  },
};

export const SKILLS = {
  repair: { name: '緊急修理', cooldown: 35, desc: '拠点のHPを20回復し、自機のシールドを満タンにする' },
  dash: { name: 'ダッシュ', cooldown: 6, desc: '一瞬無敵になって前へ突進し、触れた敵にダメージ' },
  salvo: { name: '全弾発射', cooldown: 24, desc: '画面内の敵へ追尾ミサイルを10発' },
  overdrive: { name: 'オーバードライブ', cooldown: 20, desc: '6秒間、主武器の連射が2倍' },
  focus: { name: '精密射撃', cooldown: 18, desc: '8秒間、クリティカル率 +50%' },
  command: { name: '戦術指揮', cooldown: 25, desc: '10秒間タレットの威力 +60%、拠点HPを10回復' },
  beam: { name: 'チャージ砲', cooldown: 14, desc: '照準の方向へ、敵を貫く太いビームを撃つ' },
  flight: { name: '飛翔', cooldown: 16, desc: '8秒間、ブーストを使い放題で空中を速く飛べる' },
  seraph: { name: 'セラフィック・レイ', cooldown: 16, desc: '照準の方向へ扇状に5本の光線を放つ' },
  quake: { name: 'アースシェイカー', cooldown: 22, desc: '地上の敵すべてに大ダメージを与え、5秒間動きを遅くする' },
  judgement: { name: '終焉の砲火', cooldown: 40, desc: '画面内のすべての敵に大ダメージ。敵の弾も消し去る' },
  aegis: { name: '絶対防壁', cooldown: 35, desc: '8秒間、拠点が一切ダメージを受けない。自機のシールドも全快' },
};
