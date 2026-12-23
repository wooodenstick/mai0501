// Local rhythms and short, interruptible intentions. Only the movement system
// can change position. Destinations are fractions of the work-area perimeter.
const moments = {
  hello: 'I heard you come back and gave you a slow blink.',
  pet: 'I leaned into your hand and purred.',
  home: 'I went back to my favourite little spot.',
  work: 'I settled down beside you while you worked.',
  miss: 'The speck got away. I washed my paws.',
  dash: 'I had a little burst of zoomies.',
  box: 'I tucked myself into a cardboard box.',
  yarn: 'I batted a ball of yarn.', feather: 'I pounced on a feather.',
  butterfly: 'I tried to catch a butterfly.', treat: 'I found a treat.',
  plant: 'I inspected a leaf.', cushion: 'I curled up on my cushion.',
  sunlight: 'I settled in a patch of sunshine.', rain: 'I watched the rain.'
};
const objects = ['yarn','box','cushion','feather','butterfly','sunlight','treat','plant','rain'];
const limit = (x,max=100) => Math.max(0,Math.min(max,x));
const minute = 60000;

class Companion {
  static memory(raw={},now=Date.now()) {
    const number = (x,fallback,max=100) => Number.isFinite(x) ? limit(x,max) : fallback;
    const bins = (source,n) => Array.from({length:n},(_,i)=>number(source?.[i],0,10000));
    return {
      version:1, id:typeof raw.id==='string' && /^[a-f0-9-]{36}$/i.test(raw.id) ? raw.id : globalThis.crypto.randomUUID(),
      name:'Mai', born:number(raw.born,now,now), seen:number(raw.seen,0,now),
      touched:number(raw.touched,0,now), position:number(raw.position,null,1),
      facing:raw.facing==='left'?'left':'right', asleep:raw.asleep===true,
      energy:number(raw.energy,80), comfort:number(raw.comfort,50),
      familiarity:number(raw.familiarity,0), affection:number(raw.affection,50),
      play:number(raw.play,50), curiosity:number(raw.curiosity,60),
      spots:bins(raw.spots,48), hours:bins(raw.hours,24), toys:bins(raw.toys,objects.length),
      diary:Array.isArray(raw.diary) ? raw.diary.slice(-128).filter(e=>e &&
        Object.hasOwn(moments,e.event) && typeof e.event==='string' &&
        Number.isFinite(e.time) && e.time>0 && e.time<=now).map(({event,time})=>({event,time})) : []
    };
  }

  constructor(b,m,raw,save,now=Date.now()) {
    const mem=this.mem=Companion.memory(raw,now);
    this.b=b;
    this.m=m;
    this.save=save;
    this.nextSave=now+minute;
    this.nextChoice=now+6000;
    this.nextToy=now+12*minute;
    this.nextBlink=now+9000;
    this.nextLook=now+5500;
    this.afterStroke=false;
    this.nextEar=now+4000;
    this.nextChase=0;
    this.nextCorner=0;
    this.lastCarry=0;
    this.touchUntil=0;
    this.busyUntil=0;
    this.automatic=true;
    this.diaryEnabled=true;
    this.hour=-1;
    this.nextClock=0;
    const away=mem.seen ? now-mem.seen : 0;
    b.energy=limit(mem.energy+away/minute*2);
    b.affection=mem.affection;
    b.curiosity=mem.curiosity;
    b.facing=mem.facing;
    if(mem.position!==null) {
      const p=m.posForPerimeter(mem.position*m.perimeterLength());
      m.setPosition(p.x,p.y);
    }
    if(away>5*minute || mem.asleep) {
      b.transitionTo('NAPPING',Infinity,'quiet_loaf');
      this.reunion=away>5*minute;
    }
    this.clock(now);
  }

  clock(now) {
    if(now<this.nextClock) return;
    this.nextClock=now+10000;
    const h=this.hour=new Date(now).getHours();
    const familiar=this.mem.hours[h]/Math.max(10,...this.mem.hours);
    this.night=(h>=23 || h<6) && familiar<0.65;
    this.evening=h>=17 && h<22;
    this.sleepiness=limit(75-this.b.energy+(this.night?55:0)-15*familiar);
    this.b.config.playfulWeight=this.night?1:Math.round(4+this.mem.play/10+(this.evening?9:0)+4*familiar);
  }

