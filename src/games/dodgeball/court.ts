import type { Finger } from '../../engine/fingers';
import { sound } from '../../engine/audio';
import { project, type Spot } from '../flight';
import type { Throw } from './attacks';
import { drawBall, drawFace, drawPlasters, INK, RED, type Mood } from './figures';

const TAU = Math.PI * 2;
const SAFE_TIME = 1.4;
const NOTE_LIFE = 1.1;
/** Se il volto non si vede da così tanti secondi la palla in arrivo non conta. */
const BLIND = 0.12;

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

interface Ball {
  far: Spot;
  near: Spot;
  /** 0 in fondo, 1 addosso al giocatore */
  p: number;
  speed: number;
  r: number;
  curve: number;
  rot: number;
  done: boolean;
}

interface Loose extends Spot { vx: number; vy: number; r: number; rot: number }
interface Spark extends Spot { vx: number; vy: number; r: number; life: number }
interface Note extends Spot { text: string; age: number; size: number; color: string }

/** Le palle, il volto e il disegno. Vite, punti e ritmo stanno nelle regole. */
export class Court {
  w = 1;
  h = 1;
  /** `real` se sotto si vede la faccia vera, ripresa dalla webcam */
  face = { x: 0, y: 0, r: 1, real: false, safe: 0, plasters: 0 };
  /** Dove sta il volto quando non schiva: una media lenta */
  home: Spot = { x: 0, y: 0 };
  balls: Ball[] = [];
  /** Da quanti secondi non si vede nessuno */
  missing = 99;
  onHit: () => void = () => {};
  onDodge: () => void = () => {};
  onStart: () => void = () => {};

  private loose: Loose[] = [];
  private sparks: Spark[] = [];
  private notes: Note[] = [];
  private gate: (Spot & { age: number; fill: number; hold: number }) | null = null;
  private brag = 0;

  get unit(): number {
    return Math.max(34, Math.min(this.h * 0.088, this.w * 0.105));
  }

  /** Segue la grandezza del volto: vicino o lontano dalla webcam la schivata costa la stessa fatica. */
  get ballR(): number {
    return this.face.r * 0.8;
  }

  /** Lo spostamento che basta appena a evitare una palla di grandezza 1. */
  get dodge(): number {
    return this.reach(this.ballR);
  }

  /** Più stretto del disegno: uno sfioramento non è un colpo. */
  private reach(ballR: number): number {
    return ballR * 0.9 + this.face.r * 0.8;
  }

  private get eye(): Spot { return { x: this.w / 2, y: this.h * 0.4 }; }

  resize(w: number, h: number): void {
    const sx = w / this.w;
    const sy = h / this.h;
    if (this.w === 1) {
      Object.assign(this.face, { x: w / 2, y: h * 0.8 });
      this.home = { x: w / 2, y: h * 0.5 };
    } else for (const p of [this.face, this.home, this.gate, ...this.loose, ...this.balls.flatMap((b) => [b.far, b.near])]) {
      if (p) { p.x *= sx; p.y *= sy; }
    }
    this.w = w;
    this.h = h;
    if (!this.face.real) this.face.r = this.unit;
  }

  clear(): void {
    this.balls = [];
    this.gate = null;
    this.face.safe = 0;
    this.face.plasters = 0;
  }

  /** Il cerchio da riempire col volto per cominciare. */
  openGate(x: number, y: number, hold: number): void {
    this.gate = { x, y, age: 0, fill: 0, hold };
  }

  note(text: string, x: number, y: number, size = 1, color = '#fff'): void {
    const pad = this.unit * 1.6;
    this.notes.push({ text, x: clamp(x, pad, this.w - pad), y: Math.max(pad, y), age: 0, size, color });
  }

