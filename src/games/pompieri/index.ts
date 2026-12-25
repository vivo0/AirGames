import type { GameInfo } from '../types';
import { Demo } from './demo';
import { drawJumper } from './figures';
import { Pompieri } from './rules';
import './style.css';

export const pompieri: GameInfo = {
  id: 'pompieri',
  title: 'Pompieri',
  pitch: 'In due, una mano a testa: reggete il telo e fate rimbalzare chi salta fino all’ambulanza.',
  inks: { dark: '#43140b', mid: '#b5371a', light: '#f3a888', title: '#ffd92e' },
  // Una fiamma, con un'altra più piccola dentro.
  backdrop: `<circle r="99" fill="var(--mid)" />
    <path fill="var(--ink-soft)" d="M-8-92C22-58 8-40 26-18 34-30 34-42 32-52 62-22 72 8 66 36 58 70 32 88 0 88S-60 68-66 34C-70 4-52-14-40-34-36-20-32-12-24-8-28-40-24-68-8-92Z" />
    <path fill="var(--mid)" d="M2-6C22 14 34 26 32 48 30 66 16 76 0 76S-32 64-32 46C-32 30-20 22-14 8-8 16-6 20-2 22-2 12-2 4 2-6Z" />`,
  // Quattro mani: ognuno può avere in vista anche l'altra, e il gioco segue solo le due del telo.
  modes: [{ id: 'partita', label: 'Partita', hands: 4, palm: true, create: (host) => new Pompieri(host) }],
  createDemo: () => new Demo(),
  drawThumb(ctx, size) {
    ctx.save();
    ctx.translate(size / 2, size / 2);
    ctx.scale(size * 0.38, size * 0.38);
    drawJumper(ctx, 'gatto', 0);
    ctx.restore();
  },
};
