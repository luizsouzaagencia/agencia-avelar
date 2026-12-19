'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {navigate} = require('../agencia-piloto/check-navigation.cjs');

const shots = ['plano geral da modelo caminhando diante da parede de cal',
  'perfil da modelo ajustando a lapela do blazer', 'macro do punho revelando a trama de linho cru'];
const identity = 'Modelo adulta com o mesmo blazer de linho cru, luz da janela à esquerda, tons de areia e branco, fotografia editorial.';
const slides = [
  {title:'Linho em movimento',body:'A silhueta em um plano aberto.',productId:''},
  {title:'O desenho da lapela',body:'O corte muda com o gesto.',productId:''},
  {title:'Por dentro da trama',body:'A luz revela a superfície do linho.',productId:''}
];

function briefs(distinct) {
  const prompt = 'Crie um único carrossel de 3 slides para o feed do Instagram sobre moda em linho. '+
    (distinct ? 'Faça uma fotografia original diferente para cada slide, no formato vertical 4:5, com a mesma modelo, roupa, ambiente e identidade. Mostre '+shots.join(', depois ')+'.'
      : 'Gere uma única foto de capa com uma modelo de blazer. Os outros dois slides devem ser apenas tipográficos.')+
    ' Escreva um título e um texto curto por slide, além da legenda do carrossel. Sem preços, descontos ou links.';
  const photo = distinct ? ['Direção comum: '+identity,...shots.map((shot,i)=>'Slide '+(i+1)+': '+shot+'.')].join('\n') : identity;
  return {prompt,photo};
}

async function verifySlide(page, draft, index, referenceId, dimensions, pixels) {
  const selector = '#preview-content canvas';
  await page.waitForFunction(i => document.querySelector('.slide-tools [aria-live]')?.textContent === 'Slide '+(i+1)+' de 3',index);
  const transcript = await page.locator('#preview-content figcaption').textContent();
  assert.ok(transcript.includes(draft.slides[index].title),transcript);
  assert.ok(transcript.includes(draft.slides[index].body),transcript);
  const visible = await page.evaluate(async ({draft,index,referenceId,dimensions,selector}) => {
    const sample = canvas => {
      const g = canvas.getContext('2d',{willReadFrequently:true});
      const values = [];
      for (let y=1;y<12;y++) for (let x=1;x<12;x++) {
        values.push(...g.getImageData(Math.floor(x*canvas.width/12),Math.floor(y*canvas.height/12),1,1).data);
      }
      return values.join(',');
    };
    const actual = () => document.querySelector(selector);
    if (actual().width !== dimensions[0] || actual().height !== dimensions[1]) throw Error('Resolução incorreta na prévia: '+actual().width+'×'+actual().height);
    const file = referenceId ? await AgencyAssets.forAccount(OrbitaAccount.current().id).find(referenceId) : null;
    if (referenceId && !file?.src) throw Error('Foto da lâmina indisponível: '+referenceId);
    const proof = document.createElement('canvas');
    proof.hidden = true;
    document.body.append(proof);
    const paint = src => AgencyExport.paintPreview(proof,draft,null,src,index,draft.slides.length,draft.slides[index]);
    try {
      paint(null);
      const blank = sample(proof);
      if (file) paint(file.src);
      const deadline = performance.now()+7000;
      do {
        const observed = sample(actual()), expected = sample(proof);
        if (observed === expected && (!file || observed !== blank)) return true;
        await new Promise(done => requestAnimationFrame(done));
      } while (performance.now() < deadline);
      return false;
    } finally { proof.remove(); }
  },{draft,index,referenceId,dimensions,selector});
  assert.ok(visible,'A prévia ignorou a fotografia ou usou uma fotografia de outra lâmina: '+(index+1));
  return pixels(page,selector);
}

function unpack(zip, out) {
  const py = [
    'import sys, json, zipfile, struct, pathlib',
    'with zipfile.ZipFile(sys.argv[1]) as z:',
    ' assert z.testzip() is None',
    ' names=sorted(name for name in z.namelist() if name.endswith(".png"))',
    ' assert names==[f"slide-{i:02}.png" for i in range(1,4)], names',
    ' sizes=[]',
    ' for name in names:',
    '  data=z.read(name); sizes.append(struct.unpack(">II",data[16:24])); (pathlib.Path(sys.argv[2])/name).write_bytes(data)',
    ' print(json.dumps(dict(names=names,sizes=sizes,manifest=json.loads(z.read("versao.json")),caption=z.read("legenda.txt").decode("utf-8"))))'
  ].join('\n');
  return JSON.parse(execFileSync('python3',['-c',py,zip,out],{encoding:'utf8'}));
}

