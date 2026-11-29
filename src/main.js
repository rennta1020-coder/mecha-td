// 起動・画面の拡大・メインループ・一時停止の管理
import { VIEW_W, VIEW_H, STEP } from './config.js';
import { Input } from './input/input.js';
import { loadSprites } from './gfx/sprites.js';
import { TestRange } from './game/testRange.js';
import { Battle } from './game/battle.js';
import { STAGE1 } from './data/stage1.js';
import { sound } from './audio/sound.js';
import { controlsTable } from './ui/controls.js';
import { upgradeCostFor } from './game/turrets.js';
import { ENEMY_NAMES } from './game/enemies.js';
import { TURRET, CLEAR_CORES } from './config.js';
import { loadSave, writeSave, addItems, refreshShop } from './save.js';
import { computeLoadout } from './game/loadout.js';
import { createGarage } from './ui/garage.js';
import { describeItem, RARITIES, generateItem } from './data/parts.js';
import { newRun, makeStage, threatMods, MAX_THREAT } from './run/run.js';
import { cardBonuses, drawCards, CARDS } from './data/cards.js';
import { researchBonuses } from './data/research.js';
import { EVENTS } from './data/events.js';
import { renderSortie, renderMap, renderCardPick, renderNodePanel, partOptionLabel } from './ui/run-ui.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
// ?debug=1 または #debug でデバッグ表示（Artifact ではクエリが使えないので # でも可）
const DEBUG = params.get('debug') === '1' || location.hash === '#debug';

// 画面：480x270 の下書き用キャンバスに描き、整数倍で表示用キャンバスへ拡大する
const screen = $('screen');
const screenCtx = screen.getContext('2d');
const buffer = document.createElement('canvas');
buffer.width = VIEW_W;
buffer.height = VIEW_H;
const ctx = buffer.getContext('2d');
ctx.imageSmoothingEnabled = false;

const app = $('app');
let scale = 1;
let rotated = false;

// 縦向きのタッチ端末では #app を90度（時計回り）回し、横画面として見せる。
// 端末の上側が左に来るように持つと正しい向きになる。
function resize() {
  const vw = innerWidth;
  const vh = innerHeight;
  rotated = input.touchMode && vh > vw;
  const appW = rotated ? vh : vw;
  const appH = rotated ? vw : vh;
  app.style.width = `${appW}px`;
  app.style.height = `${appH}px`;
  app.style.transform = rotated ? 'rotate(90deg) translateY(-100%)' : 'none';
  app.classList.toggle('rotated', rotated);

  const dpr = window.devicePixelRatio || 1;
  scale = Math.max(1, Math.floor(Math.min((appW * dpr) / VIEW_W, (appH * dpr) / VIEW_H)));
  screen.width = VIEW_W * scale;
  screen.height = VIEW_H * scale;
  screen.style.width = `${screen.width / dpr}px`;
  screen.style.height = `${screen.height / dpr}px`;
  screenCtx.imageSmoothingEnabled = false;
}

/** 画面上の座標 → #app 内の座標（回転分を戻す） */
function toLocal(clientX, clientY) {
  if (!rotated) return { x: clientX, y: clientY };
  return { x: clientY, y: innerWidth - clientX };
}

const input = new Input({
  canvas: screen,
  touchUi: $('touch-ui'),
  pad: $('pad'),
  jumpBtn: $('btn-jump'),
  boostBtn: $('btn-boost'),
  skillBtn: $('btn-skill'),
  toLocal,
});
input.onTouchModeChange = resize;

const sprites = loadSprites();
const RANGE_MODE = params.get('range') === '1'; // ?range=1 で M0 の試射場
const CLASSIC = params.get('stage') === '1'; // ?stage=1 でランを使わない固定ステージ（確認・テスト用）

// ---------- シーン ----------
let scene;
const inBattle = () => !RANGE_MODE && (scene.state === 'prep' || scene.state === 'wave');

// ---------- セーブとガレージ ----------
const save = loadSave();
const persist = () => writeSave(save);
const garage = createGarage($('garage'), save, persist, { debug: DEBUG });

function openGarage() {
  showScreen('garage');
  garage.render();
}

