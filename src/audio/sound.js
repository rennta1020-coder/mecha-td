// 効果音と BGM。音源ファイルは使わず、Web Audio でその場で合成する
// iPhone は「画面に触れた瞬間」でないと音を出せないので、最初の操作で unlock() する

const SETTINGS_KEY = 'mecha-td-sound';
const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12); // MIDI ノート番号 → 周波数

class Sound {
  constructor() {
    this.ctx = null;
    this.settings = { sfx: 0.7, bgm: 0.5 };
    try {
      Object.assign(this.settings, JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}'));
    } catch {}
    this.last = {}; // 同じ音の連打を間引くための最終再生時刻
    this.voices = 0;
    this.track = null;
    this.wanted = null; // unlock 前に頼まれた BGM
  }

  /**
   * 音を鳴らせる状態にする。iPhone の Safari は「指を離した瞬間」「ボタンを押し終えた瞬間」「キーを押した瞬間」の中でしか
   * 音の再生を許さないので、そのイベント（touchend・pointerup・click・keydown）の中から呼ぶ。
   * 何度呼んでもよい：再生中でなければ（一時停止 suspended・中断 interrupted のどちらでも）再開を試みる。
   */
  unlock() {
    try {
      if (!this.ctx) this.#create();
      if (!this.ctx) return;
      if (this.ctx.state !== 'running') {
        const p = this.ctx.resume();
        if (p && p.catch) p.catch(() => {}); // 許可されなかったときは、次の操作でもう一度試す
        // iPhone では、許可された操作の中で実際に音を1つ鳴らすと確実に動き出す（無音のごく短い音）
        const src = this.ctx.createBufferSource();
        src.buffer = this.ctx.createBuffer(1, 1, this.ctx.sampleRate);
        src.connect(this.ctx.destination);
        src.start(0);
      }
      this.lastError = '';
    } catch (e) {
      // 準備に失敗しても、ゲームは止めない。次の操作でもう一度最初から作り直す
      this.lastError = String(e?.message ?? e);
      this.ctx = null;
    }
  }

