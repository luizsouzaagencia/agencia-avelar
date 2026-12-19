'use strict';
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {mockAccount,fixtureAccount} = require('../agencia-piloto/check-account-fixture.cjs');
const {navigate} = require('../agencia-piloto/check-navigation.cjs');
let chromium;
try {({chromium} = require('playwright'));}
catch {({chromium} = require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')));}

async function run() {
  const base = 'http://127.0.0.1:43995';
  const markup = fs.readFileSync(path.join(__dirname,'public/index.html'));
  const photo = fs.readFileSync(path.join(__dirname,'../agencia-piloto/ceramicas.png'));
  const browser = await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(),'orbita-post-'));
  try {
    const ctx = await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true});
    await ctx.route('**/*',route => {
      if (route.request().url() === base + '/') return route.fulfill({contentType:'text/html; charset=utf-8',body:markup});
      return route.abort();
    });
    await mockAccount(ctx);
    const p = await ctx.newPage();
    p.setDefaultTimeout(8000);
    await p.goto(base);
    const brand = {name:'Estúdio Zélia',color:'#6e7560',url:'',handle:'',tone:'',tagline:'',platform:''};
    const caption = 'Cerâmica de uso diário.\nUma seleção para mesas que fazem parte da vida.';
    const post = {kind:'instagram',title:'Post para o Instagram',version:1,heading:'A mesa de todos os dias',
      copy:caption,cta:'Veja a coleção',brand,products:[],productIds:[],files:[],approvedAt:null,
      target:'Instagram',at:Date.now(),design:{layout:'editorial',position:'centro'}};
    const drafts = [{...post,id:'foto',referenceImageId:'foto-da-mesa'}, {...post,id:'tipografico',title:'Post de produto',
      productIds:['prato'],products:[{id:'prato',name:'Prato em grés',price:68}]}];
    const compositions = ['full-photo','photo-detail','side-photo'];
    for (const shape of ['square','portrait']) {
      for (const postComposition of compositions) {
        drafts.push({...post,id:shape+'-'+postComposition,referenceImageId:shape,postComposition});
      }
    }
    await p.evaluate(async ({brand,drafts,account,src}) => {
      const picture = new Image();
      picture.src = src;
      await picture.decode();
      const photos = [{id:'foto-da-mesa',name:'mesa.png',type:'image',src}];
      for (const [id,width,height] of [['square',800,800],['portrait',800,1000]]) {
        const c = document.createElement('canvas');
        c.width = width; c.height = height;
        const scale = Math.max(width/picture.naturalWidth,height/picture.naturalHeight);
        c.getContext('2d').drawImage(picture,(width-picture.naturalWidth*scale)/2,(height-picture.naturalHeight*scale)/2,
          picture.naturalWidth*scale,picture.naturalHeight*scale);
        photos.push({id,name:id+'.webp',type:'image',src:c.toDataURL('image/webp')});
      }
      await window.AgencyAssets.forAccount(account.id).store(photos);
      localStorage.setItem('orbita-estudio-v1:'+account.id,JSON.stringify({workspaceVersion:2,brand,products:[],messages:[],drafts,runs:[]}));
    },{brand,drafts,account:fixtureAccount,src:'data:image/png;base64,'+photo.toString('base64')});
    await p.reload();
    await navigate(p,'instagram');
    const images = {};
    for (const draft of drafts) {
      await p.locator('#instagram-drafts [data-draft="'+draft.id+'"]').click();
      const canvas = p.locator('#preview-content .single-post-preview canvas');
      await canvas.waitFor();
      if (draft.referenceImageId) {
        await p.waitForFunction(() => {
          const ctx = document.querySelector('.single-post-preview canvas')?.getContext('2d');
          return ctx && ctx.getImageData(540,520,1,1).data.slice(0,3).some((v,i) => Math.abs(v-ctx.getImageData(5,5,1,1).data[i])>15);
        });
      }
      assert.deepEqual(await canvas.evaluate(c => [c.width,c.height]),[1080,1350]);
      assert.equal(await p.locator('#preview-content .preview-caption p').innerText(),caption);
      const expected = await canvas.evaluate(c => c.toDataURL('image/png').split(',')[1]);
      await p.locator('#approve-draft').click();
      const pending = p.waitForEvent('download');
      await p.locator('#download-draft').click();
      const zip = await (await pending).path();
      const output = path.join(scratch,draft.id+'.png');
      const review = JSON.parse(execFileSync('python3',['-c',[
        'import sys,zipfile,json,struct,pathlib',
        'with zipfile.ZipFile(sys.argv[1]) as z:',
        ' assert z.testzip() is None',
        ' b=z.read("slide-01.png");pathlib.Path(sys.argv[2]).write_bytes(b)',
        ' print(json.dumps([struct.unpack(">II",b[16:24]),z.read("legenda.txt").decode(),json.loads(z.read("versao.json"))]))'
      ].join('\n'),zip,output],{encoding:'utf8'}));
      assert.deepEqual(review[0],[1080,1350]);
      assert.equal(review[1],caption);
      assert.equal(review[2].formato,'post');
      assert.equal(review[2].composicao,draft.postComposition);
      const bytes = fs.readFileSync(output);
      assert(bytes.equals(Buffer.from(expected,'base64')),'A imagem baixada difere da prévia.');
      images[draft.id] = crypto.createHash('sha256').update(bytes).digest('hex');
      await p.locator('#close-preview').click();
    }
    assert.notEqual(images.foto,images.tipografico);
    for (const shape of ['square','portrait']) {
      assert.equal(new Set(compositions.map(mode=>images[shape+'-'+mode])).size,compositions.length);
    }
    console.log('Três composições de campanha verificadas no celular, tanto com foto quadrada quanto vertical. ZIP e prévia são idênticos; post legado e versão tipográfica preservados.',scratch);
  } finally {await browser.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
