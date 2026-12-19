#!/bin/bash
set -eu
cd "$(dirname "$0")"
mkdir -p outputs
for v in voz-dialogo voz-pt; do
  xcrun swiftc -parse-as-library -O "work/agencia-piloto/$v.swift" -o "work/agencia-piloto/$v"
done
python3 work/agencia-piloto/package.py
python3 work/orbita-vercel/prepare-site.py
