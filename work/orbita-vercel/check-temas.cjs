'use strict';

// Exercise the shipped bundle in Chromium. Account endpoints are fixtures; outbound
// traffic and inference are blocked. Pass a directory for the two sales screenshots.
const assert = require('node:assert/strict');
const {readFileSync, mkdirSync, existsSync} = require('node:fs');
const {homedir} = require('node:os');
const path = require('node:path');
const {navigate, signOut} = require('../agencia-piloto/check-navigation.cjs');
const {fixtureAccount} = require('../agencia-piloto/check-account-fixture.cjs');
let chromium;
try { ({chromium} = require('playwright')); } catch {
  ({chromium} = require(path.join(homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')));
}

const pageHtml = readFileSync(path.join(__dirname, 'public/index.html'));
const base = 'http://127.0.0.1:43991';
const screenshots = process.argv[2];
const views = ['sales', 'chat', 'catalog', 'brand', 'instagram', 'agents'];
const screen = (page, theme) => page.locator('html[data-theme="' + theme + '"]');
const frame = page => page.frameLocator('#sales-globe');
const menu = page => page.locator('#mobile-nav-toggle');
const switcher = page => page.locator('button[data-theme-toggle]:visible');

async function accessibleColors(root, selectors, label) {
  for (const selector of selectors) {
    const el = root.locator(selector).first();
    await el.waitFor({state:'visible'});
    const result = await el.evaluate(element => {
      const rgb = css => css.match(/[\d.]+/g).map(Number);
      const composite = (front, back) => {
        const alpha = front[3] ?? 1;
        return [0, 1, 2].map(i => front[i] * alpha + back[i] * (1 - alpha));
      };
      const luminance = channels => channels
        .map(n => n / 255)
        .map(n => n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4)
        .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
      const styles = [];
      for (let el = element; el; el = el.parentElement) styles.unshift(getComputedStyle(el));
      const foreground = styles.at(-1);
      const bg = styles.reduce((color, css) => composite(rgb(css.backgroundColor), color), [255,255,255]);
      const ink = composite(rgb(foreground.color), bg);
      const low = Math.min(luminance(ink), luminance(bg));
      const high = Math.max(luminance(ink), luminance(bg));
      const size = parseFloat(foreground.fontSize);
      return {ratio:(high+0.05)/(low+0.05), minimum:size >= 24 || (size >= 18.66 && Number(foreground.fontWeight) >= 700) ? 3 : 4.5, ink, bg};
    });
    assert.ok(result.ratio + 0.0001 >= result.minimum, label + ' ' + selector + ' ' + JSON.stringify(result));
  }
}

async function useTheme(page, expected) {
  if (!await switcher(page).count()) await menu(page).click();
  const button = switcher(page);
  await button.focus();
  await button.press('Space');
  await screen(page, expected).waitFor();
  assert.equal(await button.getAttribute('aria-pressed'), String(expected === 'dark'));
  assert.equal(await page.evaluate(() => localStorage.getItem('orbita-theme')), expected);
  if (await menu(page).getAttribute('aria-expanded') === 'true') await page.keyboard.press('Escape');
}

async function fits(page) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Rolagem horizontal');
}

async function globePainted(page) {
  return frame(page).locator('[data-earth]').evaluate(canvas => new Promise((resolve, reject) => {
    const deadline = performance.now() + 5000;
    function sample() {
      const {width, height} = canvas;
      if (width && height) {
        const pixels = canvas.getContext('2d').getImageData(0, 0, width, height).data;
        const colors = new Set();
        for (let i = 0; i < pixels.length; i += 80) {
          if (pixels[i+3] > 150) colors.add((pixels[i] << 16) + (pixels[i+1] << 8) + pixels[i+2]);
        }
        if (colors.size >= 14) return resolve();
      }
      if (performance.now() > deadline) return reject(Error('O canvas não mostrou a Terra'));
      requestAnimationFrame(sample);
    }
    sample();
  }));
}

async function inspectSales(page, theme, width) {
  const globe = frame(page);
  await globe.locator('html[data-theme="' + theme + '"]').waitFor();
  await globePainted(page);
  await accessibleColors(globe, ['.pv-kpi h3', '.pv-kpi strong', '.pv-note', '[data-country]'], 'Vendas ' + theme);
  const reset = globe.locator('[data-reset]');
  await reset.click();
  await reset.evaluate(el => el.blur());
  await page.evaluate(() => window.scrollTo(0, 0));
  if (screenshots && width === 1440) {
    mkdirSync(screenshots, {recursive:true});
    await page.screenshot({path:path.join(screenshots, 'Orbita-tema-' + (theme === 'light' ? 'claro' : 'escuro') + '.png'), animations:'disabled'});
  }
  await globe.locator('[data-country]').selectOption('JP');
  await globe.locator('[data-selection]').filter({hasText:'Japão'}).waitFor();
  await globe.locator('[data-zoom-in]').click();
  await globe.locator('[data-series="Gasto"]').click();
  const other = theme === 'light' ? 'dark' : 'light';
  await useTheme(page, other);
  await globe.locator('html[data-theme="' + other + '"]').waitFor();
  await globe.locator('[data-selection]').filter({hasText:'Japão'}).waitFor();
  assert.equal(await globe.locator('[data-series="Gasto"]').getAttribute('aria-pressed'), 'true');
  await useTheme(page, theme);
  await globe.locator('[data-series="Vendas"]').click();
  await reset.click();
}

async function inspectWorkspace(page, width, theme) {
  const background = await page.locator('.main').evaluate(el => getComputedStyle(el).backgroundColor.match(/[\d.]+/g).map(Number));
  assert.ok(theme === 'light' ? background.slice(0,3).every(value => value > 220) : background.slice(0,3).every(value => value < 55), 'O fundo principal deve acompanhar o tema escolhido');
  const colors = {
    chat:['.chat-header h1', '.brief h2', '#attach-file'],
    catalog:['h1', '#import-catalog', '#export-catalog'],
    brand:['h1', 'label[for=brand-name]', '#brand-form [type=submit]'],
    instagram:['h1', '.view-head p', '.view-sub'],
    agents:['h1', '#agent-details h2', '#agent-details p'],
  };
  for (const view of views) {
    await navigate(page, view);
    await fits(page);
    if (view === 'sales') await inspectSales(page, theme, width);
    else await accessibleColors(page.locator('#view-' + view), colors[view], view + ' ' + theme);
  }
  const selector = width === 1440 ? '#constellation' : '#agent-mobile-list';
  await page.locator(selector + ' [data-agent="Design"]').click();
  assert.equal(await page.locator('#agent-details h2').innerText(), 'Design');
}

async function matrix(browser, width) {
  const context = await browser.newContext({viewport:{width,height:width===1440?900:844}, reducedMotion:'reduce', colorScheme:'dark'});
  let logged = false;
  const unexpected = [], errors = [];
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === base) {
      if (url.pathname === '/') return route.fulfill({body:pageHtml, contentType:'text/html; charset=utf-8'});
      const send = body => route.fulfill({json:body});
      if (url.pathname === '/api/account/register') logged = true;
      if (url.pathname === '/api/account/logout') logged = false;
      if (['/api/account','/api/account/register','/api/account/logout'].includes(url.pathname)) return send({account:logged ? fixtureAccount : null});
      if (url.pathname === '/api/status') return send({ready:true, provider:'openai', model:'fixture', service:'orbita-local', authenticated:logged, accountRequired:true});
    }
    unexpected.push(url.pathname);
    return route.abort();
  });
  context.on('page', page => {
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(7500);
  });
  const page = await context.newPage();
  try {
    await page.goto(base);
    await screen(page, 'light').waitFor();
    await page.locator('#account-form').waitFor();
    await accessibleColors(page, ['#account-heading','#account-intro','#account-submit','#account-switch'], 'Login claro');
    await useTheme(page, 'dark');
    await page.reload();
    await screen(page, 'dark').waitFor();
    await page.locator('#account-switch').click();
    await fits(page);
    await accessibleColors(page, ['#account-heading','#account-password-help','#account-submit','#account-switch'], 'Cadastro escuro');
    await page.locator('#account-name').fill(fixtureAccount.name);
    await page.locator('#account-email').fill(fixtureAccount.email);
    await page.locator('#account-password').fill('uma-senha-sintetica-123');
    await page.locator('#account-submit').click();
    await page.locator('#orbita-shell').waitFor();
    await screen(page, 'dark').waitFor();
    const second = await context.newPage();
    await second.goto(base);
    await second.locator('#orbita-shell').waitFor();
    await screen(second, 'dark').waitFor();
    await useTheme(second, 'light');
    await screen(page, 'light').waitFor();
    await second.close();
    for (const theme of ['light', 'dark']) {
      if (theme === 'dark') await useTheme(page, theme);
      await inspectWorkspace(page, width, theme);
    }
    await page.reload();
    await screen(page, 'dark').waitFor();
    await page.locator('#orbita-shell').waitFor();
    await signOut(page);
    await page.locator('#account-form').waitFor();
    await screen(page, 'dark').waitFor();
    assert.deepEqual(errors, []);
    assert.deepEqual(unexpected, []);
    console.log('OK ' + width + 'px · login/cadastro, seis seções nos dois temas, contraste, globo e agentes, preferências após recarga, outra aba e saída.');
  } finally { await context.close(); }
}

(async () => {
  const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const browser = await chromium.launch({headless:true, executablePath:process.env.CHROME_BIN || (existsSync(chrome)?chrome:undefined)});
  try {
    const out = await Promise.allSettled([1440,390].map(width => matrix(browser,width)));
    const failures = out.filter(result => result.status === 'rejected');
    if (failures.length) throw Error(failures.map(result => result.reason.stack).join('\n'));
  } finally { await browser.close(); }
})().catch(error => { console.error(error.message); process.exitCode=1; });
