'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {run,probe}=require('./capcut-media-io.cjs');
const {execute}=require('./capcut-campaign.cjs');
const media=require('./capcut-campaign-media.cjs'),sound=require('./capcut-campaign-sound.cjs');
const a='Faltou um ingrediente no café? Veja as trocas no guia e monte seu café com o que tem em casa. Toque em Saiba mais.';
const b='Sua manhã virou uma corrida. No guia, escolha o café da semana na véspera e acorde com o plano pronto. Toque em Saiba mais.';
const source='https://www.tiktok.com/@teste/video/1234567890123456789';

// Imagens e vídeo locais, extração real de quadros e decupagem real. Os limites
// de conta, montagem no Mac e chamadas aos serviços são instrumentados no teste.
async function fixture(t){
  const directory=await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(),'orbita-remodel-')));
  t.after(()=>fs.rm(directory,{recursive:true,force:true}));
  const local={dir:directory};
  await run(local,['-f','lavfi','-i','testsrc2=s=270x480:r=10:d=15','-c:v','libx264','filme.mp4']);
  const file=path.join(directory,'filme.mp4');
  const files=await Promise.all(['Kit completo','Substituições','Semana'].map(async (label,i)=>{
    const ext=i?'jpeg':'png',name=i+'.'+ext;
    await run(local,['-ss',String(i),'-i','filme.mp4','-vf','scale=600:400','-frames:v','1',name]);
    const encoded=(await fs.readFile(path.join(directory,name))).toString('base64');
    return {type:'image',label,src:'data:image/'+ext+';base64,'+encoded};
  }));
  const calls=[],tasks=[],projects=[],voices=[],cuts=new Map(),logs=[];
  t.mock.method(require('./capcut-collection.cjs'),'list',()=>assert.fail('Não consultar o acervo'));
  t.mock.method(require('./capcut-campaign-discovery.cjs'),'discover',()=>assert.fail('Não pesquisar novamente'));
  t.mock.method(media,'renderEnd',()=>assert.fail('Sem cartão de preço'));
  t.mock.method(media,'renderShot',async ({output,frames,source,dir,kind,style,id})=>{
    cuts.set(output,{id,frames});
    if(kind==='image'){
      assert.equal(style,'cover');
      assert.equal(path.dirname(source),dir);
      const info=await probe({dir},source,'png_pipe');
      assert.deepEqual([info.width,info.height],[1080,1920]);
    }
  });
  const cues=[{text:'Primeiro trecho',startUs:0,endUs:2500000},{text:'Prova',startUs:2500000,endUs:9000000},
    {text:'Toque em Saiba mais.',startUs:9000000,endUs:11000000}];
  t.mock.method(sound,'narration',async()=>({seconds:11,cues}));
  t.mock.method(sound,'score',async()=>{});
  const ctx={owner:'teste',directory,files,signal:AbortSignal.timeout(30000),
    message:'Crie um criativo para a oferta remodelada.',
    ref:'outra',prior:{id:'outra',title:'Outro projeto'},priorCampaign:{shots:[{id:'segredo'}]},
    remodeled:{title:'Meu café',brief:'Receitas com trocas e plano semanal. Custa R$ 79,00.',variant:'A'},
    verify(){ctx.signal.throwIfAborted()},authorizeVoice(){},verifyDesktop(){},
    step(agent){const task={agent};tasks.push(task);return {task,log:(...args)=>logs.push(args.join(' ')),done(){task.done=true}}},
    studio:{
      status:()=>({configured:true,autoVideo:true}),
      generate:async({script})=>{voices.push(script.lines[0][0]);return {clips:[{digest:'teste'}]}},
      audio:()=>({voiceName:'Teste',words:voices.at(-1).split(' ').map((text,i)=>({text,start:i*.45,end:i*.45+.4}))})
    },
    script:a,final:{ok:true,precoVisivel:false,marca:'limpo'},mark:'limpo',
    decision:{cover:'anexo0',order:['anexo0','anexo1','anexo2']},
    async ask(prompt,images){
      calls.push(prompt);
      if(prompt.includes('Examine separadamente'))return JSON.stringify(images.map(()=>ctx.mark));
      if(prompt.includes('Selecione apenas filmagens'))return JSON.stringify(ctx.selected||['cena0']);
      if(prompt.includes('Escreva só o TEXTO FALADO'))return ctx.script;
      if(prompt.includes('Audite a copy de venda antes da gravação'))return JSON.stringify(ctx.review?ctx.review():ctx.script===b?
        {dor:'Sua manhã virou uma corrida',mecanismo:'escolha o café da semana',prova:'na véspera',efeito:'acorde com o plano pronto',ajuste:''}:
        {dor:'Faltou um ingrediente no café',mecanismo:'Veja as trocas no guia',prova:'monte seu café',efeito:'com o que tem em casa',ajuste:''});
      if(prompt.includes('Faça a decupagem'))return JSON.stringify(ctx.decision);
      if(prompt.includes('Confira os quadros finais'))return JSON.stringify(ctx.final);
      assert.fail('Pedido inesperado');
    },
    capcut:{async campaign(owner,opts){
      projects.push(opts);
      opts.onChange({id:'local-'+projects.length},'Prévia privada');
      let frame=0;
      const timeline={frames:Math.round(opts.duration*30),width:1080,height:1920,fps:{num:30,den:1},cues,titleCues:[],
        clips:opts.inputs.filter(x=>x.kind==='video').map(({name})=>{
          const {frames}=cuts.get(name),startFrame=frame;
          frame+=frames;return {startFrame,frames};
        })};
      assert.equal(frame,timeline.frames);
      const row={files:{srt:'Fala.srt',voice:'Voz.wav',music:'Musica.wav'},quality:{
        checks:{decoded:true,timing:true,geometry:true,codecs:true},verification:{audible:true,correlation:1}}};
      return opts.proof({row,timeline,video:file});
    }}
  };
  const clip={kind:'video',source,file,label:'Demonstração',duration:3,start:0};
  return {ctx,clip,calls,tasks,projects,voices,logs};
}

