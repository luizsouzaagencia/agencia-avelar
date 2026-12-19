const {createDesk}=require('./mesa.cjs'),{createBridge}=require('./codex-bridge.cjs'),fs=require('node:fs'),assert=require('node:assert/strict');
const directory=fs.mkdtempSync(require('node:os').tmpdir()+'/orbita-desk-');
const owner=crypto.randomUUID(),chat=crypto.randomUUID();
(async()=>{
 let desk=createDesk({directory,createBridge});
 try{
 const status=await desk.handle(owner,'status');console.log(status.ready,status.message,status.models.slice(0,3));if(!status.ready)throw Error('offline');
 const {id:model,efforts}=status.models.find(x=>x.id==='gpt-6.2-astra')||status.models[0];
 const effort=efforts.includes('ultra')?'ultra':efforts.at(-1);
 const prompts=process.argv.slice(2);
 for(const message of prompts){
 const id=crypto.randomUUID();
 await desk.handle(owner,'send',{id,chat,model,effort,message});
 let r;
 do{await new Promise(done=>setTimeout(done,450));r=await desk.handle(owner,'run',{id})}while(r.state==='running');
 console.log(r.state,r.error,r.tasks.map(t=>[t.agent,t.text?.slice(0,185),t.images?.length,t.calendar?.posts.length]),r.events.map(e=>e.label));
 assert.equal(r.state,'done');
 for(const t of r.tasks)for(const id of t.images)fs.writeFileSync('../ensaio-arte.png',Buffer.from((await desk.handle(owner,'image',{id})).src.split(',')[1],'base64'));
 await desk.close();desk=createDesk({directory,createBridge});
 }
 }finally{await desk.close();fs.rmSync(directory,{force:true,recursive:true})}
})().catch(e=>{console.error(e);process.exitCode=1})
