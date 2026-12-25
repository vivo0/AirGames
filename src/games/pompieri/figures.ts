/** Chi salta, il pianoforte, i pompieri, il palazzo e l'ambulanza: tutto disegnato in codice. */
type Ctx = CanvasRenderingContext2D;
type Pt = readonly [number, number];

export const INK = '#43140b';
export const YELLOW = '#ffd92e';
export const RED = '#ff4632';
const ORANGE = '#ff8a1f';
const SKIN = '#f0b088';
const TAU = Math.PI * 2;

export type Jumper = 'signore' | 'nonna' | 'gatto';

function dot(c: Ctx, x: number, y: number, rx: number, ry = rx): void {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, TAU);
  c.fill();
}

function line(c: Ctx, color: string, width: number, ...pts: Pt[]): void {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  for (const [x, y] of pts) c.lineTo(x, y);
  c.stroke();
}

/** Prima l'inchiostro più largo, poi il colore: è il contorno di tutte le figure. */
function limb(c: Ctx, color: string, width: number, ...pts: Pt[]): void {
  line(c, INK, width + 0.14, ...pts);
  line(c, color, width, ...pts);
}

/** Riempie il tracciato corrente col suo contorno. */
function ink(c: Ctx, color: string, width = 0.14): void {
  c.strokeStyle = INK;
  c.lineWidth = width;
  c.stroke();
  c.fillStyle = color;
  c.fill();
}

function face(c: Ctx, y: number, gap: number, hurt: boolean): void {
  if (hurt) {
    for (const x of [-gap, gap]) {
      line(c, INK, 0.07, [x - 0.08, y - 0.08], [x + 0.08, y + 0.08]);
      line(c, INK, 0.07, [x + 0.08, y - 0.08], [x - 0.08, y + 0.08]);
    }
    return;
  }
  c.fillStyle = INK;
  for (const x of [-gap, gap]) dot(c, x, y, 0.06, 0.08);
}

/** Alto circa 2.2 coi piedi a y = 1.1. `t` in secondi muove braccia e gambe; `open` apre l'ombrello della nonna. */
export function drawJumper(c: Ctx, kind: Jumper, t: number, hurt = false, open = false): void {
  c.lineCap = c.lineJoin = 'round';
  const wave = Math.sin(t * 13) * 0.14;
  if (kind === 'gatto') return drawCat(c, wave, hurt);
  const nonna = kind === 'nonna';
  for (const s of [-1, 1]) {
    limb(c, nonna ? SKIN : '#7fc4ff', 0.2, [s * 0.18, 0.4], [s * (0.26 + wave * 0.4), 0.92]);
    limb(c, nonna ? '#8a4fd0' : SKIN, 0.18, [s * (0.26 + wave * 0.4), 0.98], [s * (0.36 + wave * 0.4), 1]);
  }
  if (nonna) {
    if (open) drawUmbrella(c);
    limb(c, '#b98af0', 0.18, [-0.26, -0.08], [-0.62, -0.3 + wave]);
    limb(c, '#b98af0', 0.18, [0.26, -0.08], [0.52, -0.42]);
    c.beginPath();
    c.moveTo(-0.24, -0.22);
    c.lineTo(0.24, -0.22);
    c.lineTo(0.5, 0.6);
    c.lineTo(-0.5, 0.6);
    c.closePath();
    ink(c, '#b98af0');
    c.fillStyle = '#fff';
    for (const [x, y] of [[-0.2, 0.32], [0.16, 0.12], [0.24, 0.44], [-0.08, 0]] as const) dot(c, x, y, 0.055);
    c.beginPath();
    c.arc(0, -0.98, 0.2, 0, TAU);
    ink(c, '#fff');
  } else {
    for (const s of [-1, 1]) limb(c, '#7fc4ff', 0.18, [s * 0.26, -0.08], [s * 0.6, -0.42 + s * wave]);
    c.beginPath();
    c.roundRect(-0.32, -0.24, 0.64, 0.78, 0.16);
    ink(c, '#7fc4ff');
    for (const x of [-0.16, 0, 0.16]) line(c, '#fff', 0.06, [x, -0.16], [x, 0.46]);
  }
  c.beginPath();
  c.arc(0, -0.56, 0.35, 0, TAU);
  ink(c, SKIN);
  c.beginPath();
  if (nonna) {
    c.arc(0, -0.6, 0.35, Math.PI * 1.02, -0.06);
    c.quadraticCurveTo(0, -0.86, -0.34, -0.62);
    c.fillStyle = '#fff';
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 0.045;
    for (const x of [-0.14, 0.14]) {
      c.beginPath();
      c.arc(x, -0.54, 0.12, 0, TAU);
      c.stroke();
    }
  } else {
    // Il berretto da notte
    c.moveTo(-0.34, -0.7);
    c.quadraticCurveTo(-0.05, -1.3, 0.62, -0.98);
    c.quadraticCurveTo(0.3, -0.98, 0.34, -0.7);
    c.closePath();
    ink(c, RED);
    c.fillStyle = '#fff';
    dot(c, 0.62, -0.95, 0.1);
    line(c, INK, 0.1, [-0.16, -0.38], [0, -0.43], [0.16, -0.38]);
  }
  face(c, -0.54, 0.14, hurt);
  c.fillStyle = INK;
  dot(c, 0, -0.32, 0.055, 0.045);
}

