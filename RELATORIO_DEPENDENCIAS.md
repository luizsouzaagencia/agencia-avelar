# Ambiente da Agência Avelar

Windows 11 Home Single Language x64, build 26300, Core i7-1355U, 32 GiB de RAM, Intel Iris Xe e NVIDIA GeForce MX550. Cerca de 536 GiB livres no volume do sistema durante a verificação.

- O Node 22.23.2 existente foi preservado. A instalação usa Node 24.24.0, SQLite integrado, pnpm 10.28.0, Playwright 1.66.1 e Sharp 0.35.6 em .runtime. As versões e os hashes constam em windows/package-lock.json. A pasta web usa o lockfile original congelado.
- Python 3.14.5, pip e Pillow 13.0.0 em .venv. A montagem do HTML usa UTF-8 também nos subprocessos.
- Chrome instalado e Chromium do Playwright baixado. O modo aplicativo do Chrome ou Edge dispensa Electron e WebView2. O atalho usa Windows PowerShell e o supervisor usa Node.
- Git 2.56, GitHub CLI, Codex CLI, FFmpeg e FFprobe detectados. O reconhecimento local usa whisper.cpp b5907 e ggml-base multilíngue com verificação SHA-256 dos downloads.
- Banco PostgreSQL local, Visual Studio Build Tools e bibliotecas Python de controle de tela não foram exigidos pelo caminho de execução validado. A primeira instalação completa em outro computador ainda precisa de validação.
