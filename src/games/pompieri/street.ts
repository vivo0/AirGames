import type { Finger } from '../../engine/fingers';
import { sound } from '../../engine/audio';
import {
  drawAmbulance, drawBuilding, drawFireman, drawJumper, drawPiano, drawSheet, INK, RED, YELLOW, type Jumper, type Sheet,
} from './figures';

/** Qui si misura tutto in altezze dello schermo: y va da 0 a 1, x da 0 a `W`. */
const TAU = Math.PI * 2;
const GRAVITY = 0.6;
const GROUND = 0.93;
const ROOF = 0.68;
const TOP = 0.15;
const WINDOWS = [0.29, 0.5] as const;
const NOTE_LIFE = 1.2;
/** Quanto si affaccia chi sta per saltare, e quanto preavviso dà il pianoforte */
const CALL = 1;
const WARN = 1.3;
/** Distanze tra le mani: telo floscio, telo ben teso, telo che scappa */
const LIMP = 0.15;
const TAUT = 0.5;
const SLIP = 0.68;
/** Una mano persa per meno di così non ferma niente */
const BLIND = 0.35;
/** Una mano che ricompare entro questa distanza è la stessa; più lontano, dopo un po', la sostituisce un'altra */
const NEAR = 0.3;
const SWAP = 1.5;

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

interface Spot { x: number; y: number }
interface Hand extends Spot { id: number | null; missing: number; vx: number }
interface Gate extends Spot { fill: number }
interface Person extends Spot {
  kind: Jumper;
  vx: number;
  vy: number;
  rot: number;
  spin: number;
  age: number;
  /** Distanza dal telo al fotogramma prima, per capire se l'ha attraversato */
  gap: number;
  state: 'call' | 'air' | 'hurt';
  timer: number;
}
interface Piano extends Spot { vy: number; warn: number; gap: number; rot: number }
interface Spark extends Spot { vx: number; vy: number; r: number; life: number; color: string }
interface Note extends Spot { text: string; age: number; size: number; color: string }

/** La strada: telo, gente, pianoforti e disegno. Vite, punti e ritmo stanno nelle regole. */
export class Street {
  W = 0;
  /** La scena va più in fretta con l'andare della partita */
  rate = 1;
  onSaved: (kind: Jumper, x: number, y: number) => void = () => {};
  onFall: (x: number) => void = () => {};
  onPiano: (hit: boolean, x: number) => void = () => {};
  onStart: () => void = () => {};

  private h = 1;
  private hands: [Hand, Hand] = [{ id: null, x: 0, y: 0, missing: 99, vx: 0 }, { id: null, x: 0, y: 0, missing: 99, vx: 0 }];
  private gates: Gate[] = [];
  private people: Person[] = [];
  private pianos: Piano[] = [];
  private sparks: Spark[] = [];
  private notes: Note[] = [];
  private patches = 0;
  /** Rimbalzo del telo dopo un tuffo */
  private dip = 0;
  private dipV = 0;
  private slipped = false;
  private glad = 0;
  private clock = 0;
  /** Da 0 a 1: senza mani in vista la scena si ferma, poi riparte dolcemente */
  private flow = 1;

  constructor(private mouse: boolean) {}

  /** Su schermi stretti figure, telo e balzi si rimpiccioliscono insieme. */
  private get S(): number { return Math.min(1, this.W / 1.5); }
  private get size(): number { return 0.062 * this.S; }
  private get wall(): number { return 0.24 * this.S; }
  private get van(): number { return this.W - 0.3 * this.S; }

  /** Quanti corpi ci sono in scena, affacciati compresi */
  get crowd(): number { return this.people.filter((p) => p.state !== 'hurt').length; }
  get pianoComing(): boolean { return this.pianos.length > 0; }
  /** Mani che mancano all'appello */
  get lost(): number { return this.mouse ? 0 : this.hands.filter((h) => h.missing > BLIND).length; }
  get frozen(): boolean { return this.hands.some((h) => h.missing > BLIND); }

  resize(w: number, h: number): void {
    const before = this.W;
    this.h = h;
    this.W = w / h;
    if (!before) {
      this.hands[0].x = this.W / 2 - 0.2 * this.S;
      this.hands[1].x = this.W / 2 + 0.2 * this.S;
      for (const hand of this.hands) hand.y = 0.7;
      return;
    }
    const k = this.W / before;
    for (const p of [...this.hands, ...this.gates, ...this.people, ...this.pianos, ...this.sparks, ...this.notes]) p.x *= k;
  }

