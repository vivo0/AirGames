export interface Spot { x: number; y: number }

/** Quello che arriva da lontano parte (1 + DEPTH) volte più piccolo. */
export const DEPTH = 5;

/** Un volo verso chi gioca: `p` va da 0, in fondo, a 1, sul piano dello schermo. */
export interface Path { far: Spot; near: Spot; p: number }

/**
 * Dove si vede in prospettiva un oggetto lungo il suo volo, e quanto è grande (`k`).
 * `side` e `lift` sono in px: di quanto sbanda e di quanto si alza a metà strada.
 */
export function project(eye: Spot, { far, near, p }: Path, side = 0, lift = 0): Spot & { k: number } {
  const bulge = Math.max(0, Math.sin(Math.PI * p));
  const lerp = (from: number, to: number) => from * (1 + DEPTH) * (1 - p) + to * p;
  const k = 1 / (1 + DEPTH * (1 - p));
  return {
    x: eye.x + (lerp(far.x - eye.x, near.x - eye.x) + bulge * side) * k,
    y: eye.y + (lerp(far.y - eye.y, near.y - eye.y) - bulge * lift) * k,
    k,
  };
}
