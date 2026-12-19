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
