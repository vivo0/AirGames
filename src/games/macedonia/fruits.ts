/** Tutta la frutta è disegnata in codice, su un cerchio di raggio 1 centrato in 0,0. */
type Ctx = CanvasRenderingContext2D;

export type FruitKind = 'anguria' | 'arancia' | 'limone' | 'kiwi' | 'fragola' | 'pera';
export type Hazard = 'cipolla' | 'bomba';
export type Kind = FruitKind | Hazard;

interface Produce {
  one: string;
  many: string;
  /** Raggio rispetto alla taglia base */
  size: number;
  juice: string;
  shape(c: Ctx): void;
  outside(c: Ctx): void;
  inside(c: Ctx): void;
  /** Parti che sporgono dalla sagoma (foglie, piccioli) */
  extras?(c: Ctx): void;
}

const TAU = Math.PI * 2;

function dot(c: Ctx, x: number, y: number, rx: number, ry = rx, rot = 0): void {
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, TAU);
  c.fill();
}

/** Riempie la sagoma rimpicciolita: buccia, albedo, polpa. */
function layer(c: Ctx, shape: (c: Ctx) => void, scale: number, color: string): void {
  c.save();
  c.scale(scale, scale);
  c.fillStyle = color;
  shape(c);
  c.fill();
  c.restore();
}

function leaf(c: Ctx, x: number, y: number, len: number, angle: number, color: string): void {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(0, 0);
  c.quadraticCurveTo(len * 0.5, -len * 0.42, len, 0);
  c.quadraticCurveTo(len * 0.5, len * 0.42, 0, 0);
  c.fill();
  c.restore();
}

function stem(c: Ctx, color: string, width: number, pts: [number, number, number, number, number, number]): void {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(pts[0], pts[1]);
  c.quadraticCurveTo(pts[2], pts[3], pts[4], pts[5]);
  c.stroke();
}

/** Spicchi di un agrume. */
function wedges(c: Ctx, count: number, r: number, color: string): void {
  c.fillStyle = color;
  c.strokeStyle = color;
  c.lineJoin = 'round';
  c.lineWidth = 0.07;
  const half = Math.PI / count - 0.1;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU + 0.2;
    c.beginPath();
    c.moveTo(Math.cos(a) * 0.17, Math.sin(a) * 0.17);
    c.arc(0, 0, r - 0.04, a - half, a + half);
    c.closePath();
    c.fill();
    c.stroke();
  }
}

const circle = (c: Ctx) => {
  c.beginPath();
  c.arc(0, 0, 1, 0, TAU);
};

const lemonShape = (c: Ctx) => {
  c.beginPath();
  c.moveTo(-1.18, 0);
  c.bezierCurveTo(-1.02, -0.12, -0.95, -0.84, 0, -0.84);
  c.bezierCurveTo(0.95, -0.84, 1.02, -0.12, 1.18, 0);
  c.bezierCurveTo(1.02, 0.12, 0.95, 0.84, 0, 0.84);
  c.bezierCurveTo(-0.95, 0.84, -1.02, 0.12, -1.18, 0);
  c.closePath();
};

const kiwiShape = (c: Ctx) => {
  c.beginPath();
  c.ellipse(0, 0, 1.08, 0.88, 0, 0, TAU);
};

const berryShape = (c: Ctx) => {
  c.beginPath();
  c.moveTo(0, -0.78);
  c.bezierCurveTo(0.55, -1.02, 1.05, -0.68, 0.94, -0.12);
  c.bezierCurveTo(0.84, 0.42, 0.42, 1.08, 0, 1.08);
  c.bezierCurveTo(-0.42, 1.08, -0.84, 0.42, -0.94, -0.12);
  c.bezierCurveTo(-1.05, -0.68, -0.55, -1.02, 0, -0.78);
  c.closePath();
};

const pearShape = (c: Ctx) => {
  c.beginPath();
  c.moveTo(0, -1.12);
  c.bezierCurveTo(0.5, -1.12, 0.42, -0.5, 0.64, -0.16);
  c.bezierCurveTo(0.98, 0.3, 0.86, 1.02, 0, 1.02);
  c.bezierCurveTo(-0.86, 1.02, -0.98, 0.3, -0.64, -0.16);
  c.bezierCurveTo(-0.42, -0.5, -0.5, -1.12, 0, -1.12);
  c.closePath();
};

