const {test}=require('node:test');
const assert=require('node:assert/strict');
const {agents,instructions}=require('./mestre.cjs');
const {practice}=require('./quality18.cjs');
for(const agent of agents)test(agent,()=>{
 const rule=practice(agent);
 assert.ok(rule);
 const prompt=instructions({task:{agent,command:'Prepare uma proposta'},context:{},history:[],previousResults:[]});
 assert.equal(prompt.split(rule).length,2);
});
