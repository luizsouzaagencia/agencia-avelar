'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {sequence,choose,options,review}=require('./capcut-campaign-plan.cjs');
const clip=(id,frames,label)=>({id,duration:frames/30,kind:'video',label,source:'https://www.tiktok.com/@test/video/1234567890123456789'});
const still=(id,label)=>({id,kind:'image',label});
const cue=(start,end,text)=>({startUs:start*1000,endUs:end*1000,text});
function sample(){
  const media=[clip('a',37,'Pintura'),clip('b',31,'Folhas'),clip('c',29,'Lápis'),clip('d',33,'Cores'),
    clip('e',66,'Pães e peixes'),clip('f',59,'Histórias'),clip('g',34,'Desenho'),
    still('h','Jogo da memória'),still('i','Cartões de conversa'),still('j','Conjunto completo')];
  const cues=[cue(0,1360,'Vamos pintar?'),cue(1440,2960,'Escolha um lápis.'),cue(3360,4880,'Escolha as cores.'),
    cue(5040,7280,'Agora conte cinco'),cue(7440,9240,'pães e dois peixes'),cue(9440,11360,'Imprima as histórias'),
    cue(11440,13200,'uma por vez'),cue(13600,15600,'Jogo da memória'),cue(15680,17800,'e cartões de conversa.'),
    cue(18000,20320,'Conjunto completo'),cue(20640,21680,'Saiba mais')];
  const order=media.map((m,i)=>({id:m.id,cue:[0,1,1,2,3,5,6,7,8,9][i]}));
  return {media,decision:{order,cover:'j'},cues,required:true,frames:651};
}
function ranges(list){
  let frame=0;
  return Object.fromEntries(list.map(x=>[x.id,[frame,frame+=x.frames]]));
}
test('Sem locução • duas frases sobre uma filmagem curta evitam mostrar a primeira sobre a cena anterior',()=>{
  const {alignSilentCues}=require('./capcut-campaign-plan.cjs');
  const media=[clip('cores',33,'Lápis'),clip('arco',56,'Arco'),still('memoria','Jogo'),clip('labirinto',43,'Ovelha'),
    clip('atividade',66,'Pães e peixes'),still('conversa','Cartão'),still('kit','Conjunto')];
  const cues=[cue(0,1971,'Pegou os lápis e faltou ideia?'),cue(2031,3883,'Buscar desenhos leva tempo.'),
    cue(3943,5914,'Um kit digital.'),cue(5974,8024,'Cada história tem uma atividade.'),
    cue(8084,9897,'Cinco pães estão pintados.'),cue(9957,11731,'Falta pintar dois peixes.'),
    cue(11791,13447,'O cartão puxa assunto.'),cue(13507,15359,'Quem você pode ajudar hoje?'),
    cue(15419,17272,'Você e seu filho conversam.'),cue(17332,19303,'Um momento em família.'),cue(19363,20940,'Toque em Saiba mais.')];
  const decision={cover:'kit',order:media.map(({id},i)=>({id,cue:[0,1,2,3,4,6,9][i]}))};
  const {picked}=sequence({media,decision,cues,frames:630,required:true});
  const [start,end]=ranges(picked).atividade;
  alignSilentCues(cues,picked);
  assert(cues[4].startUs>=start*1e6/30&&cues[4].endUs<=end*1e6/30);
  assert(cues[5].startUs<end*1e6/30&&cues[5].endUs<11731000);
  assert(cues.every((c,i)=>c.endUs-c.startUs>=c.text.length*50000&&(!i||c.startUs>cues[i-1].endUs)));
  assert.equal(cues.at(-1).endUs,20940000);
});
test('o corte curto cobre a frase específica, sem congelar a cena, mantendo espaço para os bônus',()=>{
  const {picked}=sequence(sample()),r=ranges(picked);
  assert.ok(r.e[0]<=224&&r.e[1]>=276,JSON.stringify(r));
  assert.ok(r.h[0]<=414&&r.h[1]>=461,JSON.stringify(r));
  assert.ok(r.i[0]<=475&&r.i[1]>=527,JSON.stringify(r));
  assert.equal(r.j[1],651);
  assert.equal(picked[0].kind,'video');
  assert.ok(picked.every(x=>x.kind==='image'||x.frames<=x.duration*30+.001));
  assert.equal(picked.filter(x=>x.insert).length,1);
});
test('a narração por palavra posiciona uma demonstração mais curta que a legenda inteira',()=>{
  const s=sample();s.cues[4]=cue(7250,9250,'Agora escolha pães e peixes');
  s.media[4]=clip('e',28,'Pães e peixes');
  const {picked}=sequence({...s,words:[cue(8400,8580,'pães'),cue(8600,8700,'e'),cue(8750,9100,'peixes')]});
  const {e}=ranges(picked);
  assert.ok(e[0]<=253&&e[1]>=272,JSON.stringify(e));
});
test('ordens inválidas e ausência de filmagem exigida não simulam uma seleção',()=>{
  const s=sample();
  assert.throws(()=>sequence({...s,decision:{order:[],cover:'desconhecida'}}),/mockup/);
  s.decision.order=['h','i','j','h'];
  assert.throws(()=>sequence(s),/tomada real/);
  assert.throws(()=>sequence({...s,required:false}),/curtas/);
});
test('nome, apelido e referência anterior só selecionam produtos disponíveis',()=>{
  const items=[{title:'Quintal verde',aliases:['Horta fácil']},{title:'Meu jardim',aliases:[]}];
  assert.equal(choose(items,'Crie para horta facil'),items[0]);
  assert.equal(choose(items,'Faça como o último',items[1]),items[1]);
  assert.equal(choose([],'Faça como o último',items[1]),undefined);
  assert.throws(()=>choose(items,'Horta fácil e meu jardim'),/um produto/);
});
test('respeita negativa de áudio e diferencia formato de uma busca de material',()=>{
  const o=options('Crie em vídeo sem voz, sem música e sem legendas para o TikTok');
  assert.ok(!o.speech.allowed&&!o.music&&!o.captions&&!o.fresh&&!o.required);
  assert.ok(options('Procure novas cenas do TikTok').fresh);
  assert.throws(()=>options('Crie com 8 segundos'),/10 e 60/);
});
test('rejeita legendas sobrepostas ou avançando sobre a oferta e voz sem comprovação',()=>{
  const t={frames:120,width:1080,height:1920,fps:{num:30,den:1},clips:[{frames:90},{frames:30,card:true}],titleCues:[],cues:[cue(0,900,'A'),cue(920,2000,'B')]};
  const row={quality:{checks:{decoded:true,timing:true,geometry:true,codecs:true}},files:{srt:'fala.srt',voice:'voz.wav'}};
  const base={timeline:t,row,shots:t.clips,frames:120,captions:true};
  assert.deepEqual(review(base),[]);
  assert.throws(()=>review({...base,voice:true}),/voz/);
  t.cues[1]=cue(800,2500,'B');assert.throws(()=>review(base),/texto/);
  t.cues[1]=cue(1100,3100,'B');assert.throws(()=>review(base),/texto/);
});
test('a edição não antecipa a troca do assunto dividido entre duas legendas',()=>{
  const s=sample();
  s.cues.splice(3,2,cue(5040,7280,'Pinte os pães'),cue(7440,9240,'e os dois peixes.'));
  const words=[cue(7100,7280,'pães'),cue(8330,9240,'peixes.')];
  const {picked}=sequence({...s,words});
  const {e}=ranges(picked);
  assert.ok(e[0]<=214&&e[1]>=275,JSON.stringify(e));
});
test('mantém as cores da abertura na ordem falada, sem selecionar uma cena rejeitada',()=>{
  const media=[clip('a',40,'lápis verde'),clip('b',40,'lápis amarelo'),clip('c',40,'lápis azul'),
    clip('d',35,'mãos'),clip('ignorado',50,'lápis azul'),still('kit','Conjunto')];
  const decision={cover:'kit',order:['a','b','c','d'].map((id,i)=>({id,cue:i<2?0:1}))};
  const cues=[cue(0,1920,'Você prefere azul'),cue(2150,2940,'ou amarelo?')];
  const {picked}=sequence({media,decision,cues,required:true,frames:241});
  assert.deepEqual(picked.map(x=>x.id),['d','c','b','a','kit']);
});
test('reutilizar a última gravação e usar a do acervo são pedidos distintos',()=>{
  const opts=options('Crie um criativo para o kit. Reutilize a narração da última prévia.');
  assert.ok(opts.reuse&&opts.previousVoice);
  const shelf=options('Crie um criativo para o kit. Reutilize a narração do acervo.');
  assert.ok(shelf.reuse&&!shelf.previousVoice);
  assert.equal(options('Crie um criativo sem narração.').reuse,false);
});
test('refazer o criativo preserva a ficha anterior só quando não troca o produto',()=>{
  const items=[{title:'Quintal verde',aliases:['Horta fácil']},{title:'Meu jardim',aliases:[]}];
  const msg='Refaça o criativo com outras cenas do TikTok. Mantenha a narração anterior.';
  assert.equal(choose(items,msg,items[0]),items[0]);
  assert.equal(choose(items,msg),undefined);
  assert.equal(choose(items,'Reedite esse vídeo para o TikTok.',items[1]),items[1]);
  assert.equal(choose(items,'Refaça o criativo para Horta fácil.',items[1]),items[0]);
  for(const request of ['Refaça o criativo para Sol da manhã.', 'Refaça o vídeo para uma nova loja.',
    'Faça como o último, mas para outro produto.', 'Refaça o criativo do kit de jardinagem.',
    'Refaça o vídeo, mas com o produto Lua de Mel.', 'Refaça o criativo, agora para a loja Sol.',
    'Refaça o criativo com outras cenas do TikTok, desta vez para Lua de Mel.',
    'Crie um anúncio para Terra Viva igual ao anterior.'])
    assert.equal(choose(items,request,items[0]),undefined,request);
});
test('continuidade de voz não autoriza outra síntese, mesmo com cenas do acervo',()=>{
  for(const request of ['Use a mesma narração','Usa a mesma narração','Mantenha a narração',
    'Reutilize a última locução','Reaproveite a gravação anterior','Preserve a voz gravada']){
    const o=options('Refaça o criativo com cenas do acervo. '+request);
    assert.ok(o.reuse&&o.previousVoice&&!o.speech.allowed&&!o.speech.dub,request);
  }
  const shelf=options('Refaça o criativo, use a mesma narração do acervo.');
  assert.ok(shelf.reuse&&!shelf.previousVoice&&!shelf.speech.allowed);
  const blocked=options('Refaça o vídeo. Não use a mesma narração.');
  assert.ok(!blocked.reuse&&!blocked.previousVoice&&!blocked.speech.allowed);
});
test('silêncio explícito desliga música, síntese e reaproveitamento de gravações',()=>{
  for(const request of ['sem som','mudo','sem áudio','em silêncio','silenciosa']){
    const o=options('Crie um vídeo '+request+' e reutilize a locução anterior.');
    assert.ok(!o.reuse&&!o.previousVoice&&!o.speech.allowed&&!o.music,request);
  }
  const o=options('Crie um vídeo sem voz. Mantenha a narração anterior.');
  assert.ok(!o.reuse&&!o.previousVoice&&!o.speech.allowed&&o.music);
});
test('excluir a música ou a legenda não revoga a voz solicitada explicitamente',()=>{
  const a=options('Crie um vídeo sem música e com voz da Malu.');
  const b=options('Crie um vídeo sem legendas e com voz da ElevenLabs.');
  const c=options('Crie um vídeo sem música e sem legendas e com narração.');
  assert.ok(!a.music&&a.captions&&a.speech.allowed&&a.speech.asked);
  assert.ok(b.music&&!b.captions&&b.speech.allowed&&b.speech.asked);
  assert.ok(!c.music&&!c.captions&&c.speech.allowed&&c.speech.asked);
  for(const message of ['sem música e sem voz','sem música e com voz, sem gastar créditos',
    'sem legendas e com voz, mas não use ElevenLabs','sem música e sem locução'])
    assert.equal(options('Crie um vídeo '+message).speech.allowed,false,message);
  assert.equal(options('Crie um vídeo com a frase “use a voz da Malu”').speech.asked,false);
});
test('pedido local prevalece sobre palavras de busca e links de novas cenas',()=>{
  const link='https://www.tiktok.com/@test/video/1234567890123456789';
  for(const restriction of ['somente o acervo','só as cenas disponíveis no acervo','use apenas o acervo',
    'sem buscar cenas novas','sem procurar novas filmagens','não pesquise','sem internet','sem download']){
    const o=options('Use cenas reais do TikTok, '+restriction+'. '+link);
    assert.ok(!o.fresh&&!o.web&&o.required&&!o.noTiktok,restriction);
    assert.deepEqual(o.urls,[]);
  }
  assert.equal(options('Use vídeos do TikTok disponíveis no acervo').web,false);
  const local=options('Somente o acervo, sem buscar novas cenas do TikTok.');
  assert.ok(!local.web&&!local.required&&!local.fresh);
  const live=options('Busque novas cenas do TikTok. Reutilize a narração do acervo.');
  assert.ok(live.fresh&&live.required&&live.web);
  assert.deepEqual(options('Crie um vídeo com '+link).urls,[link]);
});
test('somente uma alternativa explícita permite substituir a busca pelo acervo',()=>{
  for(const text of ['Se não encontrar pare.', 'se não der, não use o acervo', 'Apenas cenas novas. Se não achar, use o acervo.', 'Baixe o vídeo.'])
    assert.equal(options(text).allowArchive,false,text);
  assert.equal(options('Se não conseguir baixar, use o trecho desse link que está no acervo.').allowArchive,true);
  assert.equal(options('Crie um criativo com cenas reais do TikTok do acervo.').web,false);
  assert.equal(options('Apenas cenas inéditas do TikTok para o vídeo.').fresh,true);
  assert.throws(()=>options('Use apenas vídeos inéditos do TikTok, sem internet.'),/inéditos/);
});
test('excluir vídeos de terceiros e usar apenas fotos têm restrições próprias',()=>{
  for(const restriction of ['sem vídeos de terceiros','não usar vídeos de terceiros','sem cenas de terceiros']){
    const o=options('Crie um vídeo com cenas reais para o TikTok, '+restriction+'.');
    assert.ok(o.noThirdParty&&o.noTiktok&&!o.required&&!o.web&&!o.fresh&&!o.photosOnly&&o.real,restriction);
  }
  for(const restriction of ['só fotos','apenas as fotos do produto','somente imagens','exclusivamente os mockups']){
    const o=options('Refaça o vídeo de cenas reais do TikTok, use '+restriction);
    assert.ok(o.photosOnly&&o.noTiktok&&!o.real&&!o.web&&!o.fresh&&!o.required,restriction);
  }
  assert.equal(options('Use cenas reais e fotos do produto.').photosOnly,false);
});
test('mesmo sem legendas exige prova da voz e só omite o aviso de silêncio intencional',()=>{
  const timeline={frames:120,width:1080,height:1920,fps:{num:30,den:1},clips:[{frames:90},{frames:30,card:true}],titleCues:[],cues:[]};
  const quality={checks:{decoded:true,timing:true,geometry:true,codecs:true},warnings:[]};
  const testCase={timeline,row:{quality,files:{voice:'voz.wav'}},shots:timeline.clips,frames:120,captions:false,voice:true,music:false};
  assert.throws(()=>review(testCase),/voz/);
  quality.verification={audible:true,correlation:.58};
  assert.throws(()=>review(testCase),/voz/);
  quality.verification={audible:true,correlation:.98};
  assert.deepEqual(review(testCase),[]);
  quality.warnings.push('Sem som audível na exportação.','Confira os trechos escuros.');
  assert.deepEqual(review(testCase),quality.warnings);
  assert.deepEqual(review({...testCase,voice:false}),['Confira os trechos escuros.']);
});

