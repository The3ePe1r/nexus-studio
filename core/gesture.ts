import { clamp, type Point } from './workspace'
export type Camera = { zoom: number; center: Point }
type Fingers = [Point, Point]
const middle = ([a, b]: Fingers) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
const span = ([a, b]: Fingers) => Math.max(1, Math.hypot(a.x - b.x, a.y - b.y))

// Keep the world point between the fingers fixed even when the midpoint moves.
export function pinch(start: Camera, origin: Point, before: Fingers, now: Fingers): Camera {
  const zoom = clamp((start.zoom * span(now)) / span(before), 0.14, 2.1)
  const from = middle(before),
    to = middle(now)
  return {
    zoom,
    center: {
      x: start.center.x + (from.x - origin.x) / start.zoom - (to.x - origin.x) / zoom,
      y: start.center.y + (from.y - origin.y) / start.zoom - (to.y - origin.y) / zoom,
    },
  }
}
