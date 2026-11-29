// パーツの種類・レアリティ・ランダム効果（ハクスラ要素）。
// 同じ名前のパーツでも、入手するたびにアイテムレベルとランダム効果が変わる。

/** 装備枠 */
export const SLOTS = [
  { key: 'main', name: '主武器' },
  { key: 'sub', name: '副武器' },
  { key: 'legs', name: '脚部' },
  { key: 'gen', name: 'ジェネレーター' },
  { key: 'mod1', name: 'モジュール1', kind: 'module' },
  { key: 'mod2', name: 'モジュール2', kind: 'module' },
  { key: 'mod3', name: 'モジュール3', kind: 'module', minModules: 3 }, // 機体によって使える
  { key: 'mod4', name: 'モジュール4', kind: 'module', minModules: 4 },
];
export const MODULE_SLOTS = ['mod1', 'mod2', 'mod3', 'mod4'];
export const slotKind = (slotKey) => SLOTS.find((s) => s.key === slotKey)?.kind ?? slotKey;

/** 弾の属性 */
export const ATTRS = {
  kinetic: { name: '実弾', color: '#ffe9a8' },
  energy: { name: 'エネルギー', color: '#7fe8ff' },
  blast: { name: '爆発', color: '#ff9d2e' },
};

/**
 * パーツの元になる型。stats はアイテムレベル1・コモンのときの値。
 * scale に入っている項目だけがアイテムレベルで伸びる。
 */
