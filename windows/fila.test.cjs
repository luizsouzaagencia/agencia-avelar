const {test}=require('node:test'),assert=require('node:assert/strict'),{previous}=require('./fila.cjs')
test('Conversas independentes, ordem local e recurso compartilhado',()=>{
 const a={run:{chat:'a'},shared:true},b={run:{chat:'b'}}
 assert.equal(previous([a],'b',false),undefined)
 assert.equal(previous([a,b],'a',false),a)
 assert.equal(previous([a,b],'c',true),a)
 assert.equal(previous([a,b],'b',false),b)
})
