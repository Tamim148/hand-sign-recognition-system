/// <reference lib="webworker" />
// 100% on-device vision: frames arrive as transferred ImageBitmaps, only landmarks + coaching leave.
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision'
import type { GeometricRules } from '../api'
import { evaluateSign, type Evaluation, type Hand, type Point } from '../coach/engine'

export type Backend = 'webgl' | 'wasm'
export type ToWorker =
  | { type: 'config'; rules: GeometricRules; leftHanded: boolean }
  | { type: 'frame'; bitmap: ImageBitmap; t: number }
export type FromWorker =
  | { type: 'ready'; backend: Backend }
  | { type: 'error'; message: string; /** false: only this frame failed */ fatal: boolean }
  | { type: 'result'; points: Point[][]; evaluation: Evaluation | null; ms: number }

/** Seam for a learned classifier (@litertjs/core .tflite) next to the geometric rules. */
export interface SignClassifierAdapter {
  classify(hands: Hand[]): { signId: string; confidence: number } | null
}
// shortcut: no classifier is loaded because the seeded model manifests still carry placeholder
// checksums/URLs; load one here once a real bundle ships with a verified sha256.

const post = (msg: FromWorker) => self.postMessage(msg)

let landmarker: HandLandmarker | null = null
let rules: GeometricRules | null = null
let leftHanded = false

const ready = (async () => {
  const origin = self.location.origin
  const fileset = await FilesetResolver.forVisionTasks(`${origin}/mediapipe`, true)
  let lastError: unknown
  for (const delegate of ['GPU', 'CPU'] as const) {
    try {
      landmarker = await HandLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: `${origin}/models/hand_landmarker.task`, delegate },
        runningMode: 'VIDEO',
        numHands: 2,
      })
      post({ type: 'ready', backend: delegate === 'GPU' ? 'webgl' : 'wasm' })
      return
    } catch (err) {
      lastError = err // GPU (WebGL2) unavailable: fall back to the WASM CPU path
    }
  }
  post({ type: 'error', message: String(lastError), fatal: true })
})().catch((err) => post({ type: 'error', message: String(err), fatal: true }))

self.onmessage = async (e: MessageEvent<ToWorker>) => {
  const msg = e.data
  if (msg.type === 'config') {
    rules = msg.rules
    leftHanded = msg.leftHanded
    return
  }
  try {
    await ready
    if (!landmarker) return
    const start = performance.now()
    const r = landmarker.detectForVideo(msg.bitmap, msg.t)
    // World landmarks are metric and isotropic, so angles are not skewed by the frame's aspect ratio.
    const hands: Hand[] = r.worldLandmarks.map((points, i) => ({
      handedness: r.handedness[i]?.[0]?.categoryName === 'Left' ? 'Left' : 'Right',
      points,
    }))
    post({
      type: 'result',
      points: r.landmarks.map((hand) => hand.map(({ x, y, z }) => ({ x, y, z }))),
      evaluation: rules ? evaluateSign(hands, rules, leftHanded) : null,
      ms: performance.now() - start,
    })
  } catch (err) {
    post({ type: 'error', message: String(err), fatal: false })
  } finally {
    msg.bitmap.close() // free GPU/CPU memory every frame, even on failure
  }
}