  #create() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) {
      this.lastError = 'この端末は Web Audio に対応していません';
      return;
    }
    const ctx = new AC();
    const master = ctx.createGain();
    master.connect(ctx.destination);
    // 効果音と BGM は別々に音量を変えられるように
    const sfxBus = ctx.createGain();
    const bgmBus = ctx.createGain();
    // 効果音が重なっても割れないように軽く圧縮
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 6;
    sfxBus.connect(comp).connect(master);
    bgmBus.connect(master);
    const noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // すべて作り終えてから使い始める（途中で失敗したら、中途半端な状態を残さない）
    Object.assign(this, { ctx, master, sfxBus, bgmBus, noiseBuf });
    this.voices = 0;
    this.#applyVolume();
    if (this.wanted) {
      const w = this.wanted;
      this.track = null;
      this.music(w);
    }
  }

  /** 音の状態（デバッグ表示用） */
  get status() {
    if (!this.ctx) return this.lastError ? `エラー: ${this.lastError}` : '未開始（画面をタップすると開始）';
    return `${this.ctx.state}${this.lastError ? ` / エラー: ${this.lastError}` : ''} / 音数 ${this.voices} / BGM ${this.track?.name ?? 'なし'}`;
  }

  get ready() {
    return !!this.ctx && this.ctx.state === 'running';
  }

  setVolume(kind, v) {
    this.settings[kind] = Math.max(0, Math.min(1, v));
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings));
    } catch {}
    this.#applyVolume();
  }

  #applyVolume() {
    if (!this.ctx) return;
    // 人の耳に合わせて2乗で効かせる
    this.sfxBus.gain.value = this.settings.sfx ** 2 * 0.9;
    this.bgmBus.gain.value = this.settings.bgm ** 2 * 0.55;
  }

  /**
   * タブやアプリが隠れたら音量を0に、戻ったら元に戻す。
   * 以前は音の仕組みごと止めて（suspend）いたが、iPhone ではそのまま「中断」状態になって戻らないことがあるため、
   * 止めずに音量だけ下げる。戻ったときに止まっていたら、次のタップの unlock() で再開する。
   */
  suspend(on) {
    if (!this.ctx) return;
    try {
      this.master.gain.cancelScheduledValues(0);
      this.master.gain.value = on ? 0 : 1;
      if (!on && this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    } catch {}
  }

  // ---------- 音の部品 ----------
  #tone({ type = 'square', f0, f1 = f0, dur = 0.1, vol = 0.2, at = 0, attack = 0.004, bus = this.sfxBus, detune = 0 }) {
    const c = this.ctx;
    const t = c.currentTime + at;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.detune.value = detune;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(bus);
    o.start(t);
    o.stop(t + dur + 0.02);
    this.voices++;
    o.onended = () => this.voices--;
  }

  #noise({ dur = 0.15, vol = 0.2, at = 0, filter = 'lowpass', f0 = 4000, f1 = f0, q = 0.7, bus = this.sfxBus }) {
    const c = this.ctx;
    const t = c.currentTime + at;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    const bq = c.createBiquadFilter();
    bq.type = filter;
    bq.Q.value = q;
    bq.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) bq.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bq).connect(g).connect(bus);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
    this.voices++;
    src.onended = () => this.voices--;
  }

  /** 効果音。gap 秒以内の同じ音は鳴らさない（連射でうるさくならないように） */
  play(name, opts = {}) {
    if (!this.ready || this.settings.sfx <= 0) return;
    const now = this.ctx.currentTime;
    const gap = opts.gap ?? GAPS[name] ?? 0.03;
    if (now - (this.last[name] ?? -1) < gap) return;
    if (this.voices > 48 && !IMPORTANT.has(name)) return;
    this.last[name] = now;
    const fn = SFX[name];
    try {
      if (fn) fn(this, opts);
    } catch (e) {
      this.lastError = String(e?.message ?? e);
    }
  }

  // SFX 定義から使う
  tone(o) {
    this.#tone(o);
  }
  noise(o) {
    this.#noise(o);
  }

  // ---------- BGM ----------
  /** name: 'menu' | 'battle' | 'boss' | null（止める） */
  music(name) {
    this.wanted = name;
    if (!this.ctx) return;
    if (this.track?.name === name) return;
    if (this.track) {
      clearInterval(this.track.timer);
      const g = this.track.gain;
      g.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.25); // ふわっと消す
      setTimeout(() => g.disconnect(), 1500);
      this.track = null;
    }
    const song = SONGS[name];
    if (!song) return;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.0001;
    gain.gain.setTargetAtTime(1, this.ctx.currentTime, 0.4);
    gain.connect(this.bgmBus);
    const tr = { name, gain, step: 0, next: this.ctx.currentTime + 0.1, song };
    // 少し先までの音符を前もって予約する（タイマーのずれで音がもたつかないように）
    tr.timer = setInterval(() => this.#schedule(tr), 50);
    this.track = tr;
    this.#schedule(tr);
  }

  #schedule(tr) {
    const c = this.ctx;
    if (c.state !== 'running') {
      tr.next = c.currentTime + 0.1;
      return;
    }
    const spb = 60 / tr.song.bpm / 4; // 16分音符の長さ
    while (tr.next < c.currentTime + 0.2) {
      const at = tr.next - c.currentTime;
      tr.song.step(this, tr.step, at, spb, tr.gain);
      tr.step++;
      tr.next += spb;
    }
  }
}

// 連打を間引く間隔（秒）
const GAPS = { shoot: 0.05, hit: 0.035, turret: 0.09, enemyShot: 0.12, explode: 0.06, kill: 0.05, baseHit: 0.15, hurt: 0.12, jump: 0.1, ui: 0.04 };
// 声数が多くても必ず鳴らす音
const IMPORTANT = new Set(['bossWarn', 'win', 'lose', 'wave', 'skill', 'loot', 'secondWind']);

