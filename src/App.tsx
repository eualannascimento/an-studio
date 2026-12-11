import { useEffect, useState } from 'react'
import BrandSettings from './features/BrandSettings'
import Create from './features/Create'
import MusicCard from './features/MusicCard'
import PhotoEditor from './features/PhotoEditor'
import VideoEditor from './features/VideoEditor'
import { loadBrand, saveBrand } from './lib/brand'
import { preloadLogo } from './lib/image'

const ART = import.meta.env.VITE_ARTIFACT === '1'
const TABS = [['photo', 'Foto'], ['video', 'Vídeo'], ['create', 'Criar'], ['music', 'Música'], ['brand', 'Marca']] as const
type Tab = (typeof TABS)[number][0]

export default function App() {
  const [tab, setTab] = useState<Tab>('photo')
  const [brand, setBrand] = useState(loadBrand)
  const [msg, setMsg] = useState('')
  const [, bump] = useState(0)
  useEffect(() => { saveBrand(brand); preloadLogo(brand.logo).then(() => bump(n => n + 1)) }, [brand])
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(''), 4200); return () => clearTimeout(t) }, [msg])

  return (
    <div className="app" style={{ ['--accent' as string]: brand.accent }}>
      <header className="top">
        <div className="logo"><b>AN</b> Studio</div>
        <nav className="main-nav">{TABS.map(([k, l]) => <button key={k} aria-current={tab === k} onClick={() => setTab(k)}>{l}</button>)}</nav>
      </header>
      <main>
        <div hidden={tab !== 'photo'}><PhotoEditor brand={brand} toast={setMsg} /></div>
        <div hidden={tab !== 'video'}>{ART ? <div className="drop"><strong>Vídeo na versão completa</strong><p>O motor de vídeo precisa da versão publicada no Vercel. Aqui no Claude ficam foto, música e marca.</p></div> : <VideoEditor brand={brand} toast={setMsg} />}</div>
        <div hidden={tab !== 'create'}><Create brand={brand} toast={setMsg} /></div>
        <div hidden={tab !== 'music'}><MusicCard brand={brand} toast={setMsg} /></div>
        {tab === 'brand' && <BrandSettings brand={brand} onChange={setBrand} />}
      </main>
      {msg && <div className="toast" role="status" onClick={() => setMsg('')}>{msg}</div>}
    </div>
  )
}
