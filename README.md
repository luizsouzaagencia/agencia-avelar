# Órbita Estúdio

## Comece aqui, Gust

Use uma cópia privada. Para começar no Mac Apple Silicon, extraia o ZIP da distribuição, abra Orbita-Mac e execute Abrir Orbita.command. O painel atende em http://127.0.0.1:43817. Use sua própria conta local, Node.js 24 e o Codex autenticado no seu computador. Leia LEIA-ME.txt e GUIA_CAPCUT.md nessa pasta. Configure em Integrações apenas seus próprios serviços. Vozes externas, Shopify e Meta dependem das suas credenciais. Chrome, CapCut, microfone, acessibilidade e captura de tela dependem das permissões locais.

## Reconstrução a partir do código

No macOS com Xcode Command Line Tools, Python 3 e Node 24, rode na raiz

```sh
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install Pillow
bash preparar-mac.sh
open "outputs/Orbita-Mac/Abrir Orbita.command"
```

O script prepara as vozes nativas, o painel, o pacote Mac e o site. O lançador opcional em work/orbita-desktop aponta para o domínio original. Para uma instalação independente revise o domínio em Launcher.swift, nos comandos Web e nas origens permitidas antes de compilar com bash work/orbita-desktop/build.sh outputs. O comando local acima funciona sem publicar.

## Colab

Abra Orbita.ipynb no Colab e envie o ZIP do código quando solicitado. Ele compila o painel e executa a suíte web em ambiente temporário. O Colab não controla os aplicativos do Mac. Para usar os agentes locais, mantenha o programa no Mac. Não exponha o servidor local por túnel.

## Web

work/agencia-piloto reúne a interface, o Mestre, os especialistas, a revisão e as ferramentas locais. work/orbita-vercel reúne API, persistência e testes. Na raiz, crie outputs e execute python3 work/orbita-vercel/prepare-site.py com Pillow instalado. Em work/orbita-vercel rode npx --yes pnpm@10.28.0 install --frozen-lockfile --ignore-scripts e node --test test/*.test.mjs. Para o teste de banco use ORBITA_TEST_DATABASE_URL com PostgreSQL descartável. Para uma implantação separada, use somente a pasta web preparada, inclusive public/index.html gerado, e PostgreSQL próprio em DATABASE_URL. Configure segredos no ambiente do provedor. Não conecte à produção original. Nenhuma conta, sessão, campanha privada ou base de clientes acompanha o código.

## Downloads e integrações

Com acesso ao repositório, abra a [versão para download](https://github.com/roi20xpicadura-cmyk/orbita-estudio/releases/latest). Escolha Orbita-Estudio-Mac.zip para usar no Mac ou Source code (zip) para o notebook. Guarde o arquivo do notebook separado do ZIP.

1. Para começar em ambiente próprio, abra o aplicativo local com Abrir Orbita.command. Faça login no Codex com sua conta. No chat escolha Automático e peça “Crie um roteiro de 30 segundos para uma horta na janela, sem publicar”. Confira os agentes acionados e a resposta.
2. Para vincular o site original ao seu Mac, siga [Conexão e reconexão](work/agencia-piloto/LEIA-ME.txt). O acesso ao GitHub não cria uma conta no painel.
3. Para voz, configure a chave da sua conta ElevenLabs no painel e teste uma fala curta. Para edição, consulte [CapCut](work/agencia-piloto/GUIA_CAPCUT.md) e use um projeto de teste. Habilite apenas as permissões necessárias.
4. Para o Minerador, abra o Chrome e confira as permissões do Mac no painel. Para dados de vendas e canais sociais use Integrações com sua loja Shopify e seus próprios perfis Meta. Valide a loja e a página antes de executar qualquer ação externa.

## Agentes e referências

As especialidades são definidas por instruções, catálogos e fluxos de execução. O pacote não contém pesos de modelos, histórico privado nem credenciais. Os documentos de pesquisa são material de consulta e incluem propostas futuras.

- [Especialistas e pedidos de teste](work/agencia-piloto/Especialistas.txt) e [orquestração](work/agencia-piloto/mestre.cjs)
- [Copy, checklists e fluxos](work/agencia-piloto/squad-copy/) e [perfis AIOX](work/agencia-piloto/aiox-roles.json)
- [Quizzes, referências e modelos](work/agencia-piloto/QUIZ-MASTER/) e [instruções de execução](work/agencia-piloto/quiz-master.cjs)
- [Guia de páginas](referencias/guia-paginas.txt), [galeria](work/agencia-piloto/galeria-editorial.cjs), [revisão visual](work/agencia-piloto/revisao-visual.cjs) e [catálogo de design](work/agencia-piloto/pro-max-catalogo.json)
- [Direção de vídeo](work/agencia-piloto/capcut-direction.cjs) e [pesquisa de integrações](referencias/pesquisa-agentes.md)

## Práticas da equipe · v1.1.0

Os 25 perfis do Mestre recebem orientações de trabalho em [quality18.cjs](work/agencia-piloto/quality18.cjs), aplicadas por [mestre.cjs](work/agencia-piloto/mestre.cjs) na montagem de pedidos de execução. A deliberação breve usa instruções próprias. A migração para Windows deve preservar esse caminho. Para verificar a inclusão no prompt, execute na raiz:

```sh
node --test work/agencia-piloto/check-praticas.cjs work/agencia-piloto/check-mestre*.cjs
```

Essas práticas reúnem preferências editoriais e regras aprovadas de Copy e Design. Não importam o banco de usuários. O teste verifica a composição das instruções e o roteamento. Para validar o resultado, teste também pelo painel com suas próprias integrações.
