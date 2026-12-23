const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Movement = require('../src/movement/MovementSystem');
const Behaviour = require('../src/behaviour/BehaviourEngine');
const { sequence, encode } = require('../scripts/baby_mai');
const { mirrorGrid } = require('../scripts/generate_sprites');

const bounds = { width: 1920, height: 1032 };
const size = { width: 83, height: 83 };
for (const [x,y,edge] of [[130,400,'left'],[1550,400,'right'],[900,400,'top'],[920,500,'bottom']]) {
  const m = new Movement(bounds,size);
  const b = new Behaviour();
  m.setPosition(x,y);
  b.releaseInteraction();
  for (let i=0; i<150 && !m.onEdge(); i++) {
    const state = b.update(100, {currentEdge: m.currentEdge});
    assert.strictEqual(state.intent,'return_to_edge');
    m.update(0.1,state);
    assert.strictEqual(edge === 'left' || edge === 'right' ? m.y : m.x,
                       edge === 'left' || edge === 'right' ? y : x);
  }
  assert.strictEqual(m.currentEdge, edge);
  for (const state of ['JUMPING','RUNNING','CLIMBING','WALKING','EXPLORING','PLAYING']) {
    for (let i=0; i<200; i++) {
      const beforeX=m.x, beforeY=m.y;
      m.update(0.1,{state,facing:'right'});
      assert(m.x===beforeX || m.y===beforeY, 'No diagonal shortcut at a corner');
      assert(m.onEdge(),state+' left the perimeter');
      assert(m.x===0 || m.x===m.maxX() || m.y===0 || m.y===m.maxY());
    }
  }
}
const floor = new Movement(bounds,size);
floor.setBounds({width:1920,height:1010});
floor.setCatSize({width:72,height:72});
assert.strictEqual(floor.y+72,1010);

const root = path.join(__dirname,'../assets/mai');
const manifest = require('../assets/mai/sprites/sprite_manifest.json');
assert.strictEqual(Object.keys(manifest.frames).length,40);
assert.strictEqual(manifest.meta.totalFrames,294);
for (const [clip,info] of Object.entries(manifest.animations)) {
  const action = clip.replace(/_(left|right)$/,'');
  const frames = sequence(action);
  assert.strictEqual(frames.length,info.frameCount);
  frames.forEach((grid,i) => {
    if (clip.endsWith('_left')) grid=mirrorGrid(grid);
    const name=clip+' frame '+i;
    assert(encode(grid).equals(fs.readFileSync(path.join(root,info.frameFiles[i]))),name);
    const gap = 35 - grid.findLastIndex(row => row.includes('o'));
    if (action === 'stalk' || action.startsWith('climb')) assert.strictEqual(gap,2,name);
    else if (action === 'run') assert(gap >= 0 && gap <= 3,name);
    else if (action === 'trot') assert(gap <= 1,name);
    else if (action === 'jump') {
      assert(gap >= 2 && gap <= 11,name);
      if (i === 5) assert(gap >= 8,name);
      if (i === 0 || i === 9) assert.strictEqual(gap,2,name);
    } else if (action !== 'carried' && action !== 'falling') assert.strictEqual(gap,0,name);
    const solid = new Set();
    grid.forEach((row,y)=>row.forEach((p,x)=>{ if (p!=='.') solid.add(y*36+x); }));
    if (clip==='sit_left' && i===0) assert.strictEqual(solid.size,375);
    // Compare visible area to the seated portrait, allowing for folded limbs.
    if (['idle','walk','trot','run','stalk','jump','landing','climb_up','climb_down'].includes(action)) {
      assert(solid.size>=375*0.84 && solid.size<=375*1.12,name+' size drift');
    }
    const stack=[solid.values().next().value];
    while(stack.length) {
      const p=stack.pop();
      if (!solid.delete(p)) continue;
      for (const d of [-37,-36,-35,-1,1,35,36,37]) if(solid.has(p+d)) stack.push(p+d);
    }
    assert.strictEqual(solid.size,0,name+' has detached pixels');
  });
}
console.log('Verified all 294 baby MAI frames, four nearest-edge routes and work-area resizing.');

