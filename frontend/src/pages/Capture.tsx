import { Circle } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { api, type HandPoints, type Profile, type SampledSign } from '../api'
import { indexSamples, recognise, toHandPoints, type Guess, type IndexedSample } from '../coach/recognizer'
import { useHandCamera } from '../coach/useHandCamera'
import { useBi, useT } from '../i18n'
import { usePrefs } from '../store'
import { Status, btn, card } from '../ui'

const SAMPLES = 30
const SAMPLE_EVERY_MS = 100 // spaced out so the samples differ as the hand tilts
const COUNTDOWN_S = 3

export const canCapture = (user: Profile | null) => user?.role === 'curriculum_editor' || user?.role === 'admin'

export function Capture() {
  const t = useT()
  const user = usePrefs((s) => s.user)
  const [signs, setSigns] = useState<SampledSign[] | null>(null)
  const [error, setError] = useState<unknown>(null)
  const index = useRef<IndexedSample[]>([])
  const [started, setStarted] = useState(false)
  const allowed = canCapture(user)

  useEffect(() => {
    if (!allowed) return
    api.handSamples().then((r) => {
      index.current = indexSamples(r.samples)
      setSigns(r.signs)
    }, setError)
  }, [allowed])

  return (
    <div className="grid gap-5 py-6">
      <h1 className="text-[1.75rem] font-bold">{t('capture')}</h1>
      {!allowed ? (
        <>
          <p className="text-ink-2">{t('captureStaffOnly')}</p>
          <Link to="/auth/login" className={`${btn.primary} w-fit`}>{t('login')}</Link>
        </>
      ) : (
        <>
          <p className="max-w-[70ch] text-ink-2">{t('captureHelp')}</p>
          <Status loading={!signs && !error} error={error} />
          {signs && !started && (
            <button className={`${btn.primary} w-fit`} onClick={() => setStarted(true)}>{t('startCamera')}</button>
          )}
          {signs && started && <Recorder signs={signs} setSigns={setSigns} index={index.current} />}
        </>
      )}
    </div>
  )
}

