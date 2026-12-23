// One authority per LAN session. Use host time, never client clocks, for expiry.
const {randomUUID}=require('crypto');
const {Companion}=require('../src/behaviour/Companion');
const states=new Set(('IDLE WALKING RUNNING SITTING DOZING WAKING NAPPING SLEEPING STRETCHING GROOMING JUMPING WATCHING LOOKING_AROUND PLAYING STALKING TAIL_CHASING YAWN BEING_PETTED DEEPLY_RELAXED').split(' '));
function normalize(frame) {
  if(!frame||!states.has(frame.state)) return null;
  return {
    state:frame.state, intent:typeof frame.intent==='string'?frame.intent.slice(0,40):null,
    duration:Number.isFinite(frame.duration)?Math.max(1,Math.min(60000,frame.duration)):null,
    elapsed:Math.max(0,Math.min(60000,Number(frame.elapsed)||0)),
    facing:frame.facing==='left'?'left':'right',
    energy:Math.max(0,Math.min(100,Number(frame.energy)||0)),
    affection:Math.max(0,Math.min(100,Number(frame.affection)||0)),
    curiosity:Math.max(0,Math.min(100,Number(frame.curiosity)||0))
  };
}
class Presence {
  constructor(mirror=false){
    this.mode=mirror?'mirror':'single';
    this.owner='windows';
    this.epoch=randomUUID();
    this.last=new Map();
    this.hold=0;
    this.frame=null;
    this.idle=0;
  }
  choose(who,now,hold=0){
    if(who!=='windows' && !(now-this.last.get(who)<7000))return false;
    if(who!==this.owner){
      this.epoch=randomUUID();
      this.owner=who;
      this.since=now;
    }
    this.hold=now+hold;
    return true;
  }
  beat(who,packet={},now=Date.now()){
    const desktop=who==='windows';
    if(!desktop && who!=='android' && who!=='mac')throw Error('Unknown device');
    const valid=packet.epoch===this.epoch;
    if(desktop)this.idle=packet.idle||0;
    if(packet.awake===false)this.last.delete(who);
    else this.last.set(who,now);
    if(valid && this.owner===who && packet.frame){
      const f=normalize(packet.frame);
      if(f){this.frame=f;this.at=now;}
    }
    if(this.owner!=='windows' && !(now-this.last.get(this.owner)<7000))this.choose('windows',now);
    if(packet.claim && packet.awake!==false)this.choose(who,now,18000);
    else if(now>=this.hold){
      if(desktop && this.idle<2 && this.owner!=='windows')this.choose('windows',now,5000);
      else if(!desktop && packet.awake!==false &&
        (packet.wake || (this.idle>=45 && this.owner==='windows')))this.choose(who,now,10000);
    }
    return this.view(who,now);
  }
  view(who,now=Date.now()){
    const frame=this.frame&&now-this.at<30000?{...this.frame,elapsed:this.frame.elapsed+Math.max(0,now-this.at)}:null;
    return {mode:this.mode,owner:this.owner,epoch:this.epoch,lead:this.owner===who,
      visible:this.mode==='mirror'||this.owner===who,frame};
  }
}

function attach(dir,tray){
  const hub=new Presence(tray.settings.get('mirrorMai'));
  function display(){
    const state=hub.view('windows');
    const status=state.mode+' '+state.owner;
    if(tray.lastStatus!==status){
      tray.lastStatus=status;
      require('fs').writeFileSync(require('path').join(dir,'presence.txt'),status);
    }
    tray.showPresence(state);
    if(state.frame && !state.lead) Object.assign(tray.memory,{
      energy:state.frame.energy,affection:state.frame.affection,curiosity:state.frame.curiosity,
      asleep:['NAPPING','SLEEPING'].includes(state.frame.state)});
  }
  tray.host=hub;
  tray.control=command=>{
    if(command==='mirror'||command==='single'){
      hub.mode=command;
      tray.settings.set('mirrorMai',command==='mirror');
    }else if(!hub.choose(command,Date.now(),60000)){
      require('electron').dialog.showMessageBox({message:'Mai cannot reach that device yet.',detail:'Open Mai on the paired device and keep it awake.'});
    }
    display();
  };
  tray.heartbeat=idle=>{
    hub.beat('windows',{idle,frame:tray.frame,epoch:tray.frameEpoch,claim:tray.claim});
    tray.claim=false;
    display();
  };
  return data=>{
    const who=data.device;
    const active=hub.owner===who && data.epoch===hub.epoch;
    hub.beat(who,data);
    if(data.target==='android')hub.choose('android',Date.now(),60000);
    const presence=hub.view(who);
    if((active || (data.claim && data.memory?.touched>tray.memory.touched)) && data.memory?.id===tray.memory.id){
      const next=Companion.memory(data.memory);
      const combined=require('./home').merge(tray.memory,next);
      for(const k of ['energy','affection','curiosity','asleep','play','comfort'])combined[k]=next[k];
      if(JSON.stringify(combined)!==JSON.stringify(tray.memory))tray.applyRemote(combined);
    }
    display();
    return presence;
  };
}
module.exports={Presence,attach};
