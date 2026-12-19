'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {run}=require('./capcut-media-io.cjs'),collection=require('./capcut-collection.cjs');
const media=require('./capcut-campaign-media.cjs');
const {execute,preview}=require('./capcut-campaign.cjs');

const source='https://www.tiktok.com/@teste/video/1234567890123456789';
const script='Conheça o caderno de testes e acompanhe os desenhos no seu próprio tempo.';
const clean=images=>JSON.stringify(images.map(()=>'limpo'));
const good={ok:true,precoVisivel:false,problema:'',marca:'limpo'};

// Exercita o fluxo automático com extração real de quadros e respostas controladas.
// Não há tráfego externo, editor aberto nem uso de uma conta de voz.
async function fixture(t,count=1,tiktok=true){
  const directory=await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(),'orbita-marca-')));
  t.after(()=>fs.rm(directory,{recursive:true,force:true}));
  await run({dir:directory},['-f','lavfi','-i','testsrc2=s=270x360:r=10:d=10','-c:v','libx264','teste.mp4']);
  await run({dir:directory},['-i','teste.mp4','-frames:v','1','capa.jpg']);
  const file=path.join(directory,'teste.mp4');
  const clips=Array.from({length:count},(_,i)=>({
    id:'cena'+(i+1),file,kind:'video',start:i,duration:3,label:'Demonstração',style:'cover',zoom:1.7,x:.8,y:.5,...(tiktok?{source}:{})
  }));
  const capa={id:'capa',file:path.join(directory,'capa.jpg'),kind:'image',label:'Capa',style:'fit'};
  const product={title:'Caderno',aliases:[],price:'R$ 10',cta:'Saiba mais',brief:'Caderno',media:[capa,...clips]};
  t.mock.method(collection,'list',({owner})=>{
    assert.equal(owner,'local');
    return [product,{title:'Outro projeto',aliases:[],brief:'Texto reservado',media:[{...capa,id:'privado_321',label:'Foto reservada'}]}];
  });
  const cuts=[],tasks=[],ctrl=new AbortController(),batches=[];
  for(const method of ['renderEnd','renderShot'])t.mock.method(media,method,async({output,frames,cta})=>{cuts.push({output,frames,cta})});
  const ctx={
    message:'Crie um criativo em vídeo para Caderno. Apenas o acervo. Cenas reais '+(tiktok?'do TikTok':'do produto')+'. 10 segundos, sem voz, sem música e sem legendas.',
    owner:'local',files:[],directory,signal:ctrl.signal,verify:()=>ctrl.signal.throwIfAborted(),
    step(agent){const task={agent};tasks.push(task);return {task,log(){},done(){task.done=true}}},
    studio:{status:()=>({autoVideo:false}),generate:()=>assert.fail('Não pode criar narração')},
    scan:clean,final:good,
    async ask(prompt,images){
      if(prompt.includes('Examine separadamente')){
        assert.match(prompt,/TikTok/);assert.match(prompt,/flutuante/);assert.match(prompt,/download/);
        assert(!prompt.includes(file));assert(!prompt.includes(source));
        batches.push(images);return ctx.scan(images);
      }
      if(prompt.includes('Descreva em frases curtas'))return script;
      if(prompt.includes('Faça a decupagem'))return JSON.stringify({order:['cena1','capa'],cover:'capa'});
      assert.match(prompt,/Confira os quadros finais/);
      if(tiktok)assert.match(prompt,/marca.*limpo/);
      return JSON.stringify(ctx.final);
    },
    capcut:{async campaign(_,opts){
      opts.onChange({id:'privado'},'Exportação concluída');
      let frame=0;
      const timeline={frames:Math.round(opts.duration*30),width:1080,height:1920,fps:{num:30,den:1},cues:[],titleCues:[],
        clips:opts.inputs.filter(x=>x.kind==='video').map(({name})=>{
          const frames=cuts.find(x=>x.output===name).frames,startFrame=frame;
          frame+=frames;return {startFrame,frames};
        })};
      assert.equal(frame,timeline.frames);
      const row={files:{},quality:{checks:{decoded:true,timing:true,geometry:true,codecs:true}}};
      if(opts.voice){
        row.files.voice='Voz.wav';
        row.quality.verification={audible:true,correlation:1};
      }
      return opts.proof({row,timeline,video:file});
    }}
  };
  return {ctx,clips,ctrl,cuts,tasks,batches,product};
}