  clear(): void {
    this.people = [];
    this.pianos = [];
    this.gates = [];
    this.patches = 0;
    this.rate = 1;
  }

  /** I cerchi da riempire per cominciare: uno per mano, o uno solo col mouse. */
  openGates(): void {
    const offs = this.mouse ? [0] : [-0.24, 0.24];
    this.gates = offs.map((dx) => ({ x: this.W / 2 + dx * this.S, y: 0.72, fill: 0 }));
  }

  note(text: string, x = this.W / 2, y = 0.3, size = 1, color = '#fff'): void {
    this.notes.push({ text, x, y, age: 0, size, color });
  }

  /** Qualcuno si affaccia. Falso se arriverebbe al telo insieme a un altro: meglio riprovare tra poco. */
  call(kind: Jumper): boolean {
    const row = Math.random() < 0.6 ? 0 : 1;
    const y = WINDOWS[row]!;
    if (this.people.some((p) => p.state === 'call')) return false;
    const eta = CALL + this.fallTime(y, -0.26, kind);
    if (this.people.some((p) => p.state === 'air' && Math.abs(this.fallTime(p.y, p.vy, p.kind) - eta) < 0.6)) return false;
    this.people.push({
      kind, x: this.wall - this.size * 0.95, y, vx: 0, vy: 0, rot: 0, spin: 0, age: rand(0, 3), gap: 1, state: 'call', timer: CALL,
    });
    sound.tone(kind === 'gatto' ? 900 : 620, kind === 'gatto' ? 640 : 820, 0.22, 0.12, 0, 'triangle');
    return true;
  }

  private fallTime(y: number, vy: number, kind: Jumper): number {
    const g = this.weight(kind);
    return (-vy + Math.sqrt(Math.max(0, vy * vy + 2 * g * (0.65 - y)))) / g;
  }

  /** La nonna ha l'ombrello. */
  private weight(kind: Jumper): number { return GRAVITY * (kind === 'nonna' ? 0.7 : 1); }

  /** Il pianoforte mira al telo, dov'è adesso. */
  dropPiano(): void {
    const [a, b] = this.sorted();
    const pad = this.size * 1.8;
    this.pianos.push({ x: clamp((a.x + b.x) / 2, this.wall + pad, this.van - pad), y: -0.1, vy: 0, warn: WARN, gap: 1, rot: 0 });
    sound.tone(196, 185, 0.5, 0.2, 0, 'triangle');
    sound.tone(233, 220, 0.5, 0.2, 0, 'triangle');
  }

  // ——— Movimento

  update(dt: number, fingers: readonly Finger[]): void {
    this.clock += dt;
    if (this.mouse) this.followCursor(dt, fingers[0]);
    else this.followHands(dt, fingers);
    this.moveSheet(dt);
    this.moveGates(dt);
    this.flow = this.frozen ? Math.max(0, this.flow - dt * 4) : Math.min(1, this.flow + dt * 1.6);
    const step = dt * this.flow * this.rate;
    if (step > 0) {
      for (const p of this.people) this.movePerson(p, step);
      for (const p of this.pianos) this.movePiano(p, step);
    }
    this.people = this.people.filter((p) => p.state !== 'hurt' || p.timer > 0);
    this.pianos = this.pianos.filter((p) => p.y < 2);
    this.glad = Math.max(0, this.glad - dt * 2);
    for (const s of this.sparks) {
      s.vy += 1.6 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt;
    }
    this.sparks = this.sparks.filter((s) => s.life > 0);
    for (const n of this.notes) n.age += dt;
    this.notes = this.notes.filter((n) => n.age < NOTE_LIFE);
  }

  /** Mani per bordo del telo: quella più a sinistra e quella più a destra, di chiunque siano. */
  private sorted(): [Hand, Hand] {
    const [a, b] = this.hands;
    return a.x <= b.x ? [a, b] : [b, a];
  }

  private reach(hand: Hand, x: number, y: number, dt: number): void {
    // Dopo un'assenza si riparte da dove la mano ricompare, senza trascinarsi il telo.
    const k = hand.missing > BLIND ? 1 : 1 - Math.exp(-dt * 35);
    const before = hand.x;
    hand.x += (x - hand.x) * k;
    hand.y += (y - hand.y) * k;
    hand.vx = k === 1 ? 0 : clamp((hand.x - before) / Math.max(dt, 0.001), -2, 2);
    hand.missing = 0;
  }

