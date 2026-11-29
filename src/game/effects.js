// 火花・爆発・画面の揺れ。レア武器の軌跡・光の輪・電撃もここで描く

// レア度ごとの光の色（コモン〜ユニーク）。ユニークは虹色なので rainbow() を使う
export const RARITY_GLOW = ['#fff4d6', '#5ee08a', '#5aa8ff', '#c27bff', '#ff9d2e', '#ffe14d'];
/** 虹色。h は 0〜1 の色相（時間や位置をずらして流れるように） */
export function rainbow(h) {
  return `hsl(${Math.round((((h % 1) + 1) % 1) * 360)}, 100%, 66%)`;
}
export class Effects {
  constructor() {
    this.particles = [];
    this.shakeTime = 0;
    this.shakePower = 0;
    this.rings = [];
    this.bolts = [];
  }

  /** 光の輪（レジェンダリー以上の命中・マズル）。color が 'rainbow' なら虹色 */
  ring(x, y, radius, color, life = 0.25) {
    if (this.rings.length < 40) this.rings.push({ x, y, r: radius, color, life, max: life });
  }

  /** 電撃（連鎖の固有効果） */
  bolt(x1, y1, x2, y2, color = '#a8f0ff') {
    const pts = [];
    const n = Math.max(3, Math.round(Math.hypot(x2 - x1, y2 - y1) / 8));
    for (let i = 0; i <= n; i++) {
      const j = i === 0 || i === n ? 0 : (Math.random() - 0.5) * 8;
      pts.push({ x: x1 + ((x2 - x1) * i) / n, y: y1 + ((y2 - y1) * i) / n + j });
    }
    this.bolts.push({ pts, color, life: 0.14 });
  }

  /** ふわっと漂う光の粒（重力なし）。rainbow: true で虹色に移ろう */
  glow(x, y, color, opts = {}) {
    if (this.particles.length > 700) return;
    const a = Math.random() * Math.PI * 2;
    const sp = opts.speed ?? 20;
    this.particles.push({
      x, y, vx: Math.cos(a) * sp + (opts.vx ?? 0), vy: Math.sin(a) * sp + (opts.vy ?? 0), g: opts.g ?? 0,
      life: opts.life ?? 0.35, max: opts.life ?? 0.35, color, size: opts.size ?? 1, rainbow: !!opts.rainbow, hue: Math.random(), twinkle: !!opts.twinkle,
    });
  }

  /** レア度に応じた命中の演出。r: 0〜5 */
  rarityHit(x, y, r, crit) {
    if (r < 2) return;
    const c = RARITY_GLOW[r];
    if (r < 5) {
      for (let i = 0; i < r; i++) this.glow(x, y, c, { speed: 40 + r * 10, life: 0.25 });
    }
    if (r >= 4) this.ring(x, y, crit ? 14 : 9, r === 5 ? 'rainbow' : c, 0.2);
    if (r === 5) {
      // 虹色の星くず：放射状に飛び散り、またたきながら消える
      for (let i = 0; i < (crit ? 14 : 8); i++) this.glow(x, y, null, { speed: 50 + Math.random() * 50, life: 0.45, rainbow: true, twinkle: true, size: Math.random() < 0.3 ? 2 : 1 });
    }
  }

  spark(x, y, n, color, speed = 90) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 30 + Math.random() * speed;
      this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, life: 0.25 + Math.random() * 0.3, color, size: 1 });
    }
  }

  explode(x, y) {
    this.spark(x, y, 10, '#ffd44d', 120);
    this.spark(x, y, 8, '#ff8a5c', 80);
    for (let i = 0; i < 5; i++) {
      // 破片
      this.particles.push({
        x, y, vx: (Math.random() - 0.5) * 140, vy: -60 - Math.random() * 90,
        life: 0.6 + Math.random() * 0.4, color: '#4a5061', size: 2,
      });
    }
    this.flashes ??= [];
    this.flashes.push({ x, y, life: 0.12 });
  }

  shake(power, time) {
    this.shakePower = Math.max(this.shakePower, power);
    this.shakeTime = Math.max(this.shakeTime, time);
  }

  update(dt) {
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += (p.g ?? 300) * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const r of this.rings) r.life -= dt;
    this.rings = this.rings.filter((r) => r.life > 0);
    for (const b of this.bolts) b.life -= dt;
    this.bolts = this.bolts.filter((b) => b.life > 0);
    if (this.flashes) {
      for (const f of this.flashes) f.life -= dt;
      this.flashes = this.flashes.filter((f) => f.life > 0);
    }
    this.shakeTime = Math.max(0, this.shakeTime - dt);
    if (this.shakeTime === 0) this.shakePower = 0;
  }

  /** 画面の揺れ（描画前に translate する量） */
  get offset() {
    if (this.shakeTime <= 0) return { x: 0, y: 0 };
    const p = Math.ceil(this.shakePower);
    return { x: Math.round((Math.random() * 2 - 1) * p), y: Math.round((Math.random() * 2 - 1) * p) };
  }

  draw(ctx, t = 0) {
    for (const r of this.rings) {
      const k = 1 - r.life / r.max; // 0→1 で広がる
      const rad = 2 + r.r * k;
      ctx.globalAlpha = Math.min(1, (r.life / r.max) * 1.6);
      const n = Math.max(10, Math.round(rad * 2));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        ctx.fillStyle = r.color === 'rainbow' ? rainbow(i / n + t * 2) : r.color;
        ctx.fillRect(Math.round(r.x + Math.cos(a) * rad), Math.round(r.y + Math.sin(a) * rad), 1, 1);
      }
    }
    ctx.globalAlpha = 1;
    for (const b of this.bolts) {
      ctx.fillStyle = Math.floor(b.life * 60) % 2 ? '#ffffff' : b.color;
      for (let i = 0; i < b.pts.length - 1; i++) {
        const p0 = b.pts[i], p1 = b.pts[i + 1];
        const steps = Math.ceil(Math.hypot(p1.x - p0.x, p1.y - p0.y));
        for (let s = 0; s < steps; s++) ctx.fillRect(Math.round(p0.x + ((p1.x - p0.x) * s) / steps), Math.round(p0.y + ((p1.y - p0.y) * s) / steps), 1, 1);
      }
    }
    for (const f of this.flashes ?? []) {
      const r = Math.round(4 + (0.12 - f.life) * 60);
      ctx.fillStyle = '#fff4d6';
      ctx.fillRect(Math.round(f.x - r / 2), Math.round(f.y - r / 2), r, r);
    }
    for (const p of this.particles) {
      if (p.twinkle && Math.floor((p.life + p.hue) * 30) % 3 === 0) continue; // またたき
      ctx.fillStyle = p.rainbow ? rainbow(p.hue + t * 1.5) : p.color;
      if (p.max) ctx.globalAlpha = Math.min(1, (p.life / p.max) * 1.5);
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }
}
