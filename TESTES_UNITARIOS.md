# Agência Avelar | Testes de código local

## Validação com Node 24.24.0

**248 aprovados, zero falhas, zero cancelamentos, zero ignorados** em 21,86 segundos. Para repetir na raiz do projeto no PowerShell, use o Node instalado com a aplicação.

```powershell
$node = (Resolve-Path .runtime/node_modules/node-win-x64/bin/node.exe).Path
Push-Location work/agencia-piloto
& $node --test --test-concurrency=2 check-praticas.cjs check-mestre*.cjs check-aiox.cjs check-quiz-master.cjs check-pro-max.cjs check-paginas.cjs check-vortex.cjs check-quality.cjs check-funil.cjs
Pop-Location
```

A composição das instruções foi testada diretamente com as funções do projeto. Cada perfil recebeu a sua prática uma única vez. Os trechos completos de Página de vendas, UI/UX Pro Max, AIOX, Vórtex e HyperFrames eram respectivamente de 22.641, 596, 530, 4.246 e 816 caracteres na versão examinada. O comprimento pode mudar com o texto da marca. O teste decisivo é a presença do conteúdo produzido pelo módulo.

```powershell
Push-Location work/agencia-piloto
@'
const m=require('./mestre.cjs'),assert=require('node:assert/strict'),pages=require('./paginas.cjs'),cmd='Desenvolva uma interface de loja';
const refs={'Página de vendas':pages.guide,'UI/UX Pro Max':require('./pro-max.cjs').instructions(cmd),AIOX:require('./aiox.cjs').instructions(cmd),'Vórtex':require('./vortex.cjs').instructions(cmd),HyperFrames:require('./hyperframes.cjs').instructions};
for(const agent of m.agents) {
 const p=m.instructions({task:{agent,command:cmd},context:{},history:[],previousResults:[]});
 const v=require('./quality18.cjs').practice(agent);
 assert(v && p.split(v).length===2,agent);
 if(agent in refs) {assert(refs[agent]&&p.includes(refs[agent]),agent);console.log(agent,refs[agent].length)}
}
console.log('práticas',m.agents.length);
const s=require('./copy-squad.cjs');console.log(s.catalog.length,s.select('VSL',''),s.catalog.map(x=>s.reference(x.id).length))
'@ | & $node
Pop-Location
```

## Regressão de fim de linha

Na primeira leitura, o arquivo de referência de Copy Chief foi rejeitado e a licença AIOX divergiu do manifesto. O Git mostrou `i/lf w/crlf`. Depois de fixar LF com `.gitattributes` e restaurar os bytes versionados dos arquivos intactos, o Git passou a mostrar `i/lf w/lf`. O teste de procedência do AIOX passou e os 23 blocos de Copy ficaram disponíveis. A VSL selecionou o método Stefan Georgi. O manifesto foi preservado.

## Lote exploratório durante a portabilidade

A execução abaixo inclui casos com serviços substituídos pela própria suíte original. Os resultados medem a lógica local, sem certificar serviços externos, áudio real, sessão do Codex ou edição visual no CapCut. As rodadas cobrem testes em comum e os totais não devem ser somados.

Em Node 22.23.2, 88 dos 166 arquivos `check-*.cjs` foram selecionados por exclusão preventiva de chamadas a processos, perfis reais, automação de navegador e conexões diretas. O primeiro lote, com três processos e limite de 60 segundos por arquivo, registrou 935 aprovações, 99 falhas e cinco cancelamentos. Houve 62 erros de localização do mecanismo de vídeo antes da adaptação do caminho, oito rejeições de diretório de trabalho, falhas de voz e divergências em verificações de plataforma.

A seleção usada a partir da pasta `work/agencia-piloto` foi a seguinte.

