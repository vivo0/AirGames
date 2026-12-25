import type { Beach } from './beach';
import { clamp, landing, type Spot } from './flight';

const SPEED = 0.85;
const REST_Y = 0.55;

/** Col mouse si gioca da soli: a destra c'è il computer. Insegue la palla, ma sbaglia un po' la mira. */
export class Rival {
  private at: Spot = { x: 0, y: REST_Y };
  private goal = 0;
  private think = 0;
  private miss = 0;
  private lastTouches = -1;
  private melon: object | null = null;
  private dodges = true;

  place(wide: number): void {
    this.at = { x: wide * 0.75, y: REST_Y };
    this.goal = this.at.x;
  }

  update(dt: number, beach: Beach): Spot {
    const { ball, wide, melon } = beach;
    const r = beach.heads[1].r;
    this.think -= dt;
    if (this.think <= 0) {
      this.think = 0.12;
      this.goal = wide * 0.75;
      if (ball) {
        const end = landing(ball, REST_Y - r, wide);
        if (beach.touches !== this.lastTouches) {
          this.lastTouches = beach.touches;
          this.miss = (Math.random() - 0.5) * r * 2.3;
        }
        // Si mette poco dietro la palla, così la manda verso la rete.
        if (end.x > wide / 2) this.goal = end.x + r * 0.45 + this.miss;
      }
      if (melon?.side === 1) {
        if (melon !== this.melon) {
          this.melon = melon;
          this.dodges = Math.random() < 0.65;
        }
        const reach = (r + melon.r) * 1.2;
        const away = this.goal < melon.x ? -1 : 1;
        if (this.dodges && Math.abs(this.goal - melon.x) < reach) this.goal = melon.x + away * reach;
      }
    }
    this.goal = clamp(this.goal, wide / 2 + r, wide - r * 0.6);
    const step = SPEED * dt;
    this.at.x += clamp(this.goal - this.at.x, -step, step);
    // Un saltello quando la palla è lì sopra.
    const near = ball && Math.abs(ball.x - this.at.x) < r * 1.5 && ball.vy > 0 && ball.y > REST_Y - r * 3;
    this.at.y += clamp((near ? REST_Y - 0.05 : REST_Y) - this.at.y, -step * 0.6, step * 0.6);
    return this.at;
  }
}