test('Copy • usa os enquadramentos do pedido na ordem indicada, mesmo ao refazer o roteiro',async t=>{
  const {ctx,product}=await fixture(t,2);
  ctx.prior={title:'Outro projeto',id:'privado_321'};
  ctx.priorMessage='Texto reservado';
  const expected=await Promise.all(product.media.map(m=>preview({dir:ctx.directory},m)));
  assert.equal(new Set(expected).size,3);
  const ask=ctx.ask,labels=product.media.map((m,i)=>({anexo:i+1,id:m.id,tipo:m.kind,assunto:m.label,segundos:m.kind==='image'?155/30:3}));
  let attempts=0;
  ctx.ask=async(prompt,images)=>{
    if(prompt.includes('Descreva em frases curtas')){
      assert(prompt.includes(JSON.stringify(labels)));
      assert.match(prompt,/cartão já traz a única chamada/);
      assert.match(prompt,/rótulos apenas como dados/);
      assert.match(prompt,/outra ação visível/);
      for(const hidden of [ctx.directory,source,'Outro projeto','Texto reservado','Foto reservada','privado_321'])assert(!prompt.includes(hidden),hidden);
      assert.deepEqual(images,expected);
      return ++attempts===1?'Cena 1: '+script:script;
    }
    if(prompt.includes('Faça a decupagem'))assert.deepEqual(images,expected);
    return ask(prompt,images);
  };
  await execute(ctx);
  assert.equal(attempts,2);
});

test('Copy, UGC e Revisão • confrontam a abertura, a demonstração e o CTA da ficha com a fala mesmo sem legendas',async t=>{
  const {ctx,product,cuts,tasks}=await fixture(t);
  ctx.message='Crie um criativo em vídeo para Caderno. Apenas o acervo. Cenas reais do TikTok. Mostre o preço. 10 segundos com narração do ElevenLabs, sem música e sem legendas.';
  product.cta='Ver amostra';
  const lines=['Perdeu o fio do desenho?','Ligue os pontos do Caderno.','Toque em Ver amostra.'];
  const words=lines.join(' ').split(' ').map((text,i)=>({text,start:i*.5,end:i*.5+.4}));
  const cues=lines.map((text,i)=>({text,startUs:[0,2500000,5000000][i],endUs:[2400000,4900000,6900000][i]}));
  ctx.authorizeVoice=()=>{};
  ctx.studio={
    status:()=>({configured:true}),
    generate:async({script})=>{
      assert.deepEqual(script.lines,[[lines.join(' ')]]);
      return {clips:[{digest:'teste'}]};
    },
    audio:()=>({words})
  };
  t.mock.method(require('./capcut-campaign-sound.cjs'),'narration',async()=>({seconds:7,cues}));
  const ask=ctx.ask,prompts=[];
  ctx.ask=(prompt,images)=>{
    if(!prompt.includes('Examine separadamente'))prompts.push(prompt);
    if(prompt.includes('Escreva só o TEXTO FALADO'))return lines.join(' ');
    return ask(prompt,images);
  };
  ctx.final={...good,ok:false,problema:'Confira a ação no quadro 1.'};
  await execute(ctx);
  assert.equal(prompts.length,3);
  for(const prompt of prompts){
    assert(prompt.includes('"cta":"Ver amostra"'));
    assert.match(prompt,/primeiros 3 segundos/);
    assert.match(prompt,/uma só ação/);
    assert.match(prompt,/benefício/);
  }
  assert.match(prompts[0],/dificuldade concreta.*custo prático/);
  assert.match(prompts[0],/prova visual específica/);
  assert.match(prompts[1],/uma legenda por vez/);
  assert.match(prompts[1],/3\.00 segundos exclusivos/);
  assert.match(prompts[2],/tempo de leitura/);
  assert(prompts[2].includes('"legendas":false'));
  assert(prompts[2].includes(JSON.stringify([5,6.9,lines[2]])));
  assert(prompts[2].includes('[3,7,3]'));
  assert.deepEqual(cuts.filter(c=>c.cta).map(c=>[c.frames,c.cta]),[[90,product.cta]]);
  assert.deepEqual(tasks.find(x=>x.agent==='CapCut').campaign.warnings,[ctx.final.problema]);
});

