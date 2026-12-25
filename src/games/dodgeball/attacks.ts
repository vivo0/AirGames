/** Una palla da lanciare. Le distanze sono in "schivate": 1 è lo spostamento che basta appena a evitarla. */
export interface Throw {
  /** Secondi da aspettare prima di lanciarla */
  wait: number;
  /** Dove arriva rispetto al volto nel momento del lancio */
  x: number;
  y: number;
  size: number;
  /** Secondi di volo */
  flight: number;
  /** Quanto sbanda di lato durante il volo, da -1 a 1 */
  curve: number;
}

export interface Attack {
  throws: Throw[];
  /** Secondi prima del prossimo attacco */
  rest: number;
  /** Fila di palle ad altezza testa: ci si abbassa */
  wall: boolean;
}

export interface Stance {
  /** Di quanto il volto è spostato rispetto a dove sta di solito, in schivate */
  lean: number;
  /** Se sotto c'è spazio per abbassarsi restando inquadrati */
  canDuck: boolean;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const sign = () => (Math.random() < 0.5 ? -1 : 1);

/** Che cosa arriva dopo `time` secondi di gioco. Si comincia piano, poi si aggiungono trucchi e velocità. */
export function nextAttack(time: number, { lean, canDuck }: Stance): Attack {
  const heat = 1 - Math.exp(-time / 55);
  // Dopo un minuto e mezzo si accelera ancora, piano ma senza fermarsi: prima o poi si perde.
  const late = Math.max(0, time - 90) / 100;
  const flight = Math.max(0.55, 2 - 0.95 * heat - 0.3 * late);
  const rest = Math.max(0.3, 1.75 - 1.05 * heat - 0.3 * late);
  const ball = (over: Partial<Throw> = {}): Throw => ({
    wait: 0, x: rand(-0.25, 0.25), y: rand(-0.25, 0.25), size: 1, flight,
    curve: time > 12 && Math.random() < 0.35 ? sign() * rand(0.5, 1) : 0, ...over,
  });

  const kinds: [weight: number, make: () => Attack][] = [
    [3, () => ({ throws: [ball()], rest, wall: false })],
    // Una addosso e una di fianco. Se sei già spostato chiude quel lato, così resta libero quello verso il centro.
    [time > 18 ? 2.2 : 0, () => {
      const side = Math.abs(lean) > 0.35 ? Math.sign(lean) : sign();
      return { throws: [ball({ x: 0 }), ball({ x: side * rand(1.3, 1.7) })], rest: rest + 0.15, wall: false };
    }],
    // Raffica: ognuna mira a dove sei in quel momento, quindi bisogna continuare a muoversi.
    [time > 30 ? 2 : 0, () => {
      const count = time > 70 ? 4 : 3;
      return { throws: Array.from({ length: count }, (_, i) => ball({ wait: i ? 0.6 - 0.12 * heat : 0 })), rest: rest + 0.5, wall: false };
    }],
    [time > 42 && canDuck ? 1.3 : 0, () => ({
      throws: [-1.25, 0, 1.25].map((x) => ball({ x, y: 0, curve: 0, flight: flight + 0.35 })), rest: rest + 0.5, wall: true,
    })],
    [time > 55 ? 1.2 : 0, () => ({ throws: [ball({ size: 1.6, flight: flight + 0.25 })], rest: rest + 0.15, wall: false })],
  ];
  let pick = Math.random() * kinds.reduce((sum, [w]) => sum + w, 0);
  return (kinds.find(([w]) => (pick -= w) < 0) ?? kinds[0]!)[1]();
}
