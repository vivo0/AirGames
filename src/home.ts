import { CameraError } from './engine/camera';
import { Dwell, fingersFrom } from './engine/dwell';
import { Finger, PointerSource, type FingerSource } from './engine/fingers';
import { HandSource } from './engine/hand-source';
import { Loop } from './engine/loop';
import { games } from './games/registry';
import type { Game, GameInfo, GameMode } from './games/types';
import { applyInks, CAMERA_PROBLEMS } from './ui';

/** Lo sfondo predefinito: una fetta d'arancia. */
const SLICE = `
  <circle r="99" fill="var(--mid)" /><circle r="90" fill="var(--ink-soft)" />
  ${Array.from({ length: 9 }, (_, i) => `<path transform="rotate(${i * 40 + 12})" d="M0-20 18-74A76 76 0 0 0-18-74Z" fill="var(--mid)" stroke="var(--mid)" stroke-width="7" stroke-linejoin="round" />`).join('')}`;

/** Con che cosa si gioca: è la prima cosa che distingue un gioco dall'altro. */
const CONTROLS = {
  finger: ['Con un dito', '<path d="M9 21v-9.5V4a2 2 0 0 1 4 0v7l5 1.2a2.5 2.5 0 0 1 1.9 2.8L19 21z"/>'],
  palm: ['Con le mani', '<path d="M7 21 3.5 14a1.6 1.6 0 0 1 2.7-1.6L7.5 14V5.5a1.4 1.4 0 0 1 2.8 0V11h.6V3.7a1.4 1.4 0 0 1 2.8 0V11h.6V4.8a1.4 1.4 0 0 1 2.8 0V11.5h.6V7.5a1.4 1.4 0 0 1 2.8 0V15c0 3-1 4.5-2.2 6z"/>'],
  face: ['Con la faccia', '<path fill-rule="evenodd" d="M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19zM8.6 8a1.4 1.4 0 1 1 0 2.8 1.4 1.4 0 0 1 0-2.8zm6.8 0a1.4 1.4 0 1 1 0 2.8 1.4 1.4 0 0 1 0-2.8zM7 13.5h10a5 5 0 0 1-10 0z"/>'],
  faces: ['In due, con la faccia', '<path fill-rule="evenodd" d="M6.2 6a5.7 5.7 0 1 0 0 11.4 5.7 5.7 0 0 0 0-11.4zM4.3 9.4a1 1 0 1 1 0 2 1 1 0 0 1 0-2zm3.8 0a1 1 0 1 1 0 2 1 1 0 0 1 0-2zM3.4 12.8h5.6a2.8 2.8 0 0 1-5.6 0zM17.8 6a5.7 5.7 0 1 0 0 11.4 5.7 5.7 0 0 0 0-11.4zM15.9 9.4a1 1 0 1 1 0 2 1 1 0 0 1 0-2zm3.8 0a1 1 0 1 1 0 2 1 1 0 0 1 0-2zM15 12.8h5.6a2.8 2.8 0 0 1-5.6 0z"/>'],
} as const;

function controlOf(mode: GameMode): readonly [string, string] {
  if ((mode.faces ?? 1) > 1) return CONTROLS.faces;
  if (mode.palm && mode.hands > 2) return ['In due, con le mani', CONTROLS.palm[1]];
  return CONTROLS[mode.face ? 'face' : mode.palm ? 'palm' : 'finger'];
}

/** Restano tra una visita e l'altra alla home, finché la pagina è aperta. */
let byFinger = false;
let introDone = false;

function tileHtml(g: GameInfo): string {
  const [main, ...others] = g.modes;
  const [control, icon] = controlOf(main);
  const best = Number(localStorage.getItem(`airgames:${g.id}:record`)) || 0;
  const url = `#/gioca/${g.id}/${main.id}`;
  return `
    <article class="tile" style="--len:${g.title.length}">
      <div class="tile-scene" aria-hidden="true">
        <svg class="tile-backdrop" viewBox="-100 -100 200 200">${g.backdrop ?? SLICE}</svg>
        <div class="print"><video playsinline muted></video></div>
        <canvas></canvas>
      </div>
      <a class="tile-hit" href="${url}" tabindex="-1" aria-hidden="true"></a>
      <p class="tile-control"><svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg>${control}</p>
      <div class="tile-info">
        <h2>${g.title}</h2>
        <p>${g.pitch}${best ? ` <b>Il tuo record è ${best}.</b>` : ''}</p>
        <div class="tile-actions">
          <a class="btn btn-main" href="${url}" aria-label="Gioca a ${g.title}">Gioca</a>
          ${others.map((m) => `<a class="btn" href="#/gioca/${g.id}/${m.id}">${m.label}</a>`).join('')}
          <a class="btn" href="${url}/mouse" aria-label="Gioca a ${g.title} col mouse">Col mouse</a>
        </div>
      </div>
    </article>`;
}

/** Il dito della webcam, riportato dentro il canvas di un riquadro. */
class TileFingers implements FingerSource {
  fingers: Finger[] = [];
  constructor(private canvas: HTMLElement) {}

  take(fingers: readonly Finger[]): void {
    const box = this.canvas.getBoundingClientRect();
    this.fingers = fingersFrom(fingers, (id) => new Finger(id), -box.left, -box.top);
  }

