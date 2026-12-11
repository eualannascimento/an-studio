#!/usr/bin/env bash
# Copia o motor de vídeo (ffmpeg.wasm) e baixa o modelo de remoção de fundo para public/,
# para o app funcionar sem CDN (e offline). Rode após `npm ci`.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p public/ffmpeg public/imgly
cp node_modules/@ffmpeg/core/dist/esm/ffmpeg-core.* public/ffmpeg/
V=$(node -p "JSON.parse(require('fs').readFileSync('node_modules/@imgly/background-removal/package.json','utf8')).version")
BASE="https://staticimgly.com/@imgly/background-removal-data/$V/dist"
curl -sfL "$BASE/resources.json" -o /tmp/imgly-resources.json
node -e '
const r=require("/tmp/imgly-resources.json");const keep=["/models/isnet_quint8","/onnxruntime-web/ort-wasm-simd-threaded.wasm","/onnxruntime-web/ort-wasm-simd-threaded.mjs","/onnxruntime-web/ort-wasm-simd-threaded.jsep.wasm","/onnxruntime-web/ort-wasm-simd-threaded.jsep.mjs"];
const o={};for(const k of keep)o[k]=r[k];require("fs").writeFileSync("public/imgly/resources.json",JSON.stringify(o));
for(const k of keep)for(const c of r[k].chunks)console.log(c.name)' | while read -r n; do
  [ -f "public/imgly/$n" ] || curl -sfL "$BASE/$n" -o "public/imgly/$n"
done
echo "motores prontos"
