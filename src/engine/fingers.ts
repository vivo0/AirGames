export interface Point {
  x: number;
  y: number;
  /** millisecondi, stessa base di performance.now() */
  t: number;
}

const TRAIL_MS = 170;

/** Un polpastrello (o il cursore) in coordinate CSS del palco. */
export class Finger {
  trail: Point[] = [];
  /** Tratti percorsi dall'ultimo fotogramma di gioco: i giochi li leggono, il palco li svuota. */
  fresh: [Point, Point][] = [];
  /** px al secondo sull'ultimo tratto */
  speed = 0;
  lastSeen = 0;
  /** Raggio in px quando a muoversi è il volto o la mano aperta; 0 per dita e cursore */
  radius = 0;

  constructor(readonly id: number) {}

  get tip(): Point {
    return this.trail[this.trail.length - 1]!;
  }

  push(x: number, y: number, t: number): void {
    const next = { x, y, t };
    const prev = this.trail[this.trail.length - 1];
    if (prev) {
      const dt = Math.max(1, t - prev.t);
      this.speed = (Math.hypot(x - prev.x, y - prev.y) / dt) * 1000;
      this.fresh.push([prev, next]);
    }
    this.trail.push(next);
    this.lastSeen = t;
  }

  prune(now: number): void {
    while (this.trail.length > 1 && now - this.trail[0]!.t > TRAIL_MS) this.trail.shift();
    if (now - this.lastSeen > 90) this.speed = 0;
  }
}

/** Qualunque cosa sappia dire dove sono le dita: webcam, mouse, touch. */
export interface FingerSource {
  readonly fingers: Finger[];
  /** Da chiamare una volta per fotogramma, prima dell'update del gioco. */
  poll(now: number): void;
  destroy(): void;
}

export class PointerSource implements FingerSource {
  fingers: Finger[] = [];
  private byPointer = new Map<number, Finger>();
  private abort = new AbortController();

  constructor(private stage: HTMLElement) {
    const { signal } = this.abort;
    const move = (e: PointerEvent) => this.onMove(e);
    const end = (e: PointerEvent) => this.byPointer.delete(e.pointerId);
    window.addEventListener('pointermove', move, { signal, passive: true });
    window.addEventListener('pointerdown', move, { signal, passive: true });
    window.addEventListener('pointercancel', end, { signal });
    window.addEventListener('pointerup', (e) => e.pointerType !== 'mouse' && end(e), { signal });
  }

  private onMove(e: PointerEvent): void {
    const box = this.stage.getBoundingClientRect();
    let finger = this.byPointer.get(e.pointerId);
    if (!finger) {
      finger = new Finger(e.pointerId);
      this.byPointer.set(e.pointerId, finger);
      this.fingers.push(finger);
    }
    finger.push(e.clientX - box.left, e.clientY - box.top, performance.now());
  }

  poll(now: number): void {
    for (const f of this.fingers) f.prune(now);
    const live = new Set(this.byPointer.values());
    this.fingers = this.fingers.filter((f) => live.has(f) || now - f.lastSeen < TRAIL_MS);
  }

  destroy(): void {
    this.abort.abort();
  }
}
