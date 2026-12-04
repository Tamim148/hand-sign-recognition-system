import { describe, expect, it } from 'vitest'
import type { GeometricRules } from '../api'
import { evaluateSign, fingerFlexion, initialCoach, mirrorHands, stepCoach, type Evaluation } from './engine'
import { POSES, makeHand } from './synthetic'

// Rules exactly as seeded by backend `seed_opensign` for asl_alpha_a / asl_alpha_b.
const ASL_A: GeometricRules = {
  schema_version: 1, handedness_required: 1, dwell_ms: 600,
  finger_flexion_deg: {
    thumb: { min: 0, max: 35, fix_code: 'THUMB_ALONGSIDE_INDEX' },
    index: { min: 145, max: 180, fix_code: 'CURL_INDEX_TIGHT' },
  },
}
const ASL_B: GeometricRules = {
  schema_version: 1, handedness_required: 1, dwell_ms: 600,
  finger_flexion_deg: { thumb: { min: 90, max: 170, fix_code: 'TUCK_THUMB_ACROSS_PALM' } },
}
const BDSL_TWO_HANDS: GeometricRules = { schema_version: 1, handedness_required: 2, dwell_ms: 600 }

describe('fingerFlexion', () => {
  it('is ~0° for a straight finger and >145° for a tight curl', () => {
    const open = fingerFlexion(makeHand(POSES.open).points)
    const fist = fingerFlexion(makeHand(POSES.aslA).points)
    expect(open.index).toBeLessThan(10)
    expect(fist.index).toBeGreaterThan(145)
  })
})

describe('evaluateSign', () => {
  it('passes a correct ASL A and a correct ASL B', () => {
    expect(evaluateSign([makeHand(POSES.aslA)], ASL_A, false)).toMatchObject({ passed: true, fix: null })
    expect(evaluateSign([makeHand(POSES.aslB)], ASL_B, false)).toMatchObject({ passed: true, fix: null })
  })

  it('names the thumb fix for an A with the thumb tucked', () => {
    const ev = evaluateSign([makeHand({ ...POSES.aslA, thumb: POSES.aslB.thumb })], ASL_A, false)
    expect(ev.passed).toBe(false)
    expect(ev.fix).toBe('THUMB_ALONGSIDE_INDEX')
    expect(ev.fingers).toEqual({ thumb: false, index: true })
  })

  it('names the thumb fix for a B with the thumb sticking out', () => {
    const ev = evaluateSign([makeHand({ ...POSES.aslB, thumb: POSES.aslA.thumb })], ASL_B, false)
    expect(ev.fix).toBe('TUCK_THUMB_ACROSS_PALM')
  })

  it('gives exactly one fix — the highest-priority (thumb first) — when several fingers are wrong', () => {
    const ev = evaluateSign([makeHand(POSES.open)], ASL_A, false)
    expect(ev.fingers).toEqual({ thumb: true, index: false }) // open thumb is straight, so only index fails
    expect(ev.fix).toBe('CURL_INDEX_TIGHT')
    const both = evaluateSign([makeHand({ ...POSES.open, thumb: POSES.aslB.thumb })], ASL_A, false)
    expect(both.fix).toBe('THUMB_ALONGSIDE_INDEX')
  })

  it('scores handshape partially instead of all-or-nothing', () => {
    const ev = evaluateSign([makeHand({ ...POSES.aslA, thumb: POSES.aslB.thumb })], ASL_A, false)
    expect(ev.scores.handshape).toBeGreaterThan(0)
    expect(ev.scores.handshape).toBeLessThan(1)
    expect(evaluateSign([makeHand(POSES.aslA)], ASL_A, false).scores.handshape).toBe(1)
  })

  it('asks for hands when too few are visible', () => {
    expect(evaluateSign([], ASL_A, false)).toMatchObject({ passed: false, fix: 'SHOW_HAND', scores: { handshape: null } })
    expect(evaluateSign([makeHand(POSES.open)], BDSL_TWO_HANDS, false).fix).toBe('SHOW_BOTH_HANDS')
    expect(evaluateSign([makeHand(POSES.open), makeHand(POSES.open, 'Left')], BDSL_TWO_HANDS, false).passed).toBe(true)
  })
})

describe('left-handed mirror mode', () => {
  it('mirrorHands reflects x and swaps handedness, and is its own inverse', () => {
    const right = makeHand(POSES.aslA)
    const [left] = mirrorHands([right])
    expect(left.handedness).toBe('Left')
    expect(left.points[4].x).toBeCloseTo(-right.points[4].x)
    expect(mirrorHands([left])[0]).toEqual(right)
  })

  it('scores a left hand in mirror mode exactly like the same shape on a right hand', () => {
    for (const [rules, pose] of [[ASL_A, POSES.aslA], [ASL_B, POSES.aslB], [ASL_A, POSES.open]] as const) {
      const right = evaluateSign([makeHand(pose)], rules, false)
      const left = evaluateSign(mirrorHands([makeHand(pose)]), rules, true)
      expect(left).toEqual(right)
    }
  })

  it('coaches the dominant hand: the left hand in mirror mode, the right hand otherwise', () => {
    const hands = [makeHand(POSES.open, 'Right'), ...mirrorHands([makeHand(POSES.aslA)])]
    expect(evaluateSign(hands, ASL_A, true).passed).toBe(true)
    expect(evaluateSign(hands, ASL_A, false).passed).toBe(false)
  })
})

describe('stepCoach (one fix at a time + dwell)', () => {
  const fail = (fix: string): Evaluation => ({ passed: false, fix, scores: { handshape: 0.5 }, fingers: {}, flexion: {}, handIndex: 0 })
  const pass: Evaluation = { passed: true, fix: null, scores: { handshape: 1 }, fingers: {}, flexion: {}, handIndex: 0 }
  const run = (steps: [Evaluation, number][], dwell = 600) =>
    steps.reduce((s, [ev, t]) => stepCoach(s, ev, t, dwell), initialCoach)

  it('only shows a fix after it has been stable for 600ms', () => {
    expect(run([[fail('A'), 0], [fail('A'), 599]]).shownFix).toBeNull()
    expect(run([[fail('A'), 0], [fail('A'), 600]]).shownFix).toBe('A')
  })

  it('ignores a fix that flickers in for less than 600ms', () => {
    const s = run([[fail('A'), 0], [fail('A'), 700], [fail('B'), 800], [fail('A'), 900], [fail('A'), 1600]])
    expect(s.shownFix).toBe('A')
  })

  it('completes after the pose is held for the dwell time, and a break resets the dwell', () => {
    expect(run([[pass, 0], [pass, 599]]).done).toBe(false)
    expect(run([[pass, 0], [pass, 600]]).done).toBe(true)
    expect(run([[pass, 0], [fail('A'), 300], [pass, 400], [pass, 900]]).done).toBe(false)
  })

  it('stays done once matched', () => {
    expect(run([[pass, 0], [pass, 600], [fail('A'), 700]]).done).toBe(true)
  })
})