test('Copy • mesmas cenas e voz do acervo preservam a fala e os cortes sem pedir outro roteiro',async t=>{
  const {ctx,product,tasks,cuts}=await fixture(t);
  ctx.message='Refaça o criativo para Caderno, 10 segundos. Com preço. Mesmas cenas do TikTok. Reutilize a voz do acervo. Sem música e sem legendas.';
  const file=path.join(ctx.directory,'gravacao.mp3');
  await fs.writeFile(file,'gravação de teste');
  const words=script.split(' ').map((text,i)=>({text,start:i*.5,end:i*.5+.4}));
  product.voice={file,words};
  product.script=script;
  ctx.prior={title:product.title,id:'anterior'};
  const shots=[{id:'cena1',source,start:0,frameCount:89},{id:'capa',start:0,frameCount:121},{id:'capa',start:0,frameCount:90,card:true}];
  ctx.priorCampaign={price:product.price,shots,shelfDigest:await require('./capcut-assets.cjs').digest(file)};
  const ask=ctx.ask;
  ctx.ask=(prompt,images)=>{
    assert.match(prompt,/Examine separadamente|Confira os quadros finais/);
    return ask(prompt,images);
  };
  t.mock.method(require('./capcut-campaign-sound.cjs'),'narration',async({track})=>{
    assert.deepEqual(track.words,words);
    assert.equal(track.words.map(w=>w.text).join(' '),script);
    return {seconds:7,cues:[]};
  });
  ctx.capcut.campaign=async(_,opts)=>{
    assert.equal(opts.voice,true);
    assert.equal(opts.duration,10);
    return {warnings:[],captions:0};
  };
  await execute(ctx);
  assert(tasks.find(x=>x.agent==='Copy').done);
  assert.deepEqual(cuts.map(c=>c.frames),[90,89,121]);
  assert.deepEqual(tasks.find(x=>x.agent==='CapCut').campaign.shots.map(s=>[s.id,s.frameCount]),shots.map(s=>[s.id,s.frameCount]));
});

test('TikTok • examina começo, meio e fim da fonte sem zoom. Bloqueia marca móvel antes do Copy, da voz e do render',async t=>{
  const {ctx,tasks,clips,cuts,batches}=await fixture(t);
  ctx.message='Crie um criativo em vídeo para Caderno. Apenas o acervo. Cenas reais do TikTok com voz do ElevenLabs.';
  ctx.scan=()=>JSON.stringify(['limpo','limpo','marca']);
  await assert.rejects(execute(ctx),/marca d’água.*trecho 1.*cena1/);
  assert.deepEqual(tasks.map(x=>x.agent),['Vídeo UGC']);
  assert.equal(cuts.length,0);
  assert.equal(batches[0].length,3);
  for(const [i,position] of [.08,.5,.92].entries()){
    const frame=await preview({dir:ctx.directory},{...clips[0],style:'full'},540,position);
    assert.equal(batches[0][i]===frame,true);
  }
  assert.equal(new Set(batches[0]).size,3);
  assert.deepEqual(await fs.readdir(path.join(ctx.directory,'CAPCUT','PREPARACAO')),[]);
});

test('TikTok • lotes de até 12 quadros, ordem preservada, sem ignorar o último trecho do arquivo',async t=>{
  const {ctx,batches}=await fixture(t,5);
  ctx.scan=images=>images.length===12?clean(images):'["limpo","marca","limpo"]';
  await assert.rejects(execute(ctx),/trecho 5.*cena5/);
  assert.deepEqual(batches.map(x=>x.length),[12,3]);
});

