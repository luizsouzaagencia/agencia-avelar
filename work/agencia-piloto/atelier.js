(() => {
  'use strict';

  function applyThemeControls() {
    const dark = document.documentElement.dataset.theme === 'dark';
    for (const button of document.querySelectorAll('.appearance-toggle[data-theme-toggle]')) {
      button.title = dark ? 'Usar tema claro' : 'Usar tema escuro';
      if (button.querySelector('.theme-icon')) continue;
      button.lastElementChild?.classList.add('sr-only');
      button.insertAdjacentHTML('afterbegin', `<svg aria-hidden="true" class="theme-icon" viewBox="0 0 24 24">
        <path class="when-light" stroke-linejoin="round" d="M21 13a9 9 0 0 1-10-10A9.1 9.1 0 1 0 21 13Z"/>
        <g class="when-dark"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5m-11 11L5 19"/></g>
      </svg>`);
    }
  }

  applyThemeControls();
  window.addEventListener('orbita:themechange', applyThemeControls);
  const account = document.getElementById('account-screen');
  if (account) new MutationObserver(applyThemeControls).observe(account, {childList:true});

  for (const button of document.querySelectorAll('#agent-map-controls [data-orbit-turn]')) {
    button.innerHTML = `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
      <path d="M3.6 4.7v6.1h6.1M4 10.2a8.2 8.2 0 1 1 .9 6.2"/>
    </svg>`;
  }

  // The preview is local to the form and follows refreshed fields from other tabs.
  const brand = document.getElementById('brand-form');
  if (brand) {
    const preview = document.createElement('div');
    preview.className = 'studio-preview';
    preview.innerHTML = '<span aria-hidden="true"></span><div><small>Prévia da marca</small><strong></strong><p></p></div>';
    brand.querySelector('#brand-handle').closest('fieldset').append(preview);
    const render = () => {
      const field = name => brand.elements.namedItem(name).value.trim();
      const name = field('name');
      const handle = field('handle').replace(/^@/, '');
      preview.hidden = !name;
      preview.querySelector('strong').textContent = name;
      preview.querySelector('p').textContent = handle ? '@' + handle : '';
      preview.querySelector('span').style.backgroundColor = field('color');
    };
    brand.addEventListener('input', render);
    new MutationObserver(render).observe(document.getElementById('brand-color-value'), {childList:true});
    render();
  }

  // Vendas is an isolated srcdoc. Apply the same surfaces before the globe is mounted.
  const source = document.getElementById('globe-source');
  if (!source) return;
  const theme = `<style>
    html, #painel-vendas-terra {
      --pv-bg:#f7f9f8;--pv-panel:#fff;--pv-subtle:#edf3ef;--pv-ink:#192820;
      --pv-rule:#dbe3dd;--pv-border:#b7c6bd;--pv-dim:#54645c;--pv-accent:#105f47;--pv-secondary:#497293;
      --pv-ocean-light:#f5faf7;--pv-ocean-dark:#cfe0d8;--pv-rim:#a3bfb1;
      --pv-land-shadow:#436856;--pv-land-light:#799d8c;
      font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;
      background:var(--pv-bg)
    }
    html[data-theme="dark"],html[data-theme="dark"] #painel-vendas-terra {
      --pv-bg:#121614;--pv-panel:#1b211e;--pv-subtle:#252e29;--pv-ink:#f2f6f3;
      --pv-rule:#354139;--pv-border:#56675d;--pv-dim:#a4b2aa;--pv-accent:#a6dec0;--pv-secondary:#9dc6e6;
      --pv-ocean-light:#223f34;--pv-ocean-dark:#14231d;--pv-rim:#3e6353;
      --pv-land-shadow:#699080;--pv-land-light:#a1cab6;
      background:var(--pv-bg)
    }
    #painel-vendas-terra .pv-wrap {padding:clamp(24px,2.4cqw,38px) 0 18px;width:calc(100% - 2 * clamp(16px,4cqw,64px));max-width:1440px}
    #painel-vendas-terra .pv-header {margin-bottom:clamp(14px,1.7cqw,26px)}
    #painel-vendas-terra h2 {font-size:clamp(26px,2.35cqw,34px);letter-spacing:-.04em;margin:0;line-height:1.18}
    #painel-vendas-terra .pv-eyebrow {font-size:11px;letter-spacing:.09em;margin-bottom:5px}
    #painel-vendas-terra .pv-cap {padding:6px 10px;font-size:12px;border-radius:7px;border-color:var(--pv-rule)}
    #painel-vendas-terra .pv-box {border-radius:14px;box-shadow:0 1px 2px #18281f05}
    #painel-vendas-terra .pv-kpis,#painel-vendas-terra .pv-rail {gap:12px;padding-top:0}
    #painel-vendas-terra .pv-kpi,#painel-vendas-terra .pv-live,#painel-vendas-terra .pv-hour {padding:clamp(12px,1.3cqw,21px)}
    #painel-vendas-terra .pv-kpi strong,#painel-vendas-terra .pv-live-total {font-size:clamp(21px,2cqw,30px);margin:6px 0 5px}
    #painel-vendas-terra .pv-kpi h3,#painel-vendas-terra .pv-live h3,#painel-vendas-terra .pv-hour h3 {font-size:clamp(13px,1.05cqw,16px);letter-spacing:-.01em;line-height:1.4}
    #painel-vendas-terra .pv-note,#painel-vendas-terra .pv-empty,#painel-vendas-terra .pv-country {font-size:clamp(12px,.9cqw,13px);line-height:1.48}
    #painel-vendas-terra .pv-live .pv-empty {padding-top:12px;margin-top:14px;border-top:1px solid var(--pv-rule)}
    #painel-vendas-terra button.pv-team {width:100%;margin:0;padding:14px 12px;border:1px solid var(--pv-rule);border-radius:14px;background:var(--pv-panel)}
    #painel-vendas-terra button.pv-team:hover {background:var(--pv-subtle);border-color:var(--pv-border)}
    #painel-vendas-terra .pv-team-content {grid-template-columns:auto 1fr;align-items:center;gap:3px 12px;justify-items:start}
    #painel-vendas-terra .pv-team-name {font-size:11px;letter-spacing:.07em}
    #painel-vendas-terra .pv-team-state {font-size:13px;color:var(--pv-accent)}
    #painel-vendas-terra .pv-orbit {grid-row:1/3;width:65px;height:35px;margin:0}
    #painel-vendas-terra .pv-map-tools :is(select,button) {border-color:var(--pv-rule);border-radius:8px;height:35px;font-size:13px;min-width:35px}
    #painel-vendas-terra .pv-map-tools [data-zoom-in],#painel-vendas-terra .pv-map-tools [data-zoom-out] {font-size:18px}
    #painel-vendas-terra .pv-map-tools select {width:clamp(144px,24cqw,176px)}
    #painel-vendas-terra .pv-map-tools :is(select,button):hover {border-color:var(--pv-border)}
    #painel-vendas-terra .pv-context {font-size:12px;margin:9px auto 6px}
    #painel-vendas-terra .pv-legend {font-size:12px;margin-bottom:18px}
    #painel-vendas-terra .pv-key {width:7px;height:7px}
    #painel-vendas-terra .pv-hour {width:100%;max-width:none}
    #painel-vendas-terra .pv-hour .pv-empty {min-height:30px}
    #painel-vendas-terra .pv-chart-buttons {margin:10px 0 6px;border:0;border-radius:8px;padding:3px}
    #painel-vendas-terra .pv-chart-buttons button {font-size:12px;border-radius:6px;padding:6px 9px}
    #painel-vendas-terra .pv-chart-buttons button[aria-pressed="true"] {box-shadow:0 1px 3px #152b2210;font-weight:550}
    #painel-vendas-terra .pv-footer {font-size:12px;margin-top:18px;line-height:1.5}
    @container (width > 900px) {
      #painel-vendas-terra .pv-board {grid-template-columns:minmax(182px,21fr) minmax(0,57fr) minmax(192px,22fr);gap:clamp(16px,2cqw,32px)}
      #painel-vendas-terra [data-earth] {height:clamp(330px,29cqw,462px)}
    }
    @container (691px <= width <= 900px) {
      #painel-vendas-terra .pv-orbit {width:48px;height:32px}
      #painel-vendas-terra .pv-team-content {gap:4px}
      #painel-vendas-terra button.pv-team {padding-inline:6px}
      #painel-vendas-terra .pv-wrap {width:calc(100% - 32px)}
    }
    @container (max-width:690px) {
      #painel-vendas-terra .pv-cap {white-space:normal;text-align:center;font-size:11px}
      #painel-vendas-terra .pv-kpis {gap:10px}
      #painel-vendas-terra .pv-legend {gap:8px}
      #painel-vendas-terra .pv-chart-buttons {display:flex;flex-wrap:wrap;justify-content:space-between}
      #painel-vendas-terra .pv-chart-buttons button {padding-inline:6px}
    }
    @media (pointer:coarse) {
      #painel-vendas-terra .pv-map-tools button {min-width:44px}
      #painel-vendas-terra .pv-map-tools select {font-size:16px;width:156px}
    }
  </style>`;
  const globe = JSON.parse(source.textContent);
  source.textContent = JSON.stringify(globe.replace('<div class="pv-wrap">', theme + '<div class="pv-wrap">')).replaceAll('<','\\u003c');
})();
