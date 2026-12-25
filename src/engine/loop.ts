import type { Game } from '../games/types';
import type { FingerSource } from './fingers';

/** Fa girare un gioco su un canvas a tutto palco. */
export class Loop {
  paused = false;
  source: FingerSource | null = null;
  private frame = 0;
  private last = performance.now();
  private observer: ResizeObserver;
  private ctx: CanvasRenderingContext2D;

  constructor(
    private canvas: HTMLCanvasElement,
    private game: Game,
    private onFrame: (now: number, source: FingerSource | null) => void = () => {},
  ) {
    this.ctx = canvas.getContext('2d')!;
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
    this.resize();
    this.frame = requestAnimationFrame(this.tick);
  }

  private resize(): void {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.game.resize(w, h, dpr);
  }

  private tick = (): void => {
    this.frame = requestAnimationFrame(this.tick);
    const now = performance.now();
    // Se la scheda resta indietro il gioco rallenta, non salta in avanti.
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.source?.poll(now);
    const fingers = this.source?.fingers ?? [];
    if (!this.paused) this.game.update(dt, fingers);
    for (const f of fingers) f.fresh = [];
    this.ctx.clearRect(0, 0, this.canvas.clientWidth, this.canvas.clientHeight);
    this.game.draw(this.ctx);
    this.onFrame(now, this.source);
  };

  destroy(): void {
    cancelAnimationFrame(this.frame);
    this.observer.disconnect();
    this.source?.destroy();
    this.game.destroy();
  }
}
