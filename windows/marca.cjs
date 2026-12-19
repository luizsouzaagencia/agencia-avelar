const {nome}=require('../config/marca.json')
function apresentar(text){
  if(typeof text!=='string')return text
  return text.replace(/\b(do|no|ao|o|O|pelo) Órbita(?: Estúdio)?/g,(_,a)=>({do:'da',no:'na',ao:'à',o:'a',O:'A',pelo:'pela'})[a]+' '+nome)
    .replace(/Órbita(?: Estúdio)?/g,nome).replace(/\bMac(?:OS)?\b/g,'Windows')
}
module.exports={nome,apresentar}