const Interaction = require('../src/interaction/InteractionController');
const drag = new Interaction();
drag.onThrow = (x,y,vx,vy) => {
  assert.strictEqual(vx,0);
  assert.strictEqual(vy,0);
};
drag.cursorHistory = [{x:0,y:0,time:-400},{x:900,y:500,time:-300}];
drag.endPickupAndThrow();


// Each leg has exactly one touchdown in a cycle. During stance the
// left-facing body advances left and the planted foot moves right locally.
const side=require('../scripts/approved_poses');
for(const gait of ['walk','trot','run','climb_up','climb_down']) {
  const n=side.length[gait];
  const landings=Array(n).fill(0);
  for(const hind of [false,true]) for(const far of [false,true]) {
    let contacts=0;
    for(let i=0;i<n;i++) {
      const prev=side.foot(gait,(i+n-1)%n,hind,far);
      const next=side.foot(gait,i,hind,far);
      if(!next.up && !prev.up) assert.strictEqual(next.x-prev.x,gait==='run'?2:1,gait);
      if(!next.up && prev.up) {
        contacts++;
        landings[i]++;
      }
    }
    assert.strictEqual(contacts,1);
  }
  if(gait==='trot') assert.deepStrictEqual(landings,[2,0,0,0,0,0,2,0,0,0,0,0]);
  if(gait==='walk') assert.deepStrictEqual(landings,[1,0,0,1,0,0,1,0,0,1,0,0]);
}

// Planted paws follow travelled pixels, independent of elapsed time.
const Animation = require('../src/animation/AnimationController');
for (const width of [54,63,68,72,83]) {
  const m = new Movement(bounds,{width,height:width});
  const a = new Animation(manifest);
  const walk = {state:'WALKING',facing:'right',travelPixels:0};
  assert.strictEqual(a.update(400,walk).frameIndex,0);
  let distance=0;
  for (const dt of [17,33,51,77,88,120,90,11,150]) {
    const x=m.x;
    m.update(dt/1000,walk);
    walk.travelPixels=(m.x-x)*36/width;
    distance+=walk.travelPixels;
    assert.strictEqual(a.update(dt,walk).frameIndex,Math.floor(distance)%side.length.walk);
    assert.strictEqual(m.y+width,bounds.height);
  }
}

for(const facing of ['left','right']) {
  const anim=new Animation(manifest);
  const move=(state,intent,travelPixels)=>anim.update(16,{state,intent,facing,travelPixels}).frameIndex;
  assert.strictEqual(move('WALKING','patrol',5.5),5);
  assert.strictEqual(move('RUNNING','trot',0.5),6);
  assert.strictEqual(move('RUNNING','zoomies',2),7);
  assert.strictEqual(move('WALKING','slow_down',0),7);
  assert.strictEqual(move('EXPLORING','visit',5),0);
}
for (const [edge,dx,dy] of [['bottom',1,0],['top',-1,0],['left',0,1],['right',0,-1]]) {
  const b = new Behaviour();
  const env = {currentEdge:edge,catSize:size,x:400,y:400,cursorPos:{x:0,y:0}};
  b.update(16,env);
  env.cursorPos={x:441+dx*100,y:441+dy*100};
  assert.strictEqual(b.update(20,env).intent,'notice');
  assert.strictEqual(b.facing,'right');
  assert.strictEqual(b.update(700,env).intent,'approach');
  env.cursorPos={x:441+dx*40,y:441+dy*40};
  assert.strictEqual(b.update(50,env).intent,'bat_once');
  assert.strictEqual(b.update(600,env).state,'GROOMING');
  b.transitionTo('SLEEPING',8000,'curl');
  env.cursorPos={x:441,y:441};
  assert.strictEqual(b.update(50,env).state,'SLEEPING');
  b.transitionTo('RUNNING',2000);
  const energy=b.energy;
  assert.strictEqual(b.update(2000,env).intent,'slow_down');
  assert(b.energy<energy);
}

