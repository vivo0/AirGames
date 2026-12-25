import type { Finger } from '../../engine/fingers';
import type { Game } from '../types';
import { drawBall } from './figures';

interface Bouncer { x: number; y: number; vx: number; vy: number; r: number; rot: number }

/** [x, y, raggio] in frazioni del palco */
const BALLS: [number, number, number][] = [
  [0.6, 0.26, 0.085], [0.76, 0.42, 0.065], [0.89, 0.2, 0.075], [0.68, 0.6, 0.055], [0.92, 0.6, 0.08],
];
const BOUNCE = 0.86;

/** Le palle che rimbalzano in home: col cursore si possono colpire. */
export class Demo implements Game {
  private w = 0;
  private h = 0;
  private balls: Bouncer[] = [];
  private still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  resize(w: number, h: number): void {
    this.w = w;
    this.h = h;
    this.restart();
  }

  restart(): void {
    const side = Math.min(this.h, this.w * 1.2);
    this.balls = BALLS.map(([x, y, r], i) => ({
      x: x * this.w, y: y * this.h, r: r * side, rot: i, vx: (i % 2 ? 0.12 : -0.1) * this.h, vy: 0,
    }));
  }

  update(dt: number, fingers: readonly Finger[]): void {
    for (const f of fingers) for (const [a, b] of f.fresh) this.push(b.x, b.y, b.x - a.x, b.y - a.y);
    if (this.still) return;
    // Il pavimento è il fondo del riquadro; a sinistra resta un po' d'aria per il testo.
    const floor = this.h;
    const left = this.w * 0.2;
    for (const o of this.balls) {
      o.vy += this.h * 1.1 * dt;
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      o.rot += (o.vx / o.r) * dt;
      if (o.y > floor - o.r && o.vy > 0) {
        o.y = floor - o.r;
        // Mai sotto una certa spinta, altrimenti dopo un po' si fermano tutte.
        o.vy = -Math.max(o.vy * BOUNCE, this.h * 0.85);
      }
      if (o.x < left + o.r) o.vx = Math.abs(o.vx);
      if (o.x > this.w - o.r) o.vx = -Math.abs(o.vx);
      o.vx = Math.sign(o.vx) * Math.max(this.h * 0.08, Math.abs(o.vx) * (1 - 0.5 * dt));
    }
  }

  private push(x: number, y: number, dx: number, dy: number): void {
    for (const o of this.balls) {
      const d = Math.hypot(o.x - x, o.y - y);
      if (d > o.r || this.still) continue;
      const k = this.h * 0.5;
      o.vx = ((o.x - x) / (d || 1)) * k + clamp(dx * 14, k);
      o.vy = ((o.y - y) / (d || 1)) * k + clamp(dy * 14, k) - this.h * 0.25;
    }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    for (const o of this.balls) drawBall(ctx, o.x, o.y, o.r, o.rot);
  }

  destroy(): void {}
}

const clamp = (v: number, max: number) => Math.max(-max, Math.min(max, v));
