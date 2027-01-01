import { useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { pinch, type Camera } from '../core/gesture'
import type { Point } from '../core/workspace'

export const smallScreen =
  '(max-width: 759px), (pointer: coarse) and (max-width: 900px) and (orientation: portrait), (pointer: coarse) and (max-height: 510px) and (max-width: 1000px)'

export function usePhoneViewport(compact: boolean) {
  const [typing, setTyping] = useState(false)
  useLayoutEffect(() => {
    const v = window.visualViewport
    const resize = () => {
      if (v && v.scale === 1) {
        document.documentElement.style.setProperty('--vis-h', v.height + 'px')
        document.documentElement.style.setProperty('--vis-y', v.offsetTop + 'px')
      }
    }
    const focus = () => setTyping(!!document.activeElement?.closest('.pane.focus .cm-content'))
    const blur = () => queueMicrotask(focus)
    resize()
    focus()
    window.addEventListener('resize', resize)
    v?.addEventListener('resize', resize)
    v?.addEventListener('scroll', resize)
    document.addEventListener('focusin', focus)
    document.addEventListener('focusout', blur)
    return () => {
      window.removeEventListener('resize', resize)
      v?.removeEventListener('resize', resize)
      v?.removeEventListener('scroll', resize)
      document.removeEventListener('focusin', focus)
      document.removeEventListener('focusout', blur)
    }
  }, [compact])
  return compact && typing
}

// Single touch follows the same drag path as a mouse. The second finger owns the
// camera until both fingers lift. Cancel any pending drag or wire without applying it.
export function usePinch(
  el: RefObject<HTMLDivElement | null>,
  focus: string,
  camera: Camera,
  update: (c: Camera) => void,
  cancel: () => void,
) {
  const latest = useRef({ camera, update, cancel })
  latest.current = { camera, update, cancel }
  const pinching = useRef(false)
  useLayoutEffect(() => {
    const canvas = el.current!
    if (focus) return
    const points = new Map<number, Point>()
    let initial: { camera: Camera; at: Point; fingers: [Point, Point] } | null = null
    const pair = () => Array.from(points.values()).slice(0, 2) as [Point, Point]
    const point = (e: PointerEvent) => ({ x: e.clientX, y: e.clientY })
    function start(e: PointerEvent) {
      if (
        !canvas.contains(e.target as Node) ||
        e.pointerType !== 'touch' ||
        (e.target as Element).closest('.tools,.map')
      )
        return
      points.set(e.pointerId, point(e))
      if (points.size > 1) e.stopPropagation()
      if (points.size === 2) {
        latest.current.cancel()
        const rect = canvas.getBoundingClientRect()
        initial = {
          camera: latest.current.camera,
          at: { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 },
          fingers: pair(),
        }
        pinching.current = true
        canvas.classList.add('pinching')
        for (const id of points.keys())
          if (canvas.hasPointerCapture(id) === false) canvas.setPointerCapture(id)
      }
    }
    function move(e: PointerEvent) {
      if (!points.has(e.pointerId)) return
      points.set(e.pointerId, point(e))
      if (initial && points.size === 2) {
        latest.current.update(pinch(initial.camera, initial.at, initial.fingers, pair()))
      }
    }
    function finish() {
      points.clear()
      initial = null
      pinching.current = false
      canvas.classList.remove('pinching')
    }
    function end(e: PointerEvent) {
      if (!points.delete(e.pointerId)) return
      if (points.size < 2) initial = null
      if (!points.size) finish()
    }
    window.addEventListener('pointerdown', start, true)
    window.addEventListener('pointermove', move, true)
    window.addEventListener('pointerup', end, true)
    window.addEventListener('pointercancel', end, true)
    window.addEventListener('blur', finish)
    return () => {
      window.removeEventListener('pointerdown', start, true)
      window.removeEventListener('pointermove', move, true)
      window.removeEventListener('pointerup', end, true)
      window.removeEventListener('pointercancel', end, true)
      window.removeEventListener('blur', finish)
      finish()
    }
  }, [focus, el])
  return pinching
}
