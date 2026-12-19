(() => {
  'use strict';

  const base = 'orbita-arquivos-v1';
  function createStore(database) {
    let opening;
    const cache = new Map();
    function openDatabase() {
      if (!opening) {
        opening = new Promise((resolve, reject) => {
          const request = indexedDB.open(database, 1);
          request.onupgradeneeded = () => request.result.createObjectStore('files', {keyPath:'id'});
          request.onerror = () => reject(request.error);
          request.onsuccess = () => {
            const db = request.result;
            db.onversionchange = () => { db.close(); opening = null; };
            resolve(db);
          };
        }).catch(error => { opening = null; throw error; });
      }
      return opening;
    }

    async function store(files) {
      if (!files.length) return;
      try {
        const db = await openDatabase();
        await new Promise((resolve, reject) => {
          const tx = db.transaction('files', 'readwrite');
          tx.oncomplete = resolve;
          tx.onabort = tx.onerror = () => reject(tx.error);
          for (const file of files) tx.objectStore('files').put(file);
        });
        for (const file of files) cache.set(file.id, file);
      } catch {
        throw new Error('O navegador não conseguiu guardar os anexos. Verifique o espaço disponível e tente novamente.');
      }
    }

    async function find(id) {
      if (cache.has(id)) return cache.get(id);
      const db = await openDatabase();
      return new Promise((resolve, reject) => {
        const request = db.transaction('files').objectStore('files').get(id);
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          if (request.result) cache.set(id, request.result);
          resolve(request.result);
        };
      });
    }

    async function load(files = []) {
      return Promise.all(files.map(async meta => {
        const file = await find(meta.id);
        if (!file) throw new Error('O arquivo “' + meta.name + '” não está mais neste navegador. Anexe-o em um novo pedido.');
        return file;
      }));
    }
    return {store, find, load, cached:id => cache.get(id), metadata:({id,name,type,mime,size}) => ({id,name,type,mime,size})};
  }

  const legacy = createStore(base);
  window.AgencyAssets = {...legacy, forAccount:id => id ? createStore(base+':'+id) : legacy};
})();
