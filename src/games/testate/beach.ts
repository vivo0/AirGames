import { sound } from '../../engine/audio';
import { drawFace, type Mood } from '../dodgeball/figures';
import { drawProduce, produce } from '../macedonia/fruits';
import { drawBand, drawBeachBall, drawNet, drawStar, INK, RED, TEAMS } from './figures';
import { clamp, fly, GRAVITY, head, NET_HALF, NET_TOP, SAND, sizeFor, type Ball, type Side, type Spot } from './flight';

const TAU = Math.PI * 2;
const STUN = 1.5;
const NOTE_LIFE = 1.2;
/** Dopo un colpo la stessa testa per un attimo non ritocca la palla. */
const COOLDOWN = 0.3;
const MELON_WARNING = 1;
/** Uguale per tutti: chi si avvicina alla webcam non deve avere una testa più grande con cui colpire. */
const HEAD_R = 0.115;
/** Dove finisce la fronte sopra al centro del volto riconosciuto, in raggi di quel volto */
const FOREHEAD = 1.32;

const rand = (a: number, b: number) => a + Math.random() * (b - a);

interface Head extends Spot {
  /** Altezza del centro del volto: `y` invece è il centro del cerchio che colpisce, più vicino alla fronte */
  faceY: number;
  vx: number;
  r: number;
  /** Sotto si vede la faccia vera, ripresa dalla webcam */
  real: boolean;
  /** Da quanti secondi non si vede */
  missing: number;
  stunned: number;
  cooldown: number;
}

interface Melon extends Spot { side: Side; vy: number; r: number; wait: number; rot: number }
interface Gate extends Spot { r: number; age: number; fill: number; done: boolean }
interface Spark extends Spot { vx: number; vy: number; r: number; life: number; color: string }
interface Note extends Spot { text: string; age: number; size: number; color: string }

const newHead = (): Head => ({ x: 0, y: 0.55, faceY: 0.55, vx: 0, r: HEAD_R, real: false, missing: 99, stunned: 0, cooldown: 0 });

/** La spiaggia: teste, pallone, angurie e disegno. Punti e turni stanno nelle regole. */
export class Beach {
  /** Larghezza dello schermo, che è alto 1 */
  wide = 0;
  heads: [Head, Head] = [newHead(), newHead()];
  ball: Ball | null = null;
  /** Se è falso la palla rotola e basta: il punto è già assegnato */
  live = false;
  /** Tocchi di fila di `owner` */
  touches = 0;
  owner: Side | null = null;
  melon: Melon | null = null;

  onTouch: (side: Side) => void = () => {};
  onLand: (side: Side) => void = () => {};
  onReady: (side: Side) => void = () => {};

  private gates: [Gate | null, Gate | null] = [null, null];
  private sparks: Spark[] = [];
  private notes: Note[] = [];
  private h = 1;

  resize(w: number, h: number): void {
    const wide = w / h;
    const k = this.wide ? wide / this.wide : 1;
    if (!this.wide) this.heads.forEach((o, i) => { o.x = wide * (i ? 0.75 : 0.25); });
    for (const o of [...this.heads, this.ball, this.melon, ...this.gates]) if (o) o.x *= k;
    this.wide = wide;
    this.h = h;
  }

  clear(): void {
    this.ball = this.melon = this.owner = null;
    this.gates = [null, null];
    this.touches = 0;
    for (const o of this.heads) o.stunned = o.cooldown = 0;
  }

  // ——— Teste

  /** Il volto visto in questo fotogramma, in unità di gioco; `r` è 0 se non c'è una faccia vera. */
  place(side: Side, seen: (Spot & { r: number }) | undefined, dt: number): void {
    const o = this.heads[side];
    o.stunned = Math.max(0, o.stunned - dt);
    o.cooldown -= dt;
    if (!seen) {
      o.missing += dt;
      o.vx = 0;
      return;
    }
    o.real = seen.r > 0;
    // Su uno schermo stretto rimpicciolisce, ma non troppo: deve restare facile colpire.
    o.r = HEAD_R * Math.max(0.6, sizeFor(this.wide));
    o.faceY = seen.y;
    // Il cerchio non cambia misura, quindi si appoggia alla fronte: è lì che la palla deve rimbalzare.
    const y = o.real ? seen.y - clamp(seen.r, 0.04, 0.25) * FOREHEAD + o.r : seen.y;
    // La webcam è più lenta dello schermo: la testa scivola tra una posizione e l'altra invece di saltare.
    const k = o.missing > 0.3 ? 1 : 1 - Math.exp(-dt * 35);
    const dx = (seen.x - o.x) * k;
    o.vx = k === 1 || !dt ? 0 : clamp(dx / dt, -2, 2);
    o.x += dx;
    o.y += (y - o.y) * k;
    o.missing = 0;
  }

