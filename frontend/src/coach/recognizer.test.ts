import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import type { HandPoints, HandSample } from '../api'
import { indexSamples, recognise, toHandPoints } from './recognizer'

const file = new URL('../../../backend/apps/curriculum/data/asl_now.json.gz', import.meta.url)
const data = JSON.parse(gunzipSync(readFileSync(file)).toString()) as { samples: Record<string, HandPoints[]> }
const all: HandSample[] = Object.entries(data.samples).flatMap(([sign_id, s]) => s.map((points) => ({ sign_id, points })))
const held = all.filter((_, i) => i % 5 === 0)
const index = indexSamples(all.filter((_, i) => i % 5 !== 0))
const accuracy = (change: (p: HandPoints) => HandPoints) =>
  held.filter((s) => recognise(change(s.points), index)?.signId === s.sign_id).length / held.length

describe('recognise', () => {
  it('reads at least 9 in 10 held-out ASL letters', () => {
    expect(accuracy((p) => p)).toBeGreaterThan(0.9)
  })

  it('gives the same answers for the other hand, and for a hand that is closer or elsewhere', () => {
    expect(accuracy((p) => p.map(([x, y, z]) => [2 - 1.7 * x, 1.7 * y + 0.2, z]))).toBeCloseTo(accuracy((p) => p), 2)
  })

  it('tolerates a hand tilted by 25°', () => {
    const [c, s] = [Math.cos(25 * Math.PI / 180), Math.sin(25 * Math.PI / 180)]
    expect(accuracy((p) => p.map(([x, y, z]) => [x * c - y * s, x * s + y * c, z]))).toBeGreaterThan(0.85)
  })

  it('does not guess when nothing similar is known', () => {
    expect(recognise(held[0].points, [])).toBeNull()
    expect(recognise(held[0].points.map((_, i) => [i % 2, i % 3, 0]), index)).toBeNull()
  })

  it('learns a new sign straight from captured samples', () => {
    const fresh = held[0].points.map(([x, y, z], i) => [x + (i % 2) * 0.3, y, z])
    const taught = [...index, ...indexSamples(Array.from({ length: 5 }, () => ({ sign_id: 'new', points: fresh })))]
    expect(recognise(fresh, taught)).toEqual({ signId: 'new', confidence: 1 })
  })
})

it('toHandPoints puts every axis in units of image height', () => {
  expect(toHandPoints([{ x: 0.5, y: 0.25, z: -0.1 }], 1.6)).toEqual([[0.8, 0.25, -0.16]])
})
