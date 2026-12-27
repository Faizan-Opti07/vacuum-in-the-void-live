/*
 * Where every joint of Mano the kitten is, in three dimensions. Forward is x, up is y and his right side is z.
 * The ground is at y = 0. One unit is a little more than one pixel.
 */
import type { KittenMood } from './kittenWalk'

export type Vec3 = [number, number, number]

/** `raise` lifts a front paw to his mouth, `wrap` curls his tail around him, `pitch` tips the whole kitten back. */
interface Pose { hipX: number; hipY: number; chestX: number; chestY: number; headX: number; headY: number; nod: number; tail: number; bend: number; wrap: number; hind: number; front: number; hindY: number; frontY: number; wide: number; raise: number; pitch: number }
const stand: Pose = { hipX: -6.5, hipY: 10.8, chestX: 5, chestY: 11, headX: 11, headY: 18.5, nod: 0, tail: 1.15, bend: 0.12, wrap: 0, hind: -7, front: 5.5, hindY: 0, frontY: 0, wide: 3, raise: 0, pitch: 0 }
const sit: Pose = { ...stand, hipX: -4.5, hipY: 6.3, chestX: 1.8, chestY: 12, headX: 4.6, headY: 20.8, tail: -0.35, bend: 0.06, wrap: 0.42, hind: 1, front: 5.4, wide: 4.4 }
const crouch: Pose = { ...stand, hipX: -7, hipY: 8, chestX: 4, chestY: 7.2, headX: 10.5, headY: 13.5, nod: 0.12, tail: 0.3, bend: 0.1, hind: -5, front: 7.5, wide: 3.6 }
const poses: Record<KittenMood, Pose> = {
  walk: stand,
  ready: crouch,
  leap: { ...stand, hipY: 11, chestY: 12.5, headX: 12, headY: 19.5, nod: 0.05, tail: -0.1, bend: 0.1, hind: -14.5, hindY: 5, front: 12.5, frontY: 9, pitch: 0.42 },
  fall: { ...stand, hipY: 12, chestY: 11, headX: 12, headY: 18, nod: -0.05, tail: 0.75, bend: 0.12, hind: -9, hindY: 6, front: 10.5, frontY: 1.5, pitch: -0.3 },
  land: { ...crouch, hipY: 9.5, front: 6.5, tail: 0.9 },
  sit,
  purr: { ...sit, nod: 0.16 },
  love: { ...sit, chestY: 12.6, headY: 21.8, nod: 0.36 }, // He looks up after his heart.
  wash: { ...sit, headX: 5.6, headY: 18.6, nod: -0.42, raise: 1 },
  play: { ...stand, hipX: -6, hipY: 11.5, chestX: 5, chestY: 6.8, headX: 11.5, headY: 13.2, nod: 0.3, tail: 1.35, front: 10.5, hind: -6.5, wide: 3.8 },
  nap: { ...stand, hipX: -5, hipY: 5.4, chestX: 3.6, chestY: 4.9, headX: 8.6, headY: 8.2, nod: -0.22, tail: -0.35, bend: 0.05, wrap: 0.4, hind: -1, front: 9, wide: 4.6 },
}

const STANCE = 0.6 // Share of a step in which a paw is on the ground.
const TAIL_LINKS = 6
const LINK = 3.5

/** The joint between two bones of these lengths. `forward` says to which side it bends. */
function joint(a: Vec3, b: Vec3, upper: number, lower: number, forward: 1 | -1): Vec3 {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const far = Math.min(upper + lower - 0.05, Math.max(0.5, Math.hypot(dx, dy, b[2] - a[2])))
  const along = (upper * upper - lower * lower + far * far) / (2 * far)
  const out = Math.sqrt(Math.max(0, upper * upper - along * along)) * forward
  const flat = Math.hypot(dx, dy) || 1
  const k = along / far
  return [a[0] + dx * k + (-dy / flat) * out, a[1] + dy * k + (dx / flat) * out, a[2] + (b[2] - a[2]) * k]
}

export interface KittenBody {
  /** Hip, chest and head, then four knees, four paws and the tail from its root to its tip. */
  joints: Vec3[]
  /** Turn and nod of the head. */
  turn: number
  nod: number
  /** 0 open, 1 shut, 2 happy. */
  eyes: 0 | 1 | 2
}
export const JOINTS = 11 + TAIL_LINKS + 1