  openGate(side: Side, spot?: Spot): void {
    const half = this.wide / 2;
    const r = Math.min(0.17, half * 0.36);
    const at = spot ?? { x: half * 0.5, y: 0.52 };
    this.gates[side] = { x: spot ? at.x : at.x + side * half, y: at.y, r, age: 0, fill: 0, done: false };
  }

  /** Per la rivincita il cerchio si apre lontano da dove si è già, così non riparte da solo. */
  openGateAside(side: Side): void {
    const half = this.wide / 2;
    const r = Math.min(0.17, half * 0.36);
    const x = clamp(this.heads[side].x - side * half, r, half - r);
    const away = x < half / 2 ? 1 : -1;
    this.openGate(side, { x: side * half + clamp(x + away * r * 2, r, half - r), y: 0.6 });
  }

  // ——— Pallone e angurie

  /** La palla sospesa sopra chi batte. */
  hold(side: Side): void {
    const half = this.wide / 2;
    const r = 0.085 * sizeFor(this.wide);
    const x = clamp(this.heads[side].x, side * half + r * 2, (side + 1) * half - r * 2);
    this.ball ??= { x, y: 0.17, vx: 0, vy: 0, r, rot: rand(0, TAU) };
    this.ball.x += (x - this.ball.x) * 0.15;
    this.live = false;
    this.touches = 0;
    this.owner = null;
  }

  dropMelon(side: Side): void {
    const half = this.wide / 2;
    const r = 0.085 * sizeFor(this.wide);
    this.melon = {
      side, r, x: clamp(this.heads[side].x, side * half + r, (side + 1) * half - r), y: -r * 1.3, vy: 0, wait: MELON_WARNING, rot: rand(0, TAU),
    };
    sound.tone(1400, 380, 0.9, 0.09);
  }

  note(text: string, x: number, y: number, size = 1, color = '#fff'): void {
    this.notes.push({ text, x, y, age: 0, size, color });
  }

  /** `pace` accelera la palla e basta: le traiettorie restano le stesse. A zero la palla aspetta. */
  update(dt: number, pace: number): void {
    this.moveGates(dt);
    if (this.ball && pace > 0) {
      // A passi piccoli, altrimenti una testata veloce attraversa la palla.
      const steps = Math.ceil(dt * pace * 120);
      for (let i = 0; i < steps && this.ball; i++) this.step(this.ball, (dt * pace) / steps);
    }
    if (this.melon && pace > 0) this.moveMelon(this.melon, dt);
    for (const s of this.sparks) {
      s.vy += 1.5 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt;
    }
    for (const n of this.notes) n.age += dt;
    this.sparks = this.sparks.filter((s) => s.life > 0);
    this.notes = this.notes.filter((n) => n.age < NOTE_LIFE);
  }

  private step(b: Ball, dt: number): void {
    const was = b.x < this.wide / 2;
    if (fly(b, this.wide, dt) && this.live) sound.tone(240, 160, 0.08, 0.2);
    if (was !== b.x < this.wide / 2) {
      this.owner = null;
      this.touches = 0;
    }
    if (this.live) for (const side of [0, 1] as const) this.tryHead(b, side);
    if (b.y < SAND - b.r * 0.6 || b.vy < 0) return;
    b.y = SAND - b.r * 0.6;
    b.vy *= -0.45;
    b.vx *= 0.7;
    if (!this.live) return;
    this.live = false;
    this.splash(b.x, SAND, '#ffe3ad', 16);
    sound.hiss(700, 200, 0.22, 0.5);
    this.onLand(b.x < this.wide / 2 ? 0 : 1);
  }

  private tryHead(b: Ball, side: Side): void {
    const o = this.heads[side];
    // Oltre la rete non si gioca, e chi vede le stelle non colpisce.
    if (!this.live || o.cooldown > 0 || o.stunned > 0 || o.missing > 0.3 || (o.x < this.wide / 2 ? 0 : 1) !== side) return;
    if (Math.hypot(b.x - o.x, b.y - o.y) > b.r + o.r) return;
    o.cooldown = COOLDOWN;
    this.touches = this.owner === side ? this.touches + 1 : 1;
    this.owner = side;
    head(b, o, side, this.touches, this.wide);
    sound.tone(210, 420, 0.13, 0.5);
    this.splash((b.x + o.x) / 2, (b.y + o.y) / 2, '#fff', 5);
    this.onTouch(side);
  }

