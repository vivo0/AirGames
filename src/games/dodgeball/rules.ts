import type { Finger } from '../../engine/fingers';
import { sound } from '../../engine/audio';
import type { Game, GameHost } from '../types';
import { nextAttack, type Throw } from './attacks';
import { Court } from './court';

const LIVES = 3;
const SHAKE = 0.45;
const BEST_KEY = 'airgames:dodgeball:record';
const HEART = '<path d="M12 21C5 15.5 2 12 2 8a5.2 5.2 0 0 1 10-2 5.2 5.2 0 0 1 10 2c0 4-3 7.5-10 13z"/>';

/** Una partita sola, senza fine: le palle arrivano sempre più in fretta e si contano quelle schivate. */
export class Dodgeball implements Game {
  private court = new Court();
  private phase: 'ready' | 'playing' | 'over' = 'ready';
  private best = Number(localStorage.getItem(BEST_KEY)) || 0;
  private lives = LIVES;
  private score = 0;
  private time = 0;
  private queue: Throw[] = [];
  private rest = 0;
  private walls = 0;
  /** Attimo tra l'ultimo colpo e il risultato, poi tra il risultato e il cerchio per rigiocare */
  private ending = 0;
  private shake = 0;
  private el: Record<'lives' | 'score' | 'panel', HTMLElement>;

  constructor(private host: GameHost) {
    host.hud.innerHTML = `
      <div class="db-bar">
        <p class="db-stat"><span>Vite</span><strong class="db-lives" role="img"></strong></p>
        <p class="db-stat db-right"><span>Schivate</span><strong class="db-score"></strong></p>
      </div>
      <div class="db-panel" aria-live="polite"></div>`;
    const $ = (sel: string) => host.hud.querySelector<HTMLElement>(sel)!;
    this.el = { lives: $('.db-lives'), score: $('.db-score'), panel: $('.db-panel') };
    this.court.onHit = () => this.onHit();
    this.court.onDodge = () => this.onDodge();
    this.court.onStart = () => this.begin();
  }

  resize(w: number, h: number): void {
    const first = this.court.w === 1;
    this.court.resize(w, h);
    if (first) this.restart();
  }

  destroy(): void {
    this.setShake(0);
    this.host.hud.replaceChildren();
  }

  draw(ctx: CanvasRenderingContext2D): void {
    this.court.draw(ctx);
  }

  restart(): void {
    this.setPhase('ready');
    this.setShake(0);
    this.court.clear();
    this.court.openGate(this.court.w / 2, this.court.h * 0.6, 1.6);
    this.el.panel.innerHTML = `
      <h2>Schiva con la faccia</h2>
      <p>Il cerchio rosso si stringe dove sta per arrivare la palla: togli la faccia da lì.</p>
      <p><b>Metti la faccia nel cerchio per iniziare</b></p>`;
  }

  private begin(): void {
    this.setPhase('playing');
    this.lives = LIVES;
    this.score = this.time = this.walls = 0;
    this.queue = [];
    this.rest = 1;
    this.court.clear();
    this.el.panel.replaceChildren();
    this.renderStats();
    sound.tone(1900, 2100, 0.28, 0.12, 0, 'triangle');
  }

  update(dt: number, fingers: readonly Finger[]): void {
    if (this.shake > 0) this.setShake(this.shake - dt);
    this.court.update(dt, fingers);
    if (this.ending > 0) {
      this.ending -= dt;
      if (this.ending <= 0) this.phase === 'playing' ? this.finish() : this.offerRematch();
    } else if (this.phase === 'playing') this.play(dt);
  }

  private play(dt: number): void {
    const { court } = this;
    // Se il volto esce dall'inquadratura le palle aspettano.
    if (court.missing > 0.4) return;
    this.time += dt;
    const next = this.queue[0];
    if (next) {
      if ((next.wait -= dt) > 0) return;
      // Quelle senza attesa partono insieme alla precedente.
      do court.throwBall(this.queue.shift()!); while (this.queue[0]?.wait === 0);
      return;
    }
    this.rest -= dt;
    if (this.rest > 0) return;
    const { face, home, dodge } = court;
    const attack = nextAttack(this.time, {
      lean: (face.x - home.x) / dodge,
      canDuck: face.y + dodge * 1.15 + face.r * 0.6 < court.h,
    });
    this.queue = attack.throws;
    this.rest = attack.rest;
    if (attack.wall && this.walls++ < 3) court.note('Giù!', court.w / 2, court.h * 0.2, 1.8, '#ffd92e');
  }

  private onDodge(): void {
    if (this.phase !== 'playing' || this.ending > 0) return;
    this.score++;
    this.el.score.textContent = String(this.score);
    if (this.score % 10) return;
    [659, 784, 1047].forEach((f, i) => sound.tone(f, f, 0.16, 0.14, i * 0.07, 'triangle'));
    this.court.note(`${this.score} schivate!`, this.court.w / 2, this.court.h * 0.24, 1.4, '#ffd92e');
  }

  private onHit(): void {
    if (this.phase !== 'playing' || this.ending > 0) return;
    this.lives--;
    this.setShake(SHAKE);
    this.renderStats();
    if (this.lives > 0) return;
    this.ending = 1;
    this.queue = [];
    this.court.balls = [];
  }

  private finish(): void {
    const { score } = this;
    const record = score > this.best;
    if (record) localStorage.setItem(BEST_KEY, String((this.best = score)));
    this.setPhase('over');
    this.court.balls = [];
    this.ending = 1.2;
    this.el.panel.innerHTML = `
      <h2>${score} ${score === 1 ? 'schivata' : 'schivate'}</h2>
      <p>${record ? 'È il tuo nuovo record.' : `Il tuo record è ${this.best}.`} Sposta la faccia nel cerchio per rigiocare.</p>
      <div class="db-actions"><button class="btn btn-main">Rigioca</button><button class="btn">Tutti i giochi</button></div>`;
    const [again, exit] = this.el.panel.querySelectorAll('button');
    again!.addEventListener('click', () => this.begin());
    exit!.addEventListener('click', () => this.host.exit());
    sound.tone(392, 392, 0.2, 0.2, 0, 'triangle');
    sound.tone(262, 262, 0.45, 0.2, 0.18, 'triangle');
  }

  /** Il cerchio si apre di fianco al volto, verso il centro: non riparte da solo se si resta fermi. */
  private offerRematch(): void {
    const { face, dodge, w, h } = this.court;
    const side = face.x < w / 2 ? 1 : -1;
    this.court.openGate(face.x + side * Math.min(dodge * 1.6, w * 0.45), Math.max(face.y, h * 0.5), 0.9);
  }

  // ——— Schermo

  private setPhase(phase: typeof this.phase): void {
    this.phase = phase;
    this.ending = 0;
    this.host.hud.dataset.phase = phase;
  }

  private setShake(left: number): void {
    const was = this.shake > 0;
    this.shake = Math.max(0, left);
    if (was !== this.shake > 0) this.host.effect('boom', this.shake > 0);
  }

  private renderStats(): void {
    this.el.lives.innerHTML = Array.from({ length: LIVES }, (_, i) =>
      `<svg viewBox="0 0 24 24" class="${i < this.lives ? 'on' : ''}">${HEART}</svg>`).join('');
    this.el.lives.setAttribute('aria-label', `${this.lives} su ${LIVES}`);
    this.el.score.textContent = String(this.score);
  }
}