const onionShape = (c: Ctx) => {
  c.beginPath();
  c.moveTo(0, -1.16);
  c.bezierCurveTo(0.14, -0.72, 1.08, -0.66, 1.06, 0.14);
  c.bezierCurveTo(1.04, 0.78, 0.48, 0.96, 0, 0.98);
  c.bezierCurveTo(-0.48, 0.96, -1.04, 0.78, -1.06, 0.14);
  c.bezierCurveTo(-1.08, -0.66, -0.14, -0.72, 0, -1.16);
  c.closePath();
};

export const produce: Record<Kind, Produce> = {
  anguria: {
    one: 'anguria', many: 'angurie', size: 1.28, juice: '#ff3b52', shape: circle,
    outside(c) {
      layer(c, circle, 1, '#2aa65a');
      c.strokeStyle = '#0e6240';
      c.lineCap = 'round';
      c.lineJoin = 'round';
      for (const k of [-1.15, -0.62, 0, 0.62, 1.15]) {
        c.lineWidth = 0.17 - Math.abs(k) * 0.04;
        c.beginPath();
        for (let i = 0; i <= 14; i++) {
          const v = i / 14;
          const x = k * Math.sin(v * Math.PI) * 0.8 + (i % 2 ? 0.05 : -0.05);
          c.lineTo(x, -1 + v * 2);
        }
        c.stroke();
      }
    },
    inside(c) {
      layer(c, circle, 1, '#1d8a4c');
      layer(c, circle, 0.91, '#e2f5bd');
      layer(c, circle, 0.83, '#ff3b52');
      layer(c, circle, 0.5, '#ff5767');
      c.fillStyle = '#3a1026';
      for (let i = 0; i < 11; i++) {
        const a = (i / 11) * TAU;
        const r = i % 2 ? 0.6 : 0.42;
        dot(c, Math.cos(a) * r, Math.sin(a) * r, 0.085, 0.048, a);
      }
    },
  },
  arancia: {
    one: 'arancia', many: 'arance', size: 1, juice: '#ff9a2e', shape: circle,
    outside(c) {
      layer(c, circle, 1, '#ff8a1f');
      c.fillStyle = '#ec6f06';
      for (let i = 0; i < 22; i++) {
        const a = i * 2.4;
        const r = Math.sqrt(i / 22) * 0.86;
        dot(c, Math.cos(a) * r, Math.sin(a) * r + 0.08, 0.026);
      }
    },
    inside(c) {
      layer(c, circle, 1, '#ff8a1f');
      layer(c, circle, 0.9, '#fff1d0');
      wedges(c, 9, 0.8, '#ffa02e');
    },
    extras(c) {
      stem(c, '#6b4a1e', 0.1, [0, -0.86, 0.02, -1, 0.05, -1.08]);
      leaf(c, 0.04, -0.98, 0.72, -0.35, '#22a05a');
    },
  },
  limone: {
    one: 'limone', many: 'limoni', size: 0.92, juice: '#ffe95c', shape: lemonShape,
    outside(c) {
      layer(c, lemonShape, 1, '#ffd92e');
      c.fillStyle = '#efbf12';
      for (let i = 0; i < 16; i++) {
        const a = i * 2.4;
        const r = Math.sqrt(i / 16) * 0.76;
        dot(c, Math.cos(a) * r * 1.1, Math.sin(a) * r * 0.9, 0.028);
      }
    },
    inside(c) {
      layer(c, lemonShape, 1, '#ffd92e');
      layer(c, lemonShape, 0.88, '#fffbe0');
      c.save();
      c.scale(1.05, 0.86);
      wedges(c, 8, 0.78, '#ffe75a');
      c.restore();
    },
  },
  kiwi: {
    one: 'kiwi', many: 'kiwi', size: 0.84, juice: '#93dc3d', shape: kiwiShape,
    outside(c) {
      layer(c, kiwiShape, 1, '#a06a35');
      c.strokeStyle = '#7a4c20';
      c.lineWidth = 0.035;
      c.lineCap = 'round';
      for (let i = 0; i < 40; i++) {
        const a = i * 2.4;
        const r = Math.sqrt(i / 40) * 0.86;
        const x = Math.cos(a) * r * 1.05;
        const y = Math.sin(a) * r * 0.86;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x + 0.08, y + 0.05);
        c.stroke();
      }
    },
    inside(c) {
      layer(c, kiwiShape, 1, '#8c5a2b');
      layer(c, kiwiShape, 0.91, '#7fcb2f');
      c.strokeStyle = '#b4e86a';
      c.lineWidth = 0.05;
      c.lineCap = 'round';
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * TAU;
        c.beginPath();
        c.moveTo(Math.cos(a) * 0.36, Math.sin(a) * 0.3);
        c.lineTo(Math.cos(a) * 0.84, Math.sin(a) * 0.68);
        c.stroke();
      }
      c.fillStyle = '#f5f8cf';
      dot(c, 0, 0, 0.36, 0.26);
      c.fillStyle = '#1d2410';
      for (let i = 0; i < 18; i++) {
        const a = ((i + 0.5) / 18) * TAU;
        dot(c, Math.cos(a) * 0.53, Math.sin(a) * 0.42, 0.07, 0.036, a);
      }
    },
  },
  fragola: {
    one: 'fragola', many: 'fragole', size: 0.82, juice: '#ff2e4c', shape: berryShape,
    outside(c) {
      layer(c, berryShape, 1, '#f4243f');
      c.fillStyle = '#ffd86b';
      const rows: [number, number[]][] = [
        [-0.42, [-0.62, -0.22, 0.22, 0.62]],
        [-0.08, [-0.72, -0.4, 0, 0.4, 0.72]],
        [0.26, [-0.52, -0.2, 0.2, 0.52]],
        [0.56, [-0.32, 0, 0.32]],
        [0.84, [-0.1, 0.12]],
      ];
      for (const [y, xs] of rows) for (const x of xs) dot(c, x, y, 0.036, 0.064);
    },
    inside(c) {
      layer(c, berryShape, 1, '#f4243f');
      layer(c, berryShape, 0.87, '#ff7f8b');
      layer(c, berryShape, 0.6, '#ffb9bd');
      layer(c, berryShape, 0.3, '#fff0ee');
    },
    extras(c) {
      for (const a of [-2.75, -2.2, -0.95, -0.4, 0.25, 2.9]) leaf(c, 0, -0.8, 0.52, a, '#23a34f');
      stem(c, '#1c8440', 0.1, [0, -0.8, 0.02, -1.02, 0.14, -1.18]);
    },
  },
  pera: {
    one: 'pera', many: 'pere', size: 1.02, juice: '#eaf08a', shape: pearShape,
    outside(c) {
      layer(c, pearShape, 1, '#c3dc3c');
      c.save();
      pearShape(c);
      c.clip();
      c.fillStyle = '#eec24a';
      dot(c, -0.52, 0.52, 0.42, 0.52, 0.3);
      c.restore();
      c.fillStyle = '#94ab22';
      for (const [x, y] of [[0.2, 0.1], [0.44, 0.42], [0.08, 0.62], [0.3, 0.76], [-0.08, -0.4], [0.12, -0.7], [-0.2, 0.18]] as const) dot(c, x, y, 0.03);
    },
    inside(c) {
      layer(c, pearShape, 1, '#b4ce31');
      layer(c, pearShape, 0.91, '#fdf8d3');
      c.fillStyle = '#efe6a6';
      dot(c, 0, 0.36, 0.34, 0.4);
      c.fillStyle = '#6a3f1b';
      dot(c, -0.13, 0.36, 0.066, 0.13, 0.25);
      dot(c, 0.13, 0.36, 0.066, 0.13, -0.25);
    },
    extras(c) {
      stem(c, '#6b4a1e', 0.11, [0, -1.08, 0, -1.26, 0.13, -1.38]);
      leaf(c, 0.05, -1.18, 0.55, 0.12, '#22a05a');
    },
  },
  cipolla: {
    one: 'cipolla', many: 'cipolle', size: 1.02, juice: '#f4ffe0', shape: onionShape,
    outside(c) {
      layer(c, onionShape, 1, '#fffaf0');
      c.strokeStyle = '#d6c3e6';
      c.lineWidth = 0.05;
      for (const k of [-0.95, -0.55, 0.55, 0.95]) {
        c.beginPath();
        c.moveTo(0, -1.1);
        c.bezierCurveTo(k * 0.3, -0.6, k * 1.25, -0.4, k * 0.95, 0.2);
        c.quadraticCurveTo(k * 0.75, 0.8, 0, 0.98);
        c.stroke();
      }
      // La faccia arrabbiata: si deve capire al volo che non è frutta.
      c.strokeStyle = '#141c5c';
      c.fillStyle = '#141c5c';
      c.lineCap = 'round';
      c.lineWidth = 0.12;
      for (const s of [-1, 1]) {
        dot(c, s * 0.34, 0.12, 0.12, 0.16);
        c.beginPath();
        c.moveTo(s * 0.6, -0.26);
        c.lineTo(s * 0.18, -0.08);
        c.stroke();
      }
      c.beginPath();
      c.arc(0, 0.68, 0.24, Math.PI * 1.15, Math.PI * 1.85);
      c.stroke();
    },
    inside(c) {
      layer(c, onionShape, 1, '#e6d9ef');
      for (const [s, color] of [[0.92, '#ffffff'], [0.74, '#d9edb4'], [0.67, '#ffffff'], [0.5, '#d9edb4'], [0.43, '#ffffff'], [0.26, '#c5e08f'], [0.18, '#f7ffe6']] as const) layer(c, onionShape, s, color);
    },
    extras(c) {
      leaf(c, 0, -0.95, 0.72, -1.95, '#2fb35c');
      leaf(c, 0, -0.95, 0.86, -1.5, '#22a05a');
      leaf(c, 0, -0.95, 0.68, -1.05, '#2fb35c');
    },
  },
  bomba: {
    one: 'bomba', many: 'bombe', size: 1.04, juice: '#ff8a1f', shape: circle,
    // Bordo bianco e fascia a zigzag: deve staccare sia dal blu sia dalla frutta.
    outside(c) {
      layer(c, circle, 1, '#ffffff');
      layer(c, circle, 0.88, '#2a1140');
      c.save();
      c.scale(0.88, 0.88);
      circle(c);
      c.clip();
      c.strokeStyle = '#ff4fa3';
      c.lineWidth = 0.27;
      c.lineJoin = 'miter';
      c.beginPath();
      for (let i = 0; i <= 8; i++) c.lineTo(-1.2 + i * 0.3, i % 2 ? 0.32 : -0.02);
      c.stroke();
      c.restore();
    },
    inside(c) {
      layer(c, circle, 1, '#2a1140');
    },
    extras(c) {
      stem(c, '#ffffff', 0.24, [0.04, -0.98, 0.1, -1.36, FUSE_TIP[0], FUSE_TIP[1]]);
      stem(c, '#c98b4b', 0.12, [0.04, -0.98, 0.1, -1.36, FUSE_TIP[0], FUSE_TIP[1]]);
      c.fillStyle = '#ffffff';
      c.fillRect(-0.32, -1.16, 0.64, 0.34);
      c.fillStyle = '#ff4fa3';
      c.fillRect(-0.23, -1.08, 0.46, 0.26);
    },
  },
};

