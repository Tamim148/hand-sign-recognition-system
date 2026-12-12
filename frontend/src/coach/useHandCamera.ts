import { useEffect, useRef, useState } from 'react'
import type { GeometricRules } from '../api'
import type { Backend, FromWorker, ToWorker } from '../workers/vision.worker'
import { FINGERS, HAND_CONNECTIONS, type Evaluation, type Finger } from './engine'

const FINGER_OF = (j: number): Finger | null => (j === 0 ? null : FINGERS[Math.floor((j - 1) / 4)])
const MAX_FRAME_ERRORS = 30 // in a row; about a second of frames means the tracker is really broken

export type HandResult = Extract<FromWorker, { type: 'result' }>
export interface HandFrame { backend: Backend; latencyMs: number; /** width / height */ aspect: number }

/** Camera + on-device hand tracker + skeleton overlay. Always releases the camera on unmount. */
export function useHandCamera(opts: {
  rules?: GeometricRules
  leftHanded?: boolean
  onResult: (result: HandResult, frame: HandFrame) => void
  onUnavailable: () => void
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const workerRef = useRef<Worker | null>(null)
  const latest = useRef(opts)
  latest.current = opts
  const [phase, setPhase] = useState<'camera' | 'model' | 'live'>('camera')
  const [stats, setStats] = useState<{ fps: number; flexion: Evaluation['flexion'] }>({ fps: 0, flexion: {} })

  useEffect(() => {
    let stopped = false
    let stream: MediaStream | null = null
    let raf = 0
    let busy = false
    let backend: Backend = 'wasm'
    let frames = 0
    let latency = 0
    let frameErrors = 0
    let lastStats = performance.now()
    let colors: Record<string, string> = {}

    const draw = (hands: { x: number; y: number }[][], ev: Evaluation | null) => {
      const canvas = canvasRef.current
      const ctx = canvas?.getContext('2d')
      if (!canvas || !ctx) return
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      hands.forEach((pts, h) => {
        const coached = ev?.handIndex === h
        ctx.strokeStyle = colors.line
        ctx.lineWidth = 3
        for (const [a, b] of HAND_CONNECTIONS) {
          ctx.beginPath()
          ctx.moveTo(pts[a].x * canvas.width, pts[a].y * canvas.height)
          ctx.lineTo(pts[b].x * canvas.width, pts[b].y * canvas.height)
          ctx.stroke()
        }
        pts.forEach((p, j) => {
          const f = FINGER_OF(j)
          const ok = coached && f ? ev?.fingers[f] : undefined
          ctx.fillStyle = ok === true ? colors.valid : ok === false ? colors.guide : colors.joint
          ctx.beginPath()
          ctx.arc(p.x * canvas.width, p.y * canvas.height, ok === false ? 7 : 5, 0, Math.PI * 2)
          ctx.fill()
        })
      })
    }

    const tick = async () => {
      if (stopped) return
      const video = videoRef.current
      if (!busy && video && video.readyState >= 2 && workerRef.current) {
        busy = true
        try {
          const bitmap = await createImageBitmap(video)
          workerRef.current.postMessage({ type: 'frame', bitmap, t: performance.now() } satisfies ToWorker, [bitmap])
        } catch {
          busy = false
        }
      }
      raf = requestAnimationFrame(tick)
    }

    ;(async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        })
      } catch {
        if (!stopped) latest.current.onUnavailable()
        return
      }
      const video = videoRef.current
      if (stopped || !video) return stream.getTracks().forEach((tr) => tr.stop())
      video.srcObject = stream
      await video.play().catch(() => {})
      const canvas = canvasRef.current
      if (stopped || !canvas) return
      canvas.width = video.videoWidth || 640
      canvas.height = video.videoHeight || 480
      const css = getComputedStyle(canvas)
      colors = {
        line: css.getPropertyValue('--os-indigo-400'),
        joint: css.getPropertyValue('--os-indigo-200'),
        valid: css.getPropertyValue('--os-coach-valid'),
        guide: css.getPropertyValue('--os-coach-guide'),
      }
      setPhase('model')

      const worker = new Worker(new URL('../workers/vision.worker.ts', import.meta.url), { type: 'module' })
      workerRef.current = worker
      const { rules, leftHanded = false } = latest.current
      if (rules) worker.postMessage({ type: 'config', rules, leftHanded } satisfies ToWorker)
      worker.onmessage = (e: MessageEvent<FromWorker>) => {
        const msg = e.data
        if (msg.type === 'ready') {
          backend = msg.backend
          setPhase('live')
          raf = requestAnimationFrame(tick)
        } else if (msg.type === 'error') {
          console.error('[vision.worker]', msg.message)
          busy = false
          // One bad frame must not close the camera; only a dead tracker does.
          if (msg.fatal || ++frameErrors >= MAX_FRAME_ERRORS) latest.current.onUnavailable()
        } else {
          busy = false
          frameErrors = 0
          frames++
          latency += msg.ms
          draw(msg.points, msg.evaluation)
          const now = performance.now()
          const aspect = (video.videoWidth || 640) / (video.videoHeight || 480)
          latest.current.onResult(msg, { backend, latencyMs: latency / frames, aspect })
          if (now - lastStats > 500) {
            setStats({ fps: Math.round((frames * 1000) / (now - lastStats)), flexion: msg.evaluation?.flexion ?? {} })
            frames = 0
            latency = 0
            lastStats = now
          }
        }
      }
    })()

    return () => {
      stopped = true
      cancelAnimationFrame(raf)
      workerRef.current?.terminate()
      workerRef.current = null
      stream?.getTracks().forEach((tr) => tr.stop()) // camera light goes off on exit
    }
  }, [])

  const { rules, leftHanded = false } = opts
  useEffect(() => {
    if (rules) workerRef.current?.postMessage({ type: 'config', rules, leftHanded } satisfies ToWorker)
  }, [rules, leftHanded])

  return { videoRef, canvasRef, phase, stats }
}
