import { useEffect } from 'react'
import { BrowserRouter, Link, NavLink, Outlet, Route, Routes } from 'react-router'
import { Toaster } from 'sonner'
import { api } from './api'
import { useT } from './i18n'
import { Auth } from './pages/Auth'
import { Capture, canCapture } from './pages/Capture'
import { Dictionary, SignDetailPage } from './pages/Dictionary'
import { Landing } from './pages/Landing'
import { Leaderboard } from './pages/Leaderboard'
import { Learn } from './pages/Learn'
import { Settings } from './pages/Settings'
import { Studio } from './pages/Studio'
import { usePrefs } from './store'

export function App() {
  const setUser = usePrefs((s) => s.setUser)
  const theme = usePrefs((s) => s.theme)
  useEffect(() => {
    api.me().then(setUser, () => setUser(null)) // 401 simply means guest
  }, [setUser])

  return (
    <BrowserRouter>
      <Toaster position="top-center" theme={theme} richColors closeButton />
      <Routes>
        <Route path="/learn/:pack/:unit/:lesson" element={<Studio />} />
        <Route element={<Shell />}>
          <Route index element={<Landing />} />
          <Route path="learn" element={<Learn />} />
          <Route path="dictionary" element={<Dictionary />} />
          <Route path="dictionary/:signId" element={<SignDetailPage />} />
          <Route path="auth/:mode" element={<Auth />} />
          <Route path="leaderboard" element={<Leaderboard />} />
          <Route path="capture" element={<Capture />} />
          <Route path="settings" element={<Settings />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}

function Shell() {
  const t = useT()
  const user = usePrefs((s) => s.user)
  const navCls = ({ isActive }: { isActive: boolean }) =>
    `pressable flex min-h-11 items-center rounded-md px-3 text-sm font-medium ${isActive ? 'bg-lilac text-primary' : 'text-ink-2 hover:bg-subtle hover:text-ink'}`

  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-surface focus:p-3">
        {t('skip')}
      </a>
      <header className="sticky top-0 z-40 border-b border-line bg-canvas/95 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-2 gap-y-1 px-4 py-2">
          <Link to="/" className="mr-2 flex min-h-11 items-center gap-2 font-display text-lg font-bold text-ink">
            <img src="/favicon.svg" alt="" className="size-7" />
            OpenSign
          </Link>
          <nav aria-label="Main" className="flex items-center gap-1">
            <NavLink to="/learn" className={navCls}>{t('learn')}</NavLink>
            <NavLink to="/dictionary" className={navCls}>{t('dictionary')}</NavLink>
            {user && <NavLink to="/leaderboard" className={navCls}>{t('leaderboard')}</NavLink>}
            {canCapture(user) && <NavLink to="/capture" className={navCls}>{t('capture')}</NavLink>}
          </nav>
          <div className="ml-auto flex items-center gap-1">
            <LocaleSwitch />
            <NavLink to={user ? '/settings' : '/auth/login'} className={navCls}>
              {user ? user.username : t('login')}
            </NavLink>
          </div>
        </div>
      </header>
      <main id="main" className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
        <Outlet />
      </main>
    </div>
  )
}

export function LocaleSwitch() {
  const locale = usePrefs((s) => s.locale)
  const setPrefs = usePrefs((s) => s.setPrefs)
  const opt = (value: 'en' | 'bn', label: string, lang: string) => (
    <button
      lang={lang}
      aria-pressed={locale === value}
      onClick={() => setPrefs({ locale: value })}
      className={`pressable min-h-11 min-w-11 rounded-sm px-2 text-sm font-semibold ${locale === value ? 'bg-surface text-primary shadow-sm' : 'text-ink-2'}`}
    >
      {label}
    </button>
  )
  return (
    <div role="group" aria-label="Language / ভাষা" className="flex rounded-md bg-subtle p-0.5">
      {opt('en', 'EN', 'en')}
      {opt('bn', 'বাংলা', 'bn')}
    </div>
  )
}

function NotFound() {
  const t = useT()
  return <h1 className="py-16 text-2xl font-bold">{t('notFound')}</h1>
}
