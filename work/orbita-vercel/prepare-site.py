"""Build the browser files for Vercel using the same source as the Mac edition."""
from pathlib import Path
import subprocess
import sys

deployment = Path(__file__).resolve().parent
source = deployment.parent / "agencia-piloto" / "build.py"
subprocess.run([sys.executable, str(source)], check=True)
compiled = deployment.parents[1] / "outputs" / "Orbita-Estudio-da-loja.html"
page = compiled.read_text(encoding="utf-8")
marker = '<head>\n<meta charset="utf-8">'
assert page.count(marker) == 1
page = page.replace(marker, marker + '\n<meta name="orbita-runtime" content="codex">', 1)
bridge = (deployment / "codex-web.js").read_text(encoding="utf-8")
assert "</script" not in bridge.lower()
page = page.replace("</head>", f"<script>\n{bridge}\n</script>\n</head>", 1)
(deployment / "public").mkdir(exist_ok=True)
(deployment / "public" / "index.html").write_text(page, encoding="utf-8")

# Shared read-only Shopify primitives. Keep Mac launchers, Codex and private files out of the deploy.
for module in ('loja.cjs','shopify-auth.cjs','meta-discovery.cjs'):
    (deployment / 'lib' / module).write_bytes((source.parent / module).read_bytes())
