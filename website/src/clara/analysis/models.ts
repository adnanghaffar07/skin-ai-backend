import { loadAndCompile, loadLiteRt, Tensor, type CompiledModel } from '@litertjs/core';
import { devLog } from '../utils/devLog';

/**
 * Web version of the app's model loader. The same two MediaPipe models the app bundles (Apache-2.0): BlazeFace
 * short-range finds the face, the landmark model places 478 points on it. They run in the browser with LiteRT.js
 * (WebAssembly), so the photo never leaves the person's device for this step, as in the app.
 *
 * `run` keeps the app's interface (react-native-fast-tflite): a list of input buffers in, a list of output buffers out,
 * so analyzeFace.ts is unchanged.
 */
const DETECTOR_URL = '/models/face_detector.tflite';
const LANDMARKS_URL = '/models/face_landmarks.tflite';
const WASM_DIR = '/litert-wasm/';

export type FaceModel = { run(inputs: ArrayBuffer[]): Promise<ArrayBuffer[]> };

function wrap(model: CompiledModel, shape: number[]): FaceModel {
  // public/models/face_landmarks.tflite has its batch size fixed to 1 (the app's copy declares -1, which LiteRT.js
  // cannot run). Re-apply that if the model file is replaced with a new copy from the app.
  return {
    async run(inputs) {
      const tensor = new Tensor(new Float32Array(inputs[0]), shape);
      try {
        const results = await model.run([tensor]);
        const out: ArrayBuffer[] = [];
        for (const result of results) {
          const onCpu = await result.moveTo('wasm');
          const array = onCpu.toTypedArray() as Float32Array;
          out.push(array.slice().buffer as ArrayBuffer);
          onCpu.delete();
        }
        return out;
      } finally {
        tensor.delete();
      }
    },
  };
}

let runtime: Promise<unknown> | null = null;

/**
 * The LiteRT runtime writes its start-up log ("INFO: [environment.cc:36] ...") to the error console, so a working page
 * shows a list of "errors". Only those exact log lines are moved to the debug console; every other error stays.
 */
function quietRuntimeLog() {
  const error = console.error.bind(console);
  const runtimeLine = /^(INFO|WARNING): (\[[\w.]+:\d+\]|Created TensorFlow Lite)/;
  console.error = (...args: unknown[]) => (typeof args[0] === 'string' && runtimeLine.test(args[0]) ? console.debug(...args) : error(...args));
}
let loaded: Promise<{ detector: FaceModel; landmarks: FaceModel }> | null = null;

/** Loads both models once (they stay in memory afterwards). CPU (WebAssembly) only: small models, works in every browser. */
export function loadFaceModels() {
  if (!loaded) {
    if (!runtime) {
      quietRuntimeLog();
      runtime = loadLiteRt(WASM_DIR);
    }
    loaded = runtime
      .then(() => Promise.all([loadAndCompile(DETECTOR_URL, { accelerator: 'wasm' }), loadAndCompile(LANDMARKS_URL, { accelerator: 'wasm' })]))
      .then(([detector, landmarks]) => {
        devLog('[analysis] models loaded');
        return { detector: wrap(detector, [1, 128, 128, 3]), landmarks: wrap(landmarks, [1, 256, 256, 3]) };
      });
    // A failed model download may be tried again; the runtime itself can only be loaded once per page.
    loaded.catch(() => {
      loaded = null;
    });
  }
  return loaded;
}