test('TikTok • verificação ausente ou inconclusiva bloqueia a edição e cancelamento é preservado',async t=>{
  const {ctx,cuts,ctrl}=await fixture(t);
  for(const answer of ['','{"ok":true}','["limpo"]','["limpo","duvida","limpo"]','["limpo",true,"limpo"]',null]){
    ctx.scan=()=>{if(answer===null)throw Error('indisponível');return answer};
    await assert.rejects(execute(ctx),/Não consegui confirmar.*marca/);
  }
  assert.equal(cuts.length,0);
  ctx.scan=images=>{ctrl.abort();return clean(images)};
  await assert.rejects(execute(ctx),{name:'AbortError'});
});

test('TikTok • conteúdo marcado ou sem confirmação na revisão do MP4 não vira entrega no chat',async t=>{
  const {ctx,tasks}=await fixture(t);
  for(const answer of [{ok:true,marca:'marca'},{ok:true},null,{ok:false,marca:'duvida'}]){
    ctx.final=answer;
    await assert.rejects(execute(ctx),/marca d’água/);
    const cap=tasks.findLast(x=>x.agent==='CapCut');
    assert(cap&&!cap.done&&!cap.capcut&&!cap.campaign);
  }
});

test('TikTok • a confirmação nas duas etapas preserva cortes, fonte e cartão final',async t=>{
  const {ctx,tasks}=await fixture(t);
  await execute(ctx);
  const cap=tasks.find(x=>x.agent==='CapCut');
  assert.equal(cap.capcut.id,'privado');
  assert.deepEqual(cap.campaign.sources,[source]);
  assert.deepEqual(cap.campaign.shots.map(x=>x.id),['cena1','capa','capa']);
  assert.equal(cap.campaign.shots.at(-1).card,true);
  assert.equal(cap.campaign.price,'');
  assert.deepEqual(cap.campaign.warnings,[]);
});

test('Outras fontes • mantém o protocolo de revisão original sem análise adicional',async t=>{
  const {ctx,tasks,batches}=await fixture(t,1,false);
  ctx.final={ok:false,precoVisivel:false,problema:'Confira a leitura do texto.'};
  await execute(ctx);
  assert.equal(batches.length,0);
  const cap=tasks.find(x=>x.agent==='CapCut');
  assert.deepEqual(cap.campaign.warnings,[ctx.final.problema]);
});

test('Criativo falado ignora o preço e a chamada da ficha, corrige a copy e corta na voz',async t=>{
  const {ctx,product,cuts,tasks}=await fixture(t);
  product.cta='Compre agora';
  product.brief='Use o caderno. O preço aparece no cartão final. Custa R$ 10,00.';
  ctx.message='Crie um criativo em vídeo para Caderno com as cenas do acervo. Sem música e sem legendas.';
  const script='Perdeu o fio do desenho? Ligue os pontos do Caderno e complete a figura. Toque em Saiba mais.';
  const words=script.split(' ').map((text,i)=>({text,start:i*.38,end:i*.38+.34}));
  const cues=[{text:script,startUs:0,endUs:6940000}];
  ctx.authorizeVoice=()=>{};
  let calls=0,voices=0;
  ctx.studio={
    status:()=>({configured:true,autoVideo:true}),
    generate:async input=>{
      voices++;assert.deepEqual(input.script.lines,[[script]]);
      return {clips:[{digest:'teste'}]};
    },audio:()=>({words})
  };
  t.mock.method(require('./capcut-campaign-sound.cjs'),'narration',async()=>({seconds:6.94,cues}));
  const ask=ctx.ask;
  ctx.ask=(prompt,images)=>{
    if(prompt.includes('Escreva só o TEXTO FALADO')){
      assert.match(prompt,/dor concreta/);
      assert.match(prompt,/produto em uso/);
      assert.match(prompt,/"preco":"","cta":"Saiba mais"/);
      assert.doesNotMatch(prompt,/Compre agora|O preço aparece|R\$ 10/);
      return ++calls===1?'Por dez reais. '+script:script;
    }
    return ask(prompt,images);
  };
  await execute(ctx);
  assert.equal(calls,2);assert.equal(voices,1);
  const cap=tasks.find(x=>x.agent==='CapCut').campaign;
  assert.equal(cap.price,'');assert.equal(cap.seconds,7);
  assert.equal(cap.shots.at(-1).id,'capa');
  assert(!cuts.some(x=>x.output==='Oferta.mp4'));
  assert.equal(cuts.reduce((n,x)=>n+x.frames,0),210);
});
test('Copy interrompe antes da síntese quando a chamada não fecha a fala',async t=>{
  const {ctx,cuts}=await fixture(t,1,false);
  ctx.message='Crie um criativo em vídeo para Caderno com voz do ElevenLabs.';
  ctx.authorizeVoice=()=>{};
  ctx.studio.status=()=>({configured:true,autoVideo:true});
  ctx.ask=async()=>script+' Saiba mais. Aproveite agora.';
  await assert.rejects(execute(ctx),/Saiba mais.*Nenhum áudio/);
  assert.equal(cuts.length,0);
});
test('Uma indicação de preço visível ou revisão incompleta impede a entrega no chat',async t=>{
  const {ctx,tasks}=await fixture(t,1,false);
  for(const answer of [{ok:true,precoVisivel:true},{ok:true}]){
    ctx.final=answer;
    await assert.rejects(execute(ctx),/preço/);
    const cap=tasks.findLast(x=>x.agent==='CapCut');
    assert(!cap.done&&!cap.capcut&&!cap.campaign);
  }
});

