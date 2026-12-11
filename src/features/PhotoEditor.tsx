import { useEffect, useRef, useState } from 'react'
import { FORMATS, type Brand, type FormatId } from '../lib/brand'
import { LOOKS, NEUTRAL, applyAdjust, wrap, canvasToBlob, drawWatermark, loadImage, shareOrDownload, toAppleSticker, toWhatsAppSticker, type Adjust } from '../lib/image'
import { useHistory } from '../lib/history'
import { DropZone, Field, Segmented, Slider, Toggle } from '../ui'

type Bg = 'keep' | 'transparent' | 'color' | 'blur'
type Text = { value: string; pos: 'top' | 'center' | 'bottom'; style: 'clean' | 'tag' | 'outline'; size: number; color: 'light' | 'dark' | 'accent' }
const newText = (): Text => ({ value: '', pos: 'bottom', style: 'clean', size: 6, color: 'light' })

type Edit = { bg: Bg; fmt: FormatId; zoom: number; pan: { x: number; y: number }; rot: number; tilt: number; flip: boolean; look: string; adj: Adjust; mark: boolean; texts: Text[] }
const LOOK_KEY = 'an-studio-look'
const savedLook = () => { try { return localStorage.getItem(LOOK_KEY) || 'an' } catch { return 'an' } }