  throwBall(t: Throw): void {
    const r = this.ballR * t.size;
    const reach = this.reach(r);
    const eye = this.eye;
    this.balls.push({
      far: { x: eye.x + rand(-0.09, 0.09) * this.w, y: eye.y + rand(-0.08, 0.05) * this.h },
      near: { x: clamp(this.face.x + t.x * reach, 0, this.w), y: clamp(this.face.y + t.y * reach, 0, this.h) },
      p: 0, speed: 1 / t.flight, r, curve: t.curve, rot: rand(0, TAU), done: false,
    });
    sound.hiss(1500, 500, 0.2, 0.3);
  }

  // ——— Movimento

  update(dt: number, fingers: readonly Finger[]): void {
    this.brag -= dt;
    this.face.safe = Math.max(0, this.face.safe - dt);
    this.moveFace(dt, fingers[0]);
    this.moveGate(dt);
    for (const b of this.balls) {
      const before = b.p;
      b.p += b.speed * dt;
      b.rot += dt * (b.curve ? 11 : 5);
      if (before < 1 && b.p >= 1) this.arrive(b);
    }
    this.balls = this.balls.filter((b) => !b.done && b.p < 1.16);

    for (const o of [...this.loose, ...this.sparks]) {
      o.vy += this.h * 1.6 * dt; o.x += o.vx * dt; o.y += o.vy * dt;
    }
    for (const o of this.loose) o.rot += dt * 7;
    for (const s of this.sparks) s.life -= dt;
    for (const n of this.notes) n.age += dt;
    this.loose = this.loose.filter((o) => o.y < this.h + o.r * 2);
    this.sparks = this.sparks.filter((s) => s.life > 0);
    this.notes = this.notes.filter((n) => n.age < NOTE_LIFE);
  }

  private moveFace(dt: number, seen: Finger | undefined): void {
    this.missing = seen ? 0 : this.missing + dt;
    if (!seen) return;
    const { face, home } = this;
    face.real = seen.radius > 0;
    face.x = seen.tip.x;
    face.y = seen.tip.y;
    face.r = face.real ? clamp(seen.radius, this.h * 0.05, this.h * 0.24) : this.unit;
    const k = 1 - Math.exp(-dt / 4);
    home.x += (face.x - home.x) * k;
    home.y += (face.y - home.y) * k;
  }

  private moveGate(dt: number): void {
    const g = this.gate;
    if (!g) return;
    g.age += dt;
    const inside = this.missing === 0 && g.age > 0.4 && Math.hypot(this.face.x - g.x, this.face.y - g.y) < this.face.r * 0.8;
    g.fill = clamp(g.fill + (inside ? dt : -dt * 2) / g.hold, 0, 1);
    if (g.fill < 1) return;
    this.gate = null;
    sound.tone(420, 880, 0.16, 0.25);
    // Da qui si parte: è la posizione di riposo.
    this.home = { x: this.face.x, y: this.face.y };
    this.onStart();
  }

  /** La palla attraversa il piano del volto: è qui che si decide tutto. */
  private arrive(b: Ball): void {
    const { face } = this;
    if (this.missing > BLIND) return;
    const d = Math.hypot(face.x - b.near.x, face.y - b.near.y);
    const reach = this.reach(b.r);
    if (d > reach) {
      if (d < reach * 1.25 && this.brag <= 0) {
        this.brag = 2.5;
        this.note('Per un pelo!', face.x, face.y - face.r * 1.4, 0.9);
      }
      sound.hiss(900, 300, 0.12, 0.2);
      this.onDodge();
      return;
    }
    if (face.safe > 0) return;
    b.done = true;
    const side = Math.sign(b.near.x - face.x) || 1;
    this.loose.push({ x: b.near.x, y: b.near.y, vx: side * this.h * 0.45, vy: -this.h * 0.7, r: b.r, rot: b.rot });
    for (let i = 0; i < 18; i++) {
      const a = rand(0, TAU);
      const v = this.h * rand(0.2, 0.7);
      this.sparks.push({ x: b.near.x, y: b.near.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - this.h * 0.2, r: this.unit * rand(0.06, 0.17), life: rand(0.35, 0.8) });
    }
    sound.tone(230, 70, 0.22, 0.8);
    face.safe = SAFE_TIME;
    face.plasters++;
    this.onHit();
  }