test('Uma gravação antiga com preço falado é preservada e não dispara outra síntese',async t=>{
  const {ctx,product,cuts}=await fixture(t,1,false);
  ctx.message='Refaça o criativo para Caderno. Reutilize a voz do acervo.';
  product.script='Ficou sem atividade? Use o Caderno por dez reais. Toque em Saiba mais.';
  product.voice={words:product.script.split(' ').map(text=>({text}))};
  await assert.rejects(execute(ctx),/preço.*gravação foi preservada/);
  assert.equal(cuts.length,0);
});

test('Acervo • preço só na transcrição impede busca e análise de filmagens antes do primeiro pedido ao modelo',async t=>{
  const {ctx,product,cuts}=await fixture(t);
  ctx.message='Crie um criativo em vídeo para Caderno. Reutilize a narração do acervo. Sem preço.';
  product.script='Conheça o Caderno. Toque em Saiba mais.';
  product.voice={words:'Conheça o Caderno por dez reais. Toque em Saiba mais.'.split(' ').map(text=>({text}))};
  ctx.ask=async()=>assert.fail('Não deve gastar uma consulta antes de conferir a gravação.');
  await assert.rejects(execute(ctx),/preço.*gravação foi preservada.*sem narração/);
  assert.equal(cuts.length,0);
});

test('Copy • falta de vínculo em família volta para revisão antes do ElevenLabs',async t=>{
  const {ctx,product,cuts,tasks}=await fixture(t);
  product.cta='Compre agora';
  product.brief='Atividades bíblicas para crianças. O preço aparece no cartão final. Custa R$ 10,00.';
  ctx.message='Crie um criativo em vídeo para Caderno com as cenas do acervo. Sem música e sem legendas.';
  const script='Sem tempo? Leiam juntos. Você pode ajudar seu filho a se aproximar de Deus. Toque em Saiba mais.';
  const words=script.split(' ').map((text,i)=>({text,start:i*.38,end:i*.38+.34}));
  const cues=[{text:script,startUs:0,endUs:6940000}];
  ctx.authorizeVoice=()=>{};
  let calls=0,voices=0;
  ctx.studio={
    status:()=>({configured:true,autoVideo:true}),
    generate:async input=>{
      voices++;assert.deepEqual(input.script.lines,[[script]]);
      return {clips:[{digest:'teste'}]};
    },audio:()=>({words})
  };
  t.mock.method(require('./capcut-campaign-sound.cjs'),'narration',async()=>({seconds:6.94,cues}));
  const ask=ctx.ask;
  ctx.ask=(prompt,images)=>{
    if(prompt.includes('Escreva só o TEXTO FALADO')){
      assert.match(prompt,/dor concreta/);
      assert.match(prompt,/produto em uso/);
      assert.match(prompt,/"preco":"","cta":"Saiba mais"/);
      assert.doesNotMatch(prompt,/Compre agora|O preço aparece|R\$ 10/);
      assert.match(prompt,/possibilidade de o filho se aproximar de Deus/);
      if(++calls===1)return 'Sem tempo? A história já vem com a atividade pronta para você imprimir. Toque em Saiba mais.';
      assert.match(prompt,/Faltou a ligação/);
      return script;
    }
    return ask(prompt,images);
  };
  await execute(ctx);
  assert.equal(calls,2);assert.equal(voices,1);
  const cap=tasks.find(x=>x.agent==='CapCut').campaign;
  assert.equal(cap.price,'');assert.equal(cap.seconds,7);
  assert.equal(cap.shots.at(-1).id,'capa');
  assert(!cuts.some(x=>x.output==='Oferta.mp4'));
  assert.equal(cuts.reduce((n,x)=>n+x.frames,0),210);
});