  private moveMelon(m: Melon, dt: number): void {
    if ((m.wait -= dt) > 0) return;
    m.vy += GRAVITY * 1.3 * dt;
    m.y += m.vy * dt;
    m.rot += dt * 3;
    const o = this.heads[m.side];
    const hit = o.missing < 0.3 && Math.hypot(m.x - o.x, m.y - o.y) < m.r + o.r * 0.8;
    if (!hit && m.y < SAND - m.r * 0.5) return;
    this.melon = null;
    this.splash(m.x, m.y, produce.anguria.juice, 24);
    sound.tone(180, 60, 0.25, 0.7);
    sound.hiss(900, 250, 0.2, 0.4);
    if (!hit) return;
    o.stunned = STUN;
    this.note('Stordito!', o.x, o.y - o.r * 1.9, 1, '#ff8f9b');
  }

  private moveGates(dt: number): void {
    this.gates.forEach((g, i) => {
      if (!g || g.done) return;
      const side = i as Side;
      const o = this.heads[side];
      g.age += dt;
      const inside = o.missing === 0 && g.age > 0.4 && Math.hypot(o.x - g.x, o.faceY - g.y) < g.r;
      g.fill = clamp(g.fill + (inside ? dt : -dt * 2) / 1.1, 0, 1);
      if (g.fill < 1) return;
      g.done = true;
      sound.tone(420, 880, 0.16, 0.25);
      this.onReady(side);
    });
  }

