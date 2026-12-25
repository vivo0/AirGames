import type { GameInfo } from '../types';
import { Demo } from './demo';
import { drawFootball } from './figures';
import { Portiere } from './rules';
import './style.css';

const SPOKES = Array.from({ length: 5 }, (_, i) =>
  `<path transform="rotate(${i * 72})" d="M0-34V-66M-24-99-15-66H15L24-99Z" />`).join('');

export const portiere: GameInfo = {
  id: 'portiere',
  title: 'Portiere',
  pitch: 'Le tue mani sono i guantoni. Para tiri sempre più angolati: al terzo gol è finita.',
  inks: { dark: '#0b2e19', mid: '#2a8a1e', light: '#a4d977', title: '#ffd92e' },
  backdrop: `<circle r="99" fill="var(--mid)" />
    <g fill="var(--ink-soft)" stroke="var(--ink-soft)" stroke-width="7" stroke-linejoin="round">
      <path d="M0-34 32-10 20 28H-20L-32-10Z" />${SPOKES}</g>`,
  modes: [{ id: 'partita', label: 'Partita', hands: 2, palm: true, create: (host) => new Portiere(host) }],
  createDemo: () => new Demo(),
  drawThumb(ctx, size) {
    drawFootball(ctx, size / 2, size / 2, size * 0.4, 0.3);
  },
};