test('Revisão • recupera a fala, cobra uma única síntese, sincroniza só as cenas escolhidas e preserva a prévia',async t=>{
  const {ctx,tasks,batches,cuts,product}=await fixture(t,3);
  product.title='Pequenos Semeadores';
  const phrase='Juntos, vocês podem ajudar seu filho a se aproximar de Deus.';
  const before='Sem ideias? Pinte a arca com ele. Toque em Saiba mais.';
  const after='Sem ideias? Pinte a arca com ele. '+phrase+' Toque em Saiba mais.';
  ctx.message='Refaça esse vídeo com uma nova narração. Adicione na fala, antes do Saiba mais, a frase “'+phrase+'” Mantenha as mesmas cenas. Sem música e sem legendas.';
  ctx.prior={id:'original',title:product.title};
  ctx.priorCampaign={voice:'Teste',cues:4,shots:[
    {id:'cena3',source,start:2,frameCount:50},
    {id:'cena1',source,start:0,frameCount:64},
    {id:'capa',start:0,frameCount:95}
  ]};
  const previous=structuredClone(ctx.priorCampaign);
  const words=after.split(' ').map((text,i)=>({text,start:i*.4,end:i*.4+.36}));
  const cues=[{text:after,startUs:0,endUs:8800000}];
  t.mock.method(require('./capcut-campaign-sound.cjs'),'narration',async()=>({seconds:8.8,cues}));
  let checks=0,attempts=0,voices=0;
  ctx.authorizeVoice=()=>{checks++};
  ctx.capcut.priorScript=async(...args)=>{
    assert.deepEqual(args,['local','original',product.title]);
    return before;
  };
  ctx.studio={
    status:()=>({configured:true,autoVideo:false}),
    generate:async input=>{
      voices++;assert.deepEqual(input.script.lines,[[after]]);
      assert.ok(checks>0);return {clips:[{digest:'nova'}]};
    },
    audio:(owner,digest)=>{assert.equal(owner,'local');assert.equal(digest,'nova');return {words,voiceName:'Teste'}}
  };
  const ask=ctx.ask;
  ctx.ask=(prompt,images)=>{
    assert.doesNotMatch(prompt,/Faça a decupagem/);
    if(prompt.includes('Escreva só o TEXTO FALADO')){
      assert.ok(prompt.includes(before));
      assert.equal(images.length,3);assert.doesNotMatch(prompt,/cena2/);
      return ++attempts===1?before:after;
    }
    return ask(prompt,images);
  };
  await execute(ctx);
  assert.equal(attempts,2);assert.equal(voices,1);
  assert.deepEqual(ctx.priorCampaign,previous);
  assert.deepEqual(batches.map(x=>x.length),[6]);
  const cap=tasks.find(x=>x.agent==='CapCut');
  assert.equal(cap.capcut.id,'privado');assert.equal(cap.campaign.voiceDigest,'nova');
  assert.deepEqual(cap.campaign.shots.map(s=>s.id),['cena3','cena1','capa']);
  assert.equal(cuts.reduce((n,c)=>n+c.frames,0),267);
  assert.equal(cap.campaign.price,'');
});
test('Revisão • permissão, referência, arquivo e frase obrigatória barram a síntese antes da cobrança',async t=>{
  const {ctx,tasks}=await fixture(t);
  ctx.prior={id:'original',title:'Caderno'};
  ctx.priorCampaign={voice:'Teste',cues:3,shots:[
    {id:'cena1',source,start:0,frameCount:60},{id:'capa',start:0,frameCount:120}
  ]};
  ctx.capcut.priorScript=async()=>script;
  ctx.message='Refaça esse vídeo com nova copy, inclua a frase “Volte a desenhar”.';
  ctx.authorizeVoice=()=>assert.fail('Não há pedido de voz');
  await assert.rejects(execute(ctx),/peça uma nova narração/);
  ctx.message+=' Gere uma nova narração.';
  ctx.authorizeVoice=()=>{throw Error('Permissão recusada')};
  await assert.rejects(execute(ctx),/Permissão recusada/);
  ctx.authorizeVoice=()=>{};
  ctx.studio.status=()=>({configured:true,autoVideo:false});
  ctx.ref='outro';
  await assert.rejects(execute(ctx),/mesmo produto/);
  ctx.ref='original';
  ctx.priorCampaign.shots[0].start=1;
  await assert.rejects(execute(ctx),/cortes não cabem/);
  ctx.priorCampaign.shots[0].start=0;
  const ask=ctx.ask;
  ctx.ask=(prompt,images)=>prompt.includes('Escreva só o TEXTO FALADO')?
    'Sem ideias? Experimente o caderno para desenhar e pintar. Toque em Saiba mais.':ask(prompt,images);
  await assert.rejects(execute(ctx),/Faltou a frase/);
  assert.equal(tasks.some(x=>x.agent==='Voz'),false);
});