const SCREENS = ['start', 'result', 'garage', 'sortie', 'map', 'pick', 'node'];
function showScreen(id) {
  for (const sId of SCREENS) $(sId).hidden = sId !== id;
  app.classList.add('menu');
  $('btn-pause').hidden = true;
  $('prep-ui').hidden = true;
  sound.music('menu');
}

function newBattle() {
  const rb = researchBonuses(save);
  scene = new Battle(sprites, STAGE1, onBattleEvent, computeLoadout(save.items, save.equipped, save.frame), {
    turretMaxLevel: rb.turretMaxLevel,
    turretTypes: rb.turretTypes,
  });
}

/** 画面上部に短い通知を出す */
function toast(html, color) {
  const t = document.createElement('div');
  t.className = 't';
  t.style.setProperty('--rarity', color);
  t.append(...html);
  $('toast').append(t);
  setTimeout(() => t.remove(), 2500);
}

function onBattleEvent(type, info) {
  if (type === 'loot') {
    const d = describeItem(info.item);
    const b = document.createElement('b');
    b.textContent = `${d.rarity.name} ${d.name}`;
    toast([b, ' を回収'], d.rarity.color);
    return;
  }
  if (type === 'core') {
    const b = document.createElement('b');
    b.textContent = 'コア結晶';
    toast([b, ' を回収'], '#c27bff');
    return;
  }
  if (type === 'boss' || type === 'skill') return;
  $('prep-ui').hidden = type !== 'prep';
  if (type === 'prep') {
    selectedSlot = null;
    const list = info.preview.map((p) => `${ENEMY_NAMES[p.type]}×${p.count}`).join('、');
    $('prep-preview').textContent = `次のウェーブ：${list}`;
    renderPrep();
  }
  if (type === 'won' || type === 'lost') {
    $('btn-pause').hidden = true;
    sound.music(null);
    const runMode = !!scene.opts?.runMode;
    if (!runMode) keepLoot(info);
    // 爆発を少し見せてから次へ
    setTimeout(() => (runMode ? nodeFinished(info) : showResult(info)), type === 'lost' ? 1400 : 900);
  }
}

// 勝てば回収したパーツをすべて、負けたらレア度の高い順に2個だけ持ち帰る
function keptItems(loot, won) {
  const order = (it) => RARITIES.findIndex((x) => x.key === it.rarity);
  return won ? loot : [...loot].sort((a, b) => order(b) - order(a) || b.ilvl - a.ilvl).slice(0, 2);
}

function keepLoot(r) {
  const kept = keptItems(r.loot, r.won);
  r.kept = kept;
  addItems(save, kept);
  save.credits += r.credits;
  save.cores += r.cores;
  save.stats.runs++;
  if (r.won) save.stats.wins++;
  save.stats.bestWave = Math.max(save.stats.bestWave, r.wave);
  refreshShop(save); // 出撃するたびにショップの品ぞろえが入れ替わる
  persist();
}

function fillTable(rows) {
  $('result-stats').replaceChildren(
    ...rows.map(([k, v]) => {
      const tr = document.createElement('tr');
      const th = document.createElement('th');
      const td = document.createElement('td');
      th.textContent = k;
      td.textContent = v;
      tr.append(th, td);
      return tr;
    }),
  );
}