export const BASES = {
  // ---- 主武器（mode: gun = 弾を撃つ / melee = 近接） ----
  mg: {
    kind: 'main', name: 'マシンガン', attr: 'kinetic', weight: 10, look: 'mg',
    stats: { damage: 10, interval: 0.18, speed: 380, range: 460, pellets: 1, spread: 0, pierce: 0 },
    scale: ['damage'], desc: '連射の速い基本の武器',
    names: ['ヴァルキリー', 'ストームブリンガー', 'ハウリングファング'], uniqueName: 'ゲイルフォース',
  },
  rifle: {
    kind: 'main', name: 'アサルトライフル', attr: 'kinetic', weight: 12, look: 'rifle',
    stats: { damage: 13, interval: 0.55, speed: 440, range: 470, pellets: 1, spread: 0, pierce: 0, burst: 3, burstGap: 0.07 },
    scale: ['damage'], desc: '3発ずつ素早く撃つ',
    names: ['レギオン', 'ブラックハウンド', 'アイアンクロス'], uniqueName: 'エクスキューショナー',
  },
  gatling: {
    kind: 'main', name: 'ガトリング', attr: 'kinetic', weight: 20, look: 'gatling',
    stats: { damage: 6, interval: 0.065, speed: 400, range: 380, pellets: 1, spread: 0.07, pierce: 0 },
    scale: ['damage'], desc: '弾幕を張る。重く、少しばらつく',
    names: ['ヘルストーム', 'タイフーン', 'ベルセルク'], uniqueName: 'アポカリプス',
  },
  shotgun: {
    kind: 'main', name: 'ショットガン', attr: 'kinetic', weight: 14, look: 'shotgun',
    stats: { damage: 8, interval: 0.55, speed: 340, range: 230, pellets: 5, spread: 0.26, pierce: 0 },
    scale: ['damage'], desc: '近距離で5発に散る。射程が短い',
    names: ['ケルベロス', 'デッドリーローズ', 'ブレイクスルー'], uniqueName: 'ラストオーダー',
  },
  sniper: {
    kind: 'main', name: 'スナイパーライフル', attr: 'kinetic', weight: 14, look: 'sniper',
    stats: { damage: 75, interval: 1.3, speed: 1000, range: 520, pellets: 1, spread: 0, pierce: 1 },
    scale: ['damage'], desc: '一撃が重い。1体貫通する',
    names: ['ホークアイ', 'サイレントムーン', 'ロングボウ'], uniqueName: 'ウィリアム・テル',
  },
  laser: {
    kind: 'main', name: 'レーザー', attr: 'energy', weight: 12, look: 'laser',
    stats: { damage: 6, interval: 0.09, speed: 640, range: 400, pellets: 1, spread: 0, pierce: 0 },
    scale: ['damage'], desc: '弾が速く、ほぼ一直線に届く',
    names: ['アルテミス', 'スターライト', 'ルミナス'], uniqueName: 'ソル・インヴィクタス',
  },
  pulse: {
    kind: 'main', name: 'パルスライフル', attr: 'energy', weight: 12, look: 'pulse',
    stats: { damage: 13, interval: 0.3, speed: 520, range: 420, pellets: 2, spread: 0.05, pierce: 0 },
    scale: ['damage'], desc: '2発並べて撃つエネルギー銃',
    names: ['パルサー', 'オーロラ', 'ネビュラ'], uniqueName: 'スーパーノヴァ',
  },
  railgun: {
    kind: 'main', name: 'レールガン', attr: 'energy', weight: 18, look: 'railgun',
    stats: { damage: 48, interval: 0.95, speed: 900, range: 480, pellets: 1, spread: 0, pierce: 99 },
    scale: ['damage'], desc: '遅いが強力。敵を貫通する',
    names: ['グングニル', 'ライトニングボルト', 'トールハンマー'], uniqueName: 'ブリューナク',
  },
  plasma: {
    kind: 'main', name: 'プラズマキャノン', attr: 'energy', weight: 16, look: 'plasma',
    stats: { damage: 32, interval: 0.85, speed: 260, range: 380, pellets: 1, spread: 0, pierce: 0, splash: 16 },
    scale: ['damage'], desc: '遅い光弾が当たると爆ぜる',
    names: ['プロミネンス', 'イフリート', 'フレア'], uniqueName: 'ヘリオス',
  },
  rocket: {
    kind: 'main', name: 'ロケットランチャー', attr: 'blast', weight: 18, look: 'rocket',
    stats: { damage: 45, interval: 1.1, speed: 230, range: 440, pellets: 1, spread: 0, pierce: 0, splash: 22 },
    scale: ['damage'], desc: '爆発で周りの敵もまとめて倒す',
    names: ['ハルバード', 'メテオフォール', 'ドラグーン'], uniqueName: 'カタストロフ',
  },
  flamer: {
    kind: 'main', name: '火炎放射器', attr: 'blast', weight: 12, look: 'flamer',
    stats: { damage: 4, interval: 0.05, speed: 220, range: 120, pellets: 1, spread: 0.25, pierce: 2 },
    scale: ['damage'], desc: '射程は短いが、炎が敵を貫いて焼く',
    names: ['サラマンダー', 'インフェルノ', 'ブレイズ'], uniqueName: 'ムスペルヘイム',
  },
  blade: {
    kind: 'main', name: 'ビームブレード', attr: 'energy', weight: 6, look: 'blade', melee: true,
    stats: { damage: 40, interval: 0.35, range: 46 },
    scale: ['damage'], desc: '近接武器。前方の敵をまとめて斬る',
    names: ['ムラマサ', 'クサナギ', 'アロンダイト'], uniqueName: 'エクスカリバー',
  },
  pile: {
    kind: 'main', name: 'パイルバンカー', attr: 'kinetic', weight: 12, look: 'pile', melee: true,
    stats: { damage: 150, interval: 1.0, range: 36, armorPierce: true },
    scale: ['damage'], desc: '近接武器。装甲を無視する一撃',
    names: ['ジャガーノート', 'タイタンフィスト', 'ガイアブレイカー'], uniqueName: 'アトラス',
  },
  // ---- 副武器（射程内に敵がいると自動で使う） ----
  missile: {
    kind: 'sub', name: '追尾ミサイル', attr: 'blast', weight: 8, look: 'missile', mode: 'missile',
    stats: { damage: 30, cooldown: 3.0, count: 2, splash: 14 }, scale: ['damage'],
    desc: '近くの敵を追いかけて爆発する',
    names: ['スウォーム', 'ホーネット', 'ファルコン'], uniqueName: 'ワルキューレ',
  },
  micro: {
    kind: 'sub', name: 'マイクロミサイル', attr: 'blast', weight: 9, look: 'missile', mode: 'missile',
    stats: { damage: 12, cooldown: 3.5, count: 6, splash: 8 }, scale: ['damage'],
    desc: '小型ミサイルを6発ばらまく',
    names: ['スターダスト', 'レインメーカー', 'ミラージュ'], uniqueName: 'ミリオンフェザー',
  },
  grenade: {
    kind: 'sub', name: 'グレネード', attr: 'blast', weight: 7, look: 'grenade', mode: 'lob',
    stats: { damage: 42, cooldown: 2.4, count: 1, splash: 22 }, scale: ['damage'],
    desc: '照準の方へ放物線で投げ、範囲に爆発',
    names: ['ペイロード', 'ボムバード', 'クラスター'], uniqueName: 'ノヴァバースト',
  },
  mortar: {
    kind: 'sub', name: '迫撃砲', attr: 'blast', weight: 12, look: 'mortar', mode: 'lob',
    stats: { damage: 85, cooldown: 4.2, count: 1, splash: 32 }, scale: ['damage'],
    desc: '照準の位置に大きな砲弾を落とす',
    names: ['アースクエイク', 'フォートレス', 'バスティオン'], uniqueName: 'ギガントマキア',
  },
  emp: {
    kind: 'sub', name: 'EMPグレネード', attr: 'energy', weight: 6, look: 'emp', mode: 'lob',
    stats: { damage: 15, cooldown: 6, count: 1, splash: 42, slow: 3 }, scale: ['damage', 'slow'],
    desc: '範囲の敵の動きと攻撃を3秒間遅くする',
    names: ['テンペスト', 'スパークル', 'ヴォルテクス'], uniqueName: 'ゼウス',
  },
  drone: {
    kind: 'sub', name: '支援ドローン', attr: 'energy', weight: 8, look: 'drone', mode: 'drone',
    stats: { damage: 8, cooldown: 0.5, count: 2 }, scale: ['damage'],
    desc: '2機のドローンが自機の周りで自動射撃',
    names: ['ファミリア', 'ガーディアン', 'ツインバード'], uniqueName: 'セラフィム',
  },
  // ---- 脚部 ----
  legsStd: {
    kind: 'legs', name: '標準脚', weight: 0, look: 'std',
    stats: { speed: 90, jump: 250, capacity: 60, hp: 0 }, scale: ['capacity'], desc: 'バランス型',
  },
  legsLight: {
    kind: 'legs', name: '軽量脚', weight: 0, look: 'light',
    stats: { speed: 115, jump: 285, capacity: 46, hp: -10 }, scale: ['capacity'], desc: '速く高く跳ぶが、積める量が少ない',
  },
  legsHeavy: {
    kind: 'legs', name: '重量脚', weight: 0, look: 'heavy',
    stats: { speed: 74, jump: 215, capacity: 88, hp: 25 }, scale: ['capacity', 'hp'], desc: '遅いが頑丈で、重い武器も積める',
  },
  legsHover: {
    kind: 'legs', name: 'ホバー脚', weight: 0, look: 'hover',
    stats: { speed: 108, jump: 210, capacity: 56, hp: 0, hover: 1 }, scale: ['capacity'], desc: '滑るように動き、落ちるのがゆっくり',
  },
  legsReverse: {
    kind: 'legs', name: '逆関節脚', weight: 0, look: 'reverse',
    stats: { speed: 96, jump: 330, capacity: 52, hp: 0 }, scale: ['capacity'], desc: 'とても高く跳べる',
  },
  // ---- ジェネレーター ----
  genStd: {
    kind: 'gen', name: '標準ジェネレーター', weight: 8, look: 'std',
    stats: { boostMax: 100, boostRegen: 32, shield: 40 }, scale: ['shield'], desc: 'バランス型',
  },
  genCap: {
    kind: 'gen', name: '大容量ジェネレーター', weight: 12, look: 'cap',
    stats: { boostMax: 160, boostRegen: 30, shield: 30 }, scale: ['boostMax'], desc: '長くブーストできる',
  },
  genShield: {
    kind: 'gen', name: 'シールド型ジェネレーター', weight: 12, look: 'shield',
    stats: { boostMax: 80, boostRegen: 28, shield: 75 }, scale: ['shield'], desc: 'シールドが厚い',
  },
  genPower: {
    kind: 'gen', name: '高出力ジェネレーター', weight: 14, look: 'power',
    stats: { boostMax: 90, boostRegen: 30, shield: 35, skillCd: 0.2 }, scale: ['shield'], desc: 'スキルの再使用が20%早い',
  },
  genCool: {
    kind: 'gen', name: '冷却ジェネレーター', weight: 9, look: 'cool',
    stats: { boostMax: 110, boostRegen: 58, shield: 30 }, scale: ['boostRegen'], desc: 'ブーストの回復がとても速い',
  },
  // ---- モジュール：固有の効果（implicit）＋ランダム効果。拡張モジュールはランダム効果だけ ----
  module: { kind: 'module', name: '拡張モジュール', weight: 3, look: 'module', group: '汎用', stats: {}, scale: [], desc: '効果はモジュールごとに違う' },
  modPower: { kind: 'module', name: '火器管制ユニット', weight: 3, look: 'module', group: '攻撃', stats: {}, scale: [], implicit: { damage: 0.1 }, desc: '攻撃力が上がる' },
  modRapid: { kind: 'module', name: '連射制御装置', weight: 3, look: 'module', group: '攻撃', stats: {}, scale: [], implicit: { fireRate: 0.08 }, desc: '主武器の連射が上がる' },
  modCrit: { kind: 'module', name: '照準解析AI', weight: 2, look: 'module', group: '攻撃', stats: {}, scale: [], implicit: { crit: 0.05 }, desc: 'クリティカル率が上がる' },
  modCritDmg: { kind: 'module', name: '弱点貫通プログラム', weight: 2, look: 'module', group: '攻撃', stats: {}, scale: [], implicit: { critDamage: 0.25 }, desc: 'クリティカルの威力が上がる' },
  modRange: { kind: 'module', name: '長距離スコープ', weight: 2, look: 'module', group: '攻撃', stats: {}, scale: [], implicit: { range: 0.15 }, desc: '主武器の射程が伸びる' },
  modAir: { kind: 'module', name: '対空レーダー', weight: 2, look: 'module', group: '攻撃', stats: {}, scale: [], implicit: { airDamage: 0.18 }, desc: '空の敵へのダメージが上がる' },
  modGround: { kind: 'module', name: '対地センサー', weight: 2, look: 'module', group: '攻撃', stats: {}, scale: [], implicit: { groundDamage: 0.18 }, desc: '地上の敵へのダメージが上がる' },
  modExecute: { kind: 'module', name: 'とどめ回路', weight: 2, look: 'module', group: '攻撃', stats: {}, scale: [], implicit: { executeLow: 0.3 }, desc: 'HPが3割を切った敵へのダメージが上がる' },
  modHunter: { kind: 'module', name: '大物狩りデータ', weight: 2, look: 'module', group: '攻撃', stats: {}, scale: [], implicit: { eliteDamage: 0.25 }, desc: 'エリートとボスへのダメージが上がる' },
  modBlast: { kind: 'module', name: '炸薬増量キット', weight: 3, look: 'module', group: '攻撃', stats: {}, scale: [], implicit: { splashRadius: 0.25, subDamage: 0.1 }, desc: '爆発の範囲と副武器の威力が上がる' },
  modMelee: { kind: 'module', name: '白兵戦プログラム', weight: 2, look: 'module', group: '攻撃', stats: {}, scale: [], implicit: { meleeDamage: 0.3 }, desc: '近接武器の威力が上がる' },
  modArmor: { kind: 'module', name: '複合装甲板', weight: 6, look: 'module', group: '防御', stats: {}, scale: [], implicit: { armor: 2 }, desc: '受けるダメージを毎回一定量減らす（重い）' },
  modShield: { kind: 'module', name: 'シールド増幅器', weight: 3, look: 'module', group: '防御', stats: {}, scale: [], implicit: { shield: 0.2 }, desc: 'シールドが厚くなる' },
  modRegen: { kind: 'module', name: '自己修復ナノマシン', weight: 3, look: 'module', group: '防御', stats: {}, scale: [], implicit: { regen: 1.5 }, desc: '自機のHPが少しずつ回復する' },
  modDodge: { kind: 'module', name: '回避アルゴリズム', weight: 2, look: 'module', group: '防御', stats: {}, scale: [], implicit: { dodge: 0.08 }, desc: '一定の確率で攻撃をかわす' },
  modHp: { kind: 'module', name: '予備フレーム', weight: 5, look: 'module', group: '防御', stats: {}, scale: [], implicit: { hp: 25 }, desc: '自機のHPが増える（重い）' },
  modThruster: { kind: 'module', name: '補助スラスター', weight: 3, look: 'module', group: '機動', stats: {}, scale: [], implicit: { boost: 0.2, moveSpeed: 0.05 }, desc: 'ブーストが長持ちし、少し速くなる' },
  modJump: { kind: 'module', name: '跳躍ブースター', weight: 2, look: 'module', group: '機動', stats: {}, scale: [], implicit: { jump: 0.15 }, desc: 'ジャンプが高くなる' },
  modCooling: { kind: 'module', name: '冷却ファン', weight: 3, look: 'module', group: '機動', stats: {}, scale: [], implicit: { skillCooldown: 0.1, subCooldown: 0.1 }, desc: 'スキルと副武器の再使用が早くなる' },
  modTurret: { kind: 'module', name: 'タレット指揮リンク', weight: 2, look: 'module', group: '支援', stats: {}, scale: [], implicit: { turretDamage: 0.15 }, desc: 'タレットの攻撃力が上がる' },
  modTurretRate: { kind: 'module', name: '給弾ベルト', weight: 2, look: 'module', group: '支援', stats: {}, scale: [], implicit: { turretFireRate: 0.15 }, desc: 'タレットの連射が上がる' },
  modTurretRange: { kind: 'module', name: '広域センサー網', weight: 2, look: 'module', group: '支援', stats: {}, scale: [], implicit: { turretRange: 0.12 }, desc: 'タレットの射程が伸びる' },
  modBarrier: { kind: 'module', name: 'バリア増幅器', weight: 2, look: 'module', group: '支援', stats: {}, scale: [], implicit: { barrierHp: 0.3 }, desc: 'バリア発生器の耐久が上がる' },
  modRepair: { kind: 'module', name: '整備ドローン制御', weight: 2, look: 'module', group: '支援', stats: {}, scale: [], implicit: { repairPower: 0.4 }, desc: '修理ドローンの回復量が上がる' },
  modBase: { kind: 'module', name: '拠点防壁プログラム', weight: 3, look: 'module', group: '支援', stats: {}, scale: [], implicit: { baseArmor: 0.08 }, desc: '拠点が受けるダメージが減る' },
  modScavenger: { kind: 'module', name: '回収ビーコン', weight: 2, look: 'module', group: '経済', stats: {}, scale: [], implicit: { dropRate: 0.2 }, desc: 'パーツを落とす確率が上がる' },
  modTrader: { kind: 'module', name: '査定AI', weight: 2, look: 'module', group: '経済', stats: {}, scale: [], implicit: { creditGain: 0.15 }, desc: '獲得クレジットが増える' },
  modEnergy: { kind: 'module', name: 'エネルギー変換器', weight: 2, look: 'module', group: '経済', stats: {}, scale: [], implicit: { energyGain: 0.15, startEnergy: 20 }, desc: 'エネルギーが多く手に入る' },
  modRespawn: { kind: 'module', name: '緊急再起動装置', weight: 2, look: 'module', group: '経済', stats: {}, scale: [], implicit: { respawn: 1.5 }, desc: '撃破されてからの再出撃が早くなる' },
};

