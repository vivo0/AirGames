import type { Finger } from '../../engine/fingers';
import type { Game } from '../types';
import { fruitKinds } from './fruits';
import { World } from './world';

/** Niente limoni: sparirebbero dietro al titolo giallo. */
const kinds = fruitKinds.filter((k) => k !== 'limone');

/** La frutta che vola in home: si può già affettare col cursore. */
export class Demo implements Game {
  private world = new World();
  private wait = 0;
  private still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  resize(w: number, h: number, dpr: number): void {
    this.world.resize(w, h, dpr);
    if (this.still) this.restart();
  }

  restart(): void {
    this.world.clear();
    const spots = [[0.58, 0.24], [0.74, 0.4], [0.88, 0.2], [0.63, 0.55], [0.9, 0.58]] as const;
    spots.forEach(([x, y], i) => this.world.hang(kinds[i]!, x, y, 1.2));
  }

  update(dt: number, fingers: readonly Finger[]): void {
    this.wait -= dt;
    if (this.still) {
      if (this.world.items.length === 0) this.restart();
    } else if (this.wait <= 0) {
      this.wait = 0.75;
      this.world.launch(kinds[Math.floor(Math.random() * kinds.length)]!);
    }
    this.world.update(dt, fingers);
  }

  draw(ctx: CanvasRenderingContext2D): void {
    this.world.draw(ctx);
  }

  destroy(): void {}
}
