// 操作方法の表（タイトル画面と「操作方法」パネルで共通）

const PC = [
  ['移動', ['A', 'D'], '（← → でも可）'],
  ['照準', ['マウス'], ''],
  ['射撃', ['自動'], '射程内に敵がいると撃つ'],
  ['ジャンプ', ['Space'], '（W でも可）長押しで高く'],
  ['ブースト', ['Shift'], '押している間、空中を移動'],
  ['固有スキル', ['Q', '右クリック'], '右上に SKILL READY で再使用OK'],
  ['一時停止', ['Esc'], ''],
];

const TOUCH = [
  ['移動', ['左下のパッド'], ''],
  ['照準', ['画面をタップ'], 'ドラッグで向きを変える'],
  ['射撃', ['自動'], '射程内に敵がいると撃つ'],
  ['ジャンプ', ['JUMP'], '長押しで高く'],
  ['ブースト', ['BOOST'], '押している間、空中を移動'],
  ['固有スキル', ['SKILL'], 'ボタンが黄色になったら再使用OK'],
  ['一時停止', ['右上の Ⅱ'], ''],
];

// 戦闘の流れのヒント（操作方法パネルの下に出す）
const TIPS = [
  'ウェーブの合間の準備時間に、下のスロットを押してタレットを設置・強化できる（エネルギーを使う）',
  '「すぐ開始」で準備時間を飛ばせる',
  '拠点（左の建物）の HP が 0 になると負け。敵を左端まで通さないように',
  '固有スキルは機体ごとに違う。ガレージの「機体」で確認できる',
];

/** 操作の表。touch: スマホ用か。compact: タイトル画面用（ヒントなし） */
export function controlsTable(touch, { tips = false } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'controls';
  const grid = document.createElement('dl');
  grid.className = 'controls-grid';
  for (const [name, keys, note] of touch ? TOUCH : PC) {
    const dt = document.createElement('dt');
    dt.textContent = name;
    const dd = document.createElement('dd');
    keys.forEach((k, i) => {
      if (i) dd.append(' / ');
      const kbd = document.createElement('kbd');
      kbd.textContent = k;
      if (name === '固有スキル') kbd.className = 'skill';
      dd.append(kbd);
    });
    if (note) {
      const s = document.createElement('small');
      s.textContent = note;
      dd.append(s);
    }
    grid.append(dt, dd);
  }
  wrap.append(grid);
  if (tips) {
    const ul = document.createElement('ul');
    ul.className = 'controls-tips';
    for (const t of TIPS) {
      const li = document.createElement('li');
      li.textContent = t;
      ul.append(li);
    }
    wrap.append(ul);
  }
  return wrap;
}