function showResult(r) {
  showScreen('result');
  const title = $('result-title');
  title.textContent = r.won ? (r.run ? '作戦成功' : '防衛成功') : (r.run ? '作戦失敗' : '拠点陥落');
  title.className = `title ${r.won ? 'win' : 'lose'}`;
  const min = Math.floor(r.time / 60);
  const sec = String(Math.floor(r.time % 60)).padStart(2, '0');
  const rows = r.run
    ? [
        ['脅威レベル', `${r.threat}`],
        ['突破したマス', `${r.nodes} / 7`],
        ['撃破数', `${r.kills}`],
        ['拠点の残りHP', `${Math.ceil(r.baseHp)}`],
        ['強化カード', `${r.cards}枚`],
        ['時間', `${min}:${sec}`],
        ['クレジット', r.won ? `+${r.credits}（クリア報酬込み）` : `+${r.credits}（獲得分の半分）`],
      ]
    : [
        ['到達ウェーブ', `${r.wave} / ${r.total}`],
        ['撃破数', `${r.kills}`],
        ['拠点の残りHP', `${Math.ceil(r.baseHp)}`],
        ['自機の撃破された回数', `${r.deaths}`],
        ['命中率', `${Math.round(r.accuracy * 100)}%`],
        ['時間', `${min}:${sec}`],
        ['クレジット', `+${r.credits}${r.won ? '' : '（半分）'}`],
      ];
  if (r.cores) rows.push(['コア結晶', `+${r.cores}`]);
  if (r.unlocked) rows.push(['解放', r.unlocked]);
  fillTable(rows);
  const lootBox = $('result-loot');
  lootBox.replaceChildren();
  $('result-side').hidden = r.loot.length === 0;
  $('result-loot-note').textContent = r.won
    ? `回収したパーツ（${r.kept.length}個）`
    : `回収した ${r.loot.length} 個のうち、持ち帰れたのは ${r.kept.length} 個`;
  for (const it of r.kept) {
    const d = describeItem(it);
    const row = document.createElement('div');
    row.className = 'loot';
    row.style.setProperty('--rarity', d.rarity.color);
    const b = document.createElement('b');
    b.textContent = d.name;
    row.append(b, ` ${d.rarity.name} Lv${it.ilvl}`);
    lootBox.append(row);
  }
  lootBox.scrollTop = 0;
}

/** 戦闘シーンを始める（共通） */
function startScene() {
  for (const sId of SCREENS) $(sId).hidden = true;
  app.classList.remove('menu');
  $('btn-pause').hidden = false;
  $('prep-ui').hidden = true;
  input.reset();
  scene.start();
  sound.music('battle');
}

/** ?stage=1 の固定ステージ */
function startBattle() {
  if (RANGE_MODE) return;
  newBattle();
  startScene();
}

// ---------- ラン（1回の出撃） ----------
let sortieThreat = Math.min(save.lastThreat ?? 1, maxThreat());
let currentNode = null;
let retreatArmed = false;
function maxThreat() {
  return Math.min(MAX_THREAT, (save.stats.threatCleared ?? 0) + 1);
}

function openSortie() {
  if (CLASSIC) return startBattle();
  showScreen('sortie');
  sortieThreat = Math.max(1, Math.min(sortieThreat, maxThreat()));
  renderSortie($('sortie'), {
    maxThreat: maxThreat(),
    threat: sortieThreat,
    onChange: (t) => {
      sortieThreat = t;
      openSortie();
    },
    onGo: () => beginRun(sortieThreat),
    onBack: () => showScreen('start'),
  });
}

function beginRun(threat) {
  save.lastThreat = threat;
  save.run = newRun(save, threat);
  persist();
  showMap();
}

function showMap() {
  const run = save.run;
  showScreen('map');
  retreatArmed = false;
  renderMap($('map'), run, {
    credits: save.credits,
    onHelp: openHelp,
    onPick: enterNode,
    onRetreat: (e) => {
      // 2回押しで撤退（確認ダイアログの代わり）
      if (!retreatArmed) {
        retreatArmed = true;
        e.currentTarget.textContent = 'もう一度押すと撤退';
        return;
      }
      endRun(false);
    },
  });
}

function completeNode(n) {
  const run = save.run;
  run.pos = n.id;
  run.visited.push(n.id);
  run.nodesCleared++;
  persist();
}

function enterNode(n) {
  currentNode = n;
  if (n.kind === 'battle' || n.kind === 'elite' || n.kind === 'boss') startNodeBattle(n);
  else if (n.kind === 'shop') showShop(n);
  else if (n.kind === 'repair') showRepair(n);
  else showEvent(n);
}

function runLoadout() {
  const cb = cardBonuses(save.run.cards);
  return computeLoadout(save.items, save.equipped, save.frame, { ...cb, respawnCut: researchBonuses(save).respawnCut });
}

