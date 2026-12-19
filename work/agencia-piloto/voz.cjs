'use strict';
// Server only. Never forward chat history, quiz responses or credentials in the body.
const MODEL='eleven_v4';
const validID=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(id);
const clean=(s,n)=>typeof s==='string'?s.replace(/[\x00-\x1f<>]/g,' ').trim().slice(0,n):'';
const fold=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
const brazilian=s=>/\b(?:pt[-_ ]br|brasil(?:eir[oa])?|brazil(?:ian)?)\b/.test(fold(s));
const portuguese=s=>/\b(?:pt|portuguese|portugues)\b/.test(fold(s).replaceAll('_','-'));
const fail=(code,message,status=502)=>{throw Object.assign(new Error(message),{code:'ORBITA_VOZ_'+code,status})};

function describe(v){
  const labels={...v.sharing?.labels,...v.labels};
  const name=clean(v.name,100),description=clean(v.description,300);
  const languages=Array.isArray(v.verified_languages)?v.verified_languages:[];
  // verified_languages lists synthesis capabilities, including pt-BR on English voices.
  // Only consult it when the original language, locale and accent are all absent.
  const tag=l=>[l.language,l.locale,l.accent,l.country].join(' ').trim();
  const original=tag(labels);
  let language=clean(labels.language||labels.locale,24);
  if(original){
    if(brazilian(original)||/^br$/i.test(labels.country||''))language='pt-BR';
    else if(portuguese(original))language='pt';
  }else{
    const tags=languages.filter(Boolean).map(tag).filter(Boolean);
    if(brazilian(name)||brazilian(description)||(tags.length&&tags.every(brazilian)))language='pt-BR';
    else if(tags.some(t=>portuguese(t)||brazilian(t)))language='pt';
    else language=clean(languages[0]?.language,24);
  }
  return {id:v.voice_id,name:name||v.voice_id,language,gender:clean(labels.gender,24).toLowerCase(),description};
}
function chooseVoice(voices){
  let best=null,score=0;
  for(const v of voices){
    if(!validID(v?.id))continue;
    const locale=v.language||[v.name,v.description].join(' ');
    const native=brazilian(locale);
    if(!native&&!portuguese(locale))continue;
    const rank=(native?4:1)+Number(/^(male|masculin[oa])$/i.test(v.gender));
    if(rank>score){score=rank;best=v.id}
  }
  return best;
}

function upstreamError(status,detail){
  const code=detail?.code||detail?.status;
  if(status===402||['quota_exceeded','insufficient_credits'].includes(code))
    fail('CREDITS','Confira os créditos e o limite da chave no ElevenLabs.',402);
  if(['model_not_found','model_access_denied','unsupported_model'].includes(code))
    fail('MODEL','O ElevenLabs não liberou o modelo Eleven v4 para esta narração.');
  if(status===404||['voice_not_found','voice_access_denied','invalid_voice_id'].includes(code))
    fail('VOICE','Essa voz não está disponível. Escolha outra voz no ElevenLabs.',400);
  if(['missing_permissions','insufficient_permissions'].includes(code)||status===403)
    fail('PERMISSION','Libere a leitura de vozes e a geração de fala para a chave do ElevenLabs.',400);
  if(status===401)fail('KEY','Confira a chave de API do ElevenLabs.',400);
  if(status===429)fail('BUSY','O ElevenLabs atingiu o limite de solicitações. Aguarde um pouco.',429);
  if(status===400||status===422)fail('INPUT','O ElevenLabs recusou a solicitação. Confira a voz e o texto.',400);
  fail('PROVIDER','O ElevenLabs não respondeu como esperado. Tente mais tarde.');
}

// Use the original alignment so captions keep the user's spelling, even if the
// model verbalized numbers. Ignore whitespace changes at scene boundaries.
function captions(lines,a){
  const {characters:chars,character_start_times_seconds:starts,character_end_times_seconds:ends}=a||{};
  if(![chars,starts,ends].every(Array.isArray)||chars.length!==starts.length||chars.length!==ends.length)return;
  const offsets=[];
  let spoken='';
  const compact=s=>fold(s).replace(/\s/gu,'').replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/[–—]/g,'-');
  for(let i=0;i<chars.length;i++){
    if(typeof chars[i]!=='string'||!Number.isFinite(starts[i])||!Number.isFinite(ends[i])||
       starts[i]<0||ends[i]<starts[i])return;
    const part=compact(chars[i]);
    spoken+=part;
    for(let j=0;j<part.length;j++)offsets.push(i);
  }
  if(!spoken||spoken!==compact(lines.join(' ')))return;
  let pos=0;
  const words=[],times=[];
  for(const line of lines){
    const first=words.length;
    for(const text of line.split(/\s+/u)){
      const start=starts[offsets[pos]];
      pos+=compact(text).length;
      const end=ends[offsets[pos-1]];
      if(!Number.isFinite(start)||!Number.isFinite(end)||start<words.at(-1)?.start||end<start)return;
      words.push({text,start,end});
    }
    const time=first?words[first].start:0;
    if(time<=times.at(-1)||words.at(-1).end<=time)return;
    times.push(time);
  }
  return {times,words};
}

