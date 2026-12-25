/** Un tiro in porta. x e y vanno da -1 a 1 e coprono la zona che si raggiunge restando inquadrati. */
export interface Shot {
  x: number;
  y: number;
  size: number;
  /** Secondi di rincorsa prima del calcio */
  windup: number;
  /** Secondi di volo */
  flight: number;
  /** Quanto sbanda di lato durante il volo, da -1 a 1 */
  curve: number;
  /** A che punto del volo, da 0 a 1, compare il cerchio sul punto d'arrivo */
  reveal: number;
  /** La bomba: si ferma solo con tutti e due i guantoni */
  heavy: boolean;
  /** Seconda occasione dopo una respinta */
  rebound: boolean;
}

export type AttackKind = 'single' | 'double' | 'bomb';

export interface Attack {
  kind: AttackKind;
  shots: Shot[];
  /** Secondi di calma prima del prossimo attacco */
  rest: number;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const sign = () => (Math.random() < 0.5 ? -1 : 1);

/** Da 0 a 1 nel primo minuto scarso; `late` poi continua a crescere piano, così prima o poi si perde. */
function pace(time: number): { heat: number; late: number } {
  return { heat: 1 - Math.exp(-time / 16), late: Math.max(0, time - 30) / 60 };
}

function shot(time: number, over: Partial<Shot> = {}): Shot {
  const { heat, late } = pace(time);
  // Si comincia centrali, poi sempre più vicino ai pali.
  const wide = 0.55 + 0.45 * heat;
  return {
    x: sign() * rand(0.5 * heat, wide),
    y: rand(-wide, wide),
    size: 1,
    windup: 0.9 - 0.35 * heat,
    flight: Math.max(0.5, 1.4 - 0.62 * heat - 0.15 * late),
    curve: time > 4 && Math.random() < 0.4 ? sign() * rand(0.5, 1) : 0,
    reveal: Math.min(0.5, 0.45 * heat + 0.1 * late),
    heavy: false,
    rebound: false,
    ...over,
  };
}

/** Che cosa arriva dopo `time` secondi di gioco. Doppi e bombe solo se si vedono due mani. */
export function nextAttack(time: number, twoHands: boolean): Attack {
  const { heat, late } = pace(time);
  const rest = Math.max(0.1, 0.7 - 0.5 * heat - 0.1 * late);
  const roll = Math.random();
  if (twoHands && time > 18 && roll < 0.18) {
    const base = shot(time);
    return {
      kind: 'bomb',
      shots: [{ ...base, x: base.x * 0.6, y: base.y * 0.7, size: 1.6, curve: 0, flight: base.flight + 0.35, reveal: 0, heavy: true }],
      rest: rest + 0.2,
    };
  }
  if (twoHands && time > 9 && roll < 0.45) {
    const { flight } = shot(time);
    // Uno per lato, così le mani non devono incrociarsi.
    return {
      kind: 'double',
      shots: [-1, 1].map((side) => shot(time, { x: side * rand(0.35, 0.9), curve: 0, flight: flight + 0.25, reveal: 0.1 * heat })),
      rest: rest + 0.2,
    };
  }
  return { kind: 'single', shots: [shot(time)], rest };
}

/** Il pallone respinto torna all'attaccante, che calcia al volo. */
export function reboundShot(time: number): Shot {
  const base = shot(time);
  return { ...base, windup: 0.75, flight: Math.max(0.5, base.flight * 0.85), curve: 0, reveal: base.reveal * 0.5, rebound: true };
}