function startNodeBattle(n) {
  const run = save.run;
  const rb = researchBonuses(save);
  scene = new Battle(sprites, makeStage(n.kind, n.layer), onBattleEvent, runLoadout(), {
    runMode: true,
    threat: run.threat,
    depth: n.layer,
    baseHp: run.baseHp,
    baseMaxHp: run.baseMaxHp,
    energy: run.energy,
    turrets: run.turrets,
    dropMul: rb.dropMul,
    creditMul: rb.creditMul,
    turretMaxLevel: rb.turretMaxLevel,
    turretTypes: rb.turretTypes,
  });
  startScene();
}

function nodeFinished(r) {
  const run = save.run;
  run.loot.push(...r.loot);
  run.creditsEarned += r.credits;
  save.credits += r.credits;
  run.cores += r.cores;
  run.kills += r.kills;
  run.time += r.time;
  if (!r.won) {
    run.baseHp = 0;
    endRun(false);
    return;
  }
  Object.assign(run, scene.exportRun());
  const n = currentNode;
  completeNode(n);
  if (n.kind === 'boss') {
    endRun(true);
    return;
  }
  if (n.kind === 'elite') {
    // エリート戦の報酬：レア以上のパーツ1つ
    const tm = threatMods(run.threat);
    run.loot.push(generateItem(Math.random, { ilvl: n.layer + 2 + tm.ilvl, minRarity: 2, rarityBoost: tm.rarityBoost }));
    toast(['エリート撃破報酬：', Object.assign(document.createElement('b'), { textContent: 'レア以上のパーツ' })], '#ff9d2e');
  }
  pickCards(n.kind === 'elite', showMap);
}

function pickCards(elite, then) {
  const run = save.run;
  showScreen('pick');
  const choices = drawCards(Math.random, researchBonuses(save).cardChoices, { elite });
  renderCardPick($('pick'), {
    choices,
    owned: run.cards,
    title: elite ? '強化カードを選ぶ（エリート報酬）' : '強化カードを選ぶ',
    onPick: (key) => {
      run.cards.push(key);
      const add = CARDS[key].run?.baseMaxHp ?? 0;
      run.baseMaxHp += add;
      run.baseHp += add;
      persist();
      then();
    },
    onSkip: then,
  });
}

const CARD_PRICE = { common: 150, rare: 260, epic: 420 };

function showShop(n) {
  const run = save.run;
  const tm = threatMods(run.threat);
  const stock = {
    cards: drawCards(Math.random, 2),
    part: generateItem(Math.random, { ilvl: n.layer + 2 + tm.ilvl, rarityBoost: 1 + tm.rarityBoost }),
    sold: new Set(),
  };
  const render = () => {
    showScreen('node');
    const options = [];
    for (const key of stock.cards) {
      const c = CARDS[key];
      const price = CARD_PRICE[c.rarity];
      options.push({
        label: `カード「${c.name}」 ${price} クレジット`,
        desc: c.desc,
        disabled: stock.sold.has(key) || save.credits < price,
        onClick: () => {
          save.credits -= price;
          run.cards.push(key);
          const add = c.run?.baseMaxHp ?? 0;
          run.baseMaxHp += add;
          run.baseHp += add;
          stock.sold.add(key);
          persist();
          render();
        },
      });
    }
    const po = partOptionLabel(stock.part);
    options.push({
      label: `${po.label} ${po.price} クレジット`,
      desc: po.desc,
      color: po.color,
      item: true,
      disabled: stock.sold.has('part') || save.credits < po.price,
      onClick: () => {
        save.credits -= po.price;
        run.loot.push(stock.part);
        stock.sold.add('part');
        persist();
        render();
      },
    });
    options.push({
      label: '拠点の応急修理 100 クレジット',
      desc: '拠点HP +25',
      disabled: stock.sold.has('repair') || save.credits < 100 || run.baseHp >= run.baseMaxHp,
      onClick: () => {
        save.credits -= 100;
        run.baseHp = Math.min(run.baseMaxHp, run.baseHp + 25);
        stock.sold.add('repair');
        persist();
        render();
      },
    });
    options.push({ label: '先へ進む', desc: '闇市を出る', onClick: () => { completeNode(n); showMap(); } });
    renderNodePanel($('node'), {
      title: '闇市',
      text: `手持ちのクレジット：${save.credits.toLocaleString()}　拠点HP：${Math.ceil(run.baseHp)} / ${run.baseMaxHp}`,
      options,
    });
  };
  render();
}

