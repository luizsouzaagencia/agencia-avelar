#!/bin/zsh
set -u
cd -- "${0:A:h}" || exit 1
orbita_url='http://127.0.0.1:43817'
if [[ ! -f ./index.html || ! -f ./local-server.cjs || ! -f ./account-store.cjs ]]; then
  print -u2 'Extraia a pasta inteira do Órbita antes de abrir o painel.'
  exit 1
fi
orbita_node=''
for n in "$(command -v node || true)" '/Applications/ChatGPT.app/Contents/Resources/node' '/Applications/Codex.app/Contents/Resources/node' "$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node" /opt/homebrew/bin/node /usr/local/bin/node; do
  if [[ -x "$n" ]] && "$n" -e 'require("node:sqlite")' >/dev/null 2>&1; then orbita_node="$n"; break; fi
done
if [[ -z "$orbita_node" ]]; then
  print -u2 'Abra o painel com uma versão do Node.js que inclua SQLite, como a que acompanha o Codex neste Mac.'
  exit 1
fi
orbita_ready() {
  /usr/bin/curl --noproxy '*' --silent --max-time 15 "$orbita_url/api/status" | "$orbita_node" -e '
    let s = "";
    process.stdin.on("data", c => s += c);
    process.stdin.on("end", () => { try { const status=JSON.parse(s); process.exit(status.service === "orbita-local" && status.device === true ? 0 : 1); } catch { process.exit(1); } });
  '
}
if orbita_ready; then
  "$orbita_node" ./device.cjs
  exit $?
fi
if /usr/bin/nc -z -w 1 127.0.0.1 43817 >/dev/null 2>&1; then
  print -u2 'A porta 43817 está ocupada. Encerre a versão anterior do Órbita ou o programa que usa essa porta e abra novamente.'
  exit 1
fi
"$orbita_node" ./local-server.cjs &
orbita_pid=$!
trap 'kill "$orbita_pid" 2>/dev/null || true' EXIT
trap 'exit 0' INT TERM HUP
for attempt in {1..40}; do
  if orbita_ready; then
    "$orbita_node" ./device.cjs
    print 'Painel aberto. Mantenha esta janela aberta enquanto usa o Órbita. Para encerrar o servidor, pressione Control + C.'
    wait "$orbita_pid"
    exit $?
  fi
  kill -0 "$orbita_pid" 2>/dev/null || break
  sleep 0.25
done
print -u2 'Não foi possível iniciar o servidor local do Órbita.'
exit 1
