import type { Finger, Point } from '../../engine/fingers';
import { sound } from '../../engine/audio';
import { FUSE_TIP, fruitKinds, isHazard, makeSprite, produce, SPRITE_HALF, type Hazard, type Kind, type Sprite } from './fruits';

const TAU = Math.PI * 2;
/** Sotto questa velocità (altezze di palco al secondo) il dito passa senza tagliare. */
const CUT_SPEED = 0.55;
const SWIPE_GAP = 0.3;
const SPLAT_LIFE = 1.5;
const BLAST_LIFE = 0.55;

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;

/** Quello che serve di un dito: nella sfida ogni metà ne riceve una copia nelle sue coordinate. */
export type Blade = Pick<Finger, 'id' | 'trail' | 'fresh' | 'speed' | 'tip'>;

export interface Item {
  kind: Kind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  spin: number;
  r: number;
  /** Sospeso a mezz'aria: resta fermo finché non viene tagliato. */
  hung: boolean;
  age: number;
}

interface Half extends Omit<Item, 'hung'> {
  /** Angolo e scostamento del taglio, nel sistema del frutto */
  angle: number;
  offset: number;
  side: 1 | -1;
}

interface Drop { x: number; y: number; vx: number; vy: number; r: number; life: number; color: string }
interface Splat { x: number; y: number; r: number; age: number; color: string; lobes: number[]; rot: number }
interface Note { text: string; x: number; y: number; age: number; size: number; color: string }

export interface CutEvent { kind: Kind; x: number; y: number }

/** Fisica, tagli e disegno. Non sa nulla di punti e tempo: quelli stanno nelle regole. */
export class World {
  w = 1;
  h = 1;
  items: Item[] = [];
  bladeColor = '#fff';
  onCut: (e: CutEvent) => void = () => {};
  onSwipe: (count: number, x: number, y: number) => void = () => {};

  private dpr = 1;
  private halves: Half[] = [];
  private drops: Drop[] = [];
  private splats: Splat[] = [];
  private notes: Note[] = [];
  private blasts: { x: number; y: number; age: number }[] = [];
  private sprites = new Map<Kind, Sprite>();
  private swipes = new Map<number, { count: number; idle: number; x: number; y: number }>();
  private fingers: readonly Blade[] = [];

  /** Taglia base della frutta: segue il lato corto, ma resta colpibile su telefono. */
  get unit(): number {
    return Math.max(34, Math.min(this.h * 0.088, this.w * 0.105));
  }

  get gravity(): number {
    return this.h * 0.95;
  }

  resize(w: number, h: number, dpr: number): void {
    const sx = w / this.w;
    const sy = h / this.h;
    const before = this.unit;
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    const grow = this.unit / before;
    for (const o of [...this.items, ...this.halves]) {
      o.x *= sx; o.y *= sy; o.vx *= sx; o.vy *= sy; o.r *= grow;
    }
    this.splats = [];
    this.sprites.clear();
  }

  clear(): void {
    this.items = [];
    this.swipes.clear();
  }

  private sprite(kind: Kind): Sprite {
    let s = this.sprites.get(kind);
    if (!s) this.sprites.set(kind, (s = makeSprite(kind, this.unit * produce[kind].size, this.dpr)));
    return s;
  }

  /** Lancia dal basso verso il centro; il punto più alto resta sempre visibile. */
  launch(kind: Kind): void {
    const r = this.unit * produce[kind].size;
    const x = this.w * rand(0.16, 0.84);
    const rise = this.h * rand(0.62, 0.86) + r;
    const vy = -Math.sqrt(2 * this.gravity * rise);
    const flight = (-2 * vy) / this.gravity;
    const target = this.w * rand(0.22, 0.78);
    this.items.push({
      kind, x, y: this.h + r * 1.3, vx: ((target - x) / flight) * 0.9, vy,
      rot: rand(-0.6, 0.6), spin: rand(-2.2, 2.2) * (isHazard(kind) ? 0.35 : 1), r, hung: false, age: 0,
    });
    sound.tone(150, 330, 0.16, 0.05);
  }

  hang(kind: Kind, x: number, y: number, scale = 1): Item {
    const item: Item = {
      kind, x: this.w * x, y: this.h * y, vx: 0, vy: 0, rot: rand(-0.3, 0.3), spin: 0,
      r: this.unit * produce[kind].size * scale, hung: true, age: 0,
    };
    this.items.push(item);
    return item;
  }

  note(text: string, x: number, y: number, size = 1, color = '#fff'): void {
    const pad = this.unit * 1.6;
    this.notes.push({ text, x: Math.min(this.w - pad, Math.max(pad, x)), y: Math.max(pad, y), age: 0, size, color });
  }

