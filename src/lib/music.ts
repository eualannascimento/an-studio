export type Track = { title: string; artist: string; cover: string; lyrics: string[] }

/** Capa e título via oEmbed público do Spotify (sem login) */
export async function fromSpotifyLink(url: string): Promise<Partial<Track>> {
  const r = await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(url)}`)
  if (!r.ok) throw new Error('Link do Spotify inválido')
  const j = await r.json()
  return { title: j.title, cover: j.thumbnail_url }
}

/** Letras abertas via LRCLIB */
export async function searchLyrics(q: string) {
  const r = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(q)}`)
  if (!r.ok) throw new Error('Busca de letra indisponível')
  const j: { trackName: string; artistName: string; plainLyrics?: string; syncedLyrics?: string }[] = await r.json()
  return j.filter(x => x.plainLyrics).slice(0, 8).map(x => ({
    title: x.trackName,
    artist: x.artistName,
    lyrics: x.plainLyrics!.split('\n').map(l => l.trim()).filter(Boolean),
  }))
}

/** Capa via iTunes Search (alta resolução, CORS aberto) */
export async function searchCover(q: string) {
  const r = await fetch(`https://itunes.apple.com/search?media=music&entity=song&limit=1&term=${encodeURIComponent(q)}`)
  const j = await r.json()
  const a = j.results?.[0]?.artworkUrl100 as string | undefined
  return a?.replace('100x100', '1000x1000')
}
