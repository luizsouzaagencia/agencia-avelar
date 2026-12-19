from base64 import b64encode
from io import BytesIO
import json
from pathlib import Path
from PIL import Image

work = Path(__file__).resolve().parent
output = work.parents[1] / "outputs" / "Orbita-Estudio-da-loja.html"

with Image.open(work / "ceramicas.png") as image:
    image.thumbnail((1200, 900))
    encoded = BytesIO()
    image.save(encoded, "WEBP", quality=86)
    photo = "data:image/webp;base64," + b64encode(encoded.getvalue()).decode("ascii")

# Use three editorial crops for the catalog and individual carousel slides.
crops = {"caneca-brisa": (132,540,565,970), "prato-duna": (465,320,1010,865), "vaso-terra": (938,200,1500,930)}
product_media = {}
with Image.open(work / "ceramicas.png") as image:
    for sku, bounds in crops.items():
        product = image.crop(bounds)
        product.thumbnail((600,600))
        buffer = BytesIO()
        product.save(buffer, "WEBP", quality=85)
        product_media[sku] = "data:image/webp;base64," + b64encode(buffer.getvalue()).decode("ascii")

page = (work / "page.html").read_text()
for marker, filename in (
    ("/* APP_STYLE */", "style.css"),
    ("/* FINISH_STYLE */", "finish.css"),
    ("/* ACCOUNT_STYLE */", "account.css"),
    ("/* APP_ENGINE */", "engine.js"),
    ("/* FILE_STORE */", "assets-store.js"),
    ("/* FILE_INPUT */", "attachments.js"),
    ("/* TASK_RUNNER */", "run-tasks.js"),
    ("/* DELIVERY_EXPORT */", "export.js"),
    ("/* ACCOUNT_VIEW */", "account-view.js"),
    ("/* ORBIT_STYLE */", "orbit.css"),
    ("/* ATELIER_STYLE */", "atelier.css"),
    ("/* MESA_STYLE */", "mesa.css"),
    ("/* CAPCUT_STYLE */", "capcut-ui.css"),
    ("/* VSL_JS */", "vsl.js"),
    ("/* VSL_STYLE */", "vsl.css"),
    ("/* FUNIL_JS */", "funil.js"),
    ("/* FUNIL_STYLE */", "funil.css"),
    ("/* MINING_QUERY */", "mining-query.js"),
    ("/* MINER_JS */", "minerador-ui.js"),
    ("/* OFERTAS_JS */", "ofertas.js"),
    ("/* OFERTAS_STYLE */", "ofertas.css"),
    ("/* MINER_STYLE */", "minerador-ui.css"),
    ("/* QUIZ_JS */", "quiz.js"),
    ("/* QUIZ_STYLE */", "quiz.css"),
    ("/* MAC_STYLE */", "mac-ui.css"),
    ("/* MAC_JS */", "mac-ui.js"),
    ("/* ATELIER_JS */", "atelier.js"),
    ("/* SHOPIFY_STYLE */", "shopify-ui.css"),
    ("/* SHOPIFY_JS */", "shopify-ui.js"),
    ("/* VORTEX_JS */", "vortex-editor.js"),
    ("/* CAPCUT_JS */", "capcut-ui.js"),
    ("/* UGC_PERSONAGEM */", "ugc-personagem.js"),
    ("/* DITADO_JS */", "ditado.js"),
    ("/* MESA_JS */", "mesa.js"),
    ("/* INTEGRATIONS_JS */", "integrations.js"),
    ("/* INTEGRATIONS_STYLE */", "integrations.css"),
    ("/* BRAIN_JS */", "cerebro.js"),
    ("/* BRAIN_STYLE */", "cerebro.css"),
    ("/* LEARN_JS */", "otimizador.js"),
    ("/* LEARN_STYLE */", "otimizador.css"),
    ("/* CAL_JS */", "agenda.js"),
    ("/* CAL_STYLE */", "agenda.css"),
    ("/* IMAGE_DELIVERY */", "image-delivery.js"),
    ("/* STUDIO_CODEX */", "studio-codex.js"),
    ("/* AGENT_MAP */", "agent-map.js"),
    ("/* APP_SCRIPT */", "app.js"),
):
    page = page.replace(marker, (work / filename).read_text())

# Include the editorial covers in the self-contained app and offline quiz exports.
hero_dir = work / "quiz-media"
quiz_hero = {
    cover.stem: "data:image/webp;base64," + b64encode(cover.read_bytes()).decode("ascii")
    for cover in sorted(hero_dir.glob("*.webp"))
}
quiz_hero_marker = "/* QUIZ_HERO_ILLUSTRATIONS */{}"
assert page.count(quiz_hero_marker) == 1
page = page.replace(quiz_hero_marker, json.dumps(quiz_hero, separators=(",", ":")))

# Embed licensed local fonts also in downloadable, offline training quizzes.
faces = []
for stem, family, weights in [('titulo', 'BaseDisplay', '700'), ('corpo', 'BaseText', '100 900')]:
    font = work / "fonts" / stem
    license_text = font.with_suffix('.txt').read_text().replace("*/", "* /")
    encoded_font = b64encode(font.with_suffix('.woff2').read_bytes()).decode('ascii')
    faces.append(f"/* {license_text} */\n@font-face{{font-family:{family};font-weight:{weights};font-display:swap;src:url(data:font/woff2;base64,{encoded_font}) format('woff2')}}")
page = page.replace("/* TRAINING_FONTS */", "\n".join(faces))
atlas = b64encode((work / "account-atlas.webp").read_bytes()).decode("ascii")
page = page.replace("/* ACCOUNT_ATLAS */", '--account-atlas:url("data:image/webp;base64,' + atlas + '");')
globe = json.dumps((work / "globe.html").read_text(), ensure_ascii=False).replace("<", "\\u003c")
page = page.replace("__PHOTO__", photo).replace("/* GLOBE_SOURCE */", globe)
page = page.replace("/* PRODUCT_MEDIA */{}", json.dumps(product_media,separators=(",",":")))
page = page.replace("/* ORBITA_NICHES */{}", (work / "nichos.json").read_text().strip())
output.write_text(page)
print(output)
