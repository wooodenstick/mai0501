const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const root=path.resolve(__dirname,'..');
const renderer=path.join(root,'src/renderer');
function bundle(){
  const sheet=path.join(root,'assets/mai/sprites');
  const data={manifest:JSON.parse(fs.readFileSync(path.join(sheet,'sprite_manifest.json'))),
    image:'data:image/png;base64,'+fs.readFileSync(path.join(sheet,'spritesheet.png')).toString('base64')};
  const html=fs.readFileSync(path.join(renderer,'index.html'),'utf8')
    .replace('<head>',()=>`<head><meta name="viewport" content="width=device-width,initial-scale=1,user-scalable=no">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
    <script>window.maiAssets=${JSON.stringify(data)};</script>`)
    .replace(/<script src="([^"]+)"><\/script>/g,(_,file)=>{
      const absolute=path.resolve(renderer,file);
      if(!absolute.startsWith(path.join(root,'src')+path.sep)) throw Error('Invalid script');
      const js=fs.readFileSync(absolute,'utf8');
      new (require('vm').Script)(js,{filename:file});
      return '<script>'+js.replace(/<\/script/gi,'<\\/script')+'</script>';
    });
  return {html,revision:crypto.createHash('sha256').update(html).digest('hex')};
}
module.exports=bundle;
