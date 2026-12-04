import { CheckCircle2, Flame, Hand, Lock, Play, Star } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { api, type LessonSummary, type PackCode, type Unit } from '../api'
import { useBi, useT } from '../i18n'
import { progressStore, type LessonProgress } from '../offline/progressStore'
import { usePrefs } from '../store'
import { Status, Toggle, card } from '../ui'

export const lessonPath = (pack: string, unit: Unit, lesson: LessonSummary) => `/learn/${pack}/${unit.slug}/${lesson.slug}`

export async function firstGuestLessonPath(pack: PackCode) {
  for (const unit of await api.tree(pack)) {
    const lesson = unit.lessons.find((l) => l.is_guest_accessible)
    if (lesson) return lessonPath(pack, unit, lesson)
  }
  return null
}

export function PackSwitch() {
  const pack = usePrefs((s) => s.pack)
  const setPrefs = usePrefs((s) => s.setPrefs)
  return (
    <div role="group" aria-label="Sign language" className="flex rounded-md bg-subtle p-0.5">
      {(['bdsl', 'asl'] as const).map((code) => (
        <button key={code} aria-pressed={pack === code} onClick={() => setPrefs({ pack: code })}
          className={`pressable min-h-11 rounded-sm px-4 text-sm font-semibold ${pack === code ? 'bg-surface text-primary shadow-sm' : 'text-ink-2'}`}>
          {code === 'bdsl' ? 'BdSL' : 'ASL'}
        </button>
      ))}
    </div>
  )
}

export function Learn() {
  const t = useT()
  const bi = useBi()
  const { pack, user, leftHanded, setPrefs } = usePrefs()
  const [units, setUnits] = useState<Unit[] | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [progress, setProgress] = useState<Record<string, LessonProgress>>({})

  const load = useCallback(() => {
    setError(null)
    setUnits(null)
    api.tree(pack).then(setUnits, setError)
  }, [pack])
  useEffect(load, [load])
  useEffect(() => {
    progressStore.all().then((rows) => setProgress(Object.fromEntries(rows.map((r) => [r.lesson_slug, r]))))
  }, [])

  const localXp = Object.values(progress).reduce((sum, p) => sum + p.xp, 0)
  const tiers = [...new Set(units?.map((u) => u.tier))]

  return (
    <div className="grid gap-6 py-6">
      <div className="z-30 sm:sticky sm:top-[calc(4rem+env(safe-area-inset-top))] -mx-4 flex flex-wrap items-center gap-3 border-b border-line bg-canvas/95 px-4 py-3 backdrop-blur">
        <PackSwitch />
        {user && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-marigold-tint px-3 py-1 text-sm font-semibold text-marigold-ink">
            <Flame aria-hidden size={16} className="text-marigold" /> {user.current_streak_days} {t('streak')}
          </span>
        )}
        <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-tint px-3 py-1 text-sm font-semibold text-rose">
          <Star aria-hidden size={16} /> {user ? user.total_xp : localXp} {t('xp')}
        </span>
        {leftHanded && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-lilac px-3 py-1 text-sm font-semibold text-primary">
            <Hand aria-hidden size={16} className="-scale-x-100" /> {t('leftHanded')}
          </span>
        )}
        <div className="ml-auto w-full sm:w-auto">
          <Toggle label={t('leftHanded')} checked={leftHanded} onChange={(v) => setPrefs({ leftHanded: v })} />
        </div>
      </div>

      <h1 className="text-2xl font-bold">{t('learn')}</h1>
      <Status loading={!units && !error} error={error} onRetry={load} />

      {tiers.map((tier) => (
        <section key={tier} aria-labelledby={`tier-${tier}`} className="grid gap-4">
          <h2 id={`tier-${tier}`} className="text-sm font-semibold text-ink-3">{t('tier')} {tier}</h2>
          {units!.filter((u) => u.tier === tier).map((unit) => (
            <article key={unit.id} className={`${card} grid gap-4 p-5`}>
              <header className="grid gap-1">
                <h3 className="text-xl font-semibold">{bi(unit.title_en, unit.title_bn)}</h3>
                <p className="pf-hide text-ink-2">{bi(unit.description_en, unit.description_bn)}</p>
              </header>
              <ol className="grid gap-2">
                {unit.lessons.map((lesson) => (
                  <LessonRow key={lesson.id} lesson={lesson} href={lessonPath(pack, unit, lesson)}
                    locked={!user && !lesson.is_guest_accessible} done={progress[lesson.slug]?.completed} />
                ))}
              </ol>
            </article>
          ))}
        </section>
      ))}
    </div>
  )
}

function LessonRow({ lesson, href, locked, done }: { lesson: LessonSummary; href: string; locked: boolean; done?: boolean }) {
  const t = useT()
  const bi = useBi()
  const meta = `${lesson.estimated_minutes} ${t('minutes')} · +${lesson.xp_reward} ${t('xp')}`
  return (
    <li className="flex flex-wrap items-center gap-3 rounded-md bg-subtle p-3">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-surface text-primary" aria-hidden>
        {done ? <CheckCircle2 className="text-valid" /> : locked ? <Lock size={18} /> : <Play size={18} />}
      </span>
      <span className="grid min-w-0 flex-1">
        <span className="font-semibold">{bi(lesson.title_en, lesson.title_bn)}</span>
        <span className="text-sm text-ink-3">
          {meta}
          {done && <> · <span className="text-valid">{t('completed')}</span></>}
          {!done && lesson.is_guest_accessible && <span className="pf-hide"> · {t('guestOpen')}</span>}
        </span>
      </span>
      {locked ? (
        <Link to="/auth/login" className="pressable min-h-11 content-center rounded-md px-4 text-sm font-semibold text-ink-2 hover:bg-surface">
          {t('locked')}
        </Link>
      ) : (
        <Link to={href} className="pressable min-h-11 content-center rounded-md bg-primary px-5 text-sm font-semibold text-on-primary hover:bg-primary-hover">
          {t('start')}
        </Link>
      )}
    </li>
  )
}