export function createKittenPose() {
  const pose = { ...stand }
  let time = 0
  let step = 0
  let walking = 0
  let blink = 2
  let turn = 0

  /** `speed` is in units per second; `look` is where his head should turn, seen from his body. */
  return (mood: KittenMood, speed: number, look: number, seconds: number): KittenBody => {
    const quick = mood === 'leap' || mood === 'fall' || mood === 'land' || mood === 'ready'
    const ease = 1 - Math.exp(-seconds * (quick ? 17 : 8))
    const goal = poses[mood]
    for (const key of Object.keys(pose) as Array<keyof Pose>) pose[key] += (goal[key] - pose[key]) * ease
    const reach = 3 + Math.min(3, speed / 26)
    walking += ((mood === 'walk' ? Math.min(1, speed / 14) : 0) - walking) * (1 - Math.exp(-seconds * 10))
    time += seconds
    step = (step + (seconds * speed * STANCE) / (2 * reach)) % 1
    turn += (Math.max(-0.75, Math.min(0.75, look)) - turn) * (1 - Math.exp(-seconds * 7))
    blink -= seconds
    if (blink < -0.13) blink = 1.4 + Math.random() * 3.5

    const beat = step * Math.PI * 4
    const breath = Math.sin(time * (mood === 'nap' ? 1.4 : 2.6)) * (mood === 'nap' ? 0.35 : 0.14)
    const wiggle = mood === 'play' || mood === 'ready' ? Math.sin(time * 17) * 0.8 : 0
    const bob = Math.sin(beat) * 0.45 * walking
    const hip: Vec3 = [pose.hipX, pose.hipY + bob + breath * 0.5, wiggle]
    const chest: Vec3 = [pose.chestX, pose.chestY - bob * 0.6 + breath, Math.sin(step * Math.PI * 2) * 0.3 * walking]
    const lick = Math.sin(time * 6.5) * pose.raise
    const head: Vec3 = [pose.headX, pose.headY + Math.sin(beat + 1) * 0.4 * walking + breath * 0.6, 0]

    const paw = (rest: number, up: number, z: number, offset: number): Vec3 => {
      const at = (step + offset) % 1
      const swing = Math.max(0, (at - STANCE) / (1 - STANCE))
      const smooth = swing * swing * (3 - 2 * swing)
      const along = at < STANCE ? reach - (2 * reach * at) / STANCE : -reach + 2 * reach * smooth
      return [rest + along * walking, 1.3 + up + Math.sin(Math.PI * swing) * 2.8 * walking, z]
    }
    const paws = [paw(pose.hind, pose.hindY, pose.wide, 0), paw(pose.hind, pose.hindY, -pose.wide, 0.5), paw(pose.front, pose.frontY, 2.5, 0.25), paw(pose.front, pose.frontY, -2.5, 0.75)]
    const mouth: Vec3 = [head[0] + 7.2, head[1] - 5.4 + lick * 1.1, 2.6 + lick * 0.6]
    paws[2] = paws[2].map((value, i) => value + (mouth[i] - value) * pose.raise) as Vec3
    const thigh = Math.min(3.4, pose.wide)
    const tops: Vec3[] = [[hip[0], hip[1] - 1, thigh + wiggle], [hip[0], hip[1] - 1, wiggle - thigh], [chest[0] + 0.6, chest[1] - 1.5, 2.6], [chest[0] + 0.6, chest[1] - 1.5, -2.6]]
    const knees = tops.map((top, i) => joint(top, paws[i], i < 2 ? 5.6 : 5.4, i < 2 ? 6 : 5.6, i < 2 ? 1 : -1))

    // His tail: up like a flag when he walks, and around his feet when he sits
    const tail: Vec3[] = [[hip[0] - 4.6, hip[1] + (pose.tail > 0 ? 2.2 : 0), wiggle]]
    let rise = pose.tail
    let round = 0
    for (let i = 0; i < TAIL_LINKS; i++) {
      const sway = Math.sin(time * (mood === 'play' ? 7 : 2.1) - i * 0.6)
      rise += pose.bend + sway * 0.03
      round += pose.wrap + sway * (0.09 - pose.wrap * 0.1)
      const [x, y, z] = tail[i]
      tail.push([x - Math.cos(rise) * Math.cos(round) * LINK, Math.max(1.5, y + Math.sin(rise) * LINK), z + Math.cos(rise) * Math.sin(round) * LINK])
    }

    const cos = Math.cos(pose.pitch)
    const sin = Math.sin(pose.pitch)
    const tip = ([x, y, z]: Vec3): Vec3 => [x * cos - (y - 11) * sin, 11 + x * sin + (y - 11) * cos, z]
    return {
      joints: [hip, chest, head, ...knees, ...paws, ...tail].map(tip),
      turn: turn + (mood === 'nap' ? 0 : Math.sin(time * 0.7) * 0.1),
      nod: pose.nod + pose.pitch * 0.5 + lick * 0.12,
      eyes: mood === 'purr' || mood === 'love' ? 2 : mood === 'nap' || mood === 'wash' || blink < 0 ? 1 : 0,
    }
  }
}