function drawUmbrella(c: Ctx): void {
  line(c, INK, 0.08, [0.52, -0.36], [0.4, -1.5]);
  c.save();
  c.translate(0.4, -1.4);
  c.beginPath();
  c.arc(0, 0, 0.86, Math.PI, 0);
  for (let i = 0; i < 4; i++) c.arc(0.645 - i * 0.43, 0, 0.215, 0, Math.PI, true);
  c.closePath();
  ink(c, YELLOW);
  c.fillStyle = ORANGE;
  c.beginPath();
  c.moveTo(0, -0.86);
  c.quadraticCurveTo(-0.42, -0.6, -0.43, 0);
  c.arc(-0.215, 0, 0.215, Math.PI, 0);
  c.arc(0.215, 0, 0.215, Math.PI, 0);
  c.quadraticCurveTo(0.42, -0.6, 0, -0.86);
  c.fill();
  c.restore();
}

function drawCat(c: Ctx, wave: number, hurt: boolean): void {
  const fur = ORANGE;
  limb(c, fur, 0.14, [0.1, 0.5], [0.72, 0.3 + wave], [0.86, -0.12 - wave]);
  // Zampe larghe, come fanno i gatti quando cadono.
  for (const s of [-1, 1]) {
    limb(c, fur, 0.2, [s * 0.2, 0.62], [s * (0.5 + wave * 0.3), 1]);
    limb(c, fur, 0.18, [s * 0.22, 0.1], [s * 0.66, -0.06 + s * wave]);
  }
  c.beginPath();
  c.ellipse(0, 0.36, 0.36, 0.5, 0, 0, TAU);
  ink(c, fur);
  c.fillStyle = '#fff';
  dot(c, 0, 0.46, 0.2, 0.32);
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(s * 0.42, -0.42);
    c.lineTo(s * 0.4, -0.94);
    c.lineTo(s * 0.08, -0.68);
    c.closePath();
    ink(c, fur);
  }
  c.beginPath();
  c.ellipse(0, -0.34, 0.46, 0.4, 0, 0, TAU);
  ink(c, fur);
  for (const x of [-0.12, 0, 0.12]) line(c, '#c4550a', 0.06, [x, -0.7], [x, -0.56]);
  face(c, -0.36, 0.18, hurt);
  c.fillStyle = '#fff';
  dot(c, 0, -0.16, 0.16, 0.1);
  c.fillStyle = INK;
  dot(c, 0, -0.2, 0.06, 0.045);
  for (const s of [-1, 1]) line(c, INK, 0.03, [s * 0.2, -0.16], [s * 0.5, -0.2]);
}

/** Pianoforte verticale, largo 2 e alto circa 1.7, centrato in 0,0. */
export function drawPiano(c: Ctx): void {
  c.lineJoin = c.lineCap = 'round';
  c.fillStyle = INK;
  for (const x of [-0.82, 0.62]) c.fillRect(x, 0.6, 0.2, 0.26);
  c.beginPath();
  c.roundRect(-0.94, -0.84, 1.88, 1.52, 0.1);
  ink(c, '#7a3bb0', 0.12);
  c.fillStyle = '#5d2590';
  c.fillRect(-0.76, -0.66, 1.52, 0.5);
  c.beginPath();
  c.roundRect(-1.02, -0.06, 2.04, 0.36, 0.06);
  ink(c, '#fff', 0.12);
  for (let i = 1; i < 10; i++) line(c, INK, 0.025, [-1.02 + i * 0.204, -0.02], [-1.02 + i * 0.204, 0.28]);
  c.fillStyle = INK;
  for (const i of [1, 2, 4, 5, 6, 8, 9]) c.fillRect(-1.07 + i * 0.204, -0.06, 0.1, 0.2);
  // Due occhiacci: è il cattivo.
  c.fillStyle = YELLOW;
  for (const s of [-1, 1]) dot(c, s * 0.3, -0.38, 0.15, 0.13);
  c.fillStyle = INK;
  for (const s of [-1, 1]) dot(c, s * 0.27, -0.36, 0.06);
  for (const s of [-1, 1]) line(c, INK, 0.09, [s * 0.5, -0.62], [s * 0.14, -0.48]);
}

