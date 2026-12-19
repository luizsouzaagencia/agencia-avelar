'use strict';

const labels=require('./nichos.json');
const valid=id=>typeof id==='string'&&(!id||Object.hasOwn(labels,id));
const fold=s=>typeof s==='string'?s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/[^a-z0-9]+/g,' ').trim():'';
// Specific terms in the advertised product take priority over broad retailer
// categories. For instance, a gym shirt is apparel, even in a fitness store.
const words=[
  ['casa',/\b(?:roupas? de (?:cama|mesa|banho)|cama mesa e banho|capa[s]? de sofa|cortinas?|tapetes?|jogo de lencois|travesseiros?|colchas?|cobertores?|edredons?|toalhas?|colchoes|colchao|almofadas?|sofas?|poltronas?|cadeiras?|mesas?|escrivaninhas?|luminarias?|abajur|moveis|mobiliario|decoracao|panelas?|frigideiras?|cafeteiras?|aspirador|cozinha|utensilios domesticos|eletrodomesticos?|furniture|bedding|mattress|pillow|rug|cookware|home decor|homeware)\b/],
  ['beleza',/\b(?:serum|creme|hidratante|maquiagem|perfumes?|protetor solar|xampu|shampoo|batom|cosmeticos?|mascara facial|skincare|skin care|makeup|moisturizer)\b/],
  ['nutraceuticos',/\b(?:nutra|nutraceutic[oa]s?|nutraceuticals?|suplementos?|suplementacao|supplements?|multivitaminic[oa]s?|(?:multi)?vitamins?|vitaminas?|omega 3|magnesio|probioticos?|prebioticos?|probiotics?|creatine|creatina|whey|colageno|collagen|melatonina|melatonin)\b/],
  ['vestuario',/\b(?:vestuario|moda|roupas?|vestidos?|blusas?|calcas?|camisas?|camisetas?|camisolas?|jaquetas?|moletons?|casacos?|blazers?|bermudas?|shorts?|bikinis?|biquinis?|lingerie|cuecas?|calcinhas?|boxers?|meias?|calcados?|tenis|sapatos?|botas?|sandalias?|chinelos?|tamancos?|clogs?|saias?|jeans|leggings?|alfaiataria|fashion|clothing|apparel|dress(?:es)?|shirts?|sweaters?|hoodies?|jackets?|shoes?|outerwear|sneakers?|footwear|underwear|sportswear)\b/],
  ['fitness',/\b(?:fitness|musculacao|halteres?|esteira ergometrica|academia|yoga|workout|gym|pilates)\b/],
  ['alimentacao',/\b(?:alimentacao|alimentos?|comidas?|bebidas?|cafes?|chocolates?|food|snacks?|drinks?|coffee|beverages?)\b/],
  ['outros',/\b(?:brinquedos?|eletronicos?|pets?|joias|automotivo|livros?|videogames?)\b/]
];
const aliases={'receitas para emagrecer':'receitas',lar:'casa',home:'casa',casa:'casa',beleza:'beleza',beauty:'beleza',outro:'outros',other:'outros'};
function hint(value){
  const s=fold(value);
  if(!s)return '';
  if(Object.hasOwn(labels,s))return s;
  if(Object.hasOwn(aliases,s))return aliases[s];
  return words.find(([,re])=>re.test(s))?.[0]||'';
}
function classify(row){
  if(row.changes?.niche&&valid(row.changes.niche))return row.changes.niche;
  const explicit=hint(row.nicheHint);
  if(explicit)return explicit;
  const target=row.productUrl||row.changes?.relatedUrl||row.relatedUrl;
  const path=target&&URL.canParse(target)?new URL(target).pathname:'';
  return hint(row.changes?.title)||hint(row.title)||hint(path)||hint(row.body)||hint(row.category)
    ||hint(row.sourceUrl?.match(/\/examples\/([a-z]+)\/meta\//)?.[1])||hint(row.page)||'indefinido';
}
module.exports={classify,valid,labels};
