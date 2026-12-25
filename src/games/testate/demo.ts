import type { Finger } from '../../engine/fingers';
import { drawFace } from '../dodgeball/figures';
import type { Game } from '../types';
import { drawBeachBall, INK, TEAMS } from './figures';

const GRAVITY = 1.1;
/** Altezza delle due teste e del punto in cui colpiscono la palla */
const HEAD_Y = 0.34;
const R = 0.095;
const BALL = 0.065;
const HIT_Y = HEAD_Y - R - BALL * 0.8;

/** Due teste che palleggiano in home; col cursore si può disturbare la palla. */
export class Demo implements Game {
  private w = 0;
  private h = 1;
  private ball = { x: 0, y: 0, vx: 0, vy: 0, rot: 0 };
  private heads = [{ x: 0, hop: 0 }, { x: 0, hop: 0 }];
  private still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  resize(w: number, h: number): void {
    this.w = w / h;
    this.h = h;
    this.restart();
  }

  /** Il centro di ognuna delle due teste: a sinistra resta un po' d'aria per il testo. */
  private home(i: number): number {
    return this.w * (i ? 0.86 : 0.52);
  }

  restart(): void {
    this.heads.forEach((o, i) => { o.x = this.home(i); });
    this.ball = { x: this.home(0), y: HIT_Y, vx: 0, vy: 0, rot: 0 };
    this.launch(1);
  }

  /** Il tiro che arriva preciso sull'altra testa. */
  private launch(to: number): void {
    const b = this.ball;
    b.vy = -Math.sqrt(2 * GRAVITY * Math.max(0.08, b.y - 0.02));
    const time = (-b.vy + Math.sqrt(b.vy * b.vy + 2 * GRAVITY * Math.max(0, HIT_Y - b.y))) / GRAVITY;
    b.vx = (this.home(to) + (Math.random() - 0.5) * 0.12 - b.x) / time;
  }

  update(dt: number, fingers: readonly Finger[]): void {
    if (this.still) return;
    const b = this.ball;
    for (const f of fingers) for (const [, p] of f.fresh) {
      const dx = b.x - p.x / this.h;
      const dy = b.y - p.y / this.h;
      if (Math.hypot(dx, dy) > BALL * 1.2) continue;
      b.vx = Math.sign(dx) * 0.35;
      b.vy = -0.55;
    }
    const falling = b.vy > 0;
    b.vy += GRAVITY * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.rot += b.vx * 4 * dt;
    if (b.x < this.w * 0.35) b.vx = Math.abs(b.vx);
    if (b.x > this.w - BALL) b.vx = -Math.abs(b.vx);
    const near = Math.abs(b.x - this.home(0)) < Math.abs(b.x - this.home(1)) ? 0 : 1;
    this.heads.forEach((o, i) => {
      const goal = i === near ? b.x : this.home(i);
      o.x += (goal - o.x) * (1 - Math.exp(-dt * 7));
      o.hop = Math.max(0, o.hop - dt * 4);
    });
    if (falling && b.y > HIT_Y && b.y < HEAD_Y && Math.abs(b.x - this.heads[near]!.x) < R) {
      this.heads[near]!.hop = 1;
      this.launch(1 - near);
    }
    // Sfuggita: ne arriva un'altra dall'alto.
    if (b.y > 1.2) this.ball = { x: this.home(near), y: -0.1, vx: 0, vy: 0, rot: b.rot };
  }

  draw(c: CanvasRenderingContext2D): void {
    c.save();
    c.scale(this.h, this.h);
    const b = this.ball;
    this.heads.forEach((o, i) => {
      const y = HEAD_Y - Math.sin(o.hop * Math.PI) * 0.03;
      const d = Math.hypot(b.x - o.x, b.y - y) || 1;
      c.save();
      c.translate(o.x, y);
      c.scale(R, R);
      drawFace(c, 'calm', (b.x - o.x) / d, (b.y - y) / d, TEAMS[i]!.color, INK);
      c.restore();
    });
    drawBeachBall(c, b.x, b.y, BALL, b.rot);
    c.restore();
  }

  destroy(): void {}
}