function showRepair(n) {
  const run = save.run;
  const heal = Math.round(40 * researchBonuses(save).repairMul);
  showScreen('node');
  renderNodePanel($('node'), {
    title: '修理工場',
    text: `どちらか1つを選べます。拠点HP：${Math.ceil(run.baseHp)} / ${run.baseMaxHp}`,
    options: [
      { label: '拠点を修理する', desc: `拠点HP +${heal}`, onClick: () => { run.baseHp = Math.min(run.baseMaxHp, run.baseHp + heal); completeNode(n); showMap(); } },
      { label: '拠点を補強する', desc: '拠点の最大HP +15（そのぶん回復）', onClick: () => { run.baseMaxHp += 15; run.baseHp += 15; completeNode(n); showMap(); } },
      { label: 'タレットを整備する', desc: '設置済みのタレットをすべて1段階強化', onClick: () => { upgradeAllTurrets(run); completeNode(n); showMap(); } },
    ],
  });
}

function upgradeAllTurrets(run) {
  const max = researchBonuses(save).turretMaxLevel;
  for (const t of run.turrets) {
    const cost = t && upgradeCostFor(t.type, t.level, max);
    if (!cost) continue;
    t.spent += cost;
    t.level++;
  }
}

function showEvent(n) {
  const run = save.run;
  const ev = EVENTS[Math.floor(Math.random() * EVENTS.length)];
  showScreen('node');
  renderNodePanel($('node'), {
    title: ev.title,
    text: ev.text,
    options: ev.choices.map((c) => ({
      label: c.label,
      desc: c.desc,
      disabled: (c.needCredits ?? 0) > save.credits,
      onClick: () => {
        const ef = c.effect;
        if (ef.energy) run.energy = Math.max(0, run.energy + ef.energy);
        if (ef.baseHp) run.baseHp = Math.max(1, Math.min(run.baseMaxHp, run.baseHp + ef.baseHp));
        if (ef.cores) run.cores += ef.cores;
        if (ef.credits) save.credits = Math.max(0, save.credits + ef.credits);
        if (ef.upgradeAll) upgradeAllTurrets(run);
        if (ef.part) {
          const tm = threatMods(run.threat);
          const it = generateItem(Math.random, { ilvl: n.layer + 2 + tm.ilvl, minRarity: ef.part, rarityBoost: tm.rarityBoost });
          run.loot.push(it);
          const d = describeItem(it);
          toast([Object.assign(document.createElement('b'), { textContent: `${d.rarity.name} ${d.name}` }), ' を入手'], d.rarity.color);
        }
        completeNode(n);
        if (ef.card) pickCards(false, showMap);
        else showMap();
      },
    })),
  });
}

function endRun(won) {
  const run = save.run;
  const kept = keptItems(run.loot, won);
  addItems(save, kept);
  let credits;
  if (won) {
    const bonus = Math.round((400 + 50 * run.nodesCleared) * threatMods(run.threat).credits * researchBonuses(save).creditMul);
    save.credits += bonus;
    credits = run.creditsEarned + bonus;
  } else {
    // 負けたら、この出撃で得たクレジットは半分だけ残る
    const lose = Math.floor(run.creditsEarned / 2);
    save.credits = Math.max(0, save.credits - lose);
    credits = run.creditsEarned - lose;
  }
  const cores = run.cores + (won ? CLEAR_CORES : 0);
  save.cores += cores;
  save.stats.runs++;
  let unlocked = '';
  if (won) {
    save.stats.wins++;
    const before = save.stats.threatCleared ?? 0;
    save.stats.threatCleared = Math.max(before, run.threat);
    if (save.stats.threatCleared > before && save.stats.threatCleared < MAX_THREAT) unlocked = `脅威レベル ${save.stats.threatCleared + 1}`;
  }
  save.stats.bestWave = Math.max(save.stats.bestWave, run.nodesCleared);
  const r = {
    run: true, won, threat: run.threat, nodes: run.nodesCleared, kills: run.kills, baseHp: run.baseHp,
    cards: run.cards.length, time: run.time, credits, cores, loot: run.loot, kept, unlocked,
  };
  save.run = null;
  refreshShop(save);
  persist();
  showResult(r);
}

