#!/bin/zsh -f
set -eu
umask 077
cd -- "${0:A:h}"
[[ $(uname -m) == arm64 && $(uname -s) == Darwin ]] || { echo 'O instalador de vídeo requer um Mac com chip Apple.'; exit 1; }
pnpm="$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/bin/fallback/pnpm"
[[ -x "$pnpm" ]] || pnpm="$(whence -p pnpm || true)"
[[ -x "$pnpm" && -x '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' ]] || { echo 'Confira o Chrome e o pnpm do ambiente Codex neste Mac.'; exit 1; }
base="$HOME/Library/Application Support/Orbita"
dest="$base/Motion"
[[ ! -L "$base" && ! -L "$dest" ]] || exit 1
mkdir -p "$base"
tmp=$(mktemp -d "$base/.motion-XXXXXX")
trap 'rm -rf -- "$tmp"' EXIT
mkdir -p "$tmp/Motion/bin"
cp motion-package.json "$tmp/Motion/package.json"
cp motion-lock.yaml "$tmp/Motion/pnpm-lock.yaml"
cd "$tmp/Motion"
"$pnpm" install --ignore-scripts --frozen-lockfile
for tool in ffmpeg ffprobe;do
  cp "node_modules/@$tool-installer/darwin-arm64/$tool" "bin/$tool"
  chmod 700 "bin/$tool"
  "bin/$tool" -version | head -1
done
test -f node_modules/hyperframes/bin/hyperframes.mjs
test -f node_modules/gsap/dist/gsap.min.js
cd "$base"
if [[ -d "$dest" ]]; then
  cmp -s "$dest/package.json" "$tmp/Motion/package.json" || { echo 'Existe outra versão na pasta de vídeo. Ela foi preservada.'; exit 1; }
  backup=$(mktemp -d "$base/.motion-anterior-XXXXXX")
  mv "$dest" "$backup/"
fi
mv "$tmp/Motion" "$dest" || { if [[ -n ${backup:-} ]];then mv "$backup/Motion" "$dest";fi; exit 1; }
echo 'HyperFrames pronto. Abra o chat do Órbita e peça uma animação.'
