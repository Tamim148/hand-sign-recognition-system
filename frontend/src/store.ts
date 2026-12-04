import { toast } from 'sonner'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { api, type Locale, type PackCode, type Profile, type ProfilePatch } from './api'

export interface Prefs {
  locale: Locale
  pack: PackCode
  leftHanded: boolean
  pictureFirst: boolean
  theme: 'light' | 'dark'
  reducedMotion: boolean
}

interface State extends Prefs {
  user: Profile | null
  setPrefs: (p: Partial<Prefs>) => void
  setUser: (u: Profile | null) => void
}

// Prefs that also live on the server profile, so a signed-in learner keeps them across devices.
const toPatch = (p: Partial<Prefs>): ProfilePatch => ({
  ui_locale: p.locale,
  preferred_language_pack_code: p.pack,
  left_handed_mode: p.leftHanded,
  picture_first_mode: p.pictureFirst,
  reduced_motion_pref: p.reducedMotion,
})

// Prefs use localStorage (sync) so the first paint is already in the right language and theme.
export const usePrefs = create<State>()(
  persist(
    (set, get) => ({
      locale: 'en',
      pack: 'bdsl',
      leftHanded: false,
      pictureFirst: false,
      theme: 'light',
      reducedMotion: false,
      user: null,
      setPrefs: (p) => {
        set(p)
        const patch = Object.fromEntries(Object.entries(toPatch(p)).filter(([, v]) => v !== undefined))
        if (get().user && Object.keys(patch).length) {
          api.patchMe(patch).then(get().setUser, () => toast.error('Could not save your preference to your account.'))
        }
      },
      setUser: (user) => set({ user }),
    }),
    { name: 'opensign-prefs', partialize: ({ user: _user, setPrefs: _s, setUser: _u, ...prefs }) => prefs },
  ),
)

// Mirror prefs onto <html> so CSS (tokens, picture-first, reduced motion) can react without React.
function applyToDocument({ locale, theme, pictureFirst, reducedMotion }: Prefs) {
  const el = document.documentElement
  el.lang = locale
  el.dataset.theme = theme
  el.dataset.pictureFirst = String(pictureFirst)
  el.dataset.reducedMotion = String(reducedMotion)
}
applyToDocument(usePrefs.getState())
usePrefs.subscribe(applyToDocument)
