import { useEffect, useRef, useState } from 'react'
import type { Brand } from '../lib/brand'
import { canvasToBlob, drawWatermark, loadImage, shareMany, shareOrDownload, softBlur, wrap } from '../lib/image'
import { Field, Segmented, Slider, Toggle } from '../ui'

type Mode = 'carousel' | 'quote' | 'collage'

export default function Create({ brand, toast }: { brand: Brand; toast: (m: string) => void }) {
  const [mode, setMode] = useState<Mode>('quote')
  return (
    <div className="editor">
      {mode === 'carousel' && <Carousel brand={brand} toast={toast} switcher={<Switch mode={mode} setMode={setMode} />} />}
      {mode === 'quote' && <Quote brand={brand} toast={toast} switcher={<Switch mode={mode} setMode={setMode} />} />}
      {mode === 'collage' && <Collage brand={brand} toast={toast} switcher={<Switch mode={mode} setMode={setMode} />} />}
    </div>
  )
}

function Switch({ mode, setMode }: { mode: Mode; setMode: (m: Mode) => void }) {
  return <Segmented value={mode} onChange={setMode} options={[['quote', 'Frase'], ['carousel', 'Carrossel'], ['collage', 'Colagem']]} />
}

type P = { brand: Brand; toast: (m: string) => void; switcher: React.ReactNode }

/** Canvas preview that redraws on every render */
function Preview({ draw, label }: { draw: (c: HTMLCanvasElement, scale: number) => void; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => { const id = requestAnimationFrame(() => ref.current && draw(ref.current, 0.5)); return () => cancelAnimationFrame(id) })
  return <canvas ref={ref} className="canvas" role="img" aria-label={label} />
}

const pickFiles = (multiple: boolean) => new Promise<File[]>(res => {
  const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.multiple = multiple
  i.onchange = () => res([...(i.files ?? [])]); i.click()
})

/* ---------- Frase: card tipográfico para feed/LinkedIn/Story ---------- */
function Quote({ brand, toast, switcher }: P) {
  const [q, setQ] = useState('Consistência vence talento quando o talento não é consistente.')
  const [author, setAuthor] = useState(brand.name)
  const [theme, setTheme] = useState<'ink' | 'paper' | 'accent'>('ink')
  const [size, setSize] = useState<'square' | 'feed45' | 'story'>('feed45')
  const [mark, setMark] = useState(true)
  const dims = { square: [1080, 1080], feed45: [1080, 1350], story: [1080, 1920] }[size]

  const draw = (c: HTMLCanvasElement, s: number) => {
    const [W, H] = dims.map(v => v * s); c.width = W; c.height = H
    const ctx = c.getContext('2d')!, u = W / 1080
    const bg = theme === 'ink' ? brand.ink : theme === 'paper' ? brand.paper : brand.accent
    const fg = theme === 'paper' ? brand.ink : brand.paper
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H)
    const pad = 110 * u
    ctx.fillStyle = theme === 'accent' ? brand.ink : brand.accent
    ctx.font = `800 ${220 * u}px ${brand.font}`; ctx.textBaseline = 'top'; ctx.fillText('“', pad - 12 * u, pad - 40 * u)
    let fs = 86 * u, lines: string[] = []
    for (; fs > 34 * u; fs -= 4 * u) { ctx.font = `700 ${fs}px ${brand.font}`; lines = wrap(ctx, q, W - pad * 2); if (lines.length * fs * 1.18 < H - pad * 2 - 360 * u) break }
    ctx.fillStyle = fg; ctx.textBaseline = 'alphabetic'
    const y0 = (H - lines.length * fs * 1.18) / 2 + fs
    lines.forEach((l, i) => ctx.fillText(l, pad, y0 + i * fs * 1.18))
    ctx.font = `500 ${36 * u}px ${brand.font}`; ctx.globalAlpha = 0.75
    ctx.fillText(`— ${author}`, pad, H - pad); ctx.globalAlpha = 1
    if (mark) drawWatermark(ctx, W, H, { ...brand, watermarkPos: 'br' })
  }
  const save = async () => { const c = document.createElement('canvas'); draw(c, 1); try { await shareOrDownload(await canvasToBlob(c), `an-frase-${Date.now()}.png`) } catch (e) { toast((e as Error).message) } }

  return <>
    <div className="stage"><Preview draw={draw} label="Prévia do card de frase" /></div>
    <aside className="tools"><div className="panel">
      {switcher}
      <Field label="Frase"><textarea rows={4} value={q} onChange={e => setQ(e.target.value)} /></Field>
      <Field label="Autor"><input className="input" value={author} onChange={e => setAuthor(e.target.value)} /></Field>
      <Segmented value={theme} onChange={setTheme} options={[['ink', 'Escuro'], ['paper', 'Claro'], ['accent', 'Destaque']]} />
      <Segmented value={size} onChange={setSize} options={[['feed45', '4:5'], ['square', '1:1'], ['story', '9:16']]} />
      <Toggle label="Assinatura" checked={mark} onChange={setMark} />
    </div><div className="export"><button className="btn primary" onClick={save}>Salvar card</button></div></aside>
  </>
}