for (const edge of ['bottom','right','top','left']) {
  const m = new Movement(bounds, {width:68,height:68});
  const animation = new Animation(manifest);
  m.setPosition(edge==='right'?m.maxX():edge==='left'?0:800,
                edge==='bottom'?m.maxY():edge==='top'?0:400);
  for (let i=0; i<10; i++) {
    const step={state:'JUMPING',stateProgress:(i+0.5)/10,facing:'right'};
    const x=m.x, y=m.y;
    m.update(0.064,step);
    assert.strictEqual(m.currentEdge,edge);
    const distance=Math.abs(m.x-x)+Math.abs(m.y-y);
    if(i<2) assert.strictEqual(distance,0);
    else assert(distance>0);
    assert.strictEqual(animation.update(64,step).frameIndex,i);
  }
}

// Real cursor time, not ticks, controls the quiet-time routine.
for (const facing of ['left','right']) {
  const b = new Behaviour();
  b.facing = facing;
  const clock = new Animation(manifest);
  const tick = (ms,idle) => b.update(ms,{currentEdge:'bottom',cursorIdleMs:idle});
  const frame = state => clock.update(100,state).frameIndex;
  assert.strictEqual(tick(100,19999).state,'IDLE');
  assert.strictEqual(tick(100,20000).state,'DOZING');
  const halfway = frame(tick(2600,22600));
  assert.strictEqual(frame(tick(10,0)),halfway,'Partial wake must not jump to a sleeping pose');
  assert.strictEqual(tick(3000,3000).state,'SITTING');
  tick(100,20000);
  assert.strictEqual(tick(6000,26000).state,'NAPPING');
  assert.strictEqual(tick(3600000,3626000).state,'NAPPING');
  const waking = tick(10,0);
  assert.strictEqual(waking.state,'WAKING');
  assert.strictEqual(frame(waking),9);
  assert.strictEqual(frame(tick(3000,3000)),4);
  assert.strictEqual(tick(2000,5000).state,'SITTING');
  assert.strictEqual(b.facing,facing);
  b.setInteractionState('BEING_CARRIED');
  assert.strictEqual(tick(200,90000).state,'BEING_CARRIED');
  b.releaseInteraction();
  assert.strictEqual(b.update(100,{currentEdge:null,cursorIdleMs:90000}).intent,'return_to_edge');
}

// The crouch stays in place. A single dash accelerates, brakes, then walks.
for (const facing of ['left','right']) {
  const b = new Behaviour(), m = new Movement(bounds,size);
  const animation = new Animation(manifest);
  const env = {currentEdge:'bottom',cursorIdleMs:0};
  b.facing = facing;
  b.transitionTo('STALKING',1440,'tiny_speck');
  const start = m.x;
  for (let i=0; i<8; i++) {
    const pose = b.update(i===0 ? 0 : 180,env);
    const result = animation.update(180,pose);
    assert.strictEqual(result.clip,'stalk_'+facing);
    assert.strictEqual(result.frameIndex,i);
    m.update(0.18,pose);
    assert.strictEqual(m.x,start);
  }
  const dash = b.update(180,env);
  assert.strictEqual(dash.intent,'short_dash');
  m.update(0.04,dash);
  const launchSpeed = Math.abs(m.vx);
  m.update(0.04,b.update(460,env));
  assert(Math.abs(m.vx)>launchSpeed);
  m.update(0.04,b.update(420,env));
  assert(Math.abs(m.vx)<m.runSpeed);
  assert.strictEqual(m.currentEdge,'bottom');
  assert.strictEqual(b.update(40,env).intent,'slow_down');
  assert(b.huntCooldown>0);
  b.transitionTo('STALKING',1440,'tiny_speck');
  assert.strictEqual(b.update(100,{currentEdge:'bottom',cursorIdleMs:21000}).state,'DOZING');
  b.setInteractionState('BEING_CARRIED');
  assert.strictEqual(b.update(100,env).state,'BEING_CARRIED');
}
