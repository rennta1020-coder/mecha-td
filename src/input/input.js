// 入力をデバイスに依存しない形（移動量・照準座標・ボタン）にまとめる。
// ゲーム側は moveX / aim / jump / boost / pause だけを見ればよい。

import { VIEW_W, VIEW_H } from '../config.js';

const LEFT_KEYS = ['KeyA', 'ArrowLeft'];
const RIGHT_KEYS = ['KeyD', 'ArrowRight'];
const JUMP_KEYS = ['KeyW', 'Space', 'ArrowUp'];
const BOOST_KEYS = ['ShiftLeft', 'ShiftRight'];
const BLOCK_DEFAULT = new Set([...LEFT_KEYS, ...RIGHT_KEYS, ...JUMP_KEYS, 'ArrowDown']);

export class Input {
  constructor({ canvas, touchUi, pad, jumpBtn, boostBtn, skillBtn, toLocal }) {
    this.canvas = canvas;
    // 画面上の座標（clientX/Y）→ ゲームの入れ物 #app 内の座標。回転表示のときに補正が入る
    this.toLocal = toLocal ?? ((x, y) => ({ x, y }));
    this.touchUi = touchUi;
    this.pad = pad;
    this.jumpBtn = jumpBtn;
    this.boostBtn = boostBtn;
    this.skillBtn = skillBtn;
    this.skillQueued = false;

    this.keys = new Set();
    this.padDir = 0;
    this.padPointer = null;
    this.aimPointer = null;
    this.jumpPointer = null;
    this.boostPointer = null;

    this.aim = { x: 260, y: 150 }; // ゲーム座標
    this.aimActive = false; // 照準を一度でも操作したか
    this.jumpQueued = false;
    this.pauseQueued = false;
    this.debugQueue = []; // ?debug=1 のときだけ使うキー
    this.touchMode = false;
    this.lastPointerType = 'none';
    this.enabled = true;

    this.#bindKeyboard();
    this.#bindPointer();
    this.#bindTouchUi();

    const forceTouch = new URLSearchParams(location.search).get('touch') === '1';
    if (forceTouch || matchMedia('(pointer: coarse)').matches) this.setTouchMode(true);
  }

  // ---------- ゲーム側から読む値 ----------
  get moveX() {
    const left = LEFT_KEYS.some((k) => this.keys.has(k));
    const right = RIGHT_KEYS.some((k) => this.keys.has(k));
    let key = 0;
    if (left && !right) key = -1;
    if (right && !left) key = 1;
    return this.padDir !== 0 ? this.padDir : key;
  }
  get jumpHeld() {
    return JUMP_KEYS.some((k) => this.keys.has(k)) || this.jumpPointer !== null;
  }
  get boostHeld() {
    return BOOST_KEYS.some((k) => this.keys.has(k)) || this.boostPointer !== null;
  }
  consumeJump() {
    const j = this.jumpQueued;
    this.jumpQueued = false;
    return j;
  }
  consumeSkill() {
    const k = this.skillQueued;
    this.skillQueued = false;
    return k;
  }
  consumeDebug() {
    return this.debugQueue.splice(0);
  }
  consumePause() {
    const p = this.pauseQueued;
    this.pauseQueued = false;
    return p;
  }

  /** 押しっぱなしの状態とタッチの追跡をすべて解除する（ポーズ・フォーカス喪失時） */
  reset() {
    this.keys.clear();
    this.padDir = 0;
    this.padPointer = this.aimPointer = this.jumpPointer = this.boostPointer = null;
    this.jumpQueued = false;
    this.skillQueued = false;
    this.skillPointer = null;
    this.skillBtn?.classList.remove('on');
    this.pad.dataset.dir = '0';
    this.jumpBtn.classList.remove('on');
    this.boostBtn.classList.remove('on');
  }

  setTouchMode(on) {
    const changed = this.touchMode !== on;
    this.touchMode = on;
    this.touchUi.hidden = !on;
    if (changed) this.onTouchModeChange?.();
  }

