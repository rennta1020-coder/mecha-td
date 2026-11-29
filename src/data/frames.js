// 機体（フレーム）と固有スキル。コア結晶で解放する
export const FRAMES = {
  std: {
    name: '汎用型', cost: 0, hpMul: 1, speedMul: 1, capacity: 0, modules: 2, skill: 'repair',
    desc: '初期機体。すべてが平均的',
    palette: { B: '#3f7fe0', L: '#9cc8ff', D: '#24467f' },
  },
  light: {
    name: '軽量型', cost: 2, hpMul: 0.85, speedMul: 1.15, capacity: -6, modules: 2, skill: 'dash',
    desc: '速いが打たれ弱い。積める量も少なめ',
    palette: { B: '#25a8bf', L: '#a8f0ff', D: '#156478' },
  },
  heavy: {
    name: '重装型', cost: 3, hpMul: 1.3, speedMul: 0.9, capacity: 20, modules: 3, skill: 'salvo',
    desc: '遅いがHPと積載量が大きい。モジュール3つ',
    palette: { B: '#4f9150', L: '#a8dca0', D: '#2b5a32' },
  },
  artillery: {
    name: '砲撃型', cost: 4, hpMul: 1, speedMul: 0.95, capacity: 10, modules: 4, skill: 'beam',
    desc: '強力なチャージ砲を持つ。モジュール4つ',
    palette: { B: '#7a5ad0', L: '#c8b0ff', D: '#43307a' },
  },
};

export const SKILLS = {
  repair: { name: '緊急修理', cooldown: 35, desc: '拠点のHPを20回復し、自機のシールドを満タンにする' },
  dash: { name: 'ダッシュ', cooldown: 6, desc: '一瞬無敵になって前へ突進し、触れた敵にダメージ' },
  salvo: { name: '全弾発射', cooldown: 24, desc: '画面内の敵へ追尾ミサイルを10発' },
  beam: { name: 'チャージ砲', cooldown: 14, desc: '照準の方向へ、敵を貫く太いビームを撃つ' },
};
