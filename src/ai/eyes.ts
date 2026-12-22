import type { EyeTracker } from '../contracts';
import type { FaceLandmarker } from '@mediapipe/tasks-vision';
import { createLidCalibrator, rollFrom, unlink } from './eyeMath';

/** Google's own hosting for the 3.7 MB face model. The WASM comes from our own build (see loadLandmarker). */
export const FACE_MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const PERIOD = 50, LOST_AFTER = 400;
/** Outer eye corners. In the raw camera image, 33 is the player's right eye and 263 their left. */
const RIGHT_CORNER = 33, LEFT_CORNER = 263;

let landmarker: Promise<FaceLandmarker> | null = null;
function loadLandmarker(): Promise<FaceLandmarker> {
  return (landmarker ??= (async () => {
    // Vite copies these two files from node_modules into the build. They are fetched only when the camera is on.
    const [{ FaceLandmarker }, loader, binary] = await Promise.all([
      import('@mediapipe/tasks-vision'),
      import('@mediapipe/tasks-vision/wasm/vision_wasm_internal.js?url'),
      import('@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm?url'),
    ]);
    const files = { wasmLoaderPath: loader.default, wasmBinaryPath: binary.default };
    const make = (delegate: 'GPU' | 'CPU') => FaceLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: FACE_MODEL_URL, delegate },
      runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true,
    });
    return make('GPU').catch(() => make('CPU'));
  })().catch((e) => { landmarker = null; throw e; }));
}

/** Webcam eyelids. All on-device: frames go from the camera to WASM and are never stored or sent. */
export function createEyeTracker(): EyeTracker {
  let stream: MediaStream | null = null, video: HTMLVideoElement | null = null;
  let timer = 0, session = 0, lastFrame = -1, lastFace = -Infinity, wait = PERIOD;
  let left = createLidCalibrator(), right = createLidCalibrator();
  let state: { lidL: number; lidR: number; roll: number } | null = null;

  function stop() {
    session++;
    clearTimeout(timer);
    stream?.getTracks().forEach((t) => t.stop());
    if (video) video.srcObject = null;
    stream = null; video = null; state = null; lastFace = -Infinity;
  }

  function look(model: FaceLandmarker, v: HTMLVideoElement) {
    if (v.readyState < 2 || v.currentTime === lastFrame) return;
    lastFrame = v.currentTime;
    const now = performance.now();
    const r = model.detectForVideo(v, now);
    const cost = performance.now() - now;
    // Slow machine: look less often instead of stealing the game's frames.
    wait = cost > 25 ? 120 : cost > 12 ? 80 : PERIOD;
    const shapes = r.faceBlendshapes[0]?.categories, face = r.faceLandmarks[0];
    if (!shapes || !face) return;
    const score = (name: string) => shapes.find((c) => c.categoryName === name)?.score ?? 0;
    // Blendshape sides are the subject's own, and the camera image is not mirrored: Left is the player's left.
    const [l, rr] = unlink(score('eyeBlinkLeft'), score('eyeBlinkRight'));
    const a = face[RIGHT_CORNER]!, b = face[LEFT_CORNER]!;
    const next = {
      lidL: left.push(l, now / 1000), lidR: right.push(rr, now / 1000),
      roll: rollFrom(r.facialTransformationMatrixes[0]?.data ?? null, (b.x - a.x) * v.videoWidth, (b.y - a.y) * v.videoHeight),
    };
    const mix = (from: number, to: number, k: number) => from + (to - from) * k;
    state = state && now - lastFace < LOST_AFTER
      ? { lidL: mix(state.lidL, next.lidL, 0.55), lidR: mix(state.lidR, next.lidR, 0.55), roll: mix(state.roll, next.roll, 0.35) } : next;
    lastFace = now;
  }

  return {
    async start() {
      stop();
      const mine = session;
      if (!globalThis.navigator?.mediaDevices?.getUserMedia) return false;
      try {
        const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } } });
        if (mine !== session) { s.getTracks().forEach((t) => t.stop()); return false; }
        stream = s;
        const v = document.createElement('video');
        v.muted = true; v.playsInline = true; v.srcObject = s;
        video = v;
        const [model] = await Promise.all([loadLandmarker(), v.play()]);
        if (mine !== session) return false;
        s.getVideoTracks()[0]?.addEventListener('ended', () => { if (mine === session) stop(); });
        left = createLidCalibrator(); right = createLidCalibrator(); lastFrame = -1; wait = PERIOD;
        const tick = () => {
          if (mine !== session) return;
          try { look(model, v); } catch { /* skip the frame */ }
          timer = window.setTimeout(tick, wait);
        };
        tick();
        return true;
      } catch {
        if (mine === session) stop();
        return false;
      }
    },
    stop,
    read: () => (state && performance.now() - lastFace < LOST_AFTER ? { ...state } : null),
  };
}