// 武器以外のレジェンダリーの名前（種類ごとの共通の候補）
export const KIND_NAMES = {
  legs: { names: ['ヘルメス', 'スレイプニル', 'ペガサス', 'グリフォン', '金剛'] },
  gen: { names: ['リアクター・ゼロ', 'ブレイブハート', 'アトム', 'ヘリオス・コア'] },
  module: { names: ['オラクル', 'アカシック', 'ミネルヴァ', 'ネメシス', 'ウロボロス', 'ヤタガラス', 'ラプラス', 'アルマゲスト', 'アイギス・コード', 'ヘルメス・コード'] },
};

// ユニークの名前は、パーツの種類ごとに1つずつ。ゲーム内のほかの名前と被らない（tests/modules_test.py で確認）
const UNIQUE_NAMES = {
  legsStd: 'オリンポス', legsLight: 'タラリア', legsHeavy: 'コロッサス', legsHover: 'ニンバス', legsReverse: 'フェンリル',
  genStd: 'エターナル・エンジン', genCap: 'ユグドラシル', genShield: 'アヴァロン', genPower: 'プロメテウス', genCool: 'ニヴルヘイム',
  module: 'パンドラ',
  modPower: 'アレス', modRapid: 'クロノス', modCrit: 'ホルスの眼', modCritDmg: 'ロンギヌス', modRange: 'オリオン',
  modAir: 'ガルーダ', modGround: 'ヨルムンガンド', modExecute: 'タナトス', modHunter: 'ニムロド', modBlast: 'ヴォルカヌス',
  modMelee: 'スサノオ', modArmor: 'アダマント', modShield: 'アイアス', modRegen: 'アスクレピオス', modDodge: 'シャドウダンサー',
  modHp: 'ゴーレム', modThruster: 'イカロス', modJump: 'ハヌマーン', modCooling: 'ボレアス', modTurret: 'カエサル',
  modTurretRate: 'ブリアレオス', modTurretRange: 'アルゴス', modBarrier: 'ヘイムダル', modRepair: 'エイル',
  modBase: 'キャメロット', modScavenger: 'エルドラド', modTrader: 'メルクリウス', modEnergy: 'アマテラス', modRespawn: 'フェニックス',
};
for (const [k, n] of Object.entries(UNIQUE_NAMES)) BASES[k].uniqueName = n;