/** Un pompiere che regge il telo: la mano è in (x, y), i piedi a `ground`. side: -1 a sinistra, 1 a destra. */
export function drawFireman(c: Ctx, x: number, y: number, size: number, ground: number, side: -1 | 1): void {
  c.save();
  c.translate(x, y);
  c.scale(side * size, size);
  c.lineCap = c.lineJoin = 'round';
  const feet = Math.max(1.5, (ground - y) / size);
  for (const s of [-1, 1]) {
    limb(c, INK, 0.16, [0.62 + s * 0.15, 1.1], [0.62 + s * 0.2, feet - 0.06]);
    line(c, YELLOW, 0.14, [0.62 + s * 0.17, feet - 0.42], [0.62 + s * 0.17, feet - 0.38]);
  }
  c.beginPath();
  c.roundRect(0.3, 0.34, 0.64, 0.9, 0.16);
  ink(c, RED);
  c.fillStyle = YELLOW;
  c.fillRect(0.3, 0.84, 0.64, 0.14);
  c.beginPath();
  c.arc(0.6, 0.02, 0.32, 0, TAU);
  ink(c, SKIN);
  c.fillStyle = INK;
  for (const ex of [0.4, 0.6]) dot(c, ex, 0.03, 0.05, 0.07);
  line(c, INK, 0.12, [0.38, 0.17], [0.5, 0.13], [0.62, 0.17]);
  c.beginPath();
  c.arc(0.62, -0.08, 0.36, Math.PI, 0);
  c.lineTo(1.12, -0.02);
  c.lineTo(0.16, -0.08);
  c.closePath();
  ink(c, YELLOW);
  limb(c, RED, 0.2, [0.52, 0.52], [0.14, 0.44], [0.02, 0.06]);
  c.beginPath();
  c.arc(0, 0, 0.15, 0, TAU);
  ink(c, SKIN);
  c.restore();
}

export interface Sheet {
  ax: number; ay: number; bx: number; by: number;
  /** Quanto pende in mezzo */
  sag: number;
  /** Da 0 (floscio) a 1 (teso) */
  tension: number;
  patches: number;
  /** Sta per scappare dalle mani */
  strained: boolean;
}

const at = (s: Sheet, t: number, drop = 0): Pt =>
  [s.ax + (s.bx - s.ax) * t, s.ay + (s.by - s.ay) * t + 4 * s.sag * t * (1 - t) + drop];

/** Il telo, visto di taglio ma con un po' di spessore perché si legga. */
export function drawSheet(c: Ctx, s: Sheet, size: number): void {
  const N = 20;
  const deep = size * (1.05 - 0.45 * s.tension);
  const strip = (from: number, to: number, top: number, bottom: number) => {
    c.beginPath();
    for (let i = 0; i <= N; i++) c.lineTo(...at(s, from + ((to - from) * i) / N, top));
    // Il bordo davanti pende più di quello dietro.
    for (let i = N; i >= 0; i--) {
      const t = from + ((to - from) * i) / N;
      c.lineTo(...at(s, t, bottom * Math.sqrt(Math.max(0, 4 * t * (1 - t)))));
    }
    c.closePath();
  };
  c.lineJoin = c.lineCap = 'round';
  strip(0, 1, 0, deep);
  c.strokeStyle = INK;
  c.lineWidth = size * 0.26;
  c.stroke();
  c.fillStyle = '#fff';
  c.fill();
  strip(0.34, 0.66, size * 0.1, deep * 0.86);
  c.fillStyle = RED;
  c.fill();
  for (let i = 0; i < s.patches; i++) {
    const [x, y] = at(s, [0.2, 0.8, 0.5][i % 3]!, deep * 0.38);
    c.save();
    c.translate(x, y);
    c.rotate(i % 2 ? 0.2 : -0.25);
    c.fillStyle = ORANGE;
    c.fillRect(-size * 0.28, -size * 0.2, size * 0.56, size * 0.4);
    c.strokeStyle = INK;
    c.lineWidth = size * 0.06;
    c.setLineDash([size * 0.1, size * 0.1]);
    c.strokeRect(-size * 0.28, -size * 0.2, size * 0.56, size * 0.4);
    c.setLineDash([]);
    c.restore();
  }
  line(c, s.strained ? RED : YELLOW, size * 0.2, ...Array.from({ length: N + 1 }, (_, i) => at(s, i / N)));
}

