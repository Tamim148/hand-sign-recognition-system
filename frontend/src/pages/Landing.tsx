import { ArrowRight } from 'lucide-react'
import { useNavigate } from 'react-router'
import type { PackCode } from '../api'
import { HAND_CONNECTIONS } from '../coach/engine'
import { POSES, makeHand } from '../coach/synthetic'
import { useT } from '../i18n'
import { usePrefs } from '../store'
import { PrivacyShield, btn } from '../ui'
import { firstGuestLessonPath } from './Learn'

export function Landing() {
  const t = useT()
  const navigate = useNavigate()
  const setPrefs = usePrefs((s) => s.setPrefs)

  // Straight into Guest Lesson 1: no account, no detour through the path.
  const start = async (pack: PackCode) => {
    setPrefs({ pack })
    navigate((await firstGuestLessonPath(pack).catch(() => null)) ?? '/learn')
  }

  return (
    <section className="grid flex-1 items-center gap-10 py-8 lg:grid-cols-[1.1fr_1fr]">
      <div className="grid gap-6">
        <PrivacyShield />
        <h1 className="max-w-[16ch] text-[clamp(2rem,4vw,3.25rem)] leading-[1.15] font-bold text-ink">{t('heroTitle')}</h1>
        <p className="max-w-[52ch] text-lg text-ink-2">{t('heroBody')}</p>
        <div className="flex flex-wrap gap-3">
          <button className={btn.primary} onClick={() => start('bdsl')}>
            {t('startBdsl')} <ArrowRight aria-hidden size={18} />
          </button>
          <button className={btn.secondary} onClick={() => start('asl')}>{t('startAsl')}</button>
        </div>
        <p className="max-w-[52ch] text-sm text-ink-3">{t('coachNote')}</p>
      </div>
      <HandStage />
    </section>
  )
}

const HAND = makeHand(POSES.open).points

/** Signature stage: the same 21-point skeleton the on-device tracker draws, waving hello. */
function HandStage() {
  return (
    <figure className="studio-surface relative grid aspect-[4/3.4] max-h-[62svh] place-items-center overflow-hidden rounded-xl bg-canvas shadow-lg">
      <svg viewBox="0.28 0.36 0.46 0.54" className="h-[85%] w-auto" role="img" aria-label="Hand skeleton: 21 tracked points">
        <g className="hand-wave" style={{ transformOrigin: '0.5px 0.85px' }}>
          {HAND_CONNECTIONS.map(([a, b]) => (
            <line key={`${a}-${b}`} x1={HAND[a].x} y1={HAND[a].y} x2={HAND[b].x} y2={HAND[b].y}
              stroke="var(--os-indigo-400)" strokeWidth={0.006} strokeLinecap="round" />
          ))}
          {HAND.map((p, i) => (
            <circle key={i} cx={p.x} cy={p.y} r={i % 4 === 0 ? 0.011 : 0.008}
              fill={i % 4 === 0 && i > 0 ? 'var(--os-coach-valid)' : 'var(--os-indigo-200)'} />
          ))}
        </g>
      </svg>
      <figcaption className="absolute inset-x-4 bottom-4 flex flex-wrap items-center justify-between gap-2 text-sm text-ink-2">
        <span lang="bn" className="font-bangla text-base text-ink">নমস্কার · Hello</span>
        <PrivacyShield compact />
      </figcaption>
      <style>{`
        .hand-wave { animation: wave 2.4s var(--os-ease-in-out) infinite alternate; }
        @keyframes wave { from { transform: rotate(-6deg); } to { transform: rotate(6deg); } }
      `}</style>
    </figure>
  )
}
