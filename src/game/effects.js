// 火花・爆発・画面の揺れ
export class Effects {
  constructor() {
    this.particles = [];
    this.shakeTime = 0;
    this.shakePower = 0;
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
      p.vy += 300 * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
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

  draw(ctx) {
    for (const f of this.flashes ?? []) {
      const r = Math.round(4 + (0.12 - f.life) * 60);
      ctx.fillStyle = '#fff4d6';
      ctx.fillRect(Math.round(f.x - r / 2), Math.round(f.y - r / 2), r, r);
    }
    for (const p of this.particles) {
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
    }
  }
}
