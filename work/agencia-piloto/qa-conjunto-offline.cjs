'use strict';
// node qa-conjunto-offline.cjs <folder containing Quiz.html, VSL.html and Funil.html> [banner file]
const path=require('node:path'), fs=require('node:fs'), os=require('node:os');
const {isDeepStrictEqual:equal}=require('node:util'), {pathToFileURL}=require('node:url');
const {chromium}=require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const executablePath=path.join(os.homedir(),'Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell');
const folder=process.argv[2];
const check=(condition,detail)=>{if(!condition)throw Object.assign(new Error('QA'),{detail})};
function read(file,key){
  const html=fs.readFileSync(path.resolve(folder,file+'.html'),'utf8');
  const prefix='const '+key+'=',from=html.indexOf(prefix),to=html.indexOf(';document.title='+key+'.title;',from);
  check(from!==-1&&to!==-1,'Formato inesperado em '+file);
  return JSON.parse(html.slice(from+prefix.length,to));
}
async function open(browser,file){
  const page=await browser.newPage({offline:true,viewport:{width:375,height:812},reducedMotion:'reduce'});
  page.setDefaultTimeout(4500);
  const report={errors:0,external:0};
  page.on('pageerror',()=>report.errors++);
  page.on('request',req=>{if(/^https?:/.test(req.url()))report.external++});
  await page.goto(pathToFileURL(path.resolve(folder,file+'.html')).href);
  await page.locator('meta[http-equiv="Content-Security-Policy"]').waitFor({state:'attached'});
  const fits=async()=>check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),file+' extrapola a largura de tela');
  await fits();
  return {page,fits,close:async()=>{
    await page.setViewportSize({width:1280,height:920});await fits();
    await page.close();check(!report.errors&&!report.external,file+' com erro de script ou tentativa de conexão');
  }};
}
async function paths(browser,quiz,video){
  const q=await open(browser,'Quiz'),v=await open(browser,'VSL');
  const photo=async()=>{
    if(!video.photos.length)return;
    check(await v.page.locator('.v-photo').evaluate(async img=>{
      await img.decode();
      return img.naturalWidth>0&&img.src.startsWith('data:image/')&&
        (img.naturalWidth<=img.naturalHeight||getComputedStyle(img).objectFit==='contain');
    }),'Foto ausente ou cortada na VSL');
  };
  await q.page.locator('.q-next').click();
  const scripts=new Set();
  for(const [i,profile] of quiz.profiles.entries()){
    await photo();
    await v.page.locator('.v-name').fill('Bia');
    await v.page.locator('.v-start').click();
    for(const [j,question] of quiz.questions.entries()){
      const choice=question.keys.indexOf(i+1);
      check(choice>=0,'Perfil inacessível');
      for(const [tab,prefix] of [[q,'.q-'],[v,'.v-']]){
        const get=s=>tab.page.locator(prefix+s);
        check(await get('title').textContent()===question.text,'Pergunta divergente');
        check(await get('next').isDisabled(),'Avanço sem resposta');
        const option=get('option').nth(choice);await option.click();
        if(i===0&&j===1){
          await get('back').click();await get('next').click();
          check(await option.getAttribute('aria-pressed')==='true','Escolha perdida ao voltar');
        }
        await tab.fits();await get('next').click();
      }
    }
    await q.page.locator('.q-review summary').click();
    check(await q.page.locator('.q-item').count()===quiz.questions.length,'Resumo de escolhas incompleto');
    await v.page.locator('.v-play').click();await v.page.locator('.v-play').click();
    const lines=[];
    for(const line of [video.vsl.opening,...video.vsl.paths[i]]){
      const caption=await v.page.locator('.v-caption').textContent();
      check(caption===line.replace(/\{\{?nome\}?\}/gi,'Bia'),'Legenda de outro perfil');
      lines.push(caption);await photo();await v.fits();await v.page.locator('.v-forward').click();
    }
    scripts.add(lines.slice(1).join(' '));
    await photo();await q.fits();await v.fits();
    check(await q.page.locator('.q-title').textContent()===profile.name&&await v.page.locator('.v-title').textContent()===profile.name,'Perfis divergentes ao responder');
    await q.page.locator('.q-next').click();await v.page.locator('.v-restart').click();
  }
  check(scripts.size===quiz.profiles.length,'Roteiros repetidos');
  await q.close();await v.close();
  console.log('Quiz e VSL compatíveis. Perguntas',quiz.questions.length,'perfis e roteiros percorridos',scripts.size,'imagens incorporadas',video.photos.length);
}
async function funnel(browser,data){
  const tab=await open(browser,'Funil'),get=s=>tab.page.locator('.fn-'+s);
  check(await get('node').count()===data.steps.length,'Etapas ausentes');
  let choices=0;
  for(const [i,step] of data.steps.entries()){
    await get('node').nth(i).click();await tab.fits();
    check(await get('name').textContent()===step.name&&await get('metric').textContent()===step.metric,'Etapa incorreta');
    if(!step.yes&&!step.no){await get('restart').click();continue}
    for(const key of ['yes','no']){
      await get(key).click();choices++;
      const dest=step[key]?data.steps[step[key]-1].name:'Percurso encerrado';
      check(await get('name').textContent()===dest,'Destino incorreto');
      await get('back').click();check(await get('name').textContent()===step.name,'Histórico do funil divergente');
    }
  }
  await get('reset').click();
  await get('sim summary').click();
  const getValues=async()=>[await get('ticket').textContent(),await get('margin').textContent()];
  const orig=await getValues();
  await get('base .fn-price').fill('250');await get('base .fn-cost').fill('110');
  const extra=data.economics.extras.length;
  for(let i=0;i<extra;i++)for(const [field,value] of [['price','80'],['cost','30'],['rate',i?'0':'25']])await get('extra .fn-'+field).nth(i).fill(value);
  check(equal((await getValues()).map(n=>n.replace(/^R\$\s*/,'')),extra?['270,00','152,50']:['250,00','140,00']),'Simulação divergente');
  await get('restore').click();check(equal(orig,await getValues()),'Simulação inicial não restaurada');
  await tab.fits();await tab.close();
  console.log('Funil navegável. Etapas',data.steps.length,'decisões verificadas',choices,'simulação e restauração OK');
}
async function main(){
  const quiz=read('Quiz','quiz'),video=read('VSL','q'),data=read('Funil','funnel');
  require('./quiz.cjs').validate(quiz,{mode:'perfil'});
  require('./vsl.cjs').validate(video,{keep:quiz});
  require('./funil.cjs').validate(data);
  for(const field of ['questions','profiles'])check(equal(quiz[field],video[field]),'Quiz e VSL discordam em '+field);
  if(process.argv[3]){
    const banner=fs.readFileSync(process.argv[3]);
    check(video.photos.some(src=>Buffer.from(src.split(',')[1],'base64').equals(banner)),'Banner original ausente da VSL');
    console.log('Banner incorporado idêntico ao arquivo fornecido.');
  }
  const browser=await chromium.launch({headless:true,executablePath});
  try{await paths(browser,quiz,video);await funnel(browser,data)}finally{await browser.close()}
}
module.exports={open,read,funnel};
if(require.main===module)main().catch(e=>{console.error(e.detail||e.code||e.name,'em',e.stack?.match(/qa-conjunto-offline\.cjs:(\d+)/)?.[1]);process.exitCode=1});
