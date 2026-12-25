import { sound } from './engine/audio';
import { PointerSource } from './engine/fingers';
import { CameraError, type OnStep } from './engine/camera';
import { Dwell } from './engine/dwell';
import { FaceSource } from './engine/face-source';
import { HandSource } from './engine/hand-source';
import { Loop } from './engine/loop';
import type { GameInfo, GameMode } from './games/types';
import { applyInks, CAMERA_PROBLEMS } from './ui';

export function mountPlay(root: HTMLElement, info: GameInfo, variant: GameMode, mode: 'camera' | 'mouse'): () => void {
  root.innerHTML = `
    <main class="play" data-mode="${mode}">
      <div class="scene">
        <div class="print"><video playsinline muted></video></div>
        <canvas class="play-canvas"></canvas>
      </div>
      <div class="hud"></div>
      <p class="hint" role="status"></p>
      <div class="controls">
        <button class="btn btn-small" data-do="exit">Esci</button>
        <button class="btn btn-small" data-do="pause">Pausa</button>
        <button class="btn btn-small" data-do="sound"></button>
      </div>
      <div class="cover"></div>
    </main>`;
  const $ = <T extends HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  const play = $('.play');
  const video = $<HTMLVideoElement>('video');
  const cover = $('.cover');
  const hint = $('.hint');
  const abort = new AbortController();
  const { signal } = abort;
  let loop: Loop | null = null;
  let lastSeen = 0;
  // A fine partita si può scegliere anche col dito, senza tornare al computer.
  const dwell = new Dwell('.mc-actions .btn');
  const lost = (variant.faces ?? 1) > 1
    ? 'Non vedo le vostre facce. Mettetevi davanti alla webcam.'
    : variant.face
    ? 'Non vedo la tua faccia. Mettiti davanti alla webcam.'
    : variant.palm ? 'Non vedo le mani. Alzale aperte davanti alla webcam.'
    : 'Non vedo la mano. Alza l’indice davanti alla webcam.';

  applyInks(play, info.inks);
  const exit = () => { location.hash = '#/'; };
  const on = (sel: string, run: () => void) => $(sel).addEventListener('click', run, { signal });

  const showCover = (title: string, text: string, actions: [label: string, run: () => void][] = []) => {
    cover.hidden = false;
    cover.innerHTML = '<div><h2></h2><p></p><div class="cover-actions"></div></div>';
    cover.querySelector('h2')!.textContent = title;
    cover.querySelector('p')!.textContent = text;
    actions.forEach(([label, run], i) => {
      const b = document.createElement('button');
      b.className = i ? 'btn' : 'btn btn-main';
      b.textContent = label;
      b.addEventListener('click', run);
      cover.querySelector('.cover-actions')!.append(b);
      if (!i) b.focus();
    });
  };

  const setPaused = (paused: boolean) => {
    if (!loop || loop.paused === paused) return;
    loop.paused = paused;
    if (paused) showCover('In pausa', 'La partita ti aspetta.', [['Riprendi', () => setPaused(false)], ['Tutti i giochi', exit]]);
    else cover.hidden = true;
    lastSeen = performance.now();
  };

  const useMouse = () => { location.hash = `#/gioca/${info.id}/${info.modes[0].id}/mouse`; };

  const start = async () => {
    try {
      const onStep: OnStep = (step) => {
        if (step === 'camera') showCover('Accendo la webcam', 'Se il browser lo chiede, consenti l’uso della fotocamera.');
        else showCover(`Preparo il riconoscimento ${variant.face ? 'del volto' : variant.palm ? 'delle mani' : 'della mano'}`, 'La prima volta può volerci qualche secondo.');
      };
      const source = mode === 'mouse' ? new PointerSource(play)
        : variant.face ? await FaceSource.start(video, variant.faces ?? 1, signal, onStep)
        : await HandSource.start(video, variant.hands, signal, onStep, variant.palm);
      await document.fonts.load('40px Shrikhand');
      if (signal.aborted) return source.destroy();
      const game = variant.create({
        hud: $('.hud'),
        effect: (name, active) => play.classList.toggle(`fx-${name}`, active),
        mouse: mode === 'mouse',
        exit,
      });
      lastSeen = performance.now();
      cover.hidden = true;
      loop = new Loop($<HTMLCanvasElement>('.play-canvas'), game, (now, src) => {
        if (mode === 'mouse') return;
        if (src?.fingers.length) lastSeen = now;
        if (!variant.face && !loop?.paused) dwell.update(now, src?.fingers.map((f) => f.tip) ?? []);
        const text = now - lastSeen > 2200 && !loop?.paused ? lost : '';
        if (hint.textContent !== text) hint.textContent = text;
      });
      loop.source = source;
    } catch (err) {
      if (signal.aborted) return;
      console.error(err);
      const [title, help] = CAMERA_PROBLEMS[err instanceof CameraError ? err.problem : 'busy'];
      showCover(title, help, [['Riprova', () => void start()], ['Usa il mouse', useMouse]]);
    }
  };

  const soundLabel = () => { $('[data-do=sound]').textContent = sound.muted ? 'Attiva suono' : 'Togli suono'; };
  soundLabel();
  on('[data-do=exit]', exit);
  on('[data-do=pause]', () => setPaused(true));
  on('[data-do=sound]', () => { sound.toggle(); soundLabel(); });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' || e.key.toLowerCase() === 'p') setPaused(!loop?.paused);
  }, { signal });
  document.addEventListener('visibilitychange', () => document.hidden && setPaused(true), { signal });

  void start();
  return () => {
    abort.abort();
    loop?.destroy();
  };
}
