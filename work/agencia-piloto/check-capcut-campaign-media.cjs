'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {run,probe}=require('./capcut-media-io.cjs');
const {renderShot,renderEnd}=require('./capcut-campaign-media.cjs');

async function folder(t){
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'orbita-campanha-'));
  t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  return dir;
}
async function info(dir,name,frames){
  const {video:v,audio}=await probe({dir},name);
  assert(!audio);
  assert.deepEqual([v.width,v.height,v.codec_name,v.pix_fmt,v.avg_frame_rate,Number(v.nb_frames)],[1080,1920,'h264','yuv420p','30/1',frames]);
  assert(Math.abs(Number(v.duration)-frames/30)<.001);
  if(process.platform==='win32')require('./windows-test-acl.cjs')(path.join(dir,name));
  else assert.equal((await fs.stat(path.join(dir,name))).mode&0o777,0o600);
}
async function sample(dir,name,at=0){
  return run({dir},['-ss',String(at),'-i',name,'-frames:v','1','-vf','scale=108:192','-pix_fmt','rgb24','-f','rawvideo','pipe:1'],{binary:true});
}
function rgb(bytes,x,y){const i=3*(x+y*108);return [...bytes.subarray(i,i+3)]}

test('Criativo • vídeo 24 fps com áudio vira trecho mudo a 30 fps, com área de leitura somente em cover',async t=>{
  const dir=await folder(t);
  await run({dir},['-f','lavfi','-i','color=c=blue:s=192x320:d=0.5:r=24',
    '-f','lavfi','-i','color=c=white:s=192x320:d=1:r=24','-f','lavfi','-i','sine=d=1.5',
    '-filter_complex','[0:v][1:v]concat=n=2:v=1:a=0[v]','-map','[v]','-map','2:a','-c:v','libx264','-c:a','aac','filme.mov']);
  const args={dir,kind:'video',source:path.join(dir,'filme.mov'),frames:22,start:.6};
  await renderShot({...args,output:'corte.mp4',zoom:1.15,x:.52,y:.01});
  await renderShot({...args,output:'limpo.mp4',style:'clean'});
  await info(dir,'corte.mp4',22);await info(dir,'limpo.mp4',22);
  const cover=await sample(dir,'corte.mp4'),clean=await sample(dir,'limpo.mp4');
  assert(rgb(cover,54,23)[0]>225);
  assert(rgb(cover,54,155)[0]<145);
  assert(rgb(clean,54,155)[0]>225);
  await assert.rejects(renderShot({...args,output:'fora.mp4',start:1.45}),/trecho/);
});

test('Criativo • mantém os extremos do mockup, anima a foto e compõe oferta e botão',async t=>{
  const dir=await folder(t);
  await run({dir},['-f','lavfi','-i','color=c=red:s=600x400,drawbox=0:0:70:400:blue:t=fill,drawbox=530:0:70:400:green:t=fill','-frames:v','1','kit.png']);
  const source=path.join(dir,'kit.png');
  const result=await renderShot({dir,kind:'image',source,frames:21,output:'cartao.mp4'});
  assert.equal(result,await fs.realpath(path.join(dir,'cartao.mp4')));
  await info(dir,'cartao.mp4',21);
  const frame=await sample(dir,'cartao.mp4');
  assert(rgb(frame,11,80)[2]>180);
  assert(rgb(frame,96,80)[1]>80);
  assert(rgb(frame,54,80)[0]>175);
  assert(rgb(frame,54,154)[1]>rgb(frame,54,154)[0]);
  assert.notDeepEqual(frame,await sample(dir,'cartao.mp4',.6));
  await renderEnd({dir,source,output:'final.mp4',title:'Pequenos Semeadores',price:'R$ 19,90',cta:'Saiba mais'});
  await info(dir,'final.mp4',90);
  const offer=await sample(dir,'final.mp4',2.94);
  const [r,g]=rgb(offer,20,147);
  assert(g>r&&g<155,'Botão de oferta verde');
  assert(rgb(offer,11,150)[0]>200,'Fundo marfim');
  assert(Array.from({length:64},(_,i)=>rgb(offer,22+i,125)[0]).some(c=>c<100),'Preço visível');
  assert(Array.from({length:50},(_,i)=>rgb(offer,29+i,147)[0]).some(c=>c>170),'Chamada no botão');
  await renderEnd({dir,source,output:'sem-preco.mp4',frames:3});
  await info(dir,'sem-preco.mp4',3);
  await renderShot({dir,source,output:'vertical.mp4',kind:'image',style:'full',frames:17});
  await info(dir,'vertical.mp4',17);
  assert(rgb(await sample(dir,'vertical.mp4'),55,29)[0]>190);
});

test('Criativo • recusa caminhos externos de saída, comandos, substituição, entrada vinculada e cancelamento',async t=>{
  const dir=await folder(t),source=path.join(dir,'anexo.jpg');
  await fs.writeFile(source,'original');
  const args={dir,source,frames:30,output:'saida.mp4',kind:'image'};
  for(const invalid of [{frames:0},{frames:2.5},{start:-1},{style:'inválido'},{output:'../saida.mp4'},
    {source:'https://exemplo.com/kit.png'},{zoom:'1,drawtext'},{x:2},{y:NaN}]){
    await assert.rejects(renderShot({...args,...invalid}),{status:422});
  }
  const signal=AbortSignal.abort();
  await assert.rejects(renderShot({...args,signal}),{name:'AbortError'});
  await fs.symlink(source,path.join(dir,'atalho.jpg'));
  await assert.rejects(renderShot({...args,source:path.join(dir,'atalho.jpg')}),{status:422});
  await fs.writeFile(path.join(dir,'saida.mp4'),'preservar');
  await assert.rejects(renderShot(args),/existe/);
  assert.equal(await fs.readFile(path.join(dir,'saida.mp4'),'utf8'),'preservar');
  assert.deepEqual((await fs.readdir(dir)).sort(),['anexo.jpg','atalho.jpg','saida.mp4']);
});
