import type { Finger } from '../engine/fingers';

/** Quello che il palco offre a ogni gioco. */
export interface GameHost {
  /** Contenitore HTML sopra al canvas, per punteggi e pannelli. */
  hud: HTMLElement;
  /** Applica o toglie una classe al palco (es. per sfocare la scena). */
  effect(name: string, on: boolean): void;
  exit(): void;
}

/** Un gioco è un pezzo di mondo che riceve dita e disegna su un canvas in pixel CSS. */
export interface Game {
  resize(width: number, height: number, dpr: number): void;
  /** dt in secondi */
  update(dt: number, fingers: readonly Finger[]): void;
  draw(ctx: CanvasRenderingContext2D): void;
  restart(): void;
  destroy(): void;
}

export interface GameMode {
  id: string;
  label: string;
  /** Mani da cercare davanti alla webcam */
  hands: number;
  /** Si gioca col volto: le mani vengono ignorate */
  face?: boolean;
  /** Si gioca con la mano aperta: il "dito" è il centro della mano e ha un raggio */
  palm?: boolean;
  create(host: GameHost): Game;
}

export interface GameInfo {
  id: string;
  title: string;
  pitch: string;
  /** I due inchiostri con cui viene "stampata" la webcam, più il colore del titolo. */
  inks: { dark: string; mid: string; light: string; title: string };
  /** Disegno SVG dietro al titolo in home, in un riquadro da -100 a 100. Senza, resta la fetta d'arancia. */
  backdrop?: string;
  /** Il primo è quello predefinito */
  modes: [GameMode, ...GameMode[]];
  /** Versione senza punteggio che gira in home dietro al titolo. */
  createDemo(host: GameHost): Game;
  drawThumb(ctx: CanvasRenderingContext2D, size: number): void;
}
