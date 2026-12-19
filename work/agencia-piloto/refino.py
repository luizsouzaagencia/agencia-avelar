import re
from pathlib import Path
here=Path(__file__).parent
p=here/'page.html'
s=p.read_text()
start=s.index('  <aside class="sidebar"')
end=s.index('    <section class="view"',start)
nav=s[s.index('    <nav class="nav"'):s.index('    </nav>')+len('    </nav>')]
nav=re.sub(r'<span class="nav-icon" data-icon="[^"]+"></span>','',nav).replace('class="nav" ','')
header='''  <header id="app-header">
    <button type="button" class="wordmark" data-view="sales" aria-label="Órbita, abrir Vendas">Órbita</button>
'''+nav+'''
    <div class="project-name"><strong data-shop-name>Casa Senda</strong><small id="catalog-status">Catálogo de demonstração</small></div>
  </header>
  <main class="main">
'''
s=s[:start]+header+s[end:]
s=s.replace('/* APP_STYLE */','/* APP_STYLE */\n/* FINISH_STYLE */')
s=re.sub(r'<span class="brand-mark" aria-hidden="true">[^<]*</span>','',s)
s=re.sub(r'<span data-icon="[^"]+"></span>\s*','',s)
s=s.replace('Converse com o Orquestrador sobre sua loja e seu Instagram.','Pedidos de criação e revisão.').replace('O que vamos criar hoje?','Novo pedido').replace('Escolha um pedido para começar ou escreva o seu.','Use o catálogo e a identidade da loja.').replace('<p>Veja as tarefas de cada agente.</p>','')
p.write_text(s)
p=here/'app.js'
s=p.read_text()
s=re.sub(r"\['(?:✦|⌕|◇|Aa|⊞|◎|✓|☼)',", '[',s)
a=s.index("  const icons = {");b=s.index("  const photo =",a);s=s[:a]+s[b:]
s=s.replace("$('.sidebar-footer span:last-child').textContent", "byId('catalog-status').textContent")
s=s.replace("    byId('section-title').textContent = views[view];", "    document.title = views[view] + ' · Órbita';")
s=s.replace("const [symbol, color] = agents[name];","const [color] = agents[name];")
s=s.replace('aria-hidden="true">\' + symbol + \'</span>', 'aria-hidden="true"></span>')
s=s.replace('const [symbol,color,description] = agents[name];','const [,description] = agents[name];')
s=s.replace("'<span class=\"agent-icon ' + color + '\">' + symbol + '</span><h2>' + name", "'<h2>' + name")
s=s.replace("    $('.shop-avatar').textContent = state.brand.name[0]?.toUpperCase() || 'O';\n",'')
s=s.replace('class="product-photo placeholder" aria-hidden="true">◇','class="product-photo placeholder">Sem foto')
p.write_text(s)
p=here/'build.py'
s=p.read_text().replace('("/* APP_STYLE */", "style.css"),','("/* APP_STYLE */", "style.css"),\n    ("/* FINISH_STYLE */", "finish.css"),')
p.write_text(s)
