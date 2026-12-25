import type { Finger } from '../../engine/fingers';
import type { Side } from './flight';

/** Quanto bisogna andare oltre la rete, in altezze di schermo, per cambiare lato */
const CROSSED = 0.15;

/** Decide quale volto gioca a sinistra e quale a destra, anche se per un attimo se ne vede uno solo. */
export class Seats {
  private ids: [number, number] = [-1, -1];

  assign(fingers: readonly Finger[], width: number, height: number): [Finger | undefined, Finger | undefined] {
    const seen: [Finger | undefined, Finger | undefined] = [undefined, undefined];
    if (fingers.length > 1) {
      const sorted = [...fingers].sort((a, b) => a.tip.x - b.tip.x);
      seen[0] = sorted[0];
      seen[1] = sorted[sorted.length - 1];
    } else if (fingers[0]) seen[this.sideOf(fingers[0], width, height)] = fingers[0];
    seen.forEach((f, i) => { if (f) this.ids[i] = f.id; });
    // Lo stesso volto non può restare segnato da tutte e due le parti.
    if (this.ids[0] === this.ids[1]) this.ids[seen[0] ? 1 : 0] = -1;
    return seen;
  }

  private sideOf(f: Finger, width: number, height: number): Side {
    const beyond = (f.tip.x - width / 2) / height;
    if (f.id === this.ids[0] && beyond < CROSSED) return 0;
    if (f.id === this.ids[1] && beyond > -CROSSED) return 1;
    return beyond < 0 ? 0 : 1;
  }
}
