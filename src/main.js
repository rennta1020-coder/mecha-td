// 起動・画面の拡大・メインループ・一時停止の管理
import { VIEW_W, VIEW_H, STEP } from './config.js';
import { Input } from './input/input.js';
import { loadSprites } from './gfx/sprites.js';
import { TestRange } from './game/testRange.js';
import { Battle } from './game/battle.js';
import { STAGE1 } from './data/stage1.js';
import { ENEMY_NAMES } from './game/enemies.js';
import { TURRET } from './config.js';
import { loadSave, writeSave, addItems, refreshShop } from './save.js';
import { computeLoadout } from './game/loadout.js';
import { createGarage } from './ui/garage.js';
import { describeItem, RARITIES } from './data/parts.js';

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

// ---------- シーン ----------
let scene;
const inBattle = () => !RANGE_MODE && (scene.state === 'prep' || scene.state === 'wave');

// ---------- セーブとガレージ ----------
const save = loadSave();
const persist = () => writeSave(save);
const garage = createGarage($('garage'), save, persist, { debug: DEBUG });

function openGarage() {
  $('start').hidden = true;
  $('result').hidden = true;
  $('garage').hidden = false;
  garage.render();
}
function closeGarage() {
  $('garage').hidden = true;
  $('start').hidden = false;
}

function newBattle() {
  scene = new Battle(sprites, STAGE1, onBattleEvent, computeLoadout(save.items, save.equipped, save.frame));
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
    keepLoot(info);
    // 爆発を少し見せてから結果を出す
    setTimeout(() => showResult(info), type === 'lost' ? 1400 : 900);
  }
}

// 勝てば回収したパーツをすべて、負けたらレア度の高い順に2個だけ持ち帰る
function keepLoot(r) {
  const order = (it) => RARITIES.findIndex((x) => x.key === it.rarity);
  const kept = r.won ? r.loot : [...r.loot].sort((a, b) => order(b) - order(a) || b.ilvl - a.ilvl).slice(0, 2);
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

function showResult(r) {
  app.classList.add('menu');
  const title = $('result-title');
  title.textContent = r.won ? '防衛成功' : '拠点陥落';
  title.className = `title ${r.won ? 'win' : 'lose'}`;
  const min = Math.floor(r.time / 60);
  const sec = String(Math.floor(r.time % 60)).padStart(2, '0');
  const rows = [
    ['到達ウェーブ', `${r.wave} / ${r.total}`],
    ['撃破数', `${r.kills}`],
    ['拠点の残りHP', `${Math.ceil(r.baseHp)}`],
    ['自機の撃破された回数', `${r.deaths}`],
    ['命中率', `${Math.round(r.accuracy * 100)}%`],
    ['時間', `${min}:${sec}`],
    ['クレジット', `+${r.credits}${r.won ? '' : '（半分）'}`],
  ];
  if (r.cores) rows.push(['コア結晶', `+${r.cores}`]);
  const table = $('result-stats');
  table.replaceChildren(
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
  $('result').hidden = false;
}

function startBattle() {
  if (RANGE_MODE) return;
  newBattle();
  $('start').hidden = true;
  $('result').hidden = true;
  $('garage').hidden = true;
  app.classList.remove('menu');
  $('btn-pause').hidden = false;
  $('prep-ui').hidden = true;
  input.reset();
  scene.start();
}

$('btn-start').addEventListener('click', startBattle);
$('btn-garage').addEventListener('click', openGarage);
$('btn-result-garage').addEventListener('click', openGarage);
$('btn-garage-back').addEventListener('click', closeGarage);
$('btn-garage-sortie').addEventListener('click', () => {
  $('garage').hidden = true;
  startBattle();
});
$('btn-retry').addEventListener('click', startBattle);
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
      items.push(button(`強化 Lv${t.level + 1}`, `EN ${cost}`, () => { scene.upgradeTurret(slot); renderPrep(); }, { disabled: !scene.canUpgrade(slot) }));
    } else {
      items.push(button('強化', '最大レベル', () => {}, { disabled: true }));
    }
    const refund = Math.floor(t.spent * TURRET.refundRate);
    items.push(button(`撤去`, `EN +${refund}`, () => { scene.removeTurret(slot); renderPrep(); }));
  } else {
    for (const [type, def] of Object.entries(TURRET.types)) {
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
$('start-hint').textContent = input.touchMode
  ? '左下で移動、画面タップで照準、右下でジャンプ・ブースト。射撃は自動です。'
  : 'A / D で移動、マウスで照準、Space でジャンプ、Shift でブースト。射撃は自動です。';

if (RANGE_MODE) {
  scene = new TestRange(sprites, computeLoadout(save.items, save.equipped, save.frame));
  $('start').hidden = true;
  $('btn-pause').hidden = false;
} else {
  newBattle(); // 出撃画面の背景として表示しておく
  app.classList.add('menu');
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
  input.reset();
  input.enabled = true;
  $('overlay').hidden = true;
  last = performance.now();
}

$('btn-pause').addEventListener('click', () => (paused ? resume() : pause()));
$('btn-resume').addEventListener('click', resume);
addEventListener('blur', () => pause('ウィンドウから離れたため停止しました'));
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause('バックグラウンドに移ったため停止しました');
});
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
};