  private splash(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const a = rand(-Math.PI, 0);
      const v = rand(0.15, 0.6);
      this.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: rand(0.005, 0.014), life: rand(0.3, 0.8), color });
    }
  }

  // ——— Disegno

  draw(c: CanvasRenderingContext2D): void {
    if (!this.wide) return;
    c.save();
    c.scale(this.h, this.h);
    const { ball, melon, wide } = this;
    c.fillStyle = '#ffd596';
    c.fillRect(0, SAND, wide, 1 - SAND);
    c.fillStyle = INK;
    c.fillRect(0, SAND - 0.003, wide, 0.006);
    if (ball) this.shadow(c, ball.x, ball.y, ball.r);
    if (melon && melon.wait <= 0) this.shadow(c, melon.x, melon.y, melon.r);
    drawNet(c, wide / 2, NET_TOP, SAND + 0.02, NET_HALF);
    this.gates.forEach((g, i) => g && this.drawGate(c, g, TEAMS[i]!.color));
    this.drawHead(c, 0);
    this.drawHead(c, 1);
    if (melon) this.drawMelon(c, melon);
    if (ball) {
      drawBeachBall(c, ball.x, ball.y, ball.r, ball.rot);
      if (ball.y < -ball.r) this.drawArrow(c, ball.x);
    }
    for (const s of this.sparks) {
      c.fillStyle = s.color;
      c.beginPath();
      c.arc(s.x, s.y, s.r * Math.min(1, s.life * 4), 0, TAU);
      c.fill();
    }
    c.restore();
    this.drawNotes(c);
  }

  /** Cade a piombo sulla sabbia: dice dove sta per finire la palla. */
  private shadow(c: CanvasRenderingContext2D, x: number, y: number, r: number): void {
    const k = clamp(y / SAND, 0.35, 1);
    c.fillStyle = 'rgb(67 8 47 / 0.35)';
    c.beginPath();
    c.ellipse(x, SAND + 0.025, r * k, 0.013 * k, 0, 0, TAU);
    c.fill();
  }

  /** La palla è uscita in alto. */
  private drawArrow(c: CanvasRenderingContext2D, x: number): void {
    c.beginPath();
    c.moveTo(x, 0.02);
    c.lineTo(x + 0.028, 0.065);
    c.lineTo(x - 0.028, 0.065);
    c.closePath();
    c.fillStyle = '#fff';
    c.strokeStyle = INK;
    c.lineWidth = 0.012;
    c.lineJoin = 'round';
    c.stroke();
    c.fill();
  }

  private drawMelon(c: CanvasRenderingContext2D, m: Melon): void {
    c.save();
    if (m.wait > 0) {
      // Prima di cadere si annuncia: un'anguria piccola che lampeggia in cima.
      const blink = 1 + 0.12 * Math.sin(m.wait * 22);
      c.strokeStyle = RED;
      c.lineWidth = 0.007;
      c.setLineDash([0.02, 0.02]);
      c.beginPath();
      c.moveTo(m.x, 0.13);
      c.lineTo(m.x, this.heads[m.side].y);
      c.stroke();
      c.translate(m.x, 0.075);
      c.scale(m.r * 0.6 * blink, m.r * 0.6 * blink);
    } else {
      c.translate(m.x, m.y);
      c.rotate(m.rot);
      c.scale(m.r, m.r);
    }
    drawProduce(c, 'anguria', 'outside');
    c.restore();
  }

  private drawGate(c: CanvasRenderingContext2D, g: Gate, color: string): void {
    const r = g.r * Math.min(1, g.age * 5);
    const arc = (ink: string, width: number, to: number) => {
      c.strokeStyle = ink;
      c.lineWidth = width;
      c.beginPath();
      c.arc(g.x, g.y, r, -Math.PI / 2, -Math.PI / 2 + TAU * to);
      c.stroke();
    };
    c.lineCap = 'round';
    c.setLineDash([0.028, 0.026]);
    arc(INK, 0.017, 1);
    arc('#fff', 0.008, 1);
    c.setLineDash([]);
    if (g.fill > 0) arc(color, 0.018, g.fill);
  }

  private drawHead(c: CanvasRenderingContext2D, side: Side): void {
    const o = this.heads[side];
    if (o.missing > 0.4) return;
    const { color } = TEAMS[side];
    c.save();
    c.translate(o.x, o.y);
    c.save();
    c.scale(o.r, o.r);
    if (o.stunned > 0) c.globalAlpha = 0.65;
    if (o.real) {
      // La faccia c'è già nel video: bastano un contorno e la fascia della squadra.
      for (const [ink, width] of [[INK, 0.13], [color, 0.07]] as const) {
        c.strokeStyle = ink;
        c.lineWidth = width;
        c.beginPath();
        c.arc(0, 0, 1, 0, TAU);
        c.stroke();
      }
      drawBand(c, color);
    } else {
      const mood: Mood = o.stunned > 0 ? 'hurt' : this.melon?.side === side ? 'scared' : 'calm';
      const to = this.ball ?? { x: this.wide / 2, y: 0.5 };
      const d = Math.hypot(to.x - o.x, to.y - o.y) || 1;
      drawFace(c, mood, (to.x - o.x) / d, (to.y - o.y) / d, color, INK);
    }
    c.restore();
    if (o.stunned > 0) {
      for (let i = 0; i < 4; i++) {
        const a = o.stunned * 5 + (i / 4) * TAU;
        drawStar(c, Math.cos(a) * o.r * 1.1, -o.r * 1.1 + Math.sin(a) * o.r * 0.3, o.r * 0.2, a);
      }
    } else if (this.owner === side && this.live) {
      // I tre tocchi a disposizione: quelli già usati sono pieni.
      for (let i = 0; i < 3; i++) {
        c.beginPath();
        c.arc((i - 1) * 0.034, o.r + 0.034, 0.011, 0, TAU);
        c.fillStyle = i < this.touches ? color : INK;
        c.strokeStyle = INK;
        c.lineWidth = 0.008;
        c.stroke();
        c.fill();
      }
    }
    c.restore();
  }

  private drawNotes(c: CanvasRenderingContext2D): void {
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    for (const n of this.notes) {
      const size = this.h * 0.06 * n.size * sizeFor(this.wide) * (0.6 + 0.4 * Math.min(1, n.age * 9));
      c.globalAlpha = Math.min(1, (NOTE_LIFE - n.age) * 3);
      c.font = `${size}px Shrikhand`;
      const half = c.measureText(n.text).width / 2 + size * 0.2;
      const x = clamp(n.x * this.h, half, Math.max(half, this.wide * this.h - half));
      const y = Math.max(size, (n.y - n.age * 0.05) * this.h);
      c.lineWidth = size * 0.2;
      c.strokeStyle = INK;
      c.fillStyle = n.color;
      c.strokeText(n.text, x, y);
      c.fillText(n.text, x, y);
    }
    c.globalAlpha = 1;
  }
}