  // ---------- 内部 ----------
  /** 要素の中心を #app 内の座標で返す（回転していても中心は中心に写る） */
  #localCenter(el) {
    const r = el.getBoundingClientRect();
    return this.toLocal(r.left + r.width / 2, r.top + r.height / 2);
  }

  #toGame(clientX, clientY) {
    const p = this.toLocal(clientX, clientY);
    const c = this.#localCenter(this.canvas);
    const w = this.canvas.offsetWidth;
    const h = this.canvas.offsetHeight;
    return {
      x: ((p.x - (c.x - w / 2)) / w) * VIEW_W,
      y: ((p.y - (c.y - h / 2)) / h) * VIEW_H,
    };
  }

  #setAim(clientX, clientY) {
    const p = this.#toGame(clientX, clientY);
    // 画面外は最後の有効位置を使う（少しはみ出すのは許す）
    if (p.x < -20 || p.x > VIEW_W + 20 || p.y < -20 || p.y > VIEW_H + 20) return;
    this.aim.x = Math.max(0, Math.min(VIEW_W, p.x));
    this.aim.y = Math.max(0, Math.min(VIEW_H, p.y));
    this.aimActive = true;
  }

  #bindKeyboard() {
    addEventListener('keydown', (e) => {
      if (e.target.closest?.('input, select, textarea')) return; // 入力欄での文字入力はゲーム操作にしない
      if (e.code === 'Escape') {
        this.pauseQueued = true;
        return;
      }
      if (BLOCK_DEFAULT.has(e.code)) e.preventDefault();
      if (['KeyN', 'KeyK', 'KeyM'].includes(e.code) && !e.repeat) this.debugQueue.push(e.code);
      if (e.code === 'KeyQ' && !e.repeat && this.enabled) this.skillQueued = true;
      if (!this.enabled) return;
      if (JUMP_KEYS.includes(e.code) && !e.repeat) this.jumpQueued = true;
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
  }

  #bindPointer() {
    // 照準：マウスはカーソル追従、タッチは操作部以外を触った指で指定
    addEventListener('pointerdown', (e) => {
      this.lastPointerType = e.pointerType;
      if (e.pointerType === 'touch' && !this.touchMode) this.setTouchMode(true);
      if (!this.enabled) return;
      if (e.target.closest('#touch-ui, #btn-pause, #btn-help, #help, #prep-ui, #overlay, .screen, #toast')) return;
      if (e.pointerType === 'mouse') {
        if (e.button === 2) this.skillQueued = true; // 右クリックでスキル
        this.#setAim(e.clientX, e.clientY);
        return;
      }
      if (this.aimPointer === null) {
        this.aimPointer = e.pointerId;
        this.#setAim(e.clientX, e.clientY);
      }
    });
    addEventListener('pointermove', (e) => {
      if (!this.enabled) return;
      if (e.pointerType === 'mouse' && e.target.closest('#touch-ui, #btn-pause, #btn-help, #help, #prep-ui, #overlay, .screen, #toast') === null) {
        this.#setAim(e.clientX, e.clientY);
      } else if (e.pointerId === this.aimPointer) {
        this.#setAim(e.clientX, e.clientY);
      }
    });
    const release = (e) => {
      if (e.pointerId === this.aimPointer) this.aimPointer = null; // 指を離しても照準位置は維持
    };
    addEventListener('pointerup', release);
    addEventListener('pointercancel', release);

    // ブラウザ既定の動作（右クリックメニュー、iOSのピンチ等）を止める
    addEventListener('contextmenu', (e) => e.preventDefault());
    for (const t of ['gesturestart', 'gesturechange', 'gestureend']) {
      addEventListener(t, (e) => e.preventDefault());
    }
    addEventListener('dblclick', (e) => e.preventDefault());
  }

  #bindTouchUi() {
    // 左右パッド：指の位置で方向を決め、滑らせても追従する
    const updatePad = (e) => {
      const c = this.#localCenter(this.pad);
      const dx = this.toLocal(e.clientX, e.clientY).x - c.x;
      const dead = this.pad.offsetWidth * 0.12;
      this.padDir = dx < -dead ? -1 : dx > dead ? 1 : 0;
      this.pad.dataset.dir = String(this.padDir);
    };
    this.pad.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (!this.enabled) return;
      this.padPointer = e.pointerId;
      this.pad.setPointerCapture?.(e.pointerId);
      updatePad(e);
    });
    this.pad.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.padPointer) updatePad(e);
    });
    const padUp = (e) => {
      if (e.pointerId !== this.padPointer) return;
      this.padPointer = null;
      this.padDir = 0;
      this.pad.dataset.dir = '0';
    };
    this.pad.addEventListener('pointerup', padUp);
    this.pad.addEventListener('pointercancel', padUp);
    this.pad.addEventListener('lostpointercapture', padUp);

    // ボタン：押している間だけ有効
    const holdButton = (btn, field, onPress) => {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (!this.enabled) return;
        this[field] = e.pointerId;
        btn.setPointerCapture?.(e.pointerId);
        btn.classList.add('on');
        onPress?.();
      });
      const up = (e) => {
        if (e.pointerId !== this[field]) return;
        this[field] = null;
        btn.classList.remove('on');
      };
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointercancel', up);
      btn.addEventListener('lostpointercapture', up);
    };
    holdButton(this.jumpBtn, 'jumpPointer', () => (this.jumpQueued = true));
    holdButton(this.boostBtn, 'boostPointer');
    if (this.skillBtn) holdButton(this.skillBtn, 'skillPointer', () => (this.skillQueued = true));
  }
}
