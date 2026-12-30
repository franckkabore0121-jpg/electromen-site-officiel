import { useEffect, useRef } from 'react'
import { usePrefersReducedMotion } from './useScrollReveal'

/**
 * Provides smooth, GPU-accelerated subtle sway/tilt linked to:
 * - Desktop: mouse movement over the element (3D perspective rotateX/rotateY + lift)
 * - Mobile: scroll-linked gentle sway and optional DeviceOrientationEvent tilt
 * Updates CSS custom properties directly via requestAnimationFrame to avoid React re-renders.
 * Strictly disabled when prefers-reduced-motion: reduce is active.
 */
export function useTiltMotion<T extends HTMLElement>(options?: {
  maxRotateDeg?: number
  maxScrollShiftPx?: number
}) {
  const ref = useRef<T | null>(null)
  const prefersReducedMotion = usePrefersReducedMotion()
  const maxRotate = options?.maxRotateDeg ?? 7
  const maxScrollShift = options?.maxScrollShiftPx ?? 10

  useEffect(() => {
    const el = ref.current
    if (!el) return

    const reset = () => {
      el.style.setProperty('--tilt-rx', '0deg')
      el.style.setProperty('--tilt-ry', '0deg')
      el.style.setProperty('--tilt-ty', '0px')
      el.style.setProperty('--tilt-tx', '0px')
    }

    if (prefersReducedMotion) {
      reset()
      return
    }

    let rafId = 0
    let targetRx = 0
    let targetRy = 0
    let targetTx = 0
    let targetTy = 0
    let pointerActive = false
    let orientationActive = false

    const apply = () => {
      rafId = 0
      el.style.setProperty('--tilt-rx', `${targetRx.toFixed(2)}deg`)
      el.style.setProperty('--tilt-ry', `${targetRy.toFixed(2)}deg`)
      el.style.setProperty('--tilt-tx', `${targetTx.toFixed(2)}px`)
      el.style.setProperty('--tilt-ty', `${targetTy.toFixed(2)}px`)
    }

    const schedule = () => {
      if (!rafId) rafId = window.requestAnimationFrame(apply)
    }

    const isFinePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches

    const onPointerMove = (event: PointerEvent) => {
      if (!isFinePointer || event.pointerType !== 'mouse') return
      const rect = el.getBoundingClientRect()
      if (rect.width === 0 || rect.height === 0) return
      pointerActive = true
      const nx = (event.clientX - rect.left) / rect.width - 0.5
      const ny = (event.clientY - rect.top) / rect.height - 0.5
      targetRy = nx * maxRotate * 2
      targetRx = -ny * maxRotate * 2
      targetTx = nx * 6
      targetTy = ny * 5
      schedule()
    }

    const onPointerLeave = () => {
      pointerActive = false
      targetRx = 0
      targetRy = 0
      targetTx = 0
      targetTy = 0
      schedule()
    }

    const onScroll = () => {
      if (pointerActive || orientationActive) return
      const rect = el.getBoundingClientRect()
      const viewportH = window.innerHeight || 1
      const progress = (rect.top + rect.height * 0.5) / viewportH - 0.5
      const clamped = Math.max(-1, Math.min(1, progress))
      targetTy = clamped * maxScrollShift
      targetRx = clamped * (maxRotate * 0.55)
      targetRy = clamped * 1.4
      targetTx = 0
      schedule()
    }

    const onDeviceOrientation = (event: DeviceOrientationEvent) => {
      if (pointerActive) return
      if (event.gamma === null && event.beta === null) return
      orientationActive = true
      const gamma = Math.max(-25, Math.min(25, event.gamma ?? 0))
      const beta = Math.max(-25, Math.min(25, (event.beta ?? 45) - 45))
      targetRy = (gamma / 25) * maxRotate
      targetRx = -(beta / 25) * (maxRotate * 0.8)
      targetTx = (gamma / 25) * 6
      targetTy = (beta / 25) * 5
      schedule()
    }

    if (isFinePointer) {
      el.addEventListener('pointermove', onPointerMove, { passive: true })
      el.addEventListener('pointerleave', onPointerLeave, { passive: true })
    }

    window.addEventListener('scroll', onScroll, { passive: true })

    // Only auto-listen when browser exposes DeviceOrientationEvent without blocking permission prompt
    const canAutoListenOrientation =
      !isFinePointer &&
      typeof window.DeviceOrientationEvent !== 'undefined' &&
      typeof (window.DeviceOrientationEvent as unknown as { requestPermission?: unknown })
        .requestPermission !== 'function'

    if (canAutoListenOrientation) {
      window.addEventListener('deviceorientation', onDeviceOrientation, { passive: true })
    }

    onScroll()

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      if (isFinePointer) {
        el.removeEventListener('pointermove', onPointerMove)
        el.removeEventListener('pointerleave', onPointerLeave)
      }
      window.removeEventListener('scroll', onScroll)
      if (canAutoListenOrientation) {
        window.removeEventListener('deviceorientation', onDeviceOrientation)
      }
    }
  }, [prefersReducedMotion, maxRotate, maxScrollShift])

  return ref
}
