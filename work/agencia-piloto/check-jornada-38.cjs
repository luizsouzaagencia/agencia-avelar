'use strict';
// node check-jornada-38.cjs /caminho/quiz.html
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
const screenshots = new Set([1,18,37,38]);
const sizes = [[390,844], [320,640], [1440,900], [430,932], [375,812], [412,915]];
const clean = s => String(s ?? '').normalize('NFC').replace(/\s+/gu, ' ').trim();

function readExport(filename) {
  const html = fs.readFileSync(filename, 'utf8');
  // Read only the JSON literal. Execute the actual renderer solely in the isolated browser.
  const data = html.match(/\bconst\s+quiz\s*=\s*(\{[\s\S]*?\})\s*;\s*document\.title\s*=/);
  assert.ok(data, 'Não foi possível localizar os dados do quiz no HTML exportado.');
  const q = JSON.parse(data[1]);
  assert.equal(q.questions.length, questionSteps.length, 'Esperadas 24 perguntas.');
  assert.ok(q.profiles.length >= 2, 'O teste precisa de perfis distintos.');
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
  const profile = index % q.profiles.length;
  const winner = q.profiles[profile].name;
  const context = await browser.newContext({
    viewport: {width,height}, isMobile: mobile, hasTouch: mobile, reducedMotion: 'reduce',
    offline: true, serviceWorkers: 'block', acceptDownloads: false
  });
  const errors = [], changes = [];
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
    const root = page.locator('.orb-quiz');
    const find = sel => root.locator(sel);
    const options = find('.q-option');
    const title = find('.q-title');
    const next = find('.q-next');
    const selected = find('.q-option[aria-pressed="true"]');
    const press = locator => mobile ? locator.tap() : locator.click();
    const at = async n => {
      await page.locator('.orb-quiz[data-step="' + n + '"]').waitFor({state:'visible'});
      assert.ok(clean(await title.textContent()), 'Título ausente na tela ' + n);
      assert.equal(await page.locator('form,iframe,[formaction],a[href]:not([href^="#"])').count(), 0,
        'Esperado apenas conteúdo local na tela ' + n);
      assert.deepEqual(errors, []);
    };
    const checkWidth = async () => {
      const stats = await root.evaluate(el => ({
        width: innerWidth, content: document.documentElement.scrollWidth,
        overflow: [...el.querySelectorAll('.q-title,.q-option,.q-price,.qm-usage,.q-next,.q-restart,summary')]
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

    for (step = 1; step <= 38; step++) {
      await at(step);
      await checkWidth();
      if (screenshots.has(step) && (index === 0 || !mobile)) {
        const filename = String(step).padStart(2, '0') + '-' + label + '.png';
        await root.screenshot({ path: path.join(out, filename), animations: 'disabled' });
      }
      const qi = questionSteps.indexOf(step);
      if (qi >= 0) {
        const item = q.questions[qi];
        assert.ok(clean(await title.textContent()).includes(clean(item.text)), 'Pergunta fora da ordem.');
        assert.equal(await options.count(), item.options.length);
        assert.equal(await selected.count(), 0, 'Resposta marcada antes da escolha.');
        if (await next.isVisible()) assert.ok(await next.isDisabled(), 'Avanço sem escolha.');
        // With only two profiles, also cover a third path changing direction after P1.
        const vote = index >= q.profiles.length && qi === 0 ? 2 : profile + 1;
        const i = item.keys.indexOf(vote);
        assert.ok(clean(await options.nth(i).textContent()).includes(clean(item.options[i])),
          'Alternativa exibida não corresponde à chave.');
        await press(options.nth(i));
        await verifyAnswer(i);
      } else {
        assert.equal(await options.count(), 0, 'Alternativas em uma tela informativa.');
        if (step < 37) changes.push(clean(await root.innerText()));
      }
      if (step === 18) {
        await press(find('.q-back'));
        await at(17);
        const item = q.questions[questionSteps.indexOf(17)];
        const i = item.keys.indexOf(profile + 1);
        await verifyAnswer(i);
        const alt = item.keys.findIndex(k => k !== profile + 1);
        await press(options.nth(alt));
        await verifyAnswer(alt);
        await press(options.nth(i));
        await verifyAnswer(i);
        await press(next);
        await at(18);
      }
      if (step === 32) {
        await press(find('.j-review summary'));
        assert.equal(await find('.j-edit').count(),23);
        await press(find('.j-edit').first());
        await at(1);
        const picked=q.questions[0].keys.indexOf(profile+1);
        await verifyAnswer(picked);
        await press(options.nth((picked+1)%3));
        await press(next);
        await at(32);
        await press(find('.j-review summary'));
        await press(find('.j-edit').first());
        await at(1);
        await verifyAnswer((picked+1)%3);
        await press(options.nth(picked));
        await press(next);
        await at(32);
      }
      if (step === 37) assert.ok(clean(await title.textContent()).includes(clean(winner)),
        'O resultado não corresponde ao perfil ' + winner);
      if (step < 38) await press(next);
    }
    step = 38;
    const expected = new Intl.NumberFormat(q.master.locale, {
      style:'currency', currency:q.master.currency
    }).format(q.offer.price);
    assert.ok(clean(await find('.q-price').innerText()).includes(clean(expected)), 'Preço divergente de ' + expected);
    const usage = clean(await find('.qm-usage').textContent());
    assert.ok(usage, 'A oferta não orienta o uso.');
    if (q.applications) assert.ok(usage.includes(clean(q.applications[profile])), 'Aplicação do perfil incorreta.');
    const faq = find('details');
    assert.ok(await faq.count(), 'FAQ ausente.');
    for (const entry of await faq.all()) {
      const summary = entry.locator(':scope > summary');
      if (await entry.evaluate(el => el.open)) await press(summary);
      await press(summary);
      assert.ok(await entry.evaluate(el => el.open && el.innerText.trim().length >
        el.querySelector('summary').innerText.trim().length), 'FAQ não revela resposta.');
      await checkWidth();
      await press(summary);
    }
    await press(find('.j-order button'));
    assert.ok(await find('.j-confirm').isVisible());
    assert.equal(await page.evaluate(()=>sessionStorage.length+localStorage.length),0);
    await press(find('.q-back'));
    await at(37);
    assert.ok(clean(await title.textContent()).includes(clean(winner)), 'Resultado mudou na volta.');
    await press(next);
    await at(38);
    assert.equal(clean(await find('.qm-usage').textContent()), usage);
    const reset = find('button.q-restart');
    await press(reset);
    await at(1);
    assert.equal(await selected.count(), 0, 'Reinício preservou a seleção.');
    assert.equal(page.url().split('#')[0], url);
    assert.deepEqual(await page.evaluate(() => window.blockedResources), []);
    assert.deepEqual(errors, []);
    console.log(label + ' · 38 telas · 24 escolhas · ' + winner + ' · sem tráfego externo.');
    return {changes,usage};
  } catch (error) {
    throw new Error(label + ' · tela ' + step + ' · ' + [error.message, ...errors].join(' · '), {cause:error});
  } finally {
    await context.close();
  }
}

test('Jornada de 38 telas · HTML exportado em isolamento', { timeout: 180000 }, async t => {
  if(!process.argv[2])return t.skip('Requer o caminho de uma exportação privada.');
  assert.equal(process.argv.length, 3, 'Uso: node check-jornada-38.cjs /caminho/quiz.html');
  const file = fs.realpathSync(process.argv[2]);
  assert.ok(fs.statSync(file).isFile() && /\.html?$/i.test(file), 'Informe um arquivo HTML local.');
  const q = readExport(file);
  const out = path.join(path.dirname(file), 'capturas');
  fs.mkdirSync(out, {recursive:true});
  const bundled = path.join(os.homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell');
  const browser = await chromium.launch({executablePath: fs.existsSync(bundled)?bundled:undefined, headless:true, args:[
    '--disable-background-networking', '--disable-component-update', '--host-resolver-rules=MAP * ~NOTFOUND'
  ]});
  t.after(() => browser.close());
  const paths = [];
  for (let i = 0; i < Math.max(3, q.profiles.length); i++) {
    paths.push(await runPath(browser, pathToFileURL(file).href, out, q, i));
  }
  assert.equal(new Set(paths.map(item => item.usage)).size, q.profiles.length,
    'A aplicação da oferta não varia por perfil.');
  assert.ok(paths.some(item => item.changes.some((value,i) => value !== paths[0].changes[i])),
    'As telas intermediárias não mudaram entre os percursos.');
  console.log('Capturas das telas 1, 18, 37 e 38 em ' + out);
});
