// Synthetic 21-point hands in MediaPipe landmark order, built from joint bend angles.
// Used as deterministic test fixtures and for the landing-page skeleton illustration.
import { mirrorHands, type Finger, type Hand } from './engine'

/** Bend in degrees at each joint: thumb [MCP, IP], fingers [MCP, PIP, DIP]. */
export type Pose = Record<Finger, number[]>

const STRAIGHT = [0, 0, 0]
const CURLED = [90, 100, 60]
export const POSES = {
  open: { thumb: [5, 5], index: STRAIGHT, middle: STRAIGHT, ring: STRAIGHT, pinky: STRAIGHT },
  aslA: { thumb: [8, 8], index: CURLED, middle: CURLED, ring: CURLED, pinky: CURLED },
  aslB: { thumb: [70, 80], index: STRAIGHT, middle: STRAIGHT, ring: STRAIGHT, pinky: STRAIGHT },
} satisfies Record<string, Pose>

type V = [number, number, number]
const along = (p: V, d: V, k: number): V => [p[0] + d[0] * k, p[1] + d[1] * k, p[2] + d[2] * k]
const unit = (a: V): V => {
  const l = Math.hypot(...a)
  return [a[0] / l, a[1] / l, a[2] / l]
}

/** Walk a joint chain; each segment turns from `dir` toward `bend` (⟂ dir) by the accumulated bend. */
function chain(start: V, dir: V, bend: V, bends: number[], lengths: number[]): V[] {
  const out: V[] = []
  let p = start
  let phi = 0
  lengths.forEach((len, i) => {
    phi += (bends[i] * Math.PI) / 180
    p = along(along(p, dir, len * Math.cos(phi)), bend, len * Math.sin(phi))
    out.push(p)
  })
  return out
}

/** Palm toward the camera, fingers up: image y grows downward, z toward the camera is negative. */
export function makeHand(pose: Pose, handedness: 'Left' | 'Right' = 'Right'): Hand {
  const wrist: V = [0.5, 0.85, 0]
  const cmc: V = [0.57, 0.8, 0]
  const thumbDir = unit([0.07, -0.08, 0])
  const acrossPalm = unit([-0.08, -0.07, 0]) // in the palm plane, toward the pinky
  const thumbMcp = along(cmc, thumbDir, 0.06)
  const pts: V[] = [wrist, cmc, thumbMcp, ...chain(thumbMcp, thumbDir, acrossPalm, pose.thumb, [0.04, 0.03])]

  const mcps: [Finger, V][] = [
    ['index', [0.56, 0.62, 0]], ['middle', [0.5, 0.6, 0]], ['ring', [0.445, 0.615, 0]], ['pinky', [0.395, 0.645, 0]],
  ]
  for (const [finger, mcp] of mcps) {
    const dir = unit([mcp[0] - wrist[0], mcp[1] - wrist[1], 0])
    pts.push(mcp, ...chain(mcp, dir, [0, 0, -1], pose[finger], [0.075, 0.045, 0.035]))
  }

  const right: Hand = { handedness: 'Right', points: pts.map(([x, y, z]) => ({ x, y, z })) }
  return handedness === 'Right' ? right : mirrorHands([right])[0] // a left hand is a mirrored right hand
}