  snapshot(now) {
    const {b,m,mem}=this;
    if(m.currentEdge) mem.position=m.perimeterCoord()/Math.max(1,m.perimeterLength());
    mem.seen=now;
    mem.asleep=b.currentState==='NAPPING'||b.currentState==='SLEEPING';
    mem.energy=b.energy;
    mem.affection=b.affection;
    mem.curiosity=b.curiosity;
    mem.facing=b.facing;
    this.save(mem);
  }

  record(event,now) {
    if(!this.diaryEnabled) return;
    const diary=this.mem.diary;
    if(diary.some(e=>e.event===event && now-e.time<30*minute)) return;
    diary.push({event,time:now});
    if(diary.length>128) diary.shift();
    this.snapshot(now);
  }

  remember(weight) {
    const m=this.m;
    if(!m.currentEdge) return;
    const i=Math.round(48*m.perimeterCoord()/Math.max(1,m.perimeterLength()))%48;
    this.mem.spots[i]=limit(this.mem.spots[i]+weight,10000);
  }

  pet(now,count) {
    const mem=this.mem;
    if(now-mem.touched>3000) {
      mem.familiarity=limit(mem.familiarity+0.6);
      this.remember(2);
    }
    mem.touched=now;
    mem.comfort=limit(mem.comfort+2);
    this.touchUntil=now+4200;
    this.afterStroke=true;
    this.nextLook=now+1900;
    this.afterPet=now+1350;
    if(count>=3) this.record('pet',now);
  }

  carry(now) {
    this.protest=this.lastCarry>0 && now-this.lastCarry<9000;
    this.afterStroke=false;
    this.lastCarry=now;
    this.mem.touched=now;
    this.afterPet=0;
    this.item=null;
    this.m.tripRemaining=null;
    return this.protest;
  }

  command(action,now) {
    if(action==='near'||action==='home') {
      this.item=null;
      this.pending=null;
      this.near=this.goHome=false;
    }
    if(action==='diary'||action==='private') this.diaryEnabled=action==='diary';
    else if(action==='return') {
      this.reunion=true;
      this.b.energy=limit(this.b.energy+15);
    } else if(action==='active') this.busyUntil=now+4500;
    else if(action==='clear') {
      this.pending=null;
      this.item=null;
      if(this.b.intent==='visit'||this.b.intent==='object') this.b.transitionTo('IDLE',1500);
    } else if(objects.includes(action)) {
      this.pending=action;
      this.item=null;
      if(this.b.intent==='object'||this.b.intent==='visit') this.b.transitionTo('IDLE',1500);
    }
    else if(action==='home') this.goHome=true;
    else if(action==='remember') this.remember(8);
    else if(action==='near') this.near=true;
  }

  // Orthogonal projection onto the nearest edge, leaving the pointer clear.
  beside(cursor) {
    const m=this.m, r=m.catSize.width/2, w=m.maxX(), h=m.maxY();
    const x=limit(cursor.x-r,w),y=limit(cursor.y-r,h);
    const d=Math.min(x,y,w-x,h-y);
    const dest=d===h-y?x:d===w-x?w+h-y:d===y?2*w+h-x:2*w+h+y;
    return dest+(dest>m.perimeterCoord()?-1:1)*r*2;
  }

  visit(dest,reason,now) {
    const m=this.m,L=m.perimeterLength();
    if(!L) return;
    const distance=((dest-m.perimeterCoord()+1.5*L)%L)-L/2;
    this.reason=reason;
    this.nextChoice=now+45000;
    if(Math.abs(distance)<1) return this.arrive(now);
    m.tripRemaining=distance;
    this.b.transitionTo('EXPLORING',Infinity,'visit');
  }

  arrive(now) {
    const b=this.b,kind=this.reason;
    if(kind==='home'||kind==='work') {
      b.transitionTo('SITTING',kind==='work'?13000:8000,'nest');
    } else {
      const rest=kind==='cushion'||kind==='sunlight';
      const watch=kind==='plant'||kind==='rain';
      b.transitionTo(rest?'SLEEPING':watch?'WATCHING':kind==='box'?'SITTING':
        kind==='treat'?'GROOMING':'PLAYING',rest?14000:watch?6500:kind==='box'?9000:2400,'object');
      this.item={kind,start:now,end:now+b.stateDuration};
      this.mem.comfort=limit(this.mem.comfort+2);
      if(!rest&&!watch) this.mem.play=limit(this.mem.play+1);
    }
    this.record(kind,now);
  }