export default function PhotoEditor({ brand, toast }: { brand: Brand; toast: (m: string) => void }) {
  const fresh = (): Edit => {
    const l = LOOKS.find(x => x.id === savedLook()) ?? LOOKS[1]
    return { bg: 'keep', fmt: 'feed45', zoom: 1, pan: { x: 0, y: 0 }, rot: 0, tilt: 0, flip: false, look: l.id, adj: { ...NEUTRAL, ...l.a }, mark: brand.watermark, texts: [newText()] }
  }
  const h = useHistory<Edit>(fresh())
  const { bg, fmt, zoom, pan, rot, tilt, flip, look, adj, mark, texts } = h.state
  const [ti, setTi] = useState(0)
  const text = texts[Math.min(ti, texts.length - 1)] ?? newText()
  const setText = (t: Text, commit = true) => set({ texts: texts.map((x, i) => (i === Math.min(ti, texts.length - 1) ? t : x)) }, commit)
  const set = (patch: Partial<Edit>, commit = true) => h.set(s => ({ ...s, ...patch }), commit)
  const setAdj = (a: Adjust, commit = false) => set({ adj: a }, commit)
  const [img, setImg] = useState<HTMLImageElement | null>(null)
  const [cutout, setCutout] = useState<HTMLImageElement | null>(null)
  const [compare, setCompare] = useState(false)
  const [busy, setBusy] = useState('')
  const [panel, setPanel] = useState<'crop' | 'look' | 'adjust' | 'bg' | 'text'>('crop')
  const view = useRef<HTMLCanvasElement>(null)
  const ptrs = useRef(new Map<number, { x: number; y: number }>())
  const gesture = useRef<{ x: number; y: number; px: number; py: number; d: number; z: number } | null>(null)

  const open = async (f: File) => {
    try { setImg(await loadImage(f)); setCutout(null); h.reset(fresh()) } catch (e) { toast((e as Error).message) }
  }

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z' || (e.target as HTMLElement).matches('input[type=text],textarea')) return
      e.preventDefault(); if (e.shiftKey) h.redo(); else h.undo()
    }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [h.undo, h.redo]) // eslint-disable-line react-hooks/exhaustive-deps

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
    const tr = (Math.abs(tilt) * Math.PI) / 180
    const cover = Math.cos(tr) + Math.sin(tr) * Math.max(W / H, H / W)
    const place = (src: CanvasImageSource, sw: number, sh: number) => {
      const iw = rot % 180 ? sh : sw, ih = rot % 180 ? sw : sh
      const k = Math.max(W / iw, H / ih) * zoom * cover
      ctx.save()
      ctx.translate(W / 2 + pan.x * W, H / 2 + pan.y * H)
      ctx.rotate(((rot + tilt) * Math.PI) / 180)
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
      if (!compare) applyAdjust(ctx, W, H, { ...adj, blur: adj.blur * scale })
    } else {
      // filters only on subject layer so backgrounds stay consistent
      const t = document.createElement('canvas'); t.width = W; t.height = H
      const tc = t.getContext('2d', { willReadFrequently: true })!
      const prev = ctx
      const draw = (src: CanvasImageSource, sw: number, sh: number) => {
        const iw = rot % 180 ? sh : sw, ih = rot % 180 ? sw : sh
        const k = Math.max(W / iw, H / ih) * zoom * cover
        tc.save(); tc.translate(W / 2 + pan.x * W, H / 2 + pan.y * H); tc.rotate(((rot + tilt) * Math.PI) / 180)
        if (flip) tc.scale(-1, 1)
        tc.drawImage(src, (-sw * k) / 2, (-sh * k) / 2, sw * k, sh * k); tc.restore()
      }
      draw(subject, subject.naturalWidth, subject.naturalHeight)
      applyAdjust(tc, W, H, { ...adj, blur: 0, vignette: 0 })
      prev.drawImage(t, 0, 0)
      if (adj.vignette) applyAdjust(ctx, W, H, { ...NEUTRAL, vignette: adj.vignette })
    }
    if (compare) return
    for (const t of texts) if (t.value.trim()) drawText(ctx, W, H, t, brand)
    if (mark) drawWatermark(ctx, W, H, brand)
  }

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const c = view.current
      if (!c || !img) return
      const { w, h } = size(img)
      render(c, Math.min(1, (gesture.current ? 520 : 1000) / Math.max(w, h)))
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
      setCutout(await loadImage(out)); set({ bg: 'transparent', mark: false })
    } catch (e) { toast('Não consegui remover o fundo: ' + (e as Error).message) } finally { setBusy('') }
  }

  const dist = () => { const [a, b] = [...ptrs.current.values()]; return b ? Math.hypot(a.x - b.x, a.y - b.y) : 0 }
  const center = () => { const v = [...ptrs.current.values()]; return { x: v.reduce((s, p) => s + p.x, 0) / v.length, y: v.reduce((s, p) => s + p.y, 0) / v.length } }
  const startGesture = () => { const c = center(); gesture.current = { x: c.x, y: c.y, px: pan.x, py: pan.y, d: dist(), z: zoom } }
  const onDown = (e: React.PointerEvent) => { (e.target as Element).setPointerCapture(e.pointerId); ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); startGesture() }
  const onMove = (e: React.PointerEvent) => {
    if (!ptrs.current.has(e.pointerId)) return
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const g = gesture.current, c = view.current
    if (!g || !c) return
    const r = c.getBoundingClientRect(), m = center()
    const z = g.d && ptrs.current.size > 1 ? Math.min(4, Math.max(1, g.z * (dist() / g.d))) : zoom
    set({ pan: { x: g.px + (m.x - g.x) / r.width, y: g.py + (m.y - g.y) / r.height }, zoom: z }, false)
  }
  const onUp = (e: React.PointerEvent) => { ptrs.current.delete(e.pointerId); if (ptrs.current.size) startGesture(); else { gesture.current = null; h.end() } }

  if (!img) return <DropZone accept="image/*" label="Escolha uma foto" hint="Do rolo da câmera, do Fotos ou arraste aqui. Nada sai do seu aparelho." onFile={open} />

  return (
    <div className="editor">
      <div className="stage">
        <canvas ref={view} className={`canvas ${bg === 'transparent' && cutout ? 'checker' : ''}`}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
          onWheel={e => set({ zoom: Math.min(4, Math.max(1, zoom - e.deltaY * 0.001)) }, false)}
          role="img" aria-label="Prévia da foto. Arraste para enquadrar, pinça para zoom." />
        <div className="stage-bar">
          <button className="icon" onClick={h.undo} disabled={!h.canUndo} aria-label="Desfazer" title="Desfazer (⌘Z)">↶</button>
          <button className="icon" onClick={h.redo} disabled={!h.canRedo} aria-label="Refazer" title="Refazer (⇧⌘Z)">↷</button>
          <button className="icon wide" aria-pressed={compare} onPointerDown={() => setCompare(true)} onPointerUp={() => setCompare(false)} onPointerLeave={() => setCompare(false)} onKeyDown={e => e.key === ' ' && setCompare(true)} onKeyUp={() => setCompare(false)}>Segure: antes</button>
        </div>
        {busy && <div className="busy"><span className="spinner" />{busy}</div>}
      </div>

      <aside className="tools" onPointerUp={h.end} onKeyUp={h.end}>
        <nav className="tabs" role="tablist">
          {([['crop', 'Corte'], ['look', 'Estilos'], ['adjust', 'Ajustes'], ['bg', 'Fundo'], ['text', 'Texto']] as const).map(([k, l]) =>
            <button key={k} role="tab" aria-selected={panel === k} onClick={() => setPanel(k)}>{l}</button>)}
        </nav>

        <div className="panel">
          {panel === 'crop' && <>
            <div className="chips">{FORMATS.map(f => <button key={f.id} className="chip" aria-pressed={fmt === f.id} onClick={() => set({ fmt: f.id, pan: { x: 0, y: 0 } })}>{f.label}</button>)}</div>
            <Slider label="Zoom" min={1} max={4} step={0.01} value={zoom} onChange={v => set({ zoom: v }, false)} fmt={v => `${v.toFixed(2)}×`} />
            <Slider label="Endireitar" min={-15} max={15} step={0.1} value={tilt} onChange={v => set({ tilt: v }, false)} fmt={v => `${v.toFixed(1)}°`} />
            <div className="row">
              <button className="btn" onClick={() => set({ rot: (rot + 90) % 360 })}>Girar 90°</button>
              <button className="btn" onClick={() => set({ flip: !flip })}>Espelhar</button>
              <button className="btn ghost" onClick={() => set({ zoom: 1, pan: { x: 0, y: 0 } })}>Centralizar</button>
            </div>
            <p className="hint">Arraste a imagem para enquadrar.</p>
          </>}

          {panel === 'look' && <div className="looks">
            {LOOKS.map(l => <button key={l.id} className="chip" aria-pressed={look === l.id} onClick={() => { set({ look: l.id, adj: { ...NEUTRAL, blur: adj.blur, ...l.a } }); try { localStorage.setItem(LOOK_KEY, l.id) } catch { /* sem storage */ } }}>{l.label}</button>)}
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
              <Toggle label="Preto e branco" checked={adj.mono} onChange={v => setAdj({ ...adj, mono: v }, true)} />
              <button className="btn ghost" onClick={() => set({ adj: NEUTRAL, look: 'none' })}>Zerar</button>
            </div>
          </>}

          {panel === 'bg' && <>
            {!cutout
              ? <button className="btn primary wide" onClick={removeBg} disabled={!!busy}>Remover fundo</button>
              : <Segmented value={bg} onChange={v => set({ bg: v })} options={[['transparent', 'Sem fundo'], ['color', 'Cor da marca'], ['blur', 'Retrato (desfoque)'], ['keep', 'Original']]} />}
            <p className="hint">Roda no seu aparelho com IA. Ideal para figurinhas e fotos de perfil.</p>
          </>}

          {panel === 'text' && <>
            <div className="chips">
              {texts.map((t, i) => <button key={i} className="chip" aria-pressed={i === Math.min(ti, texts.length - 1)} onClick={() => setTi(i)}>{t.value.trim().slice(0, 14) || `Texto ${i + 1}`}</button>)}
              {texts.length < 5 && <button className="chip" onClick={() => { set({ texts: [...texts, { ...newText(), pos: 'center' }] }); setTi(texts.length) }}>+ Texto</button>}
            </div>
            <Field label="Texto"><textarea rows={2} value={text.value} placeholder="Escreva algo curto" onChange={e => setText({ ...text, value: e.target.value }, false)} onBlur={h.end} /></Field>
            <Segmented value={text.pos} onChange={pos => setText({ ...text, pos })} options={[['top', 'Topo'], ['center', 'Centro'], ['bottom', 'Base']]} />
            <Segmented value={text.style} onChange={style => setText({ ...text, style })} options={[['clean', 'Limpo'], ['tag', 'Etiqueta'], ['outline', 'Contorno']]} />
            <Segmented value={text.color} onChange={color => setText({ ...text, color })} options={[['light', 'Clara'], ['dark', 'Escura'], ['accent', 'Destaque']]} />
            <Slider label="Tamanho" min={3} max={12} step={0.5} value={text.size} onChange={v => setText({ ...text, size: v }, false)} />
            {texts.length > 1 && <button className="btn ghost" onClick={() => { set({ texts: texts.filter((_, i) => i !== Math.min(ti, texts.length - 1)) }); setTi(0) }}>Apagar este texto</button>}
            <Toggle label={`Assinatura ${brand.handle}`} checked={mark} onChange={v => set({ mark: v })} />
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
  const size = Math.round(Math.min(W, H) * (t.size / 100))
  const fg = t.color === 'dark' ? b.ink : t.color === 'accent' ? b.accent : '#fff'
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
      ctx.fillStyle = t.color === 'accent' ? b.ink : b.accent; ctx.fillRect(W / 2 - w / 2, y - lh / 2, w, lh)
      ctx.fillStyle = t.color === 'accent' ? b.accent : t.color === 'dark' ? b.ink : '#fff'
    } else if (t.style === 'outline') {
      ctx.lineJoin = 'round'; ctx.lineWidth = size * 0.16; ctx.strokeStyle = t.color === 'dark' ? '#fff' : b.ink
      ctx.strokeText(l, W / 2, y); ctx.fillStyle = fg
    } else { ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = size * 0.3; ctx.fillStyle = fg }
    ctx.fillText(l, W / 2, y)
  })
  ctx.restore()
}
