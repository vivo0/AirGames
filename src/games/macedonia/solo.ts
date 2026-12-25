import type { Finger } from '../../engine/fingers';
import { sound } from '../../engine/audio';
import type { Game, GameHost } from '../types';
import { fruitKinds } from './fruits';
import { orderHtml, SWIPE_NAMES, type OrderLine } from './order';
import { wave, World, type CutEvent, type Item } from './world';

const START_TIME = 45;
const MAX_TIME = 60;
const ONION_COST = 5;
const TEARS = 1.8;
const BOMB_COST = 10;
const SHAKE = 0.45;
const BEST_KEY = 'airgames:macedonia:record';

/** Partita libera: un solo tempo che si allunga a ogni coppa, si gioca per i punti. */
export class Solo implements Game {
  private world = new World();
  private phase: 'ready' | 'playing' | 'over' = 'ready';
  private time = START_TIME;
  private score = 0;
  private bowls = 0;
  private best = Number(localStorage.getItem(BEST_KEY)) || 0;
  private order: OrderLine[] = [];
  private queue: { kind: Item['kind']; wait: number }[] = [];
  private nextWave = 0;
  private tears = 0;
  private shake = 0;
  private overFor = 0;
  private starter: Item | null = null;

  private timeEl: HTMLElement;
  private scoreEl: HTMLElement;
  private orderEl: HTMLElement;
  private panel: HTMLElement;

  constructor(private host: GameHost) {
    host.hud.innerHTML = `
      <div class="mc-bar">
        <p class="mc-stat mc-time"><span>Tempo</span><strong></strong></p>
        <ul class="mc-order" aria-label="Frutta da tagliare per questa coppa"></ul>
        <p class="mc-stat mc-score"><span>Punti</span><strong></strong></p>
      </div>
      <div class="mc-panel" aria-live="polite"></div>`;
    this.timeEl = host.hud.querySelector('.mc-time')!;
    this.scoreEl = host.hud.querySelector('.mc-score strong')!;
    this.orderEl = host.hud.querySelector('.mc-order')!;
    this.panel = host.hud.querySelector('.mc-panel')!;
    this.world.onCut = (e) => this.onCut(e);
    this.world.onSwipe = (n, x, y) => this.onSwipe(n, x, y);
  }

  resize(w: number, h: number, dpr: number): void {
    const first = this.world.w === 1;
    this.world.resize(w, h, dpr);
    if (first) this.restart();
  }

  restart(): void {
    this.phase = 'ready';
    this.time = START_TIME;
    this.score = 0;
    this.bowls = 0;
    this.queue = [];
    this.setTears(0);
    this.setShake(0);
    this.world.clear();
    this.newOrder();
    this.starter = this.world.hang('arancia', 0.5, 0.56, 1.5);
    this.host.hud.dataset.phase = 'ready';
    this.panel.innerHTML = `
      <h2>Taglia l’arancia per iniziare</h2>
      <p>Affetta la frutta segnata in alto per riempire la coppa. La cipolla fa piangere, la bomba fa saltare la coppa.</p>`;
    this.renderStats();
  }

  destroy(): void {
    this.setTears(0);
    this.host.hud.replaceChildren();
  }

  update(dt: number, fingers: readonly Finger[]): void {
    if (this.phase === 'playing') this.play(dt);
    if (this.phase === 'over') {
      this.overFor += dt;
      if (!this.starter && this.overFor > 1.1) this.starter = this.world.hang('arancia', 0.5, 0.74, 1.25);
    }
    if (this.tears > 0) this.setTears(this.tears - dt);
    if (this.shake > 0) this.setShake(this.shake - dt);
    this.world.update(dt, fingers);
  }

  draw(ctx: CanvasRenderingContext2D): void {
    this.world.draw(ctx);
  }

  private play(dt: number): void {
    this.time -= dt;
    if (this.time <= 0) return this.finish();
    this.renderTime();

    this.nextWave -= dt;
    if (this.nextWave <= 0 && this.queue.length === 0) {
      const level = this.bowls;
      const count = 1 + Math.floor(Math.random() * Math.min(4, 2 + level * 0.5));
      // La prima coppa è senza pericoli, per prendere la mano.
      const hazards = level === 0
        ? { cipolla: 0, bomba: 0 }
        : { cipolla: Math.min(0.35, 0.12 + level * 0.04), bomba: Math.min(0.4, 0.16 + level * 0.05) };
      const wanted = this.order.filter((l) => l.got < l.need).map((l) => l.kind);
      this.queue = wave(count, wanted, hazards).map((kind) => ({ kind, wait: Math.random() < 0.6 ? 0.06 : 0.22 }));
      this.nextWave = Math.max(0.65, 1.35 - level * 0.09);
    }
    const next = this.queue[0];
    if (next && (next.wait -= dt) <= 0) {
      this.queue.shift();
      this.world.launch(next.kind);
    }
  }

