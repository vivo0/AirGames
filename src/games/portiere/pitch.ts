import type { Finger } from '../../engine/fingers';
import { sound } from '../../engine/audio';
import { DEPTH, project, type Spot } from '../flight';
import { drawFootball, drawGlove, drawStriker, INK, RED, YELLOW } from './figures';
import type { Shot } from './shots';

const TAU = Math.PI * 2;
/**
 * La webcam arriva sempre un po' in ritardo sulla mano vera: una parata vale anche se il guantone
 * passa di lì un attimo prima o un attimo dopo il pallone. In secondi.
 */
const EARLY = 0.07;
const LATE = 0.11;
/** Un guantone perso durante un tuffo resta dov'era per un po', pronto a ricollegarsi alla mano. */
const LINGER = 0.35;
/** Più vicino di così al centro del guantone, in frazioni della portata, è una presa. */
const CATCH = 0.45;
const HOLD = 0.5;
const AFTER_KICK = 0.55;
const RETURN = 0.6;
const NOTE_LIFE = 1.1;
const NET_LIFE = 1;
const SHIRTS = [RED, '#1c3fd1'];

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

interface Glove extends Spot {
  id: number;
  r: number;
  side: -1 | 1;
  /** Secondi da quando la mano non si vede */
  lost: number;
  /** Tratti percorsi in questo fotogramma */
  path: [Spot, Spot][];
}

interface Striker {
  shot: Shot;
  /** Posizione del pallone sul campo, in frazioni della larghezza */
  spot: number;
  age: number;
  shirt: string;
}

interface Ball {
  shot: Shot;
  spot: number;
  t: number;
  rot: number;
  /** Quanto ci è arrivato vicino ogni guantone, in frazioni della portata */
  touch: Map<Glove, number>;
  done: boolean;
}

interface Loose extends Spot { vx: number; vy: number; r: number; rot: number; heavy: boolean }
interface Spark extends Spot { vx: number; vy: number; r: number; life: number; color: string }
interface Note extends Spot { text: string; age: number; size: number; color: string }

/** La porta vista da dentro: guantoni, palloni e disegno. Punti, gol e ritmo stanno nelle regole. */
export class Pitch {
  w = 1;
  h = 1;
  /** Si gioca col cursore: c'è un guantone solo */
  pointer = false;
  /** Da quanti secondi non si vede nessuna mano */
  missing = 99;
  /** Da quanti secondi non se ne vedono due */
  missingPair = 99;
  /** Se restituisce un tiro, il pallone respinto torna all'attaccante che lo calcia. */
  onSave: (caught: boolean, shot: Shot) => Shot | null = () => null;
  onGoal: () => void = () => {};
  onStart: () => void = () => {};

  private gloves: Glove[] = [];
  private strikers: Striker[] = [];
  private balls: Ball[] = [];
  private returning: { ball: Ball; age: number }[] = [];
  private held: { glove: Glove; age: number; shot: Shot; rot: number }[] = [];
  private loose: Loose[] = [];
  private sparks: Spark[] = [];
  private notes: Note[] = [];
  private net: (Spot & { age: number }) | null = null;
  private gate: { age: number; fill: number } | null = null;

  get unit(): number {
    return Math.max(34, Math.min(this.h * 0.088, this.w * 0.105));
  }

  /** Sta arrivando qualcosa: il prossimo attacco aspetta. */
  get busy(): boolean {
    return this.strikers.some((s) => s.age < s.shot.windup) || this.balls.some((b) => b.t < b.shot.flight * 0.7);
  }

  get flying(): number {
    return this.balls.filter((b) => !b.done).length;
  }

  private get eye(): Spot { return { x: this.w / 2, y: this.h * 0.4 }; }
  private get ground(): number { return this.h * 0.99; }