```powershell
$checks=Get-ChildItem check-*.cjs | Where-Object {!(Select-String -Path $_.FullName -Quiet -Pattern 'child_process|homedir\(|\bfetch\(|playwright|/Users/|process.env\.(?!NODE)|\.launch\(|puppeteer|\.listen\(')} | ForEach-Object Name
node --test --test-reporter=tap --test-concurrency=3 --test-timeout=180000 @checks
```

O teste opcional `check-quiz-caminhos.cjs` foi examinado fora desse lote. Faltam no repositório a exportação privada e a configuração de navegador Mac ARM esperadas. Sua execução inicial falhou e não conta como validação de ramificações pela interface.

## Repetições e resultados por área

Uma segunda rodada exploratória em Node 22.23.2 com os 88 arquivos, dependências locais em NODE_PATH e limite de 180 segundos por arquivo resultou em 1.048 aprovações, 44 falhas e um cancelamento. A correção de pré-requisitos permitiu executar mais casos. Durante o lote, outros módulos ainda estavam em alteração. Houve incompatibilidades de caminhos, tempos de espera, permissões POSIX, configuração de voz, revisão de páginas e transferências. O cenário de calistenia requer `work/quiz-v2/conteudo.json`, ausente no repositório.

Em seguida foram executadas as verificações focadas com o Node 24.24.0. As rodadas abaixo não representam uma repetição integral do lote exploratório.

| Área | Evidência | Limite |
| --- | --- | --- |
| Arquivos, campanhas, roteiros e voz | 70 de 70 passaram com `check-mac-files`, `check-mac-desk`, `check-mac-rotina`, `check-capcut-campaign-media`, `check-vozes-br`, `check-video-voz` e `check-squad-copy`. | Houve leitura e escrita em pastas de teste, processamento de mídia e conferência da conta Windows e ACL. Os provedores usados pelas suítes são isolados. |
| Shopify e página em reunião | 10 de 10 passaram com `check-shopify-auth.cjs` e `check-reuniao-pagina.cjs`. O teste usa a instalação local do Playwright em ORBITA_PLAYWRIGHT_PATH e o executável retornado por `check-windows-browser.cjs` em ORBITA_CHROMIUM_PATH. | Exercita arquivo protegido com DPAPI e navegador. As respostas comerciais são de teste. |
| Escritório | Na primeira execução de `check-office*.cjs` houve 23 aprovações em 25. `check-office.cjs` falhou ao observar o personagem após uma espera fixa. Na nova execução, capturar a coordenada no quadro em movimento comprovou o deslocamento de mais de dois pixels. Os 25 personagens estavam visíveis e a navegação com zoom passou. | As capturas privadas ficam em `.local/testes/office.png`, `office-focus.png` e `office-mobile.png`. O teste usa a interface com uma sessão isolada. |

No Windows, a camada de arquivos verifica as pastas desde a raiz do volume e mantém a separação dos nomes lógicos no plano. O teste adicional cobre arquivos reservados, nomes curtos, curingas e fluxos alternativos. As verificações POSIX dos testes de mídia e arquivo continuam nas outras plataformas. Em Windows o teste verifica o proprietário e rejeita concessões amplas a Todos, Usuários e Usuários Autenticados. Testes de voz usam arquivos temporários protegidos com a mesma função de DPAPI da aplicação.

### Limite da reunião em segundo plano

O conjunto de escritório terminou com 24 verificações aprovadas entre as execuções e uma pendente. No Chrome sem janela visível, o teste de segundo plano não conseguiu observar `document.hidden` mesmo com uma segunda aba e tentativa de minimizar a janela descartável. A verificação original continua ativa. Esse teste usa áudio e respostas controladas pela suíte e não certifica reconhecimento de fala real. Repetir com duas abas reais, microfone autorizado e vozes da conta antes de considerar a continuidade validada.

A revisão visual usa os caminhos definidos em ambiente-avelar.ps1. O teste local com o Playwright e o Chrome detectados passou nas larguras de 390 e 1.440 pixels.
