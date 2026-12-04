import { Download, LogOut, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { ApiError, api } from '../api'
import { LocaleSwitch } from '../App'
import { useT } from '../i18n'
import { progressStore } from '../offline/progressStore'
import { usePrefs } from '../store'
import { Field, Toggle, btn, card, inputCls } from '../ui'
import { PackSwitch } from './Learn'

export function Settings() {
  const t = useT()
  const navigate = useNavigate()
  const { leftHanded, pictureFirst, theme, reducedMotion, user, setPrefs, setUser } = usePrefs()
  const [busy, setBusy] = useState(false)

  const logout = async () => {
    await api.logout().catch(() => {})
    // Shared device: the next learner must not merge this one's progress (finished lessons already synced).
    await progressStore.clear().catch(() => {})
    setUser(null)
    navigate('/')
  }

  const exportData = async () => {
    const data = await api.exportMe()
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
    const a = Object.assign(document.createElement('a'), { href: url, download: 'opensign-my-data.json' })
    a.click()
    URL.revokeObjectURL(url)
  }

  const deleteAccount = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setBusy(true)
    try {
      await api.deleteMe(String(new FormData(e.currentTarget).get('password')))
      await progressStore.clear() // erase this device's copy too
      setUser(null)
      toast.success(t('deleted'))
      navigate('/')
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('loadError'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid max-w-xl gap-6 py-6">
      <h1 className="text-[1.75rem] font-bold">{t('settings')}</h1>

      <section className={`${card} grid gap-2 p-5`}>
        <div className="flex min-h-11 items-center justify-between gap-4">
          <span className="text-sm font-medium">{t('language')}</span>
          <LocaleSwitch />
        </div>
        <div className="flex min-h-11 items-center justify-between gap-4">
          <span className="text-sm font-medium">BdSL / ASL</span>
          <PackSwitch />
        </div>
        <Toggle label={t('leftHanded')} checked={leftHanded} onChange={(v) => setPrefs({ leftHanded: v })} />
        <Toggle label={t('pictureFirst')} checked={pictureFirst} onChange={(v) => setPrefs({ pictureFirst: v })} />
        <Toggle label={t('darkMode')} checked={theme === 'dark'} onChange={(v) => setPrefs({ theme: v ? 'dark' : 'light' })} />
        <Toggle label={t('reducedMotion')} checked={reducedMotion} onChange={(v) => setPrefs({ reducedMotion: v })} />
        {user && (
          <Toggle label={t('leaderboardOptIn')} checked={user.leaderboard_opt_in}
            onChange={(v) => api.patchMe({ leaderboard_opt_in: v }).then(setUser, () => toast.error(t('loadError')))} />
        )}
      </section>

      {user ? (
        <section className={`${card} grid gap-4 p-5`} aria-labelledby="privacy-h">
          <h2 id="privacy-h" className="text-xl font-semibold">{t('privacyData')}</h2>
          <p className="text-sm text-ink-2">{user.username} · {user.email}</p>
          <div className="flex flex-wrap gap-2">
            <button className={btn.secondary} onClick={() => exportData().catch(() => toast.error(t('loadError')))}>
              <Download aria-hidden size={18} /> {t('exportData')}
            </button>
            <button className={btn.secondary} onClick={logout}><LogOut aria-hidden size={18} /> {t('logout')}</button>
          </div>
          <form onSubmit={deleteAccount} className="grid gap-3 rounded-md border border-error p-4">
            <Field label={t('deleteConfirm')}>
              <input name="password" type="password" autoComplete="current-password" required className={inputCls} />
            </Field>
            <button className={`${btn.secondary} w-fit border-error text-error`} disabled={busy}>
              <Trash2 aria-hidden size={18} /> {t('deleteAccount')}
            </button>
          </form>
        </section>
      ) : (
        <Link to="/auth/login" className={`${btn.primary} w-fit`}>{t('login')}</Link>
      )}
    </div>
  )
}
