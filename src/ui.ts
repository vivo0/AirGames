import type { CameraProblem } from './engine/camera';

export const CAMERA_PROBLEMS: Record<CameraProblem, [title: string, help: string]> = {
  denied: ['La webcam è bloccata', 'Clicca l’icona accanto all’indirizzo del sito, consenti la fotocamera e riprova.'],
  missing: ['Nessuna webcam trovata', 'Collega una webcam e riprova, oppure usa il mouse.'],
  busy: ['La webcam non si avvia', 'Forse la sta usando un’altra app, come una videochiamata. Chiudila e riprova.'],
  insecure: ['Qui la webcam non è disponibile', 'Il browser la concede solo ai siti in https o su localhost.'],
  model: ['Il riconoscimento non si è caricato', 'Controlla la connessione e riprova.'],
};

export function applyInks(el: HTMLElement, inks: { dark: string; mid: string; light: string; title: string }): void {
  for (const [name, value] of Object.entries(inks)) el.style.setProperty(`--${name}`, value);
}
