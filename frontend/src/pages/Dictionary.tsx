import { ArrowLeft, BadgeCheck, Camera, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { api, type Paginated, type SignDetail, type SignSummary } from '../api'
import { useBi, useT } from '../i18n'
import { usePrefs } from '../store'
import { Status, btn, card, inputCls } from '../ui'
import { lessonPath } from './Learn'

const CATEGORIES = ['alphabet_two_hand', 'alphabet_one_hand', 'number', 'static_word', 'dynamic_word', 'grammar_nmm', 'phrase']
const label = (s: string) => s.replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase())

export function Dictionary() {
  const t = useT()
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState(params.get('q') ?? '')
  const [res, setRes] = useState<Paginated<SignSummary> | null>(null)
  const [error, setError] = useState<unknown>(null)
  const pack = params.get('pack') ?? ''
  const category = params.get('category') ?? ''
  const handedness = params.get('handedness') ?? ''

  const setParam = (key: string, value: string) =>
    setParams((p) => {
      if (value) p.set(key, value)
      else p.delete(key)
      return p
    }, { replace: true })

  // Debounce typing so every keystroke is not a request.
  useEffect(() => {
    const id = setTimeout(() => setParam('q', q.trim()), 250)
    return () => clearTimeout(id)
  }, [q])

  const query = params.get('q') ?? ''
  useEffect(() => {
    let live = true
    setError(null)
    api.signs({ q: query, pack, category, handedness, limit: 60 }).then(
      (r) => live && setRes(r),
      (e) => live && setError(e),
    )
    return () => {
      live = false
    }
  }, [query, pack, category, handedness])

  const selectCls = `${inputCls} w-auto pr-8`
  return (
    <div className="grid gap-5 py-6">
      <h1 className="text-2xl font-bold">{t('dictionary')}</h1>
      <div className="sticky top-[calc(4rem+env(safe-area-inset-top))] z-30 -mx-4 grid gap-3 border-b border-line bg-canvas/95 px-4 py-3 backdrop-blur max-sm:static">
        <label className="relative block">
          <span className="sr-only">{t('searchSigns')}</span>
          <Search aria-hidden size={18} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-3" />
          <input type="search" enterKeyHint="search" value={q} onChange={(e) => setQ(e.target.value)}
            placeholder={t('searchSigns')} className={`${inputCls} pl-10`} />
        </label>
        <div className="flex flex-wrap gap-2">
          <select aria-label="Sign language" value={pack} onChange={(e) => setParam('pack', e.target.value)} className={selectCls}>
            <option value="">BdSL + ASL</option>
            <option value="bdsl">BdSL</option>
            <option value="asl">ASL</option>
          </select>
          <select aria-label={t('allCategories')} value={category} onChange={(e) => setParam('category', e.target.value)} className={selectCls}>
            <option value="">{t('allCategories')}</option>
            {CATEGORIES.map((c) => <option key={c} value={c}>{label(c)}</option>)}
          </select>
          <select aria-label={t('anyHands')} value={handedness} onChange={(e) => setParam('handedness', e.target.value)} className={selectCls}>
            <option value="">{t('anyHands')}</option>
            <option value="one_handed">{t('oneHand')}</option>
            <option value="two_handed_sym">{t('twoHand')} (sym)</option>
            <option value="two_handed_asym">{t('twoHand')} (asym)</option>
          </select>
        </div>
      </div>

      <Status loading={!res && !error} error={error} />
      {res && (
        <>
          <p className="text-sm text-ink-3" role="status">{res.total} {t('results')}</p>
          {res.items.length === 0 && <p className="py-8 text-ink-2">{t('noResults')}</p>}
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {res.items.map((s) => <li key={s.sign_id}><SignCard sign={s} /></li>)}
          </ul>
        </>
      )}
    </div>
  )
}

const glyph = (s: SignSummary) => (s.language_pack_code === 'bdsl' ? s.gloss_bn : s.transliteration || s.gloss_en)