  animate(state,now) {
    const sleep=state.state==='NAPPING';
    if(now>=this.nextEar) {
      this.micro=4+Math.floor(Math.random()*4);
      this.microEnd=now+(sleep?260:320);
      this.nextEar=now+(sleep?17000:3400)*(1+Math.random());
    }
    state.micro=now<this.microEnd?this.micro:0;
    if(state.state==='BEING_CARRIED') state.tempo=this.protest?1.6:now-this.lastCarry>1800?0.48:1;
    if(state.state==='SITTING'||state.state==='IDLE') state.tempo=now<this.windUntil?1.45:this.night?0.72:0.92;
  }

  checkIn(env,now,working) {
    const b=this.b;
    const close=Math.hypot(env.cursorPos.x-env.x-env.catSize.width/2,
      env.cursorPos.y-env.y-env.catSize.height/2)<env.catSize.width*1.6;
    if(b.intent==='eye_contact'||b.intent==='thank_you'||b.intent==='lean_in') {
      // If the pointer comes closer during the look, answer once.
      if(b.intent==='eye_contact' && close && b.stateTimer>900 && env.cursorIdleMs<600) {
        b.transitionTo('SITTING',1900,'lean_in');
        this.nextBlink=now+20000;
      }
      if(b.stateTimer<b.stateDuration) return true;
      if(this.wasBeside) {
        this.wasBeside=false;
        b.transitionTo('SITTING',6000,'nest');
      } else if(this.resumeWalk) {
        b.transitionTo('WALKING',3000,'resume_patrol');
      } else b.transitionTo('SITTING',1600,'perch');
      return true;
    }
    if(now<this.nextLook || env.cursorIdleMs>12000 || b.intent==='approach' ||
        b.intent==='slow_down' || b.intent==='wind_down') return false;
    const walking=b.currentState==='WALKING';
    if(walking && b.stateTimer<1350) return false;
    this.wasBeside=b.intent==='nest';
    this.resumeWalk=walking && !close;
    const thanks=this.afterStroke && now<this.touchUntil+4500;
    this.afterStroke=false;
    if(!walking) b._updateCursorWatch(env);
    const delay=14000+Math.random()*12000-this.mem.familiarity*30;
    this.nextLook=now+delay*(working?1.65:1);
    this.nextBlink=now+10000;
    b.attentionCooldown=5500;
    b.transitionTo('SITTING',thanks?2800:3200+Math.random()*900,
      thanks?'thank_you':'eye_contact');
    return true;
  }

