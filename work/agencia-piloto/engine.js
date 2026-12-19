(() => {
  "use strict";

  const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

  function normalize(value) {
    return String(value ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

  function mentions(text, term) {
    const words = normalize(term);
    return Boolean(words) && (" " + text + " ").includes(" " + words + " ");
  }

  function useProduct(product) {
    return typeof product.stock !== "number" || product.stock > 0;
  }

  function requestedProducts(text, products, fallbackIds) {
    const named = products.filter(product => mentions(text, product.name) ||
      (product.id && mentions(text, "id " + product.id)));
    if (named.length) return named;

    const collections = products.filter(product => mentions(text, product.collection));
    if (collections.length) return collections;

    const matchingContext = (fallbackIds ?? [])
      .map(id => products.find(product => product.id === id))
      .filter(Boolean);
    if (matchingContext.length) return matchingContext;

    const available = products.filter(useProduct);
    return available.length ? available : products;
  }

  function onlyInstagramRequested(request) {
    const original = normalize(request);
    const isolated = String(request ?? "").split(/[.!?;\n]/).map(normalize).some(clause =>
      /^(?:design )?(?:(?:agora|entao|por favor) ){0,2}(?:(?:crie|criar|faca|faz|refaca|monte|prepare|entregue|quero) )?(?:so|somente|apenas) (?:(?:[oa]s?|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nov[oa]s?|\d+) ){0,5}(?:posts?|publicac(?:ao|oes)|carrossel|carrosseis|instagram)\b/.test(clause));
    const onlyEarlierPosts = /^(?:(?:agora|entao|por favor) )*(?:faz|faca|refaz|refaca|crie|monte) (?:cada post|(?:os |esses )?posts)\b/.test(original) &&
      !/\b(?:crie|faca|monte|prepare|entregue|e) (?:um |o |outro |novo )?(?:banner|vitrine|site)\b/.test(original);
    return isolated || onlyEarlierPosts ||
      postRequested(original) && /\b(?:nao (?:crie|criar|faca|fazer)|sem (?:criar|fazer|novo)) (?:um |o )?(?:banner|vitrine)\b/.test(original);
  }

  function getTargets(text, original) {
    const storeText = text.replace(/\b(?:foto|fotografia|imagem|capa|arte) (?:do|da) (?:banner|vitrine)\b/g,"");
    const wantsStore = /\b(vitrine|site|secao|banner|home|pagina inicial|pagina (?:d[eo] |para (?:o |um )?)produto|pagina d[ae] colecao|landing)\b/.test(storeText) ||
      /\bloja e\b|\be (?:a |uma )?loja\b/.test(storeText);
    const wantsInstagram = /\b(instagram|bio|destaques|carrossel|carrosseis|post|posts|publicacao|legenda|perfil|feed|social)\b/.test(text);
    const exclusion = "(?:sem|exceto|nao)(?: (?:alterar|mexer|publicar|incluir|usar|criar|altere|inclua|publique|use|crie))? (?:no |na |a |o |para (?:a |o )?)?";
    const skipInstagram = new RegExp("\\b" + exclusion + "(?:instagram|carrossel|post|feed)\\b").test(text);
    const skipStore = onlyInstagramRequested(original || text) || new RegExp("\\b" + exclusion + "(?:loja|site|vitrine)\\b").test(text);
    return [((wantsStore || !wantsInstagram) && !skipStore) && "store", (wantsInstagram && !skipInstagram) && "instagram"].filter(Boolean);
  }

  function postCount(text) {
    const counts = ["zero","um","dois","tres","quatro","cinco","seis","sete","oito","nove","dez"];
    const count = text.match(/\b(\d+|um|dois|tres|quatro|cinco|seis|sete|oito|nove|dez) posts?\b/)?.[1];
    if (count) return /^\d+$/.test(count) ? Number(count) : counts.indexOf(count);
    return /\bposts\b/.test(text) ? 2 : 1;
  }

  const postRequested = text => /\b(?:posts?|publicacoes?|publicacao|artes? estaticas?)\b/.test(text);
  const captionOnly = text => /\blegendas?\b/.test(text) &&
    (!postRequested(text) || /\b(?:so|apenas|somente) (?:a |uma )?legendas?\b|^(?:por favor )?(?:escreva|redija|crie|gere) (?:a |uma )legenda (?:para|do|da|de)\b/.test(text));

  function collectionLines(catalog, names) {
    const tone = normalize(catalog.tone).match(/\b(diret[oa]|objetiv[oa]|pratic[oa]|acolhedor[a]?|proxim[oa]|sensorial|formal|elegante|editorial|sofisticad[oa])\b/)?.[0] || "";
    if (/\b(direto|direta|objetivo|objetiva|pratico|pratica)\b/.test(tone)) {
      return names ? "Produtos em destaque: " + names + "." : "Veja os produtos disponíveis.";
    }
    if (/\b(acolhedor|acolhedora|proximo|proxima|sensorial)\b/.test(tone)) {
      return names ? "Para conhecer de perto: " + names + "." : "Escolha as peças para o seu dia a dia.";
    }
    if (/\b(formal|elegante|editorial|sofisticado|sofisticada)\b/.test(tone)) {
      return names ? "Seleção da marca: " + names + "." : "Conheça a seleção da marca.";
    }
    return names ? "Explore " + names + "." : "Explore os produtos da nossa loja.";
  }

  function catalogQuestion(request, products) {
    const text = normalize(request);
    if (/\b(crie|cria|criar|monte|montar|prepare|preparar|escreva|escrever|faca|fazer|melhore|melhorar|elabore|refaca|sugira|gere)\b/.test(text)) return false;
    const asks = /^(?:por favor )?(?:qual |quais |quant[oa]s? |tem |o que tem |me diga |liste |pesquise |consulte |compare |confira |busque |verifique |mostre (os|o|as|a) )/.test(text) || request.trim().endsWith("?");
    return asks && (/\b(catalogo|produto|produtos|estoque|preco|precos|disponivel|disponiveis|esgotad[oa]s?|sku|quanto custa|frete|prazo de entrega|politica de troca)\b/.test(text) || products.some(p => mentions(text, p.name) || mentions(text, p.collection)));
  }

  function featuredHeading(products) {
    const group = products[0]?.collection;
    if (group && products.every(product => product.collection === group)) {
      return /^coleção\b/i.test(group) ? group : "Coleção " + group;
    }
    return "Escolhas da loja";
  }

  function fitBio(copy) {
    if (Array.from(copy).length <= 150) return copy;
    const parts = copy.split(/\n+|(?<=[.!?])\s+/u).map(s => s.trim()).filter(Boolean);
    let bio = "";
    for (const part of parts) {
      const next = bio ? bio + "\n" + part : part;
      if (Array.from(next).length <= 150) bio = next;
    }
    return bio || "Conheça a coleção e consulte os produtos no link da bio.";
  }

  function requiresCatalog(text) {
    const positive = text.replace(/\b(?:sem|nao (?:usar|use|incluir|inclua|mostrar|mostre|mencionar|mencione|exibir|exiba|citar|cite)) (?:(?:os?|as?|um|uma|nenhum|nenhuma|meus|meu|do) )*(?:produtos?|precos?|valores?|sku|catalogo|estoque)(?: (?:nem|ou|e) (?:produtos?|precos?|sku|catalogo|estoque))*/g,"");
    return /\b(?:sku|estoque|produtos?|catalogo|esgotad[oa]s?|precos?|disponibilidade|preco de venda|ficha tecnica)\b/.test(positive) ||
      /\b(?:vitrine|pagina (?:da|de) colecao|colecao (?:do|no) catalogo)\b/.test(positive) ||
      /\b(?:para [oa]|d[oa]|destacar|destaque|promover|anunciar|mostrar) (?:[oa] )?(?:caneca|camiseta|vestido|jaqueta|calca|tenis|bolsa|vaso|prato|luminaria|cadeira|sofa|kit|relogio)\b/.test(positive);
  }

  function editorialDraft(kind, request, catalog) {
    const text = normalize(request);
    const fashion = /\b(roupas?|moda|vestuario|looks?|vestir)\b/.test(text + " " + normalize(catalog.tagline));
    const rawTopic = request.match(/\b(?:sobre|tema\s*[:=])\s+([^.!?;\n]{2,110})/i)?.[1] ||
      request.match(/\b(?:loja|marca) de\s+([^.!?;\n]{2,65})/i)?.[1] || "";
    const topic = rawTopic.split(/,|\s+(?:com (?:um |uma )?(?:tom|design|visual|estilo)|(?:muito|extremamente|bem) profissional|(?:sem|para) (?:citar|incluir|usar|mostrar|o instagram)|em \d+ slides)/i)[0].trim();
    const subject = topic.charAt(0).toLocaleUpperCase("pt-BR") + topic.slice(1);
    const heading = fashion && !/\bsobre\b/.test(text) ? "Seu estilo, do seu jeito" : subject || catalog.name || "Conheça a nossa marca";
    const copy = catalog.tagline || (fashion ? "O jeito de vestir começa nas suas escolhas. Encontre combinações que façam sentido para o seu dia." :
      subject ? "Um convite para explorar " + topic.charAt(0).toLocaleLowerCase("pt-BR") + topic.slice(1) + "." : "Conheça a nossa proposta e acompanhe as próximas novidades.");
    const banner = kind === "store" && /\bbanner\b/.test(text);
    const carousel = kind === "instagram" && /\b(carrossel|carrosseis|slides|laminas)\b/.test(text);
    const bio = kind === "instagram" && /\b(bio|perfil|destaques|avatar)\b/.test(text) && !carousel && !postRequested(text);
    const draft = {kind, productIds:[], priceVisible:false, heading, copy,
      cta:kind === "store" ? "Conheça a loja" : carousel ? "Salve para consultar" : "Acompanhe a marca",
      target:kind === "store" ? "Página inicial" : bio ? "Perfil do Instagram" : "Instagram",
      title:kind === "store" ? banner ? "Banner da loja" : "Seção institucional" : bio ? "Perfil do Instagram" :
        carousel ? "Carrossel editorial" : captionOnly(text) ? "Legenda para o Instagram" : "Post para o Instagram"};
    if (banner) draft.format = "banner";
    if (bio) {
      draft.heading = catalog.name || heading;
      draft.copy = fitBio(catalog.tagline || (catalog.name ? catalog.name : copy));
      draft.highlights = [{title:"Sobre a marca",description:"Apresente a proposta da marca."},{title:"Bastidores",description:"Mostre como é o trabalho por trás da marca."}];
    }
    return draft;
  }

  function getDraft(kind, text, products, catalog) {
    let display = products.slice(0, 4);
    const heading = featuredHeading(display);
    const names = display.map(product => product.name).join(", ");
    const brand = catalog.name || "Nossa loja";
    const tagline = catalog.tagline || "";
    const isProduct = kind === "instagram"
      ? /\b(?:post|publicacao) (?:d[eo] |para (?:o |um )?)produto\b/.test(text)
      : /\b(?:pagina|secao|ficha) (?:d[eo] |para (?:o |um )?)produto\b/.test(text);
    const carousel = /\b(carrossel|carrosseis|slides|laminas)\b/.test(text);
    const wantsCaption = !carousel && captionOnly(text);
    const wantsPost = !carousel && postRequested(text);
    const isBio = /\b(bio|destaques|perfil|avatar)\b|\b(?:crie|criar|monte|montar) (?:um |o )?instagram (?:para|da|do)\b/.test(text) && !/\b(carrossel|carrosseis|post|posts)\b/.test(text);
    const output = { kind, priceVisible: true };

    if (kind === "instagram" && isBio) {
      Object.assign(output, {
        title: "Perfil do Instagram",
        heading: brand,
        copy: display.length ? fitBio([tagline, heading + ".", "Veja os produtos e a disponibilidade no link da bio."].filter(Boolean).join("\n")) : fitBio(tagline || brand),
        cta: display.length ? "Conheça a coleção" : catalog.url ? "Conheça a loja" : "Acompanhe a marca",
        target: "Perfil do Instagram",
        highlights: !display.length ? [
          { title: "Sobre a marca", description: "Apresente a marca e explique o que você faz." },
          { title: "Bastidores", description: "Mostre como é o trabalho por trás da marca." },
        ] : [
          { title: "Coleções", description: "Mostre os produtos da seleção e a página onde encontrá-los." },
          { title: "Como comprar", description: "Mostre onde tocar no link da bio e como escolher uma opção do produto na loja." },
          { title: "Entrega e trocas", description: "Responda às dúvidas frequentes com base nas políticas publicadas pela loja." },
        ],
      });
    } else if (kind === "instagram") {
      const single = !carousel && (isProduct || (wantsPost && display.length === 1)) ? display[0] : null;
      if (single) display = [single];
      Object.assign(output, {
        title: wantsCaption ? "Legenda para o Instagram" : single ? "Post de produto" : wantsPost ? "Post para o Instagram" : "Carrossel da coleção",
        heading: single?.name || heading,
        copy: single
          ? [single.description, "Consulte a disponibilidade no link da bio."].filter(Boolean).join("\n")
          : [tagline, collectionLines(catalog, names), "Encontre a coleção no link da bio."].filter(Boolean).join("\n"),
        cta: single ? "Ver produto no link da bio" : "Ver coleção no link da bio",
        target: "Instagram",
      });
    } else if (/\bbanner\b/.test(text)) {
      Object.assign(output,{title:"Banner da loja",format:"banner",target:"Página inicial",heading:display.length === 1 ? display[0].name : heading,
        copy:[tagline,collectionLines(catalog,names)].filter(Boolean).join("\n"),cta:display.length === 1 ? "Ver produto" : "Ver coleção"});
    } else if (isProduct) {
      const single = display[0];
      display = [single];
      Object.assign(output, {
        title: "Página de produto",
        heading: single.name,
        copy: single.description || "Consulte as opções deste produto na loja.",
        cta: single.stock > 0 ? "Ver opções" : "Ver disponibilidade",
        target: "Página de produto",
      });
    } else {
      const collectionPage = /\b(pagina d[ae] colecao|organizar a colecao|(cri(ar|e|a)|mont(ar|e|a)) (uma |a )?colecao)\b/.test(text);
      Object.assign(output, {
        title: collectionPage ? "Vitrine da coleção" : "Seção de coleção na página inicial",
        heading,
        copy: [tagline, collectionLines(catalog, names)].filter(Boolean).join("\n"),
        cta: "Ver coleção",
        target: collectionPage ? "Página de coleção" : "Página inicial",
      });
    }

    output.productIds = display.map(product => product.id);
    return output;
  }

  function quotedText(text) {
    const match = text.match(/["“]([^"”]+)["”]|'([^']+)'/);
    return match?.[1] || match?.[2] || "";
  }

  function visualLocks(request) {
    const text = normalize(request);
    const preserve = "\\b(?:mantenha|manter|preserve|preservar|conserve|sem (?:mexer|alterar|mudar|trocar)|nao (?:mexa|altere|mude|troque|modifique)) (?:n[oa] |[oa] |[oa] mesm[oa] )?";
    return {
      cover: new RegExp(preserve + "(?:capa|foto|imagem)\\b").test(text),
      layout: new RegExp(preserve + "(?:layout|design|composicao|alinhamento|enquadramento)\\b").test(text),
    };
  }

  function reviseDraft(request, text, current, products) {
    const draft = {
      kind: current.kind,
      title: current.title,
      heading: current.heading,
      copy: current.copy,
      cta: current.cta,
      target: current.target,
      priceVisible: current.priceVisible !== false,
      productIds: [...(current.productIds ?? [])],
    };
    if (current.format) draft.format = current.format;
    if (current.postComposition) draft.postComposition = current.postComposition;
    if (current.highlights) draft.highlights = current.highlights;
    const quoted = quotedText(request);
    const wantsCover = /\b(capa|primeir[ao]|foto|imagem|destac[ae])\b/.test(text);
    const ordinal = /\b(segund[ao]|2o|2a|2)\b/.test(text) ? 1 : /\b(terceir[ao]|3o|3a|3)\b/.test(text) ? 2 : 0;

    if (wantsCover && !visualLocks(request).cover) {
      const selection = products[ordinal];
      if (selection) {
        draft.productIds = [selection.id, ...draft.productIds.filter(id => id !== selection.id)].slice(0, 4);
      }
    }

    if (/\b(preco|valor|valores|precos)\b/.test(text)) {
      const hide = /\b(tira|tire|remov[ae]|escond[ae]|ocult[ae]|sem)\b/.test(text);
      const show = /\b(coloc[ae]|mostr[ae]|inclu[ai]|exib[ae]|adicione|com)\b/.test(text);
      if (hide || show) draft.priceVisible = !hide;
      const priceAttempt = /(?:r\$\s*|\bpor\s+)[0-9]/i.test(request);
      if (priceAttempt) {
        const product = products.find(item => typeof item.price === "number");
        return {
          draft: null,
          reason: product
            ? "O preço de " + product.name + " no catálogo é " + currency.format(product.price) + ". Altere o preço na loja e importe o catálogo atualizado antes de gerar uma versão com o novo valor."
            : "Altere o preço na loja e importe o catálogo atualizado antes de gerar uma versão com o novo valor.",
        };
      }
    }

    if (quoted && /\b(titulo|chamada principal|headline)\b/.test(text)) draft.heading = quoted;
    else if (quoted && /\b(botao|cta|link)\b/.test(text)) draft.cta = quoted;
    else if (quoted && /\b(bio|legenda|texto|descricao|copy)\b/.test(text)) draft.copy = quoted;

    if (/\b(curto|curta|enxut[ao]|reduz|reduza|encurt[ae]|resum[ae]|menos texto|diminui o texto)\b/.test(text)) {
      const sentence = draft.copy.split(/(?<=[.!?])\s+|\n/).find(Boolean);
      if (sentence) draft.copy = sentence;
    }

    const changed = draft.heading !== current.heading || draft.copy !== current.copy ||
      draft.cta !== current.cta || draft.priceVisible !== (current.priceVisible !== false) ||
      draft.productIds.join() !== (current.productIds ?? []).join();

    return {
      draft: changed ? draft : null,
      reason: "Que parte você quer ajustar? Você pode indicar o produto da capa, pedir um texto mais curto, mostrar ou tirar os preços ou escrever entre aspas o novo título, texto ou rótulo do botão.",
    };
  }

  function plan(request, context, catalog, {userRequest} = {}) {
    const text = normalize(request).replace(/\b(insta|ig)\b/g,"instagram");
    const products = catalog?.products ?? [];
    if (!text || /^(oi|ola|oi tudo bem|ola tudo bem|bom dia|boa tarde|boa noite|obrigad[oa]|valeu)$/.test(text)) {
      return {
        title: "Chat da agência",
        summary: "Olá! Posso montar uma seção da loja, preparar a página de um produto ou criar um carrossel e uma bio para o Instagram.",
        tasks: [],
        drafts: [],
      };
    }

    const account = /\b(?:crie|criar|cria|abrir|abra|cadastre|cadastrar) (?:uma |a |minha |nossa )?conta\b.*\binstagram\b/.test(text);
    const publish = /^(?:(?:por favor|pode|voce pode|consegue|quero que|quero|preciso que|da para|tem como|agora|voce) )*(?:publicar|publique|publica|postar|poste|agende|agendar|coloque no ar)\b/.test(text);
    const connect = /^(?:(?:por favor|pode|voce pode|consegue|quero que|quero|preciso que|voce) )*(?:conecte|conectar|integre|integrar)\b/.test(text);
    if (account || publish || connect) {
      let summary = "A conta é criada no Instagram. O painel pode preparar a bio, o avatar e os destaques para você usar no perfil.";
      if (publish) summary = "A publicação é feita na sua plataforma. No painel, abra a entrega, aprove a versão e baixe o arquivo pronto para publicar.";
      if (connect) summary = "Para carregar os produtos, abra Loja e catálogo. O chat usa os dados importados para preparar peças da loja e do Instagram.";
      return {title:"Como concluir essa ação", summary, tasks:[], drafts:[]};
    }
    if (/^(?:por favor |pode |quero )*(?:aprove|aprovar|baixe|baixar|exporte|exportar)\b/.test(text)) {
      return {title:"Aprovação e download",summary:"Abra a peça na mensagem da entrega. Use Aprovar versão para registrar sua escolha e, depois, o botão de download para salvar o arquivo.",tasks:[],drafts:[]};
    }
    const reviewing = /^(?:por favor |pode |revisor )*(?:revise|revisar|confira|conferir|verifique|verificar|valide|validar)\b/.test(text);
    const target = /\b(peca|rascunho|versao|carrossel|entrega|criativo|pront[ao] para publicar)\b/.test(text);
    const edit = /\b(troque|altere|reescreva|encurte|ajuste|substitua|corrija|melhore)\b/.test(text);
    if (reviewing && (target || context) && !edit && !/\b(catalogo|estoque da loja)\b/.test(text)) {
      if (!context) return {title:"Selecionar peça",summary:"Abra a versão que deseja conferir no chat, escolha Pedir ajuste e escreva “Revise esta versão”.",tasks:[],drafts:[]};
      return {title:"Revisão de " + context.title, summary:"", reviewOnly:true, tasks:[{agent:"Revisor",title:"Conferir a versão selecionada com o catálogo"}],drafts:[]};
    }

    if (!context) {
      const question = catalogQuestion(request, products);
      if (question && !products.length) {
        return {title:"Catálogo vazio",summary:"Seu catálogo está vazio. Em Loja e catálogo, importe seus produtos para consultar preços e estoque.",tasks:[],drafts:[]};
      }
      if (question && /\b(frete|prazo de entrega|politica de troca)\b/.test(text)) {
        return {
          title: "Informações da loja",
          summary: "O catálogo importado tem dados de produtos. Para incluir prazos, frete ou trocas em uma peça, informe as condições da sua loja.",
          tasks: [],
          drafts: [],
        };
      }
      if (question) {
        const matches = requestedProducts(text, products, []);
        const namesAsked = products.some(product => mentions(text, product.name) || mentions(text, product.collection));
        let listed = namesAsked ? matches : products;
        const available = /\b(em estoque|disponiveis)\b/.test(text);
        const soldOut = /\b(esgotad[oa]s?|sem estoque)\b/.test(text);
        if (available && !soldOut && !products.some(p => mentions(text,p.name))) {
          listed = listed.filter(product => typeof product.stock === "number" && product.stock > 0);
        }
        if (soldOut && !available && !products.some(p => mentions(text,p.name))) {
          listed = listed.filter(product => typeof product.stock === "number" && product.stock === 0);
        }
        const items = listed.slice(0, 6).map(product => {
          const price = typeof product.price === "number" ? currency.format(product.price) : "preço indisponível";
          const stock = typeof product.stock === "number"
            ? product.stock > 0 ? product.stock + " em estoque" : "esgotado"
            : "estoque indisponível";
          return product.name + " · " + price + " · " + stock;
        });
        const results = items.length
          ? items.join("\n") + (listed.length > 6 ? "\nVeja os demais produtos em Loja e catálogo." : "")
          : "O catálogo não tem produtos nessa condição.";
        const count = /^(quant[oa]s? )/.test(text) ? listed.length + (listed.length === 1 ? " produto.\n" : " produtos.\n") : "";
        return {
          title: "Consulta ao catálogo",
          summary: count + results,
          tasks: [{ agent: "Pesquisa", title: "Consultar o preço e o estoque no catálogo" }],
          drafts: [],
        };
      }
      const valid = /\b(loja|vitrine|site|secao|banner|home|pagina|instagram|bio|destaques|carrossel|carrosseis|post|posts|publicacao|legenda|perfil|feed|social|colecao|colecoes|produto|produtos|catalogo)\b/.test(text);
      const activating = /\b(crie|cria|criar|criaremos|criacao|monta|monte|montar|montamos|destacar|destaque|prepare|prepara|preparar|fac[ao]|faz|fazer|gere|gera|gerar|escreva|escreve|escrever|redija|melhore|melhora|melhorar|organizar|organize|organiza|quero|queria|preciso|gostaria|ajude|ajuda|refaca|refaz|refazer|proponha|sugira|sugere|elabore|planeje|desenhe)\b/.test(text);
      const restricted = /\b(x1|trafego pago|meta ads|facebook ads|clima|previsao do tempo|noticias)\b/.test(text) ||
        /^(?:por favor )?(?:(?:quero|preciso|gostaria)(?: que voce| que| de)? )?(integr(ar|e)|conect(ar|e)|delet(ar|e)|exclu(ir|a)|public(ar|a)|publique|apag(ar|ue))\b/.test(text);
      const deliveryName = /^(vitrine|secao|banner|pagina (inicial|d[eo] produto|d[ae] colecao)|bio|destaques|carrossel|post|publicacao|legenda|perfil)\b/.test(text);
      if (!valid || restricted || (!activating && (!deliveryName || request.endsWith("?")))) {
        return {
          title: "Chat da agência",
          summary: "Esse pedido precisa do chat online do Órbita. Abra o painel conectado para continuar a conversa.",
          unhandled: true,
          tasks: [],
          drafts: [],
        };
      }
    }

    const targets = getTargets(text,userRequest);
    const catalogRequired = requiresCatalog(text);
    if (!products.length && (catalogRequired || (context?.productIds?.length > 0))) {
      return {title:"Catálogo vazio",needsCatalog:true,summary:"Para usar um produto, preço ou estoque nessa peça, importe os dados em Loja e catálogo.",tasks:[],drafts:[]};
    }
    const named = products.some(p => mentions(text,p.name) || mentions(text,p.id) || mentions(text,p.collection));
    const editorial = context ? !context.productIds?.length && !named : !named && !catalogRequired &&
      (!products.length || /\b(banner|institucional|editorial|sem produtos?|sem catalogo)\b/.test(text));
    const selection = editorial ? [] : requestedProducts(text,products,context?.productIds);
    const planned = { tasks: [{ agent: "Orquestrador", title: "Ler o pedido e selecionar os produtos" }] };

    if (context) {
      const revision = reviseDraft(request, text, context, selection);
      planned.title = "Ajuste de " + context.title;
      planned.summary = revision.draft ? "Preparei uma nova versão de “" + context.title + "” para sua revisão." : revision.reason;
      planned.drafts = revision.draft ? [revision.draft] : [];
      if (revision.draft) {
        planned.tasks.push(
          { agent: "Design", title: "Aplicar o ajuste na peça escolhida" },
          { agent: "Revisor", title: "Conferir a nova versão" },
        );
      }
      return planned;
    }

    if (!targets.length) return {title:"Destino da peça", summary:"Indique o destino da peça: loja, Instagram ou ambos.", tasks:[], drafts:[]};
    planned.title = targets.length > 1
      ? "Coleção na loja e no Instagram"
      : targets[0] === "store" ? "Nova peça da loja" : "Conteúdo para o Instagram";
    if (selection.length) planned.tasks.push({agent:"Pesquisa",title:"Conferir os dados dos itens no catálogo"});
    else planned.tasks[0].title = "Definir a peça com o briefing";
    planned.tasks.push(
      { agent: "Marca", title: catalog.name || catalog.tagline || catalog.tone ? "Aplicar o tom e a identidade da loja" : "Conferir o tom indicado no briefing" },
      { agent: "Copy", title: "Escrever títulos, textos e chamadas" },
      { agent: "Design", title: selection.length ? "Organizar as prévias com os produtos escolhidos" : "Definir a composição da peça editorial" },
    );
    if (targets.includes("instagram")) {
      planned.tasks.push({ agent: "Social Media", title: "Preparar o formato e a legenda para o Instagram" });
    }
    planned.tasks.push({ agent: "Revisor", title: selection.length ? "Conferir preços, produtos e chamadas para a loja" : "Conferir o texto e as referências do briefing" });
    planned.drafts = targets.map(kind => selection.length ? getDraft(kind,text,selection,catalog) : editorialDraft(kind,request,catalog));
    const post = planned.drafts.find(draft => draft.kind === "instagram" &&
      /^post\b/i.test(draft.title) && !/\b(?:carrossel|carrosseis)\b/.test(text));
    if (post) {
      const quantity = postCount(text);
      if (quantity < 1 || quantity + planned.drafts.length - 1 > 8) {
        return {title:"Quantidade de peças",summary:"Um pedido pode incluir até oito peças. Informe quantos posts quer criar nesta entrega.",tasks:[],drafts:[]};
      }
      post.format = "post";
      if (quantity > 1) {
        for (let index = 2; index <= quantity; index++) {
          planned.drafts.push({...post,title:"Post para o Instagram " + index});
        }
        post.title = "Post para o Instagram 1";
      }
    }
    planned.summary = planned.drafts.length > 1
      ? "Preparei " + planned.drafts.length + " peças. Abra cada prévia para revisar."
      : "Preparei “" + planned.drafts[0].title + "” com os dados " + (selection.length ? "do catálogo" : "do briefing") + ". Abra a prévia para revisar.";
    const profile = planned.drafts.find(draft => draft.highlights);
    if (profile) planned.summary += " Destaques sugeridos: " + profile.highlights.map(item => item.title).join(", ") + ".";
    if (/\b(?:e|depois) (?:depois )?(?:publique|poste|agende)\b/.test(text)) planned.summary += " A publicação é feita na plataforma após aprovar e baixar o arquivo.";
    return planned;
  }

  window.AgencyEngine = { plan, catalogQuestion, collectionLines, fitBio, visualLocks, onlyInstagramRequested };
})();
