import type { Finger } from '../../engine/fingers';
import { project, type Spot } from '../flight';
import type { Game } from '../types';
import { drawFootball, drawGlove } from './figures';

/** Dove arrivano i tiri, in frazioni del palco: a destra del testo, ma con qualcosa anche al centro. */
const TARGETS: [number, number][] = [[0.52, 0.3], [0.86, 0.24], [0.68, 0.52], [0.9, 0.56], [0.55, 0.5], [0.74, 0.2]];
const EVERY = 1.1;
const FLIGHT = 1.5;

interface Shot { target: number; t: number }
interface Loose extends Spot { vx: number; vy: number; rot: number }

/** Due guantoni che parano da soli in home. Col cursore se ne muove uno. */
export class Demo implements Game {
  private w = 0;
  private h = 0;
  private r = 1;
  private shots: Shot[] = [];
  private loose: Loose[] = [];
  private gloves: [Spot, Spot] = [{ x: 0, y: 0 }, { x: 0, y: 0 }];
  private next = 0;
  private wait = 0;
  private still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  resize(w: number, h: number): void {
    this.w = w;
    this.h = h;
    this.r = Math.min(h * 0.1, w * 0.12);
    this.restart();
  }

  restart(): void {
    this.shots = this.still ? [{ target: 2, t: FLIGHT * 0.85 }, { target: 5, t: FLIGHT * 0.6 }] : [];
    this.loose = [];
    this.wait = 0;
    this.gloves = [this.at(0), this.at(3)];
  }

  private get eye(): Spot {
    return { x: this.w * (this.narrow ? 0.5 : 0.7), y: this.h * 0.36 };
  }

  private get narrow(): boolean {
    return this.w < this.h;
  }

  private at(target: number): Spot {
    const [x, y] = TARGETS[target]!;
    // In un riquadro alto il testo sta tutto sotto: si usa la larghezza intera. In uno basso si sale un po'.
    return this.narrow
      ? { x: (0.16 + (x - 0.52) * 1.79) * this.w, y: y * this.h }
      : { x: x * this.w, y: y * 0.68 * this.h };
  }

  update(dt: number, fingers: readonly Finger[]): void {
    const tip = fingers[0]?.tip;
    // Il cursore porta con sé il guantone più vicino.
    const mine = tip && [...this.gloves].sort((a, b) => gap(a, tip) - gap(b, tip))[0];
    if (tip && mine) Object.assign(mine, { x: tip.x, y: tip.y });
    if (this.still) return;

    if ((this.wait -= dt) <= 0) {
      this.wait = EVERY;
      this.shots.push({ target: this.next, t: 0 });
      this.next = (this.next + 1) % TARGETS.length;
    }
    const free = this.gloves.filter((g) => g !== mine);
    for (const s of this.shots) {
      s.t += dt;
      const goal = this.at(s.target);
      const glove = [...free].sort((a, b) => gap(a, goal) - gap(b, goal))[0];
      if (glove && s.t > FLIGHT * 0.45) {
        const k = 1 - Math.exp(-dt * 9);
        glove.x += (goal.x - glove.x) * k;
        glove.y += (goal.y - glove.y) * k;
      }
      if (s.t < FLIGHT) continue;
      const side = goal.x < this.eye.x ? -1 : 1;
      this.loose.push({ ...goal, vx: side * this.h * 0.35, vy: -this.h * 0.7, rot: 0 });
    }
    this.shots = this.shots.filter((s) => s.t < FLIGHT);
    for (const o of this.loose) {
      o.vy += this.h * 1.6 * dt;
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      o.rot += dt * 7;
    }
    this.loose = this.loose.filter((o) => o.y < this.h + this.r * 2);
  }

  draw(ctx: CanvasRenderingContext2D): void {
    const { eye } = this;
    const ball = this.r * 0.75;
    this.gloves.forEach((g, i) => {
      const left = g.x < this.gloves[1 - i]!.x;
      drawGlove(ctx, g.x, g.y, this.r, left ? -1 : 1, left ? -0.15 : 0.15);
    });
    for (const s of this.shots) {
      const { x, y, k } = project(eye, { far: eye, near: this.at(s.target), p: s.t / FLIGHT }, 0, this.h * 0.15);
      drawFootball(ctx, x, y, ball * k * Math.min(1, s.t * 6), s.t * 6);
    }
    for (const o of this.loose) drawFootball(ctx, o.x, o.y, ball, o.rot);
  }

  destroy(): void {}
}

const gap = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);