// Public ElevenLabs Voice Library entries. Brazil, standard rate, 25 distinct speakers.
// Keep the public IDs server-side and independent of the account's saved list order.
const meetingCast=[
  ["Mestre", "rXiUq7QfzNI0Jw3sgRfU", "Léo", "male"],
  ["Oráculo", "J7YJHN3HA03m6jg4lzBk", "Rafaella", "female"],
  ["Pesquisa de produto", "5g3C5ja8gVxOPRG2Pszg", "Anderson Chipak", "male"],
  ["Produto e oferta", "RB0OfMIo5EVBC2RGStYV", "Ana Paula", "female"],
  ["Remodelador de Ofertas", "bgG1t53HXkR6uuQLFmSq", "Lucas Silva", "male"],
  ["Marca", "GDzHdQOi6jjf8zaXhCYD", "Raquel", "female"],
  ["Copy", "nttpiX4gdPfWKzBEKOzX", "Pedro", "male"],
  ["Design", "lWq4KDY8znfkV0DrK8Vb", "Yasmin Alves", "female"],
  ["Social Media", "VL8OhSdXRmJ9XnM32bK3", "Stephano", "male"],
  ["Revisão", "BQzELs93jJsUOf5rCb9p", "Vanessa", "female"],
  ["VSL", "2girY9SppslOaRQBI5yi", "Mmak", "male"],
  ["Voz", "l5wTjEH1vxiX3OmxRV3i", "Tatiana", "female"],
  ["Vídeo UGC", "NIm8t0YSWDthMF4YB0n3", "Tiago Oliveira", "male"],
  ["HyperFrames", "qyjMqFFepSvDstfU5WYK", "Emanuelly", "female"],
  ["CapCut", "hQFZP75vnHkN2Fk3qD2y", "Leandro Gallas", "male"],
  ["Quiz", "fhtZMBwha5du5OxuvexO", "Malu", "female"],
  ["Funil", "5HBBPd7ogVLsiy5ng76v", "Bebeto", "male"],
  ["Página de vendas", "mmTLZX6tO1YdiYVoUVN5", "Adriane", "female"],
  ["Temas Shopify", "NayQYDXJkFy28Allzu63", "Dylan Bassan", "male"],
  ["Desenvolvimento", "woJb39z6DzSDNXoKKEnJ", "Sara", "female"],
  ["Desempenho", "mJm5EpIPbgaWD68XVzoI", "Lilson", "male"],
  ["Otimizador", "n2a9VtkZLl8j1FSXHsL7", "Sofia", "female"],
  ["UI/UX Pro Max", "UQnLqme5P9ghFSEEnAXk", "Alex", "male"],
  ["AIOX", "ZExzO7iCJWL0gUN2WYbU", "Juliana Katrein", "female"],
  ["Vórtex", "oCIVbHdsTQyNGkip0byV", "Guilherme W.", "male"]
];
function createClient({key,fetchImpl=globalThis.fetch}={}){
  if(typeof key!=='string'||!/^[!-~]{1,8192}$/.test(key))fail('KEY','Conecte a chave de API do ElevenLabs.',400);
  async function request(route,body,signal,mp3=false){
    const timeout=AbortSignal.timeout(body?.model_id==='eleven_flash_v2_5'?15000:body?180000:20000);
    const control=signal?AbortSignal.any([signal,timeout]):timeout;
    let res,data;
    try{
      control.throwIfAborted();
      res=await fetchImpl('https://api.elevenlabs.io'+route,{
        method:body?'POST':'GET',redirect:'error',signal:control,
        headers:{'xi-api-key':key,accept:mp3?'audio/mpeg':'application/json',...(body&&{'content-type':'application/json'})},
        ...(body&&{body:JSON.stringify(body)})
      });
      try{data=mp3&&res.ok&&!res.headers.get("content-type")?.includes("json")?Buffer.from(await res.arrayBuffer()):await res.json()}catch{control.throwIfAborted()}
      control.throwIfAborted();
    }catch{
      if(signal?.aborted)fail('CANCELLED','Narração interrompida.',499);
      if(timeout.aborted)fail('TIMEOUT','O ElevenLabs demorou para responder. Confira o histórico antes de gerar outra vez.',504);
      fail('NETWORK','Falha na conexão com o ElevenLabs. Confira o histórico antes de gerar outra vez.');
    }
    // No automatic replay of billable POSTs or echoing untrusted API errors.
    if(!res.ok)upstreamError(res.status,data?.detail);
    if(!data)fail('RESPONSE','O ElevenLabs devolveu uma resposta incompleta.');
    return data;
  }

  // A multilingual model being able to speak Portuguese is not a native accent.
  function nativeBR(v){
    const {language='',locale='',country='',accent=''}={...v.sharing?.labels,...v.labels};
    const lang=fold(String(language)).replaceAll('_','-').trim();
    const local=fold(String(locale)).replaceAll('_','-').trim();
    const region=fold(String(country)).trim(), style=fold(String(accent)).trim();
    if(lang&&!/^(pt(-br)?|portuguese|portugues|brazilian portuguese|portugues do brasil)$/.test(lang))return false;
    if(local&&!/^pt(-br)?$/.test(local)||region&&!/^(br|brasil|brazil)$/.test(region))return false;
    if(/europe|portugal|pt[-_ ]pt/.test(style))return false;
    return !!(lang||local||brazilian(style)) && (brazilian([lang,local,style].join(' '))||!!region);
  }
  async function voices(nativeOnly=false){
    const result=new Map(),seen=new Set();
    let token='';
    do{
      const query=new URLSearchParams({page_size:'100',include_total_count:'false'});
      if(token)query.set('next_page_token',token);
      const data=await request('/v2/voices?'+query);
      if(!Array.isArray(data.voices))fail('LIST','Não recebi a lista de vozes do ElevenLabs.');
      for(const v of data.voices){
        if(validID(v?.voice_id)&&(!nativeOnly||nativeBR(v))){
          const info=describe(v);
          if(nativeOnly)info.language='pt-BR';
          result.set(v.voice_id,info);
        }
      }
      if(!data.has_more)break;
      token=data.next_page_token;
      if(typeof token!=='string'||!token||seen.has(token))fail('LIST','O ElevenLabs não concluiu a lista de vozes.');
      seen.add(token);
    }while(token);
    return [...result.values()];
  }

  async function synthesize({lines,voiceId,signal,live=false}={}){
    if(!validID(voiceId))fail('VOICE','Escolha uma voz do ElevenLabs.',400);
    if(!Array.isArray(lines)||!lines.length||Array.from(lines).some(s=>typeof s!=='string'||!/[\p{L}\p{N}]/u.test(s)))
      fail('TEXT','Informe o texto de cada cena para narrar.',400);
    const script=lines.map(s=>s.trim().normalize('NFC').replace(/\s+/gu,' '));
    const text=script.join('\n');
    if([...text].length>100000)fail('TEXT','O Eleven v4 aceita até 100 mil caracteres por narração.',400);
    const data=await request('/v1/text-to-speech/'+voiceId+(live?'/stream?output_format=mp3_44100_128':'/with-timestamps?output_format=mp3_44100_128'),{
      text,model_id:live?'eleven_flash_v2_5':MODEL,language_code:'pt',voice_settings:{stability:0.4,similarity_boost:0.8}
    },signal,live);
    const raw=data.audio_base64;
    const audio=Buffer.isBuffer(data)?data:typeof raw==='string'&&/^[A-Za-z0-9+/]+={0,2}$/.test(raw)&&Buffer.from(raw,'base64');
    if(!audio||audio.length<4||!(audio.toString('ascii',0,3)==='ID3'||audio[0]===255&&(audio[1]&224)===224))
      fail('AUDIO','O ElevenLabs não devolveu um MP3 válido. Confira o histórico antes de gerar outra vez.');
    if(live)return {audio,model:"eleven_flash_v2_5",voiceId};
    const sync=captions(script,data.alignment)||captions(script,data.normalized_alignment);
    if(!sync)fail('TIMING','O áudio veio sem marcações compatíveis. Confira o histórico antes de gerar outra vez.');
    return {audio,...sync,model:MODEL,voiceId};
  }
  async function meetingVoices(){
    const saved=await voices(true);
    // Public library voices are directly usable for speech, without a library write grant.
    // A first use may also surface the same ID in the account's saved catalog.
    const combined=new Map(meetingCast.map(([agent,id,name,gender])=>[id,{agent,id,name,gender,language:'pt-BR'}]));
    for(const v of saved){
      if(combined.has(v.id)||/\b(?:european portuguese|portuguese from portugal|pt[-_]pt|portugu[eê]s (?:de portugal|europeu))\b/i.test(v.name+' '+v.description))continue;
      combined.set(v.id,v);
    }
    return [...combined.values()];
  }
  return {voices,synthesize,meetingVoices};
}
module.exports={createClient,chooseVoice,MODEL};
