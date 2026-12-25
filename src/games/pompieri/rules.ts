import type { Finger } from '../../engine/fingers';
import { sound } from '../../engine/audio';
import type { Game, GameHost } from '../types';
import { YELLOW, type Jumper } from './figures';
import { Street } from './street';

const LIVES = 3;
const SHAKE = 0.45;
const BEST_KEY = 'airgames:pompieri:record';
const HEART = '<path d="M12 21C5 15.5 2 12 2 8a5.2 5.2 0 0 1 10-2 5.2 5.2 0 0 1 10 2c0 4-3 7.5-10 13z"/>';
const POINTS: Record<Jumper, number> = { signore: 1, nonna: 1, gatto: 2 };
const CHEERS: Record<Jumper, string> = { signore: 'Salvo! +1', nonna: 'Salva! +1', gatto: 'Micio! +2' };

const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** Una partita sola, senza fine e tutti dalla stessa parte: si salta sempre più spesso, finché ci sono vite. */
export class Pompieri implements Game {
  private street: Street;
  private phase: 'ready' | 'playing' | 'over' = 'ready';
  private best = Number(localStorage.getItem(BEST_KEY)) || 0;
  private lives = LIVES;
  private score = 0;
  private time = 0;
  /** Secondi al prossimo che si affaccia e al prossimo pianoforte */
  private nextJump = 0;
  private nextPiano = 0;
  private jumps = 0;
  private pianos = 0;
  /** Attimo tra l'ultimo errore e il risultato, poi tra il risultato e i pulsanti */
  private ending = 0;
  private shake = 0;
  private started = false;
  private el: Record<'lives' | 'score' | 'panel' | 'state', HTMLElement>;

  constructor(private host: GameHost) {
    this.street = new Street(host.mouse);
    host.hud.innerHTML = `
      <div class="mc-bar">
        <p class="mc-stat pm-stat"><span>Vite</span><strong class="pm-lives" role="img"></strong></p>
        <p class="mc-stat mc-score pm-stat"><span>Punti</span><strong class="pm-score"></strong></p>
      </div>
      <p class="pm-state" role="status"></p>
      <div class="mc-panel pm-panel" aria-live="polite"></div>`;
    const $ = (sel: string) => host.hud.querySelector<HTMLElement>(sel)!;
    this.el = { lives: $('.pm-lives'), score: $('.pm-score'), panel: $('.pm-panel'), state: $('.pm-state') };
    this.street.onSaved = (kind, x, y) => this.onSaved(kind, x, y);
    this.street.onFall = () => this.loseLife();
    this.street.onPiano = (hit, x) => this.onPiano(hit, x);
    this.street.onStart = () => this.begin();
  }

  resize(w: number, h: number): void {
    this.street.resize(w, h);
    if (this.started) return;
    this.started = true;
    this.restart();
  }

  destroy(): void {
    this.setShake(0);
    this.host.hud.replaceChildren();
  }

  draw(ctx: CanvasRenderingContext2D): void {
    this.street.draw(ctx);
  }

  restart(): void {
    this.setPhase('ready');
    this.setShake(0);
    this.street.clear();
    this.street.openGates();
    const { mouse } = this.host;
    this.el.panel.innerHTML = `
      <h2>Reggete il telo</h2>
      <p>${mouse
        ? 'Chi salta va fatto rimbalzare fino all’ambulanza. Il telo segue il cursore: spostandolo mentre lo tocca lo spingi più in là.'
        : 'Una mano a testa. Fate rimbalzare chi salta fino all’ambulanza: lontani il telo è teso e si vola alto, vicini si affloscia.'}</p>
      <p>I pianoforti invece lasciateli cadere.</p>
      <p><b>${mouse ? 'Porta il telo nel cerchio per iniziare' : 'Mettete una mano aperta in ogni cerchio per iniziare'}</b></p>`;
  }

  private begin(): void {
    this.setPhase('playing');
    this.lives = LIVES;
    this.score = this.time = this.jumps = this.pianos = 0;
    this.nextJump = 0.6;
    this.nextPiano = 15;
    this.street.clear();
    this.el.panel.replaceChildren();
    this.renderStats();
    // La sirena
    [587, 440, 587, 440].forEach((f, i) => sound.tone(f, f, 0.2, 0.12, i * 0.2, 'triangle'));
  }