function SignCard({ sign }: { sign: SignSummary }) {
  const t = useT()
  const bi = useBi()
  return (
    <Link to={`/dictionary/${sign.sign_id}`} className={`${card} pressable flex h-full items-center gap-4 p-4 hover:border-line-strong`}>
      <span lang={sign.language_pack_code === 'bdsl' ? 'bn' : 'en'}
        className="grid size-16 shrink-0 place-items-center rounded-md bg-lilac font-display text-2xl font-bold text-primary [[data-picture-first=true]_&]:size-24 [[data-picture-first=true]_&]:text-4xl">
        {glyph(sign)}
      </span>
      <span className="grid min-w-0 gap-1">
        <span className="font-semibold">{bi(sign.gloss_en, sign.gloss_bn)}</span>
        <span lang="bn" className="pf-hide text-sm text-ink-2">{sign.gloss_bn} · {sign.transliteration}</span>
        <span className="flex flex-wrap gap-1.5 text-xs font-medium">
          <span className="rounded-full bg-subtle px-2 py-0.5 text-ink-2">{sign.language_pack_code.toUpperCase()}</span>
          <span className="rounded-full bg-subtle px-2 py-0.5 text-ink-2">{sign.handedness_type === 'one_handed' ? t('oneHand') : t('twoHand')}</span>
          {sign.is_deaf_validated && (
            <span className="inline-flex items-center gap-1 rounded-full bg-valid-bg px-2 py-0.5 text-valid">
              <BadgeCheck aria-hidden size={14} /> {t('deafReviewed')}
            </span>
          )}
        </span>
      </span>
    </Link>
  )
}

export function SignDetailPage() {
  const { signId = '' } = useParams()
  const t = useT()
  const bi = useBi()
  const navigate = useNavigate()
  const setPrefs = usePrefs((s) => s.setPrefs)
  const [sign, setSign] = useState<SignDetail | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [practiceHref, setPracticeHref] = useState<string | null>(null)

  useEffect(() => {
    api.sign(signId).then(async (s) => {
      setSign(s)
      // Practice happens inside the lesson that teaches this sign.
      for (const unit of await api.tree(s.language_pack_code)) {
        const lesson = unit.lessons.find((l) => l.sign_ids.includes(s.sign_id))
        if (lesson) return setPracticeHref(lessonPath(s.language_pack_code, unit, lesson))
      }
    }).catch(setError)
  }, [signId])

  const params = sign && ([
    ['handshape', sign.five_params.handshape],
    ['orientation', sign.five_params.orientation],
    ['location', sign.five_params.location],
    ['movement', sign.five_params.movement],
  ] as const)

  return (
    <article className="grid max-w-[65ch] gap-6 py-6">
      <Link to="/dictionary" className={`${btn.ghost} w-fit px-2`}><ArrowLeft aria-hidden size={18} /> {t('backToDictionary')}</Link>
      <Status loading={!sign && !error} error={error} />
      {sign && (
        <>
          <header className="flex items-center gap-5">
            <span lang={sign.language_pack_code === 'bdsl' ? 'bn' : 'en'}
              className="grid size-24 shrink-0 place-items-center rounded-lg bg-lilac font-display text-4xl font-bold text-primary">
              {glyph(sign)}
            </span>
            <div className="grid gap-1">
              <h1 className="text-[1.75rem] leading-tight font-bold max-sm:text-2xl">{bi(sign.gloss_en, sign.gloss_bn)}</h1>
              <p lang="bn" className="text-ink-2">{sign.gloss_bn} · {sign.transliteration}</p>
              {sign.is_deaf_validated && (
                <span className="inline-flex w-fit items-center gap-1 rounded-full bg-valid-bg px-2 py-0.5 text-sm font-medium text-valid">
                  <BadgeCheck aria-hidden size={16} /> {t('deafReviewed')}
                </span>
              )}
            </div>
          </header>
          <dl className={`${card} grid gap-4 p-5`}>
            {params!.filter(([, v]) => v).map(([key, v]) => (
              <div key={key} className="grid gap-0.5">
                <dt className="text-sm font-semibold text-ink-3">{t(key)}</dt>
                <dd className="m-0">{bi(v!.en, v!.bn)}</dd>
              </div>
            ))}
            {(sign.mnemonic_en || sign.mnemonic_bn) && (
              <div className="grid gap-0.5">
                <dt className="text-sm font-semibold text-ink-3">{t('mnemonic')}</dt>
                <dd className="m-0">{bi(sign.mnemonic_en, sign.mnemonic_bn)}</dd>
              </div>
            )}
          </dl>
          {practiceHref && (
            <button className={`${btn.primary} w-fit`} onClick={() => {
              setPrefs({ pack: sign.language_pack_code })
              navigate(practiceHref)
            }}>
              <Camera aria-hidden size={18} /> {t('practiceWithCoach')}
            </button>
          )}
        </>
      )}
    </article>
  )
}
