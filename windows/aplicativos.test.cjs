const {test}=require('node:test'),assert=require('node:assert/strict')
const apps=require('../work/agencia-piloto/mac-apps.cjs')
test('Windows confirma o plano antes de consultar a máquina',{skip:process.platform!=='win32'},async()=>{
 let calls=0
 const control=apps.createApps({verify(){calls++}})
 assert.match(await control.execute({type:'system',info:'version'}),/Windows/)
 assert.ok(calls>0)
 await assert.rejects(control.execute({type:'app',name:'cmd.exe'}))
 await assert.rejects(control.execute({type:'system',info:'memory',args:['extra']}))
 await assert.rejects(control.execute({type:'web',url:'file:///C:/Windows/'}))
})
