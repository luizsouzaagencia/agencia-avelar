'use strict';
// node check-jornada-vsl.cjs /caminho/quiz.html
// Test only the supplied export. No server, editor, production fixtures or payment actions.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const test = require('node:test');
const { chromium } = require(require.resolve('playwright', { paths: [
  __dirname, path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node')
]}));

const questionSteps = [1,3,5,6,7,8,9,12,13,14,15,16,17,19,20,22,24,25,26,27,28,29,30,36];
const sizes = [[390,844], [320,640], [1440,900]];
const clean = s => String(s ?? '').normalize('NFC').replace(/\s+/gu, ' ').trim();

function readExport(filename) {
  const html = fs.readFileSync(filename, 'utf8');
  // Read only the JSON literal. Execute the actual renderer solely in the isolated browser.
  const data = html.match(/\bconst\s+quiz\s*=\s*(\{[\s\S]*?\})\s*;\s*document\.title\s*=/);
  assert.ok(data, 'Não foi possível localizar os dados do quiz no HTML exportado.');
  const q = JSON.parse(data[1]);
  assert.equal(q.questions.length, questionSteps.length, 'Esperadas 24 perguntas.');
  assert.equal(q.profiles.length, 3, 'Esperados três perfis.');
  assert.equal(q.vsl?.paths?.length, 3, 'Esperado um roteiro por perfil.');
  assert.equal(q.applications?.length, 3, 'Esperada uma aplicação da oferta por perfil.');
  for (const [index, lines] of q.vsl.paths.entries()) {
    assert.equal(lines.length, 3, 'Esperadas três falas no perfil ' + (index + 1));
    assert.ok(lines.every(line => typeof line === 'string' && clean(line)), 'Fala vazia ou inválida.');
    assert.equal(new Set(lines.map(clean)).size, 3, 'Falas repetidas no mesmo roteiro.');
  }
  assert.equal(new Set(q.vsl.paths.map(lines => lines.map(clean).join('\n'))).size, 3,
    'Os três roteiros precisam ser diferentes.');
  assert.equal(new Set(q.applications.map(clean)).size, 3, 'As orientações precisam ser distintas.');
  assert.ok(!q.master?.checkout && !q.offer?.checkout && !q.vsl?.checkout, 'Esperada oferta sem checkout.');
  assert.ok(Number.isFinite(q.offer?.price), 'O preço precisa estar definido no próprio quiz.');
  assert.doesNotMatch(html, /m-quiz-plan|quizPlan|Objetivo de cada etapa/);
  for (const [i, item] of q.questions.entries()) {
    assert.equal(item.keys.length, item.options.length, 'Chaves inválidas na pergunta ' + (i + 1));
    q.profiles.forEach((_, p) => assert.ok(item.keys.includes(p + 1),
      'Perfil ' + (p + 1) + ' inacessível na pergunta ' + (i + 1)));
  }
  return q;
}

