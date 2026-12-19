const {test}=require('node:test'),assert=require('node:assert/strict')
const mestre=require('../work/agencia-piloto/mestre.cjs')
test('Discussão com Produto, Copy e Design preserva três pareceres sem produzir imagem',()=>{
const plan=mestre.plan({agent:'Automático',message:'Reúna Produto, Copy e Design para discutir uma nova oferta de organização financeira e me apresente a melhor proposta.'})
assert.deepEqual(plan.tasks.map(t=>t.agent),['Produto e oferta','Copy','Design'])
assert.ok(plan.discussion&&plan.tasks.every(t=>!t.generateImage&&!t.search))
})