// レア度ごとの「きらめき」：レジェンダリー以上の発射音に重ねる
function sparkle(s, r, at = 0) {
  if (r === 4) s.tone({ type: 'triangle', f0: 1760, f1: 2400, dur: 0.06, vol: 0.05, at });
  if (r === 5) {
    const base = [1568, 1976, 2349, 2637][Math.floor(Math.random() * 4)];
    s.tone({ type: 'sine', f0: base, dur: 0.12, vol: 0.06, at });
    s.tone({ type: 'sine', f0: base * 1.5, dur: 0.1, vol: 0.04, at: at + 0.035 });
  }
}

const SFX = {
  // 主武器：見た目（look）ごとに音を変える。r はレア度
  shoot(s, { look = 'mg', r = 0 }) {
    const v = 0.11;
    switch (look) {
      case 'laser':
      case 'pulse':
        s.tone({ type: 'sawtooth', f0: 1800, f1: 500, dur: 0.07, vol: v * 0.8 });
        break;
      case 'railgun':
        s.tone({ type: 'sawtooth', f0: 3000, f1: 120, dur: 0.35, vol: v * 1.3 });
        s.noise({ dur: 0.25, vol: 0.12, filter: 'highpass', f0: 3000, f1: 800 });
        break;
      case 'plasma':
        s.tone({ type: 'sine', f0: 900, f1: 200, dur: 0.16, vol: v * 1.4 });
        break;
      case 'sniper':
        s.noise({ dur: 0.22, vol: 0.22, f0: 5000, f1: 300 });
        s.tone({ type: 'square', f0: 220, f1: 60, dur: 0.12, vol: v });
        break;
      case 'shotgun':
        s.noise({ dur: 0.2, vol: 0.25, f0: 3000, f1: 200 });
        break;
      case 'rocket':
        s.noise({ dur: 0.3, vol: 0.16, filter: 'bandpass', f0: 600, f1: 1500, q: 2 });
        break;
      case 'flamer':
        s.noise({ dur: 0.12, vol: 0.07, filter: 'bandpass', f0: 900, q: 0.8 });
        break;
      case 'blade':
        s.noise({ dur: 0.14, vol: 0.12, filter: 'bandpass', f0: 1200, f1: 4000, q: 3 });
        s.tone({ type: 'sine', f0: 600, f1: 1200, dur: 0.12, vol: 0.05 });
        break;
      case 'pile':
        s.tone({ type: 'square', f0: 140, f1: 40, dur: 0.18, vol: 0.2 });
        s.noise({ dur: 0.12, vol: 0.2, f0: 2500, f1: 300 });
        break;
      default: // マシンガン・ライフル・ガトリング
        s.noise({ dur: 0.05, vol: 0.14, filter: 'highpass', f0: 1500 });
        s.tone({ type: 'square', f0: 420, f1: 140, dur: 0.045, vol: v * 0.6 });
    }
    sparkle(s, r);
  },
  sub(s, { look }) {
    if (look === 'missile' || look === 'micro') s.noise({ dur: 0.35, vol: 0.12, filter: 'bandpass', f0: 500, f1: 2000, q: 1.5 });
    else if (look === 'drone') s.tone({ type: 'sine', f0: 1500, f1: 900, dur: 0.05, vol: 0.05 });
    else s.tone({ type: 'square', f0: 260, f1: 110, dur: 0.12, vol: 0.1 }); // ポンッ
  },
  hit(s, { crit = false }) {
    s.noise({ dur: 0.04, vol: crit ? 0.13 : 0.07, filter: 'bandpass', f0: crit ? 3200 : 2000, q: 2 });
    if (crit) s.tone({ type: 'square', f0: 1400, f1: 900, dur: 0.05, vol: 0.05 });
  },
  shieldBlock(s) {
    s.tone({ type: 'triangle', f0: 1200, f1: 1100, dur: 0.06, vol: 0.06 });
  },
  explode(s, { big = false }) {
    s.noise({ dur: big ? 0.9 : 0.4, vol: big ? 0.4 : 0.22, f0: big ? 1600 : 2200, f1: 60 });
    s.tone({ type: 'sine', f0: big ? 110 : 140, f1: 35, dur: big ? 0.7 : 0.3, vol: big ? 0.35 : 0.18 });
  },
  kill(s) {
    s.noise({ dur: 0.3, vol: 0.16, f0: 2400, f1: 100 });
  },
  turret(s) {
    s.tone({ type: 'square', f0: 700, f1: 300, dur: 0.035, vol: 0.035 });
  },
  enemyShot(s) {
    s.tone({ type: 'square', f0: 300, f1: 180, dur: 0.06, vol: 0.04 });
  },
  hurt(s) {
    s.tone({ type: 'square', f0: 300, f1: 80, dur: 0.18, vol: 0.13 });
  },
  baseHit(s) {
    s.tone({ type: 'sine', f0: 90, f1: 40, dur: 0.25, vol: 0.25 });
    s.noise({ dur: 0.15, vol: 0.1, f0: 800, f1: 100 });
  },
  jump(s) {
    s.tone({ type: 'square', f0: 260, f1: 520, dur: 0.08, vol: 0.05 });
  },
  boost(s) {
    s.noise({ dur: 0.2, vol: 0.07, filter: 'bandpass', f0: 800, f1: 1600, q: 1.2 });
  },
  dodge(s) {
    s.tone({ type: 'sine', f0: 1200, f1: 2000, dur: 0.08, vol: 0.06 });
  },
  skill(s) {
    for (let i = 0; i < 4; i++) s.tone({ type: 'sawtooth', f0: NOTE(64 + i * 4), dur: 0.12, vol: 0.07, at: i * 0.045 });
    s.tone({ type: 'sine', f0: 200, f1: 1600, dur: 0.4, vol: 0.08 });
  },
  build(s) {
    s.tone({ type: 'square', f0: 330, dur: 0.06, vol: 0.06 });
    s.tone({ type: 'square', f0: 660, dur: 0.08, vol: 0.06, at: 0.06 });
  },
  loot(s, { r = 0 }) {
    // レア度が高いほど音が増えて高くなる
    const notes = [[76], [76, 79], [76, 79, 83], [76, 80, 83, 88], [72, 76, 79, 84, 88], [72, 76, 79, 84, 88, 91, 96]][r];
    notes.forEach((n, i) => s.tone({ type: r >= 4 ? 'triangle' : 'square', f0: NOTE(n), dur: 0.14 + (r >= 4 ? 0.1 : 0), vol: 0.06, at: i * 0.06 }));
    if (r === 5) for (let i = 0; i < 6; i++) s.tone({ type: 'sine', f0: NOTE(96 + ((i * 5) % 12)), dur: 0.2, vol: 0.03, at: 0.4 + i * 0.05 });
  },
  wave(s) {
    s.tone({ type: 'sawtooth', f0: NOTE(57), dur: 0.18, vol: 0.08 });
    s.tone({ type: 'sawtooth', f0: NOTE(64), dur: 0.3, vol: 0.08, at: 0.16 });
  },
  bossWarn(s) {
    for (let i = 0; i < 6; i++) s.tone({ type: 'square', f0: i % 2 ? 520 : 690, dur: 0.24, vol: 0.08, at: i * 0.26 });
  },
  win(s) {
    [60, 64, 67, 72, 67, 72, 76].forEach((n, i) => s.tone({ type: 'square', f0: NOTE(n), dur: i === 6 ? 0.6 : 0.14, vol: 0.08, at: i * 0.12 }));
  },
  lose(s) {
    [67, 63, 60, 55].forEach((n, i) => s.tone({ type: 'triangle', f0: NOTE(n), dur: i === 3 ? 0.8 : 0.25, vol: 0.12, at: i * 0.24 }));
  },
  secondWind(s) {
    s.tone({ type: 'sine', f0: 400, f1: 1600, dur: 0.35, vol: 0.1 });
  },
  ui(s) {
    s.tone({ type: 'square', f0: 880, dur: 0.035, vol: 0.04 });
  },
  uiBack(s) {
    s.tone({ type: 'square', f0: 520, dur: 0.035, vol: 0.04 });
  },
  card(s) {
    s.tone({ type: 'triangle', f0: NOTE(79), dur: 0.08, vol: 0.06 });
    s.tone({ type: 'triangle', f0: NOTE(86), dur: 0.16, vol: 0.06, at: 0.07 });
  },
};

