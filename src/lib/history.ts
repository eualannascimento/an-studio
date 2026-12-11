import { useCallback, useRef, useState } from 'react'

/** Undo/redo for one state object. `commit=false` = live change (drag, slider), merged into a single step. */
export function useHistory<T>(initial: T) {
  const cur = useRef(initial)
  const past = useRef<T[]>([])
  const future = useRef<T[]>([])
  const live = useRef(false)
  const [, render] = useState(0)
  const show = (v: T) => { cur.current = v; render(n => n + 1) }

  const set = useCallback((next: T | ((s: T) => T), commit = true) => {
    const v = typeof next === 'function' ? (next as (s: T) => T)(cur.current) : next
    if (!live.current) { past.current = [...past.current.slice(-49), cur.current]; future.current = [] }
    live.current = !commit
    show(v)
  }, [])
  const end = useCallback(() => { live.current = false }, [])
  const undo = useCallback(() => {
    const p = past.current.pop(); if (p === undefined) return
    future.current.push(cur.current); live.current = false; show(p)
  }, [])
  const redo = useCallback(() => {
    const f = future.current.pop(); if (f === undefined) return
    past.current.push(cur.current); live.current = false; show(f)
  }, [])
  const reset = useCallback((v: T) => { past.current = []; future.current = []; live.current = false; show(v) }, [])
  return { state: cur.current, set, end, undo, redo, reset, canUndo: past.current.length > 0, canRedo: future.current.length > 0 }
}
