/**
 * Filtro One Euro: toglie il tremolio quando il dito è fermo e quasi non
 * filtra quando si muove veloce, quindi non aggiunge ritardo ai tagli.
 */
export class OneEuro {
  private value: number | null = null;
  private slope = 0;

  constructor(private minCutoff = 1.6, private beta = 30, private slopeCutoff = 1) {}

  next(raw: number, dt: number): number {
    if (this.value === null || dt <= 0) {
      this.value ??= raw;
      return this.value;
    }
    const slope = (raw - this.value) / dt;
    this.slope += alpha(this.slopeCutoff, dt) * (slope - this.slope);
    const cutoff = this.minCutoff + this.beta * Math.abs(this.slope);
    this.value += alpha(cutoff, dt) * (raw - this.value);
    return this.value;
  }
}

function alpha(cutoff: number, dt: number): number {
  const r = 2 * Math.PI * cutoff * dt;
  return r / (r + 1);
}
