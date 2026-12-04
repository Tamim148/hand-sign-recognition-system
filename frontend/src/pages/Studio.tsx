import { ArrowUpRight, Check, CheckCircle2, Hand, PartyPopper, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { api, type AttemptIn, type LessonSummary, type SignDetail } from '../api'
import { FINGERS, HAND_CONNECTIONS, initialCoach, stepCoach, type Evaluation, type Finger } from '../coach/engine'
import { useBi, useFix, useT } from '../i18n'
import { progressStore } from '../offline/progressStore'
import { usePrefs } from '../store'
import { PrivacyShield, Status, Toggle, btn } from '../ui'
import type { Backend, FromWorker, ToWorker } from '../workers/vision.worker'

// score drives the accuracy %; handshape is null when nothing was checked (BdSL rules, quiz) and is sent as-is.
interface Match { score: number; handshape: number | null; backend: AttemptIn['inference_backend']; latencyMs: number | null; topFix: string | null }

export function Studio() {
  const { pack = '', unit = '', lesson: lessonSlug = '' } = useParams()
  const t = useT()
  const navigate = useNavigate()
  const { leftHanded, setPrefs, user, locale } = usePrefs()
  const [data, setData] = useState<{ lesson: LessonSummary; signs: SignDetail[] } | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [index, setIndex] = useState(0)
  const [mode, setMode] = useState<'idle' | 'live' | 'quiz'>('idle')
  const [matched, setMatched] = useState(false)
  const [finished, setFinished] = useState(false)
  const scores = useRef<number[]>([])

  useEffect(() => {
    api.tree(pack).then(async (units) => {
      const lesson = units.find((u) => u.slug === unit)?.lessons.find((l) => l.slug === lessonSlug)
      if (!lesson) throw new Error('Lesson not found')
      setData({ lesson, signs: await Promise.all(lesson.sign_ids.map(api.sign)) })
    }).catch(setError)
  }, [pack, unit, lessonSlug])

  // Esc exits instantly (no animation on keyboard shortcuts).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && navigate('/learn')
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [navigate])

  const sign = data?.signs[index]

  const onMatch = useCallback((m: Match) => {
    if (!sign || !data) return
    scores.current.push(m.score)
    setMatched(true)
    if (user) {
      api.attempt({
        sign_id: sign.sign_id, lesson_slug: data.lesson.slug,
        mode: m.backend === 'receptive_only' ? 'timed_quiz' : 'guided_coach',
        is_correct: true, confidence_score: m.score, parameter_scores: { handshape: m.handshape },
        top_feedback_code: m.topFix, left_handed_used: leftHanded, inference_backend: m.backend,
        latency_ms: m.latencyMs === null ? null : Math.round(m.latencyMs),
      }).catch(() => toast.error('Could not save this attempt to your account.'))
    }
  }, [sign, data, user, leftHanded])

  const next = async () => {
    if (!data) return
    setMatched(false)
    if (index + 1 < data.signs.length) return setIndex(index + 1)
    const accuracy = (100 * scores.current.reduce((a, b) => a + b, 0)) / Math.max(1, scores.current.length)
    // Persist before announcing completion, so closing the tab on the success screen loses nothing.
    const saved = await progressStore
      .save({ lesson_slug: data.lesson.slug, accuracy_pct: accuracy, completed: true, xp: data.lesson.xp_reward })
      .catch(() => toast.error('Could not save progress on this device (private browsing?).'))
    setFinished(true)
    if (user && saved) {
      // Lessons only: device prefs must not overwrite the account's saved ones.
      api.syncGuest({ lessons: (await progressStore.syncPayload({ leftHanded, locale })).lessons })
        .then((r) => usePrefs.getState().setUser({ ...user, total_xp: r.total_xp }))
        .catch(() => toast.error('Saved on this device; account sync will retry next time.'))
    }
  }

  return (
    <div className="studio-surface flex min-h-dvh flex-col bg-canvas text-ink">
      <header className="flex flex-wrap items-center gap-3 border-b border-line px-4 pt-[calc(0.5rem+env(safe-area-inset-top))] pb-2">
        <Link to="/learn" className={`${btn.ghost} px-3`} aria-keyshortcuts="Escape">
          <X aria-hidden size={18} /> {t('exit')}
        </Link>
        {data && (
          <ol aria-label={`${t('signOf')} ${index + 1} / ${data.signs.length}`} className="flex flex-1 gap-1.5">
            {data.signs.map((s, i) => (
              <li key={s.sign_id} className={`h-2 flex-1 rounded-full ${i < index || (i === index && (matched || finished)) ? 'bg-valid' : i === index ? 'bg-lilac-2' : 'bg-subtle'}`} />
            ))}
          </ol>
        )}
        <PrivacyShield />
        <div className="w-full sm:w-auto"><Toggle label={t('leftHanded')} checked={leftHanded} onChange={(v) => setPrefs({ leftHanded: v })} /></div>
      </header>

      <main className="mx-auto grid w-full max-w-6xl flex-1 items-start gap-4 p-4 lg:grid-cols-[5fr_7fr]">
        <Status loading={!data && !error} error={error} />
        {finished && data ? (
          <Finished lessonXp={data.lesson.xp_reward} />
        ) : sign && (
          <>
            <Reference sign={sign} />
            <section aria-label="Practice" className="grid content-start gap-3 max-lg:order-first">
              {mode === 'idle' && (
                <div className="grid aspect-[4/3] place-items-center rounded-xl border border-line bg-surface p-6 text-center">
                  <div className="grid justify-items-center gap-4">
                    <Hand aria-hidden size={48} className="text-lilac-2" />
                    <button className={btn.primary} onClick={() => setMode('live')} autoFocus>{t('startCamera')}</button>
                  </div>
                </div>
              )}
              {mode === 'live' && (
                <LiveCoach sign={sign} leftHanded={leftHanded} matched={matched} onMatch={onMatch} onUnavailable={() => setMode('quiz')} />
              )}
              {mode === 'quiz' && <ReceptiveQuiz key={sign.sign_id} sign={sign} options={data!.signs} matched={matched} onMatch={onMatch} />}
              {matched && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-valid-bg p-4 text-valid">
                  <span className="inline-flex items-center gap-2 font-semibold"><CheckCircle2 aria-hidden /> {t('matched')} {user && '+10 XP'}</span>
                  <button className={btn.primary} onClick={next} autoFocus>{t('nextSign')}</button>
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  )
}

function Reference({ sign }: { sign: SignDetail }) {
  const t = useT()
  const bi = useBi()
  const video = sign.media_assets.find((a) => a.asset_type === 'demo_front_mp4')
  return (
    <section aria-label="Reference" className="grid content-start gap-4 rounded-xl border border-line bg-surface p-5">
      {video && (
        <video src={video.cdn_url} className="w-full rounded-lg" autoPlay loop muted playsInline controls
          aria-label={`${sign.gloss_en} demonstration by ${video.signer_attribution}`} />
      )}
      <div className="grid gap-1">
        <p className="text-sm font-semibold text-ink-3">{t('signOf')}</p>
        <h1 className="text-3xl font-bold">
          <span lang="bn">{sign.gloss_bn}</span> <span className="text-ink-2">/ {sign.gloss_en}</span>
        </h1>
      </div>
      <dl className="grid gap-3">
        {(['handshape', 'orientation', 'location', 'movement'] as const).map((k) => {
          const v = sign.five_params[k]
          return v && (
            <div key={k} className="grid gap-0.5">
              <dt className="text-sm font-semibold text-ink-3">{t(k)}</dt>
              <dd className="m-0">{bi(v.en, v.bn)}</dd>
            </div>
          )
        })}
      </dl>
    </section>
  )
}

const FINGER_OF = (j: number): Finger | null => (j === 0 ? null : FINGERS[Math.floor((j - 1) / 4)])

function LiveCoach(props: {
  sign: SignDetail
  leftHanded: boolean
  matched: boolean
  onMatch: (m: Match) => void
  onUnavailable: () => void
}) {
  const t = useT()
  const fixText = useFix()
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const workerRef = useRef<Worker | null>(null)
  const latest = useRef(props)
  latest.current = props
  const coach = useRef(initialCoach)
  const [phase, setPhase] = useState<'camera' | 'model' | 'live'>('camera')
  const [view, setView] = useState({ fix: null as string | null, holding: false })
  const [stats, setStats] = useState<{ fps: number; flexion: Evaluation['flexion'] }>({ fps: 0, flexion: {} })
  const dwellMs = props.sign.geometric_rules.dwell_ms ?? 600

  // One camera + worker for the whole lesson; always released on exit.
  useEffect(() => {
    let stopped = false
    let stream: MediaStream | null = null
    let raf = 0
    let busy = false
    let backend: Backend = 'wasm'
    let frames = 0
    let latency = 0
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
      const canvas = canvasRef.current!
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
      worker.postMessage({ type: 'config', rules: latest.current.sign.geometric_rules, leftHanded: latest.current.leftHanded } satisfies ToWorker)
      worker.onmessage = (e: MessageEvent<FromWorker>) => {
        const msg = e.data
        if (msg.type === 'ready') {
          backend = msg.backend
          setPhase('live')
          raf = requestAnimationFrame(tick)
        } else if (msg.type === 'error') {
          console.error('[vision.worker]', msg.message)
          latest.current.onUnavailable()
        } else {
          busy = false
          frames++
          latency += msg.ms
          draw(msg.points, msg.evaluation)
          const now = performance.now()
          if (msg.evaluation && !latest.current.matched) {
            const prev = coach.current
            const next = stepCoach(prev, msg.evaluation, now, latest.current.sign.geometric_rules.dwell_ms ?? 600)
            coach.current = next
            if (next.shownFix !== prev.shownFix || (next.holdSince === null) !== (prev.holdSince === null)) {
              setView({ fix: next.shownFix, holding: next.holdSince !== null })
            }
            if (next.done && !prev.done) {
              latest.current.onMatch({
                score: msg.evaluation.scores.handshape ?? 1, handshape: msg.evaluation.scores.handshape, backend, latencyMs: latency / frames, topFix: prev.shownFix,
              })
            }
          }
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

  // New sign or mirror mode: reconfigure the worker and restart coaching from scratch.
  useEffect(() => {
    workerRef.current?.postMessage({ type: 'config', rules: props.sign.geometric_rules, leftHanded: props.leftHanded } satisfies ToWorker)
    coach.current = initialCoach
    setView({ fix: null, holding: false })
  }, [props.sign, props.leftHanded])

  const required = props.sign.geometric_rules.handedness_required ?? 1
  const banner = props.matched
    ? { tone: 'valid', icon: <Check aria-hidden />, text: t('matched') }
    : view.holding
      ? { tone: 'valid', icon: <Check aria-hidden />, text: t('holdSteady') }
      : view.fix
        ? { tone: 'guide', icon: <ArrowUpRight aria-hidden />, text: fixText(view.fix) }
        : { tone: 'neutral', icon: <Hand aria-hidden />, text: required === 2 ? t('showBothHands') : t('showHand') }
  const toneCls = { valid: 'bg-valid-bg text-valid border-valid', guide: 'bg-guide-bg text-guide border-guide', neutral: 'bg-subtle text-ink-2 border-line' }[banner.tone]

  return (
    <>
      <div className="relative overflow-hidden rounded-xl border border-line bg-studio">
        {/* Selfie view: video and skeleton are flipped together so landmarks line up. */}
        <video ref={videoRef} muted playsInline className="block aspect-[4/3] w-full -scale-x-100 object-cover" />
        <canvas ref={canvasRef} aria-hidden className="absolute inset-0 h-full w-full -scale-x-100" />
        {phase !== 'live' && (
          <p role="status" className="absolute inset-0 grid place-items-center bg-studio/80 p-6 text-center text-ink-2">
            {phase === 'camera' ? t('cameraStarting') : t('modelLoading')}
          </p>
        )}
        <p className="absolute top-2 right-2 rounded-sm bg-studio/70 px-2 py-0.5 font-mono text-[0.8125rem] text-ink-3" aria-hidden>
          {stats.fps} fps{Object.entries(stats.flexion).map(([f, d]) => ` · ${f} ${d}°`).join('')}
        </p>
      </div>
      {/* One fix at a time, beneath the video so it never covers the hands. */}
      <div role="status" aria-live="polite" className={`flex min-h-16 items-center gap-3 rounded-lg border-2 p-3 ${toneCls}`}>
        <DwellRing holding={view.holding || props.matched} done={props.matched} ms={dwellMs} />
        <span className="flex items-center gap-2 text-lg font-semibold">{banner.icon} {banner.text}</span>
      </div>
    </>
  )
}

function DwellRing({ holding, done, ms }: { holding: boolean; done: boolean; ms: number }) {
  const C = 2 * Math.PI * 18
  return (
    <svg viewBox="0 0 44 44" className="size-11 shrink-0 -rotate-90" aria-hidden>
      <circle cx="22" cy="22" r="18" fill="none" stroke="currentColor" strokeOpacity={0.2} strokeWidth="5" />
      <circle cx="22" cy="22" r="18" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round"
        strokeDasharray={C} strokeDashoffset={holding || done ? 0 : C}
        style={{ transition: holding && !done ? `stroke-dashoffset ${ms}ms linear` : 'none' }} />
    </svg>
  )
}

function ReceptiveQuiz({ sign, options, matched, onMatch }: { sign: SignDetail; options: SignDetail[]; matched: boolean; onMatch: (m: Match) => void }) {
  const t = useT()
  const bi = useBi()
  const [wrong, setWrong] = useState<string[]>([])
  const shuffled = useMemo(() => [...options].sort(() => Math.random() - 0.5), [options])
  const hs = sign.five_params.handshape
  return (
    <div className="grid gap-4 rounded-xl border border-line bg-surface p-5">
      <p role="status" className="text-sm text-ink-3">{t('cameraDenied')}</p>
      <h2 className="text-xl font-semibold">{t('quizPrompt')}</h2>
      {hs && <p className="rounded-md bg-subtle p-3 text-lg">{bi(hs.en, hs.bn)}</p>}
      <div className="grid gap-2 sm:grid-cols-2">
        {shuffled.map((o) => {
          const isWrong = wrong.includes(o.sign_id)
          return (
            <button key={o.sign_id} disabled={matched || isWrong}
              className={`${btn.secondary} justify-start ${isWrong ? 'border-error text-error' : ''}`}
              onClick={() => (o.sign_id === sign.sign_id
                ? onMatch({ score: 1 / (1 + wrong.length), handshape: null, backend: 'receptive_only', latencyMs: null, topFix: null })
                : setWrong([...wrong, o.sign_id]))}>
              {isWrong && <X aria-hidden size={18} />}
              <span lang="bn">{o.gloss_bn}</span> / {o.gloss_en}
            </button>
          )
        })}
      </div>
      {wrong.length > 0 && !matched && <p role="alert" className="text-error">✕ {t('tryAgain')}</p>}
    </div>
  )
}

function Finished({ lessonXp }: { lessonXp: number }) {
  const t = useT()
  return (
    <section className="col-span-full grid place-items-center gap-4 py-16 text-center">
      <PartyPopper aria-hidden size={56} className="celebrate text-marigold" />
      <h1 className="text-3xl font-bold">{t('lessonDone')}</h1>
      <p className="text-lg text-ink-2">+{lessonXp} {t('xp')} · {t('lessonDoneBody')}</p>
      <Link to="/learn" className={btn.primary} autoFocus>{t('backToPath')}</Link>
      <style>{`
        .celebrate { animation: pop 450ms var(--os-ease-out) both; }
        @keyframes pop { from { transform: scale(0.6); opacity: 0; } to { transform: scale(1); opacity: 1; } }
      `}</style>
    </section>
  )
}