// ---------- 曲（16分音符単位の簡単なシーケンサー） ----------
// 音色は矩形波・三角波のチップチューン風。g は曲ごとの音量ノード
function bassAndArp({ bpm, bass, arp, lead, drums, leadVol = 0.035 }) {
  const len = bass.length * 4;
  return {
    bpm,
    step(s, i, at, spb, g) {
      const k = i % len;
      const beat = Math.floor(k / 4);
      if (k % 4 === 0 || (drums === 'drive' && k % 2 === 0)) {
        const n = bass[beat % bass.length];
        if (n) s.tone({ type: 'triangle', f0: NOTE(n), dur: spb * (drums === 'drive' ? 1.7 : 3.6), vol: 0.16, at, bus: g });
      }
      const chord = arp[Math.floor(beat / 4) % arp.length];
      if (chord) s.tone({ type: 'square', f0: NOTE(chord[k % chord.length]), dur: spb * 0.8, vol: 0.022, at, bus: g });
      if (lead) {
        const n = lead[k % lead.length];
        if (n) s.tone({ type: 'square', f0: NOTE(n), dur: spb * 1.9, vol: leadVol, at, bus: g, detune: 6 });
      }
      if (drums) {
        if (k % 8 === 0) s.tone({ type: 'sine', f0: 140, f1: 40, dur: 0.12, vol: 0.22, at, bus: g }); // キック
        if (k % 8 === 4) s.noise({ dur: 0.1, vol: 0.09, filter: 'bandpass', f0: 1800, q: 0.8, at, bus: g }); // スネア
        if (k % 2 === 1) s.noise({ dur: 0.03, vol: 0.03, filter: 'highpass', f0: 7000, at, bus: g }); // ハイハット
      }
    },
  };
}