test('mesmos cortes preservam tempos, aceitam uma versão limpa e rejeitam trechos alterados',()=>{
  const {replayShots}=require('./capcut-campaign-plan.cjs');
  const a=clip('origem',65,'painel'),b=still('kit','capa');
  const shots=[{id:a.id,source:a.source,start:12,frameCount:54,card:false},
    {id:b.id,start:0,frameCount:60,card:false},{id:b.id,start:0,frameCount:90,card:true}];
  const media=[{...a,file:'limpo.mp4',start:12},b];
  const options={media,shots,frames:114,endFrames:90,required:true};
  const result=replayShots(options);
  assert.equal(result.picked[0].file,'limpo.mp4');
  assert.deepEqual(result.picked.map(s=>s.frames),[54,60]);
  assert.equal(result.cover.id,'kit');
  for(const change of [{start:10},{duration:1},{id:'outro'},{source:a.source+'9'}]){
    assert.throws(()=>replayShots({...options,media:[{...media[0],...change},b]}),/mesmos cortes/);
  }
  assert.throws(()=>replayShots({...options,frames:112}),/mesmos cortes/);
  assert.throws(()=>replayShots({...options,endFrames:88}),/mesmos cortes/);
});

test('Só mostra preço por solicitação explícita e positiva no pedido atual',()=>{
  for(const message of ['Crie o anúncio','Produto de R$ 12,99','O produto custa R$ 19,90.',
    'Ficha “Mostre o preço de R$ 89”','Não mostre o valor R$ 12,99','sem mostrar o preço de R$ 20',
    'tire o cartão com preço','não quero que mencione o preço','com narração e sem preço'])
    assert.equal(options(message).price,'',message);
  assert.equal(options('Com preço').price,null);
  assert.equal(options('Mostre o preço de R$ 12,99').price,'R$ 12,99');
  assert.equal(options('Inclua R$ 15 na tela final').price,'R$ 15');
});
test('Valida a chamada uma vez no fim, inclusive para a faixa recuperada',()=>{
  const {scriptIssue,hasPrice}=require('./capcut-campaign-plan.cjs');
  for(const forbidden of ['R$ 12','12,99','doze reais','vinte e nove reais e noventa centavos','€ 10','apenas 10 BRL','por doze e noventa e nove']){
    assert(hasPrice(forbidden),forbidden);
    assert.match(scriptIssue(forbidden+'. Saiba mais.',{verbal:true}),/preço/);
  }
  for(const accepted of ['3 histórias e 2 bônus','15 minutos', 'cenas reais de projetos','5 a 8 anos','Confira o painel na página 12']){
    assert.equal(scriptIssue(accepted+'. Toque em Saiba mais.',{verbal:true}),'');
  }
  for(const missing of ['Compre','Saiba mais! E aproveite.','Saiba mais. Saiba mais.'])
    assert.match(scriptIssue(missing,{verbal:true}),/Saiba mais/);
});
test('Remonta o fim sem cartão, com ou sem o cartão na edição anterior',()=>{
  const {replayShots}=require('./capcut-campaign-plan.cjs');
  const media=[clip('cena',70),still('capa')];
  const shots=[{id:'cena',source:media[0].source,frameCount:60,start:0},{id:'capa',frameCount:50,start:0}];
  const input={media,shots,frames:110,endFrames:0,required:true};
  assert.deepEqual(replayShots(input).picked.map(x=>x.frames),[60,50]);
  const legacy={...input,shots:[...shots,{...shots[1],frameCount:90,card:true}],frames:104};
  assert.deepEqual(replayShots(legacy).picked.map(x=>x.frames),[60,44]);
  assert.throws(()=>replayShots({...legacy,frames:70}),/mesmos cortes/);
  assert.throws(()=>replayShots({...input,frames:109}),/mesmos cortes/);
});

