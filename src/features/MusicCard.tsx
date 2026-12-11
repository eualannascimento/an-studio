import { useEffect, useRef, useState } from 'react'
import type { Brand } from '../lib/brand'
import { canvasToBlob, drawWatermark, loadImage, shareOrDownload, softBlur, wrap } from '../lib/image'
import { fromSpotifyLink, searchCover, searchLyrics, type Track } from '../lib/music'
import { Field, Segmented, Toggle } from '../ui'

type Layout = 'cover' | 'lyrics'
type Size = 'story' | 'square'

export default function MusicCard({ brand, toast }: { brand: Brand; toast: (m: string) => void }) {
  const [q, setQ] = useState('')
  const [results, setResults] = useState<Omit<Track, 'cover'>[]>([])
  const [track, setTrack] = useState<Track | null>(null)
  const [coverImg, setCoverImg] = useState<HTMLImageElement | null>(null)
  const [picked, setPicked] = useState<number[]>([])
  const [layout, setLayout] = useState<Layout>('lyrics')
  const [size, setSize] = useState<Size>('story')
  const [mark, setMark] = useState(brand.watermark)
  const [blurBg, setBlurBg] = useState(false)
  const [busy, setBusy] = useState(false)
  const view = useRef<HTMLCanvasElement>(null)

  const search = async () => {
    if (!q.trim()) return
    setBusy(true)
    try {
      if (/open\.spotify\.com/.test(q)) {
        const s = await fromSpotifyLink(q.trim())
        const found = await searchLyrics(s.title || '').catch(() => [])
        setResults(found)
        const first = found[0]
        pick({ title: s.title || '', artist: first?.artist || '', lyrics: first?.lyrics || [] }, s.cover)
      } else {
        const r = await searchLyrics(q)
        setResults(r)
        if (!r.length) toast('Nada encontrado. Tente “música artista”.')
      }
    } catch { setManual(true); toast('Busca online indisponível aqui. Preencha à mão abaixo.') } finally { setBusy(false) }
  }

  const [manual, setManual] = useState(false)
  const [m, setM] = useState({ title: '', artist: '', lyrics: '' })
  const applyManual = () => {
    setTrack({ title: m.title, artist: m.artist, cover: '', lyrics: m.lyrics.split('\n').map(l => l.trim()).filter(Boolean) })
    setPicked([])
  }

  const pick = async (r: Omit<Track, 'cover'>, cover?: string) => {
    const c = cover || (await searchCover(`${r.title} ${r.artist}`).catch(() => undefined)) || ''
    setTrack({ ...r, cover: c }); setPicked([])
    setCoverImg(c ? await loadImage(c).catch(() => null) : null)
  }

  useEffect(() => {
    const c = view.current
    if (!c || !track) return
    draw(c, { track, cover: coverImg, lines: [...picked].sort((x, y) => x - y).map(i => track.lyrics[i]), layout, size, brand, mark, blurBg, scale: 0.5 })
  })

  const save = async () => {
    if (!track) return
    const c = document.createElement('canvas')
    draw(c, { track, cover: coverImg, lines: [...picked].sort((x, y) => x - y).map(i => track.lyrics[i]), layout, size, brand, mark, blurBg, scale: 1 })
    try { await shareOrDownload(await canvasToBlob(c, 'image/png'), `an-musica-${Date.now()}.png`) }
    catch { toast('A capa bloqueou a exportação. Envie a capa manualmente.') }
  }

  return (
    <div className="editor">
      <div className="stage">
        {track ? <canvas ref={view} className="canvas" /> : <div className="empty"><strong>Card de música</strong><p>Cole um link do Spotify ou busque pelo nome. Monte um card com capa ou trechos da letra para Stories.</p></div>}
      </div>
      <aside className="tools">
        <div className="panel">
          <form className="row" onSubmit={e => { e.preventDefault(); search() }}>
            <input className="input" value={q} onChange={e => setQ(e.target.value)} placeholder="Link do Spotify ou “música artista”" />
            <button className="btn primary" disabled={busy}>{busy ? '…' : 'Buscar'}</button>
          </form>
          <button className="btn ghost" onClick={() => setManual(v => !v)}>{manual ? 'Fechar preenchimento manual' : 'Preencher à mão'}</button>
          {manual && <>
            <input className="input" placeholder="Música" value={m.title} onChange={e => setM({ ...m, title: e.target.value })} />
            <input className="input" placeholder="Artista" value={m.artist} onChange={e => setM({ ...m, artist: e.target.value })} />
            <textarea rows={4} placeholder="Cole a letra (uma linha por verso)" value={m.lyrics} onChange={e => setM({ ...m, lyrics: e.target.value })} />
            <button className="btn" onClick={applyManual} disabled={!m.title}>Usar</button>
          </>}
          {results.length > 0 && <div className="list">{results.map((r, i) =>
            <button key={i} className={`item ${track?.title === r.title && track.artist === r.artist ? 'on' : ''}`} onClick={() => pick(r)}><b>{r.title}</b><span>{r.artist}</span></button>)}</div>}

          {track && <>
            <Segmented value={layout} onChange={setLayout} options={[['lyrics', 'Letra'], ['cover', 'Capa']]} />
            <Segmented value={size} onChange={setSize} options={[['story', 'Story 9:16'], ['square', 'Feed 1:1']]} />
            <Field label="Capa personalizada"><input type="file" accept="image/*" onChange={async e => { const f = e.target.files?.[0]; if (f) setCoverImg(await loadImage(f)) }} /></Field>
            {layout === 'lyrics' && <>
              <h3>Toque para escolher até 5 versos</h3>
              <div className="lyrics">{track.lyrics.map((l, i) =>
                <button key={i} aria-pressed={picked.includes(i)} onClick={() => setPicked(p => p.includes(i) ? p.filter(x => x !== i) : p.length < 5 ? [...p, i] : p)}>{l}</button>)}
                {!track.lyrics.length && <p className="hint">Letra não encontrada. Use o modo Capa.</p>}
              </div>
            </>}
            {layout === 'lyrics' && coverImg && <Toggle label="Fundo com capa desfocada" checked={blurBg} onChange={setBlurBg} />}
            <Toggle label={`Assinatura ${brand.handle}`} checked={mark} onChange={setMark} />
          </>}
        </div>
        {track && <div className="export"><button className="btn primary" onClick={save}>Salvar card</button></div>}
      </aside>
    </div>
  )
}