async function runPath(browser, url, out, q, index) {
  const [width,height] = sizes[index];
  const mobile = width < 768;
  const label = (mobile ? 'mobile-' : 'desktop-') + width;
  const profile = index;
  const winner = q.profiles[profile].name;
  const context = await browser.newContext({
    viewport: {width,height}, isMobile: mobile, hasTouch: mobile, reducedMotion: 'reduce',
    offline: true, serviceWorkers: 'block', acceptDownloads: false
  });
  const errors = [];
  let step = 1;
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(6000);
    const local = req => req.url().startsWith('data:') ||
      (req.url() === url && req.method() === 'GET' && req.resourceType() === 'document');
    context.on('request', req => {
      if (!local(req)) errors.push('Requisição inesperada de ' + req.resourceType());
    });
    await context.route('**/*', route => local(route.request()) ? route.continue() : route.abort());
    await context.routeWebSocket('**/*', socket => {
      errors.push('Tentativa de conexão WebSocket');
      return socket.close();
    });
    context.on('page', other => { errors.push('Nova janela inesperada'); void other.close(); });
    page.on('pageerror', e => errors.push(e.message));
    page.on('download', d => { errors.push('Download inesperado'); void d.cancel(); });
    page.on('dialog', d => { errors.push('Diálogo inesperado'); void d.dismiss(); });
    await page.addInitScript(() => {
      window.blockedResources = [];
      document.addEventListener('securitypolicyviolation', e => window.blockedResources.push(e.violatedDirective));
    });
    await page.goto(url, { waitUntil: 'load' });
    const root = page.locator('.orb-quiz.q-journey');
    const find = sel => root.locator(sel);
    const options = find('.q-option');
    const title = find('.q-title');
    const next = find('.q-next');
    const selected = find('.q-option[aria-pressed="true"]');
    const press = locator => mobile ? locator.tap() : locator.click();
    const at = async n => {
      await page.locator('.orb-quiz.q-journey[data-step="' + n + '"]').waitFor({state:'visible'});
      assert.deepEqual(await find('progress.q-bar').evaluate(p => [p.value,p.max]), [n,38]);
      if (n !== 37) assert.equal(await find('.j-vsl,.j-transcript,.j-scene-text').count(), 0,
        'A apresentação deve ficar apenas na tela 37.');
      assert.ok(clean(await title.textContent()), 'Título ausente na tela ' + n);
      assert.equal(await page.locator('form,iframe,[formaction],a[href]:not([href^="#"])').count(), 0,
        'Esperado apenas conteúdo local na tela ' + n);
      assert.deepEqual(errors, []);
    };
    // With an MP4 the live narration is screen-reader only. Check the actual video box and the visible transcript.
    const checkWidth = async () => {
      const stats = await root.evaluate(el => ({
        width: innerWidth, content: document.documentElement.scrollWidth,
        overflow: [...el.querySelectorAll('.q-title,.q-option,.q-price,.qm-usage,.q-next,.q-restart,.j-vsl:not(.j-has-clip) .j-scene-text,.j-film,.j-play,.j-prev-scene,.j-next-scene,.j-transcript,summary')]
          .filter(item => item.clientWidth && (item.scrollWidth > item.clientWidth + 2 ||
            item.getBoundingClientRect().right > innerWidth + 1 || item.getBoundingClientRect().left < -1))
          .map(item => item.className || item.tagName)
      }));
      assert.ok(Math.abs(stats.width - width) <= 1 && stats.content <= width + 1,
        'Largura incompatível com ' + width + ' px ' + JSON.stringify(stats));
      assert.deepEqual(stats.overflow, [], 'Controles cortados ' + stats.overflow.join(', '));
    };
    const verifyAnswer = async i => {
      assert.equal(await selected.count(), 1);
      assert.equal(await options.nth(i).getAttribute('aria-pressed'), 'true');
      assert.ok(await next.isEnabled(), 'Avanço indisponível após seleção.');
    };

    const capture = async () => {
      const filename = String(step).padStart(2, '0') + '-perfil-' + (profile + 1) + '.png';
      await root.screenshot({ path: path.join(out, filename), animations: 'disabled' });
    };
    for (step = 1; step <= 36; step++) {
      await at(step);
      await checkWidth();
      if (step === 1) await capture();
      const qi = questionSteps.indexOf(step);
      if (qi >= 0) {
        const item = q.questions[qi];
        assert.ok(clean(await title.textContent()).includes(clean(item.text)), 'Pergunta fora da ordem.');
        assert.equal(await options.count(), item.options.length);
        assert.equal(await selected.count(), 0, 'Resposta marcada antes da escolha.');
        if (await next.isVisible()) assert.ok(await next.isDisabled(), 'Avanço sem escolha.');
        const i = item.keys.indexOf(profile + 1);
        assert.ok(clean(await options.nth(i).textContent()).includes(clean(item.options[i])),
          'Alternativa exibida não corresponde à chave.');
        await press(options.nth(i));
        await verifyAnswer(i);
      } else {
        assert.equal(await options.count(), 0, 'Alternativas em uma tela informativa.');
      }
      await press(next);
    }

    // Test only rendered nodes. The JSON payload legitimately contains all three scripts.
    const lines = q.vsl.paths[profile].map(clean);
    const shared = clean(q.vsl.opening);
    const foreign = q.vsl.paths.flatMap((script, i) => i === profile ? [] : script.map(clean))
      .filter(line => line !== shared && !lines.includes(line));
    const play = find('button.j-play');
    const forward = find('button.j-next-scene');
    const back = find('button.j-prev-scene');
    const scene = find('.j-scene-text');
    const transcript = find('details.j-transcript');
    const checkScene = async expectedLine => {
      await at(37);
      assert.ok(await scene.isVisible(), 'Fala oculta.');
      assert.equal(clean(await scene.textContent()), expectedLine, 'Fala diferente do roteiro selecionado.');
      const body = clean(await root.textContent());
      assert.ok(foreign.every(line => !body.includes(line)), 'Uma fala de outro perfil entrou na tela.');
      assert.ok(await next.isVisible() && await next.isEnabled(), 'A oferta deve estar disponível a qualquer momento.');
      await checkWidth();
    };
    const checkResult = async () => {
      await at(37);
      assert.ok(clean(await title.textContent()).includes(clean(winner)), 'Perfil incorreto.');
      assert.ok(await find('.j-vsl').isVisible() && await play.isVisible() && await play.isEnabled());
      assert.ok(await transcript.isVisible(), 'Transcrição indisponível.');
    };
    step = 37;
    await checkResult();
    const narrated=!!q.narrations?.[profile]?.src;
    const movie = find(narrated?'.j-audio':'.j-film');
    assert.equal(await movie.count(),1,'Mídia ausente');
    await page.waitForFunction(()=>document.querySelector('.j-film,.j-audio')?.readyState >= 2);
    if(narrated){
      assert.ok(await movie.evaluate(v=>v.duration>12&&v.src.startsWith('data:audio/mpeg;base64,')));
      assert.equal(await find('.j-cues').count(),1);
      assert.equal(q.narrations[profile].words.map(w=>w.text).join(' '), lines.join(' '));
    }else assert.ok(await movie.evaluate(v=>v.videoWidth===960 && v.videoHeight===960 && v.duration>15));
    // Some exports present a separate common opening before the three profile-specific lines.
    const initial = clean(await scene.textContent());
    const sequence = shared && initial === shared && initial !== lines[0] ? [shared, ...lines] : lines;
    await checkScene(sequence[0]);
    if (initial === lines[0]) await capture();

    const summary = transcript.locator(':scope > summary');
    if (!(await transcript.evaluate(d => d.open))) await press(summary);
    assert.ok(await transcript.evaluate(d => d.open));
    const text = clean(await transcript.innerText());
    let cursor = 0;
    for (const line of lines) {
      const position = text.indexOf(line, cursor);
      assert.ok(position >= 0, 'Fala ausente ou fora de ordem na transcrição.');
      cursor = position + line.length;
    }
    await checkScene(sequence[0]);
    await press(summary);
    assert.equal(await transcript.evaluate(d => d.open), false);
    for (let i = 1; i < sequence.length; i++) {
      await press(forward);
      await checkScene(sequence[i]);
      if (sequence[i] === lines[0]) await capture();
    }
    for (let i = sequence.length - 2; i >= 0; i--) {
      await press(back);
      await checkScene(sequence[i]);
    }
    // Leave while playback is active. The offer must never wait for audio or the final scene.
    await press(play);
    await page.waitForFunction(()=>{const v=document.querySelector('.j-film,.j-audio');return v&&!v.paused&&v.currentTime>0.18});
    await press(play);
    assert.ok(await movie.evaluate(v=>v.paused));
    await press(play);
    assert.ok(await next.isEnabled());
    await press(next);
    step = 38;
    await at(step);
    await checkWidth();
    await capture();
    const expected = new Intl.NumberFormat(q.master.locale, {
      style:'currency', currency:q.master.currency
    }).format(q.offer.price);
    assert.ok(clean(await find('.q-price').innerText()).includes(clean(expected)), 'Preço divergente de ' + expected);
    const usage = clean(await find('.qm-usage').textContent());
    assert.ok(usage.includes(clean(q.applications[profile])), 'Aplicação do perfil incorreta.');
    assert.ok(q.applications.every((text, i) => i === profile || !usage.includes(clean(text))),
      'A oferta exibiu a aplicação de outro perfil.');
    assert.equal(clean(await find('.qm-usage strong').textContent()), clean(winner));
    assert.equal(clean(await title.textContent()), clean(q.offer.name));
    await press(find('.q-back'));
    step = 37;
    await checkResult();
    await checkScene(sequence[0]);
    await press(next);
    step = 38;
    await at(38);
    assert.equal(clean(await find('.qm-usage').textContent()), usage);
    const reset = find('button.q-restart');
    await press(reset);
    step = 1;
    await at(step);
    assert.ok(await next.isDisabled(), 'Reinício deve exigir nova resposta.');
    assert.equal(await selected.count(), 0, 'Reinício preservou a seleção.');
    assert.equal(page.url().split('#')[0], url);
    assert.deepEqual(await page.evaluate(() => window.blockedResources), []);
    assert.deepEqual(errors, []);
    console.log(label + ' · 38 telas · 24 escolhas · ' + winner + ' · sem tráfego externo.');
    return {text,usage};
  } catch (error) {
    throw new Error(label + ' · tela ' + step + ' · ' + [error.message, ...errors].join(' · '), {cause:error});
  } finally {
    await context.close();
  }
}