  /** Dove possono arrivare i tiri: ai bordi le mani uscirebbero dall'inquadratura. */
  private get zone() {
    return { x: this.w / 2, y: this.h * 0.54, rx: Math.min(this.w * 0.36, this.h * 0.72), ry: this.h * 0.23 };
  }

  private get goal() {
    const { x, y, rx, ry } = this.zone;
    const half = Math.min(rx + this.unit * 1.9, this.w * 0.47);
    return { left: x - half, right: x + half, top: y - ry - this.unit * 1.5 };
  }

  private get gates(): Spot[] {
    const y = this.h * 0.64;
    if (this.pointer) return [{ x: this.w / 2, y }];
    const dx = Math.min(this.unit * 2.6, this.w * 0.24);
    return [{ x: this.w / 2 - dx, y }, { x: this.w / 2 + dx, y }];
  }

  resize(w: number, h: number): void {
    // Tiri e attaccanti sono in frazioni del campo: solo gli avanzi sono in px.
    if (w !== this.w || h !== this.h) {
      this.loose = [];
      this.sparks = [];
      this.net = null;
    }
    this.w = w;
    this.h = h;
  }

  clear(): void {
    this.strikers = [];
    this.balls = [];
    this.returning = [];
    this.held = [];
    this.gate = null;
  }

  /** I cerchi da riempire coi guantoni per cominciare. */
  openGate(): void {
    this.gate = { age: 0, fill: 0 };
  }

  note(text: string, x = this.w / 2, y = this.h * 0.27, size = 1, color = '#fff'): void {
    const pad = this.unit * 1.6;
    this.notes.push({ text, x: clamp(x, pad, this.w - pad), y: Math.max(pad, y), age: 0, size, color });
  }

  /** Manda in campo un attaccante per ogni tiro. */
  attack(shots: readonly Shot[]): void {
    shots.forEach((shot, i) => {
      const spot = shots.length > 1 ? 0.5 + (i - (shots.length - 1) / 2) * 0.16 : 0.5 + rand(-0.07, 0.07);
      this.strikers.push({ shot, spot, age: 0, shirt: SHIRTS[i % SHIRTS.length]! });
    });
  }

  /** Una scritta appena sopra al punto d'arrivo di un tiro. */
  noteAt(text: string, shot: Shot, color: string): void {
    const { x, y } = this.near(shot);
    this.note(text, x, y - this.unit * 1.5, 0.9, color);
  }

  // ——— Movimento

  update(dt: number, fingers: readonly Finger[]): void {
    this.moveGloves(dt, fingers);
    this.moveGate(dt);
    this.moveStrikers(dt);
    this.moveBalls(dt);
    for (const o of [...this.loose, ...this.sparks]) {
      o.vy += this.h * 1.6 * dt;
      o.x += o.vx * dt;
      o.y += o.vy * dt;
    }
    for (const o of this.loose) o.rot += dt * 7;
    for (const s of this.sparks) s.life -= dt;
    for (const o of [...this.notes, ...this.returning, ...this.held]) o.age += dt;
    if (this.net && (this.net.age += dt) > NET_LIFE) this.net = null;
    this.loose = this.loose.filter((o) => o.y < this.h + o.r * 2);
    this.sparks = this.sparks.filter((s) => s.life > 0);
    this.notes = this.notes.filter((n) => n.age < NOTE_LIFE);
    this.returning = this.returning.filter((b) => b.age < RETURN);
    this.held = this.held.filter((b) => b.age < HOLD);
  }