async function verify({page,workspace,online,distinct,maxImages,checkpoint,pending,report,pixels,savedPhotos,out}) {
  assert.equal(workspace.drafts.length,1,'O carrossel deve permanecer uma única entrega.');
  const [draft] = workspace.drafts;
  assert.equal(draft.kind,'instagram');
  assert.equal(draft.slides?.length,3);
  assert.ok(!draft.approvedAt);
  assert.deepEqual(workspace.messages.at(-1).drafts,[draft.id]);
  const run = workspace.runs.at(-1);
  assert.deepEqual(run.drafts,[draft.id]);
  assert.equal(new Set(draft.slides.map(s=>s.title)).size,3);
  if (distinct && !online) {
    assert.equal(draft.heading,slides[0].title);
    assert.deepEqual(draft.slides,slides,'O título geral ou um campo do briefing substituiu indevidamente o título de uma lâmina.');
  }
  const photoBySlide = draft.slidePhotography || [];
  const dimensions = [1080,distinct ? 1350 : 1080];
  if (distinct) {
    assert.equal(photoBySlide.length,3);
    assert.ok(photoBySlide.every(p=>p.referenceImageId && p.composition && p.artDirection?.model && p.visualReview?.model));
    assert.equal(new Set(photoBySlide.map(p=>p.composition)).size,3,'As três lâminas não receberam variação de composição.');
  } else {
    assert.ok(draft.referenceImageId);
    assert.equal(photoBySlide.length,0,'A opção de capa única deve manter as lâminas restantes tipográficas.');
    assert.ok(draft.coverArtDirection?.model && draft.coverVisualReview?.model);
  }
  const ids = distinct ? photoBySlide.map(p=>p.referenceImageId) : [draft.referenceImageId,null,null];
  assert.equal(new Set(ids.filter(Boolean)).size,maxImages);
  await Promise.all(pending);
  const events = stage => report.responses.filter(e=>e.stage===stage && e.status===200);
  const generations = events('image').map(e=>e.pixelFile);
  assert.equal(new Set(generations).size,maxImages);
  const saved = await savedPhotos(page);
  assert.deepEqual(ids.filter(Boolean).map(id=>saved.find(f=>f.id===id)?.sha),generations,'Ordem das fotos salvas divergente da geração.');
  for (const existing of checkpoint) assert.equal(saved.find(f=>f.id===existing.id)?.sha,existing.sha,'Foto reprocessada após a interrupção.');
  const directions = events('art-direction');
  assert.equal(directions.length,maxImages);
  if (distinct) {
    assert.deepEqual(directions[0].references,[]);
    assert.equal(new Set(directions.map(e=>e.piecePrompt)).size,3);
    if(!online) {
      for (const [index, event] of directions.entries()) {
        assert.ok(event.piecePrompt.includes(identity),'A direção comum foi perdida no slide '+(index+1));
        assert.ok(event.piecePrompt.includes(shots[index]),'O enquadramento não corresponde ao slide '+(index+1));
        assert.ok(shots.every((shot,i)=>i === index || !event.piecePrompt.includes(shot)),'Outro enquadramento foi misturado a esta fotografia.');
      }
      for (const e of directions.slice(1)) assert.deepEqual(e.references,[generations[0]],'As fotos internas perderam a referência visual da série.');
    } else assert.ok(directions.slice(1).every(e=>e.references.length===1));
    for (const stage of ['chat','compose','design']) assert.equal(events(stage).length,1,'A retomada não deveria refazer '+stage);
  }
  assert.ok(events('image-review').length>=maxImages);
  if (distinct) {
    for (const i of photoBySlide.keys()) {
      const steps = run.tasks.filter(t=>t.subject==='Slide '+(i+1));
      assert.deepEqual(steps.map(t=>[t.agent,t.state]),[['Design','done'],['Design','done'],['Revisor','done']],'Histórico incompleto para a lâmina '+(i+1));
    }
  }
  assert.ok(events('chat').some(e=>e.action==='create' && e.photoMode===(distinct?'distinct':'shared') && e.photoBrief?.trim()));
  const n = workspace.messages.length;
  await page.reload();
  await navigate(page,'chat');
  assert.equal(await page.locator('#messages [data-draft="'+draft.id+'"]').count(),1);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('orbita-estudio-v1:'+OrbitaAccount.current().id)).messages.length),n);
  await page.locator('#messages [data-draft="'+draft.id+'"]').click();
  const previews = [];
  for (let i=0;i<3;i++) {
    if (i) await page.locator('#preview-content [data-slide="1"]').click();
    previews.push(await verifySlide(page,draft,i,ids[i],dimensions,pixels));
    if(distinct && !online) {
      const art = await page.locator('#preview-content .image-direction').textContent();
      assert.ok(art.includes(photoBySlide[i].artDirection.direction),'Direção de arte não corresponde ao slide '+(i+1));
      const reportText = await page.locator('#preview-content .image-review').textContent();
      assert.ok(reportText.includes(photoBySlide[i].visualReview.observations),'Parecer não corresponde ao slide '+(i+1));
    }
  }
  assert.equal(new Set(previews).size,3);
  await page.locator('#preview-content [data-slide="-1"]').click();
  assert.equal(await verifySlide(page,draft,1,ids[1],dimensions,pixels),previews[1]);
  assert.ok(await page.locator('#download-draft').isHidden());
  await page.locator('#approve-draft').click();
  const [download] = await Promise.all([page.waitForEvent('download'),page.locator('#download-draft').click()]);
  const zip = path.join(out,'carrossel.zip');
  await download.saveAs(zip);
  const exported = unpack(zip,out);
  assert.equal(exported.caption,draft.copy);
  assert.equal(exported.manifest.id,draft.id);
  assert.equal(exported.manifest.versao,draft.version);
  assert.equal(exported.manifest.laminas.length,3);
  if(distinct) {
    assert.equal(exported.manifest.formato,'carrossel');
    assert.deepEqual([exported.manifest.largura,exported.manifest.altura],dimensions);
  }
  for (let i=0;i<3;i++) {
    assert.deepEqual(exported.sizes[i],dimensions);
    const slot = exported.manifest.laminas[i];
    assert.equal(slot.titulo,draft.slides[i].title);
    assert.equal(slot.texto,draft.slides[i].body);
    if(distinct) {
      assert.equal(slot.referencia,ids[i]);
      assert.equal(slot.composicao,photoBySlide[i].composition);
      assert.deepEqual([slot.largura,slot.altura],dimensions);
    }
    const png = fs.readFileSync(path.join(out,exported.names[i]));
    assert.equal(await pixels(page,null,png.toString('base64')),previews[i],'O PNG difere da prévia do slide '+(i+1));
  }
  await page.locator('#close-preview').click();
  report.photos = saved;
  report.exports.push({id:draft.id,slides:exported.names.map((name,i)=>({name,reference:ids[i],pixelHash:previews[i],dimensions:exported.sizes[i]})),file:zip});
}

