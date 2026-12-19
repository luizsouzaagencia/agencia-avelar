(() => {
  'use strict';

  const maxFiles = 4;
  const maxTextBytes = 1000000;
  const maxTextChars = 20000;
  const maxImageBytes = 8000000;
  const maxImageSide = 1000;
  const textFormats = new Map([
    ['txt','text/plain'], ['md','text/markdown'], ['csv','text/csv'], ['json','application/json'],
  ]);
  const imageFormats = new Map([
    ['jpg','image/jpeg'], ['jpeg','image/jpeg'], ['png','image/png'], ['webp','image/webp'],
  ]);
  const accepted = [...textFormats.keys(), ...imageFormats.keys()].map(ext => '.' + ext).join(',');
  const formatSize = bytes => bytes < 1000 ? bytes + ' B' : Math.ceil(bytes / 1000) + ' KB';

  const jsonBytes = value => new Blob([JSON.stringify(value)]).size;
  function checkCapacity(bytes,capacity) {
    if (bytes > capacity) throw new Error('O pedido ocupa ' + bytes + ' bytes. A conexão aceita até ' + capacity + ' bytes por envio.');
  }

  function checkTextLimits(file,allowMining=false,maxRequestBytes=0) {
    if (maxRequestBytes) {
      checkCapacity(file.size,maxRequestBytes);
      return;
    }
    if(allowMining&&/\.(?:csv|json)$/i.test(file.name)){
      if(file.size>4194304)throw new Error('Use um arquivo de anúncios de até 4 MB.');
      return;
    }
    if (file.size > maxTextBytes) throw new Error('O limite para textos é 1 MB por arquivo.');
    if (typeof file.text === 'string' && file.text.length > maxTextChars) {
      throw new Error('O limite é de 20.000 caracteres por arquivo. Divida o texto ou anexe um trecho menor.');
    }
  }

  function fileInfo(file,allowMining,maxRequestBytes) {
    const ext = file.name.split('.').pop().toLowerCase();
    if (!file.size) throw new Error('O arquivo está vazio.');
    if (ext === 'pdf' || file.type === 'application/pdf') throw new Error('Para anexar um PDF, exporte o conteúdo como texto UTF-8 ou envie as páginas como imagens.');
    if (textFormats.has(ext)) {
      checkTextLimits(file,allowMining,maxRequestBytes);
      return { type:'text', mime:textFormats.get(ext) };
    }
    if (imageFormats.has(ext)) {
      if (file.size > maxImageBytes) throw new Error('O limite para imagens é 8 MB por arquivo.');
      return { type:'image', mime:imageFormats.get(ext) };
    }
    throw new Error('Formatos aceitos: TXT, MD, CSV, JSON, JPEG, PNG e WebP.');
  }

  function checkImageHeader(mime, bytes) {
    if (mime === 'image/png') return [137,80,78,71,13,10,26,10].every((v,i)=>bytes[i] === v);
    if (mime === 'image/jpeg') return bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
    const fourcc = offset => String.fromCharCode(...bytes.slice(offset,offset + 4));
    return fourcc(0) === 'RIFF' && fourcc(8) === 'WEBP';
  }

  async function imageSource(file, originalMime) {
    const header = new Uint8Array(await file.slice(0,24).arrayBuffer());
    if (!checkImageHeader(originalMime,header)) throw new Error('O conteúdo não corresponde ao formato da imagem.');
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      try { await image.decode(); }
      catch { throw new Error('Não foi possível abrir a imagem. Confira o arquivo e tente novamente.'); }

      const width = image.naturalWidth;
      const height = image.naturalHeight;
      if (!width || !height || width * height > 50000000) throw new Error('Use uma imagem com até 50 megapixels.');
      const scale = Math.min(1, maxImageSide / Math.max(width,height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1,Math.round(width * scale));
      canvas.height = Math.max(1,Math.round(height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Este navegador não conseguiu preparar a imagem.');
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      let src = canvas.toDataURL('image/webp',0.81);
      if (!src.startsWith('data:image/webp;base64,')) {
        ctx.globalCompositeOperation = 'destination-over';
        ctx.fillStyle = 'white';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        src = canvas.toDataURL('image/jpeg',0.83);
      }
      if (!src.startsWith('data:image/') || !src.includes(';base64,')) throw new Error('Não foi possível converter a imagem.');
      return { mime: src.slice(5,src.indexOf(';')), src };
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function readFile(file, id, info,allowMining,maxRequestBytes) {
    const base = { id, name:file.name, size:file.size, ...info };
    if (info.type === 'image') return {...base, ...await imageSource(file,info.mime)};
    let text;
    try { text = new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()); }
    catch { throw new Error('Salve o texto com codificação UTF-8 e anexe novamente.'); }
    checkTextLimits({size:file.size,name:file.name,text},allowMining,maxRequestBytes);
    if (!text.trim()) throw new Error('O texto está vazio.');
    if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(text)) throw new Error('O arquivo contém dados binários. Envie texto UTF-8.');
    if (info.mime === 'application/json') {
      try { JSON.parse(text); }
      catch { throw new Error('O JSON contém um erro de sintaxe.'); }
    }
    return {...base, text};
  }

  function mount({input,list,status,onChange,trigger,allowMining=false,maxRequestBytes=0}) {
    input.type = 'file';
    input.multiple = true;
    input.accept = accepted;
    status.setAttribute('role','status');
    let disabled = false;
    let nextId = 0;
    const queue = [];
    let attachmentBytes = 0;
    function reserve(file) {
      if (!maxRequestBytes) return 0;
      const bytes = jsonBytes(file) + 1;
      checkCapacity(attachmentBytes + bytes + 1,maxRequestBytes);
      attachmentBytes += bytes;
      return bytes;
    }

    const snapshot = () => queue.filter(row => row.file).map(row => ({...row.file}));
    const busy = () => queue.some(row => !row.file);

    function render() {
      list.replaceChildren();
      list.hidden = !queue.length;
      for (const row of queue) {
        const chip = document.createElement('div');
        chip.className = 'attachment-chip';
        if (row.file?.type === 'image') {
          const img = document.createElement('img');
          img.src = row.file.src;
          img.width = img.height = 38;
          img.alt = '';
          chip.append(img);
        }
        const label = document.createElement('span');
        label.textContent = row.name;
        chip.append(label);
        const detail = document.createElement('small');
        detail.textContent = row.file ? formatSize(row.file.size) : 'Lendo…';
        chip.append(detail);
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.textContent = 'Remover';
        remove.disabled = disabled;
        remove.setAttribute('aria-label','Remover ' + row.name);
        remove.addEventListener('click', () => {
          if (disabled) return;
          const index = queue.indexOf(row);
          if (index < 0) return;
          queue.splice(index,1);
          attachmentBytes -= row.bytes || 0;
          status.textContent = 'Anexo removido.';
          changed();
          const buttons = list.querySelectorAll('button');
          (buttons[Math.min(index,buttons.length-1)] || trigger)?.focus({preventScroll:true});
        });
        chip.append(remove);
        list.append(chip);
      }
    }
    function changed() {
      render();
      onChange?.(snapshot());
    }
    async function addFiles(files) {
      if (disabled || !files.length) return 0;
      const errors = [];
      const pending = [];
      let excess = false;
      for (const file of files) {
        if (!maxRequestBytes && queue.length >= maxFiles) { excess = true; continue; }
        try {
          const info = fileInfo(file,allowMining,maxRequestBytes);
          const id = globalThis.crypto?.randomUUID?.() || 'arquivo-' + Date.now().toString(36) + '-' + (++nextId);
          const row = { id,name:file.name,file:null };
          queue.push(row);
          pending.push({ file,info,row });
        } catch (error) { errors.push(file.name + ' — ' + error.message); }
      }
      if (excess) errors.push('Você pode enviar até quatro arquivos por pedido.');
      status.textContent = pending.length ? 'Lendo os arquivos…' : errors.join(' ');
      changed();
      for (const {file,info,row} of pending) {
        try {
          if (!queue.includes(row)) continue;
          const content = await readFile(file,row.id,info,allowMining,maxRequestBytes);
          if (queue.includes(row)) {
            row.bytes = reserve(content);
            row.file = content;
          }
        } catch (error) {
          const index = queue.indexOf(row);
          if (index >= 0) {
            queue.splice(index,1);
            errors.push(file.name + ' — ' + error.message);
          }
        }
      }
      const count = snapshot().length;
      if (errors.length) status.textContent = errors.join(' ');
      else if (busy()) status.textContent = 'Lendo os arquivos…';
      else status.textContent = count ? count + (count === 1 ? ' arquivo pronto para envio.' : ' arquivos prontos para envio.') : '';
      changed();
      return pending.filter(({row}) => row.file && queue.includes(row)).length;
    }
    input.addEventListener('change', () => {
      const files = Array.from(input.files || []);
      input.value = '';
      addFiles(files);
    });
    return {
      snapshot, busy, addFiles,
      checkPayload(body) {
        if (maxRequestBytes) checkCapacity(jsonBytes(body),maxRequestBytes);
      },
      restore(files) {
        if (disabled || busy() || queue.length || !Array.isArray(files) || (!maxRequestBytes && files.length > maxFiles)) throw new Error('Não foi possível recuperar a seleção de anexos.');
        const ids = new Set();
        const acceptedFiles = [], errors = [];
        for (const file of files) {
          const validText = file?.type === 'text' && typeof file.text === 'string' && [...textFormats.values()].includes(file.mime);
          const validImage = file?.type === 'image' && ['image/webp','image/jpeg'].includes(file.mime) && typeof file.src === 'string' && file.src.startsWith('data:'+file.mime+';base64,');
          if ((!validText && !validImage) || !file.id || ids.has(file.id) || typeof file.name !== 'string' || !Number.isFinite(file.size)) throw new Error('Um anexo do rascunho precisa ser selecionado novamente.');
          ids.add(file.id);
          if (validText) {
            try { checkTextLimits(file,allowMining,maxRequestBytes); }
            catch (error) { errors.push(file.name + ' — ' + error.message); continue; }
          }
          acceptedFiles.push(file);
        }
        if (maxRequestBytes) checkCapacity(jsonBytes(acceptedFiles),maxRequestBytes);
        for (const file of acceptedFiles) queue.push({id:file.id,name:file.name,file,bytes:reserve(file)});
        status.textContent = errors.length ? errors.join(' ') : acceptedFiles.length === 1 ? '1 anexo recuperado.' : acceptedFiles.length + ' anexos recuperados.';
        changed();
      },
      clear() {
        queue.splice(0);
        attachmentBytes = 0;
        input.value = '';
        status.textContent = '';
        changed();
      },
      setDisabled(value) {
        disabled = Boolean(value);
        input.disabled = disabled;
        render();
      },
    };
  }
  window.AgencyFiles = Object.freeze({mount,checkTextLimits});
})();
