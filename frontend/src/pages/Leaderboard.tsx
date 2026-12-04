import { Flame } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { api, type LeaderboardEntry } from '../api'
import { useT } from '../i18n'
import { usePrefs } from '../store'
import { Status, btn, card } from '../ui'

export function Leaderboard() {
  const t = useT()
  const user = usePrefs((s) => s.user)
  const [rows, setRows] = useState<LeaderboardEntry[] | null>(null)
  const [error, setError] = useState<unknown>(null)

  useEffect(() => {
    if (user) api.leaderboard().then(setRows, setError)
  }, [user])

  return (
    <div className="grid max-w-2xl gap-5 py-6">
      <h1 className="text-[1.75rem] font-bold">{t('leaderboard')}</h1>
      {!user ? (
        <>
          <p className="text-ink-2">{t('leaderboardGuest')}</p>
          <Link to="/auth/login" className={`${btn.primary} w-fit`}>{t('login')}</Link>
        </>
      ) : (
        <>
          <Status loading={!rows && !error} error={error} />
          {rows?.length === 0 && <p className="text-ink-2">{t('leaderboardEmpty')}</p>}
          {!!rows?.length && (
            <table className={`${card} w-full border-separate border-spacing-0 overflow-hidden text-left`}>
              <thead className="bg-subtle text-sm text-ink-3">
                <tr><th className="p-3">{t('rank')}</th><th className="p-3">{t('username')}</th><th className="p-3">{t('xp')}</th><th className="p-3">{t('streak')}</th></tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.username} className={r.username === user.username ? 'bg-lilac' : ''}>
                    <td className="border-t border-line p-3 font-semibold">{r.rank}</td>
                    <td className="border-t border-line p-3">{r.username}</td>
                    <td className="border-t border-line p-3">{r.total_xp}</td>
                    <td className="border-t border-line p-3"><Flame aria-hidden size={16} className="inline text-marigold" /> {r.current_streak_days}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
    </div>
  )
}
