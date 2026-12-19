(() => {
  'use strict';

  const normal = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const words = value => ' ' + normal(value).replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
  const clone = value => JSON.parse(JSON.stringify(value));
  const money = new Intl.NumberFormat('pt-BR', {style:'currency', currency:'BRL'});
  const specialistRoles = new Set(['Pesquisa','Marca','Social Media','Revisor']);
  const creativeOwners = new Set(['Orquestrador','Copy','Design','Marca','Social Media']);
  const specialistTextLimit = 12000;
  const aliases = new Map();
  const fields = {
    heading:['título','título da capa','headline','heading','chamada principal'],
    cta:['chamada','cta','botão','chamada para ação'],
    copy:['texto','legenda','copy','corpo','caption','bio'],
    tagline:['tagline','slogan','assinatura'],
    tone:['tom','tom de voz','tom da marca','tone'],
    product:['produto','produtos','product','products','sku','id do produto','productIds','coleção','collection'],
    format:['entrega','formato','peça'],
    offer:['oferta','offer'],
    slideCount:['slides','lâminas','quantidade de slides'],
    prices:['preços','mostrar preços','exibir preços','priceVisible'],
  };
  for (const [key, names] of Object.entries(fields)) {
    for (const name of names) aliases.set(normal(name), key);
  }

  function record(key, value, result) {
    const field = aliases.get(normal(key));
    if (!field || (!['string','number'].includes(typeof value) && !(field === 'prices' && typeof value === 'boolean'))) return;
    const clean = String(value).trim().replace(/^["“](.*)["”]$/s, '$1').trim();
    if (!clean) return;
    if (field === 'product') result.products.push(clean);
    else result.fields[field] = clean.slice(0, field === 'copy' ? 4000 : 450);
  }

  function readLines(text, result) {
    for (const line of text.split(/\r?\n|[ \t]*[;.!?][ \t]+(?=(?:\*\*)?[\p{L} ][\p{L} ]{1,24}:)|;[ \t]*(?=[\p{L} ][\p{L} ]{1,20}:)/u)) {
      const match = line.replace(/^\s*(?:[-*#>]\s+)+/, '').replace(/\*\*/g, '').match(/^\s*([^:=]{1,40})\s*[:=]\s*(.+)$/);
      if (match) record(match[1], match[2], result);
    }
    for (const match of text.matchAll(/\b(t[ií]tulo(?: da capa)?|headline|chamada(?: principal)?|bot[aã]o|cta|legenda|texto|bio)\s*(?:(?:para|por|como|ser[aá])\s*)?[:=]?\s*["“]([^"”\n]+)["”]/gi)) {
      record(match[1], match[2], result);
    }
    const quotedBio = text.match(/\bbio(?:\s+(?:literal|exata|para|por|como))?[ \t]*[:=]?[ \t]*["“]([^"”]+)["”]/i);
    if (quotedBio) record('bio', quotedBio[1], result);
    const naturalTone = text.match(/\b(?:adote|use|aplique|quero)\s+(?:(?:um|o)\s+)?tom(?: de voz)?\s+(?:mais\s+)?([^,;.!?\n]{2,85})/i);
    if (naturalTone && !result.fields.tone) record('tom', naturalTone[1], result);
  }

  const counts = ['zero','um','dois','três','quatro','cinco','seis','sete','oito','nove','dez','onze','doze'].map(normal);
  function slideQuantity(text, field) {
    const match = normal(text).match(/\b(\d+|zero|um|uma|duas|dois|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze)\s+(?:slides?|laminas?|cards?)\b/);
    const value = normal(match?.[1] ?? field);
    if (!value) return null;
    if (/^\d+$/.test(value)) return Number(value);
    return value === 'uma' ? 1 : value === 'duas' ? 2 : counts.indexOf(value);
  }

  function priceChoice(text, field) {
    const value = normal(text);
    if (/\b(sem(?: (?:inclu\w*|exib\w*|mostr\w*|coloc\w*))?|ocult\w*|escond\w*|remov\w*|retir\w*|tir[ae]|nao (?:quero |precisa )?(?:inclu\w*|exib\w*|mostr\w*|coloc\w*|quero))\s+(?:(?:os?|nenhum|qualquer)\s+)?(?:precos?|valor(?:es)?)\b|\bprecos? ocultos?\b/.test(value)) return false;
    if (/\b(com|exib\w*|mostr\w*|inclu\w*|adicione|coloque)\s+(?:(?:os?|seus)\s+)?(?:precos?|valor(?:es)?)\b/.test(value)) return true;
    if (/^(nao|ocultar|sem|false)$/.test(normal(field))) return false;
    if (/^(sim|mostrar|exibir|com|true)$/.test(normal(field))) return true;
    return null;
  }

  const pricePattern = /(?:R\$\s*[\d.,]*\d|\b\d+(?:[.,]\d+)?\s+reais\b)/i;
  function hideAmounts(text) {
    const amount = /[ \t]*(?:[·|–—-][ \t]*)?(?:(?:a partir de|por(?: apenas)?|por somente|apenas|custa|preço de|preço:?|valor de)[ \t]*)?(?:R\$\s*[\d.,]*\d|\b\d+(?:[.,]\d+)?\s+reais\b)([.,;!?]+)?/gi;
    return String(text ?? '').replace(amount, (_, punctuation, offset, source) => {
      const before = source.slice(0,offset).trimEnd();
      return !before || /[.,;!?]$/.test(before) ? '' : punctuation || '';
    }).replace(/[ \t]+([,.;!])/g,'$1').replace(/^[ \t]*[.,;·|–—-]+[ \t]*/gm,'').trim();
  }

  const carousel = draft => draft.kind === 'instagram' && /carrossel/i.test(draft.title);
  function slideProductId(slide, fallback, products, allowedIds) {
    const title = words(slide.title), body = words(slide.body);
    const mentioned = products.filter(p => {
      const name = words(p.name), sku = words(p.id);
      return name.trim() && (title === name || (name.trim().length >= 3 && (title.includes(name) || body.includes(name))) ||
        title === sku || body.includes(words('SKU ' + p.id)));
    });
    const outside = mentioned.find(p => !allowedIds.includes(p.id));
    if (outside) throw new Error('O slide cita um produto fora da seleção: ' + outside.name + '.');
    const stated = String(slide.productId ?? '').trim() || null;
    if (!allowedIds.length) {
      if (stated) throw new Error('O slide editorial cita um produto sem referência no catálogo: ' + stated + '.');
      return '';
    }
    let id;
    if (mentioned.length === 1) id = mentioned[0].id;
    else if (mentioned.length > 1) {
      const chosen = mentioned.find(p => String(p.id) === stated);
      if (!chosen) throw new Error('O slide menciona vários produtos e não identifica qual foto usar: ' + slide.title + '.');
      id = chosen.id;
    } else {
      id = stated === null ? fallback : products.find(p => String(p.id) === stated)?.id;
    }
    if (!allowedIds.includes(id)) throw new Error('O slide cita um produto fora da seleção: ' + (id ?? stated ?? slide.title) + '.');
    return id;
  }

  function requiresStock(text) {
    const value = normal(text);
    if (/\b(inclu\w*|tambem|mesmo|inclusive)\s+(?:os?\s+)?(?:esgotad\w*|sem estoque)|\bdisponiveis e (?:os )?esgotados\b/.test(value)) return false;
    return /\b(em estoque|com estoque|disponiveis|sem (?:os )?esgotados|se (?:ele |ela |o produto )?(?:estiver |estiverem |for |foram )?disponivel|(?:apenas|somente) (?:o )?(?:produto )?disponivel)\b/.test(value);
  }

  function editorialSlides(draft,previous,count,request) {
    const fashion = /\b(roupas?|moda|looks?|estilo|vestir|vestuario)\b/.test(normal([request,draft.copy,draft.heading].join(' ')));
    const examples = fashion ? [
      ['Comece pela ocasião','Pense onde você vai e como quer se sentir ao chegar.'],
      ['Escolha uma peça de partida','Monte o restante do look a partir dela.'],
      ['Repita uma cor','Um detalhe no mesmo tom aproxima as partes da composição.'],
      ['Experimente outras proporções','Observe como o comprimento muda o conjunto.'],
      ['Crie contraste','Combine superfícies lisas e texturas que chamem a atenção.'],
      ['Ajuste o caimento','Veja a composição em movimento, além do espelho.'],
      ['Pense nas camadas','Experimente a combinação com uma camada a mais ou a menos.'],
      ['Varie os acessórios','Mude apenas um detalhe e compare o efeito.'],
      ['Reaproveite o que você usa','Teste uma nova combinação com peças conhecidas.'],
      ['Compare duas versões','Guarde a que combina melhor com a sua rotina.'],
      ['Faça a sua escolha','Use estas ideias como ponto de partida para se vestir à sua maneira.']
    ] : [
      ['Por onde começar','O que mais importa para você nesse tema?'],
      ['Observe os detalhes','Compare os elementos que chamam a sua atenção.'],
      ['Leve para a prática','Escolha uma ideia para experimentar na sua rotina.'],
      ['Compare alternativas','O que muda quando você faz uma escolha diferente?'],
      ['Pense no contexto','Considere quando e onde a ideia faz mais sentido.'],
      ['Faça uma pergunta','O que você gostaria de entender melhor?'],
      ['Mude o ponto de vista','Repare no que ganha destaque visto de outro ângulo.'],
      ['Escolha uma referência','Guarde um exemplo que ajude a lembrar dessa ideia.'],
      ['Experimente uma variação','Mude um detalhe de cada vez para comparar o resultado.'],
      ['Volte à sua escolha','Vale manter a primeira ideia ou experimentar outra?'],
      ['Compartilhe a sua leitura','Qual detalhe você levaria para o dia a dia?']
    ];
    return Array.from({length:count},(_,i) => {
      const old = previous[i];
      if (old) return {...old,productId:''};
      const [title,body] = i ? examples[i-1] : [draft.heading,draft.copy];
      return {title,body,productId:''};
    });
  }

  function prepareSlides(draft, context, size, products, request) {
    if (!carousel(draft)) return;
    const ids = draft.productIds;
    const sourceIds = context?.productIds || ids;
    const inherited = draft.slides?.length ? draft.slides : context?.slides || [];
    const count = size ?? (inherited.length || ids.length || 3);
    if (count < 1 || count > 12) throw new Error('Escolha uma quantidade entre 1 e 12 slides para o carrossel.');
    if (!ids.length) {
      draft.slides = editorialSlides(draft,inherited,count,request);
      return;
    }
    const previous = inherited.map((slide, i) => ({...slide, productId:slideProductId(slide,sourceIds[i % sourceIds.length],products,sourceIds)}));
    const reordered = sourceIds.join() !== ids.join();
    const available = [...previous];
    const oldCover = products.find(p => p.id === sourceIds[0]);
    const newCover = products.find(p => p.id === ids[0]);
    if (reordered && oldCover && newCover && context?.heading === oldCover.name && draft.heading === context.heading) draft.heading = newCover.name;
    draft.slides = Array.from({length:count}, (_, i) => {
      const wanted = ids[i % ids.length];
      const idx = reordered ? available.findIndex(s => s.productId === wanted) : 0;
      const old = idx < 0 ? null : available.splice(idx,1)[0];
      const productId = old?.productId ?? wanted;
      const product = products.find(p => p.id === productId);
      const name = product?.name || 'Produto da seleção';
      const cycle = Math.floor(i / ids.length);
      const fallback = cycle === 0 ? product?.description || name : cycle === 1 && product?.collection ? 'Coleção ' + product.collection : draft.cta;
      const formerCover = reordered && i > 0 && old?.title === context?.heading;
      const title = i === 0 ? draft.heading : (formerCover ? name : old?.title || name);
      return {productId, title, body:old?.body ?? fallback};
    });
  }

  function finishEditorial(draft, fields, previous) {
    if (fields.omitBannerBody && draft.kind === 'store' && draft.format === 'banner') draft.copy = '';
    if (draft.priceVisible === false) {
      if ([fields.heading,fields.copy,fields.cta,fields.offer].some(value => value && pricePattern.test(value))) throw new Error('O briefing pede para ocultar preços e contém um valor no texto literal. Ajuste uma das orientações.');
      if (pricePattern.test(draft.heading)) draft.heading = hideAmounts(draft.heading) || draft.title;
      if (pricePattern.test(draft.copy)) draft.copy = hideAmounts(draft.copy) || 'Consulte as opções da coleção na loja.';
      if (pricePattern.test(draft.cta)) draft.cta = hideAmounts(draft.cta) || 'Ver na loja';
      for (const slide of draft.slides || []) {
        slide.title = hideAmounts(slide.title) || draft.heading;
        slide.body = hideAmounts(slide.body);
      }
    }
    if (draft.slides?.length) {
      draft.slides[0].title = draft.heading;
      for (const slide of draft.slides) {
        if (slide.body && (normal(slide.body) === normal(draft.cta) || (previous?.cta && normal(slide.body) === normal(previous.cta)))) slide.body = '';
      }
    }
    if (profile(draft) && !fields.copy && previous?.copy !== draft.copy) draft.copy = window.AgencyEngine.fitBio(draft.copy);
  }

  const profile = draft => draft.kind === 'instagram' && /perfil|\bbio\b/i.test(draft.title);

  function generatedBio(copy, fallback) {
    const lines = [];
    let list = false;
    for (const line of copy.split(/\r?\n/)) {
      const label = normal(line).replace(/^[\s#>*_\-•]+/,'').replace(/[*_]/g,'');
      const heading = label.match(/^(?:(?:sugestoes|ideias|nomes) (?:para os |de )?)?(?:destaques|highlights)(?: (?:do perfil|do instagram|sugeridos|recomendados|propostos))?\s*(?::(.*)|$)/);
      if (heading) {
        list = !heading[1]?.trim();
        continue;
      }
      if (list && /^\s*(?:[-*•]|\d+[.)])\s+/.test(line)) continue;
      if (list && line.trim()) list = false;
      lines.push(line);
    }
    return lines.join('\n').trim() || fallback;
  }

  function readJson(value, result, depth = 0) {
    if (!value || typeof value !== 'object' || depth > 10) return;
    for (const [key, item] of Object.entries(value)) {
      if (aliases.get(normal(key)) === 'product' && Array.isArray(item)) {
        for (const product of item) record(key, product?.id ?? product?.name ?? product, result);
      } else if (Array.isArray(value) && item?.id != null) {
        record('produto', item.id, result);
      } else if (typeof item === 'object') {
        readJson(item, result, depth + 1);
      } else {
        record(key, item, result);
      }
    }
  }

  function readCsv(text, result) {
    const header = text.split(/\r?\n/, 1)[0];
    const delimiter = header.includes(';') ? ';' : ',';
    let keys, cells = [], cell = '', quoted = false;
    for (let i = 0; i <= text.length; i++) {
      const ch = text[i];
      if (ch === '"' && i < text.length) {
        if (quoted && text[i + 1] === '"') { cell += '"'; i++; }
        else quoted = !quoted;
      } else if (ch === delimiter && !quoted) {
        cells.push(cell);
        cell = '';
      } else if (ch === undefined || (ch === '\n' && !quoted)) {
        cells.push(cell.trim());
        if (!keys) keys = cells.map(key => normal(key));
        else if (keys[0] === 'campo' || keys[0] === 'field') record(cells[0], cells[1], result);
        else keys.forEach((key, index) => record(key === 'id' ? 'produto' : key, cells[index], result));
        cells = []; cell = '';
      } else cell += ch;
    }
  }

  function parseBrief(request, attachments) {
    const brief = {fields:{}, products:[], sources:[], notes:[], extracted:[], policyLines:[]};
    for (const file of attachments.filter(file => file.type === 'text')) {
      const text = (file.text || '').trim();
      if (!text) continue;
      const doc = {fields:{}, products:[]};
      if (/\.json$/i.test(file.name) || file.mime === 'application/json') readJson(JSON.parse(text), doc);
      else if (/\.csv$/i.test(file.name) || file.mime === 'text/csv') readCsv(text, doc);
      else {
        readLines(text, doc);
        brief.policyLines.push(...text.split(/\r?\n/).filter(line => /^\s*(?:frete|entrega|parcelamento|desconto|garantia|oferta)\s*:/i.test(line)));
        const size = slideQuantity(text, doc.fields.slideCount);
        const visible = priceChoice(text, doc.fields.prices);
        if (size !== null) doc.fields.slideCount = String(size);
        if (visible !== null) doc.fields.prices = String(visible);
      }
      brief.sources.push(file.name);
      const keys = Object.keys(doc.fields).map(key => fields[key][0]);
      if (doc.products.length) keys.push('produtos');
      if (keys.length) brief.extracted.push(file.name + ' · ' + keys.join(', '));
      brief.notes.push(words(text));
      Object.assign(brief.fields, doc.fields);
      brief.products.push(...doc.products);
    }
    const user = {fields:{}, products:[]};
    readLines(request, user);
    for (const sentence of request.split(/[;\n]|\s+e\s+(?=(?:troque|mude|substitua|altere|atualize)\b)/i)) {
      const change = sentence.trim().match(/^(?:por favor[, ]+)?(?:troque|mude|substitua|altere|atualize)\s+(?:o |a |meu |minha )?(texto do bot[aã]o|bot[aã]o|cta|t[ií]tulo(?: da capa)?|legenda|texto|bio)\s+(?:para|por)\s+(.+)$/i);
      if (!change || /^(?:algo|que |um(?:a)? (?:texto|op[çc][ãa]o|vers[ãa]o)|ficar|ser |incluir|destacar|parecer)\b/i.test(change[2])) continue;
      const key = /bot[aã]o/i.test(change[1]) ? 'cta' : change[1];
      const quoted = change[2].match(/^["“]([^"”]+)["”][.!]?$/);
      record(key, quoted ? quoted[1] : change[2], user);
    }
    Object.assign(brief.fields, user.fields);
    if (user.products.length) brief.products = user.products;
    brief.userProducts = user.products;
    return brief;
  }

  function matchProducts(request, brief, products) {
    const matches = (value, list) => list.filter(p => [p.name, p.collection, 'id ' + p.id].some(name => name && value.includes(words(name))));
    const text = words(request);
    const named = products.filter(p => p.name && text.includes(words(p.name)));
    const groups = products.filter(p => p.collection && text.includes(words(p.collection)));
    const codes = [...request.matchAll(/\b(?:sku|id)\s*[:#]?\s+([\p{L}\d][\p{L}\d_-]*)/giu)].map(m => m[1])
      .filter(code => !/^(d[ao]s?|de|deste|desse|para|dois|no|e|é)$/i.test(code));
    const refs = [...(brief.userProducts.length || !named.length ? brief.products : []), ...codes];
    const selected = new Set(), missing = [];
    for (const ref of refs) {
      for (const part of ref.split(/[,;|]/).map(value => value.trim()).filter(Boolean)) {
        const found = products.filter(p => [p.id,p.name,p.collection].some(value => value != null && normal(value) === normal(part)));
        if (!found.length) missing.push(part);
        found.forEach(p => selected.add(p));
      }
    }
    if (!refs.length && named.length) return {selected:named, missing:[]};
    if (!refs.length && groups.length) return {selected:groups, missing:[]};
    if (!refs.length) {
      for (const note of brief.notes) matches(note, products).forEach(p => selected.add(p));
    }
    if (groups.length && refs.length && /\bcole[cç][aã]o\b/i.test(request)) {
      for (const product of selected) if (!groups.includes(product)) missing.push(product.name + ' (fora da coleção solicitada)');
    }
    return {selected:[...selected], missing:[...new Set(missing)]};
  }

  function checkPrices(text, products) {
    for (const line of text.split(/[\n;]/)) {
      const prices = line.matchAll(/R\$\s*(-?\d[\d.,]*(?:[\u00a0 ]\d{3}(?:,\d{1,2})?)?)|\b(\d+(?:[.,]\d+)?)\s+reais\b/gi);
      for (const match of prices) {
        const prefix = normal(line.slice(0,match.index));
        if (/\b(?:frete (?:gratis|gratuito)|pedidos?|compras?)\s+(?:(?:em|para) (?:compras?|pedidos?) )?(?:acima de|a partir de|superiores a)\s*$/.test(prefix)) continue;
        const raw = (match[1] ?? match[2]).replace(/[.,]+$/, '').replace(/\s/g, '');
        const decimal = /^-?\d+\.\d{1,2}$/.test(raw) ? raw : raw.replace(/\./g, '').replace(',', '.');
        const amount = Number(decimal);
        const lineStart = words(line.slice(0,match.index));
        const suffix = words(line.slice(match.index + match[0].length)).trimStart();
        const after = products.filter(p => ['para ','para a ','para o ','por ','o ','a ',''].some(prep => suffix.startsWith(prep + words(p.name).trimStart())));
        const mentioned = products.map(p => ({p, pos:lineStart.lastIndexOf(words(p.name))})).filter(item => item.pos >= 0).sort((a,b) => b.pos - a.pos);
        const possible = after.length ? after : mentioned.length ? [mentioned[0].p] : products;
        if (!possible.some(p => Number.isFinite(p.price) && Math.round(p.price * 100) === Math.round(amount * 100))) {
          throw new Error('O valor ' + money.format(amount) + ' não confere com o catálogo dos produtos selecionados. Confira o briefing ou atualize o catálogo da loja.');
        }
      }
    }
  }

  function offerClaims(text) {
    const normalized = normal(text);
    const claims = [];
    const pattern = /\b(?:frete (?:gratis|gratuito)|entrega (?:em |em ate |ate )?\d+ (?:horas?|dias?)(?: uteis)?|garantia de \d+ (?:meses|anos?)|\d+\s*x sem juros|\d+\s*% (?:off|de desconto)|desconto de \d+\s*%)/g;
    for (const match of normalized.matchAll(pattern)) {
      const prefix = normalized.slice(0, match.index);
      if (/\b(?:sem|nao(?:\s+[a-z]+){0,3})\s*$/.test(prefix)) continue;
      const base = match[0].replace('frete gratuito','frete gratis').replace(/\s*%/,'%').replace(/\s*x sem/,'x sem');
      const rest = normalized.slice(match.index + match[0].length);
      const limit = rest.match(/^\s+((?:(?:em|para) (?:compras?|pedidos?) )?(?:acima de|a partir de|superiores a)\s+(?:r\$\s*)?\d+(?:[.,]\d+)?)/);
      claims.push({base, limit:limit ? words(limit[1]) : '', label:match[0]});
    }
    return claims;
  }

  function checkOffers(draft, products, brief, request, context, catalog) {
    const given = [brief.fields.offer,brief.fields.copy,brief.fields.heading,brief.fields.cta,catalog.tagline];
    if (context) given.push(context.heading,context.copy,context.cta,...(context.slides || []).map(s => s.body));
    // A direct statement by the merchant supplies an offer. A question or prohibition does not.
    for (const line of [request,...brief.policyLines].join('\n').split(/\r?\n/)) {
      if (!line.includes('?') && /(?:\b(?:anuncie|inclua|destaque|oferecemos|oferece|temos)\b|^\s*(?:frete|entrega|parcelamento|desconto|garantia|oferta)\s*:)/i.test(line)) given.push(line.replace(/^(frete|entrega|garantia):\s*/i,'$1 '));
    }
    const policies = given.flatMap(value => offerClaims(value));
    const selected = products.filter(p => draft.productIds.includes(p.id));
    function verify(text, items) {
      const claims = offerClaims(text);
      for (const claim of claims) {
        const covers = source => source.base === claim.base && source.limit === claim.limit;
        const named = items.filter(p => words(text).includes(words(p.name)));
        const applicable = named.length ? named : items;
        if (policies.some(covers) || (applicable.length && applicable.every(p => offerClaims(p.description).some(covers)))) continue;
        throw new Error('A condição “' + claim.label + '” não tem confirmação para essa peça. Informe a condição completa no campo Oferta do briefing.');
      }
    }
    for (const text of [draft.heading,draft.copy,draft.cta]) verify(text,selected);
    for (const slide of draft.slides || []) verify(slide.title + '\n' + slide.body, selected.filter(p => p.id === slide.productId));
  }

  function canRewrite(key, wordsRequested, context, freeRevision, fields, photo) {
    if (!context) return true;
    if (!freeRevision) return false;
    if (fields.heading || fields.copy || fields.cta || fields.offer || fields.tagline) return false;
    if (fields.tone) return key === 'copy';
    if (/\b(titulo|headline)\b/.test(wordsRequested)) return key === 'heading';
    if (/\b(chamada|botao|cta)\b/.test(wordsRequested)) return key === 'cta';
    if (/\b(legenda|texto|copy|descricao|bio)\b/.test(wordsRequested)) return key === 'copy';
    return !photo;
  }

  function checkSkuMentions(text, selection) {
    const allowed = new Set(selection.map(product => normal(product.id)));
    // A labelled code can include separators (SKU: ABC-12). Ordinary prose such as
    // "o SKU do produto" does not identify an item.
    const group = /\bSKUs?\b[ \t]*([:#=]?[ \t]*["“']?)([\p{L}\p{N}]+(?:[._\/-][\p{L}\p{N}]+)*(?:[ \t]*(?:,|;|\be\b)[ \t]*[\p{L}\p{N}]+(?:[._\/-][\p{L}\p{N}]+)*)*)/giu;
    for (const match of text.matchAll(group)) {
      const codes = match[2].split(/[ \t]*(?:,|;|\be\b)[ \t]*/iu);
      for (const [index, code] of codes.entries()) {
        const labelled = index === 0 && match[1].trim() !== '';
        const looksLikeCode = /[0-9._\/-]/u.test(code) || code === code.toLocaleUpperCase('pt-BR');
        const ordinaryProse = /^(?:d[aeo]s?|n[ao]s?|em|e|ou|para|pelo|pela|dois|é|ser[aá]|se|correto|v[aá]lido|informado|indispon[ií]vel|cadastrado|correspondente|solicitado|original)$/iu.test(code);
        if ((labelled || (!ordinaryProse && (looksLikeCode || index === 0))) && !allowed.has(normal(code))) {
          throw new Error('O SKU ' + code + ' não foi confirmado para esta peça. Importe o produto ou indique um SKU da seleção.');
        }
      }
    }
  }

  function review(drafts, products) {
    for (const draft of drafts) {
      const optionalBody = draft.kind === 'store' && draft.format === 'banner';
      if (!['instagram','store'].includes(draft.kind) || typeof draft.copy !== 'string' || (!optionalBody && !draft.copy.trim()) || ![draft.title, draft.heading, draft.target, draft.cta].every(v => typeof v === 'string' && v.trim())) {
        throw new Error('A peça está incompleta. Confira o título, o texto, o destino e a chamada.');
      }
      if (!Array.isArray(draft.productIds) || (!draft.productIds.length && /(?:página|ficha|post|seção) de produto|vitrine da coleção/i.test(draft.title))) throw new Error('A peça de produto precisa de pelo menos um item do catálogo.');
      if (!draft.productIds.length) {
        const claims = normal([draft.heading,draft.copy,draft.cta,...(draft.slides || []).flatMap(s => [s.title,s.body])].join(' '));
        if (/\b(?:em estoque|ultimas? unidades?|pronta[ -]entrega|\d+ unidades? disponiveis|estoque (?:limitado|disponivel))\b/.test(claims)) throw new Error('A peça declara estoque sem um produto confirmado no catálogo.');
      }
      if (profile(draft) && Array.from(draft.copy).length > 150) throw new Error('A bio tem ' + Array.from(draft.copy).length + ' caracteres. O limite é 150, incluindo espaços, quebras de linha e emojis. Envie uma versão mais curta.');
      const selected = draft.productIds.map(id => {
        const product = products.find(p => p.id === id);
        if (!product) throw new Error('Produto ausente no catálogo: ' + id + '. Atualize a seleção.');
        return product;
      });
      const content = [draft.heading, draft.copy, draft.cta].join('\n');
      checkSkuMentions(content, selected);
      checkPrices(content, selected);
      for (const slide of draft.slides || []) {
        slide.productId = slideProductId(slide, slide.productId, products, draft.productIds);
        const featured = slide.productId == null ? selected : selected.filter(p => p.id === slide.productId);
        if (draft.productIds.length && !featured.length) throw new Error('O slide cita um produto fora da seleção: ' + slide.productId + '.');
        const slideContent = [slide.title,slide.body].filter(Boolean).join('\n');
        checkSkuMentions(slideContent, featured);
        checkPrices(slideContent, featured);
      }
    }
    return drafts.map(d => d.title + (d.productIds.length ? ' · ' + d.productIds.length + ' produto(s) conferido(s)' : profile(d) ? ' · bio e destaques conferidos' : ' · texto editorial conferido')).join('\n');
  }

  function asksForDesign(request) {
    const text = normal(request);
    if (/\b(mantenha|manter|preserv[ae]|mudar somente o texto)\b.{0,15}\b(capa|layout|design|imagem|foto)\b/.test(text)) return false;
    return /\b(layout|enquadramento|composicao (?:visual|grafica)|design|visual|alinhamento|alinhe|reposicione|compacto|compacta|foto|imagem|capa|ilustracao|gravura|serigrafia|tipografia|lettering)\b/.test(text)
      && !/\b(titulo|chamada|texto) (d[ae]|na) capa\b/.test(text);
  }

  function asksForButtonStyle(text) {
    const button = '(?:botao|cta)';
    const style = '(?:estilo|aparencia|visual|contorno|contornado|preenchido|solido|sublinhado|fundo|borda|cor|outline|solid|underline)';
    return new RegExp('\\b(?:' + button + '\\b[^.;!\\n]{0,45}\\b' + style + '|' + style + '\\b[^.;!\\n]{0,45}\\b' + button + ')\\b').test(text);
  }

  function localDesign(draft, request, previous) {
    const text = normal(request);
    const position = /\besquerda\b/.test(text) ? 'esquerda' : /\bdireita\b/.test(text) ? 'direita' : /\b(centro|centraliz\w*)\b/.test(text) ? 'centro' : previous?.position || 'centro';
    const layout = /\bcompact[oa]\b/.test(text) ? 'compacto' : /\beditorial\b/.test(text) ? 'editorial' : previous?.layout || (draft.kind === 'instagram' ? 'compacto' : 'editorial');
    return {layout,position,reason:layout === 'compacto' ? 'Título e imagem reunidos para leitura rápida.' : 'Respiro entre a chamada principal e o texto de apoio.'};
  }

  function textOnlyBanner(request) {
    const text = normal(request);
    return /\b(?:somente|apenas|exclusivamente|so) (?:letras|tipografia|texto)(?=$|[.,;!\n]| (?:sem|e (?:o |um )?(?:cta|botao))\b)/.test(text) ||
      /\b(?:sem|nao (?:use|utilize|inclua|quero)) (?:nenhum[a]? |qualquer )?(?:imagem|imagens|ilustrac(?:ao|oes)|elementos graficos)\b/.test(text);
  }

  function validateDesign(value) {
    if (!value || !['editorial','compacto'].includes(value.layout) || !['centro','esquerda','direita'].includes(value.position) || typeof value.reason !== 'string' || !value.reason.trim()) throw new Error('O agente de Design retornou uma composição inválida.');
    const result = {layout:value.layout, position:value.position, reason:value.reason.trim().slice(0,500)};
    for (const key of ['bannerTreatment','bannerPalette','bannerCta','bannerEmphasis','bannerArtworkBrief']) {
      if (typeof value[key] === 'string') result[key] = value[key];
    }
    if (typeof value.model === 'string' && value.model.trim()) result.model = value.model.trim().slice(0,160);
    if (value.reasoningEffort === 'max') result.reasoningEffort = value.reasoningEffort;
    return result;
  }

  function oracleQuestion(request, context) {
    if (context) return null;
    const prefix = /^\s*or[aá]culo\s*(?:[:,]\s*|$)/i;
    const text = normal(request);
    const localSource = /\b(arquivo|anexo|planilha|briefing|catalogo)\b/.test(text);
    const explicitWeb = /\b(internet|web|google|fontes publicas)\b/.test(text);
    const onlyLocal = /\b(?:apenas|somente|exclusivamente|so)\s+(?:(?:no|na|o|a|do|da|os|nos|meu|minha|nosso|nossa)\s+)*(?:catalogo|arquivo|anexo|planilha|briefing|dados da loja)\b/.test(text);
    const withoutWeb = /\b(?:sem|nao)(?: (?:precisa|preciso|quero|de))?(?: (?:consult\w*|pesquis\w*|busc\w*|busqu\w*|usar?|utiliz\w*|acess\w*))? (?:n[oa] |[oa] |fontes da )?(?:web|internet|google|fontes (?:publicas|externas))\b/.test(text);
    if (withoutWeb || onlyLocal) return null;
    if (prefix.test(request)) {
      const question = request.replace(prefix, '').trim();
      if (/^(?:(?:pesquise|busque|procure|consulte)\s*(?:na web|na internet|no google|em fontes publicas)?\s*(?:sobre|por)?[?!. ]*)?$/.test(normal(question))) return '';
      return question;
    }
    if (localSource && !explicitWeb) return null;
    const web = /\b(internet|web|google|fontes publicas|publicacoes|concorrentes|concorrencia|tendencias (atuais|desta semana)|precos de mercado)\b/.test(text);
    const search = /\b(pesquis\w*|busqu\w*|buscar|procure|procurar|investig\w*|compar\w*|consult\w*|analis\w*|levant\w*|encontre|encontrar|verifiqu\w*)\b/.test(text);
    return web && search ? request : null;
  }

  function researchResult(result) {
    if (!result || typeof result.answer !== 'string' || !result.answer.trim() || !Array.isArray(result.sources)) throw new Error('O Oráculo retornou uma pesquisa incompleta. Tente novamente.');
    const sources = new Map();
    if (!result.sources.length) throw new Error('O Oráculo não confirmou fontes públicas para esta resposta. Tente reformular a pergunta.');
    for (const source of result.sources) {
      let url;
      try { url = new URL(source?.url); } catch { throw new Error('O Oráculo retornou um endereço de fonte inválido. Tente novamente.'); }
      if (!['https:','http:'].includes(url.protocol) || url.username || url.password) throw new Error('O Oráculo retornou um endereço de fonte inválido. Tente novamente.');
      const title = typeof source.title === 'string' && source.title.trim() ? source.title.trim() : url.hostname;
      if (sources.has(url.href)) throw new Error('O Oráculo repetiu uma fonte. Tente novamente para obter referências numeradas corretamente.');
      sources.set(url.href, {title,url:url.href});
    }
    for (const match of result.answer.matchAll(/\[(\d+)\]/g)) {
      if (Number(match[1]) < 1 || Number(match[1]) > sources.size) throw new Error('A resposta menciona uma referência ausente. Tente a pesquisa novamente.');
    }
    return {answer:result.answer.trim(), sources:[...sources.values()], model:typeof result.model === 'string' ? result.model : undefined,
      ...(result.reasoningEffort === 'max' ? {reasoningEffort:'max'} : {})};
  }

  function recordModel(job,result) {
    if (typeof result?.model !== 'string' || !result.model.trim()) return;
    job.model = result.model;
    if (result.reasoningEffort === 'max') job.reasoningEffort = result.reasoningEffort;
  }

  async function execute({request, userRequest, productionBrief, automaticPhoto = false, distinctPhotography = false, assignedAgent, context = null, catalog, attachments = [], onStep, signal, plan, compose, design, research, specialist} = {}) {
    const checkSignal = () => { if (signal?.aborted) throw new DOMException('Pedido interrompido.', 'AbortError'); };
    checkSignal();
    if (assignedAgent && assignedAgent !== 'Oráculo' && !creativeOwners.has(assignedAgent) && !specialistRoles.has(assignedAgent)) {
      throw new Error('O agente escolhido não está disponível.');
    }
    const write = !assignedAgent || creativeOwners.has(assignedAgent) ? compose : undefined;
    const createLayout = !assignedAgent || assignedAgent === 'Design' ? design : undefined;
    const message = String(request || '').trim();
    let creativeRequest = productionBrief || message;
    const question = !assignedAgent || assignedAgent === 'Oráculo' ? oracleQuestion(message, context) : null;
    const oracle = question !== null;
    if (oracle && (!question || !research)) {
      const summary = !question ? 'O que você quer pesquisar em fontes públicas?' : 'A pesquisa em fontes públicas precisa da conexão com o Oráculo. No modo local, posso consultar os produtos do catálogo e os arquivos do briefing.';
      return {title:'Pesquisa com o Oráculo', summary, tasks:[], drafts:[], sources:[]};
    }
    if (oracle) attachments = [];
    const products = catalog?.products ?? [];
    // Earlier versions supply background to Copy and Design. Only new attachments
    // can change this revision's literal text, product selection or cover.
    const currentAttachments = context ? attachments.filter(file => !file.reference) : attachments;
    const brief = parseBrief(message, currentAttachments);
    if (context && userRequest && userRequest.trim() !== message) {
      const literals = parseBrief(userRequest,[]).fields;
      for (const key of ['heading','copy','cta']) {
        if (literals[key]) brief.fields[key] = literals[key];
      }
    }
    const localRequest = !oracle ? message.replace(/^\s*or[aá]culo\s*[:,]\s*/i,'') : message;
    const query = !context && !oracle && window.AgencyEngine.catalogQuestion(localRequest,products);
    const stocked = !query && !oracle && (requiresStock(message) || currentAttachments.some(f => f.type === 'text' && requiresStock(f.text)));
    const {fields} = brief;
    const size = slideQuantity(message, fields.slideCount);
    const prices = priceChoice(message, fields.prices);
    const evidence = matchProducts(message, brief, products);
    if (!oracle && !query && !products.length && (evidence.missing.length || prices === true)) {
      return {title:'Referência de produto',summary:'Importe o produto em Loja e catálogo para usar os dados e preços pedidos.',tasks:[],drafts:[]};
    }
    const locks = window.AgencyEngine.visualLocks(message);
    const reference = normal(message);
    const catalogPhoto = /\b(?:use|usar|prefiro|prefira|volte (?:para|a)) (?:a )?(?:foto|imagem) (?:do catalogo|original do produto)\b|\b(?:nao use|sem usar|nao utilize) (?:a )?(?:foto|imagem) (?:anexad[ao]|em anexo)\b/.test(reference);
    const photo = catalogPhoto || (context && locks.cover) ? null : currentAttachments.find(file => file.type === 'image' && file.id);
    const wantsAttachedPhoto = /\b(?:foto|imagem)\s+(?:que\s+(?:eu\s+)?(?:anexei|enviei)|(?:em\s+)?anexo|anexad[ao]|enviad[ao])\b/.test(reference);
    const optionalPhoto = /\b(?:se (?:houver|tiver|existir)|se (?:eu |voce )?(?:anexar|enviar)|caso (?:haja|tenha)|opcional)\b/.test(reference);
    if (wantsAttachedPhoto && !automaticPhoto && !optionalPhoto && !catalogPhoto && !oracle && !query && !locks.cover && !photo && !context?.referenceImageId) {
      return {title:'Foto de referência',summary:'Anexe a foto ao pedido para usar essa imagem na peça, ou indique que prefere a foto do catálogo.',tasks:[],drafts:[]};
    }
    const userIntent = normal(userRequest || message);
    const buttonStyle = asksForButtonStyle(userIntent);
    const layoutIntent = buttonStyle || /\b(layout|design|alinhamento|enquadramento|composicao visual|alinhe|reposicione)\b/.test(normal(message));
    const visual = automaticPhoto || (buttonStyle || asksForDesign(message)) && (!locks.cover || (layoutIntent && !locks.layout));
    const names = [...new Set(attachments.map(file => file.name))];
    let scoped = !context && !plan && evidence.selected.length ? evidence.selected : products;
    if (stocked) {
      scoped = scoped.filter(p => Number.isFinite(p.stock) && p.stock > 0);
      if (!scoped.length) return {title:'Disponibilidade do catálogo', summary:'Nenhum produto da seleção tem estoque confirmado no catálogo. Atualize o estoque ou escolha outros produtos para a peça.', tasks:[], drafts:[]};
    }
    const guidance = {};
    for (const key of ['tagline','tone']) {
      const setting = fields[key] || context?.brandGuidance?.[key];
      if (typeof setting === 'string' && setting) guidance[key] = setting;
    }
    const catalogForPlan = {...catalog, ...guidance, products:scoped};
    const planner = plan || window.AgencyEngine.plan;
    let planningRequest = localRequest;
    // Attachments supply facts. Only the user's intent can authorize a type of action.
    if (!context && !plan && fields.format && /\b(prepare|crie|monte|gere)\b.*\b(briefing|anexo)\b/.test(normal(message))) {
      const format = normal(fields.format).match(/^(carrossel|bio|post|perfil|vitrine|banner|pagina de produto|secao da loja)$/);
      if (format) planningRequest += '\n' + format[1];
    }
    checkSignal();
    const recipe = oracle ? {
      title:'Pesquisa com o Oráculo', summary:'', drafts:[], tasks:[
        {agent:'Orquestrador',title:'Encaminhar a pergunta de pesquisa'},
        {agent:'Oráculo',title:'Consultar fontes públicas e reunir as referências'},
      ],
    } : await planner(plan ? message : planningRequest, context, catalogForPlan, {attachments, signal, userRequest});
    checkSignal();
    if (!recipe || typeof recipe.title !== 'string' || typeof recipe.summary !== 'string' || !Array.isArray(recipe.tasks) || !Array.isArray(recipe.drafts)) throw new Error('O planejamento retornou uma resposta incompleta.');
    if (query && evidence.missing.length && recipe.title === 'Consulta ao catálogo') recipe.summary = 'Não encontrei no catálogo: ' + evidence.missing.join(', ') + '. Confira o nome ou o SKU do produto.';
    const drafts = clone(recipe.drafts);
    const original = userRequest?.trim();
    const askedCopy = normal(original || message);
    fields.omitBannerBody = /\b(?:sem|(?<!nao )(?:retire|remova|elimine|omita)|nao (?:inclua|use|adicione)) (?:o |um )?(?:texto (?:de apoio|secundario)|subtitulo|paragrafo de apoio)\b|\b(?:somente|apenas|so) (?:o )?titulo e (?:o )?(?:botao|cta|chamada)\b/.test(askedCopy);
    const photographicCarousel = !context && distinctPhotography && drafts.some(carousel);
    if ((drafts.length > 1 || photographicCarousel) && write && original) {
      // Preserve user literals without promoting notes about other pieces or slides to global copy.
      const perPiece = drafts.length > 1 && /\b(?:cada (?:um|uma|peca|post)|primeir[oa] (?:post|peca)|segund[oa] (?:post|peca)|(?:titulos|textos|legendas) (?:propri\w*|diferentes|distint\w*))\b/.test(normal(original));
      const literals = perPiece ? {} : parseBrief(original,currentAttachments).fields;
      for (const field of ['heading','copy','cta']) {
        if (literals[field]) fields[field] = literals[field];
        else delete fields[field];
      }
      if (original !== creativeRequest) {
        const combined = 'Pedido original:\n' + original + '\n\nBriefing da equipe:\n' + creativeRequest;
        creativeRequest = combined.length <= 12000 ? combined : original;
      }
    }
    const explicitRevision = context && (photo || fields.heading || fields.cta || fields.copy || fields.offer || fields.tagline || fields.tone || (size !== null && carousel(context)) || prices !== null || stocked);
    const freeRevision = context && !drafts.length && recipe.title.startsWith('Ajuste de') && /Que parte você quer ajustar/.test(recipe.summary);
    const editIntent = /\b(deixe|ponha|substitua|alter\w*|ajust\w*|corrij\w*|quero|troqu\w*|preciso|us[ea]|refa\w*|reescrev\w*|mude|mudar|destaque|melhor\w*|ger[ea]|transform\w*|redij\w*|revise|mais|menos|inclua|adicione|retire|tire)\b/.test(normal(message));
    if (!plan && (explicitRevision || visual || (write && editIntent)) && freeRevision && !/\b(x1|noticias|clima|apague|publique|delete|trafego pago)\b/.test(normal(message))) {
      const draft = {};
      for (const key of ['kind','format','title','heading','copy','cta','target','priceVisible','productIds','highlights','slides','design','referenceImageId','postComposition']) {
        if (context[key] !== undefined) draft[key] = clone(context[key]);
      }
      drafts.push(draft);
      recipe.summary = 'Preparei uma nova versão de “' + context.title + '” com o material do pedido.';
    }
    for (const draft of drafts) {
      if (fields.omitBannerBody && draft.kind === 'store' && draft.format === 'banner') draft.copy = '';
      if (stocked) {
        draft.productIds = draft.productIds.filter(id => scoped.some(p => p.id === id));
        if (!draft.productIds.length) return {title:'Disponibilidade do catálogo', summary:'Os produtos dessa peça estão sem estoque confirmado. Escolha outro produto para montar a versão.', tasks:[], drafts:[]};
      }
      if (context && size !== null && carousel(draft) && !/\b(texto|legenda|copy|cta|botao|chamada|titulo|headline)\b/.test(normal(message))) {
        for (const key of ['heading','copy','cta']) draft[key] = context[key];
      }
      if (prices !== null) draft.priceVisible = prices;
      prepareSlides(draft, context, size, products, message);
    }
    const plannedJobs = recipe.tasks.map(({agent,title}) => ({agent,title}));
    // A button's finish changes its layout. Editing its label remains a copy revision.
    const copyIntent = userIntent.replace(/\b(?:preserv\w*|mantenha|manter|conserve|inalterad\w*|sem (?:alterar|mudar|trocar))\b[^.;!\n]*?(?=$|[.;!\n]|\b(?:mas|e (?:alter\w*|mude|troc?\w*|reescrev\w*|ajust\w*))\b)/g,' ');
    const changeLabel = /\b(?:texto|titulo|legenda|rotulo|redacao|reescrev\w*|renome\w*)\b/.test(copyIntent);
    const needsText = !context || (freeRevision && (!visual || (buttonStyle ? changeLabel : /\b(texto|titulo|legenda|cta|chamada|redacao)\b/.test(copyIntent))) && ['heading','copy','cta'].some(key => canRewrite(key,copyIntent,context,freeRevision,fields,photo)));
    const order = ['Orquestrador','Pesquisa','Marca','Copy','Design','Social Media','Revisor'];
    function addJob(agent, title) {
      if (plannedJobs.some(j => j.agent === agent)) return;
      const index = plannedJobs.findIndex(j => order.indexOf(j.agent) > order.indexOf(agent));
      plannedJobs.splice(index < 0 ? plannedJobs.length : index, 0, {agent,title});
    }
    if (drafts.length) {
      if (brief.sources.length) addJob('Pesquisa', 'Conferir as referências anexadas');
      if (fields.tagline || fields.tone) addJob('Marca', 'Aplicar as referências da marca');
      if ((write && needsText) || fields.heading || fields.copy || fields.cta || fields.offer) addJob('Copy', 'Preparar o texto da peça');
      if (photo || createLayout || visual) addJob('Design', 'Definir a composição e a capa da peça');
      addJob('Revisor', 'Conferir peças e produtos no catálogo');
    }
    const ownerJob = assignedAgent && (plannedJobs.find(job => job.agent === assignedAgent) ||
      {agent:assignedAgent,title:drafts.length ? 'Preparar a entrega' : recipe.title});
    const jobs = (ownerJob ? [ownerJob] : plannedJobs).map(job =>
      ({...job,state:'queued',output:'',startedAt:null,finishedAt:null}));
    const snapshot = () => ({title:recipe.title, tasks:clone(jobs), drafts:[]});
    const notify = () => onStep?.(snapshot());
    const selected = products.filter(p => drafts.some(d => d.productIds?.includes(p.id)));
    let summary = recipe.summary;
    if (!assignedAgent && drafts.length && !write && brief.sources.length && !fields.copy && /\b(?:pesquisa|relatorio) (?:que anexei|anexad[oa]|em anexo)\b/.test(normal(message))) {
      summary += ' A prévia local usa o catálogo. Para incorporar uma conclusão da pesquisa à redação, informe o trecho no campo Texto ou execute o pedido com Copy conectado.';
    }
    let researchData;

    async function step(job, agent = job.agent) {
      switch (agent) {
        case 'Orquestrador':
          if (oracle) return 'Pergunta encaminhada ao Oráculo: ' + question;
          return drafts.length ? 'Entregas: ' + drafts.map(d => d.target).join(' e ') + '. Equipe: ' + jobs.filter(j => j.agent !== agent).map(j => j.agent).join(', ') + '.' : summary;
        case 'Oráculo':
          if (!oracle) throw new Error('Para iniciar uma pesquisa pública, envie uma pergunta ao Oráculo.');
          researchData = researchResult(await research({question,signal}));
          checkSignal();
          recordModel(job,researchData);
          summary = researchData.answer;
          return summary + (researchData.sources.length ? '\nFontes: ' + researchData.sources.map(s => s.title).join(' · ') : '');
        case 'Pesquisa':
          if (drafts.length && evidence.missing.length) throw new Error('Não encontrei no catálogo: ' + evidence.missing.join(', ') + '. Importe esses produtos ou ajuste a referência.');
          return (drafts.length ? selected.map(p => p.name + ' · ' + (Number.isFinite(p.price) ? money.format(p.price) : 'preço não informado')).join('\n') : summary)
            + (brief.sources.length ? '\nArquivos consultados: ' + brief.sources.join(', ') + '.' : '')
            + (brief.extracted.length ? '\nCampos lidos: ' + brief.extracted.join(' / ') + '.' : '');
        case 'Marca':
          if (context && fields.tone && !write && !fields.copy) {
            for (const draft of drafts) {
              const names = draft.productIds.map(id => products.find(p => p.id === id)?.name).filter(Boolean).join(', ');
              const phrase = window.AgencyEngine.collectionLines(catalogForPlan,names);
              const lines = draft.copy.split('\n');
              const index = lines.findIndex(line => /^(Produtos em destaque: |Para conhecer de perto: |Seleção da marca: |Explore )/.test(line));
              if (index < 0) throw new Error('Para ajustar o tom de um texto livre, use Copy conectado ou informe o novo conteúdo em “Texto:”.');
              lines[index] = phrase;
              draft.copy = lines.join('\n');
            }
          }
          if (fields.tagline) {
            for (const draft of drafts) {
              if (draft.copy.includes(fields.tagline)) continue;
              const previous = context?.brandGuidance?.tagline || context?.brand?.tagline;
              draft.copy = previous && draft.copy.includes(previous) ? draft.copy.replace(previous, fields.tagline) : fields.tagline + '\n' + draft.copy;
            }
          }
          return [catalogForPlan.name, catalogForPlan.tone, catalogForPlan.tagline].filter(Boolean).join(' · ') || 'A referência de tom para esta peça é o briefing do pedido.';
        case 'Copy':
          if (write && needsText) {
            const written = await write({drafts:clone(drafts), request:creativeRequest, catalog:catalogForPlan,
              attachments, signal, context, ...(assignedAgent ? {agent:assignedAgent} : {})});
            checkSignal();
            if (!Array.isArray(written) || written.length !== drafts.length) throw new Error('A redação retornou um número incorreto de peças.');
            for (const [index, draft] of drafts.entries()) {
              const candidate = written[index];
              if (!candidate || typeof candidate !== 'object') throw new Error('A redação retornou uma peça incompleta.');
              for (const key of ['heading','copy','cta']) {
                if (!canRewrite(key, copyIntent, context, freeRevision, fields, photo)) continue;
                if (context && (size !== null || prices !== null) && !/\b(titulo|legenda|texto|cta|chamada)\b/.test(normal(message))) continue;
                const optionalBody = key === 'copy' && draft.kind === 'store' && draft.format === 'banner';
                if (typeof candidate[key] !== 'string' || (!optionalBody && !candidate[key].trim())) throw new Error('A redação retornou um campo de texto vazio.');
                const value = candidate[key].trim();
                draft[key] = key === 'copy' && profile(draft) && draft.highlights?.length && !fields.copy ? generatedBio(value, draft.copy) : value;
              }
              if (carousel(draft) && canRewrite('slides', copyIntent, context, freeRevision, fields, photo) && Array.isArray(candidate.slides)) {
                draft.slides = draft.slides.map((base,i) => {
                  const slide = candidate.slides[i];
                  if (!slide || typeof slide.title !== 'string' || !slide.title.trim()) return base;
                  const body = typeof slide.body === 'string' ? slide.body : base.body;
                  const productId = slideProductId({...slide,body},base.productId,products,draft.productIds);
                  const title = slide.title.trim();
                  if (i === 0 && photographicCarousel && !fields.heading) draft.heading = title;
                  return {productId,title,body};
                });
              }
              recordModel(draft,candidate);
              recordModel(job,candidate);
            }
          }
          for (const draft of drafts) {
            if (fields.heading) draft.heading = fields.heading;
            if (fields.cta) draft.cta = fields.cta;
            if (fields.copy) draft.copy = fields.copy;
            if (fields.offer && !draft.copy.includes(fields.offer)) draft.copy += '\n' + fields.offer;
            if (fields.tagline && !fields.copy && !draft.copy.includes(fields.tagline)) draft.copy = fields.tagline + '\n' + draft.copy;
            finishEditorial(draft,fields,context);
          }
          return drafts.map(d => '“' + d.heading + '” · ' + d.cta).join('\n');
        case 'Design': {
          const changedComposition = d => !context || (!locks.layout && (photo || visual || (d.productIds || []).join() !== (context.productIds || []).join()));
          const toDesign = drafts.filter(changedComposition);
          let proposals = [];
          if (createLayout && toDesign.length) {
            proposals = await createLayout({drafts:clone(toDesign), request:creativeRequest, catalog:catalogForPlan,
              attachments, signal, context, ...(assignedAgent ? {agent:assignedAgent} : {})});
            checkSignal();
            if (!Array.isArray(proposals) || proposals.length !== toDesign.length) throw new Error('O agente de Design retornou um número incorreto de composições.');
            proposals = proposals.map(validateDesign);
            recordModel(job,proposals[0]);
          }
          for (const draft of drafts) {
            const index = toDesign.indexOf(draft);
            const previous = context?.design;
            if (index < 0 && previous) draft.design = clone(previous);
            else draft.design = proposals[index] || localDesign(draft, index >= 0 ? message : '', previous);
            const banner = draft.kind === 'store' && draft.format === 'banner';
            const textOnly = banner && textOnlyBanner(userRequest || message);
            if (draft.design.bannerTreatment === 'art-led' && (textOnly || automaticPhoto || photo || catalogPhoto)) {
              if (textOnly) draft.design.bannerTreatment = 'type-led';
              else delete draft.design.bannerTreatment;
              delete draft.design.bannerArtworkBrief;
            }
            const priorGraphic = previous?.bannerTreatment === 'art-led' && context.referenceImageId;
            const keepGraphic = locks.cover || /\b(?:preserv\w*|mantenha|conserve) (?:a |a mesma )?(?:arte|ilustracao)\b/.test(userIntent) ||
              buttonStyle && !/\b(?:troque|refaca|substitua|transforme|ajuste|gere) (?:tambem )?(?:a |uma )?(?:arte|ilustracao)\b/.test(userIntent);
            if (priorGraphic && keepGraphic && !textOnly && !automaticPhoto && !photo && !catalogPhoto) {
              draft.design.bannerTreatment = 'art-led';
              draft.design.bannerArtworkBrief = previous.bannerArtworkBrief;
            }
            const graphic = banner && draft.design.bannerTreatment === 'art-led';
            const newGraphic = graphic && (!priorGraphic || !keepGraphic && draft.design.bannerArtworkBrief &&
              draft.design.bannerArtworkBrief !== previous?.bannerArtworkBrief);
            if (newGraphic || automaticPhoto || (banner && textOnly)) delete draft.referenceImageId;
            else if (catalogPhoto) delete draft.referenceImageId;
            else if (photo) draft.referenceImageId = photo.id;
            else if (banner && priorGraphic && !graphic) delete draft.referenceImageId;
            else if (context?.referenceImageId && draft.productIds?.[0] === context.productIds?.[0]) draft.referenceImageId = context.referenceImageId;
          }
          return drafts.map(d => d.target + ' · ' + d.design.layout + ' · ' + d.design.position + ' · ' + d.design.reason + ' Capa: ' +
            (automaticPhoto ? 'fotografia a produzir' : photo?.name || (d.referenceImageId ? 'referência da versão anterior' :
              products.find(p => p.id === d.productIds?.[0])?.name || (d.productIds?.length ? 'imagem indisponível' : 'composição editorial')))).join('\n');
        }
        case 'Social Media':
          return drafts.filter(d => d.kind === 'instagram').map(d => d.title + ' · ' + d.copy + '\n' + d.cta).join('\n');
        case 'Revisor':
          if (recipe.reviewOnly && context) {
            const inspected = clone(context);
            const result = review([inspected],products);
            checkOffers(inspected,products,brief,message,null,catalogForPlan);
            summary = result + (inspected.productIds?.length ? '. Conferi os dados da peça com o catálogo. ' : '. Conferi a versão editorial. ') + (context.approvedAt ? 'Esta versão já está aprovada.' : 'Esta versão aguarda aprovação.');
            return summary;
          }
          if (evidence.missing.length) throw new Error('Referências ausentes no catálogo: ' + evidence.missing.join(', ') + '.');
          if (drafts.length && pricePattern.test(message)) checkPrices(message, selected);
          for (const draft of drafts) finishEditorial(draft,fields,context);
          if (stocked) {
            const texts = drafts.flatMap(d => [d.heading,d.copy,d.cta]).map(words);
            const missing = products.find(p => {
              const name = words(p.name);
              return (!Number.isFinite(p.stock) || p.stock <= 0) && texts.some(text => text === name || (name.trim().length >= 3 && text.includes(name)));
            });
            if (missing) throw new Error('O texto cita ' + missing.name + ', que está sem estoque confirmado. Revise a seleção antes de usar a peça.');
          }
          const outcome = review(drafts, products);
          for (const draft of drafts) {
            checkOffers(draft,products,brief,message,context,catalogForPlan);
            if (!automaticPhoto && !catalogPhoto && !photo && context?.slidePhotography?.length &&
                draft.slides?.length === context.slides?.length &&
                draft.slides.every((slide,index) => slide.productId === context.slides[index].productId)) {
              draft.slidePhotography = clone(context.slidePhotography);
            }
          }
          return outcome;
        default:
          throw new Error('Especialista indisponível nesta execução: ' + agent + '.');
      }
    }

    function specialistEvidence(role, output) {
      const facts = [output];
      if (role === 'Pesquisa' || role === 'Revisor') {
        const scope = context ? products.filter(item => context.productIds?.includes(item.id) || selected.includes(item)) : selected;
        if (scope.length) facts.push('Dados do catálogo:', ...scope.map(item =>
          item.name + ' · SKU ' + item.id + ' · ' + (Number.isFinite(item.price) ? money.format(item.price) : 'preço indisponível') +
          ' · ' + (Number.isFinite(item.stock) ? item.stock + ' em estoque' : 'estoque indisponível')));
      }
      if (role === 'Pesquisa') {
        for (const file of currentAttachments) {
          if (file.type === 'text' && file.text?.trim()) facts.push('Trecho de ' + file.name + ': ' + file.text.trim().slice(0,2000));
        }
      }
      if (role === 'Social Media' || role === 'Revisor') {
        const pieces = recipe.reviewOnly && context ? [context] : drafts.filter(item => role === 'Revisor' || item.kind === 'instagram');
        for (const piece of pieces) {
          facts.push([piece.title,piece.heading,piece.copy,piece.cta,...(piece.slides || []).map(slide => slide.title + ' · ' + slide.body)].filter(Boolean).join('\n'));
        }
      }
      return facts.filter(Boolean).join('\n').trim().slice(0,specialistTextLimit);
    }

    async function executeAssigned(job) {
      if (!drafts.length || oracle || recipe.reviewOnly) return step(job);
      // The assigned agent owns the whole delivery. Keep local fact checking and
      // rendering in its task, even when the old recipe listed them as agents.
      const outputs = new Map();
      for (const stage of ['Pesquisa','Marca','Copy','Design','Revisor']) {
        checkSignal();
        const output = await step(job,stage);
        outputs.set(stage,output);
      }
      if (job.agent === 'Social Media') return step(job);
      return [outputs.get(job.agent),outputs.get('Copy')]
        .filter((output,index,all) => output && all.indexOf(output) === index).join('\n\n');
    }

    for (const job of jobs) {
      job.state = 'running';
      job.startedAt = Date.now();
      try {
        checkSignal();
        await notify();
        // Yield the main thread so controls and progress can repaint, including in background tabs.
        if (typeof document !== 'undefined') {
          if (globalThis.scheduler?.yield) await globalThis.scheduler.yield();
          else await new Promise(resolve => setTimeout(resolve, 0));
        }
        checkSignal();
        job.output = assignedAgent ? await executeAssigned(job) : await step(job);
        if (specialist && specialistRoles.has(job.agent) && (!assignedAgent || !job.model)) {
          checkSignal();
          const note = await specialist({role:job.agent,request:(original || message).slice(0,specialistTextLimit),
            evidence:specialistEvidence(job.agent,job.output),signal});
          checkSignal();
          if (note?.role !== job.agent || typeof note.answer !== 'string' || !note.answer.trim() || typeof note.model !== 'string' ||
              !note.model.trim() || note.reasoningEffort !== 'max') {
            throw new Error(job.agent + ' não confirmou o parecer com o Astra em raciocínio máximo.');
          }
          recordModel(job,note);
          job.output = [job.output,note.answer.trim()].filter(Boolean).join('\n\n');
          if ((job.agent === 'Pesquisa' && query) || (job.agent === 'Revisor' && recipe.reviewOnly)) {
            summary += '\n\n' + note.answer.trim();
          }
        }
        if (names.length && job.agent !== 'Pesquisa') job.output += '\nAnexos do pedido: ' + names.join(', ') + '.';
        job.state = 'done';
        job.finishedAt = Date.now();
        await notify();
        checkSignal();
      } catch (cause) {
        const error = cause instanceof Error ? cause : new Error(String(cause));
        job.state = 'failed';
        job.output = error.message;
        job.finishedAt = Date.now();
        error.run = snapshot();
        // A broken progress listener must not discard the original failure or its task history.
        try { await notify(); } catch {}
        throw error;
      }
    }
    for (const draft of drafts) {
      if (Object.keys(guidance).length) draft.brandGuidance = {...guidance};
      if (!catalogPhoto && context?.referenceImageId && !draft.referenceImageId && draft.productIds?.[0] === context.productIds?.[0]) draft.referenceImageId = context.referenceImageId;
      if (names.length || context?.sourceNames) draft.sourceNames = [...new Set([...(context?.sourceNames || []),...names])];
    }
    const result = {title:recipe.title, summary, tasks:clone(jobs), drafts};
    if (researchData) Object.assign(result,{sources:researchData.sources,model:researchData.model,
      ...(researchData.reasoningEffort ? {reasoningEffort:researchData.reasoningEffort} : {})});
    return result;
  }
  window.AgencyTasks = Object.freeze({execute,hideAmounts});
})();
