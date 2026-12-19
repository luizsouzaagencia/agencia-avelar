const {chromium}=require('playwright'),fs=require('fs')
;(async()=>{
const b=await chromium.launch({channel:'chrome'});try{
const p=await b.newPage({viewport:{width:340,height:162},deviceScaleFactor:2})
const css=['style','finish','atelier'].map(x=>fs.readFileSync('work/agencia-piloto/'+x+'.css','utf8')).join('\n')
await p.setContent('<style>'+css+' body{display:block!important}#app-header{position:static!important;display:flex!important;height:81px!important;padding:0 36px!important;background:var(--page)!important}</style>'+['light','dark'].map(theme=>'<div data-theme="'+theme+'"><header id="app-header"><button class="wordmark">'+require('../config/marca.json').nome+'</button></header></div>').join(''))
await p.screenshot({path:'outputs/previa.png'})
}finally{await b.close()}})()
