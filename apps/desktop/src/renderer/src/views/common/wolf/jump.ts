export type WolfPoint = { x: number; y: number }

// Coordinates are the top left of a 72px canvas, measured in the viewport.
// Compress at the feet, spring into a ballistic arc, then absorb the landing.
export function wolfJump(from: WolfPoint, to: WolfPoint, elapsedMs: number) {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const duration = Math.min(620, 320 + Math.hypot(dx, dy) * 0.4)
  // Set the apex relative to the higher perch. A long upward leap still
  // descends onto the row, even when it is near the top of the screen.
  const clearance = Math.min(68, 0.11 * Math.abs(dx) + 18, Math.max(0, Math.min(from.y, to.y) - 8))
  const height = ((Math.sqrt(clearance) + Math.sqrt(clearance + Math.abs(dy))) / 2) ** 2
  const flight = (elapsedMs - 115) / duration
  const t = Math.max(0, Math.min(1, flight))
  const arc = 4 * t * (1 - t)
  const land = Math.max(0, (elapsedMs - 115 - duration) / 175)
  const squash = flight < 0 ? Math.sin(Math.PI * elapsedMs / 115) * 0.14
    : land < 1 ? Math.sin(land * Math.PI * 2) * Math.exp(-land * 3) * 0.21 : 0
  return {
    x: from.x + dx * t,
    y: from.y + dy * t - height * arc,
    scaleX: 1 + squash + 0.06 * arc,
    scaleY: 1 - squash - 0.05 * arc,
    phase: flight < 0 ? 'wake' : flight < 1 ? 'trot' : 'happy',
    done: land >= 1,
  } as const
}
