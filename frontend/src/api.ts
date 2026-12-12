// Typed client for the Django Ninja API. Same-origin via the Vite proxy, so session + CSRF cookies just work.

export type Locale = 'en' | 'bn'
export type PackCode = 'bdsl' | 'asl'

export interface Health { status: string; database: string; engine: string; version: string }

export interface LanguagePack {
  id: string; code: PackCode; name_en: string; name_native: string; word_order: string
  alphabet_variant_schema: Record<string, unknown>; version: string; license: string
}

export interface LessonSummary {
  id: string; slug: string; order_index: number; lesson_type: string; title_en: string; title_bn: string
  estimated_minutes: number; xp_reward: number; is_guest_accessible: boolean; sign_ids: string[]
}

export interface Unit {
  id: string; tier: number; slug: string; order_index: number; title_en: string; title_bn: string
  description_en: string; description_bn: string; icon_key: string; is_guest_accessible: boolean
  phase_tag: string; lessons: LessonSummary[]
}

export type Handedness = 'one_handed' | 'two_handed_sym' | 'two_handed_asym'

export interface SignSummary {
  sign_id: string; language_pack_code: PackCode; category: string; gloss_en: string; gloss_bn: string
  transliteration: string; alphabet_variant: string; handedness_type: Handedness; dialect_region: string
  is_deaf_validated: boolean
}

export interface Bilingual { en: string; bn: string }
export interface FiveParams {
  handshape?: Bilingual; orientation?: Bilingual; location?: Bilingual; movement?: Bilingual
  nmm_rules?: Record<string, unknown>
}

export interface FlexionRule { min: number; max: number; fix_code: string }
export interface GeometricRules {
  schema_version: number
  handedness_required: 1 | 2
  dwell_ms: number
  finger_flexion_deg?: Partial<Record<'thumb' | 'index' | 'middle' | 'ring' | 'pinky', FlexionRule>>
}

export interface SignDetail extends SignSummary {
  ipa_or_hamnosys: string; five_params: FiveParams; geometric_rules: GeometricRules
  mnemonic_en: string; mnemonic_bn: string; deaf_validated_at: string | null
  model_bundle_key: string | null; model_class_index: number | null
  media_assets: { asset_type: string; cdn_url: string; signer_attribution: string; license: string }[]
}

export interface Paginated<T> { total: number; limit: number; offset: number; items: T[] }

export interface Profile {
  id: string; username: string; email: string; role: string; is_email_verified: boolean
  preferred_language_pack_code: PackCode | null; ui_locale: Locale; left_handed_mode: boolean
  picture_first_mode: boolean; high_contrast_mode: boolean; reduced_motion_pref: boolean
  daily_goal_minutes: number; current_streak_days: number; longest_streak_days: number; total_xp: number
  leaderboard_opt_in: boolean; date_joined: string
}
export type ProfilePatch = Partial<Pick<Profile,
  'preferred_language_pack_code' | 'ui_locale' | 'left_handed_mode' | 'picture_first_mode' |
  'high_contrast_mode' | 'reduced_motion_pref' | 'daily_goal_minutes' | 'leaderboard_opt_in'>>

export interface ParameterScores {
  handshape?: number | null; orientation?: number | null; location?: number | null
  movement?: number | null; nmm?: number | null
}
export interface AttemptIn {
  sign_id: string; lesson_slug?: string; mode: 'guided_coach' | 'timed_quiz' | 'fsrs_review' | 'sandbox'
  is_correct: boolean; confidence_score?: number | null; parameter_scores?: ParameterScores
  top_feedback_code?: string | null; left_handed_used?: boolean
  inference_backend?: 'webgpu' | 'webgl' | 'wasm' | 'webnn' | 'receptive_only'; latency_ms?: number | null
}
export interface AttemptOut { attempt_id: string; xp_awarded: number; total_xp: number; current_streak_days: number }