function showStart() {
  showScreen('start');
  $('btn-continue').hidden = !save.run;
}

$('btn-start').addEventListener('click', () => (CLASSIC ? startBattle() : openSortie()));
$('btn-continue').addEventListener('click', () => save.run && showMap());
$('btn-garage').addEventListener('click', openGarage);
$('btn-result-garage').addEventListener('click', openGarage);
$('btn-garage-back').addEventListener('click', showStart);
$('btn-garage-sortie').addEventListener('click', () => (save.run ? showMap() : openSortie()));
$('btn-retry').addEventListener('click', () => (CLASSIC ? startBattle() : openSortie()));
$('btn-skip').addEventListener('click', () => scene.skipPrep?.());

// ---------- 防衛準備：支援タレットの設置 ----------
let selectedSlot = null;

function button(label, sub, onClick, { disabled = false, selected = false } = {}) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  if (sub) {
    const span = document.createElement('span');
    span.className = 'sub';
    span.textContent = sub;
    b.append(span);
  }
  b.disabled = disabled;
  if (selected) b.classList.add('selected');
  b.addEventListener('click', onClick);
  return b;
}

function renderPrep() {
  if (RANGE_MODE) return;
  $('slots').replaceChildren(
    ...TURRET.slots.map((_, i) => {
      const t = scene.turrets[i];
      return button(`スロット${i + 1}`, t ? `${t.def.name} Lv${t.level}` : '空き', () => {
        selectedSlot = selectedSlot === i ? null : i;
        renderPrep();
      }, { selected: selectedSlot === i });
    }),
  );
  const rep = TURRET.baseRepair;
  $('slots').append(
    button('拠点修理', `+${rep.amount} / EN ${rep.cost}`, () => { scene.repairBase(); renderPrep(); }, { disabled: !scene.canRepairBase() }),
  );
  const menu = $('build-menu');
  menu.hidden = selectedSlot === null;
  if (selectedSlot === null) return;
  const slot = selectedSlot;
  const t = scene.turrets[slot];
  const items = [];
  if (t) {
    const cost = t.upgradeCost;
    if (cost !== null) {
      items.push(button(`強化 Lv${t.level + 1}/${t.maxLevel}`, `EN ${cost}`, () => { scene.upgradeTurret(slot); renderPrep(); }, { disabled: !scene.canUpgrade(slot) }));
    } else {
      items.push(button(`強化 Lv${t.level}`, t.maxLevel < TURRET.maxLevelCap ? '上限（研究で上がる）' : '最大レベル', () => {}, { disabled: true }));
    }
    const refund = Math.floor(t.spent * TURRET.refundRate);
    items.push(button(`撤去`, `EN +${refund}`, () => { scene.removeTurret(slot); renderPrep(); }));
  } else {
    for (const [type, def] of Object.entries(TURRET.types)) {
      if (!scene.turretUnlocked(type)) continue; // 研究「タレット開発」で増える
      if (type === 'barrier' && scene.turrets.some((x) => x?.type === 'barrier')) continue; // バリアは1基まで
      items.push(button(def.name, `EN ${def.cost}`, () => {
        if (scene.build(slot, type)) selectedSlot = null;
        renderPrep();
      }, { disabled: !scene.canBuild(slot, type) }));
    }
  }
  items.push(button('閉じる', `残り EN ${scene.energy}`, () => { selectedSlot = null; renderPrep(); }));
  menu.replaceChildren(...items);
}
// タイトルの操作説明（スキルの使い方も）。PC とスマホで中身が変わる
function renderStartHint() {
  const box = $('start-hint');
  box.replaceChildren(controlsTable(input.touchMode));
}
renderStartHint();
addEventListener('pointerdown', (e) => {
  // 最初のタッチでスマホ用の操作に切り替わったら、説明も差し替える
  if (e.pointerType === 'touch' && !$('start').hidden) setTimeout(renderStartHint, 0);
}, { passive: true });

