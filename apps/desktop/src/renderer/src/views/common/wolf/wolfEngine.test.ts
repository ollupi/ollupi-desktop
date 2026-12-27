import { expect, it } from 'vitest'
import { ballRadius, playPeriod } from './ball'
import { evaluateWolfPose, renderWolf, WolfAnimator, type WolfState } from './wolfEngine'

// Capture the coloured eye paths without depending on a browser canvas in Vitest.
function eyes(state: WolfState, facing: number) {
  const marks: { x: number; color: string; path: string }[] = []
  let x = 0
  function record(color: string, path: string) {
    if (color === '#F2C06B' || color === '#72C5FF') marks.push({ x, color, path })
  }
  const noop = () => {}
  const ctx = {
    clearRect: noop, save: noop, restore: noop, translate: noop, scale: noop,
    beginPath: noop, closePath: noop, clip: noop, moveTo: noop, quadraticCurveTo: noop, fillText: noop,
    createLinearGradient: () => ({ addColorStop: noop }),
    ellipse: (cx: number) => { x = cx },
    arc: (cx: number) => { x = cx },
    fillStyle: '',
    strokeStyle: '',
    fill() { record(this.fillStyle, 'fill') },
    stroke() { record(this.strokeStyle, 'stroke') },
  }
  const pose = evaluateWolfPose(state, 0, 0, 0)
  renderWolf(ctx as unknown as CanvasRenderingContext2D, pose, 72, 72, { bodyYaw: facing - pose.headYaw })
  return marks.sort((a, b) => a.x - b.x)
}

it.each(['sit', 'happy', 'sleep'] as const)('matches the icon when facing forward in %s', (state) => {
  const marks = eyes(state, Math.PI / 2)
  const path = state === 'sit' ? 'fill' : 'stroke'
  expect(marks.map(m => [m.color, m.path])).toEqual([['#F2C06B', path], ['#72C5FF', path]])
  expect(marks[0]!.x).toBeLessThan(marks[1]!.x)
})

it('keeps the visible eye colour when the other eye turns away', () => {
  expect(eyes('trot', 0).map(m => m.color)).toEqual(['#F2C06B'])
  expect(eyes('trot', Math.PI).map(m => m.color)).toEqual(['#72C5FF'])
  expect(eyes('turn', -Math.PI / 2)).toEqual([])
})

it('keeps the ball above the ground and loops without a position or spin jump', () => {
  const play = (t: number) => evaluateWolfPose('play', t, 0, 0).ball!
  for (let frame = 0; frame < playPeriod * 60; frame++) {
    const ball = play(frame / 60)
    expect(ball.center.y).toBeGreaterThanOrEqual(ballRadius * (1 - ball.squash))
  }
  const end = play(playPeriod - 0.0001)
  expect(end.center).toEqual(play(0).center)
  expect(Math.cos(end.spin)).toBeCloseTo(1)
  expect(play(2).center.y).toBeGreaterThan(play(1.56).center.y)
  expect(play(2.87).center.y).toBeGreaterThan(play(3.33).center.y)
})

it('starts a fresh play cycle on entry and puts the toy away on exit', () => {
  const animator = new WolfAnimator('sit')
  const advance = () => animator.step(0.05, 0, 0)
  for (let i = 0; i < 38; i++) advance()
  animator.setState('play')
  for (let i = 0; i < 6; i++) advance()
  expect(advance().ball?.center.y).toBe(ballRadius)
  animator.setState('alert')
  for (let i = 0; i < 6; i++) advance()
  expect(advance().ball).toBeUndefined()
})
