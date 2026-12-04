import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { ApiError, api } from '../api'
import { useT } from '../i18n'
import { progressStore } from '../offline/progressStore'
import { usePrefs } from '../store'
import { Field, btn, card, inputCls } from '../ui'

const field = (form: HTMLFormElement, name: string) => String(new FormData(form).get(name) ?? '')

export function Auth() {
  const { mode } = useParams()
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const t = useT()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const submit = (fn: (form: HTMLFormElement) => Promise<void>) => async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await fn(e.currentTarget)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('loadError'))
    } finally {
      setBusy(false)
    }
  }

  const login = submit(async (form) => {
    const profile = await api.login({ email: field(form, 'email'), password: field(form, 'password') })
    const { setUser, leftHanded, locale } = usePrefs.getState()
    setUser(profile)
    // Merge Guest progress made on this device into the new session (idempotent server-side).
    const payload = await progressStore.syncPayload({ leftHanded, locale })
    if (payload.lessons.length) {
      try {
        const r = await api.syncGuest(payload)
        setUser({ ...profile, total_xp: r.total_xp, left_handed_mode: leftHanded, ui_locale: locale })
        if (r.xp_awarded) toast.success(`${t('synced')} (+${r.xp_awarded} XP)`)
      } catch {
        toast.error('Signed in, but guest progress did not sync yet. It stays on this device and syncs after your next lesson.')
      }
    } else {
      // Nothing from this device to merge: adopt the account's saved accessibility prefs (setState, so no PATCH back).
      usePrefs.setState({
        locale: profile.ui_locale, leftHanded: profile.left_handed_mode,
        pictureFirst: profile.picture_first_mode, reducedMotion: profile.reduced_motion_pref,
      })
    }
    toast.success(`${t('welcomeBack')}, ${profile.username}`)
    navigate('/learn')
  })

  const signup = submit(async (form) => {
    const r = await api.register({ username: field(form, 'username'), email: field(form, 'email'), password: field(form, 'password') })
    setMessage(r.detail)
  })

  const reset = submit(async (form) => {
    const r = token ? await api.confirmReset(token, field(form, 'password')) : await api.requestReset(field(form, 'email'))
    setMessage(r.detail)
  })

  // Verification links are single-use; the ref stops React StrictMode from spending the token twice.
  const verified = useRef(false)
  useEffect(() => {
    if (mode !== 'verify' || verified.current) return
    verified.current = true
    api.verifyEmail(token).then((r) => setMessage(r.detail), (e) => setError(e instanceof ApiError ? e.message : t('loadError')))
  }, [mode, token, t])

  const titles: Record<string, string> = {
    login: t('login'), signup: t('signup'), verify: t('verifying'), reset: token ? t('setPassword') : t('forgotPassword'),
  }
  if (!mode || !(mode in titles)) return <Navigate to="/auth/login" replace />

  const email = <Field label={t('email')}><input name="email" type="email" autoComplete="email" required className={inputCls} /></Field>
  const password = (autoComplete: string, label = t('password'), hint?: string) => (
    <Field label={label} hint={hint}>
      <input name="password" type="password" autoComplete={autoComplete} required minLength={autoComplete === 'new-password' ? 10 : 1} maxLength={128} className={inputCls} />
    </Field>
  )

  return (
    <div className="mx-auto grid w-full max-w-md gap-5 py-10">
      <h1 className="text-[1.75rem] font-bold">{message && mode !== 'verify' ? t('checkInbox') : titles[mode]}</h1>
      {error && <p role="alert" className="rounded-md bg-error-bg p-3 text-error">✕ {error}</p>}
      {message && <p role="status" className="rounded-md bg-valid-bg p-3 text-valid">✓ {message}</p>}

      {mode === 'login' && (
        <form onSubmit={login} className={`${card} grid gap-4 p-5`}>
          {email}
          {password('current-password')}
          <button className={btn.primary} disabled={busy}>{t('login')}</button>
          <Link to="/auth/reset" className="text-sm font-medium text-primary underline-offset-4 hover:underline">{t('forgotPassword')}</Link>
          <Link to="/auth/signup" className="text-sm font-medium text-primary underline-offset-4 hover:underline">{t('noAccount')}</Link>
        </form>
      )}

      {mode === 'signup' && !message && (
        <form onSubmit={signup} className={`${card} grid gap-4 p-5`}>
          <Field label={t('username')}>
            <input name="username" autoComplete="username" required minLength={3} maxLength={40} pattern="[a-zA-Z0-9_.\-]+" className={inputCls} />
          </Field>
          {email}
          {password('new-password', t('password'), t('passwordHint'))}
          <button className={btn.primary} disabled={busy}>{t('signup')}</button>
          <Link to="/auth/login" className="text-sm font-medium text-primary underline-offset-4 hover:underline">{t('haveAccount')}</Link>
        </form>
      )}

      {mode === 'reset' && !message && (
        <form onSubmit={reset} className={`${card} grid gap-4 p-5`}>
          {token ? password('new-password', t('newPassword'), t('passwordHint')) : email}
          <button className={btn.primary} disabled={busy}>{token ? t('setPassword') : t('sendReset')}</button>
        </form>
      )}

      {(mode === 'verify' || (mode === 'reset' && token && message)) && (message || error) && (
        <Link to="/auth/login" className={`${btn.primary} w-fit`}>{t('login')}</Link>
      )}
    </div>
  )
}
