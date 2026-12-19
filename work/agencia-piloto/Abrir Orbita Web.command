#!/bin/zsh -f
set -eu
setopt PIPE_FAIL
umask 077
cd -- "${0:A:h}"
fail() { print -u2 -r -- "$1"; exit 1; }

clean=(/usr/bin/env -i "HOME=$HOME" "PATH=$PATH" "USER=${USER:-$USERNAME}" "LANG=${LANG:-pt_BR.UTF-8}" "TMPDIR=${TMPDIR:-/tmp}")
if (( ${+CODEX_HOME} )); then clean+=("CODEX_HOME=$CODEX_HOME"); fi
node_bin=''
for candidate in /Applications/{ChatGPT,Codex}.app/Contents/Resources/node \
  "$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node" \
  /opt/homebrew/opt/node@24/bin/node /usr/local/opt/node@24/bin/node \
  /opt/homebrew/bin/node /usr/local/bin/node "$(whence -p node || true)"; do
  if [[ -x "$candidate" ]] && "${clean[@]}" "$candidate" -e 'process.exit(process.versions.node.startsWith("24.") ? 0 : 1)' >/dev/null 2>&1; then
    node_bin="$candidate"
    break
  fi
done
[[ -n "$node_bin" ]] || fail 'O Órbita Web precisa do Node.js 24. Atualize o Codex ou instale essa versão no Mac.'

orbita_ready() {
  "${clean[@]}" /usr/bin/curl -q --noproxy '*' --fail --silent --max-time 2 http://127.0.0.1:43818/health |
    "${clean[@]}" "$node_bin" -e '
      try {
        const info = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
        process.exit(info.service === "orbita-codex-web" ? 0 : 1);
      } catch { process.exit(1); }
    '
}
open_panel() {
  /usr/bin/open 'https://orbita-estudio.vercel.app/' || fail 'Não consegui abrir o Órbita no navegador.'
  print 'Se o painel pedir, clique em “Conectar Codex” e autorize a conexão neste Mac.'
}

# Serialize double-clicks until the first process has bound its loopback port.
zmodload zsh/system
zsystem flock -t 15 -f startup_fd './Abrir Orbita Web.command' || fail 'O Órbita Web já está iniciando. Aguarde alguns segundos.'
if orbita_ready; then
  open_panel
  exit 0
fi
if [[ -e "$HOME/Library/LaunchAgents/br.com.orbita.estudio.web.plist" ]]; then
  [[ -f './Ativar Orbita Web.command' && ! -L './Ativar Orbita Web.command' ]] || fail 'Extraia a pasta inteira do Órbita antes de abrir o painel.'
  /bin/zsh -f './Ativar Orbita Web.command' --ensure
  open_panel
  exit 0
fi
if /usr/bin/nc -z -w 1 127.0.0.1 43818 >/dev/null 2>&1; then
  fail 'Outro serviço ocupa a porta 43818. Libere a porta e tente novamente.'
fi
[[ -f ./codex-web.cjs && -f ./codex-bridge.cjs ]] || fail 'Extraia a pasta inteira do Órbita antes de abrir o painel.'
"${clean[@]}" "$node_bin" ./codex-web.cjs &
orbita_pid=$!
trap 'kill "$orbita_pid" 2>/dev/null || true' EXIT
trap 'exit 0' INT TERM HUP
for attempt in {1..40}; do
  if orbita_ready; then
    zsystem flock -u "$startup_fd"
    open_panel
    print 'Mantenha esta janela aberta enquanto usa o Codex no painel. Para desconectar, pressione Control + C.'
    print 'Para iniciar automaticamente ao entrar no Mac, encerre o modo manual e abra “Ativar Orbita Web.command”.'
    wait "$orbita_pid"
    exit 0
  fi
  kill -0 "$orbita_pid" 2>/dev/null || break
  sleep 0.25
done
fail 'Não consegui iniciar a conexão do Órbita Web com o Codex neste Mac.'
