import type { Finger } from '../../engine/fingers';
import type { Game } from '../types';
import { drawFireman, drawJumper, drawSheet, type Jumper } from './figures';

interface Flyer { kind: Jumper; x: number; y: number; vx: number; vy: number; rot: number; spin: number; age: number }

const GRAVITY = 0.75;
const SHEET_Y = 0.6;

/** In home due pompieri fanno saltare un gatto e un signore: il telo segue il cursore, o chi sta per cadere. */
export class Demo implements Game {
  private h = 1;
  private W = 1;
  private flyers: Flyer[] = [];
  private x = 0;
  private dip = 0;
  private dipV = 0;
  private still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  private get size(): number { return Math.min(0.075, this.W * 0.062); }
  private get half(): number { return this.size * 2.3; }
  private get left(): number { return Math.max(this.W * 0.36, this.half + this.size * 1.4); }
  private get right(): number { return this.W - this.half - this.size * 1.4; }

  resize(w: number, h: number): void {
    this.h = h;
    this.W = w / h;
    this.restart();
  }

  restart(): void {
    this.x = this.W * 0.66;
    this.flyers = [
      { kind: 'gatto', x: this.W * 0.58, y: 0.32, vx: 0.06, vy: 0, rot: 0, spin: 0, age: 0 },
      { kind: 'signore', x: this.W * 0.74, y: 0.2, vx: -0.05, vy: -0.45, rot: 0, spin: 0, age: 1 },
    ];
  }

  update(dt: number, fingers: readonly Finger[]): void {
    if (this.still) return;
    const { size } = this;
    const tip = fingers[0]?.tip;
    const pointed = tip && tip.x > 0 && tip.y > 0 && tip.x < this.W * this.h && tip.y < this.h ? tip.x / this.h : null;
    const eta = (f: Flyer) => (-f.vy + Math.sqrt(Math.max(0, f.vy * f.vy + 2 * GRAVITY * (SHEET_Y - size - f.y)))) / GRAVITY;
    const next = this.flyers.reduce((a, b) => (eta(a) < eta(b) ? a : b));
    const goal = Math.max(this.left, Math.min(this.right, pointed ?? next.x + next.vx * eta(next)));
    this.x += (goal - this.x) * (1 - Math.exp(-dt * 7));
    this.dipV += (-this.dip * 420 - this.dipV * 13) * Math.min(dt, 0.02);
    this.dip += this.dipV * Math.min(dt, 0.02);

    for (const f of this.flyers) {
      f.age += dt;
      f.vy += GRAVITY * dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.rot += f.spin * dt;
      const on = Math.abs(f.x - this.x) < this.half;
      if (f.vy > 0 && on && f.y > SHEET_Y - size && f.y < SHEET_Y + 0.05) {
        f.y = SHEET_Y - size;
        f.vy = -Math.sqrt(2 * GRAVITY * (0.3 + Math.random() * 0.1));
        const flight = (-2 * f.vy) / GRAVITY;
        const to = this.left + Math.random() * (this.right - this.left);
        f.vx = Math.max(-0.3, Math.min(0.3, (to - f.x) / flight));
        f.spin = ((Math.sign(f.vx) || 1) * Math.PI * 2) / flight;
        f.rot = 0;
        this.dipV = 1.2;
      }
      // Col cursore il telo può mancarli: rientrano dall'alto.
      if (f.y > 1 + size * 2) Object.assign(f, { x: (this.left + this.right) / 2, y: -size * 2, vx: 0, vy: 0, rot: 0, spin: 0 });
    }
  }

  draw(c: CanvasRenderingContext2D): void {
    const { size, half, x } = this;
    c.save();
    c.scale(this.h, this.h);
    drawFireman(c, x - half, SHEET_Y, size * 1.1, 1.02, -1);
    drawFireman(c, x + half, SHEET_Y, size * 1.1, 1.02, 1);
    drawSheet(c, {
      ax: x - half, ay: SHEET_Y, bx: x + half, by: SHEET_Y, sag: this.dip, tension: 0.7, patches: 0, strained: false,
    }, size * 0.8);
    for (const f of this.flyers) {
      c.save();
      c.translate(f.x, f.y);
      c.rotate(f.rot);
      c.scale(size, size);
      drawJumper(c, f.kind, f.age);
      c.restore();
    }
    c.restore();
  }

  destroy(): void {}
}
