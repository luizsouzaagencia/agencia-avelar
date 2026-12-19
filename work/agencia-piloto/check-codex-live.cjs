'use strict';
// Run only on demand. Each probe starts a separate chat under the Mac's Codex account.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createDesk}=require('./mesa.cjs'),{createBridge}=require('./codex-bridge.cjs');
const assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
const tests=[
  ['Mestre','Dê uma prioridade para o lançamento da loja fictícia Nascente.'],
  ['Produto e oferta','Uma camisa custa R$ 50, vendo por R$ 120 e há frete de R$ 10. Quanto sobra antes de impostos?'],
  ['Marca','Crie uma frase de posicionamento para a marca de linho Nascente.'],
  ['Vídeo UGC','Escreva o roteiro para um vídeo de 6 segundos de uma camisa de linho.'],
  ['Página de vendas','Escreva somente o título e o botão da página de vendas de uma camisa de linho.'],
  ['Temas Shopify','Escreva o código Liquid de uma linha para exibir o título escapado de um produto.'],
  ['Desenvolvimento','Escreva uma função JavaScript de uma linha para somar uma lista de números inteiros.'],
  ['Revisão','Revise a ortografia de “As camisa de linho chegou”.'],
  ['Desempenho','Uma loja fictícia tem 3 pedidos pagos de 50 reais cada e 2 cancelados de 30 reais. Informe a receita dos pagos.'],
  ['Pesquisa de produto','Na lista fictícia Camisa SKU 123 estoque 10 e calça SKU 345 estoque 0, qual SKU tem estoque positivo?'],
  ['Oráculo','Pesquise na documentação pública da Shopify como o filtro escape funciona em Liquid. Cite um link direto HTTPS.']
];
async function main(){
  if(process.env.ORBITA_REAL!=='team')return;
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-roles-'));
  for(const k of Object.keys(process.env))if(/^(ORBITA_(?:IG|FB)_|FIREBASE_|SHOPIFY_)/.test(k))delete process.env[k];
  const desk=createDesk({directory,createBridge,limitMs:120000});
  const owner=randomUUID(),op=(type,data)=>desk.handle(owner,type,data);
  try {
    for(const [agent,question] of tests){
      if(process.argv[2]&&agent!==process.argv[2])continue;
      const id=randomUUID();
      let run=await op('send',{agent,message:question+' Responda em até 35 palavras.',id,chat:randomUUID(),model:'gpt-6.3-astra',effort:'ultra'});
      while(run.state==='running'){await new Promise(r=>setTimeout(r,400));run=await op('run',{id})}
      const t=run.tasks.at(-1);
      console.log(agent,run.state,run.error||t.text.slice(0,110));
      try{
        assert.equal(run.state,'done');assert.equal(t.agent,agent);assert.equal(t.effort,'ultra');assert.ok(t.text);
        assert.equal(t.model,'gpt-6.3-astra');assert.equal(run.tasks.filter(x=>x.model).length,1);
        if(agent==='Oráculo'){assert.ok(run.events.some(x=>x.label==='Pesquisando na web'));assert.match(t.text,/https:\/\//)}
        if(agent==='Desempenho')assert.match(t.text,/150/);
        if(agent==='Produto e oferta')assert.match(t.text,/60/);
      }catch(e){console.error('Verificar',agent,e.message.slice(0,140));process.exitCode=1}
    }
  } finally {await desk.close();fs.rmSync(directory,{recursive:true,force:true})}
}
main().catch(e=>{console.error(e.message);process.exitCode=1});
