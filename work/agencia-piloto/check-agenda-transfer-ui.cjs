'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const local=path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const {chromium}=require(fs.existsSync(local)?local:'playwright');
test('Agenda · arquivo da web vira rascunho local, sem dados internos ou envio automático', async t=>{
  const shell=path.join(os.homedir(),'Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell');
  const browser=await chromium.launch({headless:true,...(fs.existsSync(shell)?{executablePath:shell}:{})});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:390,height:840}});
  await page.route('**/*',route=>route.abort());
  page.setDefaultTimeout(2500);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.setContent('<main id="mesa-codex"><section id="panel"></section><output></output></main>');
  await page.addScriptTag({path:path.join(__dirname,'agenda.js')});
  await page.addStyleTag({path:path.join(__dirname,'agenda.css')});
  const draft={days:1,perDay:1,channels:['instagram'],recurring:false,posts:[{day:1,time:'17:42',title:'Dia 1',channels:{instagram:'Ação de teste'}}]};
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-agenda-ui-'));
  const owner=require('node:crypto').randomUUID();
  const connections=require('./conexoes.cjs'),create=connections.createConnections;
  t.mock.method(connections,'createConnections',dir=>create(dir,{},()=>assert.fail('Sem rede')));
  const desk=require('./mesa.cjs').createDesk({directory,schedulerOptions:{intervalMs:0,meta:{}},
    createBridge:()=>({status:async()=>({ready:true,models:[{id:'fixture',efforts:['high']}]}),close(){}})});
  t.after(async()=>{await desk.close();fs.rmSync(directory,{recursive:true,force:true})});
  await page.exposeFunction('importDraft',data=>desk.handle(owner,'importCalendar',data,'local'));
  await page.evaluate(async draft=>{
    window.OrbitaWeb={};window.calls=[];
    const cal=structuredClone(draft);
    cal.id='privado';cal.posts[0].channels.other='privado';cal.posts[0].media='privado';cal.version=12;
    const panel=document.querySelector('section');
    window.launch=()=>OrbitaAgenda({panel,settings:{calendars:[{id:'privado',at:1,count:1}]},
      modal:(_,body)=>panel.innerHTML=body,btn:(k,l,c,e)=>'<button type="button" data-act="'+k+'" '+e+'>'+l+'</button>',
      icon:()=>'',opts:()=>'<option value="1">1</option>',esc:String,fail:e=>document.querySelector('output').textContent=e.message,
      api:async(op,data)=>{
        calls.push(op);
        if(op==='planned')return {items:[],destinations:{instagram:'Teste'}};
        if(op==='run')return {id:'privado',tasks:[{calendar:cal}]};
        if(op==='importCalendar'){window.got=data;return importDraft(data)}
        throw Error(op);
      }});
    await launch();
  },draft);
  const action=k=>page.locator('[data-act="ag-'+k+'"]');
  assert.equal(await action('connect').count(),0);
  assert.equal(await action('import').count(),0);
  await action('draft').click();
  await action('export').waitFor();
  assert.equal(await action('schedule').count(),0);
  const [download]=await Promise.all([page.waitForEvent('download'),action('export').click()]);
  const buffer=fs.readFileSync(await download.path());
  assert.deepEqual(JSON.parse(buffer),draft);
  await page.evaluate(()=>{delete window.OrbitaWeb;return launch()});
  await action('import').click();
  const file=page.locator('input[type=file]');
  const load=async buffer=>{
    await file.setInputFiles({name:'agenda.json',mimeType:'application/json',buffer});
    await action('read').click();
  };
  await load(Buffer.from('{'));
  await page.getByText(/Não consegui ler/).waitFor();
  await load(Buffer.alloc(1048577));
  await page.getByText(/até 1 MB/).waitFor();
  await load(buffer);
  await action('schedule').waitFor();
  assert.deepEqual(await page.evaluate(()=>got),{calendar:draft});
  assert.equal(await page.locator('textarea').inputValue(),draft.posts[0].channels.instagram);
  assert.deepEqual(await page.evaluate(()=>calls),['planned','run','planned','importCalendar']);
  assert.equal((await desk.handle(owner,'calendars',{},'local')).calendars.length,1);
  assert.equal((await desk.handle(owner,'planned',{},'local')).items.length,0);
  assert.deepEqual(errors,[]);
});
