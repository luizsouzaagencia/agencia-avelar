'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('playwright');
let browser;
test.before(async()=>{browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});});
test.after(()=>browser?.close());

async function fixture(t) {
  const page=await browser.newPage();
  t.after(()=>page.close());
  await page.route(/^https?:/,route=>route.abort());
  await page.setContent('<main></main>');
  await page.addScriptTag({path:path.resolve(__dirname,'../agencia-piloto/image-delivery.js')});
  await page.evaluate(()=>{
    window.photos=new Map();
    window.assets={find:async id=>photos.get(id),store:async files=>{for(const file of files)photos.set(file.id,file);}};
    window.art={title:'Campanha',direction:'Luz de janela para o tecido, enquadramento médio.',size:'auto',model:'direção',reasoningEffort:'max'};
    window.ok={status:'ready',observations:'Luz lateral no ombro e textura presente no casaco.',adjustments:[],model:'revisor'};
    window.makePhoto=(id,size=10)=>{
      const c=document.createElement('canvas');c.width=size;c.height=size;
      const ctx=c.getContext('2d');const pixels=ctx.createImageData(size,size);
      let state=id.charCodeAt(0) || 123;
      for(let n=0;n<pixels.data.length;n+=4){
        state=(Math.imul(1664525,state)+1013904223)>>>0;
        pixels.data[n]=state>>>24; pixels.data[n+1]=state>>>16; pixels.data[n+2]=state>>>8; pixels.data[n+3]=255;
      }
      ctx.putImageData(pixels,0,0);
      const file={id,name:id+'.webp',type:'image',src:c.toDataURL('image/webp',.97)};
      photos.set(id,file);
      return file;
    };
  });
  return page;
}

test('comparação de campanha se mantém na retomada, mesmo com seleção alterada e imagem original distinta',async t=>{
  const page=await fixture(t);
  const counts=await page.evaluate(async()=>{
    const campaign=makePhoto('campanha'),original=makePhoto('original'),result=makePhoto('resultado');
    const controller=new AbortController(),calls=[];
    const tracking={direct:0,image:0};
    const options={prompt:'Conserve o casaco da campanha, em um novo ângulo.',operationId:'campanha',attachments:[campaign],
      source:{kind:'image',generatedImageId:original.id},reviewReference:campaign,assets,onTasks:()=>{},
      direct:async()=>{tracking.direct++;return art;},generate:async()=>{tracking.image++;return {src:result.src,model:'imagem'};},
      review:async({image,originalImage,campaignReferenceImage,signal})=>{
        calls.push(image===result.src && originalImage===original.src && campaignReferenceImage===campaign.src);
        if(calls.length===1){controller.abort();signal.throwIfAborted();}
        return ok;
      }};
    let aborted;
    try {await OrbitaImages.generate({...options,signal:controller.signal});}
    catch(error){aborted=error.name;}
    const checkpoint=photos.get('arte-campanha');
    const updated=await OrbitaImages.generate({...options,attachments:[],reviewReference:makePhoto('diferente'),
      source:{kind:'image',generatedImageId:'inexistente'},signal:new AbortController().signal});
    const again=await OrbitaImages.generate({...options,signal:new AbortController().signal});
    return {aborted,calls,...tracking,persistedPixels:checkpoint.src===result.src,persistedReference:checkpoint.campaignReference.id,
      effort:updated.artDirection.reasoningEffort,status:again.visualReview.status};
  });
  assert.deepEqual(counts,{aborted:'AbortError',calls:[true,true],direct:1,image:1,persistedPixels:true,
    persistedReference:'campanha',effort:'max',status:'ready'});
});

test('referência implícita só na criação e ausência de asset fixado não produz aprovação sem comparação',async t=>{
  const page=await fixture(t);
  const result=await page.evaluate(async()=>{
    const photo=makePhoto('tecido'),output=makePhoto('saída');
    let comparisons=[],reviews=0;
    const options={prompt:'Fotografia de campanha.',assets,attachments:[photo],onTasks:()=>{},
      signal:new AbortController().signal,direct:async()=>({...art,reasoningEffort:'low'}),generate:async()=>({src:output.src,model:'imagem'}),
      review:async({campaignReferenceImage,originalImage})=>{reviews++;comparisons.push([campaignReferenceImage===photo.src,originalImage===output.src]);return ok;}};
    const newPhoto=await OrbitaImages.generate({...options,operationId:'nova'});
    await OrbitaImages.generate({...options,source:{kind:'image',generatedImageId:'arte-nova'},operationId:'editada'});
    let saved=photos.get('arte-nova');
    const proposal={...saved.proposal};delete proposal.visualReview;
    photos.set(saved.id,{...saved,proposal});
    photos.delete(photo.id);
    const unavailable=await OrbitaImages.generate({...options,operationId:'nova',attachments:[],
      generate:()=>{throw Error('Não regenerar a imagem.');}});
    return {comparisons,reviews,effort:newPhoto.artDirection.reasoningEffort ?? null,unavailable:unavailable.visualReview.status,
      task:photos.get(saved.id).tasks.at(-1).state,retained:photos.get(saved.id).src===output.src};
  });
  assert.deepEqual(result,{comparisons:[[true,false],[false,true]],reviews:2,effort:null,unavailable:'unavailable',task:'failed',retained:true});
});

test('mantém a referência individual em alta resolução e controla o total UTF-8 nas três etapas',async t=>{
  const page=await fixture(t);
  const stats=await page.evaluate(async()=>{
    const photosIn=Array.from({length:6},(_,i)=>makePhoto(String.fromCharCode(65+i),1120));
    const made=makePhoto('Z',1240);
    const instruction='Luz de campanha 😀. '.repeat(1200);
    const direction='Estude a trama com luz suave 模型. '.repeat(875);
    const sizes=[], refs=[], roles=[];
    function measure(body){const {signal,...net}=body;return new Blob([JSON.stringify(net)]).size;}
    async function generateWith(files,id){
      return OrbitaImages.generate({prompt:instruction,operationId:id,assets,attachments:files,
        onTasks:()=>{},signal:new AbortController().signal,brand:{name:'Estúdio',tone:'綿'.repeat(600)},
        ...(id==='varias' ? {source:{kind:'image',generatedImageId:photosIn[0].id},reviewReference:photosIn[1]} : {}),
        direct:async body=>{sizes.push(measure(body));refs.push(body.referenceImages);return {...art,direction};},
        generate:async body=>{sizes.push(measure(body));return {src:made.src,model:'imagem'};},
        review:async body=>{sizes.push(measure(body));const all=[body.image,body.campaignReferenceImage,...(body.originalImage?[body.originalImage]:[])];
          for(const src of all){const img=new Image();img.src=src;await img.decode();}
          roles.push(all.length);return ok;}});
    }
    const savedSingle=await generateWith(photosIn.slice(0,1),'unica');
    const savedMulti=await generateWith(photosIn.slice(1),'varias');
    return {sizes,roles,highResolution:photosIn[0].src.length>600000 && refs[0][0]===photosIn[0].src,
      actual:refs[1].length,before:photosIn.reduce((v,f)=>v+f.src.length,0),
      statuses:[savedSingle.visualReview.status,savedMulti.visualReview.status]};
  });
  assert.ok(stats.before>4_400_000);
  assert.ok(stats.highResolution);
  assert.equal(stats.actual,6);
  assert.deepEqual(stats.roles,[2,3]);
  assert.deepEqual(stats.statuses,['ready','ready']);
  assert.ok(stats.sizes.length===6 && stats.sizes.every(bytes=>bytes<=4_400_000),JSON.stringify(stats.sizes));
});
