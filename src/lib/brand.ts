export type Brand = {
  name: string
  handle: string
  ink: string
  paper: string
  accent: string
  font: string
  watermark: boolean
  watermarkPos: 'br' | 'bl' | 'tr' | 'tl'
}

export const DEFAULT_BRAND: Brand = {
  name: 'Alan Nascimento',
  handle: '@eualannascimento',
  ink: '#0E0E0F',
  paper: '#F2EFE8',
  accent: '#FF5A1F',
  font: '-apple-system, "SF Pro Display", "Helvetica Neue", Arial, sans-serif',
  watermark: true,
  watermarkPos: 'br',
}

const KEY = 'an-studio-brand'
export const loadBrand = (): Brand => {
  try { return { ...DEFAULT_BRAND, ...JSON.parse(localStorage.getItem(KEY) || '{}') } } catch { return DEFAULT_BRAND }
}
export const saveBrand = (b: Brand) => localStorage.setItem(KEY, JSON.stringify(b))

/** Formatos das principais redes */
export const FORMATS = [
  { id: 'original', label: 'Original', w: 0, h: 0 },
  { id: 'story', label: 'Story / Reels / TikTok', w: 1080, h: 1920 },
  { id: 'feed45', label: 'Feed 4:5', w: 1080, h: 1350 },
  { id: 'square', label: 'Quadrado', w: 1080, h: 1080 },
  { id: 'wide', label: 'YouTube / X 16:9', w: 1920, h: 1080 },
  { id: 'linkedin', label: 'LinkedIn 1.91:1', w: 1200, h: 627 },
] as const
export type FormatId = (typeof FORMATS)[number]['id']
