import type { Finger, Point } from '../../engine/fingers';
import { sound } from '../../engine/audio';
import type { Game, GameHost } from '../types';
import { fruitKinds, type Hazard } from './fruits';
import { orderHtml, SWIPE_NAMES, type OrderLine } from './order';
import { wave, World, type Blade, type CutEvent, type Item } from './world';

const BOWLS_TO_WIN = 5;
const TEARS = 1.8;
const COUNT_STEP = 0.8;
const TEAMS = [{ name: 'Limone', color: '#ffd92e' }, { name: 'Fragola', color: '#ff8f9b' }] as const;

type Phase = 'ready' | 'count' | 'playing' | 'over';

/** Metà schermo: ha il suo mondo, la sua coppa e riceve solo le dita che le stanno dentro. */
class Side {
  world = new World();
  ready = false;
  starter: Item | null = null;
  bowls = 0;
  wins = 0;
  order: OrderLine[] = [];
  queue: { kind: Item['kind']; wait: number }[] = [];
  nextWave = 0;
  tears = 0;

  constructor(readonly index: 0 | 1, private el: HTMLElement) {
    this.world.bladeColor = TEAMS[index].color;
  }

  setTears(left: number): void {
    this.tears = Math.max(0, left);
    this.el.classList.toggle('tears', this.tears > 0);
  }

  say(text: string, color = '#fff', size = 1.4): void {
    this.world.note(text, this.world.w / 2, this.world.h * 0.42, size, color);
  }

  render(): void {
    this.el.querySelector('.mc-order')!.innerHTML = orderHtml(this.order);
    this.el.querySelector('.du-pips')!.innerHTML =
      Array.from({ length: BOWLS_TO_WIN }, (_, i) => `<i class="${i < this.bowls ? 'on' : ''}"></i>`).join('');
    this.el.querySelector('.du-name')!.setAttribute('aria-label', `${TEAMS[this.index].name}, ${this.bowls} coppe su ${BOWLS_TO_WIN}`);
  }

  state(text: string): void {
    this.el.querySelector('.du-state')!.textContent = text;
  }
}

export class Duel implements Game {
  private sides: [Side, Side];
  private phase: Phase = 'ready';
  private timer = 0;
  private count = 0;
  private half = 1;
  private height = 1;
  /** Le stesse ordinazioni per tutti e due, così la gara è alla pari. */
  private orders: OrderLine[][] = [];
  private panel: HTMLElement;

  constructor(private host: GameHost) {
    host.hud.innerHTML = `${TEAMS.map((t) => `
      <section class="du-side">
        <div class="du-tag"><div class="du-name" role="img"><b>${t.name}</b><span class="du-pips"></span></div><ul class="mc-order"></ul></div>
        <p class="du-state"></p>
      </section>`).join('')}
      <div class="mc-panel du-panel" aria-live="polite"></div>`;
    const els = host.hud.querySelectorAll<HTMLElement>('.du-side');
    this.sides = [new Side(0, els[0]!), new Side(1, els[1]!)];
    this.panel = host.hud.querySelector('.mc-panel')!;
    for (const side of this.sides) {
      side.world.onCut = (e) => this.onCut(side, e);
      side.world.onSwipe = (n, x, y) => this.onSwipe(side, n, x, y);
    }
  }

  resize(w: number, h: number, dpr: number): void {
    const first = this.half === 1;
    this.half = w / 2;
    this.height = h;
    for (const { world } of this.sides) world.resize(this.half, h, dpr);
    if (first) this.restart();
  }

  destroy(): void {
    this.host.hud.replaceChildren();
  }

  restart(): void {
    this.setPhase('ready');
    this.reset();
    this.panel.innerHTML = `
      <h2>Sfida a due</h2>
      <p>Mettetevi uno per lato. Vince chi riempie per primo ${BOWLS_TO_WIN} coppe.</p>
      <p>Due frutti in un colpo mandano una cipolla all’altro, tre una bomba.</p>`;
    this.hangStarters(0.66);
  }

  private reset(): void {
    this.orders = Array.from({ length: BOWLS_TO_WIN }, (_, i) =>
      [...fruitKinds].sort(() => Math.random() - 0.5).slice(0, i < 3 ? 2 : 3)
        .map((kind) => ({ kind, need: 1 + Math.floor(Math.random() * 2), got: 0 })));
    for (const side of this.sides) {
      side.bowls = 0;
      side.queue = [];
      side.setTears(0);
      side.world.clear();
      this.nextOrder(side);
    }
  }

  private nextOrder(side: Side): void {
    side.order = this.orders[side.bowls]!.map((l) => ({ ...l }));
    side.render();
  }

  private hangStarters(y: number): void {
    for (const side of this.sides) {
      side.ready = false;
      side.starter = side.world.hang('arancia', 0.5, y, 1.25);
      side.state('Taglia la tua arancia');
    }
  }

  update(dt: number, fingers: readonly Finger[]): void {
    if (this.phase === 'count') this.countdown(dt);
    if (this.phase === 'over' && this.timer > 0 && (this.timer -= dt) <= 0) this.hangStarters(0.7);
    for (const side of this.sides) {
      if (this.phase === 'playing') this.launch(side, dt);
      if (side.tears > 0) side.setTears(side.tears - dt);
      side.world.update(dt, this.bladesFor(side, fingers));
    }
  }

