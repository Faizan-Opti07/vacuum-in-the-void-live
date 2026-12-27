/* What the network drawing is given, and the parts of it that need no page. */

export type Shape = 'pc' | 'laptop' | 'switch' | 'router' | 'server' | 'firewall' | 'database'
export interface Point { x: number; y: number }
export interface DrawnDevice extends Point {
  id: string
  shape: Shape
  name: string
  /** Small text under the name, usually addresses. */
  lines: string[]
  /** What a screen reader says. */
  label: string
  /** A state worth seeing, such as "taken over". */
  mark?: { text: string; tone: 'red' | 'orange' | 'green' }
}
export interface DrawnCable { id: string; a: string; b: string; label: string; lit?: boolean }

export const HOP_MS = 420
/** The kind of a device that is dragged from the buttons onto the table. */
export const DRAG_TYPE = 'text/lan-device'

/** Keeps a device and its labels on the table. */
export const onTable = ({ x, y }: Point, width: number, height: number): Point => ({
  x: Math.round(Math.max(48, Math.min(width - 60, x))),
  y: Math.round(Math.max(48, Math.min(height - 70, y))),
})
