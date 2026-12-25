/** Pallone, guantoni e attaccante: tutto disegnato in codice. */
type Ctx = CanvasRenderingContext2D;

export const INK = '#0b2e19';
export const RED = '#ff4632';
export const YELLOW = '#ffd92e';
const ORANGE = '#ff8a1f';
const TAU = Math.PI * 2;

function pentagon(c: Ctx, x: number, y: number, r: number, turn: number): void {
  c.beginPath();
  for (let i = 0; i < 5; i++) c.lineTo(x + Math.cos(turn + (i * TAU) / 5) * r, y + Math.sin(turn + (i * TAU) / 5) * r);
  c.closePath();
  c.fill();
}

/** `heavy` è la bomba: stesso pallone, ma infuocato. */
export function drawFootball(c: Ctx, x: number, y: number, r: number, rot: number, heavy = false): void {
  c.save();
  c.translate(x, y);
  c.scale(r, r);
  if (heavy) {
    for (const [color, size] of [[RED, 1.42], [ORANGE, 1.24]] as const) {
      c.fillStyle = color;
      c.beginPath();
      for (let i = 0; i < 18; i++) {
        const a = -rot * 1.5 + (i * TAU) / 18;
        const d = i % 2 ? size : 1.02;
        c.lineTo(Math.cos(a) * d, Math.sin(a) * d);
      }
      c.fill();
    }
  }
  c.rotate(rot);
  c.beginPath();
  c.arc(0, 0, 1, 0, TAU);
  c.fillStyle = heavy ? YELLOW : '#fff';
  c.fill();
  c.save();
  c.clip();
  c.fillStyle = c.strokeStyle = INK;
  c.lineWidth = 0.07;
  pentagon(c, 0, 0, 0.36, 0);
  for (let i = 0; i < 5; i++) {
    const a = (i * TAU) / 5;
    c.beginPath();
    c.moveTo(Math.cos(a) * 0.36, Math.sin(a) * 0.36);
    c.lineTo(Math.cos(a) * 0.72, Math.sin(a) * 0.72);
    c.stroke();
    pentagon(c, Math.cos(a) * 0.98, Math.sin(a) * 0.98, 0.34, a + Math.PI);
  }
  c.restore();
  c.lineWidth = 0.1;
  c.strokeStyle = INK;
  c.beginPath();
  c.arc(0, 0, 0.97, 0, TAU);
  c.stroke();
  c.restore();
}

const FINGERS = [[-0.47, -0.62], [-0.16, -0.84], [0.16, -0.86], [0.47, -0.7]] as const;

/** Un guantone visto da chi lo indossa, di raggio 1 attorno alle nocche. side: -1 sinistro, 1 destro. */
export function drawGlove(c: Ctx, x: number, y: number, r: number, side: -1 | 1, tilt: number): void {
  c.save();
  c.translate(x, y);
  c.rotate(tilt);
  // Il pollice sta verso l'interno.
  c.scale(-side * r, r);
  c.lineCap = c.lineJoin = 'round';
  const line = (x1: number, y1: number, x2: number, y2: number, width: number) => {
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(x1, y1);
    c.lineTo(x2, y2);
    c.stroke();
  };
  const shape = (color: string, grow: number) => {
    c.strokeStyle = c.fillStyle = color;
    line(0.4, 0.45, 0.9, 0.02, 0.34 + grow);
    for (const [fx, fy] of FINGERS) line(fx, 0.1, fx, fy, 0.28 + grow);
    c.beginPath();
    c.roundRect(-0.62 - grow / 2, -0.12 - grow / 2, 1.24 + grow, 0.86 + grow, 0.22);
    c.fill();
  };
  shape(INK, 0.16);
  shape(ORANGE, 0);
  c.strokeStyle = INK;
  for (const fx of [-0.315, 0, 0.315]) line(fx, -0.1, fx, -0.5, 0.05);
  c.fillStyle = '#fff';
  c.beginPath();
  c.roundRect(-0.4, 0.08, 0.8, 0.34, 0.14);
  c.fill();
  c.fillStyle = INK;
  c.beginPath();
  c.roundRect(-0.64, 0.66, 1.28, 0.38, 0.12);
  c.fill();
  c.fillStyle = YELLOW;
  c.beginPath();
  c.roundRect(-0.56, 0.74, 1.12, 0.22, 0.08);
  c.fill();
  c.restore();
}

/**
 * L'attaccante, alto `size` px coi piedi in (x, y). `run` è la rincorsa da 0 a 1 e, oltre, il calcio.
 * `lean` da -1 a 1 è il lato verso cui sta per tirare: è l'indizio da leggere.
 */
export function drawStriker(c: Ctx, x: number, y: number, size: number, run: number, lean: number, shirt: string): void {
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  c.lineCap = c.lineJoin = 'round';
  const kicked = run >= 1;
  const stride = kicked ? 0 : Math.sin(run * 22) * 0.12;
  const bob = kicked ? 0 : Math.abs(Math.cos(run * 22)) * 0.03;
  const aim = lean * Math.min(1, Math.max(0, (run - 0.45) / 0.4));
  const limb = (color: string, width: number, ...pts: [number, number][]) => {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    for (const [px, py] of pts) c.lineTo(px, py);
    c.stroke();
  };
  const skin = '#e0a070';
  const legs: [number, number][][] = kicked
    ? [[[-0.05, -0.45], [-0.07, -0.22], [-0.08, -0.03]], [[0.05, -0.45], [0.1 + aim * 0.08, -0.28], [0.1 + aim * 0.26, -0.18]]]
    : [[[-0.05, -0.45], [-0.08, -0.24], [-0.07, -0.03 - Math.max(0, stride)]], [[0.05, -0.45], [0.08, -0.24], [0.07, -0.03 - Math.max(0, -stride)]]];
  c.translate(0, -bob);
  for (const leg of legs) {
    limb(INK, 0.125, ...leg);
    limb(skin, 0.08, ...leg);
    limb('#fff', 0.08, leg[1]!, leg[2]!);
    limb(INK, 0.1, leg[2]!, [leg[2]![0], leg[2]![1] + 0.01]);
  }
  c.translate(0, -0.45);
  c.rotate(aim * 0.3);
  const swing = kicked ? 0.1 : stride;
  for (const s of [-1, 1]) {
    const arm: [number, number][] = [[s * 0.11, -0.3], [s * 0.21, -0.17], [s * 0.24, -0.08 + s * swing]];
    limb(INK, 0.1, ...arm);
    limb(skin, 0.06, ...arm);
  }
  c.strokeStyle = INK;
  c.lineWidth = 0.05;
  for (const [color, top, height] of [['#fff', -0.06, 0.13], [shirt, -0.36, 0.32]] as const) {
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(-0.135, top, 0.27, height, 0.05);
    c.stroke();
    c.fill();
  }
  c.beginPath();
  c.arc(0, -0.47, 0.095, 0, TAU);
  c.fillStyle = skin;
  c.stroke();
  c.fill();
  c.beginPath();
  c.arc(0, -0.49, 0.095, Math.PI, TAU);
  c.fillStyle = INK;
  c.fill();
  c.restore();
}
