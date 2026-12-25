/** Pallone, rete e segni sul volto. Tutto in unità: chi chiama ha già scalato il canvas. */
type Ctx = CanvasRenderingContext2D;

export const INK = '#43082f';
export const RED = '#ff4632';
export const TEAMS = [{ name: 'Sole', color: '#ffd92e' }, { name: 'Mare', color: '#5cd6ff' }] as const;

const TAU = Math.PI * 2;
const PANELS = [RED, '#fff', '#ffd92e', '#fff', '#2f9be8', '#fff'];

/** Un pallone da spiaggia di raggio r: gli spicchi partono da un polo spostato dal centro. */
export function drawBeachBall(c: Ctx, x: number, y: number, r: number, rot: number): void {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.scale(r, r);
  c.beginPath();
  c.arc(0, 0, 1, 0, TAU);
  c.fillStyle = '#fff';
  c.fill();
  c.save();
  c.clip();
  const pole = { x: 0.22, y: -0.26 };
  PANELS.forEach((color, i) => {
    const edge = (k: number) => {
      const a = (k / PANELS.length) * TAU;
      return { x: Math.cos(a) * 1.05, y: Math.sin(a) * 1.05, bx: Math.cos(a + 0.45) * 0.62, by: Math.sin(a + 0.45) * 0.62 };
    };
    const from = edge(i);
    const to = edge(i + 1);
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(pole.x, pole.y);
    c.quadraticCurveTo(from.bx, from.by, from.x, from.y);
    c.arc(0, 0, 1.05, (i / PANELS.length) * TAU, ((i + 1) / PANELS.length) * TAU);
    c.quadraticCurveTo(to.bx, to.by, pole.x, pole.y);
    c.fill();
  });
  c.fillStyle = '#fff';
  c.beginPath();
  c.arc(pole.x, pole.y, 0.17, 0, TAU);
  c.fill();
  c.restore();
  c.strokeStyle = INK;
  c.lineWidth = 0.08;
  c.beginPath();
  c.arc(0, 0, 0.97, 0, TAU);
  c.stroke();
  c.restore();
}

/** La rete vista di taglio: un palo a strisce che finisce nella sabbia. */
export function drawNet(c: Ctx, x: number, top: number, bottom: number, half: number): void {
  c.lineCap = 'round';
  for (const [color, width] of [[INK, half * 2 + 0.012], ['#fff', half * 2]] as const) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(x, top);
    c.lineTo(x, bottom);
    c.stroke();
  }
  c.lineCap = 'butt';
  c.strokeStyle = RED;
  c.setLineDash([0.035, 0.035]);
  c.beginPath();
  c.moveTo(x, top + 0.02);
  c.lineTo(x, bottom);
  c.stroke();
  c.setLineDash([]);
}

/** Una stella a cinque punte di raggio r. */
export function drawStar(c: Ctx, x: number, y: number, r: number, rot: number): void {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = rot + (i / 10) * TAU;
    const k = i % 2 ? r * 0.45 : r;
    c.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  c.closePath();
  c.fillStyle = '#ffd92e';
  c.strokeStyle = INK;
  c.lineWidth = r * 0.35;
  c.lineJoin = 'round';
  c.stroke();
  c.fill();
}

/** La fascia di spugna sulla fronte, per un volto di raggio 1. */
export function drawBand(c: Ctx, color: string): void {
  c.lineCap = 'round';
  for (const [ink, width] of [[INK, 0.33], [color, 0.24]] as const) {
    c.strokeStyle = ink;
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(-0.72, -0.66);
    c.quadraticCurveTo(0, -0.95, 0.72, -0.66);
    c.stroke();
  }
}
