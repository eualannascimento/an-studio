import type { Brand } from '../lib/brand'
import { DEFAULT_BRAND, FONTS } from '../lib/brand'
import { canvasToBlob, loadImage, preloadLogo } from '../lib/image'
import { Field, Segmented, Toggle } from '../ui'

export default function BrandSettings({ brand, onChange }: { brand: Brand; onChange: (b: Brand) => void }) {
  const set = <K extends keyof Brand>(k: K, v: Brand[K]) => onChange({ ...brand, [k]: v })
  const upLogo = async (f: File) => {
    const img = await loadImage(f)
    const k = Math.min(1, 320 / Math.max(img.naturalWidth, img.naturalHeight))
    const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k)
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
    const b = await canvasToBlob(c, 'image/png')
    const url = await new Promise<string>(r => { const fr = new FileReader(); fr.onload = () => r(fr.result as string); fr.readAsDataURL(b) })
    await preloadLogo(url)
    onChange({ ...brand, logo: url, markType: 'logo' })
  }
  return (
    <div className="brand">
      <div className="brand-preview" style={{ background: brand.ink, color: brand.paper, fontFamily: brand.font }}>
        <span style={{ color: brand.accent }}>●</span>
        <strong>{brand.name}</strong>
        <small>{brand.handle}</small>
      </div>
      <div className="panel">
        <p className="hint">Esses padrões são aplicados em todas as exportações: assinatura, cor de fundo, etiquetas de texto e cards.</p>
        <Field label="Nome"><input className="input" value={brand.name} onChange={e => set('name', e.target.value)} /></Field>
        <Field label="Assinatura (@)"><input className="input" value={brand.handle} onChange={e => set('handle', e.target.value)} /></Field>
        <div className="colors">
          <Field label="Escura"><input type="color" value={brand.ink} onChange={e => set('ink', e.target.value)} /></Field>
          <Field label="Clara"><input type="color" value={brand.paper} onChange={e => set('paper', e.target.value)} /></Field>
          <Field label="Destaque"><input type="color" value={brand.accent} onChange={e => set('accent', e.target.value)} /></Field>
        </div>
        <Field label="Fonte">
          <select className="input" value={FONTS.find(f => f.css === brand.font)?.id ?? 'sf'} onChange={e => set('font', FONTS.find(f => f.id === e.target.value)!.css)}>
            {FONTS.map(f => <option key={f.id} value={f.id}>{f.label}</option>)}
          </select>
        </Field>
        <Field label="Logo (PNG transparente de preferência)"><input type="file" accept="image/*" onChange={e => { const f = e.target.files?.[0]; if (f) upLogo(f) }} /></Field>
        {brand.logo && <div className="row"><img src={brand.logo} alt="Logo atual" className="logo-thumb" /><button className="btn ghost" onClick={() => onChange({ ...brand, logo: '', markType: 'handle' })}>Remover logo</button></div>}
        <Segmented value={brand.markType} onChange={v => set('markType', v)} options={[['handle', 'Assinatura em texto'], ['logo', 'Logo']]} />
        <Toggle label="Assinatura ligada por padrão" checked={brand.watermark} onChange={v => set('watermark', v)} />
        <Segmented value={brand.watermarkPos} onChange={v => set('watermarkPos', v)} options={[['tl', '↖'], ['tr', '↗'], ['bl', '↙'], ['br', '↘']]} />
        <button className="btn ghost" onClick={() => onChange(DEFAULT_BRAND)}>Restaurar padrão</button>
      </div>
    </div>
  )
}
