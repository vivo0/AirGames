export type CameraProblem = 'denied' | 'missing' | 'busy' | 'insecure' | 'model';

export class CameraError extends Error {
  constructor(readonly problem: CameraProblem, cause?: unknown) {
    super(problem, { cause });
  }
}

export type OnStep = (step: 'camera' | 'model') => void;

async function openCamera(): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) throw new CameraError('insecure');
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: 'user',
        width: { ideal: 1280 },
        height: { ideal: 720 },
        frameRate: { ideal: 60 },
      },
    });
  } catch (err) {
    const name = err instanceof DOMException ? err.name : '';
    if (name === 'NotAllowedError' || name === 'SecurityError') throw new CameraError('denied', err);
    if (name === 'NotFoundError' || name === 'OverconstrainedError') throw new CameraError('missing', err);
    throw new CameraError('busy', err);
  }
}

/** La webcam accesa dentro un <video>, con quello che serve a chi ci cerca mani o volti. */
export class Camera {
  private lastVideoTime = -1;
  private lastStamp = 0;

  private constructor(private video: HTMLVideoElement, private stream: MediaStream) {}

  /** Accende la webcam mentre il modello si carica, e aspetta tutti e due. */
  static async start<Model>(
    video: HTMLVideoElement,
    model: Promise<Model>,
    signal: AbortSignal,
    onStep: OnStep,
  ): Promise<{ camera: Camera; model: Model }> {
    onStep('camera');
    model.catch(() => {}); // l'errore viene riletto dall'await qui sotto
    const camera = new Camera(video, await openCamera());
    try {
      signal.throwIfAborted();
      video.srcObject = camera.stream;
      await video.play();
      onStep('model');
      const ready = await model;
      signal.throwIfAborted();
      return { camera, model: ready };
    } catch (err) {
      camera.stop();
      throw err;
    }
  }

  /** Altezza del palco in px CSS */
  get height(): number {
    return this.video.clientHeight || 1;
  }

  /** Passa il fotogramma a `detect` solo se è nuovo; l'istante cresce sempre, come vuole MediaPipe. */
  onFrame(now: number, detect: (video: HTMLVideoElement, stamp: number) => void): void {
    if (this.video.readyState < 2 || this.video.currentTime === this.lastVideoTime) return;
    this.lastVideoTime = this.video.currentTime;
    this.lastStamp = Math.max(this.lastStamp + 1, now);
    detect(this.video, this.lastStamp);
  }

  /** Dal fotogramma (0-1) al palco: il video è specchiato e ritagliato come object-fit: cover. */
  toStage(p: { x: number; y: number }): { x: number; y: number } {
    const { videoWidth: vw, videoHeight: vh, clientWidth: w, clientHeight: h } = this.video;
    const scale = this.scale;
    return {
      x: (w - vw * scale) / 2 + (1 - p.x) * vw * scale,
      y: (h - vh * scale) / 2 + p.y * vh * scale,
    };
  }

  /** Px di palco per ogni px del video */
  get scale(): number {
    const { videoWidth: vw, videoHeight: vh, clientWidth: w, clientHeight: h } = this.video;
    return Math.max(w / vw, h / vh);
  }

  stop(): void {
    this.stream.getTracks().forEach((t) => t.stop());
    this.video.srcObject = null;
  }
}