const revisedHeading = 'Linhas de verão';
const revisionRequest = 'Ajuste somente o título da capa do carrossel.\nTítulo: '+revisedHeading;

async function verifyTextRevision({page,workspace,completed,send,savedPhotos,pixels,report}) {
  const [original] = workspace.drafts;
  const before = await savedPhotos(page);
  await page.locator('#messages [data-draft="'+original.id+'"]').click();
  await page.locator('#request-edit').click();
  await send(page,revisionRequest);
  const revised = await completed(page,workspace.messages.length);
  assert.ok(!revised.messages.at(-1).retry,revised.messages.at(-1).body);
  assert.equal(revised.drafts.length,2);
  const [v1,v2] = revised.drafts;
  assert.ok(v1.approvedAt);
  assert.equal(v2.previous,v1.id);
  assert.equal(v2.version,v1.version+1);
  assert.ok(!v2.approvedAt);
  assert.deepEqual(v1.slides,original.slides);
  assert.equal(v2.heading,revisedHeading);
  assert.deepEqual(v2.slides,[{...v1.slides[0],title:revisedHeading},...v1.slides.slice(1)]);
  assert.deepEqual(v2.slidePhotography,v1.slidePhotography);
  assert.equal(v2.referenceImageId,v1.referenceImageId);
  assert.equal(v2.copy,v1.copy);
  assert.equal(v2.cta,v1.cta);
  assert.deepEqual(v2.design,v1.design);
  assert.deepEqual(await savedPhotos(page),before);
  await page.reload();
  await navigate(page,'chat');
  await page.locator('#messages [data-draft="'+v2.id+'"]').click();
  const revisedHashes = [];
  for (const [i,photo] of v2.slidePhotography.entries()) {
    if(i) await page.locator('#preview-content [data-slide="1"]').click();
    const revision = await verifySlide(page,v2,i,photo.referenceImageId,[1080,1350],pixels);
    const earlier = report.exports[0].slides[i].pixelHash;
    if(i) assert.equal(revision,earlier,'A imagem e a composição de uma lâmina não editada mudaram.');
    else assert.notEqual(revision,earlier,'A prévia da capa não reflete o novo título.');
    revisedHashes.push(revision);
  }
  await page.locator('#close-preview').click();
  report.textRevision={previous:v1.id,id:v2.id,heading:v2.heading,pixelHashes:revisedHashes};
}
module.exports = {briefs,slides,verify,revisionRequest,verifyTextRevision};