/* ---------- Carrossel: panorama fatiado em slides contínuos ---------- */
function Carousel({ brand, toast, switcher }: P) {
  const [img, setImg] = useState<HTMLImageElement | null>(null)
  const [n, setN] = useState(3)
  const [ratio, setRatio] = useState<'45' | '11'>('45')
  const [mark, setMark] = useState(true)
  const [num, setNum] = useState(true)
  const sw = 1080, sh = ratio === '45' ? 1350 : 1080

  const slide = (c: HTMLCanvasElement, i: number, s: number) => {
    if (!img) return
    const W = sw * s, H = sh * s; c.width = W; c.height = H
    const ctx = c.getContext('2d')!
    const k = Math.max((sw * n) / img.naturalWidth, sh / img.naturalHeight) * s
    const tw = img.naturalWidth * k, th = img.naturalHeight * k
    const ox = (tw - W * n) / 2, oy = (th - H) / 2
    ctx.drawImage(img, -ox - i * W, -oy, tw, th)
    if (num) { ctx.font = `600 ${28 * s}px ${brand.font}`; ctx.fillStyle = 'rgba(0,0,0,.45)'; const t = `${i + 1}/${n}`, w = ctx.measureText(t).width + 24 * s
      ctx.fillRect(W - w - 30 * s, 30 * s, w, 46 * s); ctx.fillStyle = '#fff'; ctx.fillText(t, W - w - 18 * s, 63 * s) }
    if (mark && i === n - 1) drawWatermark(ctx, W, H, brand)
  }
  const strip = (c: HTMLCanvasElement, s: number) => {
    const t = document.createElement('canvas'), gap = 8
    c.width = (sw * s + gap) * n - gap; c.height = sh * s
    const ctx = c.getContext('2d')!
    for (let i = 0; i < n; i++) { slide(t, i, s); ctx.drawImage(t, i * (sw * s + gap), 0) }
  }
  const save = async () => {
    try {
      const items = []
      for (let i = 0; i < n; i++) { const c = document.createElement('canvas'); slide(c, i, 1); items.push({ blob: await canvasToBlob(c, 'image/jpeg', 0.93), name: `an-carrossel-${i + 1}.jpg` }) }
      await shareMany(items)
    }
    catch (e) { toast((e as Error).message) }
  }

  return <>
    <div className="stage">{img ? <Preview draw={(c, s) => strip(c, s * 0.5)} label="Prévia dos slides do carrossel" /> : <div className="empty"><strong>Carrossel panorâmico</strong><p>Uma foto larga vira slides que se emendam ao deslizar no Instagram.</p></div>}</div>
    <aside className="tools"><div className="panel">
      {switcher}
      <button className="btn" onClick={async () => { const [f] = await pickFiles(false); if (f) loadImage(f).then(setImg).catch(e => toast(e.message)) }}>{img ? 'Trocar foto' : 'Escolher foto'}</button>
      <Slider label="Slides" min={2} max={10} value={n} onChange={setN} />
      <Segmented value={ratio} onChange={setRatio} options={[['45', '4:5'], ['11', '1:1']]} />
      <Toggle label="Numerar slides" checked={num} onChange={setNum} />
      <Toggle label="Assinatura no último" checked={mark} onChange={setMark} />
    </div>{img && <div className="export"><button className="btn primary" onClick={save}>Salvar {n} slides</button></div>}</aside>
  </>
}