if (RANGE_MODE) {
  scene = new TestRange(sprites, computeLoadout(save.items, save.equipped, save.frame));
  $('start').hidden = true;
  $('btn-pause').hidden = false;
} else {
  newBattle(); // 出撃画面の背景として表示しておく
  showStart();
}

// ---------- 一時停止 ----------
let paused = false;

function pause(reason = '') {
  if (paused || !(inBattle() || RANGE_MODE)) return;
  paused = true;
  input.reset();
  input.enabled = false;
  $('overlay-text').textContent = reason;
  $('overlay').hidden = false;
}
function resume() {
  paused = false;
  $('help').hidden = true;
  helpPaused = false;
  input.reset();
  input.enabled = true;
  $('overlay').hidden = true;
  last = performance.now();
}

$('btn-pause').addEventListener('click', () => (paused ? resume() : pause()));

// ---------- 操作方法 ----------
// 戦闘中に開くとゲームを止め、閉じたら再開する（一時停止画面から開いた場合は一時停止のまま）
let helpPaused = false;
let helpTouch = null;
function openHelp() {
  if (inBattle() && !paused) {
    pause();
    $('overlay').hidden = true;
    helpPaused = true;
  }
  helpTouch = input.touchMode;
  renderHelp();
  $('help').hidden = false;
}
function renderHelp() {
  const sw = $('help').querySelector('.help-switch');
  sw.replaceChildren(
    ...[[false, 'PC'], [true, 'スマホ']].map(([t, name]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `chip-btn${helpTouch === t ? ' active' : ''}`;
      b.textContent = name;
      b.addEventListener('click', () => {
        helpTouch = t;
        renderHelp();
      });
      return b;
    }),
  );
  $('help-body').replaceChildren(controlsTable(helpTouch, { tips: true }));
}
function closeHelp() {
  $('help').hidden = true;
  if (helpPaused) {
    helpPaused = false;
    resume();
  } else if (paused) $('overlay').hidden = false;
}
$('btn-help').addEventListener('click', openHelp);
$('btn-pause-help').addEventListener('click', () => {
  $('overlay').hidden = true;
  openHelp();
});
$('btn-help-close').addEventListener('click', closeHelp);
$('btn-resume').addEventListener('click', resume);
addEventListener('blur', () => pause('ウィンドウから離れたため停止しました'));
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause('バックグラウンドに移ったため停止しました');
  sound.suspend(document.hidden);
});

// ---------- 音 ----------
// iPhone は画面に触れた瞬間にしか音を出せないので、最初の操作で音を有効にする
// 「指を離した」「押し終えた」「キーを押した」瞬間だけが、iPhone で音を許可されるタイミング（指を置いた瞬間 pointerdown は不可）
for (const ev of ['touchend', 'pointerup', 'click', 'keydown']) addEventListener(ev, () => sound.unlock(), { capture: true, passive: true });
// ボタンを押したときの小さな音
document.addEventListener('click', (e) => {
  const btn = e.target.closest?.('button');
  if (btn && !btn.disabled) sound.play('ui');
}, { capture: true });

/** 効果音・BGM の音量つまみ（タイトルと一時停止の画面に置く） */
function volumeControls() {
  const box = document.createElement('div');
  box.className = 'volume';
  for (const [kind, label] of [['sfx', '効果音'], ['bgm', 'BGM']]) {
    const row = document.createElement('label');
    const name = document.createElement('span');
    name.textContent = label;
    const r = document.createElement('input');
    r.type = 'range';
    r.min = '0';
    r.max = '10';
    r.step = '1';
    r.value = String(Math.round(sound.settings[kind] * 10));
    r.dataset.kind = kind;
    const val = document.createElement('b');
    const show = () => (val.textContent = r.value === '0' ? 'OFF' : r.value);
    show();
    r.addEventListener('input', () => {
      sound.unlock();
      sound.setVolume(kind, Number(r.value) / 10);
      show();
      // ほかの画面のつまみもそろえる
      for (const o of document.querySelectorAll(`.volume input[data-kind="${kind}"]`)) if (o !== r) { o.value = r.value; o.dispatchEvent(new Event('sync')); }
      if (kind === 'sfx') sound.play('ui', { gap: 0.08 });
    });
    r.addEventListener('sync', show);
    row.append(name, r, val);
    box.append(row);
  }
  return box;
}
$('start').querySelector('.panel').append(volumeControls());
$('overlay').querySelector('.panel').insertBefore(volumeControls(), $('btn-resume'));
addEventListener('resize', resize);
addEventListener('orientationchange', () => setTimeout(resize, 100));
// iOS は向きが変わった直後のサイズが確定しないことがあるため、少し後にも合わせ直す
addEventListener('resize', () => setTimeout(resize, 250));

