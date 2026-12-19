'use strict';

// Admin GraphQL. Only request the fields used by the local product and code lists.
const pageInfo = 'pageInfo { hasNextPage endCursor }';
const productsQuery = `query SyncProducts($after: String) {
  shop { name currencyCode }
  productVariants(first: 50, after: $after, query: "product_status:active") {
    nodes {
      id title sku price availableForSale
      media(first: 1) { nodes { ... on MediaImage { image { url } } } }
      product {
        id title status onlineStoreUrl requiresSellingPlan
        featuredMedia { ... on MediaImage { image { url } } }
      }
    }
    ${pageInfo}
  }
}`;

const codeTypes = ['DiscountCodeBasic','DiscountCodeBxgy','DiscountCodeFreeShipping','DiscountCodeApp'];
const discountFields = args => `id discount {
  __typename
  ${codeTypes.map(type => `... on ${type} {
    title status codes(${args}) { nodes { code } ${pageInfo} }
  }`).join('\n')}
}`;
const couponsQuery = `query SyncCoupons($after: String) {
  discountNodes(first: 20, after: $after, query: "method:code") {
    nodes { ${discountFields('first: 10')} }
    ${pageInfo}
  }
}`;
const codesQuery = `query SyncCodes($id: ID!, $after: String) {
  discountNode(id: $id) { ${discountFields('first: 100, after: $after')} }
}`;

function check(ok, message='A Shopify retornou dados incompletos. Sincronize novamente.', status=502) {
  if (!ok) throw Object.assign(new Error(message), {code:'ORBITA_STORE',status});
}

function shopDomain(domain) {
  check(typeof domain==='string' && /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.myshopify\.com$/i.test(domain),
    'Informe o domínio da loja em myshopify.com.',400);
  return domain.toLowerCase();
}

const validCode = code => typeof code==='string' && code.trim()!=='' && !/[,\x00-\x1f\x7f]/.test(code);

// Shopify validates the discount's conditions at checkout. Never apply one implicitly.
function shopifyLink({domain,variantId,skipCart=false,coupon}) {
  check(typeof variantId==='string' && /^[1-9]\d*$/.test(variantId) && typeof skipCart==='boolean',
    'Confira a variante e o destino do link.',400);
  const link=new URL(`https://${shopDomain(domain)}/cart/${variantId}:1`);
  if (!skipCart) link.searchParams.set('storefront','true');
  if (coupon!=null) {
    check(coupon.active===true && coupon.status==='ACTIVE' && validCode(coupon.code),
      'Escolha um cupom ativo e compatível com o link.',400);
    link.searchParams.set('discount',coupon.code);
  }
  return link.href;
}

// Only expose Shopify CDN files, never links containing credentials or signed queries.
function imageUrl(raw) {
  if (typeof raw!=='string' || !URL.canParse(raw)) return '';
  const url=new URL(raw);
  if (url.origin!=='https://cdn.shopify.com' || url.username || url.password ||
      !url.pathname.startsWith('/s/files/')) return '';
  const version=url.searchParams.get('v');
  return url.origin+url.pathname+(/^\d+$/.test(version) ? '?v='+version : '');
}

function productRow(node, currency, domain, skipCart) {
  const product=node?.product;
  check(product && typeof product.status==='string');
  if (product.status!=='ACTIVE') return null;
  const id=/^gid:\/\/shopify\/Product\/([1-9]\d*)$/.exec(product.id)?.[1];
  const variantId=/^gid:\/\/shopify\/ProductVariant\/([1-9]\d*)$/.exec(node.id)?.[1];
  check(id && variantId && typeof product.title==='string' && product.title.trim() &&
    typeof node.title==='string' && typeof node.availableForSale==='boolean' &&
    typeof product.requiresSellingPlan==='boolean' && /^\d+(?:\.\d+)?$/.test(node.price) &&
    Number.isFinite(Number(node.price)));
  const title=[product.title.trim(),node.title==='Default Title'?'':node.title.trim()].filter(Boolean).join(' · ');
  const image=imageUrl(node.media?.nodes?.[0]?.image?.url) || imageUrl(product.featuredMedia?.image?.url);
  // An inventory flag alone does not imply publication or a one-time purchase option.
  const available=node.availableForSale && !product.requiresSellingPlan &&
    URL.canParse(product.onlineStoreUrl) && new URL(product.onlineStoreUrl).protocol==='https:';
  return {id,variantId,title,price:Number(node.price),currency,image,
    sku:typeof node.sku==='string'?node.sku:'',available,
    url:available?shopifyLink({domain,variantId,skipCart}):''};
}

async function* paginate(load) {
  const cursors=new Set();
  let after=null;
  for (;;) {
    const page=await load(after);
    check(Array.isArray(page?.nodes) && typeof page.pageInfo?.hasNextPage==='boolean');
    yield* page.nodes;
    if (!page.pageInfo.hasNextPage) return;
    after=page.pageInfo.endCursor;
    check(typeof after==='string' && after && !cursors.has(after),
      'A Shopify não avançou para a próxima página. Sincronize novamente.');
    cursors.add(after);
  }
}

async function syncShopify({query,domain,skipCart=false,syncCoupons=false,signal}) {
  domain=shopDomain(domain);
  check(typeof skipCart==='boolean' && typeof syncCoupons==='boolean','Confira as opções da Shopify.',400);
  async function read(document,variables) {
    signal?.throwIfAborted();
    const data=await query(document,variables,signal);
    signal?.throwIfAborted();
    check(data);
    return data;
  }
  const products=new Map(), coupons=new Map();
  let currency,shopName;
  const variants=paginate(async after=>{
    const data=await read(productsQuery,{after});
    const code=data.shop?.currencyCode;
    check(/^[A-Z]{3}$/.test(code) && (!currency || currency===code));
    currency=code;
    if(typeof data.shop.name==='string')shopName=data.shop.name.trim().slice(0,100);
    return data.productVariants;
  });
  for await (const node of variants) {
    const row=productRow(node,currency,domain,skipCart);
    if (row) products.set(row.variantId,row);
  }
  if (syncCoupons) {
    const discounts=paginate(async after=>(await read(couponsQuery,{after})).discountNodes);
    for await (const node of discounts) {
      const discount=node?.discount;
      check(typeof discount?.__typename==='string');
      if (!codeTypes.includes(discount.__typename)) continue;
      const {title,status}=discount;
      check(typeof title==='string' && typeof status==='string' && status);
      const codes=paginate(async after=>{
        if (after===null) return discount.codes;
        check(/^gid:\/\/shopify\/Discount(?:Code)?Node\/[1-9]\d*$/.test(node.id));
        const {discountNode:next}=await read(codesQuery,{id:node.id,after});
        check(next?.id===node.id && next.discount?.status===status &&
          next.discount.__typename===discount.__typename);
        return next.discount.codes;
      });
      for await (const item of codes) {
        const code=item?.code;
        check(typeof code==='string' && code.trim());
        coupons.set(code.toUpperCase(),{code,title,status,active:status==='ACTIVE' && validCode(code)});
      }
    }
  }
  return {domain,skipCart,syncCoupons,...(shopName?{shopName}:{}),products:[...products.values()],coupons:[...coupons.values()]};
}

module.exports={syncShopify,shopifyLink};
