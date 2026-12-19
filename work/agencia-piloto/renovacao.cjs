'use strict';
// A new, isolated Social Media conversation per cycle. Its only inputs are
// approved public copy and the most recent week's texts, never chat history,
// private notes, credentials, drafts, customer data or media URLs.
const mestre=require('./mestre.cjs');

function publicPosts(posts,channels) {
  return posts.map(p=>({title:p.title,...Object.fromEntries(channels.map(c=>[c,p.channels[c]]))}));
}
function signature(text){
  return text.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'');
}
// Recurring copy is not shown for review before publishing. Block obvious
// contacts, links and time-sensitive commercial claims even if the model
// ignored its brief. Formatting and invisible characters are not a loophole.
function unsuitable(value){
  const text=value.normalize('NFKD').toLowerCase().replace(/[\p{M}\p{Cf}]/gu,'');
  return /(?:https?:|www\.|@[\p{L}\p{N}_.]|(?:[\p{L}\p{N}-]+\.)+(?:com|net|org|br|io|me|co|store|shop|link|app|site|online|ly|gg|xyz|dev|ai|info|biz)\b)/u.test(text)||
    /(?:\+?\d[\s().-]*){8,}|\b(?:whats\s?app|telefone|telefones|ligue)\b/.test(text)||
    /[$€£]|\d\s*%|\b\d+(?:[.,]\d+)?\s*(?:real|reais|centavos?|por cento|x sem juros)\b/.test(text)||
    /\b(?:cupons?|cupom|descontos?|promoc(?:ao|oes)|frete gratis|frete gratuito|oferta relampago|ultimas (?:unidades|pecas)|em estoque|ate esgotar|so hoje)\b/.test(text)||
    /\b(?:0?[1-9]|[12]\d|3[01])(?:[/-](?:0[1-9]|1[012])(?:[/-]\d{2,4})?|\s+de\s+(?:janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro))\b/.test(text);
}
function regenerate({getRun,bridgeFor}){
  return async ({owner,run,cycle,calendar,channels,signal,previousPosts})=>{
    const original=getRun(owner,run);
    const {model,effort}=original;
    const spec={days:7,perDay:calendar.perDay,channels};
    const approved=publicPosts(calendar.posts,channels);
    const prior=previousPosts?.length?previousPosts:calendar.posts;
    const previous=publicPosts(prior,channels);
    const command='Escreva as legendas da semana '+(cycle+1)+' para publicação automática. '+
      'Use como referência as pautas aprovadas, na mesma ordem. Mantenha o assunto, o produto e o tom de cada posição para combinar com sua foto. '+
      'Varie o gancho e a abordagem em cada legenda. Não repita textos aprovados nem os da semana anterior. '+
      'Nada de preços, promoções, datas, promessas, estoque, links, contatos, menções ou instruções de produção. Use linguagem editorial natural e concisa, pronta para o público.';
    const prompt=mestre.instructions({task:{agent:'Social Media',command,schedule:spec},
      context:{aprovadas:approved},history:[],previousResults:cycle>1?[{semanaAnterior:previous}]:[]});
    signal.throwIfAborted();
    const result=await bridgeFor(owner).run({model,effort,prompt,signal,onEvent:()=>{},search:false,generateImage:false});
    signal.throwIfAborted();
    if(result.model!==model||result.effort!==effort)throw Error('Modelo da rotina indisponível.');
    let raw;
    try{raw=JSON.parse(result.text.trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,''))}catch{}
    const generated=mestre.calendar(raw,spec,prior);
    if(!generated)throw Error('Semana incompleta ou com legendas repetidas.');
    const used=new Map(channels.map(c=>[c,new Set([...approved,...previous].map(p=>signature(p[c])))]));
    return generated.posts.map(({title,channels:values},i)=>{
      for(const c of channels){
        const key=signature(values[c]);
        if(!key||used.get(c).has(key)||unsuitable(values[c]))
          throw Error('Legenda não corresponde à rotina aprovada.');
        used.get(c).add(key);
      }
      const {day,time}=calendar.posts[i];
      return {title,day,time,channels:values};
    });
  };
}
module.exports={regenerate,signature};