export interface GuestLessonItem { lesson_slug: string; best_accuracy_pct: number; completed: boolean }
export interface GuestSyncIn { lessons: GuestLessonItem[]; left_handed_mode?: boolean; ui_locale?: Locale }
export interface GuestSyncOut { merged_lessons: number; xp_awarded: number; total_xp: number }
export interface LeaderboardEntry { rank: number; username: string; total_xp: number; current_streak_days: number }
/** 21 [x, y, z] landmarks in units of image height (x and z are multiplied by the frame's aspect ratio). */
export type HandPoints = number[][]
export interface SampledSign { sign_id: string; gloss_en: string; gloss_bn: string; transliteration: string; sample_count: number }
export interface HandSample { sign_id: string; points: HandPoints }
interface Message { detail: string }

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

const csrfToken = () => document.cookie.match(/(?:^|;\s*)csrftoken=([^;]+)/)?.[1]

async function request<T>(path: string, method = 'GET', json?: unknown): Promise<T> {
  const headers: Record<string, string> = {}
  if (method !== 'GET') {
    if (!csrfToken()) await fetch('/api/v1/auth/csrf', { credentials: 'same-origin' })
    headers['X-CSRFToken'] = csrfToken() ?? ''
  }
  if (json !== undefined) headers['Content-Type'] = 'application/json'
  const res = await fetch(`/api/v1${path}`, {
    method,
    headers,
    body: json === undefined ? undefined : JSON.stringify(json),
    credentials: 'same-origin',
  })
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    // Ninja returns a string detail for HttpError and a list of {msg} for schema validation errors.
    const detail = typeof data?.detail === 'string'
      ? data.detail
      : (data?.detail?.map?.((e: { msg?: string }) => e.msg).filter(Boolean).join(' ') ||
        (res.status >= 500 ? 'The OpenSign server had a problem. Please try again.' : 'Please check your input and try again.'))
    throw new ApiError(res.status, detail)
  }
  return data as T
}

const qs = (params: Record<string, string | number | undefined>) =>
  new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== '') as [string, string][])

export const api = {
  health: () => request<Health>('/health'),
  packs: () => request<LanguagePack[]>('/packs'),
  tree: (pack: string) => request<Unit[]>(`/packs/${encodeURIComponent(pack)}/tree`),
  signs: (p: { pack?: string; q?: string; category?: string; handedness?: string; limit?: number; offset?: number }) =>
    request<Paginated<SignSummary>>(`/signs?${qs(p)}`),
  sign: (signId: string) => request<SignDetail>(`/signs/${encodeURIComponent(signId)}`),

  register: (body: { username: string; email: string; password: string }) => request<Message>('/auth/register', 'POST', body),
  verifyEmail: (token: string) => request<Message>('/auth/verify-email', 'POST', { token }),
  login: (body: { email: string; password: string }) => request<Profile>('/auth/login', 'POST', body),
  logout: () => request<Message>('/auth/logout', 'POST'),
  requestReset: (email: string) => request<Message>('/auth/password-reset', 'POST', { email }),
  confirmReset: (token: string, new_password: string) =>
    request<Message>('/auth/password-reset/confirm', 'POST', { token, new_password }),

  me: () => request<Profile>('/me'),
  patchMe: (body: ProfilePatch) => request<Profile>('/me', 'PATCH', body),
  exportMe: () => request<unknown>('/me/export'),
  deleteMe: (password: string) => request<Message>('/me', 'DELETE', { password }),

  attempt: (body: AttemptIn) => request<AttemptOut>('/attempts', 'POST', body),
  syncGuest: (body: GuestSyncIn) => request<GuestSyncOut>('/progress/sync-guest', 'POST', body),
  handSamples: () => request<{ signs: SampledSign[]; samples: HandSample[] }>('/hand-samples?pack=asl'),
  addHandSamples: (sign_id: string, samples: HandPoints[]) =>
    request<SampledSign>('/hand-samples', 'POST', { sign_id, samples }),
  leaderboard: () => request<LeaderboardEntry[]>('/leaderboard'),
}
