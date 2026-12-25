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

/** Il volto di chi gioca, dato ai giochi come un "dito" con un raggio. */
export class FaceSource implements FingerSource {
  fingers: Finger[] = [];
  private nextId = 1;
  private filters = [new OneEuro(), new OneEuro(), new OneEuro(1, 4)] as const;

  private constructor(private camera: Camera, private model: FaceDetector) {}

  static async start(video: HTMLVideoElement, signal: AbortSignal, onStep: OnStep): Promise<FaceSource> {
    const { camera, model } = await Camera.start(video, loadModel(), signal, onStep);
    return new FaceSource(camera, model);
  }

  poll(now: number): void {
    this.camera.onFrame(now, (video, stamp) => {
      const boxes = this.model.detectForVideo(video, stamp).detections.flatMap((d) => d.boundingBox ?? []);
      // Se c'è più gente gioca chi è più vicino alla webcam.
      const nearest = boxes.sort((a, b) => b.width - a.width)[0];
      if (nearest) this.feed(nearest, video, now);
    });
    for (const face of this.fingers) face.prune(now);
    this.fingers = this.fingers.filter((face) => now - face.lastSeen < LOST_MS);
  }

  private feed(box: BoundingBox, video: HTMLVideoElement, now: number): void {
    const { height, scale } = this.camera;
    const { x, y } = this.camera.toStage({
      x: (box.originX + box.width / 2) / video.videoWidth,
      y: (box.originY + box.height / 2) / video.videoHeight,
    });
    let face = this.fingers[0];
    if (!face) {
      this.fingers = [(face = new Finger(this.nextId++))];
      this.filters = [new OneEuro(), new OneEuro(), new OneEuro(1, 4)];
    }
    const dt = (now - face.lastSeen) / 1000;
    const [fx, fy, fr] = this.filters;
    face.push(fx.next(x / height, dt) * height, fy.next(y / height, dt) * height, now);
    face.radius = fr.next((Math.max(box.width, box.height) / 2) * (scale / height), dt) * height;
  }

  destroy(): void {
    this.camera.stop();
  }
}
