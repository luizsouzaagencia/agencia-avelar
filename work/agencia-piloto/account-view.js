(() => {
  'use strict';

  const channelName = 'orbita-account-change';
  const offline = location.protocol === 'file:';
  const web = window.OrbitaWeb;
  const integrationEntry=!!web && location.hash==='#integracoes';
  const salesEntry = !!web && (integrationEntry || location.hash==='#vendas' || (!location.hash&&matchMedia('(max-width: 900px)').matches));
  const byId = id => document.getElementById(id);
  let screen, shell, form, badge, menu, logout, hooks, channel;
  let startPromise, opening, retryAction, verification, account = null;
  let workspaceStarted = false, workspaceReady = false, restarting = false;
  let register = false, postPending = false, syncPending = false, generation = 0;

  const markup = `
    <div class="account-masthead">
      <span class="account-emblem" aria-hidden="true"></span><span class="account-wordmark">Órbita</span>
      <button type="button" class="appearance-toggle" data-theme-toggle aria-pressed="${document.documentElement.dataset.theme === 'dark'}"><span class="appearance-track" aria-hidden="true"></span><span>Tema escuro</span></button>
    </div>
    <figure class="account-atlas">
      <figcaption class="account-caption">
        <p class="account-product">Estúdio <em>da loja.</em></p>
        <span class="account-projection">Projeção ortográfica</span>
      </figcaption>
    </figure>
    <section class="account-access" aria-labelledby="account-heading">
      <div class="account-inner">
        <h1 id="account-heading" tabindex="-1">Acessar o painel</h1>
        <p id="account-intro" class="account-intro" hidden></p>
        <form class="account-form" id="account-form" novalidate hidden>
          ${web ? `<div id="account-codex-choice">
            <button type="button" id="account-codex">Conectar Codex</button>
            <p class="account-help">Na primeira vez, abra “Ativar Orbita Web.command” no Mac. Para conectar nas próximas visitas, marque a reconexão automática.</p>
            <div class="account-divider">ou entre com e-mail</div>
          </div>` : ''}
          <div class="account-field" id="account-name-field" hidden>
            <label for="account-name">Nome</label>
            <input id="account-name" name="name" type="text" placeholder="Seu nome" autocomplete="name" aria-describedby="account-name-error">
            <p id="account-name-error" class="account-error" hidden></p>
          </div>
          <div class="account-field">
            <label for="account-email">E-mail</label>
            <input id="account-email" name="email" type="email" inputmode="email" placeholder="voce@exemplo.com" autocomplete="email" autocapitalize="none" spellcheck="false" required aria-describedby="account-email-error">
            <p id="account-email-error" class="account-error" hidden></p>
          </div>
          <div class="account-field">
            <label for="account-password">Senha</label>
            <div class="account-input">
              <input id="account-password" name="password" type="password" autocomplete="current-password" required aria-describedby="account-password-help account-password-error">
              <button type="button" id="account-password-toggle" aria-controls="account-password" aria-label="Mostrar senha" aria-pressed="false">Mostrar</button>
            </div>
            <p id="account-password-help" class="account-help" hidden>Use de 12 a 128 caracteres.</p>
            <p id="account-password-error" class="account-error" hidden></p>
          </div>
          <button type="submit" id="account-submit">Entrar</button>
        </form>
        <p id="account-message" class="account-feedback" role="status" aria-live="polite" aria-atomic="true"></p>
        <button type="button" id="account-retry" hidden>Tentar novamente</button>
        <div id="account-alternate" class="account-alternate" hidden>
          <span id="account-question">Ainda não tem uma conta?</span>
          <button type="button" id="account-switch">Criar conta</button>
        </div>
      </div>
    </section>`;

  function message(text, failed = false) {
    const el = byId('account-message');
    el.textContent = text;
    el.classList.toggle('account-failure',failed);
    el.hidden = !text;
  }
  function fieldError(name, text = '') {
    const field = byId('account-'+name);
    const error = byId('account-'+name+'-error');
    error.textContent = text;
    error.hidden = !text;
    if (text) field.setAttribute('aria-invalid','true');
    else field.removeAttribute('aria-invalid');
    if (name === 'password') {
      byId('account-password-help').hidden = !register || Boolean(text);
      field.setAttribute('aria-describedby',text ? 'account-password-error' : register ? 'account-password-help' : 'account-password-error');
    }
  }
  function passwordVisible(visible) {
    byId('account-password').type = visible ? 'text' : 'password';
    const toggle = byId('account-password-toggle');
    toggle.textContent = visible ? 'Ocultar' : 'Mostrar';
    toggle.setAttribute('aria-label',visible ? 'Ocultar senha' : 'Mostrar senha');
    toggle.setAttribute('aria-pressed',String(visible));
  }
  function hideWorkspace() {
    shell.hidden = true;
    shell.inert = true;
    for (const dialog of document.querySelectorAll('#orbita-shell dialog[open], #preview-dialog[open]')) dialog.close();
    screen.hidden = false;
  }
  function showWorkspace() {
    if (menu) menu.hidden = !account;
    if (badge) {
      badge.textContent = account?.name || '';
      badge.hidden = !account;
    }
    if (logout) { logout.hidden = !account; logout.disabled = false; }
    if (shell.hidden) {
      form.reset();
      passwordVisible(false);
    }
    screen.hidden = true;
    shell.inert = false;
    shell.hidden = false;
  }
  function showForm(create, focus = false) {
    register = create;
    hideWorkspace();
    screen.classList.remove('account-pending');
    retryAction = null;
    byId('account-retry').hidden = true;
    byId('account-alternate').hidden = false;
    const title = create ? 'Crie sua conta' : 'Entre no estúdio';
    byId('account-heading').textContent = title;
    byId('account-intro').textContent = create ? 'Cadastre seu acesso ao estúdio da loja.' : 'Use o e-mail e a senha da sua conta.';
    byId('account-intro').hidden = false;
    byId('account-name-field').hidden = !create;
    if (web) {
      byId('account-codex-choice').hidden = create || salesEntry;
      if(!create&&salesEntry){
        byId('account-heading').textContent=integrationEntry?'Acesse as integrações':'Acompanhe suas vendas';
        byId('account-intro').textContent='Entre com o e-mail e a senha da conta vinculada à sua loja.';
      }else if(!create)byId('account-intro').textContent='Entre com e-mail para acompanhar as vendas ou conecte o Codex para usar os agentes deste Mac.';
    }
    byId('account-name').required = create;
    byId('account-name').disabled = !create;
    byId('account-password').autocomplete = create ? 'new-password' : 'current-password';
    byId('account-password').placeholder = create ? 'Crie uma senha' : 'Sua senha';
    byId('account-password-help').hidden = !create;
    byId('account-submit').textContent = create ? 'Criar conta' : 'Entrar';
    byId('account-question').textContent = create ? 'Já tem uma conta?' : 'Ainda não tem uma conta?';
    byId('account-switch').textContent = create ? 'Entrar' : 'Criar conta';
    byId('account-password').value = '';
    passwordVisible(false);
    form.hidden = false;
    for (const field of ['name','email','password']) fieldError(field);
    message('');
    if (focus) byId(create ? 'account-name' : 'account-email').focus();
  }
  function showStatus(text, retry, label = 'Tentar novamente') {
    hideWorkspace();
    screen.classList.toggle('account-pending',!retry);
    form.hidden = true;
    byId('account-alternate').hidden = true;
    byId('account-intro').hidden = true;
    byId('account-heading').textContent = 'Acessar o painel';
    message(text,Boolean(retry));
    retryAction = retry;
    const button = byId('account-retry');
    button.textContent = label;
    button.hidden = !retry;
  }
  function setBusy(value) {
    postPending = value;
    form.setAttribute('aria-busy',String(value));
    for (const control of form.elements) control.disabled = value || (control.id === 'account-name' && !register);
    byId('account-switch').disabled = value;
    byId('account-submit').textContent = value ? (register ? 'Criando conta…' : 'Entrando…') : register ? 'Criar conta' : 'Entrar';
  }

  let retryGuest;
  async function request(action, data) {
    clearTimeout(retryGuest);
    if (web && !salesEntry && !action && web.guest()) return web.guest();
    if (web && action === '/logout') {
      const local = account?.localPair;
      await web.logout(local ? null : account?.id);
      if (local) return null;
    }
    const controller = new AbortController();
    const timeout = setTimeout(()=>controller.abort(),15000);
    try {
      const headers = {Accept:'application/json'};
      const options = {method:'GET',credentials:'same-origin',cache:'no-store',headers,signal:controller.signal};
      if (data !== undefined) {
        options.method = 'POST';
        headers['Content-Type'] = 'application/json';
        if (action === '/logout' && account) headers['X-Orbita-Account'] = String(account.id);
        options.body = JSON.stringify(data);
      }
      let res;
      try { res = await fetch('/api/account'+action,options); }
      catch { throw new Error('Não foi possível acessar o serviço de contas. Confira a conexão e tente novamente.'); }
      let body;
      try { body = await res.json(); } catch { throw new Error('O serviço de contas retornou uma resposta inválida.'); }
      if (!res.ok) throw Object.assign(new Error(typeof body?.error === 'string' ? body.error : 'O serviço não concluiu a solicitação.'),{status:res.status});
      if (body?.account === null) {
        if (!web || salesEntry || action || (account && !account.localPair)) return null;
        try { return await web.restore(null); }
        catch {
          // The browser can reopen a saved window before the login service starts.
          if (!restarting) retryGuest = setTimeout(()=>revalidate(),5000);
          throw Object.assign(Error('Aguardando o conector do Mac. Vou tentar novamente em alguns segundos.'),{waitingForMac:true});
        }
      }
      const user = body?.account;
      if (!user || typeof user.id !== 'string' || !user.id || typeof user.name !== 'string' || typeof user.email !== 'string') {
        throw new Error('O serviço retornou uma conta inválida.');
      }
      return Object.freeze({id:user.id,name:user.name,email:user.email,...(user.device === true || web ? {device:true} : {}),...(!web && user.salesAccess === true ? {salesAccess:true} : {})});
    } finally { clearTimeout(timeout); }
  }

  function broadcast() {
    if (channel) { channel.postMessage('revalidar'); return; }
    try { localStorage.setItem(channelName,String(Date.now())+'-'+Math.random()); } catch {}
  }
  async function leave() {
    if (restarting) return;
    restarting = true;
    clearTimeout(retryGuest);
    if (web) web.detach();
    generation++;
    account = null;
    showStatus('Atualizando sessão…');
    try { await hooks.onLeave?.(); } finally { location.reload(); }
  }
  async function apply(next, ticket) {
    if (ticket !== generation || restarting) return;
    if (workspaceStarted && ((next?.id || null) !== (account?.id || null) || next?.salesAccess !== account?.salesAccess)) return leave();
    if (!next && !offline) {
      account = null;
      if (form.hidden) showForm(false);
      return;
    }
    account = next;
    if (!workspaceStarted) {
      workspaceStarted = true;
      showStatus('Abrindo seu painel…');
      opening = Promise.resolve().then(()=>hooks.onEnter(next)).then(()=>{ workspaceReady = true; });
    }
    try { await opening; }
    catch {
      if (ticket === generation) showStatus('Não foi possível abrir os dados do painel.',()=>leave(),'Recarregar painel');
      return;
    }
    if (ticket === generation && !restarting && !syncPending) showWorkspace();
  }
  async function revalidate(identityChanged = false) {
    if (offline || restarting) return;
    if (postPending) { syncPending = true; return; }
    // A notice from another tab may have invalidated a GET that was already in flight.
    if (!identityChanged && verification?.ticket === generation) return verification.request;
    const ticket = ++generation;
    if (identityChanged && workspaceStarted) showStatus('Conferindo sua sessão…');
    const pending = request('').then(next=>apply(next,ticket)).catch(error=>{
      if (ticket !== generation || restarting) return;
      if (error.status === 401) return apply(null,ticket);
      if (!identityChanged && workspaceReady && !shell.hidden) return;
      if (error.waitingForMac && !workspaceStarted) {
        showStatus(error.message,()=>{
          clearTimeout(retryGuest);
          generation++;
          web.detach();
          showForm(false,true);
        },'Entrar com e-mail');
        return;
      }
      showStatus(error.message,()=>revalidate(true));
    }).finally(()=>{
      if (verification?.ticket === ticket) verification = null;
    });
    verification = {ticket,request:pending};
    return pending;
  }
  async function submit(event) {
    event.preventDefault();
    if (postPending || restarting) return;
    const email = byId('account-email');
    email.value = email.value.trim();
    const data = {email:email.value,password:byId('account-password').value};
    if (register) data.name = byId('account-name').value.trim();
    const problems = {};
    if (register && !data.name) problems.name = 'Informe o seu nome.';
    else if (register && Array.from(data.name).length > 100) problems.name = 'Use até 100 caracteres no nome.';
    if (!data.email || email.validity.typeMismatch) problems.email = 'Informe um e-mail válido.';
    if (!data.password) problems.password = 'Informe a sua senha.';
    else if (register) {
      const length = Array.from(data.password).length;
      if (length < 12 || length > 128) problems.password = 'Use de 12 a 128 caracteres.';
    }
    for (const key of ['name','email','password']) fieldError(key,problems[key]);
    const first = Object.keys(problems)[0];
    if (first) { message(''); byId('account-'+first).focus(); return; }
    const ticket = ++generation;
    message('');
    setBusy(true);
    try {
      const next = await request(register ? '/register' : '/login',data);
      if (!next) throw new Error('A sessão não foi iniciada. Tente novamente.');
      if (ticket !== generation) return;
      byId('account-password').value = '';
      broadcast();
      if (!syncPending) await apply(next,ticket);
    } catch (error) {
      if (ticket === generation && !restarting) message(error.message,true);
    } finally {
      setBusy(false);
      if (syncPending && !restarting) { syncPending = false; await revalidate(true); }
    }
  }
  async function connectMac() {
    if (postPending || restarting) return;
    const ticket = ++generation;
    setBusy(true);
    byId('account-submit').textContent = 'Entrar';
    message('Confirme a conexão na janela do Mac.');
    try {
      const next = await web.pair();
      if (ticket === generation && !syncPending) await apply(next,ticket);
    } catch(error) {
      if (ticket === generation) message(error.message,true);
    } finally {
      setBusy(false);
      if (syncPending && !restarting) { syncPending = false; await revalidate(true); }
    }
  }
  async function signOut() {
    if (postPending || restarting) return;
    ++generation;
    setBusy(true);
    showStatus('Encerrando sessão…');
    try {
      await request('/logout',{});
      broadcast();
      await leave();
    } catch (error) {
      if (error.status === 401) { broadcast(); return leave(); }
      showStatus(error.message,signOut,'Tentar sair novamente');
    } finally {
      setBusy(false);
      if (syncPending && !restarting) { syncPending = false; await revalidate(true); }
    }
  }
  function expired() {
    if (offline || !hooks || restarting) return;
    broadcast();
    if (workspaceStarted) return leave();
    generation++;
    showForm(false);
    message('Sua sessão terminou. Entre novamente.');
  }
  async function bootstrap(options) {
    hooks = options;
    screen = byId('account-screen');
    shell = byId('orbita-shell');
    badge = byId('account-badge');
    menu = byId('account-menu');
    logout = byId('account-logout');
    screen.innerHTML = markup;
    form = byId('account-form');
    form.addEventListener('submit',submit);
    if (web) {
      byId('account-codex').addEventListener('click',connectMac);
      window.addEventListener('orbita-codex-revoked',()=>{if(account?.localPair)leave()});
    }
    form.addEventListener('input',event=>{
      if (['name','email','password'].includes(event.target.name)) fieldError(event.target.name);
      message('');
    });
    byId('account-password-toggle').addEventListener('click',()=>passwordVisible(byId('account-password').type === 'password'));
    byId('account-switch').addEventListener('click',()=>showForm(!register,true));
    byId('account-retry').addEventListener('click',()=>retryAction?.());
    logout?.addEventListener('click',signOut);
    if (menu) menu.hidden = true;
    if (logout) logout.hidden = true;
    showStatus(offline ? 'Abrindo demonstração…' : 'Conferindo sua sessão…');
    if (offline) return apply(null,++generation);
    if (location.hostname === '127.0.0.1' && location.hash.startsWith('#local=')) {
      const ticket = location.hash.slice(7);
      history.replaceState(null,'',location.pathname);
      try {await request('/device',{ticket});} catch {showStatus('Abra “Abrir Orbita.command” de novo neste Mac para iniciar a sessão.',()=>location.reload()); return;}
    }
    if (typeof BroadcastChannel === 'function') {
      channel = new BroadcastChannel(channelName);
      channel.onmessage = event=>{ if (event.data === 'revalidar') revalidate(true); };
    } else window.addEventListener('storage',event=>{ if (event.key === channelName) revalidate(true); });
    window.addEventListener('pageshow',event=>{ if (event.persisted) revalidate(); });
    window.addEventListener('online',()=>{ if (workspaceReady && !shell.hidden) revalidate(); });
    document.addEventListener('visibilitychange',()=>{
      if (!document.hidden && workspaceReady && !shell.hidden && !postPending) revalidate();
    });
    await revalidate();
  }
  window.OrbitaAccount = Object.freeze({
    start(options) { if (!startPromise) startPromise = bootstrap(options); return startPromise; },
    current:()=>account,
    expired
  });
})();
