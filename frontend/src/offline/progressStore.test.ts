import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { progressStore } from './progressStore'

beforeEach(() => progressStore.clear())

describe('OfflineProgressStore', () => {
  it('keeps the best accuracy and never un-completes a lesson', async () => {
    await progressStore.save({ lesson_slug: 'asl-letters-a-c', accuracy_pct: 80, completed: true, xp: 25 })
    await progressStore.save({ lesson_slug: 'asl-letters-a-c', accuracy_pct: 60, completed: false, xp: 0 })
    expect(await progressStore.all()).toMatchObject([
      { lesson_slug: 'asl-letters-a-c', best_accuracy_pct: 80, completed: true, xp: 25 },
    ])
  })

  it('builds the bounded sync-guest payload the backend accepts', async () => {
    for (let i = 0; i < 12; i++) {
      await progressStore.save({ lesson_slug: `l-${i}`, accuracy_pct: i, completed: i % 2 === 0, xp: 5 })
    }
    const payload = await progressStore.syncPayload({ leftHanded: true, locale: 'bn' })
    expect(payload.lessons).toHaveLength(10)
    expect(payload.lessons.slice(0, 6).every((l) => l.completed)).toBe(true) // completed lessons go first
    expect(payload).toMatchObject({ left_handed_mode: true, ui_locale: 'bn' })
    expect(Object.keys(payload.lessons[0]).sort()).toEqual(['best_accuracy_pct', 'completed', 'lesson_slug'])
  })

  it('clears everything (used on account deletion)', async () => {
    await progressStore.save({ lesson_slug: 'x', accuracy_pct: 1, completed: false, xp: 0 })
    await progressStore.clear()
    expect(await progressStore.all()).toEqual([])
  })
})
