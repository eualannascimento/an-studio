import { describe, expect, it } from 'vitest'
import { DEFAULT_BRAND, loadBrand } from '../lib/brand'
import { wrap } from '../lib/image'

const ctx = { measureText: (s: string) => ({ width: s.length * 10 }) } as unknown as CanvasRenderingContext2D

describe('wrap', () => {
  it('quebra por largura e respeita \\n', () => {
    expect(wrap(ctx, 'um dois tres quatro', 90)).toEqual(['um dois', 'tres', 'quatro'])
    expect(wrap(ctx, 'a\nb', 500)).toEqual(['a', 'b'])
  })
  it('palavra maior que a linha não some', () => {
    expect(wrap(ctx, 'supercalifragilistico', 50)).toEqual(['supercalifragilistico'])
  })
})

describe('marca', () => {
  it('mescla dados salvos antigos com campos novos', () => {
    localStorage.setItem('an-studio-brand', JSON.stringify({ handle: '@x' }))
    const b = loadBrand()
    expect(b.handle).toBe('@x')
    expect(b.markType).toBe(DEFAULT_BRAND.markType)
  })
  it('JSON corrompido volta ao padrão', () => {
    localStorage.setItem('an-studio-brand', '{oops')
    expect(loadBrand()).toEqual(DEFAULT_BRAND)
  })
})