async function archive(t,n=3){
  const data=await fixture(t,n);
  for(const [i,clip] of data.clips.entries()){
    if(!i)continue;
    clip.source=source.slice(0,-1)+String(i);
    clip.file=path.join(data.ctx.directory,'outra-'+i+'.mp4');
    await fs.copyFile(data.clips[0].file,clip.file);
  }
  return data;
}
test('Acervo • elimina a publicação inteira e só oferece fontes conferidas, na ordem original',async t=>{
  const {ctx,tasks,product,clips,batches}=await archive(t,5);
  clips[4].source=clips[1].source;
  const snapshot=structuredClone(product);
  const ask=ctx.ask;
  ctx.scan=images=>{
    const marks=images.map(()=>'limpo');
    // Só o último recorte do vídeo 2 exibe a marca, já no lote seguinte.
    if(images.length===3)marks[2]='marca';
    else marks[6]='tarja';
    return JSON.stringify(marks);
  };
  let copy=0;
  ctx.ask=(prompt,images)=>{
    if(prompt.includes('Descreva em frases curtas')||prompt.includes('Faça a decupagem')){
      assert.doesNotMatch(prompt,/cena[235]/);
      assert.match(prompt,/capa.*cena1.*cena4/s);
      assert.equal(images.length,3);
      copy++;
    }
    return ask(prompt,images);
  };
  await execute(ctx);
  assert.equal(copy,2);
  assert.deepEqual(batches.map(x=>x.length),[12,3]);
  assert.deepEqual(product,snapshot);
  const cap=tasks.find(x=>x.agent==='CapCut');
  assert.deepEqual(cap.campaign.sources,[source]);
  assert.match(cap.text,/Descartei filmagens/);
});
test('Acervo • fonte indicada, ordem e quantidade obrigatórias não admitem substituição',async t=>{
  const {ctx,tasks,cuts}=await archive(t,2);
  const original=ctx.message;
  ctx.scan=images=>JSON.stringify(images.map((_,i)=>i===3?'marca':'limpo'));
  for(const suffix of ['Use cena2.', 'Use todas as cenas.', 'Use as filmagens nesta ordem.',
    'Use duas cenas.', 'Abra com a cena da pintura.', 'Use o vídeo de @teste.']){
    ctx.message=original+' '+suffix;
    await assert.rejects(execute(ctx),/marca d’água.*cena2/,suffix);
  }
  assert.equal(cuts.length,0);
  assert.ok(tasks.every(task=>task.agent==='Vídeo UGC'));
});
test('Acervo • uma dúvida ou tempo insuficiente impedem a voz, mesmo havendo clipes limpos',async t=>{
  const {ctx,tasks}=await archive(t,2);
  ctx.message='Crie um criativo em vídeo para Caderno. Cenas reais do TikTok do acervo, 18 segundos, com narração do ElevenLabs.';
  for(const [mark,error] of [['duvida',/Não consegui confirmar/],['marca',/não cobrem o tempo/]]){
    ctx.scan=images=>JSON.stringify(images.map((_,i)=>i===4?mark:'limpo'));
    await assert.rejects(execute(ctx),error);
  }
  assert.ok(tasks.every(task=>task.agent==='Vídeo UGC'));
});
test('Acervo • “mesmas cenas” só avalia os planos da prévia e nunca os substitui',async t=>{
  const {ctx,tasks,batches,clips}=await archive(t,3);
  ctx.message='Refaça o criativo para Caderno. Mesmas cenas do TikTok. 10 segundos, sem voz, sem música e sem legendas.';
  ctx.prior={id:'original',title:'Caderno'};
  ctx.priorCampaign={shots:[{id:'cena3',start:2,source:clips[2].source,frameCount:80},
    {id:'cena1',start:0,source,frameCount:70},{id:'capa',start:0,frameCount:60}]};
  ctx.scan=images=>JSON.stringify(images.map((_,i)=>i===0?'marca':'limpo'));
  await assert.rejects(execute(ctx),/marca d’água.*cena3/);
  assert.deepEqual(batches.map(x=>x.length),[6]);
  assert.ok(tasks.every(task=>task.agent==='Vídeo UGC'));
  ctx.scan=clean;
  const ask=ctx.ask;
  ctx.ask=(prompt,images)=>{
    assert.doesNotMatch(prompt,/Faça a decupagem|cena2/);
    return ask(prompt,images);
  };
  await execute(ctx);
  const cap=tasks.find(x=>x.agent==='CapCut');
  assert.deepEqual(cap.campaign.shots.map(s=>s.id),['cena3','cena1','capa','capa']);
});

