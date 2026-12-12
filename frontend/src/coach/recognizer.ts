// Recognises a still sign by finding the most similar labelled samples (k-nearest neighbours).
// No training step, so a sign captured a second ago already counts.
import type { HandPoints, HandSample } from '../api'
import type { Point } from './engine'

export interface IndexedSample { signId: string; features: number[] }
export interface Guess { signId: string; /** share of the nearest samples that agree, 0..1 */ confidence: number }

const NEIGHBOURS = 5
// 99% of real samples have a neighbour within 0.70; anything further is not a known sign.
const MAX_DISTANCE = 0.8
// People rarely hold a hand perfectly upright. Stay well under 90°: that turn is what separates K from P and G from Q.
const TILTS_DEG = [-30, -15, 0, 15, 30]

/** Image-normalised landmarks → the stored format, where every axis is in units of image height. */
export const toHandPoints = (points: Point[], aspect: number): HandPoints =>
  points.map((p) => [p.x * aspect, p.y, p.z * aspect].map((v) => Math.round(v * 1e4) / 1e4))

/** The hand's shape with its position and size removed. */
function features(points: HandPoints): number[] {
  const [wx, wy] = points[0]
  const rel = points.map(([x, y]) => [x - wx, y - wy])
  const size = Math.max(...rel.map(([x, y]) => Math.hypot(x, y))) || 1
  return rel.flatMap(([x, y]) => [x / size, y / size])
}

function rotate(f: number[], deg: number): number[] {
  const cos = Math.cos((deg * Math.PI) / 180)
  const sin = Math.sin((deg * Math.PI) / 180)
  return f.map((v, i) => (i % 2 ? f[i - 1] * sin + v * cos : v * cos - f[i + 1] * sin))
}

// Plain loop: this runs about 19,000 times per camera frame.
function distance(a: number[], b: number[]): number {
  let sum = 0
  for (let i = 0; i < a.length; i++) sum += (a[i] - b[i]) ** 2
  return Math.sqrt(sum)
}

export const indexSamples = (samples: HandSample[]): IndexedSample[] =>
  samples.map((s) => ({ signId: s.sign_id, features: features(s.points) }))

export function recognise(points: HandPoints, index: IndexedSample[]): Guess | null {
  const query = features(points)
  const mirrored = query.map((v, i) => (i % 2 ? v : -v)) // left and right hands match the same samples
  const views = TILTS_DEG.flatMap((deg) => [rotate(query, deg), rotate(mirrored, deg)])

  const nearest = index
    .map((s) => ({ signId: s.signId, d: Math.min(...views.map((v) => distance(v, s.features))) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, NEIGHBOURS)
    .filter((n) => n.d <= MAX_DISTANCE)
  if (!nearest.length) return null

  const votes = new Map<string, number>()
  for (const n of nearest) votes.set(n.signId, (votes.get(n.signId) ?? 0) + 1)
  const [signId, count] = [...votes].reduce((a, b) => (b[1] > a[1] ? b : a)) // ties go to the closest
  return { signId, confidence: count / NEIGHBOURS }
}