  update(dt: number, fingers: readonly Blade[]): void {
    this.fingers = fingers;
    for (const finger of fingers) {
      for (const [a, b] of finger.fresh) this.sweep(finger.id, a, b);
    }
    for (const [id, s] of this.swipes) {
      s.idle += dt;
      if (s.idle > SWIPE_GAP) {
        this.swipes.delete(id);
        this.onSwipe(s.count, s.x, s.y);
      }
    }

    const g = this.gravity;
    for (const o of this.items) {
      o.age += dt;
      if (o.hung) {
        o.rot += Math.sin(o.age * 1.7) * 0.12 * dt;
        continue;
      }
      o.vy += g * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.rot += o.spin * dt;
    }
    for (const o of this.halves) {
      o.age += dt;
      o.vy += g * 1.25 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.rot += o.spin * dt;
    }
    for (const d of this.drops) {
      d.life -= dt;
      d.vy += g * 1.1 * dt; d.x += d.vx * dt; d.y += d.vy * dt;
    }
    for (const s of this.splats) s.age += dt;
    for (const n of this.notes) n.age += dt;
    for (const b of this.blasts) b.age += dt;

    const out = this.h + this.unit * 2.5;
    this.items = this.items.filter((o) => o.hung || o.vy < 0 || o.y < out);
    this.halves = this.halves.filter((o) => o.y < out);
    this.drops = this.drops.filter((d) => d.life > 0);
    this.splats = this.splats.filter((s) => s.age < SPLAT_LIFE);
    this.notes = this.notes.filter((n) => n.age < 1.1);
    this.blasts = this.blasts.filter((b) => b.age < BLAST_LIFE);
  }

  /** Taglia tutto quello che il tratto a→b attraversa, anche se tra due fotogrammi. */
  private sweep(finger: number, a: Point, b: Point): void {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    const speed = (len / Math.max(1, b.t - a.t)) * 1000;
    if (len < 2 || speed < CUT_SPEED * this.h) return;

    let hit = false;
    for (const o of [...this.items]) {
      // Un taglio può far ripartire la partita e svuotare la scena a metà del giro.
      // Un frutto appena appeso non deve cadere sotto la coda dello stesso gesto.
      if (o.age < (o.hung ? 0.5 : 0.12) || !this.items.includes(o)) continue;
      const k = Math.max(0, Math.min(1, ((o.x - a.x) * dx + (o.y - a.y) * dy) / (len * len)));
      if (Math.hypot(a.x + dx * k - o.x, a.y + dy * k - o.y) > o.r * 0.98) continue;
      this.cut(o, a, dx / len, dy / len);
      hit = true;
      const s = this.swipes.get(finger) ?? { count: 0, idle: 0, x: 0, y: 0 };
      if (!isHazard(o.kind)) s.count++;
      s.idle = 0; s.x = o.x; s.y = o.y;
      this.swipes.set(finger, s);
    }
    if (hit) sound.hiss(5200, 1400, 0.14, 0.5);
  }

  private cut(o: Item, a: Point, ux: number, uy: number): void {
    this.items.splice(this.items.indexOf(o), 1);
    if (o.kind === 'bomba') return this.explode(o);
    const nx = -uy;
    const ny = ux;
    const raw = ((a.x - o.x) * nx + (a.y - o.y) * ny) / o.r;
    const offset = Math.max(-0.4, Math.min(0.4, raw));
    const push = this.h * 0.2;
    for (const side of [1, -1] as const) {
      this.halves.push({
        kind: o.kind, x: o.x, y: o.y, r: o.r, rot: o.rot, age: 0,
        vx: o.vx * 0.6 + nx * side * push + ux * push * 0.35,
        vy: Math.min(o.vy, 0) * 0.35 + ny * side * push - this.h * 0.13,
        spin: side * rand(1.2, 2.6),
        angle: Math.atan2(uy, ux) - o.rot, offset, side,
      });
    }
    const color = produce[o.kind].juice;
    for (let i = 0; i < 16; i++) {
      const t = rand(-0.9, 0.9);
      const v = this.h * rand(0.08, 0.5);
      this.drops.push({
        x: o.x + ux * o.r * t, y: o.y + uy * o.r * t,
        vx: (nx * (i % 2 ? 1 : -1) + ux * rand(0, 1.4)) * v, vy: (ny * (i % 2 ? 1 : -1) + uy * rand(0, 1.4)) * v - this.h * 0.12,
        r: o.r * rand(0.04, 0.15), life: rand(0.5, 1), color,
      });
    }
    this.splats.push({
      x: o.x, y: o.y, r: o.r * rand(0.9, 1.25), age: 0, color, rot: Math.atan2(uy, ux),
      lobes: Array.from({ length: 11 }, () => rand(0.55, 1.15)),
    });
    if (this.splats.length > 12) this.splats.shift();
    sound.tone(o.kind === 'cipolla' ? 190 : 420 / produce[o.kind].size, 70, 0.13, 0.4);
    this.onCut({ kind: o.kind, x: o.x, y: o.y });
  }