/** Punta della miccia, in raggi: lì il mondo disegna la scintilla. */
export const FUSE_TIP = [0.62, -1.36] as const;

export const isHazard = (kind: Kind): kind is Hazard => kind === 'cipolla' || kind === 'bomba';

export const fruitKinds: FruitKind[] = ['arancia', 'fragola', 'kiwi', 'limone', 'pera', 'anguria'];

/** Metà lato dello sprite, in raggi: lascia spazio a foglie e piccioli. */
export const SPRITE_HALF = 1.6;

/** Un'ombra e un riflesso netti, come carta ritagliata. */
function shade(c: Ctx, item: Produce, gloss: boolean): void {
  c.save();
  item.shape(c);
  c.clip();
  c.fillStyle = 'rgba(20, 24, 110, 0.17)';
  c.beginPath();
  c.rect(-2, -2, 4, 4);
  c.ellipse(-0.2, -0.22, 1.06, 1.06, 0, 0, TAU, true);
  c.fill('evenodd');
  if (gloss) {
    c.fillStyle = 'rgba(255, 255, 255, 0.5)';
    dot(c, -0.45, -0.48, 0.2, 0.085, -0.75);
  }
  c.restore();
}

export function drawProduce(c: Ctx, kind: Kind, face: 'outside' | 'inside'): void {
  const item = produce[kind];
  c.save();
  if (face === 'outside') {
    item.extras?.(c);
    c.save();
    item.shape(c);
    c.clip();
    item.outside(c);
    c.restore();
    shade(c, item, true);
    if (kind === 'fragola') item.extras?.(c);
  } else {
    item.inside(c);
  }
  c.restore();
}

export interface Sprite {
  outside: HTMLCanvasElement;
  inside: HTMLCanvasElement;
}

/** Pre-disegna intero e sezione a risoluzione dello schermo. */
export function makeSprite(kind: Kind, radius: number, dpr: number): Sprite {
  const paint = (face: 'outside' | 'inside') => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = Math.max(2, Math.ceil(radius * SPRITE_HALF * 2 * dpr));
    const c = canvas.getContext('2d')!;
    c.translate(canvas.width / 2, canvas.height / 2);
    c.scale(radius * dpr, radius * dpr);
    drawProduce(c, kind, face);
    return canvas;
  };
  return { outside: paint('outside'), inside: paint('inside') };
}
