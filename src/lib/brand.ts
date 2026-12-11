export type Brand = {
  name: string
  handle: string
  ink: string
  paper: string
  accent: string
  font: string
  watermark: boolean
  watermarkPos: 'br' | 'bl' | 'tr' | 'tl'
  /** PNG data URL, até 320px */
  logo: string
  markType: 'handle' | 'logo'
}

const DEFAULT_FONT = '-apple-system, "SF Pro Display", "Helvetica Neue", Arial, sans-serif'

export const DEFAULT_BRAND: Brand = {
  name: 'Alan Nascimento',
  handle: '@eualannascimento',
  ink: '#0E0E0F',
  paper: '#F2EFE8',
  accent: '#FF5A1F',
  font: DEFAULT_FONT,
  watermark: true,
  watermarkPos: 'br',
  logo: '',
  markType: 'handle',
}

export const FONTS = [
  { id: 'sf', label: 'SF (sistema)', css: DEFAULT_FONT },
  { id: 'serif', label: 'New York (serifa)', css: 'ui-serif, "New York", Georgia, serif' },
  { id: 'rounded', label: 'SF Rounded', css: 'ui-rounded, "SF Pro Rounded", -apple-system, sans-serif' },
  { id: 'avenir', label: 'Avenir Next', css: '"Avenir Next", Avenir, "Helvetica Neue", sans-serif' },
  { id: 'futura', label: 'Futura', css: 'Futura, "Trebuchet MS", sans-serif' },
] as const

const KEY = 'an-studio-brand'
export const loadBrand = (): Brand => {
  try { return { ...DEFAULT_BRAND, ...JSON.parse(localStorage.getItem(KEY) || '{}') } } catch { return DEFAULT_BRAND }
}
export const saveBrand = (b: Brand) => { try { localStorage.setItem(KEY, JSON.stringify(b)) } catch { /* sem storage */ } }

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