  update(dt: number, fingers: readonly Finger[]): void {
    if (this.shake > 0) this.setShake(this.shake - dt);
    this.street.update(dt, fingers);
    // Se non si vede nessuna mano lo dice già il palco.
    const text = this.phase === 'playing' && this.street.lost === 1 ? 'Non vedo una mano. Tenetela aperta davanti alla webcam.' : '';
    if (this.el.state.textContent !== text) this.el.state.textContent = text;
    if (this.ending > 0) {
      this.ending -= dt;
      if (this.ending <= 0) this.phase === 'playing' ? this.finish() : this.offerRematch();
    } else if (this.phase === 'playing') this.play(dt);
  }

  private play(dt: number): void {
    const { street } = this;
    if (street.frozen) return;
    this.time += dt;
    const level = Math.min(1, this.time / 110);
    street.rate = 1 + 0.35 * level;

    this.nextPiano -= dt;
    if (this.nextPiano <= 0 && !street.pianoComing) {
      street.dropPiano();
      if (this.pianos++ < 2) street.note('Pianoforte! Via il telo!', undefined, 0.42, 1.3, YELLOW);
      this.nextPiano = mix(11, 6, level) * (0.85 + Math.random() * 0.3);
    }

    this.nextJump -= dt;
    const most = Math.min(4, 1 + Math.floor((this.time + 6) / 20));
    // Con la strada vuota non si fa aspettare.
    if (street.crowd === 0) this.nextJump = Math.min(this.nextJump, 0.6);
    if (this.nextJump > 0 || street.crowd >= most) return;
    if (!street.call(this.pick())) {
      this.nextJump = 0.15;
      return;
    }
    this.jumps++;
    this.nextJump = mix(4.4, 1.8, level) * (0.85 + Math.random() * 0.3);
  }

  /** Il primo è facile, poi si mescolano. */
  private pick(): Jumper {
    if (this.jumps === 0) return 'signore';
    const k = Math.random();
    return k < 0.3 ? 'gatto' : k < 0.58 ? 'nonna' : 'signore';
  }

  private onSaved(kind: Jumper, x: number, y: number): void {
    if (this.phase !== 'playing' || this.ending > 0) return;
    this.street.note(CHEERS[kind], x, y, 0.9, YELLOW);
    this.addPoints(POINTS[kind]);
  }

  private onPiano(hit: boolean, x: number): void {
    if (this.phase !== 'playing' || this.ending > 0) return;
    if (hit) {
      this.street.note('Telo bucato!', x, 0.42, 1.2);
      this.loseLife();
      return;
    }
    this.street.note('Schivato! +1', x, 0.78, 0.9, YELLOW);
    this.addPoints(1);
  }

  private addPoints(points: number): void {
    const before = this.score;
    this.score += points;
    this.el.score.textContent = String(this.score);
    if (Math.floor(before / 10) === Math.floor(this.score / 10)) return;
    [659, 784, 1047].forEach((f, i) => sound.tone(f, f, 0.16, 0.14, 0.2 + i * 0.07, 'triangle'));
    this.street.note(`${Math.floor(this.score / 10) * 10} punti!`, undefined, 0.24, 1.5, YELLOW);
  }

  private loseLife(): void {
    if (this.phase !== 'playing' || this.ending > 0) return;
    this.lives--;
    this.setShake(SHAKE);
    this.renderStats();
    if (this.lives <= 0) this.ending = 1.3;
  }

  private finish(): void {
    const { score } = this;
    const record = score > this.best;
    if (record) localStorage.setItem(BEST_KEY, String((this.best = score)));
    this.setPhase('over');
    this.street.clear();
    this.ending = 0.9;
    this.el.panel.innerHTML = `
      <h2>${score} ${score === 1 ? 'punto' : 'punti'}</h2>
      <p>${record ? 'È il vostro nuovo record.' : this.best ? `Il vostro record è ${this.best}.` : 'La prossima va meglio.'}</p>`;
    sound.tone(392, 392, 0.2, 0.2, 0, 'triangle');
    sound.tone(262, 262, 0.45, 0.2, 0.18, 'triangle');
  }

  /** I pulsanti arrivano dopo un attimo: le mani sono ancora in aria e ne premerebbero uno per sbaglio. */
  private offerRematch(): void {
    this.el.panel.insertAdjacentHTML('beforeend', `
      <div class="mc-actions"><button class="btn btn-main">Rigioca</button><button class="btn">Tutti i giochi</button></div>`);
    const [again, exit] = this.el.panel.querySelectorAll('button');
    again!.addEventListener('click', () => this.begin());
    exit!.addEventListener('click', () => this.host.exit());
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
