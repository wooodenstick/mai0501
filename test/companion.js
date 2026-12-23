const assert = require('assert');
const Behaviour = require('../src/behaviour/BehaviourEngine');
const Movement = require('../src/movement/MovementSystem');
const Animation = require('../src/animation/AnimationController');
const {Companion,objects} = require('../src/behaviour/Companion');
const manifest = require('../assets/mai/sprites/sprite_manifest.json');
const {sequence,encode} = require('../scripts/baby_mai');
const {mirrorGrid}=require('../scripts/generate_sprites');

const now = new Date(2026,5,1,10).getTime();
const b=new Behaviour();
const size={width:68,height:68};
const m=new Movement({width:1000,height:700},size);
const a=new Animation(manifest);
let saved;
const life=b.life=new Companion(b,m,undefined,mem=>saved=JSON.parse(JSON.stringify(mem)),now);
const env={cursorIdleMs:0,catSize:size,cursorPos:{x:980,y:200}};
function tick(ms=100) {
  Object.assign(env,{x:m.x,y:m.y,currentEdge:m.currentEdge});
  const state=b.update(ms,env);
  m.update(ms/1000,state);
  assert(m.onEdge());
  return state;
}

for(const [state,clip] of [['IDLE','idle'],['SITTING','sit'],['WALKING','walk'],['RUNNING','run'],['RUNNING','trot']]) {
  const pose=a.update(0,{state,intent:clip,facing:'left',travelPixels:0});
  assert.strictEqual(pose.clip,clip+'_left');
  assert.strictEqual(pose.frameIndex,0);
  const key=encode(mirrorGrid(sequence(clip)[0]));
  assert(key.equals(require('fs').readFileSync(require('path').join(__dirname,'../assets/mai/animations',pose.clip,'frame_0.png'))));
}
for(const kind of objects) {
  life.command(kind,now);
  assert.strictEqual(tick().intent,'object');
  assert.strictEqual(life.item.kind,kind);
}
life.command('clear',now);
life.command('remember',now);
const home=m.x;
life.command('near',now);
assert.strictEqual(tick().intent,'visit');
for(let i=0;b.intent==='visit'&&i<500;i++) tick();
assert.strictEqual(m.currentEdge,'right');
assert.strictEqual(b.intent,'nest');
assert(Math.abs(m.y-234)<0.01);
life.command('home',now);
tick();
for(let i=0;b.intent==='visit'&&i<500;i++) tick();
assert.strictEqual(m.currentEdge,'bottom');
assert(Math.abs(m.x-home)<m.perimeterLength()/96+1);

b.setInteractionState('BEING_CARRIED');
life.command('feather',now);
assert.strictEqual(tick().state,'BEING_CARRIED');
b.releaseInteraction();
assert.strictEqual(tick().intent,'object');
life.command('clear',now);
env.cursorIdleMs=21000;
assert.strictEqual(tick().state,'DOZING');
assert.strictEqual(tick(6000).state,'NAPPING');
env.cursorIdleMs=0;
life.command('return',now);
assert.strictEqual(tick().state,'WAKING');
tick(5000);
life.morning=new Date().toDateString();
assert.strictEqual(tick().intent,'hello');
life.pet(now,3);
life.snapshot(now);
assert(saved.familiarity>0);
const restored=new Companion(new Behaviour(),m,saved,()=>{},now+3600000);
assert.strictEqual(restored.mem.id,life.mem.id);
assert(restored.reunion);
assert.strictEqual(restored.b.currentState,'NAPPING');
assert.strictEqual(restored.b.energy,100);
const bad=Companion.memory({hours:[-1,Infinity],spots:[999999],diary:[{event:'other',time:now}]},now);
assert.strictEqual(bad.hours.length,24);
assert.strictEqual(bad.hours[1],0);
assert.strictEqual(bad.spots[0],10000);
assert.strictEqual(bad.diary.length,0);
life.diaryEnabled=false;
const count=life.mem.diary.length;
life.record('pet',Date.now()+3600000);
assert.strictEqual(life.mem.diary.length,count);
console.log('Verified five keys, nine objects, perimeter visits, interruption, reunion and private memory.');

// A check-in can be reciprocated once, never overriding sleep or pickup.
{
  const cat=new Behaviour(), edge=new Movement({width:1000,height:700},size);
  const friend=cat.life=new Companion(cat,edge,undefined,()=>{});
  const e={x:edge.x,y:edge.y,currentEdge:'bottom',catSize:size,cursorIdleMs:10,cursorPos:{x:90,y:90}};
  friend.nextLook=0;
  assert.strictEqual(cat.update(100,e).intent,'eye_contact');
  const clock=new Animation(manifest);
  const look=p=>clock.update(100,{state:'SITTING',intent:'eye_contact',facing:'left',stateProgress:p}).frameIndex;
  assert.deepStrictEqual([0,.14,.3,.45,.55,.65,.8,.99].map(look),[0,10,11,12,13,12,10,0]);
  e.cursorPos={x:edge.x+34,y:edge.y+34};
  assert.strictEqual(cat.update(1100,e).intent,'lean_in');
  assert.strictEqual(cat.update(2000,e).intent,'perch');
  cat.registerPet(1);
  friend.pet(Date.now()-2100,1);
  assert.strictEqual(cat.update(100,e).state,'BEING_PETTED');
  assert.strictEqual(cat.update(1700,e).intent,'thank_you');
  e.cursorIdleMs=20500;
  assert.strictEqual(cat.update(100,e).state,'DOZING');
  cat.setInteractionState('BEING_CARRIED');
  assert.strictEqual(cat.update(100,e).state,'BEING_CARRIED');
}