  /** Lo scoppio porta via tutto quello che è in volo. */
  private explode(bomb: Item): void {
    this.blasts.push({ x: bomb.x, y: bomb.y, age: 0 });
    for (const o of [bomb, ...this.items]) {
      const color = o === bomb ? null : produce[o.kind].juice;
      for (let i = 0; i < (o === bomb ? 34 : 9); i++) {
        const a = rand(0, TAU);
        const v = this.h * rand(0.15, o === bomb ? 1.1 : 0.5);
        this.drops.push({
          x: o.x, y: o.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - this.h * 0.15,
          r: o.r * rand(0.06, 0.2), life: rand(0.5, 1.1), color: color ?? pick(['#ff8a1f', '#ffd92e', '#ff4fa3', '#2a1140']),
        });
      }
    }
    this.clear();
    sound.hiss(900, 60, 0.7, 1.4, 0.5);
    sound.tone(150, 32, 0.6, 0.9);
    this.onCut({ kind: 'bomba', x: bomb.x, y: bomb.y });
  }

  draw(c: CanvasRenderingContext2D): void {
    for (const s of this.splats) this.drawSplat(c, s);
    for (const o of this.halves) this.drawHalf(c, o);
    for (const o of this.items) {
      const grow = o.hung ? Math.min(1, o.age * 5) : 1;
      const bob = o.hung ? Math.sin(o.age * 1.7) * o.r * 0.07 : 0;
      c.save();
      c.translate(o.x, o.y + bob);
      c.rotate(o.rot);
      this.stamp(c, this.sprite(o.kind).outside, o.r * grow);
      if (o.kind === 'bomba') this.drawSpark(c, o);
      c.restore();
    }
    for (const b of this.blasts) this.drawBlast(c, b);
    for (const d of this.drops) {
      c.fillStyle = d.color;
      c.beginPath();
      c.arc(d.x, d.y, d.r * Math.min(1, d.life * 3), 0, TAU);
      c.fill();
    }
    for (const f of this.fingers) this.drawFinger(c, f);
    this.drawNotes(c);
  }

  private drawSpark(c: CanvasRenderingContext2D, o: Item): void {
    const size = o.r * (0.34 + 0.08 * Math.sin(o.age * 38));
    c.save();
    c.translate(FUSE_TIP[0] * o.r, FUSE_TIP[1] * o.r);
    c.rotate(o.age * 7);
    for (const [k, color] of [[1, '#ff8a1f'], [0.62, '#fff3b0']] as const) {
      c.fillStyle = color;
      star(c, 7, size * k, size * k * 0.45);
    }
    c.restore();
  }

  private drawBlast(c: CanvasRenderingContext2D, b: { x: number; y: number; age: number }): void {
    const t = b.age / BLAST_LIFE;
    const r = this.unit * 4.2 * (1 - Math.pow(1 - Math.min(1, t * 1.8), 3)) * (t > 0.6 ? 1 - (t - 0.6) / 0.4 : 1);
    c.save();
    c.translate(b.x, b.y);
    c.rotate(0.2);
    for (const [k, color] of [[1, '#ff4fa3'], [0.76, '#ff8a1f'], [0.5, '#ffd92e'], [0.26, '#ffffff']] as const) {
      c.fillStyle = color;
      star(c, 13, r * k, r * k * 0.66);
    }
    c.restore();
  }

  private stamp(c: CanvasRenderingContext2D, img: HTMLCanvasElement, r: number): void {
    const s = r * SPRITE_HALF;
    c.drawImage(img, -s, -s, s * 2, s * 2);
  }

  private drawHalf(c: CanvasRenderingContext2D, o: Half): void {
    const sprite = this.sprite(o.kind);
    const nx = -Math.sin(o.angle) * o.side;
    const ny = Math.cos(o.angle) * o.side;
    c.save();
    c.translate(o.x, o.y);
    c.rotate(o.rot);
    // Prima la buccia, scostata: dà spessore alla fetta. Poi la polpa.
    for (const [img, shift] of [[sprite.outside, 0.13], [sprite.inside, 0]] as const) {
      c.save();
      c.translate(nx * o.r * shift, ny * o.r * shift);
      c.rotate(o.angle);
      c.beginPath();
      const edge = o.offset * o.r;
      const big = o.r * 4;
      c.rect(-big, o.side > 0 ? edge : edge - big, big * 2, big);
      c.clip();
      c.rotate(-o.angle);
      this.stamp(c, img, o.r);
      c.restore();
    }
    c.restore();
  }