  /** Le dita di questa metà. Un gesto che scavalca la linea non taglia dall'altra parte. */
  private bladesFor(side: Side, fingers: readonly Finger[]): Blade[] {
    const from = side.index * this.half;
    const inside = (p: Point) => p.x >= from && p.x < from + this.half;
    const local = (p: Point) => ({ x: p.x - from, y: p.y, t: p.t });
    return fingers.filter((f) => inside(f.tip)).map((f) => ({
      id: f.id,
      speed: f.speed,
      tip: local(f.tip),
      trail: f.trail.filter(inside).map(local),
      fresh: f.fresh.filter(([a, b]) => inside(a) && inside(b)).map(([a, b]): [Point, Point] => [local(a), local(b)]),
    }));
  }

  private launch(side: Side, dt: number): void {
    side.nextWave -= dt;
    if (side.nextWave <= 0 && side.queue.length === 0) {
      const wanted = side.order.filter((l) => l.got < l.need).map((l) => l.kind);
      const kinds = wave(1 + Math.floor(Math.random() * 3), wanted, { cipolla: 0.1, bomba: 0.12 });
      side.queue = kinds.map((kind) => ({ kind, wait: Math.random() < 0.6 ? 0.06 : 0.22 }));
      side.nextWave = 1.1;
    }
    const next = side.queue[0];
    if (next && (next.wait -= dt) <= 0) {
      side.queue.shift();
      side.world.launch(next.kind);
    }
  }

  private countdown(dt: number): void {
    this.timer -= dt;
    if (this.timer > 0) return;
    this.count--;
    if (this.count > 0) return this.showCount();
    this.setPhase('playing');
    this.panel.replaceChildren();
    sound.tone(1047, 1047, 0.35, 0.2, 0, 'triangle');
    for (const side of this.sides) side.nextWave = 0.2;
  }

  private showCount(): void {
    this.timer = COUNT_STEP;
    this.panel.innerHTML = `<h2 class="du-count">${this.count}</h2>`;
    sound.tone(523, 523, 0.18, 0.2, 0, 'triangle');
  }

  private onCut(side: Side, { kind }: CutEvent): void {
    if (this.phase === 'ready' || this.phase === 'over') return this.markReady(side);
    if (this.phase !== 'playing') return;
    if (kind === 'cipolla') {
      side.setTears(TEARS);
      side.say('Che lacrime!');
      sound.tone(330, 110, 0.5, 0.25, 0.05, 'triangle');
      return;
    }
    if (kind === 'bomba') {
      for (const l of side.order) l.got = 0;
      side.queue = [];
      side.nextWave = 1.6;
      side.render();
      side.say('Coppa saltata!');
      return;
    }
    const line = side.order.find((l) => l.kind === kind && l.got < l.need);
    if (!line) return;
    line.got++;
    side.render();
    sound.tone(660, 700, 0.12, 0.16, 0.03);
    if (side.order.some((l) => l.got < l.need)) return;
    side.bowls++;
    if (side.bowls === BOWLS_TO_WIN) return this.finish(side);
    side.say('Coppa pronta!', TEAMS[side.index].color);
    [523, 659, 784].forEach((f, i) => sound.tone(f, f, 0.22, 0.15, i * 0.07, 'triangle'));
    this.nextOrder(side);
  }

  private onSwipe(side: Side, count: number, x: number, y: number): void {
    if (this.phase !== 'playing' || count < 2) return;
    const gift: Hazard = count === 2 ? 'cipolla' : 'bomba';
    const rival = this.sides[side.index === 0 ? 1 : 0];
    rival.world.launch(gift);
    rival.world.note(gift === 'cipolla' ? 'Cipolla in arrivo!' : 'Bomba in arrivo!', rival.world.w / 2, rival.world.h * 0.8, 1.1, TEAMS[side.index].color);
    side.world.note(`${SWIPE_NAMES[count] ?? 'Tombola'}!`, x, y - side.world.unit, 1.25, '#ff9a2e');
    sound.tone(784, 988, 0.2, 0.15, 0, 'triangle');
  }

  private markReady(side: Side): void {
    if (!side.starter || side.ready) return;
    side.ready = true;
    side.starter = null;
    side.state('Pronto');
    sound.tone(659, 659, 0.2, 0.18, 0, 'triangle');
    if (!this.sides.every((s) => s.ready)) return;
    this.reset();
    for (const s of this.sides) s.state('');
    this.setPhase('count');
    this.count = 3;
    this.showCount();
  }

  private finish(winner: Side): void {
    winner.wins++;
    for (const side of this.sides) {
      side.queue = [];
      side.starter = null;
      side.setTears(0);
      side.world.clear();
      side.render();
    }
    this.setPhase('over');
    this.timer = 1.3;
    const [a, b] = this.sides;
    this.panel.innerHTML = `
      <h2>Vince ${TEAMS[winner.index].name}!</h2>
      <p>Coppe: ${a.bowls} a ${b.bowls}. Partite vinte: ${TEAMS[0].name} ${a.wins}, ${TEAMS[1].name} ${b.wins}.</p>
      <p>Per la rivincita tagliate le vostre arance.</p>
      <div class="mc-actions"><button class="btn">Tutti i giochi</button></div>`;
    this.panel.querySelector('button')!.addEventListener('click', () => this.host.exit());
    [523, 659, 784, 1047, 1319].forEach((f, i) => sound.tone(f, f, 0.3, 0.18, i * 0.12, 'triangle'));
  }

  private setPhase(phase: Phase): void {
    this.phase = phase;
    this.host.hud.dataset.phase = phase;
  }

  draw(ctx: CanvasRenderingContext2D): void {
    for (const side of this.sides) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(side.index * this.half, 0, this.half, this.height);
      ctx.clip();
      ctx.translate(side.index * this.half, 0);
      side.world.draw(ctx);
      ctx.restore();
    }
  }
}