/* ---------- Colagem: 2 a 4 fotos em grade ---------- */
function Collage({ brand, toast, switcher }: P) {
  const [imgs, setImgs] = useState<HTMLImageElement[]>([])
  const [size, setSize] = useState<'feed45' | 'story' | 'square'>('story')
  const [gap, setGap] = useState(12)
  const [mark, setMark] = useState(true)
  const [blurBg, setBlurBg] = useState(false)
  const dims = { square: [1080, 1080], feed45: [1080, 1350], story: [1080, 1920] }[size]

  const cells = (W: number, H: number, k: number, g: number): [number, number, number, number][] => {
    if (k === 1) return [[g, g, W - 2 * g, H - 2 * g]]
    const vert = H >= W
    if (k === 2) return vert ? [[g, g, W - 2 * g, (H - 3 * g) / 2], [g, (H + g) / 2, W - 2 * g, (H - 3 * g) / 2]] : [[g, g, (W - 3 * g) / 2, H - 2 * g], [(W + g) / 2, g, (W - 3 * g) / 2, H - 2 * g]]
    if (k === 3) { const h1 = (H - 3 * g) * 0.55, h2 = H - 3 * g - h1, w2 = (W - 3 * g) / 2
      return [[g, g, W - 2 * g, h1], [g, 2 * g + h1, w2, h2], [2 * g + w2, 2 * g + h1, w2, h2]] }
    const w = (W - 3 * g) / 2, h = (H - 3 * g) / 2
    return [[g, g, w, h], [2 * g + w, g, w, h], [g, 2 * g + h, w, h], [2 * g + w, 2 * g + h, w, h]]
  }
  const draw = (c: HTMLCanvasElement, s: number) => {
    const [W, H] = dims.map(v => v * s); c.width = W; c.height = H
    const ctx = c.getContext('2d')!
    ctx.fillStyle = brand.ink; ctx.fillRect(0, 0, W, H)
    if (blurBg && imgs[0]) { const i = imgs[0], k = Math.max(W / i.naturalWidth, H / i.naturalHeight); ctx.drawImage(i, (W - i.naturalWidth * k) / 2, (H - i.naturalHeight * k) / 2, i.naturalWidth * k, i.naturalHeight * k); softBlur(ctx, W, H, 50 * s) }
    cells(W, H, imgs.length, gap * s).forEach(([x, y, w, h], j) => {
      const i = imgs[j], k = Math.max(w / i.naturalWidth, h / i.naturalHeight)
      ctx.save(); ctx.beginPath(); ctx.roundRect(x, y, w, h, Math.min(gap, 18) * s); ctx.clip()
      ctx.drawImage(i, x + (w - i.naturalWidth * k) / 2, y + (h - i.naturalHeight * k) / 2, i.naturalWidth * k, i.naturalHeight * k); ctx.restore()
    })
    if (mark) drawWatermark(ctx, W, H, brand)
  }
  const save = async () => { const c = document.createElement('canvas'); draw(c, 1); try { await shareOrDownload(await canvasToBlob(c, 'image/jpeg', 0.93), `an-colagem-${Date.now()}.jpg`) } catch (e) { toast((e as Error).message) } }

  return <>
    <div className="stage">{imgs.length ? <Preview draw={draw} label="Prévia da colagem" /> : <div className="empty"><strong>Colagem</strong><p>Escolha de 2 a 4 fotos. Layout automático com espaçamento da marca.</p></div>}</div>
    <aside className="tools"><div className="panel">
      {switcher}
      <button className="btn" onClick={async () => { const fs = (await pickFiles(true)).slice(0, 4); if (fs.length) Promise.all(fs.map(f => loadImage(f))).then(setImgs).catch(e => toast(e.message)) }}>{imgs.length ? 'Trocar fotos' : 'Escolher fotos (até 4)'}</button>
      <Segmented value={size} onChange={setSize} options={[['story', '9:16'], ['feed45', '4:5'], ['square', '1:1']]} />
      <Slider label="Espaçamento" min={0} max={40} value={gap} onChange={setGap} />
      <Toggle label="Fundo desfocado" checked={blurBg} onChange={setBlurBg} />
      <Toggle label="Assinatura" checked={mark} onChange={setMark} />
    </div>{imgs.length > 0 && <div className="export"><button className="btn primary" onClick={save}>Salvar colagem</button></div>}</aside>
  </>
}
