/**
 * Le misure del gioco: lo schermo è alto 1 e largo `wide`, così le stesse
 * costanti valgono su ogni monitor. La y cresce verso il basso.
 */
export const GRAVITY = 0.95;
/** Dove comincia la sabbia */
export const SAND = 0.9;
export const NET_TOP = 0.56;
export const NET_HALF = 0.01;
/** Il punto più alto dei palleggi normali */
const APEX = 0.13;

export interface Ball { x: number; y: number; vx: number; vy: number; r: number; rot: number }
export interface Spot { x: number; y: number }
export type Side = 0 | 1;

export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Su uno schermo stretto tutto rimpicciolisce, altrimenti nella propria metà non ci si muove. */
export const sizeFor = (wide: number) => Math.min(1, wide / 1.5);

/** Un passo di volo con pareti e rete. Dice se ha toccato qualcosa. */
export function fly(b: Ball, wide: number, dt: number): boolean {
  let bumped = false;
  b.vy += GRAVITY * dt;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  b.rot += (b.vx / b.r) * 0.6 * dt;
  if ((b.x < b.r && b.vx < 0) || (b.x > wide - b.r && b.vx > 0)) {
    b.vx *= -0.85;
    bumped = true;
  }
  // La rete è un segmento con uno spessore: conta il suo punto più vicino alla palla.
  const net = wide / 2;
  let dx = b.x - net;
  const dy = b.y - Math.max(b.y, NET_TOP);
  let d = Math.hypot(dx, dy);
  const reach = b.r + NET_HALF;
  if (d >= reach) return bumped;
  if (d < 1e-6) d = dx = 1e-6;
  const [nx, ny] = [dx / d, dy / d];
  b.x = net + nx * reach;
  if (dy) b.y = NET_TOP + ny * reach;
  const into = b.vx * nx + b.vy * ny;
  if (into < 0) {
    b.vx -= 1.65 * into * nx;
    b.vy -= 1.65 * into * ny;
    bumped = into < -0.05;
  }
  // In equilibrio sul palo non ci resta.
  if (dy && Math.abs(b.vx) < 0.12) b.vx = 0.12 * (Math.sign(dx) || 1);
  return bumped;
}

/**
 * La palla riparte dalla testa. L'altezza del palleggio non dipende da quanto è alto chi gioca;
 * la direzione sì che dipende da dove la si prende. Ogni tocco la spinge un po' di più verso la rete.
 */
export function head(b: Ball, from: Spot & { vx: number }, side: Side, touch: number, wide: number): void {
  const dx = b.x - from.x;
  const dy = b.y - from.y;
  const d = Math.hypot(dx, dy) || 1e-6;
  const steep = -dy / d;
  const forward = (side === 0 ? 1 : -1) * 0.1 * touch;
  b.vx = clamp((dx / d) * 0.72 + forward + from.vx * 0.3, -1.1, 1.1) * sizeFor(wide);
  // Presa da sotto sale, di lato va più tesa, col mento finisce giù.
  b.vy = steep > -0.35 ? -(0.8 + 0.2 * steep) * Math.sqrt(2 * GRAVITY * Math.max(0.1, b.y - APEX)) : 0.35;
}

/** Dove sarà la palla quando scende all'altezza y. */
export function landing(ball: Ball, y: number, wide: number): Spot & { t: number } {
  const b = { ...ball };
  let t = 0;
  for (; t < 4; t += 1 / 60) {
    fly(b, wide, 1 / 60);
    if (b.vy > 0 && b.y >= y) break;
  }
  return { x: b.x, y: b.y, t };
}
