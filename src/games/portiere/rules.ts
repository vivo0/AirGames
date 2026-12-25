import type { Finger } from '../../engine/fingers';
import { sound } from '../../engine/audio';
import type { Game, GameHost } from '../types';
import { YELLOW } from './figures';
import { Pitch } from './pitch';
import { nextAttack, reboundShot, type AttackKind, type Shot } from './shots';

const GOALS = 3;
const SHAKE = 0.45;
const BEST_KEY = 'airgames:portiere:record';
/** Le prime volte un attacco nuovo si presenta. */
const NAMES: Record<Exclude<AttackKind, 'single'> | 'rebound', string> = {
  double: 'Uno per mano!',
  bomb: 'Bomba! Due mani!',
  rebound: 'Ribattuta!',
};

/** Una partita sola, senza fine: tiri sempre più difficili finché non entrano tre gol. */
export class Portiere implements Game {
  private pitch = new Pitch();
  private phase: 'ready' | 'playing' | 'over' = 'ready';
  private best = Number(localStorage.getItem(BEST_KEY)) || 0;
  private goals = 0;
  private score = 0;
  private time = 0;
  private rest = 0;
  private told: Partial<Record<keyof typeof NAMES, number>> = {};
  /** Attimo tra il terzo gol e il risultato, poi tra il risultato e i pulsanti */
  private ending = 0;
  private shake = 0;
  private introFor: boolean | null = null;
  private el: Record<'goals' | 'score' | 'panel', HTMLElement>;

  constructor(private host: GameHost) {
    host.hud.innerHTML = `
      <div class="mc-bar">
        <p class="mc-stat gk-stat"><span>Gol subiti</span><strong class="gk-goals" role="img"></strong></p>
        <p class="mc-stat mc-score gk-stat"><span>Punti</span><strong class="gk-score"></strong></p>
      </div>
      <div class="mc-panel gk-panel" aria-live="polite"></div>`;
    const $ = (sel: string) => host.hud.querySelector<HTMLElement>(sel)!;
    this.el = { goals: $('.gk-goals'), score: $('.gk-score'), panel: $('.gk-panel') };
    this.pitch.onSave = (caught, shot) => this.onSave(caught, shot);
    this.pitch.onGoal = () => this.onGoal();
    this.pitch.onStart = () => this.begin();
  }

  resize(w: number, h: number): void {
    const first = this.pitch.w === 1;
    this.pitch.resize(w, h);
    if (first) this.restart();
  }

  destroy(): void {
    this.setShake(0);
    this.host.hud.replaceChildren();
  }

  draw(ctx: CanvasRenderingContext2D): void {
    this.pitch.draw(ctx);
  }

  restart(): void {
    this.setPhase('ready');
    this.setShake(0);
    this.pitch.clear();
    this.pitch.openGate();
    this.introFor = null;
    this.renderIntro();
  }

  private begin(): void {
    this.setPhase('playing');
    this.goals = this.score = this.time = 0;
    this.told = {};
    this.rest = 0.8;
    this.pitch.clear();
    this.el.panel.replaceChildren();
    this.renderStats();
    // Il fischio dell'arbitro
    sound.tone(2100, 2200, 0.16, 0.12, 0, 'triangle');
    sound.tone(2100, 2250, 0.32, 0.12, 0.2, 'triangle');
  }

  update(dt: number, fingers: readonly Finger[]): void {
    if (this.shake > 0) this.setShake(this.shake - dt);
    this.pitch.update(dt, fingers);
    if (this.phase === 'ready') this.renderIntro();
    if (this.ending > 0) {
      this.ending -= dt;
      if (this.ending <= 0) this.phase === 'playing' ? this.finish() : this.offerRematch();
    } else if (this.phase === 'playing') this.play(dt);
  }

  private play(dt: number): void {
    const { pitch } = this;
    // Senza mani in vista i tiri aspettano.
    if (pitch.missing > 0.4) return;
    this.time += dt;
    if (pitch.busy || (this.rest -= dt) > 0) return;
    const { kind, shots, rest } = nextAttack(this.time, pitch.missingPair < 0.5);
    pitch.attack(shots);
    this.rest = rest;
    if (kind !== 'single') this.tell(kind);
  }

  private tell(what: keyof typeof NAMES): void {
    const times = (this.told[what] = (this.told[what] ?? 0) + 1);
    if (times <= 3) this.pitch.note(NAMES[what], undefined, undefined, 1.6, YELLOW);
  }

  private onSave(caught: boolean, shot: Shot): Shot | null {
    if (this.phase !== 'playing' || this.ending > 0) return null;
    const { pitch } = this;
    const before = this.score;
    this.score += caught ? 2 : 1;
    this.el.score.textContent = String(this.score);
    pitch.noteAt(caught ? 'Presa! +2' : 'Respinta +1', shot, caught ? YELLOW : '#fff');
    if (Math.floor(before / 10) < Math.floor(this.score / 10)) {
      [659, 784, 1047].forEach((f, i) => sound.tone(f, f, 0.16, 0.14, i * 0.07, 'triangle'));
      sound.hiss(600, 900, 0.9, 0.25, 0.6);
    }
    // Una ribattuta sola per volta, e mai mentre arriva dell'altro.
    if (caught || shot.rebound || shot.heavy || this.time < 6 || pitch.flying > 0 || Math.random() > 0.45) return null;
    this.tell('rebound');
    return reboundShot(this.time);
  }

  private onGoal(): void {
    if (this.phase !== 'playing' || this.ending > 0) return;
    this.goals++;
    this.rest = 1.1;
    this.setShake(SHAKE);
    this.renderStats();
    if (this.goals >= GOALS) this.ending = 1.2;
  }

  private finish(): void {
    const { score } = this;
    const record = score > this.best;
    if (record) localStorage.setItem(BEST_KEY, String((this.best = score)));
    this.setPhase('over');
    this.pitch.clear();
    this.ending = 0.9;
    this.el.panel.innerHTML = `
      <h2>${score} ${score === 1 ? 'punto' : 'punti'}</h2>
      <p>${record ? 'È il tuo nuovo record.' : this.best ? `Il tuo record è ${this.best}.` : 'La prossima va meglio.'}</p>`;
    sound.tone(2100, 2150, 0.18, 0.12, 0, 'triangle');
    sound.tone(2100, 2150, 0.18, 0.12, 0.25, 'triangle');
    sound.tone(2100, 1900, 0.6, 0.12, 0.5, 'triangle');
  }

  /** I pulsanti arrivano dopo un attimo: le mani sono ancora in aria e ne premerebbero uno per sbaglio. */
  private offerRematch(): void {
    // La classe mc-actions li rende premibili anche tenendoci sopra una mano.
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

  private renderIntro(): void {
    const { pointer } = this.pitch;
    if (this.introFor === pointer) return;
    this.introFor = pointer;
    this.el.panel.innerHTML = `
      <h2>Para tutto</h2>
      <p>Metti ${pointer ? 'il guantone' : 'i guantoni'} dove arriva il pallone. Al centro è una presa e vale doppio. Al terzo gol hai perso.</p>
      <p><b>${pointer ? 'Porta il guantone nel cerchio per iniziare' : 'Metti le mani aperte nei due cerchi per iniziare'}</b></p>`;
  }

  private renderStats(): void {
    this.el.goals.innerHTML = Array.from({ length: GOALS }, (_, i) => `<i class="${i < this.goals ? 'on' : ''}"></i>`).join('');
    this.el.goals.setAttribute('aria-label', `${this.goals} su ${GOALS}`);
    this.el.score.textContent = String(this.score);
  }
}
