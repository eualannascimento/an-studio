import { useEffect, useRef, useState } from 'react'
import type { Brand } from '../lib/brand'
import { run } from '../lib/ffmpeg'
import { canvasToBlob, drawWatermark, shareOrDownload } from '../lib/image'
import { DropZone, Segmented, Slider, Toggle } from '../ui'

type Frame = 'original' | 'story' | 'square' | 'feed45'
type Look = 'none' | 'pb' | 'film' | 'vivid' | 'noir'
const LOOK_VF: Record<Look, string> = {
  none: '',
  pb: 'hue=s=0,eq=contrast=1.15',
  noir: 'hue=s=0,eq=contrast=1.45:brightness=-0.04,noise=alls=14:allf=t,vignette=PI/4',
  film: 'eq=contrast=0.95:saturation=0.82,colorbalance=rs=.06:bs=-.06,noise=alls=10:allf=t,vignette=PI/5',
  vivid: 'eq=contrast=1.1:saturation=1.3',
}
const RATIO: Record<Exclude<Frame, 'original'>, [number, number]> = { story: [9, 16], square: [1, 1], feed45: [4, 5] }

export default function VideoEditor({ brand, toast }: { brand: Brand; toast: (m: string) => void }) {
  const [file, setFile] = useState<File | null>(null)
  const [url, setUrl] = useState('')
  const [dur, setDur] = useState(0)
  const [dim, setDim] = useState({ w: 0, h: 0 })
  const [a, setA] = useState(0)
  const [b, setB] = useState(0)
  const [frame, setFrame] = useState<Frame>('story')
  const [look, setLook] = useState<Look>('none')
  const [speed, setSpeed] = useState(1)
  const [mute, setMute] = useState(false)
  const [track, setTrack] = useState<File | null>(null)
  const [mark, setMark] = useState(brand.watermark)
  const [prog, setProg] = useState<number | null>(null)
  const [msg, setMsg] = useState('')
  const vid = useRef<HTMLVideoElement>(null)
  const audioIn = useRef<HTMLInputElement>(null)

  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])

  const [thumbs, setThumbs] = useState<string[]>([])
  const open = (f: File) => {
    setFile(f); setUrl(URL.createObjectURL(f)); setTrack(null); setThumbs([])
    if (f.size > 250_000_000) toast('Arquivo pesado (> 250 MB): no iPhone pode faltar memória. Corte um trecho curto antes de exportar.')
  }

  /** Filmstrip: 10 quadros para guiar o corte */
  const buildThumbs = async (src: string, d: number) => {
    const v = document.createElement('video'); v.src = src; v.muted = true; v.playsInline = true; v.preload = 'auto'
    await new Promise(r => { v.onloadeddata = r; v.onerror = r })
    const c = document.createElement('canvas'); c.height = 64; c.width = Math.round(64 * (v.videoWidth / v.videoHeight || 1))
    const out: string[] = []
    for (let i = 0; i < 10; i++) {
      v.currentTime = (d * (i + 0.5)) / 10
      await new Promise(r => { v.onseeked = r; setTimeout(r, 1500) })
      c.getContext('2d')!.drawImage(v, 0, 0, c.width, c.height)
      out.push(c.toDataURL('image/jpeg', 0.6))
    }
    setThumbs(out)
  }

  const outSize = () => {
    if (frame === 'original') return { w: dim.w - (dim.w % 2), h: dim.h - (dim.h % 2) }
    const [rw, rh] = RATIO[frame]
    const w = Math.min(dim.w, Math.round((dim.h * rw) / rh))
    const h = Math.round((w * rh) / rw)
    return { w: w - (w % 2), h: h - (h % 2) }
  }

  const vfChain = (extra = '') => {
    const { w, h } = outSize()
    const parts = [frame !== 'original' ? `crop=${w}:${h}` : '', LOOK_VF[look], speed !== 1 ? `setpts=${(1 / speed).toFixed(3)}*PTS` : '', extra].filter(Boolean)
    return parts.join(',') || 'null'
  }

  const watermarkPng = async () => {
    const { w, h } = outSize()
    const c = document.createElement('canvas'); c.width = w; c.height = h
    drawWatermark(c.getContext('2d')!, w, h, brand)
    return new File([await canvasToBlob(c)], 'wm.png', { type: 'image/png' })
  }

  const exec = async (label: string, fn: () => Promise<{ blob: Blob; name: string }>) => {
    setMsg(label); setProg(0)
    try { const { blob, name } = await fn(); await shareOrDownload(blob, name) }
    catch (e) { toast((e as Error).message) }
    finally { setProg(null); setMsg('') }
  }

  const ss = () => ['-ss', a.toFixed(2), '-t', (b - a).toFixed(2)]
  const atempo = speed !== 1 ? ['-af', `atempo=${speed}`] : []

  const toMp4 = () => exec('Gerando vídeo…', async () => {
    if (!file) throw new Error('Sem vídeo')
    const extra: { name: string; file: File }[] = []
    if (mark) extra.push({ name: 'wm.png', file: await watermarkPng() })
    if (track) extra.push({ name: 'track.' + (track.name.split('.').pop() || 'mp3'), file: track })
    const trackName = extra.find(e => e.name.startsWith('track'))?.name
    const blob = await run(file, inName => {
      const args = [...ss(), '-i', inName]
      if (mark) args.push('-i', 'wm.png')
      if (trackName) args.push('-i', trackName)
      const vf = vfChain()
      const fc = mark ? `[0:v]${vf}[v];[v][1:v]overlay=0:0[out]` : `[0:v]${vf}[out]`
      args.push('-filter_complex', fc, '-map', '[out]')
      if (trackName) args.push('-map', `${mark ? 2 : 1}:a`, '-shortest')
      else if (!mute) args.push('-map', '0:a?', ...atempo)
      if (mute && !trackName) args.push('-an')
      args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', 'out.mp4')
      return args
    }, 'out.mp4', 'video/mp4', setProg, extra)
    return { blob, name: `an-${Date.now()}.mp4` }
  })

  const toGif = () => exec('Gerando GIF…', async () => {
    if (!file) throw new Error('Sem vídeo')
    const blob = await run(file, i => [...ss(), '-i', i, '-vf', `${vfChain('fps=12,scale=480:-2:flags=lanczos')},split[s0][s1];[s0]palettegen=max_colors=128[p];[s1][p]paletteuse=dither=bayer`, '-loop', '0', 'out.gif'], 'out.gif', 'image/gif', setProg)
    return { blob, name: `an-${Date.now()}.gif` }
  })

  const toSticker = () => exec('Gerando figurinha animada…', async () => {
    if (!file) throw new Error('Sem vídeo')
    const len = Math.min(b - a, 6)
    const blob = await run(file, i => ['-ss', a.toFixed(2), '-t', len.toFixed(2), '-i', i, '-vf', `${vfChain('fps=15,scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000')}`, '-c:v', 'libwebp', '-lossless', '0', '-q:v', '45', '-loop', '0', '-an', 'out.webp'], 'out.webp', 'image/webp', setProg)
    if (blob.size > 500_000) toast('Ficou acima de 500 KB: encurte o trecho para o WhatsApp aceitar.')
    return { blob, name: `an-${Date.now()}-sticker.webp` }
  })

  const toMp3 = () => exec('Extraindo áudio…', async () => {
    if (!file) throw new Error('Sem vídeo')
    const blob = await run(file, i => [...ss(), '-i', i, '-vn', '-c:a', 'libmp3lame', '-q:a', '2', 'out.mp3'], 'out.mp3', 'audio/mpeg', setProg)
    return { blob, name: `an-${Date.now()}.mp3` }
  })

  const toBoomerang = () => exec('Gerando boomerang…', async () => {
    if (!file) throw new Error('Sem vídeo')
    const len = Math.min(b - a, 3)
    const blob = await run(file, i => ['-ss', a.toFixed(2), '-t', len.toFixed(2), '-i', i, '-filter_complex', `[0:v]${vfChain('fps=30,scale=720:-2')},split[x][y];[y]reverse[r];[x][r]concat=n=2:v=1,loop=2:size=180[out]`, '-map', '[out]', '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', 'out.mp4'], 'out.mp4', 'video/mp4', setProg)
    return { blob, name: `an-boomerang-${Date.now()}.mp4` }
  })

  const toWhatsApp = () => exec('Comprimindo para WhatsApp…', async () => {
    if (!file) throw new Error('Sem vídeo')
    const blob = await run(file, i => [...ss(), '-i', i, '-vf', vfChain("scale='min(720,iw)':-2"), ...(mute ? ['-an'] : ['-c:a', 'aac', '-b:a', '96k', ...atempo]), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '28', '-maxrate', '1500k', '-bufsize', '3000k', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', 'out.mp4'], 'out.mp4', 'video/mp4', setProg)
    if (blob.size > 16_000_000) toast('Passou de 16 MB: encurte o trecho para enviar no WhatsApp.')
    return { blob, name: `an-whatsapp-${Date.now()}.mp4` }
  })

  /** Quadro atual como imagem: ótimo para capa de Reels/YouTube. Não precisa do ffmpeg. */
  const grabFrame = async () => {
    const v = vid.current
    if (!v || !v.videoWidth) return
    const { w, h } = outSize()
    const c = document.createElement('canvas'); c.width = w; c.height = h
    const ctx = c.getContext('2d')!
    ctx.drawImage(v, (v.videoWidth - w) / 2, (v.videoHeight - h) / 2, w, h, 0, 0, w, h)
    if (mark) drawWatermark(ctx, w, h, brand)
    try { await shareOrDownload(await canvasToBlob(c, 'image/jpeg', 0.94), `an-capa-${Date.now()}.jpg`) } catch (e) { toast((e as Error).message) }
  }

  if (!file) return <DropZone accept="video/*" label="Escolha um vídeo" hint="MP4 ou MOV do iPhone. Tudo é processado no seu aparelho; vídeos curtos (até ~2 min) rodam melhor." onFile={open} />

  const { w, h } = dim.w ? outSize() : { w: 9, h: 16 }

  return (
    <div className="editor">
      <div className="stage">
        <div className="vframe" style={{ aspectRatio: `${w} / ${h}` }}>
          <video ref={vid} src={url} playsInline controls muted={mute}
            style={{ filter: look === 'pb' || look === 'noir' ? 'grayscale(1) contrast(1.2)' : look === 'vivid' ? 'saturate(1.3)' : look === 'film' ? 'saturate(.8) sepia(.15)' : 'none', objectFit: frame === 'original' ? 'contain' : 'cover' }}
            onError={() => toast('Este navegador não reproduz esse vídeo (HEVC/HDR do iPhone no Chrome). Tente no Safari ou exporte em “Mais compatível”.')}
            onLoadedMetadata={e => { const v = e.currentTarget; setDur(v.duration); setA(0); setB(Math.min(v.duration, 60)); setDim({ w: v.videoWidth, h: v.videoHeight }); buildThumbs(url, v.duration); if (v.duration > 180) toast('Vídeo longo: para redes sociais e para o iPhone, prefira cortar até 60 s.') }}
            onTimeUpdate={e => { const v = e.currentTarget; if (v.currentTime >= b) { v.pause(); v.currentTime = a } }} />
        </div>
        {prog !== null && <div className="busy"><span className="spinner" />{msg} {Math.round(prog * 100)}%<small>Na primeira vez o motor de vídeo é baixado (~30 MB).</small></div>}
      </div>

      <aside className="tools">
        <div className="panel">
          <h3>Corte</h3>
          {thumbs.length > 0 && <div className="strip" aria-hidden="true">
            {thumbs.map((t, i) => <img key={i} src={t} alt="" />)}
            <i style={{ left: 0, width: `${(a / dur) * 100}%` }} />
            <i style={{ left: `${(b / dur) * 100}%`, right: 0 }} />
          </div>}
          <Slider label="Início" min={0} max={dur} step={0.05} value={a} fmt={t} onChange={v => { setA(Math.min(v, b - 0.2)); if (vid.current) vid.current.currentTime = v }} />
          <Slider label="Fim" min={0} max={dur} step={0.05} value={b} fmt={t} onChange={v => { setB(Math.max(v, a + 0.2)); if (vid.current) vid.current.currentTime = v }} />
          <p className="hint">Duração: {t(b - a)}</p>

          <h3>Formato</h3>
          <Segmented value={frame} onChange={setFrame} options={[['story', '9:16'], ['feed45', '4:5'], ['square', '1:1'], ['original', 'Original']]} />

          <h3>Estilo</h3>
          <Segmented value={look} onChange={setLook} options={[['none', 'Original'], ['pb', 'P&B'], ['noir', 'Noir'], ['film', 'Filme'], ['vivid', 'Vívido']]} />
          <Slider label="Velocidade" min={0.5} max={2} step={0.25} value={speed} onChange={setSpeed} fmt={v => `${v}×`} />

          <h3>Áudio</h3>
          <div className="row">
            <Toggle label="Remover áudio" checked={mute} onChange={setMute} />
            <button className="btn" onClick={() => audioIn.current?.click()}>{track ? 'Trocar música' : 'Adicionar música'}</button>
            {track && <button className="btn ghost" onClick={() => setTrack(null)}>Tirar</button>}
          </div>
          {track && <p className="hint">♪ {track.name} substitui o áudio original</p>}
          <input ref={audioIn} type="file" accept="audio/*" hidden onChange={e => { const f = e.target.files?.[0]; if (f) setTrack(f) }} />
          <Toggle label={`Assinatura ${brand.handle}`} checked={mark} onChange={setMark} />
        </div>

        <div className="export">
          <button className="btn primary" onClick={toMp4} disabled={prog !== null}>Salvar vídeo</button>
          <button className="btn" onClick={toGif} disabled={prog !== null}>GIF</button>
          <button className="btn" onClick={toSticker} disabled={prog !== null}>Figurinha</button>
          <button className="btn" onClick={toMp3} disabled={prog !== null}>MP3</button>
          <button className="btn" onClick={toBoomerang} disabled={prog !== null}>Boomerang</button>
          <button className="btn" onClick={toWhatsApp} disabled={prog !== null}>WhatsApp leve</button>
          <button className="btn" onClick={grabFrame} disabled={prog !== null}>Capa (quadro atual)</button>
          <button className="btn ghost" onClick={() => setFile(null)}>Trocar</button>
        </div>
      </aside>
    </div>
  )
}

const t = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`
