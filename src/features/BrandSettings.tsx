import type { Brand } from '../lib/brand'
import { DEFAULT_BRAND } from '../lib/brand'
import { Field, Segmented, Toggle } from '../ui'

export default function BrandSettings({ brand, onChange }: { brand: Brand; onChange: (b: Brand) => void }) {
  const set = <K extends keyof Brand>(k: K, v: Brand[K]) => onChange({ ...brand, [k]: v })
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
        <Toggle label="Assinatura ligada por padrão" checked={brand.watermark} onChange={v => set('watermark', v)} />
        <Segmented value={brand.watermarkPos} onChange={v => set('watermarkPos', v)} options={[['tl', '↖'], ['tr', '↗'], ['bl', '↙'], ['br', '↘']]} />
        <button className="btn ghost" onClick={() => onChange(DEFAULT_BRAND)}>Restaurar padrão</button>
      </div>
    </div>
  )
}