/** レジェンダリー以上に付けるコードネーム */
export function codenameFor(baseKey, rarityKey, rng = Math.random) {
  const base = BASES[baseKey];
  const src = base.names ? base : KIND_NAMES[base.kind];
  if (!src) return null;
  if (rarityKey === 'unique') return base.uniqueName ?? null;
  if (rarityKey === 'legendary') return src.names[Math.floor(rng() * src.names.length)];
  return null;
}

// レアリティ（6段階）。effects は特殊効果の数。レジェンダリー以上はコードネーム付き
export const RARITIES = [
  { key: 'common', name: 'コモン', color: '#e8ecf5', affixes: 0, effects: 0, weight: 55 },
  { key: 'uncommon', name: 'アンコモン', color: '#5ee08a', affixes: 1, effects: 0, weight: 28 },
  { key: 'rare', name: 'レア', color: '#5aa8ff', affixes: 2, effects: 0, weight: 12 },
  { key: 'epic', name: 'エピック', color: '#c27bff', affixes: 3, effects: 0, weight: 4 },
  { key: 'legendary', name: 'レジェンダリー', color: '#ff9d2e', affixes: 3, effects: 1, weight: 0.8 },
  { key: 'unique', name: 'ユニーク', color: '#ffe14d', affixes: 4, effects: 2, weight: 0.2 },
];
export const rarityOf = (key) => RARITIES.find((r) => r.key === key) ?? RARITIES[0];
export const rarityIndex = (key) => Math.max(0, RARITIES.findIndex((r) => r.key === key));