// ---------- メインループ（固定間隔で更新） ----------
let last = performance.now();
let acc = 0;
let fps = 0;
let frames = 0;
let fpsTimer = 0;

function frame(now) {
  const elapsed = Math.min(0.25, (now - last) / 1000);
  last = now;

  if (input.consumePause()) (paused ? resume() : pause());
  for (const key of input.consumeDebug()) if (DEBUG) debugKey(key);

  if (!paused) {
    acc += elapsed;
    while (acc >= STEP) {
      scene.update(STEP, input);
      acc -= STEP;
    }
  }

  scene.draw(ctx, input, DEBUG);
  if (scene.lo?.skill) {
    const ready = Math.max(0, Math.min(1, 1 - scene.player.skillTimer / scene.lo.skill.cooldown));
    const btn = $('btn-skill');
    btn.style.setProperty('--ready', ready.toFixed(2));
    btn.classList.toggle('ready', ready >= 1);
  }
  screenCtx.drawImage(buffer, 0, 0, screen.width, screen.height);

  frames++;
  fpsTimer += elapsed;
  if (fpsTimer >= 0.5) {
    fps = Math.round(frames / fpsTimer);
    frames = 0;
    fpsTimer = 0;
    if (DEBUG) renderDebug();
  }
  requestAnimationFrame(frame);
}

// デバッグ用キー：N = 今のウェーブを片付ける（準備中なら即開始）、K = 拠点を壊す
function debugKey(key) {
  if (RANGE_MODE) return;
  if (key === 'KeyN') {
    if (scene.state === 'prep') scene.skipPrep();
    else if (scene.state === 'wave') {
      scene.spawnQueue.length = 0;
      for (const e of scene.enemies) e.dead = true;
    }
  }
  if (key === 'KeyK' && inBattle()) scene.baseHp = 0;
  if (key === 'KeyM' && inBattle()) { scene.energy += 100; renderPrep(); }
}

function renderDebug() {
  const p = scene.player;
  $('debug').textContent = [
    `FPS ${fps}  scale x${scale}  dpr ${devicePixelRatio}`,
    `音: ${sound.status}`,
    `viewport ${innerWidth}x${innerHeight}  touch ${input.touchMode}  rotated ${rotated}`,
    `moveX ${input.moveX}  jump ${input.jumpHeld}  boost ${input.boostHeld}`,
    `aim ${input.aim.x.toFixed(0)},${input.aim.y.toFixed(0)}  deg ${p.aimDeg.toFixed(0)}`,
    `player ${p.x.toFixed(0)},${p.y.toFixed(0)}  ground ${p.onGround}  energy ${p.boostEnergy.toFixed(0)}`,
    `state ${scene.state ?? 'range'}  enemies ${scene.enemies?.length ?? '-'}  bullets ${scene.bullets.length}  shots ${scene.enemyShots?.length ?? '-'}`,
    RANGE_MODE ? '' : 'keys: N = wave clear / K = base destroy / M = +100 energy',
  ].join('\n');
}

if (DEBUG) $('debug').hidden = false;
resize();
requestAnimationFrame(frame);

// 自動テストから状態を読めるようにする
window.__game = {
  get scene() { return scene; },
  input,
  get scale() { return scale; },
  get paused() { return paused; },
  get rotated() { return rotated; },
  startBattle,
  save,
  beginRun,
  enterNode,
  get run() { return save.run; },
};

// ---------- オフライン対応（ホーム画面に追加して遊べるように） ----------
// GitHub Pages や手元のサーバーでだけ有効にする（Artifact などの埋め込み表示では使わない）
if ('serviceWorker' in navigator && (location.hostname.endsWith('github.io') || location.hostname === 'localhost') && !params.has('nosw')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
