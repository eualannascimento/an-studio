import type { Brand } from './brand'

export type Adjust = {
  brightness: number // -100..100
  contrast: number
  saturation: number
  warmth: number
  grain: number // 0..100
  vignette: number // 0..100
  blur: number // 0..40 px
  mono: boolean
  sepia: boolean
}
export const NEUTRAL: Adjust = { brightness: 0, contrast: 0, saturation: 0, warmth: 0, grain: 0, vignette: 0, blur: 0, mono: false, sepia: false }

export const LOOKS: { id: string; label: string; a: Partial<Adjust> }[] = [
  { id: 'none', label: 'Original', a: {} },
  { id: 'an', label: 'AN Assinatura', a: { contrast: 14, saturation: -12, warmth: 8, grain: 10, vignette: 18 } },
  { id: 'pb', label: 'P&B', a: { mono: true, contrast: 18 } },
  { id: 'noir', label: 'Noir', a: { mono: true, contrast: 45, brightness: -8, grain: 22, vignette: 40 } },
  { id: 'film', label: 'Filme', a: { contrast: -6, saturation: -18, warmth: 14, grain: 30, vignette: 22 } },
  { id: 'vivid', label: 'Vívido', a: { contrast: 12, saturation: 28 } },
  { id: 'cold', label: 'Frio', a: { warmth: -22, saturation: -6, contrast: 8 } },
  { id: 'sepia', label: 'Sépia', a: { sepia: true, contrast: 6, grain: 12 } },
  { id: 'fade', label: 'Desbotado', a: { contrast: -24, brightness: 8, saturation: -20 } },
]

export const loadImage = (src: string | Blob) => new Promise<HTMLImageElement>((res, rej) => {
  const img = new Image()
  img.crossOrigin = 'anonymous'
  img.decoding = 'async'
  img.onload = () => res(img)
  img.onerror = () => rej(new Error(typeof src !== 'string' && /hei[cf]/i.test(src.type) ? 'Este navegador não abre HEIC. No iPhone use o Safari, ou exporte como JPEG.' : 'Não consegui abrir esta imagem.'))
  img.src = typeof src === 'string' ? src : URL.createObjectURL(src)
})

/** Pixel-level adjustments: works on every browser, including older Safari without ctx.filter */
export function applyAdjust(ctx: CanvasRenderingContext2D, w: number, h: number, a: Adjust) {
  if (a.blur > 0) softBlur(ctx, w, h, a.blur)
  const need = a.brightness || a.contrast || a.saturation || a.warmth || a.mono || a.sepia || a.grain
  if (need) {
    const d = ctx.getImageData(0, 0, w, h)
    const p = d.data
    const b = a.brightness * 2.55
    const c = (259 * (a.contrast * 2.55 + 255)) / (255 * (259 - a.contrast * 2.55))
    const s = 1 + a.saturation / 100
    const wr = a.warmth * 0.6, wb = -a.warmth * 0.6
    const g = a.grain * 0.9
    for (let i = 0; i < p.length; i += 4) {
      let r = p[i], gg = p[i + 1], bb = p[i + 2]
      r = c * (r + b - 128) + 128; gg = c * (gg + b - 128) + 128; bb = c * (bb + b - 128) + 128
      const l = 0.299 * r + 0.587 * gg + 0.114 * bb
      if (a.mono) { r = gg = bb = l }
      else { r = l + (r - l) * s; gg = l + (gg - l) * s; bb = l + (bb - l) * s }
      if (a.sepia) { const t = l; r = t * 1.07 + 20; gg = t * 0.92 + 8; bb = t * 0.72 }
      r += wr; bb += wb
      if (g) { const h = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b) >>> 0; const n = ((h % 1024) / 1024 - 0.5) * g; r += n; gg += n; bb += n }
      p[i] = r; p[i + 1] = gg; p[i + 2] = bb
    }
    ctx.putImageData(d, 0, 0)
  }
  if (a.vignette > 0) {
    const grd = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) / 2)
    grd.addColorStop(0, 'rgba(0,0,0,0)')
    grd.addColorStop(1, `rgba(0,0,0,${a.vignette / 100 * 0.85})`)
    ctx.save(); ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = grd; ctx.fillRect(0, 0, w, h); ctx.restore()
  }
}

/** Blur by repeated down/up-scaling: fast and Safari-safe */
export function softBlur(ctx: CanvasRenderingContext2D, w: number, h: number, px: number) {
  const f = Math.max(2, px / 2)
  const t = document.createElement('canvas')
  t.width = Math.max(1, Math.round(w / f)); t.height = Math.max(1, Math.round(h / f))
  const tc = t.getContext('2d')!
  tc.imageSmoothingQuality = 'high'
  tc.drawImage(ctx.canvas, 0, 0, t.width, t.height)
  ctx.save(); ctx.imageSmoothingQuality = 'high'
  ctx.globalCompositeOperation = 'copy'
  ctx.drawImage(t, 0, 0, w, h); ctx.restore()
}

const logoCache = new Map<string, HTMLImageElement>()
/** Pré-carrega o logo; drawWatermark usa o que já estiver pronto */
export function preloadLogo(src: string) {
  if (!src || logoCache.has(src)) return Promise.resolve()
  return loadImage(src).then(i => { logoCache.set(src, i) }).catch(() => {})
}