  poll(): void {}
  destroy(): void {}
}

/** Righe da tre al massimo; quattro giochi stanno meglio due e due. */
function rowsOf(list: GameInfo[]): GameInfo[][] {
  const size = list.length === 4 ? 2 : 3;
  return Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));
}

export function mountHome(root: HTMLElement): () => void {
  const rows = rowsOf(games);
  root.innerHTML = `
    <main class="home${introDone ? '' : ' intro'}" style="--rows:${rows.length}">
      <video class="home-eye" playsinline muted aria-hidden="true"></video>
      <header class="home-top">
        <div><img class="brand" src="${import.meta.env.BASE_URL}logo.svg" width="279" height="98" alt="Zwip" /><h1>Scegli un gioco</h1></div>
        <div class="home-side">
          <button class="btn home-finger" data-dwell="1.4"></button>
          <p>Serve la webcam. Il video resta sul tuo computer.</p>
        </div>
      </header>
      ${rows.map((row) => `<div class="row" style="--cols:${row.length}">${row.map(tileHtml).join('')}</div>`).join('')}
      <p class="home-say" role="status"></p>
      <i class="home-cursor" aria-hidden="true" hidden></i>
    </main>`;
  introDone = true;

  const home = root.querySelector<HTMLElement>('.home')!;
  const eye = root.querySelector<HTMLVideoElement>('.home-eye')!;
  const toggle = root.querySelector<HTMLButtonElement>('.home-finger')!;
  const say = root.querySelector<HTMLElement>('.home-say')!;
  const cursor = root.querySelector<HTMLElement>('.home-cursor')!;
  const videos = root.querySelectorAll<HTMLVideoElement>('.tile video');
  const dwell = new Dwell('.home .btn');
  let hand: HandSource | null = null;
  let handAbort: AbortController | null = null;
  let frame = 0;
  let lastSeen = 0;

  const tiles = [...root.querySelectorAll<HTMLElement>('.tile')].map((tile, i) => {
    const info = games[i]!;
    applyInks(tile, info.inks);
    const canvas = tile.querySelector('canvas')!;
    const demo = info.createDemo({ hud: tile, effect() {}, mouse: true, exit() {} });
    const loop = new Loop(canvas, demo);
    warmUp(demo);
    loop.source = new PointerSource(canvas);
    return { canvas, loop };
  });

  // ——— Scelta col dito

  const label = (text = hand ? 'Torna al mouse' : 'Scegli col dito') => { toggle.textContent = text; };

  const setSources = (make: (canvas: HTMLCanvasElement) => FingerSource) => {
    for (const { loop, canvas } of tiles) {
      loop.source?.destroy();
      loop.source = make(canvas);
    }
  };

  const followHand = (now: number): void => {
    if (!hand) return;
    frame = requestAnimationFrame(followHand);
    hand.poll(now);
    for (const { loop } of tiles) if (loop.source instanceof TileFingers) loop.source.take(hand.fingers);
    for (const f of hand.fingers) f.fresh = [];
    const tip = hand.fingers[0]?.tip;
    cursor.hidden = !tip;
    if (tip) {
      lastSeen = now;
      cursor.style.translate = `${tip.x}px ${tip.y}px`;
    }
    cursor.style.setProperty('--dwell', String(dwell.update(now, tip ? [tip] : [])));
    const text = now - lastSeen > 2200 ? 'Non vedo la mano. Alza l’indice davanti alla webcam.' : '';
    if (say.textContent !== text) say.textContent = text;
  };

  const stopFinger = () => {
    cancelAnimationFrame(frame);
    handAbort?.abort();
    hand?.destroy();
    hand = handAbort = null;
    home.classList.remove('live');
    cursor.hidden = true;
    say.textContent = '';
    for (const v of videos) v.srcObject = null;
    label();
  };

  const startFinger = async () => {
    handAbort = new AbortController();
    const { signal } = handAbort;
    say.textContent = '';
    try {
      hand = await HandSource.start(eye, 1, signal, (step) =>
        label(step === 'camera' ? 'Accendo la webcam' : 'Cerco la mano'));
      home.classList.add('live');
      for (const v of videos) {
        v.srcObject = eye.srcObject;
        void v.play().catch(() => {});
      }
      setSources((canvas) => new TileFingers(canvas));
      lastSeen = performance.now();
      frame = requestAnimationFrame(followHand);
      label();
    } catch (err) {
      if (signal.aborted) return;
      console.error(err);
      byFinger = false;
      stopFinger();
      say.textContent = CAMERA_PROBLEMS[err instanceof CameraError ? err.problem : 'busy'].join('. ');
    }
  };

  toggle.addEventListener('click', () => {
    byFinger = !(hand || handAbort);
    if (byFinger) return void startFinger();
    stopFinger();
    setSources((canvas) => new PointerSource(canvas));
  });

  label();
  if (byFinger) void startFinger();

  return () => {
    stopFinger();
    for (const { loop } of tiles) loop.destroy();
  };
}

/** Fa avanzare la demo di un paio di secondi, così all'arrivo c'è già qualcosa in volo. */
function warmUp(demo: Game): void {
  for (let i = 0; i < 66; i++) demo.update(1 / 30, []);
}
