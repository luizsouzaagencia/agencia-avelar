#!/bin/zsh -f
set -eu
cd -- "${0:A:h}"
if [[ ! -f './Ativar Orbita Web.command' || -L './Ativar Orbita Web.command' ]]; then
  print -u2 'Extraia a pasta inteira do Órbita antes de desativar a conexão automática.'
  exit 1
fi
exec /bin/zsh -f './Ativar Orbita Web.command' --remove