  /** Il cursore è uno solo: sta al centro di un telo già teso. */
  private followCursor(dt: number, seen: Finger | undefined): void {
    this.hands.forEach((hand, i) => {
      if (!seen) hand.missing += dt;
      else {
        const x = clamp(seen.tip.x / this.h, this.wall + 0.1 * this.S, this.W - 0.2 * this.S);
        this.reach(hand, x + (i ? 0.19 : -0.19) * this.S, clamp(seen.tip.y / this.h, 0.4, 0.84), dt);
      }
    });
  }

  /**
   * Chi gioca può mostrare anche l'altra mano: finché ci sono i cerchi vale la mano più vicina a ognuno,
   * poi si seguono sempre quelle due. Se una sparisce si aspetta che ricompaia lì vicino, prima di prenderne un'altra.
   */
  private followHands(dt: number, fingers: readonly Finger[]): void {
    const free = new Set(fingers);
    const taken = new Map<Hand, Finger>();
    if (!this.gates.length) for (const hand of this.hands) {
      const same = fingers.find((f) => f.id === hand.id);
      if (same) {
        taken.set(hand, same);
        free.delete(same);
      }
    }
    const pairs = this.hands.flatMap((hand, i) => {
      const from = this.gates[i] ?? hand;
      return [...free].map((f) => ({ hand, f, d: Math.hypot(f.tip.x / this.h - from.x, f.tip.y / this.h - from.y) }));
    }).filter(({ hand, d }) => this.gates.length || d < NEAR || hand.missing > SWAP).sort((p, q) => p.d - q.d);
    for (const { hand, f } of pairs) {
      if (taken.has(hand) || !free.has(f)) continue;
      taken.set(hand, f);
      free.delete(f);
    }
    for (const hand of this.hands) {
      const f = taken.get(hand);
      if (!f) {
        hand.missing += dt;
        continue;
      }
      if (hand.id !== f.id) hand.missing = 99;
      hand.id = f.id;
      this.reach(hand, f.tip.x / this.h, f.tip.y / this.h, dt);
    }
  }

  private get span(): number {
    const [a, b] = this.hands;
    return Math.hypot(a.x - b.x, a.y - b.y) / this.S;
  }

  private get tension(): number { return clamp((this.span - LIMP) / (TAUT - LIMP), 0, 1); }

  private moveSheet(dt: number): void {
    // Una molla smorzata: il telo affonda e torna su.
    for (let left = dt; left > 0; left -= 0.008) {
      const s = Math.min(0.008, left);
      this.dipV += (-this.dip * 420 - this.dipV * 13) * s;
      this.dip += this.dipV * s;
    }
    if (this.mouse || this.frozen) return;
    if (!this.slipped && this.span > SLIP) {
      this.slipped = true;
      const [a, b] = this.sorted();
      this.note('Troppo teso!', (a.x + b.x) / 2, Math.min(a.y, b.y) - 0.05, 1.1, YELLOW);
      sound.hiss(700, 1800, 0.18, 0.4);
    } else if (this.slipped && this.span < TAUT) this.slipped = false;
  }

  private get sag(): number {
    const loose = Math.sqrt(Math.max(0, TAUT * TAUT - Math.min(TAUT, this.span) ** 2)) * 0.15;
    return loose * this.S + this.dip;
  }

  /** Altezza del telo in x, o null se lì non c'è. */
  private sheetAt(x: number, pad: number): number | null {
    if (this.slipped) return null;
    const [a, b] = this.sorted();
    if (x < a.x - pad || x > b.x + pad) return null;
    const t = clamp((x - a.x) / Math.max(0.001, b.x - a.x), 0, 1);
    return a.y + (b.y - a.y) * t + 4 * this.sag * t * (1 - t);
  }

  private moveGates(dt: number): void {
    if (!this.gates.length) return;
    this.gates.forEach((g, i) => {
      const at = this.mouse ? { x: (this.hands[0].x + this.hands[1].x) / 2, y: this.hands[0].y } : this.hands[i]!;
      const inside = this.hands[i]!.missing === 0 && Math.hypot(at.x - g.x, at.y - g.y) < 0.11 * this.S;
      g.fill = clamp(g.fill + (inside ? dt : -dt * 2) / 0.9, 0, 1);
    });
    if (this.gates.some((g) => g.fill < 1)) return;
    this.gates = [];
    this.onStart();
  }