function Recorder({ signs, setSigns, index }: {
  signs: SampledSign[]
  setSigns: (s: SampledSign[]) => void
  index: IndexedSample[] // grows in place as samples are captured
}) {
  const t = useT()
  const bi = useBi()
  const [target, setTarget] = useState(signs[0])
  const [unavailable, setUnavailable] = useState(false)
  const [hands, setHands] = useState(0)
  const [guess, setGuess] = useState<Guess | null>(null)
  const [countdown, setCountdown] = useState(0)
  const [recorded, setRecorded] = useState<number | null>(null) // null = not recording
  const buffer = useRef<HandPoints[] | null>(null)
  const lastSample = useRef(0)
  const busy = countdown > 0 || recorded !== null

  const { videoRef, canvasRef, phase, stats } = useHandCamera({
    onUnavailable: () => setUnavailable(true),
    onResult: ({ points }, { aspect }) => {
      setHands(points.length)
      const hand = points.length === 1 ? toHandPoints(points[0], aspect) : null
      const next = hand && recognise(hand, index)
      setGuess((g) => (g?.signId === next?.signId && g?.confidence === next?.confidence ? g : next))

      const now = performance.now()
      if (!hand || !buffer.current || now - lastSample.current < SAMPLE_EVERY_MS) return
      lastSample.current = now
      buffer.current.push(hand)
      setRecorded(buffer.current.length)
      if (buffer.current.length >= SAMPLES) save(buffer.current)
    },
  })

  const save = async (samples: HandPoints[]) => {
    buffer.current = null
    try {
      const updated = await api.addHandSamples(target.sign_id, samples)
      index.push(...indexSamples(samples.map((points) => ({ sign_id: target.sign_id, points }))))
      setSigns(signs.map((s) => (s.sign_id === updated.sign_id ? updated : s)))
      toast.success(`${t('captureSaved')}: ${target.transliteration || target.gloss_en} +${samples.length}`)
    } catch {
      toast.error(t('captureSaveFailed'))
    }
    setRecorded(null)
  }

  useEffect(() => {
    if (!countdown) return
    const timer = setTimeout(() => {
      if (countdown === 1) {
        buffer.current = []
        setRecorded(0)
      }
      setCountdown(countdown - 1)
    }, 1000)
    return () => clearTimeout(timer)
  }, [countdown])

  const cancel = () => {
    buffer.current = null
    setCountdown(0)
    setRecorded(null)
  }

  if (unavailable) return <p role="alert" className="rounded-md bg-error-bg p-4 text-error">{t('captureNoCamera')}</p>

  const label = (s: SampledSign) => s.transliteration || bi(s.gloss_en, s.gloss_bn)
  const guessed = guess && signs.find((s) => s.sign_id === guess.signId)
  const status = countdown
    ? `${t('captureReady')} ${countdown}`
    : recorded === null
      ? ''
      : hands === 1 ? `${t('captureRecording')} ${label(target)}` : t('captureOneHand')

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[7fr_5fr]">
      <section aria-label={t('startCamera')} className="studio-surface grid gap-3 rounded-xl bg-canvas p-3 text-ink">
        <div className="relative overflow-hidden rounded-lg bg-studio">
          {/* Selfie view: video and skeleton are flipped together so landmarks line up. */}
          <video ref={videoRef} muted playsInline className="block w-full -scale-x-100" />
          <canvas ref={canvasRef} aria-hidden className="absolute inset-0 h-full w-full -scale-x-100" />
          {phase !== 'live' && (
            <p role="status" className="absolute inset-0 grid place-items-center bg-studio/80 p-6 text-center text-ink-2">
              {phase === 'camera' ? t('cameraStarting') : t('modelLoading')}
            </p>
          )}
          <p className="absolute top-2 right-2 rounded-sm bg-studio/70 px-2 py-0.5 font-mono text-[0.8125rem] text-ink-3" aria-hidden>
            {stats.fps} fps
          </p>
        </div>
        <p className="flex min-h-14 items-center gap-3 text-ink-2">
          {t('captureDetected')}:
          <strong className="text-4xl text-ink">{guessed ? label(guessed) : '–'}</strong>
          {guess ? `${Math.round(guess.confidence * 100)}%` : hands !== 1 ? t('captureOneHand') : t('captureNone')}
        </p>
      </section>

      <section aria-label={t('captureRecord')} className={`${card} grid gap-4 p-5`}>
        <div className="grid grid-cols-5 gap-2 sm:grid-cols-7 lg:grid-cols-5">
          {signs.map((s) => (
            <button key={s.sign_id} disabled={busy} aria-pressed={s.sign_id === target.sign_id} onClick={() => setTarget(s)}
              className={`pressable grid min-h-14 place-items-center rounded-md border px-1 disabled:opacity-50 ${s.sign_id === target.sign_id ? 'border-primary bg-primary text-on-primary' : 'border-line-strong bg-surface text-ink'}`}>
              <span className="font-semibold">{label(s)}</span>
              <span className="text-xs">{s.sample_count}</span>
            </button>
          ))}
        </div>
        {/^asl_alpha_[jz]$/.test(target.sign_id) && <p className="text-sm text-ink-2">{t('captureMotion')}</p>}
        {busy ? (
          <button className={btn.secondary} onClick={cancel}>{t('cancel')}</button>
        ) : (
          <button className={btn.primary} disabled={phase !== 'live'} onClick={() => setCountdown(COUNTDOWN_S)}>
            <Circle aria-hidden size={16} fill="currentColor" /> {t('captureRecord')} {label(target)}
          </button>
        )}
        <p role="status" className="min-h-6 text-lg font-semibold">{status}</p>
        {recorded !== null && <progress aria-label={t('captureRecording')} value={recorded} max={SAMPLES} className="w-full" />}
      </section>
    </div>
  )
}