  private moveGloves(dt: number, fingers: readonly Finger[]): void {
    for (const g of this.gloves) {
      g.lost += dt;
      g.path = [];
    }
    for (const f of fingers) {
      let glove = this.gloves.find((g) => g.id === f.id);
      if (!glove) {
        // Ricomparsa dopo un tuffo: è la mano appena persa, quindi il tratto si ricollega.
        glove = this.gloves
          .filter((g) => !fingers.some((other) => other.id === g.id))
          .sort((a, b) => Math.hypot(a.x - f.tip.x, a.y - f.tip.y) - Math.hypot(b.x - f.tip.x, b.y - f.tip.y))[0];
        if (glove) {
          glove.id = f.id;
          glove.path.push([{ x: glove.x, y: glove.y }, f.tip]);
        } else {
          glove = { id: f.id, x: f.tip.x, y: f.tip.y, r: 1, side: f.tip.x < this.w / 2 ? -1 : 1, lost: 0, path: [] };
          this.gloves.push(glove);
        }
      }
      glove.path.push(...f.fresh);
      glove.x = f.tip.x;
      glove.y = f.tip.y;
      // Stare attaccati alla webcam non deve rendere i guantoni enormi.
      glove.r = f.radius ? clamp(f.radius, this.unit * 0.95, this.unit * 1.5) : this.unit * 1.2;
      glove.lost = 0;
      this.pointer = !f.radius;
    }
    this.gloves = this.gloves.filter((g) => g.lost < LINGER);
    for (const g of this.gloves) g.path.push([g, g]);
    const [a, b] = this.gloves;
    if (a && b && (a.side === b.side || Math.abs(a.x - b.x) > this.unit * 0.5)) {
      a.side = a.x < b.x ? -1 : 1;
      b.side = a.side === 1 ? -1 : 1;
    }
    this.missing = fingers.length ? 0 : this.missing + dt;
    this.missingPair = fingers.length > 1 ? 0 : this.missingPair + dt;
  }

  private moveGate(dt: number): void {
    const { gate, gates } = this;
    if (!gate) return;
    gate.age += dt;
    const inside = gate.age < 0.4 ? 0 : gates.filter((s) => this.filled(s)).length;
    // Con una mano sola si parte lo stesso, ma bisogna insistere: forse l'altra sta arrivando.
    const speed = inside === gates.length ? 1 / 1.1 : inside ? 1 / 3.5 : -2;
    gate.fill = clamp(gate.fill + dt * speed, 0, 1);
    if (gate.fill < 1) return;
    this.gate = null;
    this.onStart();
  }

  private filled(s: Spot): boolean {
    return this.gloves.some((g) => Math.hypot(g.x - s.x, g.y - s.y) < this.unit * 1.1);
  }

  private moveStrikers(dt: number): void {
    // Se le mani non si vedono, chi non ha ancora calciato aspetta.
    const waiting = this.missing > 0.4;
    for (const s of this.strikers) {
      const before = s.age;
      if (waiting && before < s.shot.windup) continue;
      s.age += dt;
      if (before >= s.shot.windup || s.age < s.shot.windup) continue;
      this.balls.push({ shot: s.shot, spot: s.spot, t: 0, rot: rand(0, TAU), touch: new Map(), done: false });
      sound.tone(s.shot.heavy ? 130 : 210, 55, 0.13, s.shot.heavy ? 0.9 : 0.6);
      sound.hiss(1400, 500, 0.18, 0.25);
    }
    this.strikers = this.strikers.filter((s) => s.age < s.shot.windup + AFTER_KICK);
  }

  private moveBalls(dt: number): void {
    for (const b of this.balls) {
      if (b.done) continue;
      b.t += dt;
      b.rot += dt * (b.shot.curve ? 12 : 6);
      const late = b.t - b.shot.flight;
      if (late < -EARLY) continue;
      const near = this.near(b.shot);
      for (const g of this.gloves) {
        const reach = this.reach(g, b.shot);
        for (const [from, to] of g.path) {
          const d = distance(near, from, to) / reach;
          if (d < (b.touch.get(g) ?? Infinity)) b.touch.set(g, d);
        }
      }
      if (late < 0) continue;
      const hits = [...b.touch].filter(([, d]) => d <= 1).sort((x, y) => x[1] - y[1]);
      if (hits.length >= (b.shot.heavy ? 2 : 1)) this.save(b, hits[0]![0], b.shot.heavy || hits[0]![1] < CATCH);
      else if (late > LATE) {
        this.score(b, hits.length > 0);
        return;
      }
    }
    this.balls = this.balls.filter((b) => !b.done);
  }

