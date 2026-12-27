import { expect, it } from 'vitest'
import { wolfJump } from './jump'

const perch = { x: 680, y: 660 }
const row = { x: 100, y: 88 }

it.each([[perch, row], [row, perch]])('crouches, clears the higher perch and settles at the destination', (from, to) => {
  const frames = Array.from({ length: 100 }, (_, i) => wolfJump(from, to, i * 10))
  expect(frames[0]).toMatchObject({ ...from, phase: 'wake' })
  expect(frames[6]!.scaleY).toBeLessThan(1)
  const peak = Math.min(...frames.map(frame => frame.y))
  expect(peak).toBeGreaterThanOrEqual(0)
  expect(peak).toBeLessThan(row.y - 40)
  expect(frames.at(-1)).toMatchObject({ ...to, phase: 'happy', scaleX: 1, scaleY: 1, done: true })
})

it('lands on the updated position when the timeline moves', () => {
  const moved = { x: 65, y: 318 }
  expect(wolfJump(perch, moved, 760)).toMatchObject(moved)
})