  private movePerson(p: Person, dt: number): void {
    p.age += dt;
    const { size } = this;
    if (p.state === 'hurt') {
      p.timer -= dt;
      return;
    }
    if (p.state === 'call') {
      if ((p.timer -= dt) > 0) return;
      p.state = 'air';
      p.x = this.wall + size * 0.6;
      p.vx = rand(0.1, 0.2) * this.S;
      p.vy = -0.26;
      sound.hiss(500, 900, 0.18, 0.2);
      return;
    }
    p.vy += this.weight(p.kind) * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += p.spin * dt;
    const half = size * 0.7;
    const foot = p.y + size * 1.1;
    if (p.x < this.wall + half) { p.x = this.wall + half; p.vx = Math.abs(p.vx); }
    if (p.x > this.W - half) { p.x = this.W - half; p.vx = -Math.abs(p.vx) * 0.4; }

    if (p.x > this.van && p.vy > 0 && foot > ROOF) {
      if (foot < ROOF + 0.08) return this.save(p);
      p.x = this.van;
    }
    if (p.x > this.van - half && foot > ROOF + 0.08) { p.x = this.van - half; p.vx = -Math.abs(p.vx) * 0.5; }

    const y = this.sheetAt(p.x, size * 0.35);
    const gap = y === null ? 1 : y - foot;
    // Ripartendo dopo una pausa si perdona chi si trova appena sotto al telo.
    if (y !== null && p.vy > 0 && gap <= 0 && p.gap > (this.flow < 1 ? -0.2 : -0.05)) this.bounce(p, y);
    else p.gap = gap;

    if (p.y + size * 1.1 < GROUND || p.vy < 0) return;
    p.y = GROUND - size * 0.55;
    p.rot = Math.PI / 2;
    p.state = 'hurt';
    p.timer = 1.3;
    this.burst(p.x, GROUND, 10, ['#ffe9c9', '#fff']);
    sound.tone(280, 90, 0.35, 0.5);
    this.note('Ahia!', p.x, GROUND - 0.14, 1.1);
    this.onFall(p.x);
  }

  /** Più il telo è teso più si vola; se pende da una parte si va di là. */
  private bounce(p: Person, y: number): void {
    const [a, b] = this.sorted();
    const light = p.kind === 'gatto' ? 1.18 : 1;
    const height = (0.15 + 0.36 * this.tension) * light;
    const slope = clamp((b.y - a.y) / Math.max(0.08, b.x - a.x), -0.6, 0.6);
    p.y = y - this.size * 1.1;
    p.gap = 1;
    p.vy = -Math.sqrt(2 * this.weight(p.kind) * Math.max(0.1, Math.min(height, p.y - 0.06)));
    p.vx = clamp(0.25 + slope * 0.7 + ((a.vx + b.vx) / 2) * 0.22, -0.3, 0.58) * this.S;
    p.rot = 0;
    p.spin = this.tension > 0.45 && p.kind !== 'nonna' ? ((Math.sign(p.vx) || 1) * TAU * this.weight(p.kind)) / (-2 * p.vy) : 0;
    this.dipV = 0.9 + 0.5 * this.tension;
    sound.tone(200, 380 + 320 * this.tension, 0.2, 0.45);
  }

  private save(p: Person): void {
    this.people = this.people.filter((o) => o !== p);
    this.glad = 1;
    this.burst(p.x, ROOF - 0.03, 12, [YELLOW, '#fff']);
    [659, 880].forEach((f, i) => sound.tone(f, f, 0.18, 0.18, i * 0.08, 'triangle'));
    this.onSaved(p.kind, p.x, ROOF - 0.12);
  }

  private movePiano(p: Piano, dt: number): void {
    if (p.warn > 0) {
      p.warn -= dt;
      if (p.warn <= 0) sound.tone(1200, 220, 1.1, 0.12);
      return;
    }
    p.vy += 0.95 * dt;
    p.y += p.vy * dt;
    p.rot = Math.sin(p.y * 9) * 0.12;
    const { size } = this;
    const half = size * 1.35;
    const foot = p.y + size * 1.2;
    // Conta tutta la larghezza, con un po' di tolleranza sugli spigoli.
    const ys = [-0.8, -0.4, 0, 0.4, 0.8].flatMap((k) => this.sheetAt(p.x + k * half, 0) ?? []);
    const gap = ys.length ? Math.min(...ys) - foot : 1;
    if (ys.length && gap <= 0 && p.gap > -0.05) {
      this.patches++;
      this.dipV = 2.2;
      return this.smash(p, true, p.y);
    }
    p.gap = gap;
    if (foot >= GROUND) this.smash(p, false, GROUND - 0.05);
  }