  private onCut({ kind, x, y }: CutEvent): void {
    if (this.phase === 'ready') return this.begin();
    if (this.phase === 'over') {
      if (this.starter) {
        this.restart();
        this.begin();
      }
      return;
    }
    if (kind === 'cipolla') {
      this.time = Math.max(0.1, this.time - ONION_COST);
      this.setTears(TEARS);
      this.world.note(`−${ONION_COST} secondi`, x, y, 1.1, '#fff');
      sound.tone(330, 110, 0.5, 0.25, 0.05, 'triangle');
      return;
    }
    if (kind === 'bomba') {
      this.time = Math.max(0.1, this.time - BOMB_COST);
      for (const l of this.order) l.got = 0;
      this.renderOrder();
      this.queue = [];
      this.nextWave = 1.1;
      this.setShake(SHAKE);
      this.world.note(`Coppa saltata! −${BOMB_COST} secondi`, this.world.w / 2, this.world.h * 0.42, 1.4);
      return;
    }
    const line = this.order.find((l) => l.kind === kind && l.got < l.need);
    if (!line) {
      this.addScore(1);
      this.world.note('+1', x, y, 0.8);
      return;
    }
    line.got++;
    this.addScore(3);
    this.world.note('+3', x, y, 1, '#ffd92e');
    sound.tone(660, 700, 0.12, 0.16, 0.03);
    if (this.order.every((l) => l.got >= l.need)) this.serve();
    else this.renderOrder();
  }

  private onSwipe(count: number, x: number, y: number): void {
    if (this.phase !== 'playing' || count < 2) return;
    const bonus = count * (count - 1);
    this.addScore(bonus);
    this.world.note(`${SWIPE_NAMES[count] ?? 'Tombola!'} +${bonus}`, x, y - this.world.unit, 1.25, '#ff9a2e');
    [0, 1, 2].slice(0, count).forEach((i) => sound.tone(523 * 1.26 ** i, 523 * 1.26 ** i, 0.16, 0.14, i * 0.06, 'triangle'));
  }

  private begin(): void {
    this.phase = 'playing';
    this.world.clear();
    this.starter = null;
    this.nextWave = 0.7;
    this.host.hud.dataset.phase = 'playing';
    this.panel.replaceChildren();
  }

  /** Coppa completa: tempo in più, che cala man mano che si va avanti. */
  private serve(): void {
    this.bowls++;
    const gift = Math.max(5, 13 - this.bowls);
    this.time = Math.min(MAX_TIME, this.time + gift);
    this.addScore(10);
    this.world.note(`Coppa pronta! +${gift} secondi`, this.world.w / 2, this.world.h * 0.42, 1.5, '#ffd92e');
    [523, 659, 784, 1047].forEach((f, i) => sound.tone(f, f, 0.26, 0.16, i * 0.07, 'triangle'));
    this.newOrder();
  }

  private newOrder(): void {
    const kinds = [...fruitKinds].sort(() => Math.random() - 0.5);
    const lines = Math.min(4, 2 + Math.floor(this.bowls / 2));
    const most = Math.min(4, 2 + Math.floor(this.bowls / 3));
    this.order = kinds.slice(0, lines).map((kind) => ({ kind, need: 1 + Math.floor(Math.random() * most), got: 0 }));
    this.renderOrder();
  }

  private finish(): void {
    this.phase = 'over';
    this.overFor = 0;
    this.time = 0;
    this.queue = [];
    this.starter = null;
    this.world.clear();
    const record = this.score > this.best;
    if (record) {
      this.best = this.score;
      localStorage.setItem(BEST_KEY, String(this.best));
    }
    this.renderStats();
    this.host.hud.dataset.phase = 'over';
    const bowls = this.bowls === 1 ? '1 coppa servita' : `${this.bowls} coppe servite`;
    this.panel.innerHTML = `
      <h2>${this.score} ${this.score === 1 ? 'punto' : 'punti'}</h2>
      <p>${bowls}. ${record ? 'È il tuo nuovo record.' : `Il tuo record è ${this.best}.`}</p>
      <p class="mc-again">Taglia l’arancia per rigiocare</p>
      <div class="mc-actions">
        <button class="btn btn-main" data-do="again">Rigioca</button>
        <button class="btn" data-do="exit">Tutti i giochi</button>
      </div>`;
    this.panel.querySelector('[data-do=again]')!.addEventListener('click', () => { this.restart(); this.begin(); });
    this.panel.querySelector('[data-do=exit]')!.addEventListener('click', () => this.host.exit());
    sound.tone(392, 392, 0.2, 0.2, 0, 'triangle');
    sound.tone(262, 262, 0.45, 0.2, 0.18, 'triangle');
  }

  private setTears(left: number): void {
    const was = this.tears > 0;
    this.tears = Math.max(0, left);
    if (was !== this.tears > 0) this.host.effect('tears', this.tears > 0);
  }

  private setShake(left: number): void {
    const was = this.shake > 0;
    this.shake = Math.max(0, left);
    if (was !== this.shake > 0) this.host.effect('boom', this.shake > 0);
  }

  private addScore(n: number): void {
    this.score += n;
    this.scoreEl.textContent = String(this.score);
  }

  private renderTime(): void {
    const text = String(Math.ceil(this.time));
    const el = this.timeEl.querySelector('strong')!;
    if (el.textContent === text) return;
    el.textContent = text;
    const low = this.phase === 'playing' && this.time <= 10;
    this.timeEl.classList.toggle('low', low);
    if (low) sound.tone(880, 880, 0.06, 0.1);
  }

  private renderStats(): void {
    this.renderTime();
    this.timeEl.classList.remove('low');
    this.scoreEl.textContent = String(this.score);
  }

  private renderOrder(): void {
    this.orderEl.innerHTML = orderHtml(this.order);
  }
}
