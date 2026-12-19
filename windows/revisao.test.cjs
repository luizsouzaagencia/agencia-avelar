const {test}=require('node:test'),assert=require('node:assert/strict')
const path=require('node:path'),fs=require('node:fs')
test('Revisão preserva um preço único sem exigir desconto fictício',()=>{
 const source=fs.readFileSync(path.join(__dirname,'../work/agencia-piloto/revisao-visual.cjs'),'utf8')
 assert.match(source,/ausência de preço anterior ou desconto é correta/)
 assert.match(source,/Não invente um valor/)
})
