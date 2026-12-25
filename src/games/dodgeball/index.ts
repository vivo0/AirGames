import type { GameInfo } from '../types';
import { Demo } from './demo';
import { drawBall } from './figures';
import { Dodgeball } from './rules';
import './style.css';

export const dodgeball: GameInfo = {
  id: 'dodgeball',
  title: 'Dodgeball',
  pitch: 'Ti tirano addosso palle sempre più veloci. Schivale con la faccia: quante ne eviti?',
  inks: { dark: '#06363f', mid: '#007c89', light: '#4fb0bb', title: '#ffd92e' },
  backdrop: `<circle r="99" fill="var(--mid)" />
    <path d="M0-99V99M-70-70Q-20 0-70 70M70-70Q20 0 70 70" fill="none" stroke="var(--ink-soft)" stroke-width="9" />`,
  modes: [{ id: 'partita', label: 'Partita', hands: 0, face: true, create: (host) => new Dodgeball(host) }],
  createDemo: () => new Demo(),
  drawThumb(ctx, size) {
    drawBall(ctx, size / 2, size / 2, size * 0.4, 0.5);
  },
};
