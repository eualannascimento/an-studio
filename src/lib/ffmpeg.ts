import { FFmpeg } from '@ffmpeg/ffmpeg'
import { fetchFile, toBlobURL } from '@ffmpeg/util'

let inst: FFmpeg | null = null
let loading: Promise<FFmpeg> | null = null

/** Single-thread core: no COOP/COEP headers needed, works on Safari/iOS */
export function getFFmpeg(onLog?: (m: string) => void) {
  if (inst) return Promise.resolve(inst)
  loading ??= (async () => {
    const ff = new FFmpeg()
    if (onLog) ff.on('log', ({ message }) => onLog(message))
    const base = 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm'
    await ff.load({
      coreURL: await toBlobURL(`${base}/ffmpeg-core.js`, 'text/javascript'),
      wasmURL: await toBlobURL(`${base}/ffmpeg-core.wasm`, 'application/wasm'),
    })
    inst = ff
    return ff
  })()
  return loading
}

export async function run(
  input: File,
  args: (inName: string) => string[],
  outName: string,
  mime: string,
  onProgress?: (p: number) => void,
  extra?: { name: string; file: File }[],
) {
  const ff = await getFFmpeg()
  const ext = input.name.split('.').pop() || 'mp4'
  const inName = `in.${ext}`
  await ff.writeFile(inName, await fetchFile(input))
  for (const e of extra ?? []) await ff.writeFile(e.name, await fetchFile(e.file))
  const handler = ({ progress }: { progress: number }) => onProgress?.(Math.min(1, Math.max(0, progress)))
  ff.on('progress', handler)
  try {
    const code = await ff.exec(args(inName))
    if (code !== 0) throw new Error('O processamento falhou. Tente um trecho menor.')
    const data = await ff.readFile(outName)
    return new Blob([data as Uint8Array<ArrayBuffer>], { type: mime })
  } finally {
    ff.off('progress', handler)
    await ff.deleteFile(inName).catch(() => {})
    await ff.deleteFile(outName).catch(() => {})
  }
}
