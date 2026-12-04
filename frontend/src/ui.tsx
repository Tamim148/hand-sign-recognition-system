import { Switch } from '@base-ui/react/switch'
import { ShieldCheck } from 'lucide-react'
import type { ReactNode } from 'react'
import { useT } from './i18n'

const btnBase =
  'pressable inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-5 font-semibold text-sm transition-colors disabled:opacity-50'
export const btn = {
  primary: `${btnBase} bg-primary text-on-primary hover:bg-primary-hover`,
  secondary: `${btnBase} border border-line-strong bg-surface text-ink hover:bg-subtle`,
  ghost: `${btnBase} text-ink-2 hover:bg-subtle hover:text-ink`,
}
export const card = 'rounded-lg border border-line bg-surface shadow-sm'
export const inputCls =
  'min-h-11 w-full rounded-sm border border-line-strong bg-surface px-3 text-ink placeholder:text-ink-3'

export function PrivacyShield({ compact = false }: { compact?: boolean }) {
  const t = useT()
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-shield-bg px-3 py-1 text-sm font-medium text-shield">
      <ShieldCheck aria-hidden size={16} />
      {compact ? t('privacyShort') : t('privacyShield')}
    </span>
  )
}

export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4">
      <span className="text-sm font-medium">{label}</span>
      <Switch.Root
        checked={checked}
        onCheckedChange={onChange}
        className="relative inline-flex h-7 w-12 shrink-0 items-center rounded-full bg-line-strong transition-colors data-[checked]:bg-primary"
      >
        <Switch.Thumb className="block size-5 translate-x-1 rounded-full bg-surface shadow-sm transition-transform duration-150 ease-out data-[checked]:translate-x-6" />
      </Switch.Root>
    </label>
  )
}

export function Field(props: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="grid gap-1.5">
      <span className="text-sm font-medium">{props.label}</span>
      {props.children}
      {props.hint && <span className="text-sm text-ink-3">{props.hint}</span>}
    </label>
  )
}

export function Status({ loading, error, onRetry }: { loading: boolean; error: unknown; onRetry?: () => void }) {
  const t = useT()
  if (loading) return <p className="py-8 text-ink-3" role="status">{t('loading')}</p>
  if (!error) return null
  return (
    <div role="alert" className="my-6 flex flex-wrap items-center gap-3 rounded-md bg-error-bg p-4 text-error">
      <span>{t('loadError')}</span>
      {onRetry && <button className={btn.secondary} onClick={onRetry}>{t('retry')}</button>}
    </div>
  )
}