export function drawWatermark(ctx: CanvasRenderingContext2D, w: number, h: number, brand: Brand) {
  const logo = brand.markType === 'logo' ? logoCache.get(brand.logo) : undefined
  if (logo) {
    const lh = Math.round(Math.min(w, h) * 0.07), lw = (logo.naturalWidth / logo.naturalHeight) * lh
    const pad = Math.round(Math.min(w, h) * 0.04)
    const x = brand.watermarkPos.endsWith('r') ? w - pad - lw : pad
    const y = brand.watermarkPos.startsWith('b') ? h - pad - lh : pad
    ctx.save(); ctx.globalAlpha = 0.92; ctx.drawImage(logo, x, y, lw, lh); ctx.restore()
    return
  }
  const size = Math.round(Math.min(w, h) * 0.028)
  const pad = Math.round(size * 1.6)
  ctx.save()
  ctx.font = `600 ${size}px ${brand.font}`
  ctx.textBaseline = 'bottom'
  const text = brand.handle
  const tw = ctx.measureText(text).width
  const right = brand.watermarkPos.endsWith('r')
  const bottom = brand.watermarkPos.startsWith('b')
  const x = right ? w - pad - tw : pad
  const y = bottom ? h - pad : pad + size
  ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = size * 0.4
  ctx.fillStyle = 'rgba(255,255,255,.88)'
  ctx.fillText(text, x, y)
  ctx.fillStyle = brand.accent
  ctx.beginPath(); ctx.arc(x - size * 0.55, y - size * 0.38, size * 0.18, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
}

export const canvasToBlob = (c: HTMLCanvasElement, type = 'image/png', q = 0.92) =>
  new Promise<Blob>((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('Falha ao exportar'))), type, q))

/** WhatsApp: 512x512 WebP, transparent, < 100 KB. Safari can't encode WebP, so fall back to PNG. */
export async function toWhatsAppSticker(src: HTMLCanvasElement) {
  const c = fitSquare(src, 512, 16)
  for (const q of [0.9, 0.75, 0.6, 0.45, 0.3]) {
    const b = await canvasToBlob(c, 'image/webp', q)
    if (b.type !== 'image/webp') return { blob: await canvasToBlob(c, 'image/png'), ext: 'png' }
    if (b.size < 100_000) return { blob: b, ext: 'webp' }
  }
  return { blob: await canvasToBlob(c, 'image/webp', 0.2), ext: 'webp' }
}

/** iPhone (iMessage) sticker: transparent PNG up to 618x618 with white outline */
export async function toAppleSticker(src: HTMLCanvasElement) {
  const c = fitSquare(src, 618, 24, true)
  return canvasToBlob(c, 'image/png')
}

function fitSquare(src: HTMLCanvasElement, size: number, margin: number, outline = false) {
  const c = document.createElement('canvas'); c.width = c.height = size
  const ctx = c.getContext('2d')!
  const s = Math.min((size - margin * 2) / src.width, (size - margin * 2) / src.height)
  const w = src.width * s, h = src.height * s, x = (size - w) / 2, y = (size - h) / 2
  if (outline) {
    const o = 8
    for (let a = 0; a < 360; a += 30) {
      const r = (a * Math.PI) / 180
      ctx.drawImage(silhouette(src, '#fff'), x + Math.cos(r) * o, y + Math.sin(r) * o, w, h)
    }
  }
  ctx.drawImage(src, x, y, w, h)
  return c
}

function silhouette(src: HTMLCanvasElement, color: string) {
  const c = document.createElement('canvas'); c.width = src.width; c.height = src.height
  const ctx = c.getContext('2d')!
  ctx.drawImage(src, 0, 0); ctx.globalCompositeOperation = 'source-in'; ctx.fillStyle = color; ctx.fillRect(0, 0, c.width, c.height)
  return c
}

/** Share sheet first (AirDrop, Fotos, WhatsApp no iOS); download as fallback */
type Dl = { save: (r: { filename: string; data: Blob }) => Promise<unknown> } | null
let dlP: Promise<Dl> | null = null
const getDl = () => {
  const c = (window as unknown as { claude?: { use: (n: string) => Promise<Dl> } }).claude
  if (!c) return Promise.resolve(null)
  return (dlP ??= c.use('downloads').catch(() => null))
}
setTimeout(getDl, 0)

/** Vários arquivos numa única folha de compartilhamento (iOS: "Salvar N imagens" no Fotos) */
export async function shareMany(items: { blob: Blob; name: string }[]) {
  const files = items.map(i => new File([i.blob], i.name, { type: i.blob.type }))
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  if (!(await getDl()) && nav.canShare?.({ files })) {
    try { await nav.share({ files }); return } catch (e) { if ((e as Error).name === 'AbortError') return }
  }
  for (const i of items) await shareOrDownload(i.blob, i.name, false)
}

export async function shareOrDownload(blob: Blob, filename: string, useShare = true) {
  // Dentro do Claude (artefato): salvar abre a folha de compartilhamento no app iOS
  const dl = await getDl()
  if (dl) {
    try { await dl.save({ filename, data: blob }); return }
    catch (e) { const c = (e as { code?: string }).code; if (c === 'declined') return; if (c !== 'unavailable' && c !== 'not_granted') throw new Error('Não foi possível salvar: ' + ((e as Error).message || c)) }
  }
  const file = new File([blob], filename, { type: blob.type })
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  if (useShare && nav.canShare?.({ files: [file] })) {
    try { await nav.share({ files: [file] }); return } catch (e) { if ((e as Error).name === 'AbortError') return }
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob); a.download = filename; a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 4000)
}

export function wrap(ctx: CanvasRenderingContext2D, s: string, max: number) {
  const out: string[] = []
  for (const para of s.split('\n')) {
    let line = ''
    for (const w of para.split(' ')) {
      const t = line ? `${line} ${w}` : w
      if (ctx.measureText(t).width > max && line) { out.push(line); line = w } else line = t
    }
    out.push(line)
  }
  return out
}