const SONGS = {
  // ガレージ・マップ：ゆったりした分散和音
  menu: bassAndArp({
    bpm: 92,
    bass: [45, 0, 0, 0, 41, 0, 0, 0, 43, 0, 0, 0, 40, 0, 0, 0],
    arp: [[69, 72, 76, 79], [65, 69, 72, 76], [67, 71, 74, 79], [64, 67, 71, 76]],
  }),
  // 通常の戦闘：疾走感のあるマイナー調
  battle: bassAndArp({
    bpm: 140,
    bass: [45, 45, 45, 45, 41, 41, 41, 41, 43, 43, 43, 43, 40, 40, 44, 44],
    arp: [[57, 64, 69, 72], [53, 60, 65, 69], [55, 62, 67, 71], [52, 59, 64, 68]],
    lead: [
      81, 0, 0, 79, 0, 0, 76, 0, 77, 0, 76, 0, 74, 0, 72, 0,
      77, 0, 0, 76, 0, 0, 72, 0, 74, 0, 72, 0, 69, 0, 0, 0,
      79, 0, 0, 77, 0, 0, 74, 0, 76, 0, 74, 0, 71, 0, 72, 0,
      76, 0, 0, 74, 0, 0, 71, 0, 68, 0, 71, 0, 76, 0, 0, 0,
    ],
    drums: 'normal',
  }),
  // ボス戦：低く重く、刻みが速い
  boss: bassAndArp({
    bpm: 156,
    bass: [40, 40, 40, 40, 41, 41, 41, 41, 40, 40, 40, 40, 43, 43, 42, 42],
    arp: [[52, 55, 58, 64], [53, 56, 60, 65], [52, 55, 58, 64], [55, 58, 62, 66]],
    lead: [
      76, 0, 76, 0, 77, 0, 76, 0, 74, 0, 0, 0, 70, 0, 0, 0,
      76, 0, 76, 0, 79, 0, 77, 0, 76, 0, 0, 0, 82, 0, 0, 0,
    ],
    leadVol: 0.03,
    drums: 'drive',
  }),
};

export const sound = new Sound();