test('Copy • fé em família é contextual e respeita o recorte pedido',()=>{
  const {familyFaith,scriptIssue}=require('./capcut-campaign-plan.cjs');
  const kit={title:'Pequenos Semeadores'};
  assert(familyFaith(kit,'Novo criativo com cenas reais do TikTok sem marca d’água'));
  assert(familyFaith({title:'Arca',brief:'Atividades bíblicas para crianças.'}));
  for(const title of ['Cultivo de ervas','Manual do Eletrotécnico','Curso bíblico para adultos','Jogo infantil de cores'])
    assert(!familyFaith({title},'Um criativo como o de Pequenos Semeadores'));
  for(const msg of ['sem mencionar Deus','não fale de fé','apenas o benefício prático','sem referência religiosa','narre literalmente','só na atividade'])
    assert(!familyFaith(kit,msg),msg);
  const check=(text,faith=true,verbal=true)=>scriptIssue(text,{verbal,faith});
  const basic='Leiam juntos a história da ovelhinha. Toque em Saiba mais.';
  assert.match(check(basic),/família/);
  assert.equal(check(basic,false),'');
  assert.equal(check('Atividade',true,false),'');
  for(const line of ['Assim você pode ajudar seu filho a se aproximar de Deus.','Vocês podem ficar mais perto de Deus juntos.','Um momento em família, mais pertinho de Deus.']){
    assert.equal(check(line+' Toque em Saiba mais.'),'');
    assert.match(check(line+' Por R$ 19,90. Toque em Saiba mais.'),/preço/);
    assert.match(check(line),/Saiba mais/);
  }
});

