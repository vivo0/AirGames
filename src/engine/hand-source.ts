import type { HandLandmarker } from '@mediapipe/tasks-vision';
import { Camera, CameraError, type OnStep } from './camera';
import { Finger, type FingerSource } from './fingers';
import { OneEuro } from './one-euro';

const WRIST = 0;
const INDEX_KNUCKLE = 5;
const INDEX_TIP = 8;
const MIDDLE_KNUCKLE = 9;
const PINKY_KNUCKLE = 17;
/** Oltre questo buco la mano è considerata uscita: il tratto non viene collegato. */
const LOST_MS = 160;

let modelPromise: Promise<HandLandmarker> | null = null;

/** Il modello pesa ~20 MB con il runtime: si carica una volta e si riusa tra le partite. */
function loadModel(): Promise<HandLandmarker> {
  modelPromise ??= createModel().catch((err) => {
    modelPromise = null;
    throw new CameraError('model', err);
  });
  return modelPromise;
}

async function createModel(): Promise<HandLandmarker> {
  const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision');
  const base = import.meta.env.BASE_URL;
  const files = await FilesetResolver.forVisionTasks(`${base}mediapipe`);
  const create = (delegate: 'GPU' | 'CPU') =>
    HandLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: `${base}models/hand_landmarker.task`, delegate },
      runningMode: 'VIDEO',
      numHands: 2,
      minHandDetectionConfidence: 0.5,
      minHandPresenceConfidence: 0.4,
      // Basso apposta: durante un taglio veloce la mano è mossa.
      minTrackingConfidence: 0.3,
    });
  try {
    return await create('GPU');
  } catch {
    return create('CPU');
  }
}

/** Il punto della mano che si segue; `r` è 0 se è il polpastrello. */
interface Tip {
  x: number;
  y: number;
  r: number;
}

interface Track {
  finger: Finger;
  fx: OneEuro;
  fy: OneEuro;
  fr: OneEuro;
}

export class HandSource implements FingerSource {
  fingers: Finger[] = [];
  private tracks: Track[] = [];
  private nextId = 1;

  private constructor(private camera: Camera, private model: HandLandmarker, private palm: boolean) {}

  /** Con `palm` si segue la mano aperta invece della punta dell'indice. */
  static async start(video: HTMLVideoElement, hands: number, signal: AbortSignal, onStep: OnStep, palm = false): Promise<HandSource> {
    const loading = loadModel().then(async (model) => {
      await model.setOptions({ numHands: hands });
      return model;
    });
    const { camera, model } = await Camera.start(video, loading, signal, onStep);
    return new HandSource(camera, model, palm);
  }

  poll(now: number): void {
    this.camera.onFrame(now, (video, stamp) => {
      const { landmarks } = this.model.detectForVideo(video, stamp);
      this.assign(landmarks.map((hand) => this.locate(hand)), now);
    });
    for (const { finger } of this.tracks) finger.prune(now);
    this.tracks = this.tracks.filter(({ finger }) => now - finger.lastSeen < LOST_MS);
    this.fingers = this.tracks.map((t) => t.finger);
  }

  private locate(hand: { x: number; y: number }[]): Tip {
    const at = (i: number) => this.camera.toStage(hand[i]!);
    if (!this.palm) return { ...at(INDEX_TIP), r: 0 };
    // Le nocche stanno a metà della mano aperta e si muovono poco se le dita si piegano.
    const center = at(MIDDLE_KNUCKLE);
    const wrist = at(WRIST);
    const [a, b] = [at(INDEX_KNUCKLE), at(PINKY_KNUCKLE)];
    // Con la mano inclinata una delle due misure si accorcia: vale la più lunga.
    const r = Math.max(Math.hypot(center.x - wrist.x, center.y - wrist.y), Math.hypot(a.x - b.x, a.y - b.y) * 1.4);
    return { ...center, r };
  }

  /** Abbina ogni dito rilevato alla scia più vicina, così due mani non si scambiano. */
  private assign(tips: Tip[], now: number): void {
    const size = this.camera.height;
    const pairs = tips
      .flatMap((tip) => this.tracks.map((track) => ({
        tip,
        track,
        d: Math.hypot(tip.x - track.finger.tip.x, tip.y - track.finger.tip.y),
      })))
      .sort((a, b) => a.d - b.d);
    const usedTips = new Set<object>();
    const usedTracks = new Set<Track>();
    for (const { tip, track, d } of pairs) {
      if (usedTips.has(tip) || usedTracks.has(track) || d > size * 0.75) continue;
      usedTips.add(tip);
      usedTracks.add(track);
      this.feed(track, tip, now, size);
    }
    for (const tip of tips) {
      if (usedTips.has(tip)) continue;
      const track = { finger: new Finger(this.nextId++), fx: new OneEuro(), fy: new OneEuro(), fr: new OneEuro(1, 4) };
      this.tracks.push(track);
      this.feed(track, tip, now, size);
    }
  }

  private feed(track: Track, tip: Tip, now: number, size: number): void {
    const dt = (now - track.finger.lastSeen) / 1000;
    track.finger.push(track.fx.next(tip.x / size, dt) * size, track.fy.next(tip.y / size, dt) * size, now);
    if (tip.r) track.finger.radius = track.fr.next(tip.r / size, dt) * size;
  }

  destroy(): void {
    this.camera.stop();
  }
}
