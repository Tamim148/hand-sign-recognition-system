// OfflineProgressStore: guest-first lesson progress in IndexedDB, merged into Django via /progress/sync-guest.
import type { GuestSyncIn, Locale } from '../api'

export interface LessonProgress {
  lesson_slug: string
  best_accuracy_pct: number
  completed: boolean
  xp: number
  updated_at: number
}

const DB_NAME = 'opensign'
const STORE = 'lesson_progress'
const SYNC_LIMIT = 10 // backend GuestSyncIn max_length

let dbPromise: Promise<IDBDatabase> | null = null
function db(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'lesson_slug' })
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  return dbPromise
}

const done = <T>(req: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })

async function store(mode: IDBTransactionMode) {
  return (await db()).transaction(STORE, mode).objectStore(STORE)
}

export const progressStore = {
  all: async () => done<LessonProgress[]>((await store('readonly')).getAll()),

  /** Merge one result: best accuracy wins and completion is sticky (read+write in one transaction). */
  async save(r: { lesson_slug: string; accuracy_pct: number; completed: boolean; xp: number }) {
    const s = await store('readwrite')
    const prev = await done<LessonProgress | undefined>(s.get(r.lesson_slug))
    const next: LessonProgress = {
      lesson_slug: r.lesson_slug,
      best_accuracy_pct: Math.max(prev?.best_accuracy_pct ?? 0, Math.min(100, Math.max(0, r.accuracy_pct))),
      completed: Boolean(prev?.completed || r.completed),
      xp: Math.max(prev?.xp ?? 0, r.xp),
      updated_at: Date.now(),
    }
    await done(s.put(next))
    return next
  },

  async syncPayload(prefs: { leftHanded: boolean; locale: Locale }): Promise<GuestSyncIn> {
    const rows = (await this.all()).sort((a, b) => Number(b.completed) - Number(a.completed) || b.updated_at - a.updated_at)
    return {
      lessons: rows.slice(0, SYNC_LIMIT).map(({ lesson_slug, best_accuracy_pct, completed }) => ({ lesson_slug, best_accuracy_pct, completed })),
      left_handed_mode: prefs.leftHanded,
      ui_locale: prefs.locale,
    }
  },

  clear: async () => done((await store('readwrite')).clear()),
}