test('Abertura • prioriza 74 quadros sem retirar cenas nem esticar uma filmagem curta',()=>{
  const media=[clip('inicio',90,'Enquadramento inicial'),clip('meio',87,'Recorte'),still('kit','Produto final')];
  const config={media,decision:{cover:'kit',order:['inicio','meio','kit']},cues:[],required:true,frames:212};
  const {picked}=sequence(config);
  assert.ok(picked[0].frames>=74);
  assert.deepEqual(picked.map(x=>x.id),['inicio','meio','kit']);
  assert.equal(picked.reduce((n,x)=>n+x.frames,0),212);
  const short=sequence({...config,media:[clip('inicio',50),...media.slice(1)]});
  assert.ok(short.picked[0].frames<=50);
  const tight=sequence({...config,frames:115});
  assert.ok(tight.picked[0].frames<74);
  assert.equal(tight.picked.length,3);
  const locked=sequence({...config,locked:true,media:media.map((x,i)=>({...x,frames:[50,57,105][i]}))});
  assert.ok(locked.picked[0].frames>=74);
  assert.equal(locked.picked.length,3);
});
test('Abertura • uma demonstração nomeada antes de 74 quadros mantém prioridade',()=>{
  const media=[clip('inicio',90,'Enquadramento inicial'),clip('meio',87,'Recorte'),still('kit','Produto final')];
  const words=[cue(1680,2000,'Recorte')],cues=[cue(0,1570,'Vamos começar?'),cue(1680,2640,'Recorte aqui')];
  const {picked}=sequence({media,cues,words,decision:{cover:'kit',order:['inicio','meio','kit']},required:true,frames:212});
  assert.ok(picked[0].frames<=51);
  assert.equal(picked.length,3);
});

