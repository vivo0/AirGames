import { drawProduce, produce, type FruitKind } from './fruits';

/** I nomi della tombola, per i frutti presi con un solo gesto. */
export const SWIPE_NAMES: Record<number, string> = { 2: 'Ambo', 3: 'Terno', 4: 'Quaterna', 5: 'Cinquina' };

export interface OrderLine { kind: FruitKind; need: number; got: number }

const icons = new Map<FruitKind, string>();
function icon(kind: FruitKind): string {
  let url = icons.get(kind);
  if (!url) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const c = canvas.getContext('2d')!;
    c.translate(64, 70);
    c.scale(42, 42);
    drawProduce(c, kind, 'outside');
    icons.set(kind, (url = canvas.toDataURL()));
  }
  return url;
}

/** Le voci dell'ordine: quanta frutta manca, tipo per tipo. */
export function orderHtml(order: readonly OrderLine[]): string {
  return order.map((l) => {
    const left = l.need - l.got;
    const name = left === 1 ? produce[l.kind].one : produce[l.kind].many;
    return `<li class="${left ? '' : 'done'}" aria-label="${left ? `${left} ${name}` : `${name}, fatto`}">
      <img src="${icon(l.kind)}" alt="" /><b>${left || '✓'}</b></li>`;
  }).join('');
}
