import type { Finger } from './fingers';

/** Preme i pulsanti quando il dito ci resta sopra. L'attesa in secondi sta in data-dwell, altrimenti è 0.9. */
export class Dwell {
  private target: HTMLElement | null = null;
  private held = 0;
  private rest = 0;
  private last = 0;

  constructor(private selector: string) {}

  /** Punti in coordinate della finestra. Restituisce quanto manca alla pressione, da 0 a 1. */
  update(now: number, points: readonly { x: number; y: number }[]): number {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.rest -= dt;
    let over: HTMLElement | null = null;
    if (this.rest <= 0) {
      for (const p of points) {
        over = document.elementFromPoint(p.x, p.y)?.closest<HTMLElement>(this.selector) ?? null;
        if (over) break;
      }
    }
    if (over !== this.target) {
      this.target?.style.removeProperty('--dwell');
      this.target = over;
      this.held = 0;
    }
    if (!over) return 0;
    this.held += dt;
    const done = Math.min(1, this.held / (Number(over.dataset.dwell) || 0.9));
    over.style.setProperty('--dwell', String(done));
    if (done < 1) return done;
    over.style.removeProperty('--dwell');
    this.target = null;
    this.rest = 0.5;
    over.click();
    return 0;
  }
}

/** Dita del palco intero viste da un canvas che ne occupa solo una parte. */
export function fingersFrom(fingers: readonly Finger[], make: (id: number) => Finger, dx: number, dy: number): Finger[] {
  const move = <T extends { x: number; y: number }>(p: T): T => ({ ...p, x: p.x + dx, y: p.y + dy });
  return fingers.map((f) => {
    const copy = make(f.id);
    copy.trail = f.trail.map(move);
    copy.fresh = f.fresh.map(([a, b]) => [move(a), move(b)]);
    copy.speed = f.speed;
    copy.lastSeen = f.lastSeen;
    copy.radius = f.radius;
    return copy;
  });
}
