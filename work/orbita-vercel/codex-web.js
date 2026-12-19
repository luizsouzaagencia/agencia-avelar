// Only the approved browser can sign the Mac's single-use challenges.
(() => {
  'use strict';
  const origin='http://127.0.0.1:43818';
  const site='https://orbita-estudio.vercel.app';
  const slot='orbita-pair-v1';
  const instructions='No Mac, execute “Ativar Orbita Web.command” uma vez. No Chrome ou Firefox, permita o acesso à rede local e confirme a conexão.';
  let session, connecting, binding, renewing, version=0;
  const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('orbita-codex-revoke'):null;
  try {
    session=JSON.parse(sessionStorage.getItem(slot));
    if(!session?.account?.id||!session.token||!(session.until>Date.now()))session=null;
  } catch { session=null; }
  function forget(){
    session=null;
    try{sessionStorage.removeItem(slot)}catch{}
  }
  function paired(id){return Boolean(session&&session.account.id===id&&session.until>Date.now())}
  function guest(){return session?.guest&&paired(session.account.id)?session.account:null}
  function remembered(id){return !!binding&&binding.id===id}
  const encode=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  // IndexedDB can store the non-exportable CryptoKey itself. No private key
  // string, session token or cookie is needed to reconnect after a restart.
  function device(accountId, action='get', value){
    return new Promise((resolve,reject)=>{
      const open=indexedDB.open('orbita-codex',1);
      open.onupgradeneeded=()=>open.result.createObjectStore('devices');
      open.onerror=open.onblocked=()=>reject(Error('Este navegador não permitiu salvar a conexão.'));
      open.onsuccess=()=>{
        const db=open.result,key=accountId||'local';
        try{
          const tx=db.transaction('devices',action==='get'?'readonly':'readwrite');
          const store=tx.objectStore('devices');
          const req=action==='put'?store.put(value,key):store.get(key);
          if(action==='delete')req.onsuccess=()=>{if(req.result?.deviceId===value)store.delete(key)};
          tx.oncomplete=()=>resolve(req.result);
          tx.onabort=()=>reject(Error('Não consegui salvar a conexão neste navegador.'));
        }catch(e){reject(e)}
        finally{db.close()}
      };
    });
  }
  function detach(){
    version++;
    binding=null;
    renewing=null;
    forget();
  }
  if(channel)channel.onmessage=e=>{
    if(binding&&binding.deviceId===e.data){
      detach();
      window.dispatchEvent(new Event('orbita-codex-revoked'));
    }else if(binding&&e.data?.type==='mac-changed'&&binding.deviceId===e.data.deviceId){
      // A second tab must read the current grant from the Mac, never from this notification.
      window.dispatchEvent(new Event('orbita-mac-changed'));
    }
  };
  async function post(path,data,grant,signal,fileHeaders){
    if(location.origin!==site)throw Error('Abra o endereço oficial do Órbita para conectar o Codex.');
    const headers={'Content-Type':'application/json'};
    if(fileHeaders){
      if(path!=='/api/capcut/upload'||!(data instanceof File)||!grant)throw Error('Escolha um arquivo para a edição.');
      headers['Content-Type']='application/octet-stream';
      for(const k of ['X-Orbita-Project','X-Orbita-Kind','X-Orbita-Name'])headers[k]=fileHeaders[k];
    }
    if(grant){
      headers.Authorization='Bearer '+grant.token;
      headers['X-Orbita-Account']=grant.account.id;
    }
    try{
      return await fetch(origin+path,{method:'POST',headers,body:fileHeaders?data:JSON.stringify(data),
        cache:'no-store',redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',signal});
    }catch(e){
      if(e.name==='AbortError')throw e;
      throw Error(instructions);
    }
  }
  function authorize(path='/conectar'){
    if(location.origin!==site)throw Error('Abra o endereço oficial do Órbita para continuar.');
    // Open synchronously while the click is active. For Meu Mac the confirmation
    // is bound to a digest of this device, without putting its ID in a URL.
    const deferred=typeof path==='function';
    const popup=window.open(deferred?'about:blank':origin+path,'_blank','popup,width=500,height=600');
    if(!popup)throw Error('Permita a janela de confirmação do Órbita e tente novamente.');
    return new Promise((resolve,reject)=>{
      let done=false,closedAt;
      function finish(code,error){
        if(done)return;
        done=true;
        window.removeEventListener('message',receive);
        clearInterval(interval);
        clearTimeout(deadline);
        if(code)resolve(code);else reject(Error(error));
      }
      function receive(event){
        if(event.source!==popup||event.origin!==origin||event.data?.type!=='orbita:pair')return;
        if(typeof event.data.code==='string'&&/^[\w-]{32,128}$/.test(event.data.code))finish(event.data.code);
      }
      window.addEventListener('message',receive);
      const interval=setInterval(()=>{
        if(!popup.closed)return;
        closedAt ||= Date.now();
        if(Date.now()-closedAt>750)finish(null,path==='/conectar'?'A conexão foi cancelada. '+instructions:'Permissão cancelada. Nenhum acesso novo foi concedido.');
      },300);
      const deadline=setTimeout(()=>{popup.close();finish(null,'A confirmação expirou. '+instructions)},90000);
      if(deferred)path().then(destination=>{
        if(!done&&!popup.closed)popup.location.replace(origin+destination);
      }).catch(()=>{popup.close();finish(null,invalid)});
      // Only check availability after a click, so visiting the site never probes the local network.
      fetch(origin+'/health',{credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)})
        .then(r=>r.json()).then(d=>{if(d?.service!=='orbita-codex-web')throw Error()})
        .catch(()=>{if(!done){popup.close();finish(null,instructions)}});
    });
  }
  const invalid='Não consegui confirmar o acesso. Clique novamente em Conectar Codex.';
  function accept(result,accountId,record){
    if(typeof result.token!=='string'||!result.account?.id||(accountId&&accountId!==result.account.id)||
       (record&&(result.deviceId!==record.deviceId||result.account.id!==record.id)))throw Error(invalid);
    const account=Object.freeze({...result.account,device:true,localPair:!accountId});
    forget();
    binding=record;
    session={token:result.token,account,guest:!accountId,until:Date.now()+12*3600000};
    // Only a temporary pairing needs sessionStorage to survive a page reload.
    if(!record)try{sessionStorage.setItem(slot,JSON.stringify(session))}catch{}
    return account;
  }
  async function pair(accountId=null){
    if(connecting)throw Error('Confirme a conexão na janela do Mac.');
    connecting=true;
    const current=++version;
    try{
      const code=await authorize();
      const keys=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify']);
      const publicKey=encode(await crypto.subtle.exportKey('spki',keys.publicKey));
      const response=await post('/pair',{code,accountId,publicKey},null,AbortSignal.timeout(30000));
      const result=await response.json();
      if(!response.ok||!result.account?.id||current!==version||(accountId&&accountId!==result.account.id))throw Error(invalid);
      let record;
      if(result.deviceId){
        record={accountId,id:result.account.id,deviceId:result.deviceId,key:keys.privateKey};
        try{await device(accountId,'put',record)}
        catch{
          await post('/logout',{},result,AbortSignal.timeout(2000)).catch(()=>{});
          throw Error('Não foi possível lembrar este navegador. Permita o armazenamento do site ou conecte só por 12 horas.');
        }
      }else{
        const prior=await device(accountId).catch(()=>null);
        if(prior)await device(accountId,'delete',prior.deviceId);
      }
      if(current!==version)throw Error(invalid);
      return accept(result,accountId,record);
    }finally{connecting=false}
  }
  async function resume(accountId,current){
    const record=await device(accountId).catch(()=>null);
    if(current!==version||!record||record.accountId!==accountId)return null;
    binding=record;
    const {deviceId,key}=record;
    const request={deviceId,accountId};
    const first=await post('/challenge',request,null,AbortSignal.timeout(6000));
    if(current!==version)return null;
    if(first.status===403){
      await device(accountId,'delete',deviceId);
      if(current===version)detach();
      return null;
    }
    if(!first.ok)throw Error('Aguardando o conector do Mac.');
    const {challenge}=await first.json();
    const signed=new TextEncoder().encode(JSON.stringify(['orbita-codex-v1',site,deviceId,accountId,challenge]));
    const signature=encode(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,signed));
    if(current!==version)return null;
    const response=await post('/resume',{...request,challenge,signature},null,AbortSignal.timeout(6000));
    if(!response.ok)throw Error('Não consegui retomar a conexão. Vou tentar de novo.');
    const result=await response.json();
    if(current!==version)return null;
    return accept(result,accountId,record);
  }
  async function restore(accountId){
    if(location.origin!==site||connecting)return null;
    if(session&&paired(session.account.id)&&(session.guest?null:session.account.id)===accountId)return session.account;
    if(renewing&&renewing.accountId===accountId)return renewing.promise;
    if(renewing||binding&&binding.accountId!==accountId||session&&(session.guest?null:session.account.id)!==accountId)detach();
    const task={accountId,promise:resume(accountId,version)};
    renewing=task;
    try{return await task.promise}finally{if(renewing===task)renewing=null}
  }
  async function logout(accountId){
    const id=accountId===undefined?(binding?.accountId??(session?.guest?null:session?.account.id)):accountId;
    const previous=session;
    const known=binding;
    detach();
    if(id===undefined)return;
    const record=known?.accountId===id?known:await device(id).catch(()=>null);
    try{
      const revoke=grant=>post('/logout',{},grant,AbortSignal.timeout(2500));
      let res;
      if(previous&&(previous.guest?null:previous.account.id)===id)res=await revoke(previous);
      if(record&&(!res||res.status===401)&&await restore(id))await revoke(session);
    }catch{
      // Offline: deleting the browser key still prevents any further renewals.
    }finally{
      detach();
      if(record){
        channel?.postMessage(record.deviceId);
        await device(id,'delete',record.deviceId);
      }
    }
  }
  async function authorized(id,send){
    const accountId=remembered(id)?binding.accountId:id;
    if(!paired(id)&&remembered(id))await restore(accountId);
    if(!paired(id))throw Error('Conecte o Codex para continuar.');
    const active=session;
    const response=await send();
    if(response.status!==401)return response;
    if(active===session)forget();
    // The companion explicitly marks requests rejected before dispatch. Never
    // repeat work after an ambiguous network failure or a completed operation.
    if(response.headers.get('X-Orbita-Reconnect')==='1'&&remembered(id)){
      await restore(accountId);
      if(paired(id))return send();
    }
    throw Error('A conexão expirou. Conecte o Codex outra vez.');
  }
  async function desk(id,op,data,signal){
    if(typeof op!=='string'||!/^[a-zA-Z]+$/.test(op)||op==='capcut'||op==='macAccess')throw Error('Operação inválida.');
    if(op==='macFolder'||op==='macApprove'||op==='macReject'){
      const deviceId=binding?.deviceId;
      return authorized(id,()=>{
        assertMacAccount(id,deviceId);
        return post('/api/desk/'+op,data,session,signal);
      });
    }
    return authorized(id,()=>post('/api/desk/'+op,data,session,signal));
  }
  async function capcut(id,path,data,headers,signal){
    const deviceId=binding?.deviceId;
    if(!deviceId||binding.accountId!==id||window.top!==window||location.origin!==site||
       !['desk/capcut','capcut/upload','capcut/download'].includes(path))
      throw Error('Entre na sua conta e confirme a reconexão automática neste Mac.');
    return authorized(id,()=>{
      const account=window.OrbitaAccount?.current();
      if(account?.id!==id||account.localPair||session.guest||binding?.deviceId!==deviceId)throw Error('A sessão do editor terminou.');
      return post('/api/'+path,data,session,signal,path==='capcut/upload'?headers||{}:null);
    });
  }
  async function libraryAccess(id,enable){
    const record=binding;
    if(!id||record?.accountId!==id||window.top!==window)throw Error('Conecte sua conta neste navegador.');
    const body=enable?{code:await authorize('/biblioteca')}:{disable:true};
    const response=await authorized(id,()=>{
      if(session?.guest||session?.account.id!==id||binding?.deviceId!==record.deviceId)throw Error(invalid);
      return post('/api/desk/libraryAccess',body,session,AbortSignal.timeout(15000));
    });
    const result=await response.json();
    if(!response.ok||result.metaLibrary!==enable)throw Error(result.error||invalid);
    return result.metaLibrary;
  }
  function assertMacAccount(id,deviceId){
    const account=window.OrbitaAccount?.current();
    if(!id||!deviceId||binding?.deviceId!==deviceId||binding.accountId!==id||
       !account||account.id!==id||account.localPair||window.top!==window||location.origin!==site)
      throw Error('Entre com seu e-mail e ative a reconexão automática para usar Meu Mac.');
  }
  async function macConfirmation(id,deviceId){
    const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(deviceId));
    const prefix=Array.from(new Uint8Array(hash,0,10),n=>n.toString(16).padStart(2,'0')).join('');
    assertMacAccount(id,deviceId);
    return '/meu-mac?device='+prefix;
  }
  async function macAccess(id,enable){
    const deviceId=binding?.deviceId;
    assertMacAccount(id,deviceId);
    if(typeof enable!=='boolean')throw Error(invalid);
    const body=enable?{code:await authorize(()=>macConfirmation(id,deviceId))}:{disable:true};
    const response=await authorized(id,()=>{
      assertMacAccount(id,deviceId);
      if(session?.guest||session?.account.id!==id)throw Error(invalid);
      return post('/api/desk/macAccess',body,session,AbortSignal.timeout(15000));
    });
    const result=await response.json();
    if(!response.ok||result.mac!==enable)throw Error(result.error||invalid);
    channel?.postMessage({type:'mac-changed',deviceId});
    return result.mac;
  }
  window.OrbitaWeb=Object.freeze({pair,paired,guest,remembered,restore,desk,capcut,libraryAccess,macAccess,logout,detach,instructions});
})();