/**
 * ランダム効果。kinds はその効果が付くパーツの種類。値は [最小, 最大]（％の効果は小数）。
 * モジュールにはどの効果も付く。
 */
export const AFFIXES = {
  damage: { label: (v) => `攻撃力 +${pct(v)}`, range: [0.05, 0.15], kinds: ['main', 'sub', 'module'] },
  fireRate: { label: (v) => `連射 +${pct(v)}`, range: [0.05, 0.12], kinds: ['main', 'module'] },
  airDamage: { label: (v) => `対空ダメージ +${pct(v)}`, range: [0.1, 0.25], kinds: ['main', 'sub', 'module'] },
  groundDamage: { label: (v) => `対地ダメージ +${pct(v)}`, range: [0.1, 0.25], kinds: ['main', 'sub', 'module'] },
  crit: { label: (v) => `クリティカル率 +${pct(v)}`, range: [0.03, 0.08], kinds: ['main', 'module'] },
  hp: { label: (v) => `HP +${Math.round(v)}`, range: [10, 30], kinds: ['legs', 'gen', 'module'], flat: true },
  shield: { label: (v) => `シールド +${pct(v)}`, range: [0.1, 0.25], kinds: ['gen', 'module'] },
  shieldRegen: { label: (v) => `シールド回復 +${pct(v)}`, range: [0.15, 0.35], kinds: ['gen', 'module'] },
  moveSpeed: { label: (v) => `移動速度 +${pct(v)}`, range: [0.05, 0.12], kinds: ['legs', 'module'] },
  boost: { label: (v) => `ブースト量 +${pct(v)}`, range: [0.1, 0.25], kinds: ['gen', 'legs', 'module'] },
  subCooldown: { label: (v) => `副武器の再使用 -${pct(v)}`, range: [0.08, 0.18], kinds: ['sub', 'module'] },
  skillCooldown: { label: (v) => `スキルの再使用 -${pct(v)}`, range: [0.08, 0.18], kinds: ['gen', 'module'] },
  turretDamage: { label: (v) => `タレット攻撃力 +${pct(v)}`, range: [0.1, 0.2], kinds: ['module', 'gen'] },
  turretRange: { label: (v) => `タレット射程 +${pct(v)}`, range: [0.08, 0.15], kinds: ['module'] },
  energyGain: { label: (v) => `獲得エネルギー +${pct(v)}`, range: [0.1, 0.2], kinds: ['module'] },
  creditGain: { label: (v) => `獲得クレジット +${pct(v)}`, range: [0.1, 0.25], kinds: ['module'] },
  critDamage: { label: (v) => `クリティカル威力 +${pct(v)}`, range: [0.1, 0.3], kinds: ['main', 'module'] },
  range: { label: (v) => `射程 +${pct(v)}`, range: [0.06, 0.15], kinds: ['main', 'module'] },
  splashRadius: { label: (v) => `爆発範囲 +${pct(v)}`, range: [0.1, 0.25], kinds: ['sub', 'module'] },
  subDamage: { label: (v) => `副武器の威力 +${pct(v)}`, range: [0.1, 0.25], kinds: ['sub', 'module'] },
  meleeDamage: { label: (v) => `近接の威力 +${pct(v)}`, range: [0.1, 0.3], kinds: ['main', 'module'] },
  armor: { label: (v) => `装甲 +${round1(v)}（被ダメージを減らす）`, range: [1, 2.5], kinds: ['legs', 'module'], flat: true },
  dodge: { label: (v) => `回避率 +${pct(v)}`, range: [0.03, 0.07], kinds: ['legs', 'module'] },
  regen: { label: (v) => `自己修復 毎秒 +${round1(v)}`, range: [0.5, 1.5], kinds: ['gen', 'module'], flat: true },
  jump: { label: (v) => `ジャンプ力 +${pct(v)}`, range: [0.06, 0.15], kinds: ['legs', 'module'] },
  executeLow: { label: (v) => `弱った敵へのダメージ +${pct(v)}`, range: [0.15, 0.35], kinds: ['main', 'module'] },
  eliteDamage: { label: (v) => `エリート・ボスへのダメージ +${pct(v)}`, range: [0.1, 0.3], kinds: ['main', 'sub', 'module'] },
  turretFireRate: { label: (v) => `タレット連射 +${pct(v)}`, range: [0.08, 0.18], kinds: ['module', 'gen'] },
  barrierHp: { label: (v) => `バリア耐久 +${pct(v)}`, range: [0.15, 0.35], kinds: ['module', 'gen'] },
  repairPower: { label: (v) => `修理ドローン回復 +${pct(v)}`, range: [0.2, 0.45], kinds: ['module'] },
  baseArmor: { label: (v) => `拠点の被ダメージ -${pct(v)}`, range: [0.04, 0.1], kinds: ['legs', 'module'] },
  dropRate: { label: (v) => `ドロップ率 +${pct(v)}`, range: [0.1, 0.25], kinds: ['module'] },
  startEnergy: { label: (v) => `開始時エネルギー +${Math.round(v)}`, range: [10, 30], kinds: ['module', 'gen'], flat: true },
  respawn: { label: (v) => `再出撃 -${round1(v)}秒`, range: [0.5, 1.5], kinds: ['module', 'legs'], flat: true },
};
const round1 = (v) => Math.round(v * 10) / 10;

