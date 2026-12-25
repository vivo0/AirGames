import type { Finger } from '../../engine/fingers';
import { sound } from '../../engine/audio';
import type { Game, GameHost } from '../types';
import { Beach } from './beach';
import { TEAMS } from './figures';
import { clamp, type Side } from './flight';
import { Rival } from './rival';
import { Seats } from './seats';

const POINTS_TO_WIN = 7;
const MAX_TOUCHES = 3;
/** Quanto resta sospesa la palla prima di ogni battuta */
const SERVE = 1.4;
/** Se un volto non si vede da così tanti secondi la palla si ferma ad aspettarlo. */
const LOST = 0.4;

type Phase = 'ready' | 'serve' | 'play' | 'point' | 'over';

const other = (side: Side): Side => (side === 0 ? 1 : 0);

/** Pallavolo di testa, uno contro uno: tre tocchi per mandarla di là, vince chi arriva a 7. */
export class Testate implements Game {
  private beach = new Beach();
  private seats = new Seats();
  private rival: Rival | null;
  private phase: Phase = 'ready';
  private timer = 0;
  private server: Side = 0;
  private points: [number, number] = [0, 0];
  private wins: [number, number] = [0, 0];
  private ready: [boolean, boolean] = [false, false];
  /** Tocchi dall'ultima battuta: più lo scambio è lungo, più la palla va veloce */
  private rally = 0;
  private flow = 1;
  private melonIn = 0;
  private melonSide: Side = 0;
  private width = 1;
  private height = 1;
  private names: [string, string];
  private panel: HTMLElement;
  private sides: HTMLElement[];

  constructor(private host: GameHost) {
    this.rival = host.mouse ? new Rival() : null;
    this.names = host.mouse ? ['Tu', 'Computer'] : [TEAMS[0].name, TEAMS[1].name];
    host.hud.innerHTML = `${TEAMS.map((t, i) => `
      <section class="ts-side" style="--team:${t.color}">
        <p class="ts-tag"><b>${this.names[i]}</b><strong></strong></p>
        <p class="ts-state"></p>
      </section>`).join('')}
      <div class="ts-panel" aria-live="polite"></div>`;
    this.panel = host.hud.querySelector('.ts-panel')!;
    this.sides = [...host.hud.querySelectorAll<HTMLElement>('.ts-side')];
    this.beach.onTouch = (side) => this.onTouch(side);
    this.beach.onLand = (side) => this.score(other(side), 'A terra!');
    this.beach.onReady = (side) => this.onReady(side);
  }

  resize(w: number, h: number): void {
    const first = !this.beach.wide;
    this.width = w;
    this.height = h;
    this.beach.resize(w, h);
    if (!first) return;
    this.rival?.place(this.beach.wide);
    this.restart();
  }

  destroy(): void {
    this.host.hud.replaceChildren();
  }

  draw(ctx: CanvasRenderingContext2D): void {
    this.beach.draw(ctx);
  }

  restart(): void {
    this.setPhase('ready');
    this.beach.clear();
    this.ready = [false, false];
    this.panel.innerHTML = this.rival ? `
      <h2>Pallavolo di testa</h2>
      <p>La tua testa segue il cursore. Hai ${MAX_TOUCHES} tocchi per mandarla di là: vince chi arriva a ${POINTS_TO_WIN}.</p>
      <p><b>Porta la testa nel cerchio per iniziare</b></p>` : `
      <h2>Pallavolo di testa</h2>
      <p>Uno per lato. Avete ${MAX_TOUCHES} tocchi per mandarla di là: vince chi arriva a ${POINTS_TO_WIN}.</p>
      <p>Se piove un’anguria, toglietevi di sotto.</p>`;
    this.beach.openGate(0);
    if (this.rival) this.onReady(1);
    else this.beach.openGate(1);
  }

  private onReady(side: Side): void {
    this.ready[side] = true;
    if (this.ready[0] && this.ready[1]) this.begin();
  }

  private begin(): void {
    this.beach.clear();
    this.points = [0, 0];
    this.server = Math.random() < 0.5 ? 0 : 1;
    this.melonSide = other(this.server);
    this.melonIn = 9;
    this.panel.replaceChildren();
    this.renderScore();
    this.serve();
    sound.tone(1900, 2100, 0.28, 0.12, 0, 'triangle');
  }

  private serve(): void {
    const { beach } = this;
    beach.ball = null;
    beach.live = false;
    this.rally = 0;
    this.timer = SERVE;
    this.setPhase('serve');
    if (Math.max(...this.points) === POINTS_TO_WIN - 1) beach.note('Punto partita!', beach.wide / 2, 0.36, 1.3, '#ffd92e');
  }

  update(dt: number, fingers: readonly Finger[]): void {
    this.placeHeads(dt, fingers);
    this.renderStates();
    const { beach } = this;
    const playing = this.phase === 'serve' || this.phase === 'play';
    const waiting = playing && beach.heads.some((o) => o.missing > LOST);
    // Dopo un'assenza la palla riparte piano, non di colpo.
    this.flow = waiting ? 0 : Math.min(1, this.flow + dt / 0.7);
    if (this.phase === 'serve') this.holdBall(dt * this.flow);
    if (this.phase === 'play') this.rainMelons(dt * this.flow);
    if (this.phase === 'point' && (this.timer -= dt) <= 0) this.afterPoint();
    if (this.phase === 'over' && this.timer > 0 && (this.timer -= dt) <= 0) this.offerRematch();
    const pace = Math.min(2.4, 1 + this.rally * 0.055);
    beach.update(dt, this.phase === 'serve' ? 0 : this.flow * (this.phase === 'play' ? pace : 1));
  }