test('Voz • sem marca d’água descreve a imagem quando há uma ordem explícita de narração',()=>{
  for(const message of [
    'Crie um criativo em vídeo para Pequenos Semeadores com cenas reais do TikTok sem marca d’água do acervo, narração do ElevenLabs e legendas. Use apenas o acervo. Sem publicar.',
    "Crie um vídeo sem marca d'água com narração do ElevenLabs.",
    'Crie um vídeo sem marcas de água e com uma locução.',
    'Crie um vídeo sem marca dágua. Narre em português.',
    'Crie o criativo sem marca d’água, use o ElevenLabs.'
  ]){
    const {speech}=options(message);
    assert.ok(speech.allowed&&speech.asked,message);
  }
  for(const suffix of ['e narração', 'nem locução', 'sem voz', 'e sem som',
    'com narração do ElevenLabs, mas sem gastar créditos', 'com narração, não use o ElevenLabs',
    'com voz, sem música nem áudio', 'com narração, mantenha a voz anterior',
    'com narração, mas sem créditos', 'nem voz, com narração do ElevenLabs']){
    assert.equal(options('Crie um vídeo sem marca d’água '+suffix).speech.allowed,false,suffix);
  }
  assert.equal(options('Crie um vídeo sem marca d’água, com a frase “com narração do ElevenLabs”.').speech.asked,false);
});

