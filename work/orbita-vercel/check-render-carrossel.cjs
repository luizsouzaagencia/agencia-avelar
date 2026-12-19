'use strict';
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
let chromium;
try {({chromium} = require('playwright'));}
catch {({chromium} = require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')));}

async function run() {
  const modes = ['full-photo','photo-detail','side-photo'];
  const draft = {id:'pratos',kind:'instagram',title:'Carrossel da coleção',heading:'Mesa de domingo',
    copy:'Cerâmica feita para a mesa de todos os dias.',cta:'Conheça a coleção',target:'Instagram',version:2,
    approvedAt:Date.now(),brand:{name:'Barro Vivo',color:'#8b5939'},design:{layout:'compacto',position:'centro'},
    products:[],slides:[
      {title:'A pausa do café',body:'A alça larga acompanha a curva da mão.'},
      {title:'Esmalte de dentro',body:'O brilho claro contrasta com a borda em grés.'},
      {title:'Ramos à mesa',body:'Um galho de oliveira muda o volume do arranjo.'}
    ],slidePhotography:modes.map((composition,i)=>({referenceImageId:'ref-'+i,composition}))};
  const browser = await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(),'orbita-laminas-'));
  try {
    const page = await browser.newPage({viewport:{width:390,height:844},acceptDownloads:true});
    await page.addScriptTag({path:path.resolve(__dirname,'../agencia-piloto/export.js')});
    const photo = 'data:image/png;base64,'+fs.readFileSync(path.resolve(__dirname,'../agencia-piloto/ceramicas.png')).toString('base64');
    const sourceById = await page.evaluate(async (src) => {
      const photo = new Image(); photo.src=src; await photo.decode();
      const result = {};
      const crops = [[132,540,433,430],[465,320,545,545],[938,200,562,730]];
      for (const [i,[x,y,w,h]] of crops.entries()) {
        const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
        canvas.getContext('2d').drawImage(photo,x,y,w,h,0,0,w,h);
        result['ref-'+i]=canvas.toDataURL('image/webp');
      }
      return result;
    },photo);
    const previews = await page.evaluate(async ({draft,sourceById})=>{
      const result=[];
      for (const [index,slide] of draft.slides.entries()) {
        const canvas=document.createElement('canvas');
        document.body.append(canvas);
        const src=sourceById[draft.slidePhotography[index].referenceImageId];
        const ctx=canvas.getContext('2d');
        const original=ctx.drawImage.bind(ctx);
        const drawn=new Promise(resolve=>{
          let draws=0;
          ctx.drawImage=(...args)=>{original(...args);if(++draws===2)resolve();};
        });
        window.AgencyExport.paintPreview(canvas,draft,null,src,index,draft.slides.length,slide);
        await drawn;
        result.push(canvas.toDataURL('image/png').split(',')[1]);canvas.remove();
      }
      return result;
    },{draft,sourceById});
    const pending=page.waitForEvent('download');
    await page.evaluate(({draft,sourceById})=>window.AgencyExport.download(draft,{slideImages:new Map(Object.entries(sourceById))}),{draft,sourceById});
    const zip = await (await pending).path();
    const result=JSON.parse(execFileSync('python3',['-c',[
      'import sys,json,struct,zipfile,pathlib,hashlib',
      'with zipfile.ZipFile(sys.argv[1]) as z:',
      ' assert z.testzip() is None',
      ' info=json.loads(z.read("versao.json")); slides=[]',
      ' for n in sorted(name for name in z.namelist() if name.endswith(".png")):',
      '  b=z.read(n);pathlib.Path(sys.argv[2],n).write_bytes(b);slides.append([n,struct.unpack(">II",b[16:24]),hashlib.sha256(b).hexdigest()])',
      ' print(json.dumps([info,slides,z.read("legenda.txt").decode()]))'
    ].join('\n'),zip,scratch],{encoding:'utf8'}));
    assert.equal(result[0].formato,'carrossel'); assert.equal(result[2],draft.copy);
    assert.equal(result[1].length,3);
    result[1].forEach(([name,size,digest],i)=>{
      const manifest=result[0].laminas[i],slide=draft.slides[i];
      assert.equal(name,'slide-0'+(i+1)+'.png');assert.deepEqual(size,[1080,1350]);
      assert.equal(manifest.referencia,'ref-'+i);assert.equal(manifest.composicao,modes[i]);
      assert.equal(manifest.titulo,slide.title);assert.equal(manifest.texto,slide.body);
      assert.equal(digest,crypto.createHash('sha256').update(Buffer.from(previews[i],'base64')).digest('hex'));
    });
    const missing = await page.evaluate(async ({draft,sourceById}) => {
      delete sourceById['ref-1'];
      try {await window.AgencyExport.download(draft,{slideImages:sourceById});}
      catch(error){return error.message;}
    },{draft,sourceById});
    assert.match(missing,/foto da lâmina 2/);
    console.log('Três lâminas com fotos distintas e os mesmos pixels no ZIP e na prévia; legenda, manifesto e falha de referência confirmados.',scratch);
  } finally {await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
