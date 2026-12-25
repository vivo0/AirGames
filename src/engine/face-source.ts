import type { BoundingBox, FaceDetector } from '@mediapipe/tasks-vision';
import { Camera, CameraError, type OnStep } from './camera';
import { Finger, type FingerSource } from './fingers';
import { OneEuro } from './one-euro';

/** Un volto mosso può sfuggire per qualche fotogramma: prima di darlo per perso si aspetta un po'. */
const LOST_MS = 300;

let modelPromise: Promise<FaceDetector> | null = null;

function loadModel(): Promise<FaceDetector> {
  modelPromise ??= createModel().catch((err) => {
    modelPromise = null;
    throw new CameraError('model', err);
  });
  return modelPromise;
}

async function createModel(): Promise<FaceDetector> {
  const { FaceDetector, FilesetResolver } = await import('@mediapipe/tasks-vision');
  const base = import.meta.env.BASE_URL;
  const files = await FilesetResolver.forVisionTasks(`${base}mediapipe`);
  const create = (delegate: 'GPU' | 'CPU') =>
    FaceDetector.createFromOptions(files, {
      baseOptions: { modelAssetPath: `${base}models/blaze_face_short_range.tflite`, delegate },
      runningMode: 'VIDEO',
      // Basso apposta: mentre si schiva il volto è mosso e inclinato.
      minDetectionConfidence: 0.4,
    });
  try {
    return await create('GPU');
  } catch {
    return create('CPU');
  }
}

/** Un volto molto più piccolo del più vicino è di chi passa dietro, non di chi gioca. */
const PASSERBY = 0.45;

interface Track {
  finger: Finger;
  filters: [OneEuro, OneEuro, OneEuro];
}

interface Face {
  x: number;
  y: number;
  r: number;
}

/** I volti di chi gioca, dati ai giochi come "dita" con un raggio. */
export class FaceSource implements FingerSource {
  fingers: Finger[] = [];
  private tracks: Track[] = [];
  private nextId = 1;

  private constructor(private camera: Camera, private model: FaceDetector, private count: number) {}

  static async start(video: HTMLVideoElement, count: number, signal: AbortSignal, onStep: OnStep): Promise<FaceSource> {
    const { camera, model } = await Camera.start(video, loadModel(), signal, onStep);
    return new FaceSource(camera, model, count);
  }

  poll(now: number): void {
    this.camera.onFrame(now, (video, stamp) => {
      const boxes = this.model.detectForVideo(video, stamp).detections.flatMap((d) => d.boundingBox ?? []);
      // Se c'è più gente gioca chi è più vicino alla webcam.
      const nearest = boxes.sort((a, b) => b.width - a.width).slice(0, this.count);
      this.assign(nearest.filter((b) => b.width > nearest[0]!.width * PASSERBY).map((b) => this.locate(b, video)), now);
    });
    for (const { finger } of this.tracks) finger.prune(now);
    this.tracks = this.tracks.filter(({ finger }) => now - finger.lastSeen < LOST_MS);
    this.fingers = this.tracks.map((t) => t.finger);
  }

  private locate(box: BoundingBox, video: HTMLVideoElement): Face {
    const center = this.camera.toStage({
      x: (box.originX + box.width / 2) / video.videoWidth,
      y: (box.originY + box.height / 2) / video.videoHeight,
    });
    return { ...center, r: (Math.max(box.width, box.height) / 2) * this.camera.scale };
  }

  /** Ogni volto va alla scia più vicina, così due persone non si scambiano. */
  private assign(faces: Face[], now: number): void {
    const pairs = faces
      .flatMap((face) => this.tracks.map((track) => ({
        face,
        track,
        d: Math.hypot(face.x - track.finger.tip.x, face.y - track.finger.tip.y),
      })))
      .sort((a, b) => a.d - b.d);
    const used = new Set<Face | Track>();
    for (const { face, track } of pairs) {
      if (used.has(face) || used.has(track)) continue;
      used.add(face).add(track);
      this.feed(track, face, now);
    }
    for (const face of faces) {
      if (used.has(face)) continue;
      const track: Track = { finger: new Finger(this.nextId++), filters: [new OneEuro(), new OneEuro(), new OneEuro(1, 4)] };
      this.tracks.push(track);
      this.feed(track, face, now);
    }
  }

  private feed({ finger, filters: [fx, fy, fr] }: Track, face: Face, now: number): void {
    const { height } = this.camera;
    const dt = (now - finger.lastSeen) / 1000;
    finger.push(fx.next(face.x / height, dt) * height, fy.next(face.y / height, dt) * height, now);
    finger.radius = fr.next(face.r / height, dt) * height;
  }

  destroy(): void {
    this.camera.stop();
  }
}
