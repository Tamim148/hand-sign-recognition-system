// GeometricCoachEngine: deterministic, pure, runs inside the vision worker.
// Input is 21 hand landmarks per hand (MediaPipe order); output is a pass/fail plus at most ONE fix.
import type { GeometricRules } from '../api'

export interface Point { x: number; y: number; z: number }
export interface Hand { handedness: 'Left' | 'Right'; points: Point[] }
export type Finger = 'thumb' | 'index' | 'middle' | 'ring' | 'pinky'

/** Anatomical priority for one-fix-at-a-time (rule key order is not stable through PostgreSQL JSONB). */
export const FINGERS: Finger[] = ['thumb', 'index', 'middle', 'ring', 'pinky']

// [base start, base end, tip] landmark indices per finger.
const CHAINS: Record<Finger, [number, number, number]> = {
  thumb: [1, 2, 4], index: [0, 5, 8], middle: [0, 9, 12], ring: [0, 13, 16], pinky: [0, 17, 20],
}

export const HAND_CONNECTIONS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
]

export interface Evaluation {
  passed: boolean
  fix: string | null
  scores: { handshape: number | null }
  /** Per ruled finger: true = within range. Drives the emerald/amber joint highlights. */
  fingers: Partial<Record<Finger, boolean>>
  flexion: Partial<Record<Finger, number>>
  /** Index into the hands array that was coached, or -1. */
  handIndex: number
}

const sub = (a: Point, b: Point) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z })
function angleDeg(u: Point, v: Point): number {
  const dot = u.x * v.x + u.y * v.y + u.z * v.z
  const len = Math.hypot(u.x, u.y, u.z) * Math.hypot(v.x, v.y, v.z)
  return len === 0 ? 0 : (Math.acos(Math.min(1, Math.max(-1, dot / len))) * 180) / Math.PI
}

/**
 * Flexion = angle between the finger's base direction and its knuckle→tip direction, in [0°, 180°].
 * 0° is a straight finger; ~150°+ is a tight curl. Rotation/scale invariant, and unchanged by mirroring.
 */
export function fingerFlexion(points: Point[]): Record<Finger, number> {
  const out = {} as Record<Finger, number>
  for (const f of FINGERS) {
    const [a, b, tip] = CHAINS[f]
    out[f] = angleDeg(sub(points[b], points[a]), sub(points[tip], points[b]))
  }
  return out
}

/** Left-handed mirror: reflect across the vertical axis and swap handedness, so the left hand coaches as dominant. */
export function mirrorHands(hands: Hand[]): Hand[] {
  return hands.map((h) => ({
    handedness: h.handedness === 'Left' ? 'Right' : 'Left',
    points: h.points.map((p) => ({ x: -p.x, y: p.y, z: p.z })),
  }))
}

const MISS_TOLERANCE_DEG = 45 // score falls from 1 to 0 over this many degrees outside the range

export function evaluateSign(hands: Hand[], rules: GeometricRules, leftHanded: boolean): Evaluation {
  const required = rules.handedness_required ?? 1
  if (hands.length < required) {
    const fix = required === 2 ? 'SHOW_BOTH_HANDS' : 'SHOW_HAND'
    return { passed: false, fix, scores: { handshape: null }, fingers: {}, flexion: {}, handIndex: -1 }
  }

  const view = leftHanded ? mirrorHands(hands) : hands
  const found = view.findIndex((h) => h.handedness === 'Right')
  const handIndex = found === -1 ? 0 : found // one hand on screen: coach it whichever it is
  const flexion = fingerFlexion(view[handIndex].points)

  const fingers: Evaluation['fingers'] = {}
  const measured: Evaluation['flexion'] = {}
  const scores: number[] = []
  let fix: string | null = null
  for (const f of FINGERS) {
    const rule = rules.finger_flexion_deg?.[f]
    if (!rule) continue
    const deg = flexion[f]
    const miss = Math.max(rule.min - deg, deg - rule.max, 0)
    measured[f] = Math.round(deg)
    fingers[f] = miss === 0
    scores.push(Math.max(0, 1 - miss / MISS_TOLERANCE_DEG))
    if (miss > 0 && !fix) fix = rule.fix_code
  }

  const handshape = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null
  return { passed: fix === null, fix, scores: { handshape }, fingers, flexion: measured, handIndex }
}

// --- Temporal layer: debounce the banner and require a steady hold before a match -------------

export interface CoachState {
  shownFix: string | null
  candidate: string | null
  candidateSince: number
  holdSince: number | null
  done: boolean
}
export const initialCoach: CoachState = { shownFix: null, candidate: null, candidateSince: 0, holdSince: null, done: false }
export const FIX_DEBOUNCE_MS = 600

export function stepCoach(s: CoachState, ev: Evaluation, now: number, dwellMs: number): CoachState {
  if (s.done) return s
  if (ev.passed) {
    const holdSince = s.holdSince ?? now
    return { ...s, candidate: null, holdSince, done: now - holdSince >= dwellMs }
  }
  const fresh = ev.fix !== s.candidate
  const candidateSince = fresh ? now : s.candidateSince
  const stable = now - candidateSince >= FIX_DEBOUNCE_MS
  return { ...s, holdSince: null, candidate: ev.fix, candidateSince, shownFix: stable ? ev.fix : s.shownFix }
}