type DrawOpts = { track: Track; cover: HTMLImageElement | null; lines: string[]; layout: Layout; size: Size; brand: Brand; mark: boolean; blurBg: boolean; scale: number }

function dominant(img: HTMLImageElement) {
  try {
    const c = document.createElement('canvas'); c.width = c.height = 8
    const x = c.getContext('2d')!; x.drawImage(img, 0, 0, 8, 8)
    const d = x.getImageData(0, 0, 8, 8).data
    let r = 0, g = 0, b = 0
    for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2] }
    const n = d.length / 4, k = 0.62
    return `rgb(${(r / n) * k | 0},${(g / n) * k | 0},${(b / n) * k | 0})`
  } catch { return '#2a2a2e' }
}

function draw(c: HTMLCanvasElement, o: DrawOpts) {
  const W = 1080 * o.scale, H = (o.size === 'story' ? 1920 : 1080) * o.scale
  c.width = W; c.height = H
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  const u = W / 1080
  const f = o.brand.font
  const bgColor = o.cover ? dominant(o.cover) : o.brand.ink

  // background
  if (o.cover && (o.layout === 'cover' || o.blurBg)) {
    const s = Math.max(W, H)
    ctx.drawImage(o.cover, (W - s) / 2, (H - s) / 2, s, s)
    softBlur(ctx, W, H, 60 * u)
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(0, 0, W, H)
  } else { ctx.fillStyle = bgColor; ctx.fillRect(0, 0, W, H) }

  const pad = 90 * u
  if (o.layout === 'cover') {
    const cs = W * 0.72, cx = (W - cs) / 2, cy = H / 2 - cs / 2 - 80 * u
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 60 * u; ctx.shadowOffsetY = 24 * u
    roundRect(ctx, cx, cy, cs, cs, 24 * u); ctx.fillStyle = '#111'; ctx.fill(); ctx.restore()
    if (o.cover) { ctx.save(); roundRect(ctx, cx, cy, cs, cs, 24 * u); ctx.clip(); ctx.drawImage(o.cover, cx, cy, cs, cs); ctx.restore() }
    ctx.fillStyle = '#fff'; ctx.textAlign = 'left'
    ctx.font = `700 ${56 * u}px ${f}`; ctx.fillText(clip(ctx, o.track.title, cs), cx, cy + cs + 90 * u)
    ctx.font = `500 ${40 * u}px ${f}`; ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fillText(clip(ctx, o.track.artist, cs), cx, cy + cs + 145 * u)
    // progress bar
    const by = cy + cs + 200 * u
    ctx.fillStyle = 'rgba(255,255,255,.25)'; roundRect(ctx, cx, by, cs, 8 * u, 4 * u); ctx.fill()
    ctx.fillStyle = '#fff'; roundRect(ctx, cx, by, cs * 0.38, 8 * u, 4 * u); ctx.fill()
  } else {
    const top = o.size === 'story' ? 260 * u : pad
    if (o.cover) { ctx.save(); roundRect(ctx, pad, top, 120 * u, 120 * u, 12 * u); ctx.clip(); ctx.drawImage(o.cover, pad, top, 120 * u, 120 * u); ctx.restore() }
    const tx = o.cover ? pad + 150 * u : pad
    ctx.fillStyle = '#fff'; ctx.textAlign = 'left'
    ctx.font = `700 ${44 * u}px ${f}`; ctx.fillText(clip(ctx, o.track.title, W - tx - pad), tx, top + 55 * u)
    ctx.font = `500 ${34 * u}px ${f}`; ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fillText(clip(ctx, o.track.artist, W - tx - pad), tx, top + 102 * u)
    const size = (o.size === 'story' ? 72 : 60) * u
    ctx.font = `800 ${size}px ${f}`; ctx.fillStyle = '#fff'
    let y = top + 120 * u + 140 * u
    const lines = o.lines.length ? o.lines : ['Escolha versos ao lado']
    for (const l of lines) for (const w of wrap(ctx, l, W - pad * 2)) { ctx.fillText(w, pad, y); y += size * 1.2 }
  }
  if (o.mark) drawWatermark(ctx, W, H, o.brand)
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath()
}
function clip(ctx: CanvasRenderingContext2D, s: string, max: number) {
  if (ctx.measureText(s).width <= max) return s
  while (s.length && ctx.measureText(s + '…').width > max) s = s.slice(0, -1)
  return s + '…'
}