/** レジェンダリー以上だけが持つ、戦い方が変わる特殊効果 */
export const SPECIALS = {
  // 攻撃
  pierce3: { label: '3発ごとに貫通弾', kinds: ['main'] },
  burst: { label: '命中すると小爆発', kinds: ['main'] },
  chain: { label: '命中時30%で近くの敵へ電撃が連鎖', kinds: ['main'] },
  chill: { label: '命中時20%で敵を2秒間凍結（鈍足）', kinds: ['main', 'sub'] },
  critBlast: { label: 'クリティカルで大爆発', kinds: ['main'] },
  frenzy: { label: '撃破すると3秒間、連射 +40%', kinds: ['main', 'sub', 'module'] },
  executioner: { label: 'HP15%以下の敵を即撃破（ボス以外）', kinds: ['main', 'sub', 'module'] },
  bigBlast: { label: '爆発の範囲 +50%', kinds: ['sub', 'module'] },
  doubleSub: { label: '副武器を2回続けて撃つ', kinds: ['sub'] },
  airShot: { label: '空中にいる間、攻撃力 +25%', kinds: ['legs', 'module'] },
  overcharge: { label: 'シールド満タンの間、攻撃力 +20%', kinds: ['gen', 'module'] },
  // 防御・回復
  shieldOnKill: { label: '撃破するとシールド回復', kinds: ['main', 'sub', 'gen', 'module'] },
  leech: { label: '撃破するとHPが3回復', kinds: ['main', 'sub', 'legs', 'module'] },
  boostShield: { label: 'ブースト中は被ダメージ半減', kinds: ['legs', 'gen'] },
  secondWind: { label: '戦闘ごとに1度だけ、撃破されずHP1で耐える', kinds: ['legs', 'gen', 'module'] },
  dodgeCounter: { label: '攻撃をかわすと反撃弾を3発', kinds: ['legs', 'module'] },
  landShock: { label: 'ジャンプの着地で衝撃波', kinds: ['legs'] },
  // 支援・その他
  turretBoost: { label: 'タレット攻撃力 +30%', kinds: ['gen', 'module'] },
  baseGuard: { label: '拠点が受けるダメージ -20%', kinds: ['legs', 'gen', 'module'] },
  quickSkill: { label: 'スキルの再使用 -30%', kinds: ['gen', 'module', 'legs'] },
  subOnSkill: { label: 'スキルを使うと副武器をすぐ撃てる', kinds: ['sub', 'gen', 'module'] },
  energySurge: { label: 'ウェーブ開始時にエネルギー +15', kinds: ['legs', 'gen', 'module'] },
  treasure: { label: '落とすパーツのレア度が上がりやすい', kinds: ['legs', 'gen', 'module'] },
};

