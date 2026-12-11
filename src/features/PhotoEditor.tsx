import { useEffect, useRef, useState } from 'react'
import { FORMATS, type Brand, type FormatId } from '../lib/brand'
import { LOOKS, NEUTRAL, applyAdjust, canvasToBlob, drawWatermark, loadImage, shareOrDownload, toAppleSticker, toWhatsAppSticker, type Adjust } from '../lib/image'
import { DropZone, Field, Segmented, Slider, Toggle } from '../ui'

type Bg = 'keep' | 'transparent' | 'color' | 'blur'
type Text = { value: string; pos: 'top' | 'center' | 'bottom'; style: 'clean' | 'tag' }

export default function PhotoEditor({ brand, toast }: { brand: Brand; toast: (m: string) => void }) {
  const [img, setImg] = useState<HTMLImageElement | null>(null)
  const [cutout, setCutout] = useState<HTMLImageElement | null>(null)
  const [bg, setBg] = useState<Bg>('keep')
  const [fmt, setFmt] = useState<FormatId>('feed45')
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [rot, setRot] = useState(0)
  const [flip, setFlip] = useState(false)
  const [look, setLook] = useState('an')
  const [adj, setAdj] = useState<Adjust>({ ...NEUTRAL, ...LOOKS[1].a })
  const [mark, setMark] = useState(brand.watermark)
  const [text, setText] = useState<Text>({ value: '', pos: 'bottom', style: 'clean' })
  const [busy, setBusy] = useState('')
  const [panel, setPanel] = useState<'crop' | 'look' | 'adjust' | 'bg' | 'text'>('crop')
  const view = useRef<HTMLCanvasElement>(null)
  const drag = useRef<{ x: number; y: number; px: number; py: number } | null>(null)

  const open = async (f: File) => {
    setImg(await loadImage(f)); setCutout(null); setBg('keep'); setZoom(1); setPan({ x: 0, y: 0 }); setRot(0); setFlip(false)
  }

  const size = (i: HTMLImageElement) => {
    const f = FORMATS.find(x => x.id === fmt)!
    const sw = rot % 180 ? i.naturalHeight : i.naturalWidth
    const sh = rot % 180 ? i.naturalWidth : i.naturalHeight
    if (f.w) return { w: f.w, h: f.h }
    const k = Math.min(1, 2400 / Math.max(sw, sh))
    return { w: Math.round(sw * k), h: Math.round(sh * k) }
  }

  const render = (c: HTMLCanvasElement, scale: number) => {
    if (!img) return
    const { w, h } = size(img)
    c.width = Math.round(w * scale); c.height = Math.round(h * scale)
    const ctx = c.getContext('2d', { willReadFrequently: true })!
    const W = c.width, H = c.height
    ctx.clearRect(0, 0, W, H)
    const place = (src: CanvasImageSource, sw: number, sh: number) => {
      const iw = rot % 180 ? sh : sw, ih = rot % 180 ? sw : sh
      const k = Math.max(W / iw, H / ih) * zoom
      ctx.save()
      ctx.translate(W / 2 + pan.x * W, H / 2 + pan.y * H)
      ctx.rotate((rot * Math.PI) / 180)
      if (flip) ctx.scale(-1, 1)
      ctx.drawImage(src, (-sw * k) / 2, (-sh * k) / 2, sw * k, sh * k)
      ctx.restore()
    }
    const subject = cutout && bg !== 'keep' ? cutout : img
    if (cutout && bg === 'color') { ctx.fillStyle = brand.paper; ctx.fillRect(0, 0, W, H) }
    if (cutout && bg === 'blur') {
      place(img, img.naturalWidth, img.naturalHeight)
      applyAdjust(ctx, W, H, { ...NEUTRAL, blur: 28 * scale + 6, brightness: -6 })
    }
    if (subject === img || bg === 'transparent') {
      place(subject, subject.naturalWidth, subject.naturalHeight)
      applyAdjust(ctx, W, H, { ...adj, blur: adj.blur * scale })
    } else {
      // filters only on subject layer so backgrounds stay consistent
      const t = document.createElement('canvas'); t.width = W; t.height = H
      const tc = t.getContext('2d', { willReadFrequently: true })!
      const prev = ctx
      const draw = (src: CanvasImageSource, sw: number, sh: number) => {
        const iw = rot % 180 ? sh : sw, ih = rot % 180 ? sw : sh
        const k = Math.max(W / iw, H / ih) * zoom
        tc.save(); tc.translate(W / 2 + pan.x * W, H / 2 + pan.y * H); tc.rotate((rot * Math.PI) / 180)
        if (flip) tc.scale(-1, 1)
        tc.drawImage(src, (-sw * k) / 2, (-sh * k) / 2, sw * k, sh * k); tc.restore()
      }
      draw(subject, subject.naturalWidth, subject.naturalHeight)
      applyAdjust(tc, W, H, { ...adj, blur: 0, vignette: 0 })
      prev.drawImage(t, 0, 0)
      if (adj.vignette) applyAdjust(ctx, W, H, { ...NEUTRAL, vignette: adj.vignette })
    }
    if (text.value.trim()) drawText(ctx, W, H, text, brand)
    if (mark) drawWatermark(ctx, W, H, brand)
  }

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const c = view.current
      if (!c || !img) return
      const { w, h } = size(img)
      render(c, Math.min(1, 900 / Math.max(w, h)))
    })
    return () => cancelAnimationFrame(id)
  })

  const full = () => { const c = document.createElement('canvas'); render(c, 1); return c }

  const exportAs = async (kind: 'jpg' | 'png' | 'wa' | 'apple') => {
    setBusy('Exportando…')
    try {
      const c = full()
      const base = `an-${Date.now()}`
      if (kind === 'jpg') await shareOrDownload(await canvasToBlob(c, 'image/jpeg', 0.92), `${base}.jpg`)
      if (kind === 'png') await shareOrDownload(await canvasToBlob(c, 'image/png'), `${base}.png`)
      if (kind === 'wa') { const { blob, ext } = await toWhatsAppSticker(c); await shareOrDownload(blob, `${base}-sticker.${ext}`); if (ext === 'png') toast('Safari não gera WebP: salvo em PNG 512×512. Use um app de figurinhas para importar.') }
      if (kind === 'apple') await shareOrDownload(await toAppleSticker(c), `${base}-sticker.png`)
    } catch (e) { toast((e as Error).message) } finally { setBusy('') }
  }

  const removeBg = async () => {
    if (!img) return
    if (import.meta.env.VITE_ARTIFACT === '1') { toast('Remover fundo está na versão completa (Vercel).'); return }
    setBusy('Removendo fundo… (1ª vez carrega o modelo, ~45 MB)')
    try {
      const mod = import.meta.env.VITE_ARTIFACT === '1' ? null : await import('@imgly/background-removal')
      if (!mod) return
      const { removeBackground } = mod
      const src = await canvasToBlob(toCanvas(img), 'image/png')
      const out = await removeBackground(src, { publicPath: new URL('imgly/', document.baseURI).href, model: 'isnet_quint8', device: 'cpu', output: { format: 'image/png' } })
      setCutout(await loadImage(out)); setBg('transparent'); setMark(false)
    } catch (e) { toast('Não consegui remover o fundo: ' + (e as Error).message) } finally { setBusy('') }
  }

  const onDown = (e: React.PointerEvent) => { (e.target as Element).setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y } }
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current, c = view.current
    if (!d || !c) return
    const r = c.getBoundingClientRect()
    setPan({ x: d.px + (e.clientX - d.x) / r.width, y: d.py + (e.clientY - d.y) / r.height })
  }

  if (!img) return <DropZone accept="image/*" label="Escolha uma foto" hint="Do rolo da câmera, do Fotos ou arraste aqui. Nada sai do seu aparelho." onFile={open} />

  return (
    <div className="editor">
      <div className="stage">
        <canvas ref={view} className={`canvas ${bg === 'transparent' && cutout ? 'checker' : ''}`}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={() => (drag.current = null)}
          onWheel={e => setZoom(z => Math.min(4, Math.max(1, z - e.deltaY * 0.001)))} />
        {busy && <div className="busy"><span className="spinner" />{busy}</div>}
      </div>

      <aside className="tools">
        <nav className="tabs" role="tablist">
          {([['crop', 'Corte'], ['look', 'Estilos'], ['adjust', 'Ajustes'], ['bg', 'Fundo'], ['text', 'Texto']] as const).map(([k, l]) =>
            <button key={k} role="tab" aria-selected={panel === k} onClick={() => setPanel(k)}>{l}</button>)}
        </nav>

        <div className="panel">
          {panel === 'crop' && <>
            <div className="chips">{FORMATS.map(f => <button key={f.id} className="chip" aria-pressed={fmt === f.id} onClick={() => { setFmt(f.id); setPan({ x: 0, y: 0 }) }}>{f.label}</button>)}</div>
            <Slider label="Zoom" min={1} max={4} step={0.01} value={zoom} onChange={setZoom} fmt={v => `${v.toFixed(2)}×`} />
            <div className="row">
              <button className="btn" onClick={() => setRot(r => (r + 90) % 360)}>Girar 90°</button>
              <button className="btn" onClick={() => setFlip(f => !f)}>Espelhar</button>
              <button className="btn ghost" onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }) }}>Centralizar</button>
            </div>
            <p className="hint">Arraste a imagem para enquadrar.</p>
          </>}

          {panel === 'look' && <div className="looks">
            {LOOKS.map(l => <button key={l.id} className="chip" aria-pressed={look === l.id} onClick={() => { setLook(l.id); setAdj(a => ({ ...NEUTRAL, blur: a.blur, ...l.a })) }}>{l.label}</button>)}
          </div>}

          {panel === 'adjust' && <>
            <Slider label="Brilho" min={-100} max={100} value={adj.brightness} onChange={v => setAdj({ ...adj, brightness: v })} />
            <Slider label="Contraste" min={-100} max={100} value={adj.contrast} onChange={v => setAdj({ ...adj, contrast: v })} />
            <Slider label="Saturação" min={-100} max={100} value={adj.saturation} onChange={v => setAdj({ ...adj, saturation: v })} />
            <Slider label="Temperatura" min={-50} max={50} value={adj.warmth} onChange={v => setAdj({ ...adj, warmth: v })} />
            <Slider label="Granulado" min={0} max={100} value={adj.grain} onChange={v => setAdj({ ...adj, grain: v })} />
            <Slider label="Vinheta" min={0} max={100} value={adj.vignette} onChange={v => setAdj({ ...adj, vignette: v })} />
            <Slider label="Desfoque" min={0} max={40} value={adj.blur} onChange={v => setAdj({ ...adj, blur: v })} />
            <div className="row">
              <Toggle label="Preto e branco" checked={adj.mono} onChange={v => setAdj({ ...adj, mono: v })} />
              <button className="btn ghost" onClick={() => { setAdj(NEUTRAL); setLook('none') }}>Zerar</button>
            </div>
          </>}

          {panel === 'bg' && <>
            {!cutout
              ? <button className="btn primary wide" onClick={removeBg} disabled={!!busy}>Remover fundo</button>
              : <Segmented value={bg} onChange={setBg} options={[['transparent', 'Sem fundo'], ['color', 'Cor da marca'], ['blur', 'Retrato (desfoque)'], ['keep', 'Original']]} />}
            <p className="hint">Roda no seu aparelho com IA. Ideal para figurinhas e fotos de perfil.</p>
          </>}

          {panel === 'text' && <>
            <Field label="Legenda na imagem"><textarea rows={2} value={text.value} placeholder="Escreva algo curto" onChange={e => setText({ ...text, value: e.target.value })} /></Field>
            <Segmented value={text.pos} onChange={pos => setText({ ...text, pos })} options={[['top', 'Topo'], ['center', 'Centro'], ['bottom', 'Base']]} />
            <Segmented value={text.style} onChange={style => setText({ ...text, style })} options={[['clean', 'Limpo'], ['tag', 'Etiqueta']]} />
            <Toggle label={`Assinatura ${brand.handle}`} checked={mark} onChange={setMark} />
          </>}
        </div>

        <div className="export">
          <button className="btn primary" onClick={() => exportAs('jpg')} disabled={!!busy}>Salvar foto</button>
          <button className="btn" onClick={() => exportAs('png')} disabled={!!busy}>PNG</button>
          <button className="btn" onClick={() => exportAs('wa')} disabled={!!busy}>Figurinha WA</button>
          <button className="btn" onClick={() => exportAs('apple')} disabled={!!busy}>Sticker iOS</button>
          <button className="btn ghost" onClick={() => setImg(null)}>Trocar</button>
        </div>
      </aside>
    </div>
  )
}

function toCanvas(img: HTMLImageElement) {
  const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight
  c.getContext('2d')!.drawImage(img, 0, 0); return c
}

function drawText(ctx: CanvasRenderingContext2D, W: number, H: number, t: Text, b: Brand) {
  const size = Math.round(Math.min(W, H) * 0.06)
  ctx.save()
  ctx.font = `700 ${size}px ${b.font}`
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  const lines = wrap(ctx, t.value, W * 0.82)
  const lh = size * 1.15
  const total = lines.length * lh
  const y0 = t.pos === 'top' ? H * 0.12 : t.pos === 'center' ? H / 2 - total / 2 + lh / 2 : H * 0.86 - total + lh / 2
  lines.forEach((l, i) => {
    const y = y0 + i * lh
    if (t.style === 'tag') {
      const w = ctx.measureText(l).width + size * 0.8
      ctx.fillStyle = b.accent; ctx.fillRect(W / 2 - w / 2, y - lh / 2, w, lh)
      ctx.fillStyle = '#fff'
    } else { ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = size * 0.3; ctx.fillStyle = '#fff' }
    ctx.fillText(l, W / 2, y)
  })
  ctx.restore()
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