  private save(b: Ball, glove: Glove, caught: boolean): void {
    b.done = true;
    const at = this.near(b.shot);
    this.burst(at, caught ? YELLOW : '#fff', caught ? 16 : 9);
    const again = this.onSave(caught, b.shot);
    if (again) {
      this.returning.push({ ball: b, age: 0 });
      this.strikers.push({ shot: again, spot: b.spot, age: 0, shirt: SHIRTS[0]! });
    } else if (caught) {
      this.held.push({ glove, age: 0, shot: b.shot, rot: b.rot });
    } else {
      const side = Math.sign(at.x - glove.x) || 1;
      this.loose.push({ ...at, vx: side * this.h * rand(0.4, 0.8), vy: -this.h * rand(0.5, 0.8), r: this.radius(b.shot), rot: b.rot, heavy: b.shot.heavy });
    }
    sound.tone(caught ? 170 : 260, caught ? 90 : 130, 0.14, 0.7);
    sound.hiss(caught ? 700 : 1100, 400, 0.1, 0.35);
  }

  private score(b: Ball, oneHand: boolean): void {
    const at = this.near(b.shot);
    this.net = { ...at, age: 0 };
    // Un gol alla volta: il gioco si ferma e si riparte.
    this.clear();
    this.note('Gol!', this.w / 2, this.h * 0.46, 2.6, '#fff');
    if (oneHand) this.note('Servono due mani', this.w / 2, this.h * 0.62, 1, YELLOW);
    sound.hiss(500, 220, 0.5, 0.5, 0.7);
    sound.tone(330, 160, 0.5, 0.3, 0.05, 'triangle');
    this.onGoal();
  }