/** 強化（+1〜+10）。1段ごとに基本性能 +5%、ランダム効果 +3% */
export const UPGRADE = { max: 10, statPer: 0.05, affixPer: 0.03 };

function pct(v) {
  return `${Math.round(v * 100)}%`;
}

let nextId = Date.now() % 1e9;

/**
 * パーツを1つ作る。
 * @param rng () => [0,1) の乱数
 * @param opts { ilvl, baseKey?, kind?, minRarity? }
 */
export function generateItem(rng, { ilvl = 1, baseKey, kind, minRarity = 0, rarityBoost = 0, rarity: fixedRarity } = {}) {
  // 種類ごとの出やすさを決めてから、その種類の中で選ぶ（モジュールばかり出ないように）
  const kindPick = kind ?? pickWeighted(rng, KIND_WEIGHTS);
  const pool = Object.keys(BASES).filter((k) => BASES[k].kind === kindPick);
  const key = baseKey ?? pool[Math.floor(rng() * pool.length)];
  const base = BASES[key];
  const rarity = fixedRarity ?? rollRarity(rng, minRarity, rarityBoost);
  const r = RARITIES[rarity];
  const affixPool = Object.keys(AFFIXES).filter((a) => AFFIXES[a].kinds.includes(base.kind));
  const affixes = {};
  const count = base.kind === 'module' ? Math.max(1, r.affixes) : r.affixes;
  for (let i = 0; i < count && affixPool.length; i++) {
    const a = affixPool.splice(Math.floor(rng() * affixPool.length), 1)[0];
    const [lo, hi] = AFFIXES[a].range;
    const lvl = 1 + (ilvl - 1) * 0.04; // 高レベルほど少し強い効果
    affixes[a] = round((lo + (hi - lo) * rng()) * lvl);
  }
  const effects = [];
  const sp = Object.keys(SPECIALS).filter((k) => SPECIALS[k].kinds.includes(base.kind));
  for (let i = 0; i < r.effects && sp.length; i++) effects.push(sp.splice(Math.floor(rng() * sp.length), 1)[0]);
  const item = { id: `p${nextId++}`, base: key, rarity: r.key, ilvl, affixes, effects, up: 0 };
  const code = codenameFor(key, r.key, rng);
  if (code) item.codename = code;
  return item;
}

const KIND_WEIGHTS = { main: 30, sub: 18, legs: 12, gen: 12, module: 28 };

function pickWeighted(rng, table) {
  const entries = Object.entries(table);
  let x = rng() * entries.reduce((a, [, w]) => a + w, 0);
  for (const [k, w] of entries) if ((x -= w) < 0) return k;
  return entries[0][0];
}

// レア度の補正の効き方：上のレア度ほど大きく伸びる（重み × (1 + 補正) ^ この値）
// 脅威レベルが高いほど、レジェンダリー・ユニークが目に見えて出やすくなる
export const RARITY_BOOST_POWER = [0, 0, 1, 1.5, 2, 2.5];

function rollRarity(rng, min, boost) {
  const ws = RARITIES.map((r, i) => (i < min ? 0 : r.weight * (1 + boost) ** RARITY_BOOST_POWER[i]));
  let x = rng() * ws.reduce((a, b) => a + b, 0);
  for (let i = 0; i < ws.length; i++) {
    if ((x -= ws.at(i)) < 0) return i;
  }
  return 0;
}

function round(v) {
  return Math.round(v * 1000) / 1000;
}

/** アイテムレベル・レアリティ・強化値を反映した基本性能 */
export function itemStats(item) {
  const base = BASES[item.base];
  const mul = (1 + 0.06 * (item.ilvl - 1)) * (1 + 0.04 * rarityIndex(item.rarity)) * (1 + UPGRADE.statPer * (item.up ?? 0));
  const out = { ...base.stats };
  for (const k of base.scale) out[k] = round(out[k] * mul);
  return out;
}

/** 主武器の1秒あたりのダメージの目安 */
export function weaponDps(st) {
  return (st.damage * (st.pellets ?? 1) * (st.burst ?? 1)) / st.interval;
}

