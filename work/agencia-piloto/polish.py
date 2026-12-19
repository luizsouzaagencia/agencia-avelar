from pathlib import Path
here=Path(__file__).resolve().parent
p=here/'app.js'
s=p.read_text()
s=s.replace("const photo = $('.brief-photo img').src;","const photo = $('.brief-photo img').src;\n  const productMedia = /* PRODUCT_MEDIA */{};")
s=s.replace("let currentView = 'chat';","let currentView = 'sales';")
s=s.replace("let openDraft = null;","let openDraft = null;\n  let slideIndex = 0;")
s=s.replace("""    const positions = {'caneca-brisa':'0%', 'prato-duna':'50%', 'vaso-terra':'100%'};
    if (!state.imported && positions[product?.id]) return {src:photo,position:positions[product.id]};""","""    if (!state.imported && productMedia[product?.id]) return {src:productMedia[product.id],position:'50%',demo:true};""")
s=s.replace("src:product.media.src===photo ? 'demo-photo' : product.media.src", "src:product.media.demo ? 'demo-photo' : product.media.src")
s=s.replace("    const link = textURL(state.brand.url);","    const link = textURL(state.brand.url);")
s=s.replace("      '</div></div>';","      '</div></div>' + highlightList(profile?.highlights);")
s=s.replace("  function renderCatalog() {","""  function highlightList(highlights) {
    if (!Array.isArray(highlights) || !highlights.length) return '';
    return '<section class="highlight-block"><h3>Destaques sugeridos</h3><dl>' + highlights.map(item =>
      '<dt>' + text(item.title) + '</dt><dd>' + text(item.description) + '</dd>').join('') + '</dl></section>';
  }

  function renderCatalog() {
    const hints = document.querySelectorAll('#brief [data-prompt]');
    const featured = state.products[0];
    if (featured) {
      hints[0].dataset.prompt = 'Destaque ' + (featured.collection ? 'a coleção '+featured.collection : featured.name) + ' na página inicial e crie um carrossel para o Instagram.';
      hints[1].dataset.prompt = 'Crie uma página de produto para ' + featured.name + '.';
    }
    $('.brief-photo').hidden = state.imported;""")
s=s.replace("state.products.length + ' produtos · '","state.products.length + (state.products.length === 1 ? ' produto · ' : ' produtos · ')")
s=s.replace("status.textContent=list.length+' produtos importados. As próximas peças usarão este catálogo.';","status.textContent=list.length + (list.length===1 ? ' produto importado.' : ' produtos importados.') + ' As próximas peças usarão este catálogo.';")
s=s.replace("    openDraft = draft;","    if (openDraft?.id !== id || !byId('preview-dialog').open) slideIndex = 0;\n    openDraft = draft;")
s=s.replace("""    const product = draft.products[0];
    const cover = product?.media?.src === 'demo-photo' ? photo : textURL(product?.media?.src);""","""    const carousel = isSocial && /carrossel/i.test(draft.title) && draft.products.length > 1;
    const product = draft.products[carousel ? slideIndex : 0];
    const cover = product?.media?.src === 'demo-photo' ? (productMedia[product.id] || photo) : textURL(product?.media?.src);
    const slideHeading = carousel && slideIndex > 0 ? product.name : draft.heading;
    const slideTools = carousel ? '<div class="slide-tools" aria-label="Controles do carrossel"><button class="btn ghost" type="button" data-slide="-1" ' +
      (slideIndex ? '' : 'disabled') + '>Anterior</button><span aria-live="polite">Slide ' + (slideIndex+1) + ' de ' + draft.products.length +
      '</span><button class="btn ghost" type="button" data-slide="1" ' + (slideIndex===draft.products.length-1 ? 'disabled' : '') + '>Próximo</button></div>' : '';""")
s=s.replace("text(draft.heading) + '</h3></div></div>' +", "text(slideHeading) + '</h3></div></div>' + slideTools +")
s=s.replace("      '<div class=\"preview-revisions\"><h3>Versões", "      highlightList(draft.highlights) + '<div class=\"preview-revisions\"><h3>Versões")
s=s.replace("    if (view) show(view);","""    if (button.hasAttribute('data-slide') && openDraft) {
      slideIndex = Math.max(0, Math.min(openDraft.products.length-1, slideIndex + Number(button.dataset.slide)));
      showDraft(openDraft.id);
      return;
    }
    if (view) show(view);""")
s=s.replace("  render();\n})();","""  window.addEventListener('message', event => {
    const iframe = byId('sales-globe');
    if (event.source !== iframe.contentWindow) return;
    if (event.data?.type === 'orbita:agents') show('agents');
    if (event.data?.type === 'orbita:height' && Number.isFinite(event.data.value) && event.data.value>100) {
      iframe.style.height = Math.min(3600, Math.ceil(event.data.value)+3) + 'px';
      iframe.style.minHeight = '0';
    }
  });
  render();
  show('sales');
})();""")
p.write_text(s)
p=here/'style.css'
with p.open('a') as f:
 f.write('''
#view-sales {padding:clamp(6px,1vw,18px);background:#020305}
#sales-globe {border:0;background:#020305;border-radius:0}
.slide-tools {display:flex;align-items:center;justify-content:space-between;gap:.5rem;padding:.65rem 0}
.slide-tools span {font-size:.85rem;color:var(--muted)}
.preview-caption p {white-space:pre-line}
.highlight-block {padding:1rem .25rem}
.highlight-block h3 {font-size:.95rem}
.highlight-block dl {display:grid;grid-template-columns:auto 1fr;gap:.45rem .85rem;margin:.7rem 0 0}
.highlight-block dt {color:var(--accent);font-weight:600}
.highlight-block dd {margin:0;color:var(--muted)}
''')
p=here/'check.cjs'
s=p.read_text().replace("    await page.goto(url);","    await page.goto(url);\n    await page.frameLocator('#sales-globe').locator('option[value=BR]').waitFor({state:'attached'});\n    await page.waitForTimeout(350);").replace("    await page.getByRole('button',{name:'Criar seção e carrossel'}).click();","    await nav('Chat da agência');\n    await page.getByRole('button',{name:'Criar seção e carrossel'}).click();")
s=s.replace("    await page.getByRole('button',{name:'Pedir ajuste',exact:true}).click();","    await page.getByRole('button',{name:'Próximo',exact:true}).click();\n    assert.match(await page.locator('.slide-tools').innerText(),/Slide 2/);\n    await page.getByRole('button',{name:'Pedir ajuste',exact:true}).click();")
s=s.replace("    await page.reload();","    await page.reload();\n    await nav('Chat da agência');").replace("/1 produtos importados/","/1 produto importado/")
s=s.replace("    assert.deepEqual(errors,[]);","    await globe.getByRole('button',{name:'Abrir constelação de agentes'}).click();\n    await page.locator('#view-agents').waitFor();\n    assert.deepEqual(errors,[]);")
p.write_text(s)
