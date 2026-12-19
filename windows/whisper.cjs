const fs=require('node:fs'),path=require('node:path')
module.exports=()=>{
  const root=path.resolve(__dirname,'../.runtime')
  const cli=path.join(root,'whisper/Release/whisper-cli.exe'),model=path.join(root,'ggml-base.bin')
  return [cli,model].every(f=>fs.existsSync(f)&&fs.statSync(f).size>0)?{cli,model}:null
}