/** 古いセーブのパーツを今の形にそろえる */
export function normalizeItem(it) {
  if (!it.effects) it.effects = it.unique ? [it.unique] : [];
  delete it.unique;
  delete it.epithet;
  it.up ??= 0;
  if (!it.codename && rarityIndex(it.rarity) >= 4) it.codename = codenameFor(it.base, it.rarity);
  // ユニークは種類ごとに名前が1つ。以前の共通の名前を付け直す
  if (it.rarity === 'unique' && BASES[it.base]?.uniqueName) it.codename = BASES[it.base].uniqueName;
  return it;
}

/** 表示用：名前・説明の行 */
export function describeItem(item) {
  const base = BASES[item.base];
  const st = itemStats(item);
  const lines = [];
  if (base.kind === 'main') {
    lines.push(`${ATTRS[base.attr].name}${base.melee ? '・近接' : ''}・威力 ${Math.round(st.damage)}${(st.pellets ?? 1) > 1 ? `×${st.pellets}` : ''}${st.burst ? `×${st.burst}連射` : ''}・毎秒 ${Math.round(weaponDps(st))}`);
  } else if (base.kind === 'sub') {
    const every = base.mode === 'drone' ? `${st.count}機・${st.cooldown}秒ごとに射撃` : `${st.cooldown}秒ごと`;
    lines.push(`${ATTRS[base.attr].name}・威力 ${Math.round(st.damage)}${st.count > 1 && base.mode !== 'drone' ? `×${st.count}` : ''}・${every}`);
  } else if (base.kind === 'legs') {
    lines.push(`速さ ${st.speed}・ジャンプ ${st.jump}・積載 ${Math.round(st.capacity)}${st.hp ? `・HP ${st.hp > 0 ? '+' : ''}${Math.round(st.hp)}` : ''}`);
  } else if (base.kind === 'gen') {
    lines.push(`ブースト ${Math.round(st.boostMax)}・シールド ${Math.round(st.shield)}`);
  }
  for (const [k, v] of Object.entries(implicitValues(item))) lines.push(`◆ ${AFFIXES[k].label(v)}`);
  for (const a of Object.keys(item.affixes)) lines.push(AFFIXES[a].label(affixValue(item, a)));
  for (const e of item.effects ?? []) lines.push(`★ ${SPECIALS[e].label}`);
  const name = `${item.codename ? `《${item.codename}》` : base.name}${item.up ? ` +${item.up}` : ''}`;
  return { name, group: base.group, typeName: base.name, coded: !!item.codename, kind: base.kind, weight: base.weight, desc: base.desc, lines, rarity: rarityOf(item.rarity) };
}

/** モジュールの固有効果（アイテムレベル・レアリティ・強化値で伸びる） */
export function implicitValues(item) {
  const imp = BASES[item.base].implicit;
  if (!imp) return {};
  const mul = (1 + 0.04 * (item.ilvl - 1)) * (1 + 0.06 * rarityIndex(item.rarity)) * (1 + UPGRADE.affixPer * (item.up ?? 0));
  const out = {};
  for (const [k, v] of Object.entries(imp)) out[k] = round(v * mul);
  return out;
}

/** 強化値を反映したランダム効果の値 */
export function affixValue(item, key) {
  return round(item.affixes[key] * (1 + UPGRADE.affixPer * (item.up ?? 0)));
}

// ---------- 経済（分解・強化・ショップ） ----------
const DISMANTLE_BASE = [2, 5, 12, 30, 70, 150]; // レアリティごとの素材
const UPGRADE_BASE = [3, 6, 12, 24, 45, 70];
const PRICE_BASE = [80, 160, 350, 800, 1800, 4000]; // クレジット

/** 分解して得られる素材 */
export function dismantleValue(item) {
  return Math.round(DISMANTLE_BASE[rarityIndex(item.rarity)] * (1 + 0.1 * item.ilvl) * (1 + 0.3 * (item.up ?? 0)));
}

/** 次の強化に必要な素材（最大なら null） */
export function upgradeCost(item) {
  const up = item.up ?? 0;
  if (up >= UPGRADE.max) return null;
  return Math.round(UPGRADE_BASE[rarityIndex(item.rarity)] * (up + 1) * (1 + 0.05 * item.ilvl));
}

export function shopPrice(item) {
  return Math.round((PRICE_BASE[rarityIndex(item.rarity)] * (1 + 0.08 * item.ilvl)) / 10) * 10;
}

/** ショップの品ぞろえ（ユニークは並ばない） */
export function generateShop(rng, level, count = 6) {
  const out = [];
  for (let i = 0; i < count; i++) {
    let it;
    do it = generateItem(rng, { ilvl: Math.max(1, level + Math.floor(rng() * 3) - 1), rarityBoost: 0.5 });
    while (it.rarity === 'unique');
    out.push(it);
  }
  return out;
}

/** 初期装備 */
export function starterLoadout() {
  const mk = (base) => ({ id: `start-${base}`, base, rarity: 'common', ilvl: 1, affixes: {}, effects: [], up: 0 });
  const items = [mk('mg'), mk('legsStd'), mk('genStd')];
  return {
    items,
    equipped: { main: items[0].id, sub: null, legs: items[1].id, gen: items[2].id, mod1: null, mod2: null, mod3: null, mod4: null },
  };
}
