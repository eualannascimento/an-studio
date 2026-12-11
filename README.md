# AN Studio

Editor de foto, vídeo e cards de música com a identidade do Alan Nascimento. Roda 100% no navegador (iPhone, iPad, Mac, PC): nada é enviado a servidores.

## Recursos
- **Foto**: formatos das redes (Story/Reels/TikTok, Feed 4:5, 1:1, 16:9, LinkedIn), zoom/arrastar, girar, espelhar; estilos (AN Assinatura, P&B, Noir, Filme, Vívido, Frio, Sépia, Desbotado); brilho, contraste, saturação, temperatura, granulado, vinheta, desfoque; **remover fundo com IA** (sem fundo, cor da marca, modo retrato); legenda; assinatura.
- **Exportar**: JPG, PNG, figurinha WhatsApp (WebP 512×512 < 100 KB), sticker iPhone (PNG com contorno). No iOS abre a folha de compartilhamento (Fotos, AirDrop, WhatsApp).
- **Vídeo** (ffmpeg.wasm): cortar trecho, formato 9:16/4:5/1:1, estilos, velocidade, remover áudio, trocar música, assinatura; exportar MP4, GIF, figurinha animada WebP, MP3.
- **Música**: link do Spotify (capa/título) ou busca; letra via LRCLIB; card de Letra ou Capa para Story/Feed.
- **Marca**: nome, @, cores e posição da assinatura, salvos no aparelho.
- **PWA**: no iPhone, Safari → Compartilhar → “Adicionar à Tela de Início”.

## Rodar
```bash
npm install
npm run dev
```

## Motores (vídeo e remoção de fundo)
```bash
./scripts/fetch-engines.sh
```

## Publicação
- **GitHub Pages**: automático a cada push na `main` (`.github/workflows/pages.yml`).
- **Artefato no Claude**: `VITE_ARTIFACT=1 npx vite build --outDir dist-art` (sem vídeo e sem remover fundo).
- **Vercel (privado)**: `npx vercel --prod` + Deployment Protection.

## Testes
```bash
npm test
```

## Limites conhecidos
- Safari não gera WebP pelo canvas: a figurinha estática sai em PNG 512×512 (a animada, via ffmpeg, sai em WebP).
- Vídeos longos (>2 min) ou 4K podem estourar a memória no iPhone; o motor é single-thread para dispensar headers COOP/COEP.
- Remoção de fundo e ffmpeg baixam modelos na primeira vez (~40 MB e ~30 MB, depois em cache).