  private smash(p: Piano, hit: boolean, y: number): void {
    p.y = 9;
    this.burst(p.x, y, 26, ['#7a3bb0', '#fff', INK]);
    sound.hiss(900, 120, 0.4, 0.7, 0.7);
    for (const f of [98, 139, 147, 208, 311, 330]) sound.tone(f, f * 0.98, 0.7, 0.12, Math.random() * 0.06, 'triangle');
    this.onPiano(hit, p.x);
  }

  private burst(x: number, y: number, count: number, colors: string[]): void {
    for (let i = 0; i < count; i++) {
      const a = rand(Math.PI, TAU);
      const v = rand(0.2, 0.75);
      this.sparks.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: rand(0.006, 0.016), life: rand(0.35, 0.85), color: colors[i % colors.length]!,
      });
    }
  }

  // ——— Disegno

  draw(c: CanvasRenderingContext2D): void {
    if (!this.W) return;
    c.save();
    c.scale(this.h, this.h);
    const { size } = this;
    c.fillStyle = '#dd8a62';
    c.fillRect(0, GROUND, this.W, 1 - GROUND);
    c.fillStyle = '#ffe9c9';
    c.fillRect(0, GROUND, this.W, 0.012);
    drawBuilding(c, this.wall, TOP, GROUND, WINDOWS, size, this.clock);
    for (const p of this.people) if (p.state === 'call') this.drawPerson(c, p);
    for (const p of this.pianos) if (p.warn > 0 || p.y < 1) this.drawThreat(c, p);
    for (const p of this.people) if (p.state === 'air') this.drawShadow(c, p);
    for (const p of this.people) if (p.x > this.van) this.drawPerson(c, p);
    drawAmbulance(c, this.van, 0.3 * this.S, ROOF, GROUND, size, this.glad, this.clock);
    this.drawGates(c);
    this.drawHolders(c);
    for (const p of this.people) if (p.state !== 'call' && p.x <= this.van) this.drawPerson(c, p);
    for (const p of this.pianos) {
      if (p.warn > 0 || p.y > 1) continue;
      c.save();
      c.translate(p.x, p.y);
      c.rotate(p.rot);
      c.scale(size * 1.4, size * 1.4);
      drawPiano(c);
      c.restore();
    }
    for (const s of this.sparks) {
      c.fillStyle = s.color;
      c.beginPath();
      c.arc(s.x, s.y, s.r * Math.min(1, s.life * 4), 0, TAU);
      c.fill();
    }
    this.drawNotes(c);
    c.restore();
  }

  private drawPerson(c: CanvasRenderingContext2D, p: Person): void {
    const { size } = this;
    c.save();
    c.translate(p.x, p.y);
    c.rotate(p.rot);
    c.scale(size, size);
    drawJumper(c, p.kind, p.age, p.state === 'hurt', p.state === 'air');
    c.restore();
    if (p.state !== 'call' || p.timer > CALL * 0.85) return;
    // Il fumetto: è il segnale che sta per saltare.
    const [bx, by] = [p.x + size * 2.5, p.y - size * 1.5];
    c.fillStyle = '#fff';
    c.beginPath();
    c.roundRect(bx - size * 1.45, by - size * 0.6, size * 2.9, size * 1.2, size * 0.5);
    c.fill();
    c.beginPath();
    c.moveTo(bx - size * 1.1, by + size * 0.3);
    c.lineTo(bx - size * 1.65, by + size * 1.1);
    c.lineTo(bx - size * 0.4, by + size * 0.5);
    c.fill();
    c.fillStyle = INK;
    this.text(c, p.kind === 'gatto' ? 'Miao!' : 'Aiuto!', bx, by + size * 0.04, size * 0.8, false);
  }

  private drawShadow(c: CanvasRenderingContext2D, p: Person): void {
    const near = clamp((p.y - 0.1) / 0.8, 0.2, 1);
    c.fillStyle = INK;
    c.globalAlpha = 0.35 * near + 0.15;
    c.beginPath();
    c.ellipse(p.x, GROUND - 0.006, this.size * (1.3 - 0.5 * near), 0.009, 0, 0, TAU);
    c.fill();
    c.globalAlpha = 1;
  }

  /** La colonna dove cade il pianoforte, con un triangolo che lampeggia finché non parte. */
  private drawThreat(c: CanvasRenderingContext2D, p: Piano): void {
    const half = this.size * 1.4;
    c.fillStyle = RED;
    c.globalAlpha = p.warn > 0 ? 0.22 + 0.14 * Math.sin(this.clock * 16) : 0.3;
    c.fillRect(p.x - half, 0, half * 2, GROUND);
    c.globalAlpha = 1;
    if (p.warn <= 0) return;
    const k = this.size * (1.35 + 0.12 * Math.sin(this.clock * 16));
    const y = 0.25;
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(p.x, y - k);
    c.lineTo(p.x + k, y + k * 0.75);
    c.lineTo(p.x - k, y + k * 0.75);
    c.closePath();
    c.strokeStyle = INK;
    c.lineWidth = k * 0.5;
    c.stroke();
    c.strokeStyle = c.fillStyle = YELLOW;
    c.lineWidth = k * 0.2;
    c.stroke();
    c.fill();
    c.fillStyle = INK;
    this.text(c, '!', p.x, y + k * 0.12, k * 1.3, false);
  }

  private drawGates(c: CanvasRenderingContext2D): void {
    const r = 0.1 * this.S;
    for (const g of this.gates) {
      c.lineCap = 'round';
      c.setLineDash([0.026 * this.S, 0.024 * this.S]);
      for (const [color, width] of [[INK, 0.016], ['#fff', 0.008]] as const) {
        c.strokeStyle = color;
        c.lineWidth = width;
        c.beginPath();
        c.arc(g.x, g.y, r, 0, TAU);
        c.stroke();
      }
      c.setLineDash([]);
      if (g.fill <= 0) continue;
      c.strokeStyle = YELLOW;
      c.lineWidth = 0.018;
      c.beginPath();
      c.arc(g.x, g.y, r, -Math.PI / 2, -Math.PI / 2 + TAU * g.fill);
      c.stroke();
    }
  }

  private drawHolders(c: CanvasRenderingContext2D): void {
    const [a, b] = this.sorted();
    const { size } = this;
    if (a.missing > 3 || b.missing > 3) {
      // Ne manca una: si mostra almeno quella che si vede.
      if (!this.mouse) for (const hand of this.hands) if (hand.missing < BLIND) this.drawGrip(c, hand);
      return;
    }
    if (this.frozen) c.globalAlpha = 0.45;
    if (this.mouse) {
      drawFireman(c, a.x, a.y, size * 1.05, GROUND, -1);
      drawFireman(c, b.x, b.y, size * 1.05, GROUND, 1);
    }
    if (!this.slipped) {
      const sheet: Sheet = {
        ax: a.x, ay: a.y, bx: b.x, by: b.y, sag: this.sag, tension: this.tension, patches: this.patches,
        strained: !this.mouse && this.span > SLIP - 0.09 && Math.sin(this.clock * 26) > -0.3,
      };
      drawSheet(c, sheet, size * 0.8);
    }
    if (!this.mouse) for (const hand of this.hands) this.drawGrip(c, hand);
    c.globalAlpha = 1;
  }

  private drawGrip(c: CanvasRenderingContext2D, { x, y }: Spot): void {
    c.beginPath();
    c.arc(x, y, this.size * 0.42, 0, TAU);
    c.strokeStyle = INK;
    c.lineWidth = this.size * 0.42;
    c.stroke();
    c.strokeStyle = this.slipped ? RED : YELLOW;
    c.lineWidth = this.size * 0.2;
    c.stroke();
  }

  /** I caratteri sotto al pixel non si disegnano bene: si scrive in centesimi di altezza. */
  private text(c: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, outline: boolean): void {
    c.save();
    c.translate(x, y);
    c.scale(0.01, 0.01);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    c.font = `${size * 100}px Shrikhand`;
    if (outline) {
      c.lineWidth = size * 20;
      c.strokeStyle = INK;
      c.strokeText(text, 0, 0);
    }
    c.fillText(text, 0, 0);
    c.restore();
  }

  private drawNotes(c: CanvasRenderingContext2D): void {
    for (const n of this.notes) {
      const size = 0.055 * Math.max(0.55, this.S) * n.size * (0.6 + 0.4 * Math.min(1, n.age * 9));
      // Larghezza a occhio: basta a non far uscire la scritta dai lati.
      const pad = Math.min(this.W / 2, n.text.length * size * 0.32);
      c.globalAlpha = Math.min(1, (NOTE_LIFE - n.age) * 3);
      c.fillStyle = n.color;
      this.text(c, n.text, clamp(n.x, pad, this.W - pad), n.y - n.age * 0.05, size, true);
    }
    c.globalAlpha = 1;
  }
}
