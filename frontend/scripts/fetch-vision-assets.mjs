// Copies MediaPipe's ES-module WASM runtime into public/ and downloads the hand model once,
// so the vision worker loads everything from our own origin (no third-party CDN at runtime).
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'

const wasmSrc = 'node_modules/@mediapipe/tasks-vision/wasm'
const wasmDst = 'public/mediapipe'
const model = 'public/models/hand_landmarker.task'
const modelUrl =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'

mkdirSync(wasmDst, { recursive: true })
for (const f of ['vision_wasm_module_internal.js', 'vision_wasm_module_internal.wasm']) {
  copyFileSync(`${wasmSrc}/${f}`, `${wasmDst}/${f}`)
}

if (!existsSync(model)) {
  mkdirSync('public/models', { recursive: true })
  try {
    const res = await fetch(modelUrl)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    writeFileSync(model, Buffer.from(await res.arrayBuffer()))
    console.log(`vision assets: downloaded ${model}`)
  } catch (err) {
    // Don't fail `npm install` offline; the studio falls back to the receptive quiz without a model.
    console.warn(`vision assets: could not download hand model (${err.message}); rerun "npm run postinstall"`)
  }
}
