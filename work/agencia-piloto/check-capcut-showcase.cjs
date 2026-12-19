'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {showcasePlan,backdrops,capacity}=require('./capcut-campaign-plan.cjs');

const ids=['a','b','c','colecao','ficha','calculo','catalogo'];
const media=[...ids.map(id=>({id,kind:'image'})),
  ...[98,37,58,47,22,85,25,56,51,47,61,54,43,88,92,84,82].map((n,i)=>({id:'v'+i,kind:'video',duration:n/30}))];
const showcase={cover:'colecao',detail:'ficha',opening:'v0',result:'v12',examples:ids.slice(0,3),extras:ids.slice(5),
  anchors:Object.fromEntries(ids.map(id=>[id,[id]]))};
const k={showcase,media};
for(let seconds=29;seconds<=48;seconds++){
  test('Demonstração narrada com '+seconds+' segundos e fundo em movimento',()=>{
    const words=['a','b','c','Coleção,','ficha','cálculo','catálogo','Toque'].map((text,i)=>({
      text,startUs:Math.round([.15,.214,.26,.43,.51,.74,.82,.95][i]*seconds*1e6)
    }));
    const offset=seconds%media.length;
    const order=[...media.slice(offset),...media.slice(0,offset)];
    const {picked}=showcasePlan(k,{order},words,seconds*30);
    backdrops(picked,media,showcase);
    assert.equal(picked[0].id,showcase.opening);
    assert.deepEqual(picked.filter(x=>x.kind==='image').map(x=>x.id),[...ids,showcase.cover]);
    assert.equal(picked.filter(x=>x.arrow).length,1);
    assert.equal(picked.at(-1).backdrop.id,showcase.result);
    assert.ok(picked.length<=19);
    assert.ok(picked.every(x=>x.frames>=14&&x.frames<=capacity(x)&&(x.kind==='video'||x.backdrop.kind==='video')));
    assert.equal(picked.reduce((sum,x)=>sum+x.frames,0),seconds*30);
    const firstCover=picked.slice(0,picked.findIndex(x=>x.id===showcase.cover)).reduce((sum,x)=>sum+x.frames,0);
    assert.ok(Math.abs(firstCover-words[3].startUs*30/1e6)<=7);
  });
}
test('Sem cenas suficientes, recusar em vez de congelar',()=>{
  assert.throws(()=>showcasePlan(k,{},[],300*30),/não cabe/);
});
test('As fileiras do exemplo permanecem visíveis até o primeiro bônus',()=>{
  const words=['a','b','c','colecao','ficha','a','calculo','catalogo','toque'].map((text,i)=>({
    text,startUs:[6.48,10.24,13.12,16.68,19.2,19.72,27.6,31.52,38.88][i]*1e6
  }));
  const {picked}=showcasePlan(k,{order:media},words,1218);
  const first=picked.findIndex(x=>x.id==='ficha');
  assert.deepEqual(picked.slice(first,first+4).map(x=>x.id),['ficha','a','calculo','catalogo']);
  assert.equal(picked.slice(0,first+2).reduce((n,x)=>n+x.frames,0),828);
});