test('Remodelador • A e B isolados, plano final completo, voz padrão e decupagem local sem repetir síntese',async t=>{
  const {ctx,voices,projects,tasks,calls}=await fixture(t);
  const first=await execute(ctx);
  ctx.script=b;
  ctx.decision=null;
  ctx.remodeled={...ctx.remodeled,variant:'B',avoid:first};
  const next=await execute(ctx);
  assert.deepEqual(voices,[a,b]);
  assert.deepEqual([first.variant,next.variant],['A','B']);
  assert.deepEqual([first.script,next.script],[a,b]);
  assert.notEqual(first.shots[0].id,next.shots[0].id);
  assert.deepEqual(projects.map(p=>p.title),['Meu café · A','Meu café · B']);
  for(const p of projects){
    assert.equal(p.verifyDesktop,ctx.verifyDesktop);
    assert.deepEqual(p.inputs.filter(x=>x.kind!=='video').map(x=>x.kind),['voice','music','captions']);
  }
  for(const x of [first,next]){
    assert.equal(x.footage,false);
    assert.equal(x.price,'');
    assert.equal(x.shots.at(-1).id,'anexo0');
    assert(x.shots.every(s=>!s.card));
    assert(tasks.some(task=>task.campaign===x&&task.done&&/sem filmagem/.test(task.text)));
  }
  assert(calls.some(p=>p.includes(a)&&p.includes('Versão B')));
  for(const p of calls)assert(!p.includes(ctx.directory)&&!/79,00|Outro projeto|segredo/.test(p));
  assert.deepEqual(await fs.readdir(path.join(ctx.directory,'CAPCUT','PREPARACAO')),[]);
});
test('Remodelador • bloqueia gancho repetido, preço e recusa de locução antes da cobrança',async t=>{
  const {ctx,voices}=await fixture(t);
  ctx.remodeled={...ctx.remodeled,variant:'B',avoid:{script:a,shots:[{id:'anexo0'}]}};
  await assert.rejects(execute(ctx),/repetiu o gancho/);
  ctx.script='Por R$ 19,90. '+b;
  await assert.rejects(execute(ctx),/contém preço/);
  ctx.authorizeVoice=()=>{throw Error('Autorização negada')};
  await assert.rejects(execute(ctx),/Autorização negada/);
  assert.deepEqual(voices,[]);
});
test('Remodelador • rejeita marca antes da voz e só recua se a filmagem for opcional',async t=>{
  const {ctx,clip,voices,logs}=await fixture(t);
  ctx.remodeled.media=[clip];ctx.mark='marca';
  await assert.rejects(execute(ctx),/marca d’água/);
  ctx.remodeled.optionalFootage=true;
  const message=ctx.message;
  ctx.message+=' Com cenas reais do TikTok.';
  await assert.rejects(execute(ctx),/marca d’água/);
  ctx.message=message;
  const photo=ctx.files.pop();
  await assert.rejects(execute(ctx),/marca d’água/);
  ctx.files.push(photo);
  assert.deepEqual(voices,[]);
  assert.equal((await execute(ctx)).footage,false);
  assert(logs.some(x=>x.includes('Filmagens opcionais descartadas')));
  assert.deepEqual(voices,[a]);
});
test('Remodelador • aproveita o trecho local conferido e preserva a revisão final de preço',async t=>{
  const {ctx,clip}=await fixture(t);
  ctx.remodeled.media=[clip];
  ctx.decision.order=['cena0'];
  const campaign=await execute(ctx);
  assert.equal(campaign.footage,true);
  assert.deepEqual(campaign.sources,[source]);
  assert.equal(campaign.shots[0].id,'cena0');
  ctx.final.precoVisivel=true;
  await assert.rejects(execute(ctx),/preço visível/);
  ctx.selected=[];
  await assert.rejects(execute(ctx),/Nenhuma filmagem corresponde/);
});