test('Jornada de 38 telas · VSL por perfil em HTML isolado', { timeout: 180000 }, async t => {
  if(!process.argv[2])return t.skip('Requer o caminho de uma exportação privada.');
  assert.equal(process.argv.length, 3, 'Uso: node check-jornada-vsl.cjs /caminho/quiz.html');
  const file = fs.realpathSync(process.argv[2]);
  assert.ok(fs.statSync(file).isFile() && /\.html?$/i.test(file), 'Informe um arquivo HTML local.');
  const q = readExport(file);
  const out = path.join(path.dirname(file), 'capturas');
  fs.mkdirSync(out, {recursive:true});
  const bundled = path.join(os.homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell');
  const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const browser = await chromium.launch({executablePath: fs.existsSync(chrome)?chrome:fs.existsSync(bundled)?bundled:undefined, headless:true, args:[
    '--mute-audio', '--disable-background-networking', '--disable-component-update', '--host-resolver-rules=MAP * ~NOTFOUND'
  ]});
  t.after(() => browser.close());
  const paths = [];
  for (let i = 0; i < q.profiles.length; i++) {
    paths.push(await runPath(browser, pathToFileURL(file).href, out, q, i));
  }
  assert.equal(new Set(paths.map(item => item.usage)).size, q.profiles.length,
    'A aplicação da oferta não varia por perfil.');
  assert.equal(new Set(paths.map(item => item.text)).size, q.profiles.length,
    'As transcrições precisam corresponder a roteiros distintos.');
  console.log('Três perfis, nove falas e nove capturas das telas 1, 37 e 38 em ' + out);
});