function flame(c: Ctx, x: number, y: number, r: number, t: number): void {
  for (const [color, k, speed] of [[RED, 1, 7], [ORANGE, 0.72, 9], [YELLOW, 0.42, 11]] as const) {
    const lick = Math.sin(t * speed + x * 40) * 0.22;
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(x - r * k, y);
    c.quadraticCurveTo(x - r * k * 1.1, y - r * k, x - r * 0.3 * k + lick * r, y - r * k * (1.9 + lick));
    c.quadraticCurveTo(x, y - r * k * 1.1, x + r * 0.35 * k, y - r * k * (1.5 - lick));
    c.quadraticCurveTo(x + r * k * 1.1, y - r * k, x + r * k, y);
    c.fill();
  }
}

/** Il palazzo in fiamme: da x = 0 a `width`. Le finestre stanno sul bordo della strada. */
export function drawBuilding(c: Ctx, width: number, top: number, ground: number, windows: readonly number[], size: number, t: number): void {
  for (const k of [0.16, 0.5, 0.84]) flame(c, width * k, top + 0.01, size * (0.8 + k * 0.4), t + k);
  c.fillStyle = INK;
  c.fillRect(0, top, width, ground - top);
  c.fillStyle = '#8d2c16';
  c.fillRect(0, top + 0.03, width - 0.008, ground - top - 0.03);
  c.strokeStyle = '#74200f';
  c.lineWidth = 0.004;
  c.beginPath();
  for (let row = 0, y = top + 0.03; y < ground; row++, y += 0.03) {
    c.moveTo(0, y);
    c.lineTo(width - 0.008, y);
    for (let x = row % 2 ? 0.04 : 0.075; x < width - 0.01; x += 0.07) {
      c.moveTo(x, y);
      c.lineTo(x, Math.min(ground, y + 0.03));
    }
  }
  c.stroke();
  c.fillStyle = INK;
  c.fillRect(0, top, width + size * 0.25, 0.03);
  for (const y of windows) {
    const w = size * 1.7;
    const x = width - w - size * 0.25;
    c.fillStyle = INK;
    c.fillRect(x - 0.008, y - size * 1.45, w + 0.016, size * 2.65);
    c.fillStyle = ORANGE;
    c.fillRect(x, y - size * 1.37, w, size * 2.5);
    c.save();
    c.beginPath();
    c.rect(x, y - size * 2.2, w, size * 3.33);
    c.clip();
    flame(c, x + w * 0.28, y + size * 1.13, size * 0.55, t + y);
    c.restore();
    c.fillStyle = '#ffe9c9';
    c.fillRect(x - size * 0.15, y + size * 1.13, w + size * 0.55, size * 0.2);
  }
}

/** L'ambulanza aperta sopra, col materasso: lo spigolo sinistro è in x, il tetto a `roof`. */
export function drawAmbulance(c: Ctx, x: number, width: number, roof: number, ground: number, size: number, glad: number, t: number): void {
  const wheel = size * 0.62;
  const floor = ground - wheel * 0.7;
  c.lineJoin = 'round';
  c.fillStyle = INK;
  // Il materasso rimbalza un attimo quando ci cade sopra qualcuno.
  const dip = glad * size * 0.35;
  c.beginPath();
  c.roundRect(x + size * 0.1, roof - size * 0.42 + dip, width * 0.72, size * 0.8, size * 0.3);
  ink(c, '#9fd8ff', 0.012);
  c.beginPath();
  c.moveTo(x, roof);
  c.lineTo(x + width * 0.76, roof);
  c.lineTo(x + width * 0.8, roof + (floor - roof) * 0.36);
  c.lineTo(x + width * 1.2, roof + (floor - roof) * 0.5);
  c.lineTo(x + width * 1.2, floor);
  c.lineTo(x, floor);
  c.closePath();
  ink(c, '#fff', 0.016);
  c.fillStyle = RED;
  c.fillRect(x + 0.004, floor - size * 0.62, width * 1.2, size * 0.26);
  const cx = x + width * 0.36;
  const cy = roof + (floor - roof) * 0.34;
  const k = size * 0.62 * (1 + glad * 0.35);
  c.beginPath();
  c.moveTo(cx, cy + k);
  c.bezierCurveTo(cx - k * 1.7, cy - k * 0.1, cx - k * 0.8, cy - k * 1.2, cx, cy - k * 0.35);
  c.bezierCurveTo(cx + k * 0.8, cy - k * 1.2, cx + k * 1.7, cy - k * 0.1, cx, cy + k);
  c.fill();
  c.beginPath();
  c.arc(x + width * 0.7, roof - size * 0.02, size * 0.26, Math.PI, 0);
  ink(c, Math.sin(t * (glad > 0 ? 24 : 5)) > 0 ? '#2f7bff' : '#a9ccff', 0.012);
  for (const wx of [0.24, 0.86]) {
    c.beginPath();
    c.arc(x + width * wx, ground - wheel * 0.85, wheel * 0.72, 0, TAU);
    ink(c, '#fff', wheel * 0.5);
  }
}