test('O parecer não pode liberar a voz com trechos inventados, repetidos ou com veto',async t=>{
  const {ctx,voices,calls}=await fixture(t);
  const all='Faltou um ingrediente no café';
  const repeated={dor:all,mecanismo:all,prova:all,efeito:all,ajuste:''};
  const ok={...repeated,mecanismo:'Veja as trocas no guia',prova:'monte seu café',efeito:'com o que tem em casa'};
  let n=0;
  ctx.review=()=>[repeated,{...ok,prova:'não existe na fala'},{...ok,ajuste:'Não esclareceu qual é a troca.'}][n++];
  await assert.rejects(execute(ctx),/copy ainda não/);
  assert.equal(n,3);
  assert(calls.some(p=>p.includes('trechos distintos e verificáveis')));
  assert.deepEqual(voices,[]);
});

test('A versão curta também recebe a pauta e o exemplo por inteiro, até a revisão e os cortes',async t=>{
  const {ctx,calls,voices}=await fixture(t);
  const detail='Use queijo minas sobre o tomate depois de tirar o pão do fogo.';
  ctx.remodeled.brief='A ficha. '.repeat(420)+detail;
  ctx.remodeled.direction='Mostre a troca do recheio.';
  ctx.remodeled.priorScripts=[b];
  await execute(ctx);
  for(const q of ['Escreva só o TEXTO FALADO','Audite a copy','Faça a decupagem']){
    const p=calls.find(c=>c.includes(q));
    assert(p.includes(detail)&&p.includes(ctx.remodeled.direction),q);
  }
  ctx.remodeled.priorScripts=[a];
  await assert.rejects(execute(ctx),/igual à que foi rejeitada/);
  assert.deepEqual(voices,[a]);
});

test('A edição recebe preferências de cada agente apenas na criação e na decupagem',async t=>{
  const {ctx,calls}=await fixture(t);
  ctx.preferences=key=>['preferência aprovada de '+key];
  await execute(ctx);
  const prompts=calls.filter(p=>p.includes('preferência aprovada'));
  assert.equal(prompts.length,2);
  assert.match(prompts[0],/preferência aprovada de Copy/);
  assert.match(prompts[1],/preferência aprovada de Vídeo UGC/);
  assert.doesNotMatch(prompts.join(' '),/preferência aprovada de Revisão/);
});