  private burst(at: Spot, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const a = rand(0, TAU);
      const v = this.h * rand(0.2, 0.65);
      this.sparks.push({ ...at, vx: Math.cos(a) * v, vy: Math.sin(a) * v - this.h * 0.2, r: this.unit * rand(0.05, 0.14), life: rand(0.3, 0.7), color });
    }
  }

  // ——— Misure

  private radius(shot: Shot): number {
    return this.unit * 0.8 * shot.size;
  }

  private reach(g: Glove, shot: Shot): number {
    return g.r * 0.9 + this.radius(shot) * 0.6;
  }

  private near(shot: Shot): Spot {
    const { x, y, rx, ry } = this.zone;
    return { x: x + shot.x * rx, y: y + shot.y * ry };
  }

  /** Il pallone fermo sul campo, davanti all'attaccante. */
  private far(spot: number, shot: Shot): Spot {
    const { eye, ground } = this;
    return { x: spot * this.w, y: eye.y + (ground - eye.y - this.radius(shot)) / (1 + DEPTH) };
  }

  private place(b: Ball, p: number): Spot & { r: number } {
    const { x, y, k } = project(this.eye, { far: this.far(b.spot, b.shot), near: this.near(b.shot), p }, b.shot.curve * this.h * 0.75, this.h * 0.14);
    return { x, y, r: this.radius(b.shot) * k };
  }

  // ——— Disegno

  draw(c: CanvasRenderingContext2D): void {
    this.drawField(c);
    for (const s of this.strikers) this.drawStriker(c, s);
    for (const { ball, age } of this.returning) {
      const { x, y, r } = this.place(ball, 1 - age / RETURN);
      drawFootball(c, x, y, r, ball.rot - age * 9);
    }
    for (const b of this.balls) this.drawTarget(c, b);
    if (this.gate) this.drawGates(c, this.gate);
    for (const g of this.gloves) {
      c.globalAlpha = clamp(1 - g.lost / LINGER, 0, 1);
      const squeeze = this.held.some((b) => b.glove === g) ? 0.92 : 1;
      drawGlove(c, g.x, g.y, g.r * squeeze, g.side, clamp((g.x - this.w / 2) / this.w, -0.5, 0.5) * 0.9);
    }
    c.globalAlpha = 1;
    for (const b of this.held) {
      const r = this.radius(b.shot) * Math.min(1, (HOLD - b.age) * 9);
      drawFootball(c, b.glove.x, b.glove.y - b.glove.r * 0.35, r, b.rot, b.shot.heavy);
    }
    // I palloni stanno sopra ai guantoni: da lontano sono piccoli e le mani li coprirebbero.
    for (const b of [...this.balls].sort((x, y) => x.t / x.shot.flight - y.t / y.shot.flight)) {
      const { x, y, r } = this.place(b, b.t / b.shot.flight);
      drawFootball(c, x, y, r, b.rot, b.shot.heavy);
    }
    for (const o of this.loose) drawFootball(c, o.x, o.y, o.r, o.rot, o.heavy);
    for (const s of this.sparks) {
      c.fillStyle = s.color;
      c.beginPath();
      c.arc(s.x, s.y, s.r * Math.min(1, s.life * 4), 0, TAU);
      c.fill();
    }
    if (this.net) this.drawNet(c, this.net);
    this.drawNotes(c);
  }

  /** Righe dell'area in prospettiva e i pali attorno a chi gioca. */
  private drawField(c: CanvasRenderingContext2D): void {
    const { eye, ground, unit, goal } = this;
    const at = (x: number, p: number): [number, number] => {
      const k = 1 / (1 + DEPTH * (1 - p));
      return [eye.x + (x - eye.x) * k, eye.y + (ground - eye.y) * k];
    };
    const half = (goal.right - goal.left) / 2;
    c.lineJoin = 'round';
    c.lineCap = 'butt';
    c.strokeStyle = 'rgb(255 255 255 / 0.55)';
    for (const [grow, p, width] of [[1.25, 0.72, 0.09], [2.3, 0.25, 0.05]] as const) {
      c.lineWidth = unit * width;
      c.beginPath();
      c.moveTo(...at(eye.x - half * grow, 1));
      c.lineTo(...at(eye.x - half * grow, p));
      c.lineTo(...at(eye.x + half * grow, p));
      c.lineTo(...at(eye.x + half * grow, 1));
      c.stroke();
    }
    for (const [color, width] of [[INK, 0.36], ['#fff', 0.24]] as const) {
      c.strokeStyle = color;
      c.lineWidth = unit * width;
      c.beginPath();
      c.moveTo(goal.left, this.h + unit);
      c.lineTo(goal.left, goal.top);
      c.lineTo(goal.right, goal.top);
      c.lineTo(goal.right, this.h + unit);
      c.stroke();
    }
  }

  private drawStriker(c: CanvasRenderingContext2D, s: Striker): void {
    const { shot, age } = s;
    const run = age / shot.windup;
    const ball = this.far(s.spot, shot);
    const feet = this.eye.y + (this.ground - this.eye.y) / (1 + DEPTH);
    const size = this.unit * 2.3;
    c.globalAlpha = Math.min(1, age * 7, Math.max(0, (shot.windup + AFTER_KICK - age) * 5));
    // Arriva di lato e si ferma accanto al pallone.
    drawStriker(c, ball.x - size * (0.1 + 0.55 * Math.max(0, 1 - run)), feet - size * 0.02, size, run, shot.x, s.shirt);
    if (run < 1 && !shot.rebound) drawFootball(c, ball.x, ball.y, this.radius(shot) / (1 + DEPTH), 0, shot.heavy);
    c.globalAlpha = 1;
  }

  private ring(c: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, width: number): void {
    for (const [ink, w] of [[INK, width * 2], [color, width]] as const) {
      c.strokeStyle = ink;
      c.lineWidth = w;
      c.beginPath();
      c.arc(x, y, Math.max(1, r), 0, TAU);
      c.stroke();
    }
  }

  /** Si stringe sul punto d'arrivo; col passare del tempo compare sempre più tardi. */
  private drawTarget(c: CanvasRenderingContext2D, { shot, t }: Ball): void {
    const p = Math.min(1, t / shot.flight);
    if (p < shot.reveal) return;
    const { x, y } = this.near(shot);
    this.ring(c, x, y, this.radius(shot) * (1 + 0.9 * (1 - p)), shot.heavy ? RED : YELLOW, this.unit * (0.04 + 0.075 * p * p));
  }

  private drawGates(c: CanvasRenderingContext2D, g: { age: number; fill: number }): void {
    const r = this.unit * 1.75 * Math.min(1, g.age * 5);
    c.lineCap = 'round';
    for (const s of this.gates) {
      c.setLineDash([this.unit * 0.32, this.unit * 0.3]);
      this.ring(c, s.x, s.y, r, '#fff', this.unit * 0.09);
      c.setLineDash([]);
      if (g.fill <= 0 || !this.filled(s)) continue;
      c.strokeStyle = YELLOW;
      c.lineWidth = this.unit * 0.2;
      c.beginPath();
      c.arc(s.x, s.y, r, -Math.PI / 2, -Math.PI / 2 + TAU * g.fill);
      c.stroke();
    }
  }

  /** La rete che si gonfia dove è entrato il pallone. */
  private drawNet(c: CanvasRenderingContext2D, net: Spot & { age: number }): void {
    const { goal, unit, h } = this;
    const step = unit * 0.6;
    const push = Math.exp(-net.age * 4) * Math.cos(net.age * 16) * unit * 1.3;
    const bend = (x: number, y: number): [number, number] => {
      const dx = x - net.x;
      const dy = y - net.y;
      const d = Math.hypot(dx, dy) || 1;
      const k = push * Math.exp(-((d / (unit * 2.4)) ** 2)) * Math.min(1, d / unit);
      return [x + (dx / d) * k, y + (dy / d) * k];
    };
    c.globalAlpha = Math.min(0.75, (NET_LIFE - net.age) * 1.6);
    c.strokeStyle = '#fff';
    c.lineWidth = Math.max(1.5, unit * 0.035);
    c.beginPath();
    for (let x = goal.left; x <= goal.right; x += step) {
      c.moveTo(...bend(x, goal.top));
      for (let y = goal.top + step / 2; y < h + step; y += step / 2) c.lineTo(...bend(x, y));
    }
    for (let y = goal.top; y < h + step; y += step) {
      c.moveTo(...bend(goal.left, y));
      for (let x = goal.left + step / 2; x <= goal.right; x += step / 2) c.lineTo(...bend(x, y));
    }
    c.stroke();
    c.globalAlpha = 1;
  }

  private drawNotes(c: CanvasRenderingContext2D): void {
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    for (const n of this.notes) {
      let size = this.unit * 0.62 * n.size * (0.6 + 0.4 * Math.min(1, n.age * 9));
      c.globalAlpha = Math.min(1, (NOTE_LIFE - n.age) * 3);
      c.font = `${size}px Shrikhand`;
      const fit = (this.w * 0.92) / c.measureText(n.text).width;
      if (fit < 1) c.font = `${(size *= fit)}px Shrikhand`;
      c.lineWidth = size * 0.2;
      c.strokeStyle = INK;
      c.fillStyle = n.color;
      const y = n.y - n.age * this.unit * 0.8;
      c.strokeText(n.text, n.x, y);
      c.fillText(n.text, n.x, y);
    }
    c.globalAlpha = 1;
  }
}

/** Distanza di un punto da un tratto: così un tuffo veloce non salta il pallone tra due fotogrammi. */
function distance(p: Spot, a: Spot, b: Spot): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = dx * dx + dy * dy;
  const t = len ? clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / len, 0, 1) : 0;
  return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t);
}
