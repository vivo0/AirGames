/** La palla e il giocatore: tutto disegnato in codice, come la frutta. */
type Ctx = CanvasRenderingContext2D;

export const INK = '#06363f';
export const RED = '#ff4632';
const SEAM = '#a81420';
const TAU = Math.PI * 2;

function dot(c: Ctx, x: number, y: number, rx: number, ry = rx): void {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, TAU);
  c.fill();
}

export function drawBall(c: Ctx, x: number, y: number, r: number, rot: number): void {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.scale(r, r);
  c.fillStyle = RED;
  dot(c, 0, 0, 1);
  c.strokeStyle = SEAM;
  c.lineWidth = 0.11;
  c.beginPath();
  c.arc(-1.25, 0, 0.95, -0.86, 0.86);
  c.moveTo(1.25 - 0.95 * Math.cos(0.86), -0.95 * Math.sin(0.86));
  c.arc(1.25, 0, 0.95, Math.PI + 0.86, Math.PI - 0.86, true);
  c.moveTo(0, -1);
  c.lineTo(0, 1);
  c.stroke();
  c.restore();
}

/** Dove finiscono i cerotti sul volto, in raggi: uno per ogni colpo preso. */
const PLASTERS = [[-0.5, 0.32, -0.5], [0.45, -0.55, 0.45], [0.42, 0.42, -0.25]] as const;

/** Cerotti su un volto di raggio 1 centrato in 0,0. */
export function drawPlasters(c: Ctx, count: number): void {
  for (const [x, y, rot] of PLASTERS.slice(0, count)) {
    c.save();
    c.translate(x, y);
    c.rotate(rot);
    c.lineCap = 'round';
    for (const [color, width] of [[INK, 0.28], ['#ffc79c', 0.21]] as const) {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.beginPath();
      c.moveTo(-0.2, 0);
      c.lineTo(0.2, 0);
      c.stroke();
    }
    c.fillStyle = '#e89a68';
    for (const [dx, dy] of [[-0.05, -0.04], [0.05, -0.04], [-0.05, 0.04], [0.05, 0.04]] as const) dot(c, dx, dy, 0.018);
    c.restore();
  }
}

export type Mood = 'calm' | 'scared' | 'hurt';

/** Col mouse non c'è una faccia vera: eccone una di raggio 1. Gli occhi seguono (lookX, lookY). */
export function drawFace(c: Ctx, mood: Mood, lookX: number, lookY: number, band = '#ff8a1f', ink = INK): void {
  c.fillStyle = ink;
  dot(c, 0, 0, 1.06);
  c.fillStyle = '#fff4e0';
  dot(c, 0, 0, 1);
  c.save();
  c.beginPath();
  c.arc(0, 0, 1, 0, TAU);
  c.clip();
  c.fillStyle = band;
  c.fillRect(-1, -0.68, 2, 0.34);
  c.restore();
  c.strokeStyle = c.fillStyle = ink;
  c.lineWidth = 0.1;
  c.lineCap = 'round';
  if (mood === 'hurt') {
    c.beginPath();
    for (const x of [-0.36, 0.36]) {
      c.moveTo(x - 0.15, -0.12); c.lineTo(x + 0.15, 0.18);
      c.moveTo(x + 0.15, -0.12); c.lineTo(x - 0.15, 0.18);
    }
    c.stroke();
  } else {
    const wide = mood === 'scared' ? 0.19 : 0.14;
    for (const x of [-0.36, 0.36]) dot(c, x + lookX * 0.14, 0.03 + lookY * 0.1, wide * 0.85, wide);
  }
  if (mood === 'calm') {
    c.beginPath();
    c.arc(0, 0.36, 0.26, 0.25, Math.PI - 0.25);
    c.stroke();
  } else dot(c, 0, 0.55, 0.17, mood === 'hurt' ? 0.22 : 0.15);
}
