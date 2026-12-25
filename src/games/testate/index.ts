import type { GameInfo } from '../types';
import { Demo } from './demo';
import { drawBeachBall } from './figures';
import { Testate } from './rules';
import './style.css';

/** Uno spicchio sì e uno no, come su un pallone da spiaggia. */
const WEDGES = [0, 120, 240].map((a) =>
  `<path transform="rotate(${a})" d="M0 0Q34-42 0-99A99 99 0 0 1 86-49Q36-22 0 0Z" />`).join('');

export const testate: GameInfo = {
  id: 'testate',
  title: 'Testate',
  pitch: 'Pallavolo di testa, uno contro uno. E ogni tanto piovono angurie.',
  inks: { dark: '#43082f', mid: '#c01f69', light: '#f294b8', title: '#ffd92e' },
  backdrop: `<circle r="99" fill="var(--mid)" /><g fill="var(--ink-soft)">${WEDGES}</g>`,
  modes: [{ id: 'partita', label: 'Partita', hands: 0, face: true, faces: 2, create: (host) => new Testate(host) }],
  createDemo: () => new Demo(),
  drawThumb(ctx, size) {
    drawBeachBall(ctx, size / 2, size / 2, size * 0.4, 0.3);
  },
};
