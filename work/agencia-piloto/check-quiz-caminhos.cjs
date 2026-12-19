'use strict';
// Optional private QA. The stored fixture and export are never included in a deployment.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const executablePath=path.join(os.homedir(),'Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell');
async function check(){
  const file=path.resolve(__dirname,'../../../04 Entregas/Quizzes e funis/Quiz-Master/quiz.html');
  const fixture=path.resolve(__dirname,'../quiz-master-real.json');
  const q=fs.existsSync(fixture)?JSON.parse(fs.readFileSync(fixture)).quiz:
    JSON.parse(fs.readFileSync(file,'utf8').match(/const quiz=(\{.*?\});document\.title=/s)[1]);
  assert.equal(q.questions.length,7);
  assert.equal(q.profiles.length,3);
  assert.ok([...q.questions,...q.branches].every(row=>row.options.length===3));
  const b=await chromium.launch({headless:true,executablePath});
  try{
    const page=await b.newPage({offline:true,reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(pathToFileURL(file).href);
    const totals=await page.evaluate(q=>{
      // Geometry is checked separately by check-quiz-master-ui. Suppress layout overhead here.
      const root=document.querySelector('.orb-quiz');
      root.style.display='none';
      const next=()=>root.querySelector('.q-next').click(),expect=(a,b)=>{if(a!==b)throw Error('Divergência no percurso '+id+' · '+a+' / '+b)};
      const text=sel=>root.querySelector(sel).textContent;
      const count=[0,0,0];
      let id=0;
      const rank=arr=>[...new Set(arr)].sort((a,b)=>arr.filter(x=>x===b).length-arr.filter(x=>x===a).length)[0]-1;
      next();
      for(id=0;id<3**7;id++){
        const votes=[];
        for(let k=0;k<7;k++){
          const i=Math.floor(id/3**k)%3;
          const row=k===1&&votes[0]>1?q.branches[votes[0]-2]:q.questions[k];
          expect(text('h3'),row.text);
          votes.push(row.keys[i]);
          root.querySelectorAll('.q-option')[i].click();
          next();
          if(k===2){expect(text('h3'),q.insights[rank(votes)]);next()}
        }
        const j=rank(votes);
        count[j]++;
        expect(text('h3'),q.profiles[j].name);
        next();
        expect(text('.qm-usage div'),q.applications[j]);
        expect(text('.q-price').replace(/\s/g,''),'R$39,90');
        expect(root.querySelector('a,form'),null);
        root.querySelector('.q-restart').click();
      }
      return count;
    },q);
    assert.deepEqual(totals,[729,729,729]);
    assert.deepEqual(errors,[]);
    console.log('2.187 combinações no HTML exportado. Dica, perfil, uso, preço e ausência de checkout conferidos.',totals);
  }finally{await b.close()}
}
check().catch(e=>{console.error(e.message);process.exitCode=1});