  // ——— Disegno

  draw(c: CanvasRenderingContext2D): void {
    const flying = [...this.balls].sort((a, b) => a.p - b.p);
    if (this.gate) this.drawGate(c, this.gate);
    this.drawPlayer(c);
    for (const b of flying) if (b.p < 1) this.drawTarget(c, b);
    for (const b of flying) {
      const { x, y, r } = this.place(b);
      c.globalAlpha = b.p > 1 ? Math.max(0, 1 - (b.p - 1) / 0.16) : 1;
      drawBall(c, x, y, r * Math.min(1, b.p * 12), b.rot);
    }
    c.globalAlpha = 1;
    for (const o of this.loose) drawBall(c, o.x, o.y, o.r, o.rot);
    c.fillStyle = RED;
    for (const s of this.sparks) {
      c.beginPath();
      c.arc(s.x, s.y, s.r * Math.min(1, s.life * 4), 0, TAU);
      c.fill();
    }
    this.drawNotes(c);
  }

  private place(b: Ball): { x: number; y: number; r: number } {
    const { x, y, k } = project(this.eye, b, b.curve * this.h * 0.8, this.h * 0.25);
    return { x, y, r: b.r * k };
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

  /** L'ombra della palla: si stringe sul punto d'arrivo e si fa più spessa quando sta per arrivare. */
  private drawTarget(c: CanvasRenderingContext2D, b: Ball): void {
    this.ring(c, b.near.x, b.near.y, b.r * (1 + 0.9 * (1 - b.p)), RED, this.unit * (0.035 + 0.075 * b.p * b.p));
  }

  private drawGate(c: CanvasRenderingContext2D, g: Spot & { age: number; fill: number }): void {
    const r = this.face.r * 1.3 * Math.min(1, g.age * 5);
    c.setLineDash([this.unit * 0.32, this.unit * 0.3]);
    c.lineCap = 'round';
    this.ring(c, g.x, g.y, r, '#fff', this.unit * 0.09);
    c.setLineDash([]);
    if (g.fill <= 0) return;
    c.strokeStyle = '#ffd92e';
    c.lineWidth = this.unit * 0.2;
    c.beginPath();
    c.arc(g.x, g.y, r, -Math.PI / 2, -Math.PI / 2 + TAU * g.fill);
    c.stroke();
  }

  private drawPlayer(c: CanvasRenderingContext2D): void {
    const { face } = this;
    if (face.real && this.missing > 0.3) return;
    c.save();
    c.translate(face.x, face.y);
    c.scale(face.r, face.r);
    if (face.real) {
      // La faccia c'è già nel video: basta un contorno, rosso per un attimo dopo un colpo.
      c.strokeStyle = face.safe > 0 && Math.floor(face.safe * 9) % 2 ? RED : '#fff';
      c.lineWidth = face.safe > 0 ? 0.09 : 0.035;
      c.beginPath();
      c.arc(0, 0, 1, 0, TAU);
      c.stroke();
    } else {
      const threat = this.balls.filter((b) => b.p < 1).sort((a, b) => b.p - a.p)[0];
      let look = { x: 0, y: 0 };
      let mood: Mood = face.safe > SAFE_TIME * 0.5 ? 'hurt' : 'calm';
      if (threat) {
        const at = this.place(threat);
        const d = Math.hypot(at.x - face.x, at.y - face.y) || 1;
        look = { x: (at.x - face.x) / d, y: (at.y - face.y) / d };
        const near = Math.hypot(threat.near.x - face.x, threat.near.y - face.y);
        if (mood === 'calm' && near < this.reach(threat.r)) mood = 'scared';
      }
      if (face.safe > 0 && Math.floor(face.safe * 9) % 2) c.globalAlpha = 0.4;
      drawFace(c, mood, look.x, look.y);
    }
    drawPlasters(c, face.plasters);
    c.restore();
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
