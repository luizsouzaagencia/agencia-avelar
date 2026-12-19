#!/bin/bash
set -euo pipefail
source_dir="$(cd -- "$(dirname -- "$0")" && pwd)"
destination="${1:?Informe a pasta de saída}"
mkdir -p -- "$destination"
destination="$(cd -- "$destination" && pwd)"
app="$destination/Órbita Desktop.app"
if [[ -e "$app" ]]; then
  printf 'Já existe um app em %s. Escolha outra pasta de saída.\n' "$app" >&2
  exit 1
fi
staging="$(mktemp -d "$destination/.orbita-build.XXXXXX")"
trap 'rm -rf -- "$staging"' EXIT
bundle="$staging/Órbita Desktop.app"
iconset="$staging/Orbita.iconset"
mkdir -p "$bundle/Contents/"{MacOS,Resources} "$iconset"
cp "$source_dir/Info.plist" "$bundle/Contents/Info.plist"
/usr/bin/plutil -lint "$bundle/Contents/Info.plist"
/usr/bin/xcrun swiftc -parse-as-library -swift-version 5 -target arm64-apple-macos14 -O "$source_dir/Launcher.swift" -o "$bundle/Contents/MacOS/OrbitaDesktop"
/usr/bin/xcrun swift "$source_dir/Icon.swift" "$staging/icon.png"
for size in 16 32 128 256 512; do
  /usr/bin/sips -z "$size" "$size" "$staging/icon.png" --out "$iconset/icon_${size}x${size}.png" >/dev/null
  /usr/bin/sips -z "$((size * 2))" "$((size * 2))" "$staging/icon.png" --out "$iconset/icon_${size}x${size}@2x.png" >/dev/null
done
/usr/bin/iconutil --convert icns "$iconset" --output "$bundle/Contents/Resources/Orbita.icns"
/usr/bin/xattr -cr "$bundle"
/usr/bin/codesign --sign - "$bundle"
/usr/bin/codesign --verify --strict "$bundle"
mv -n -- "$bundle" "$app"
[[ ! -e "$bundle" ]]
/usr/bin/xattr -cr "$app"
/usr/bin/codesign --verify --strict "$app"
printf '%s\n' "$app"