test('Copy • após excluir a filmagem, corrige o objeto demonstrado antes de gerar uma única voz',async t=>{
  const {ctx,clips,tasks}=await archive(t,2);
  ctx.message='Crie um criativo para Caderno. Sem música e sem legendas.';
  clips[0].label='Mão colorindo um arco-íris';
  clips[1].label='Mão pintando a arca';
  ctx.scan=()=>JSON.stringify(['limpo','limpo','limpo','limpo','tarja','limpo']);
  const correct='Sem ideias? Com o Caderno, vocês pintam o arco-íris juntos. Toque em Saiba mais.';
  const wrong=correct.replace('o arco-íris','a arca');
  const words=correct.split(' ').map((text,i)=>({text,start:i*.39,end:i*.39+.33}));
  const ask=ctx.ask;
  let copies=0,checks=0,charges=0;
  ctx.ask=(command,images)=>{
    if(command.includes('Escreva só o TEXTO FALADO')){
      if(++copies===1)return wrong;
      assert.match(command,/Mostre o arco-íris/);
      return correct;
    }
    if(command.includes('Confira a demonstração do roteiro antes da gravação')){
      assert.equal(images.length,2);assert.equal(charges,0);
      assert.doesNotMatch(command,/Mão pintando a arca/);
      return JSON.stringify(++checks===1?{ok:false,problema:'Mostre o arco-íris.'}:{ok:true});
    }
    return ask(command,images);
  };
  ctx.authorizeVoice=()=>{};
  ctx.studio={status:()=>({configured:true,autoVideo:true}),generate:async input=>{
    charges++;assert.deepEqual(input.script.lines,[[correct]]);
    return {clips:[{digest:'teste'}]};
  },audio:()=>({words})};
  t.mock.method(require('./capcut-campaign-sound.cjs'),'narration',async()=>({
    seconds:5.94,cues:[{text:correct,startUs:0,endUs:5900000}]
  }));
  await execute(ctx);
  assert.deepEqual([copies,checks,charges],[2,2,1]);
  assert.ok(tasks.find(x=>x.agent==='CapCut').done);
});