  private placeHeads(dt: number, fingers: readonly Finger[]): void {
    const { beach, height } = this;
    if (this.rival) {
      const tip = fingers[0]?.tip;
      const { r } = beach.heads[0];
      // Il cursore può andare ovunque, la testa resta di qua dalla rete.
      if (tip) beach.place(0, { x: clamp(tip.x / height, r, beach.wide / 2 - r), y: tip.y / height, r: 0 }, dt);
      else beach.place(0, undefined, dt);
      beach.place(1, { ...this.rival.update(dt, beach), r: 0 }, dt);
      return;
    }
    this.seats.assign(fingers, this.width, height).forEach((f, i) => {
      beach.place(i as Side, f && { x: f.tip.x / height, y: f.tip.y / height, r: f.radius / height }, dt);
    });
  }

  private holdBall(dt: number): void {
    this.beach.hold(this.server);
    if ((this.timer -= dt) > 0) return;
    this.beach.live = true;
    this.setPhase('play');
    sound.hiss(500, 900, 0.15, 0.2);
  }

  private rainMelons(dt: number): void {
    if (this.beach.melon || (this.melonIn -= dt) > 0) return;
    this.beach.dropMelon(this.melonSide);
    // Una a testa, a turno.
    this.melonSide = other(this.melonSide);
    this.melonIn = 6 + Math.random() * 4;
  }

  private onTouch(side: Side): void {
    this.rally++;
    if (this.beach.touches <= MAX_TOUCHES) return;
    this.beach.live = false;
    this.score(other(side), 'Troppi tocchi!');
  }

  private score(side: Side, why: string): void {
    if (this.phase !== 'play') return;
    const { beach } = this;
    this.points[side]++;
    // Batte chi ha perso il punto, così può rifarsi subito.
    this.server = other(side);
    this.renderScore();
    this.setPhase('point');
    this.timer = 1.5;
    beach.melon = null;
    beach.note(why, beach.ball?.x ?? 0, 0.72, 0.9);
    beach.note(this.rival ? ['Punto tuo!', 'Punto al computer!'][side]! : `Punto per ${this.names[side]}!`, beach.wide / 2, 0.34, 1.5, TEAMS[side].color);
    [523, 659, 784].forEach((f, i) => sound.tone(f, f, 0.2, 0.15, 0.1 + i * 0.07, 'triangle'));
  }

  private afterPoint(): void {
    const winner = this.points.findIndex((p) => p >= POINTS_TO_WIN);
    if (winner < 0) this.serve();
    else this.finish(winner as Side);
  }

  private finish(winner: Side): void {
    this.wins[winner]++;
    this.beach.clear();
    this.ready = [false, false];
    this.setPhase('over');
    this.timer = 1.2;
    const [a, b] = this.points;
    const [won, lost] = this.wins;
    const title = !this.rival ? `Vince ${this.names[winner]}!` : winner === 0 ? 'Hai vinto!' : 'Vince il computer';
    this.panel.innerHTML = `
      <h2>${title}</h2>
      <p>${a} a ${b}. Partite vinte: ${this.names[0]} ${won}, ${this.names[1]} ${lost}.</p>
      <p>${this.rival ? 'Per la rivincita porta la testa nel cerchio.' : 'Per la rivincita spostate tutti e due la faccia nel cerchio.'}</p>
      <div class="ts-actions"><button class="btn btn-main">Rivincita</button><button class="btn">Tutti i giochi</button></div>`;
    const [again, exit] = this.panel.querySelectorAll('button');
    again!.addEventListener('click', () => this.begin());
    exit!.addEventListener('click', () => this.host.exit());
    [523, 659, 784, 1047, 1319].forEach((f, i) => sound.tone(f, f, 0.3, 0.18, i * 0.12, 'triangle'));
  }

  private offerRematch(): void {
    this.beach.openGateAside(0);
    if (this.rival) this.ready[1] = true;
    else this.beach.openGateAside(1);
  }

  // ——— Schermo

  private setPhase(phase: Phase): void {
    this.phase = phase;
    this.host.hud.dataset.phase = phase;
  }

  private renderScore(): void {
    this.sides.forEach((el, i) => { el.querySelector('strong')!.textContent = String(this.points[i]); });
  }

  /** Sotto a ogni metà: chi manca e chi è pronto. */
  private renderStates(): void {
    this.sides.forEach((el, i) => {
      const lost = !this.rival && this.beach.heads[i]!.missing > 0.8;
      const waiting = this.phase === 'ready' || (this.phase === 'over' && this.timer <= 0);
      const text = this.rival ? ''
        : waiting && this.ready[i] ? 'Pronto'
        : lost && this.phase !== 'over' ? `Non vedo ${this.names[i]}`
        : this.phase === 'ready' ? 'Metti la faccia nel cerchio' : '';
      const state = el.querySelector('.ts-state')!;
      if (state.textContent !== text) state.textContent = text;
    });
  }
}