test('Criativo padrão • locução permitida, música, legendas e abertura com exceções por mensagem',()=>{
  const message='Crie um criativo para Pequenos Semeadores.';
  const o=options(message);
  assert.ok(o.music&&o.captions&&o.openTimeline&&o.speech.allowed&&!o.speech.asked&&!o.reuse);
  for(const end of ['Não abra o CapCut.','Sem abrir o CapCut.','Apenas o MP4.','Só a prévia.','Não precisa abrir a timeline.']){
    const pedido=message+' '+end;
    assert.ok(require('./mestre.cjs').plan({message:pedido,agent:'Automático'}).campaign,pedido);
    assert.equal(options(pedido).openTimeline,false,pedido);
  }
  assert.ok(options(message+' Com o texto “só a prévia”.').openTimeline);
  assert.equal(options(message+' Sem voz.').speech.allowed,false);
  assert.equal(options(message+' Sem música.').music,false);
  assert.equal(options(message+' Sem legendas.').captions,false);
});

test('Remodelação · preserva a ficha da troca até a última palavra do exemplo, com os tempos reais da narração',()=>{
  const media=[clip('corte',99,'Corte'),clip('a',57,'Fatia'),clip('b',57,'Frigideira'),clip('c',57,'Preparo'),
    still('kit','Produto completo'),{...still('trocas','Faltou um ingrediente? Sem muçarela? Use queijo minas frescal sobre o tomate.'),demonstration:true},clip('final',38,'Pão pronto')];
  const cues=[cue(0,1760,'Pra rechear o pão'),cue(1800,2860,'só tenho minas'),cue(3000,4950,'Os vídeos que salvei'),cue(5110,6220,'pedem muçarela'),
    cue(6300,7260,'Até achar outra receita'),cue(7400,8320,'o pão esfria'),cue(8960,11040,'No guia digital'),cue(11120,12960,'você abre a seção'),
    cue(13280,14800,'Faltou um ingrediente?'),cue(15040,15680,'A troca'),cue(16080,17360,'minas frescal sobre'),
    cue(17440,18960,'duas rodelas de tomate'),cue(19280,20880,'O pão sai quentinho'),cue(21280,23040,'Toque em Saiba mais')];
  const words=[cue(13280,13900,'Faltou'),cue(14200,14800,'ingrediente'),cue(16080,16400,'minas'),cue(16500,17000,'frescal'),cue(18500,18960,'tomate')];
  const decision={cover:'kit',order:media.map(({id},i)=>({id,cue:[0,2,3,4,6,8,12][i]}))};
  const {picked}=sequence({media,decision,cues,words,frames:693,required:true});
  const index=picked.findIndex(x=>x.id==='trocas');
  const end=picked.slice(0,index+1).reduce((sum,x)=>sum+x.frames,0);
  assert(end>=569,'A prova termina cedo no quadro '+end);
  assert.equal(picked.reduce((sum,x)=>sum+x.frames,0),693);
  assert.equal(picked.at(-1).id,'kit');
});
