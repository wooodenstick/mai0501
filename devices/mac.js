const {app,dialog}=require('electron');
const fs=require('fs'),path=require('path');
const {exchange}=require('./home');
module.exports=function mac(tray){
  const dir=app.getPath('userData');
  const config=path.join(dir,'Mai.mai');
  const cached=path.join(dir,'mai-shared.html');
  let revision='',busy=false;
  async function sync(candidate){
    if(busy||(!candidate&&!fs.existsSync(config))) return;
    busy=true;
    try {
      const pair=JSON.parse(fs.readFileSync(candidate||config,'utf8'));
      if(!require('net').isIPv4(pair.ip)||!pair.cert||!pair.token) throw Error('Invalid pairing file');
      const result=await exchange(pair,candidate?'':revision,candidate?null:tray.memory);
      const changed=result.memory.id!==tray.memory.id;
      if(candidate){
        fs.copyFileSync(tray.file,tray.file+'.before-pair');
        fs.writeFileSync(config,JSON.stringify(pair),{mode:0o600});
      }
      if(result.html){
        fs.writeFileSync(cached+'.tmp',result.html);
        fs.renameSync(cached+'.tmp',cached);
      }
      tray.applyRemote(result.memory);
      if(result.html||changed) await tray.getWindow()?.loadFile(cached);
      revision=result.revision;
    } catch(e) {
      if(candidate) dialog.showErrorBox('Could not pair with Mai',e.message);
    } finally {busy=false;}
  }
  tray.pair=async()=>{
    const result=await dialog.showOpenDialog({properties:['openFile'],filters:[{name:'Mai home',extensions:['mai']}]});
    if(!result.canceled) await sync(result.filePaths[0]);
  };
  setInterval(()=>sync(),15000);
  setTimeout(()=>sync(),1500);
  return {page:()=>fs.existsSync(config)&&fs.existsSync(cached)?cached:null};
};