  tick(env,now) {
    const {b,m,mem}=this;
    this.clock(now);
    const idle=env.cursorIdleMs;
    const working=now<this.busyUntil;
    if(now>=this.nextSave) {
      this.nextSave=now+minute;
      if(idle<minute || working) {
        mem.hours[this.hour]=limit(mem.hours[this.hour]+1,10000);
        mem.familiarity=limit(mem.familiarity+0.015);
        b.curiosity=limit(b.curiosity+1);
      }
      this.snapshot(now);
    }
    if(idle>5*minute) this.reunion=true;
    if(this.item && (now>=this.item.end || b.intent!=='object')) this.item=null;
    if(b.currentState==='RUNNING') this.windUntil=now+4600;
    if(b.currentState==='JUMPING'||b.currentState==='STALKING'||b.intent==='short_dash') return false;
    if(b.intent==='visit' && (this.pending||this.goHome||this.near)) {
      m.tripRemaining=null;
      b.transitionTo('IDLE',1500);
    }
    if(b.intent==='visit') {
      if(m.tripRemaining===null) this.arrive(now);
      return true;
    }
    if(this.item) return true;
    if(b.intent==='object') {
      b.transitionTo(b.currentState==='PLAYING'?'GROOMING':'STRETCHING',2100,'after_object');
      return true;
    }
    if(this.pending) {
      const kind=this.pending;
      this.pending=null;
      mem.toys[objects.indexOf(kind)]++;
      this.reason=kind;
      this.arrive(now);
      return true;
    }
    if((b.intent==='recovering'||b.intent==='settled') && this.dropped) {
      this.dropped=false;
      this.remember(1);
      b.transitionTo('SITTING',950,'shake');
      this.nextChoice=now+5500;
      return true;
    }
    if(b.intent==='slow_down' && b.stateTimer>=b.stateDuration) {
      b.facing=b.facing==='right'?'left':'right';
      b.transitionTo('LOOKING_AROUND',1100,'look_back');
      return true;
    }
    if(b.intent==='look_back' && b.stateTimer>=b.stateDuration) {
      if(Math.random()<0.38) {
        b.transitionTo('GROOMING',2200,'miss');
        this.record('miss',now);
      } else b.transitionTo('SITTING',3400,'perch');
      return true;
    }
    if(b.intent==='just_awake' && this.hour>=5 && this.hour<12 && this.morning!==new Date(now).toDateString()) {
      this.morning=new Date(now).toDateString();
      b.transitionTo('STRETCHING',2700,'morning');
      return true;
    }
    if(b.intent==='sleepy' && b.stateTimer>=b.stateDuration) {
      b.transitionTo('SLEEPING',8500,'loaf');
      return true;
    }
    if(!this.goHome && !this.near && b.currentState!=='SITTING' && b.currentState!=='IDLE' && b.currentState!=='WALKING') return false;
    if(this.reunion && idle<20000 && b.intent!=='morning') {
      this.reunion=false;
      b._updateCursorWatch(env);
      b.transitionTo('SITTING',2400,'hello');
      this.nextLook=now+16000;
      this.record('hello',now);
      this.nextChoice=now+3000;
      this.near=true;
      return true;
    }
    if(this.near || this.goHome) {
      if(b.intent==='hello' && b.stateTimer<2300) return true;
      const home=this.goHome;
      this.goHome=this.near=false;
      this.visit(home?mem.spots.indexOf(Math.max(...mem.spots))*m.perimeterLength()/48:this.beside(env.cursorPos),home?'home':'work',now);
      return true;
    }
    if((b.intent==='shake'||b.intent==='bump'||b.intent==='hello'||b.intent==='sleepy') && b.stateTimer<b.stateDuration) return true;
    if(this.checkIn(env,now,working)) return true;
    if(now<this.touchUntil || b.intent==='approach'||b.intent==='slow_down') return false;
    if(this.fastUntil>now && now>this.nextChase && b.energy>45 && !this.night) {
      this.nextChase=now+45000;
      b._updateCursorWatch(env);
      b.transitionTo('STALKING',1050,'cursor_game');
      return true;
    }
    if(now>this.nextBlink && idle<3500 && b.currentState==='SITTING' &&
      Math.hypot(env.cursorPos.x-m.x-m.catSize.width/2,env.cursorPos.y-m.y-m.catSize.height/2)<m.catSize.width*1.5) {
      this.nextBlink=now+24000;
      b._updateCursorWatch(env);
      b.transitionTo('SITTING',1900,mem.comfort>55?'bump':'hello');
      return true;
    }
    if(now>this.nextCorner && b.currentState==='WALKING' && m.distanceToCorner(b.facing)<10) {
      this.nextCorner=now+90000;
      b.facing=b.facing==='left'?'right':'left';
      b.transitionTo('LOOKING_AROUND',1450,'inspect');
      return true;
    }
    if(b.intent==='nest' && b.stateTimer<b.stateDuration) return true;
    if(working && b.intent==='nest') {
      b.stateTimer=0;
      return true;
    }
    if(now<this.nextChoice) return false;
    this.nextChoice=now+15000+Math.random()*18000;
    if(this.automatic && !this.night && now>this.nextToy) {
      this.nextToy=now+minute*(15+Math.random()*18);
      const fav=mem.toys.indexOf(Math.max(...mem.toys));
      this.pending=mem.toys[fav] && Math.random()<0.45 ? objects[fav] :
        (this.hour<12?'sunlight':this.evening?'yarn':'butterfly');
    } else if(working || Math.random()<(b.affection+mem.familiarity)/700) {
      this.near=true;
    } else if(Math.max(...mem.spots)>1 && Math.random()<0.18) {
      this.goHome=true;
    } else if(Math.random()<this.sleepiness/100) {
      b.transitionTo('SITTING',6500,'sleepy');
      return true;
    } else if(!this.night && b.energy>40 && Math.random()<b.curiosity/100) {
      b.curiosity=limit(b.curiosity-4);
      const dash=this.evening && Math.random()<0.32;
      b.transitionTo('RUNNING',dash?1350:2800,dash?'zoomies':'trot');
      if(dash) this.record('dash',now);
      return true;
    }
    return false;
  }
}
if(typeof module!=='undefined') module.exports={Companion,moments,objects};

