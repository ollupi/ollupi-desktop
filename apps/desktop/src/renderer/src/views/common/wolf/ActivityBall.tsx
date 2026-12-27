import { useLayoutEffect, useRef } from 'react'
import type { BallSymbol } from './ball'
import { renderBall } from './wolfEngine'

/** The same ball as the companion's, without a second wolf simulation. */
export function ActivityBall({ symbol, label, size = 18 }: { symbol: BallSymbol; label?: string; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = canvas.height = Math.round(size * dpr)
    ctx.scale(dpr, dpr)
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0
    const paint = () => {
      cancelAnimationFrame(frame)
      ctx.clearRect(0, 0, size, size)
      const spin = motion.matches ? 0 : performance.now() / 400
      renderBall(ctx, size / 2, size / 2, size * 0.465, symbol, spin)
      if (!motion.matches) frame = requestAnimationFrame(paint)
    }
    paint()
    motion.addEventListener('change', paint)
    return () => {
      cancelAnimationFrame(frame)
      motion.removeEventListener('change', paint)
    }
  }, [symbol, size])
  return (
    <canvas ref={ref} role={label ? 'img' : undefined} aria-label={label} aria-hidden={!label}
      style={{ width: size, height: size, scale: symbol === 'think' ? 0.83 : 1 }}
      className="max-w-none shrink-0 transition-transform duration-160 ease-standard motion-reduce:transition-none" />
  )
}
