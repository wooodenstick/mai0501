const {app,dialog,ipcMain,powerMonitor,screen}=require('electron');
const {spawn}=require('child_process');
const {Companion,moments,objects}=require('../behaviour/Companion');
const path=require('path');
const fs=require('fs');

class CompanionTray {
  constructor(getWindow,settings) {
    this.getWindow=getWindow;
    this.settings=settings;
    this.file=path.join(app.getPath('userData'),'mai-memory.json');
    let raw;
    try {
      if(fs.existsSync(this.file)) raw=this.read(this.file);
    } catch(error) {
      console.warn('Unable to read Mai memory',error.message);
      fs.copyFileSync(this.file,this.file+'.invalid-'+Date.now());
    }
    this.memory=Companion.memory(raw);
    this.persist();
    this.still=0;
    ipcMain.on('memory',(event,data)=>{
      if(event.sender!==getWindow()?.webContents || data?.id!==this.memory.id) return;
      if(this.presence && !this.presence.lead && data.touched<=this.memory.touched)return;
      this.memory=Companion.memory(data);
      this.persist();
    });
    ipcMain.on('pose',(event,data)=>{
      if(event.sender!==getWindow()?.webContents)return;
      this.frame=data.frame;
      this.frameEpoch=data.epoch;
      if(data.claim)this.claim=true;
    });
    const away=()=>{
      this.locked=true;
      this.awayAt=Date.now();
      this.send('save');
    };
    const back=()=>{
      this.locked=false;
      if(this.awayAt && Date.now()-this.awayAt>60000) this.send('return');
      this.awayAt=0;
    };
    powerMonitor.on('lock-screen',away);
    powerMonitor.on('suspend',away);
    powerMonitor.on('resume',back);
    powerMonitor.on('unlock-screen',back);
    app.on('will-quit',()=>this.monitor?.kill());
    if(settings.get('quietFullscreen')) this.fullscreen(true);
  }

  showPresence(state){
    const previous=this.presence;
    this.presence=state;
    const win=this.getWindow();
    if(!win||win.isDestroyed())return;
    if(!state.visible)win.setIgnoreMouseEvents(true,{forward:true});
    if(!state.lead || !previous || previous.epoch!==state.epoch || previous.mode!==state.mode)
      win.webContents.send('presence',state);
  }

  applyRemote(data) {
    this.memory=Companion.memory(data);
    this.persist();
    this.getWindow()?.webContents.send('shared-memory',this.memory);
  }

  read(file) {
    if(fs.statSync(file).size>65536) throw Error('This file is too large for a Mai memory.');
    const data=JSON.parse(fs.readFileSync(file,'utf8'));
    if(data?.version!==1 || typeof data.id!=='string'||!Number.isFinite(data.born)||
       data.id!==Companion.memory(data).id || !Array.isArray(data.diary)) throw Error('Choose a valid Mai memory file.');
    return data;
  }

  persist() {
    try {
      fs.writeFileSync(this.file+'.tmp',JSON.stringify(this.memory));
      fs.renameSync(this.file+'.tmp',this.file);
    } catch(e) { console.warn('Unable to save Mai memory',e.message); }
  }

  send(action) {
    const w=this.getWindow();
    if(w && !w.isDestroyed()) w.webContents.send('life',action);
  }

  pulse() {
    this.heartbeat?.(this.locked||this.hidden||this.settings.get('paused')?999:powerMonitor.getSystemIdleTime());
    // Only infer recent non-pointer activity. No key listener or window titles.
    const p=screen.getCursorScreenPoint();
    if(this.x!==p.x || this.y!==p.y) this.still=0;
    else if(++this.still>=3 && powerMonitor.getSystemIdleTime()<2) this.send('active');
    this.x=p.x;
    this.y=p.y;
  }

