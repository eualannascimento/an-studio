import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useHistory } from '../lib/history'

describe('useHistory', () => {
  it('desfaz e refaz passos confirmados', () => {
    const { result } = renderHook(() => useHistory({ n: 0 }))
    act(() => result.current.set({ n: 1 }))
    act(() => result.current.set({ n: 2 }))
    act(() => result.current.undo())
    expect(result.current.state.n).toBe(1)
    act(() => result.current.redo())
    expect(result.current.state.n).toBe(2)
  })
  it('agrupa mudanças ao vivo (arrastar/slider) em um passo', () => {
    const { result } = renderHook(() => useHistory({ n: 0 }))
    act(() => { result.current.set({ n: 1 }, false); result.current.set({ n: 5 }, false); result.current.set({ n: 9 }, false); result.current.end() })
    act(() => result.current.undo())
    expect(result.current.state.n).toBe(0)
    expect(result.current.canUndo).toBe(false)
  })
  it('nova edição apaga o refazer', () => {
    const { result } = renderHook(() => useHistory({ n: 0 }))
    act(() => result.current.set({ n: 1 }))
    act(() => result.current.undo())
    act(() => result.current.set({ n: 7 }))
    expect(result.current.canRedo).toBe(false)
  })
})
