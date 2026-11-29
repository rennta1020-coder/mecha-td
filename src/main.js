// 起動・画面の拡大・メインループ・一時停止の管理
import { VIEW_W, VIEW_H, STEP } from './config.js';
import { Input } from './input/input.js';
import { loadSprites } from './gfx/sprites.js';
import { TestRange } from './game/testRange.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const DEBUG = params.get('debug') === '1';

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
  toLocal,
});
input.onTouchModeChange = resize;

const sprites = loadSprites();
const scene = new TestRange(sprites);

// ---------- 一時停止・横向き案内 ----------
let paused = false;

function pause(reason = '') {
  if (paused) return;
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

  if (!paused) {
    acc += elapsed;
    while (acc >= STEP) {
      scene.update(STEP, input);
      acc -= STEP;
    }
  }

  scene.draw(ctx, input, DEBUG);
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

function renderDebug() {
  const p = scene.player;
  $('debug').textContent = [
    `FPS ${fps}  scale x${scale}  dpr ${devicePixelRatio}`,
    `viewport ${innerWidth}x${innerHeight}  touch ${input.touchMode}  rotated ${rotated}`,
    `moveX ${input.moveX}  jump ${input.jumpHeld}  boost ${input.boostHeld}`,
    `aim ${input.aim.x.toFixed(0)},${input.aim.y.toFixed(0)}  deg ${p.aimDeg.toFixed(0)}`,
    `player ${p.x.toFixed(0)},${p.y.toFixed(0)}  ground ${p.onGround}  energy ${p.boostEnergy.toFixed(0)}`,
    `bullets ${scene.bullets.length}  particles ${scene.particles.length}`,
  ].join('\n');
}

if (DEBUG) $('debug').hidden = false;
resize();
requestAnimationFrame(frame);

// 自動テストから状態を読めるようにする
window.__game = { scene, input, get scale() { return scale; }, get paused() { return paused; }, get rotated() { return rotated; } };
