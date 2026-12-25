import type { GameInfo } from '../types';
import { Demo } from './demo';
import { Duel } from './duel';
import { drawProduce } from './fruits';
import { Solo } from './solo';

export const macedonia: GameInfo = {
  id: 'macedonia',
  title: 'Macedonia',
  pitch: 'Taglia la frutta al volo con un dito e riempi la coppa. Occhio a cipolle e bombe.',
  inks: { dark: '#141c5c', mid: '#1c3fd1', light: '#86a6ff', title: '#ffd92e' },
  modes: [
    { id: 'libera', label: 'Partita libera', hands: 2, create: (host) => new Solo(host) },
    { id: 'sfida', label: 'Sfida a due', hands: 4, create: (host) => new Duel(host) },
  ],
  createDemo: () => new Demo(),
  drawThumb(ctx, size) {
    ctx.save();
    ctx.translate(size / 2, size / 2);
    ctx.scale(size * 0.4, size * 0.4);
    drawProduce(ctx, 'arancia', 'inside');
    ctx.restore();
  },
};