  private drawSplat(c: CanvasRenderingContext2D, s: Splat): void {
    // Si ritira invece di sbiadire: trasparente sul blu diventerebbe grigia.
    const open = (1 - Math.pow(1 - Math.min(1, s.age * 9), 3)) * Math.min(1, (SPLAT_LIFE - s.age) / 0.45);
    c.save();
    c.globalAlpha = 0.88;
    c.translate(s.x, s.y + s.age * s.r * 0.12);
    c.rotate(s.rot);
    c.scale(open * 1.35, open * 0.85);
    c.fillStyle = s.color;
    const n = s.lobes.length;
    const at = (i: number) => {
      const a = (i / n) * TAU;
      const r = s.lobes[i % n]! * s.r;
      return [Math.cos(a) * r, Math.sin(a) * r] as const;
    };
    c.beginPath();
    for (let i = 0; i < n; i++) {
      const [x, y] = at(i);
      const [x2, y2] = at(i + 1);
      if (i === 0) {
        const [x0, y0] = at(n - 1);
        c.moveTo((x0 + x) / 2, (y0 + y) / 2);
      }
      c.quadraticCurveTo(x, y, (x + x2) / 2, (y + y2) / 2);
    }
    c.fill();
    for (let i = 0; i < 3; i++) {
      const a = s.lobes[i]! * 9;
      c.beginPath();
      c.arc(Math.cos(a) * s.r * 1.35, Math.sin(a) * s.r * 1.35, s.r * 0.1 * s.lobes[i + 3]!, 0, TAU);
      c.fill();
    }
    c.restore();
  }

  private drawFinger(c: CanvasRenderingContext2D, f: Blade): void {
    const pts = f.trail;
    const tip = f.tip;
    const width = this.unit * 0.17;
    const now = performance.now();
    if (pts.length > 2 && f.speed > CUT_SPEED * this.h * 0.5) {
      const left: [number, number][] = [];
      const right: [number, number][] = [];
      pts.forEach((p, i) => {
        const q = pts[Math.min(i + 1, pts.length - 1)]!;
        const o = pts[Math.max(i - 1, 0)]!;
        const d = Math.hypot(q.x - o.x, q.y - o.y) || 1;
        const k = width * (i / (pts.length - 1)) * Math.max(0, 1 - (now - tip.t) / 200);
        left.push([p.x - ((q.y - o.y) / d) * k, p.y + ((q.x - o.x) / d) * k]);
        right.unshift([p.x + ((q.y - o.y) / d) * k, p.y - ((q.x - o.x) / d) * k]);
      });
      c.fillStyle = this.bladeColor;
      c.beginPath();
      for (const [x, y] of [...left, ...right]) c.lineTo(x, y);
      c.fill();
    }
    c.fillStyle = this.bladeColor;
    c.beginPath();
    c.arc(tip.x, tip.y, width, 0, TAU);
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,.55)';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(tip.x, tip.y, width * 2.1, 0, TAU);
    c.stroke();
  }

  private drawNotes(c: CanvasRenderingContext2D): void {
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    for (const n of this.notes) {
      const pop = Math.min(1, n.age * 9);
      let size = this.unit * 0.62 * n.size * (0.6 + 0.4 * pop);
      c.globalAlpha = Math.min(1, (1.1 - n.age) * 3);
      c.font = `${size}px Shrikhand`;
      const fit = (this.w * 0.92) / c.measureText(n.text).width;
      if (fit < 1) c.font = `${(size *= fit)}px Shrikhand`;
      c.lineWidth = size * 0.2;
      c.strokeStyle = '#141c5c';
      c.fillStyle = n.color;
      const y = n.y - n.age * this.unit * 0.8;
      c.strokeText(n.text, n.x, y);
      c.fillText(n.text, n.x, y);
    }
    c.globalAlpha = 1;
  }
}

function star(c: CanvasRenderingContext2D, points: number, outer: number, inner: number): void {
  c.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * TAU;
    const r = i % 2 ? inner : outer;
    c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  c.closePath();
  c.fill();
}

/** Un'ondata di lanci: qualche frutto, magari con una cipolla o una bomba in mezzo. */
export function wave(count: number, wanted: readonly Kind[], hazards: Record<Hazard, number>): Kind[] {
  const kinds: Kind[] = Array.from({ length: count }, () =>
    wanted.length && Math.random() < 0.55 ? pick(wanted) : pick(fruitKinds));
  for (const kind of ['cipolla', 'bomba'] as const) if (Math.random() < hazards[kind]) kinds.push(kind);
  return kinds.sort(() => Math.random() - 0.5);
}