  fullscreen(enabled) {
    this.monitor?.kill();
    this.monitor=null;
    this.hidden=false;
    if(this.getWindow() && !this.getWindow().isVisible()) this.getWindow().showInactive();
    if(!enabled || process.platform!=='win32') return;
    // Optional Windows shell notification state. Exit on parent process exit.
    const script=`
      $ErrorActionPreference='Stop'
      Add-Type -Name Quiet -Namespace Mai -MemberDefinition '
        [System.Runtime.InteropServices.DllImport("shell32.dll")]
        public static extern int SHQueryUserNotificationState(out int state);'
      $owner=[Diagnostics.Process]::GetProcessById(${process.pid})
      [int]$state=0
      while(!$owner.HasExited){
        [void][Mai.Quiet]::SHQueryUserNotificationState([ref]$state)
        if($state -in 2,3,4){'hide'}else{'show'}
        Start-Sleep -Milliseconds 1500
      }`;
    const child=this.monitor=spawn('powershell.exe',['-NoProfile','-NonInteractive','-WindowStyle','Hidden','-Command',script],{windowsHide:true,stdio:['ignore','pipe','ignore']});
    child.stdout.on('data',data=>{
      if(child!==this.monitor) return;
      const hide=data.toString().trim()==='hide';
      if(hide===this.hidden) return;
      this.hidden=hide;
      if(hide) this.getWindow()?.hide();
      else this.getWindow()?.showInactive();
    });
    const stop=()=>{ if(child===this.monitor) this.fullscreen(false); };
    child.once('error',stop);
    child.once('exit',stop);
  }

  async transfer(importing) {
    const filters=[{name:'Mai memory',extensions:['json']}];
    try {
      if(importing) {
        const {filePaths,canceled}=await dialog.showOpenDialog({filters,properties:['openFile']});
        if(canceled) return;
        const next=Companion.memory(this.read(filePaths[0]));
        const choice=await dialog.showMessageBox({message:'Restore this Mai memory?',detail:'Your current memory will be kept in mai-memory.json.previous.',buttons:['Cancel','Restore'],cancelId:0,defaultId:0});
        if(choice.response!==1) return;
        fs.copyFileSync(this.file,this.file+'.previous');
        fs.writeFileSync(this.file+'.tmp',JSON.stringify(next));
        fs.renameSync(this.file+'.tmp',this.file);
        this.memory=next;
        this.getWindow()?.reload();
      } else {
        this.send('save');
        const {filePath,canceled}=await dialog.showSaveDialog({filters,defaultPath:'Mai.json'});
        if(!canceled) fs.writeFileSync(filePath,JSON.stringify(this.memory,null,2));
      }
    } catch(e) { dialog.showErrorBox('Mai memory',e.message); }
  }

  menu() {
    const settings=this.settings;
    const action=(label,key)=>({label,click:()=>this.send(key)});
    return [
      ...(this.control ? [{label:'One Mai',submenu:[
        {label:'Bring Mai here',click:()=>this.control(process.platform==='darwin'?'mac':'windows')},
        {label:'Send to phone',click:()=>this.control('android')},
        ...(this.host?[{label:'Send to Mac',click:()=>this.control('mac')},
          {label:'Mirror on all devices',type:'checkbox',checked:this.host.mode==='mirror',
           click:item=>this.control(item.checked?'mirror':'single')}]:[])
      ]}] : []),
      ...(this.pair ? [{label:'Pair with Windows…',click:this.pair}] : []),
      action('Come sit nearby','near'),action('Remember this spot','remember'),action('Go to favourite spot','home'),
      {label:'Little things',submenu:[
        ...objects.map(k=>action(k[0].toUpperCase()+k.slice(1),k)),action('Put away','clear'),
        {label:'Occasional surprises',type:'checkbox',checked:settings.get('surprises')!==false,click:item=>{
          settings.set('surprises',item.checked);
          this.send(item.checked?'automatic':'manual');
        }}
      ]},
      {label:'Hide during fullscreen or presentations',type:'checkbox',checked:!!settings.get('quietFullscreen'),click:item=>{
        settings.set('quietFullscreen',item.checked);
        this.fullscreen(item.checked);
      }},
      {label:'Mai’s diary',click:()=>{
        const d=this.memory.diary;
        dialog.showMessageBox({message:'Together since '+new Date(this.memory.born).toLocaleDateString(),
          detail:d.slice(-10).reverse().map(e=>new Date(e.time).toLocaleString()+'   '+moments[e.event]).join('\n\n')||'Our first day together.'});
      }},
      {label:'Keep diary entries',type:'checkbox',checked:settings.get('diary')!==false,click:item=>{
        settings.set('diary',item.checked);
        this.send(item.checked?'diary':'private');
      }},
      {label:'Save a copy of Mai…',click:()=>this.transfer(false)},
      {label:'Restore Mai…',click:()=>this.transfer(true)}
    ];
  }
}
module.exports=CompanionTray;
