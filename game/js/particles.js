// Moth dust, ink sparkles, bell-wall leaf bursts and dawn rays.
// One small pooled particle list, drawn in world space by render.js.

export class ParticleField {
  constructor() { this.list = []; }

  burst(x, y, count, colour, speed = 1.6, life = 0.7, size = 3) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const v = (0.3 + Math.random() * 0.7) * speed;
      this.list.push({
        x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 0.4,
        age: 0, life: life * (0.6 + Math.random() * 0.8), colour,
        size: size * (0.6 + Math.random() * 0.9),
      });
    }
    if (this.list.length > 700) this.list.splice(0, this.list.length - 700);
  }

  trail(x, y, colour) {
    this.list.push({
      x: x + (Math.random() - 0.5) * 0.3, y: y + (Math.random() - 0.5) * 0.3,
      vx: (Math.random() - 0.5) * 0.25, vy: -0.25 - Math.random() * 0.3,
      age: 0, life: 0.9, colour, size: 2.2,
    });
  }

  update(dt) {
    for (const p of this.list) {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 0.55 * dt;
      p.vx *= 0.985;
    }
    this.list = this.list.filter((p) => p.age < p.life);
  }

  draw(ctx, project, cellPx) {
    for (const p of this.list) {
      const fade = 1 - p.age / p.life;
      const at = project(p.x, p.y);
      ctx.globalAlpha = Math.max(0, fade) * 0.9;
      ctx.fillStyle = p.colour;
      ctx.beginPath();
      ctx.arc(at.x, at.y, Math.max(0.6, p.size * fade * (cellPx / 44)), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}
