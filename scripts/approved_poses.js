// All side poses face left. Coordinates refer to centres of paws and joints.
// Each stance advances the toe one sprite pixel for one pixel of body travel.
const {createGrid}=require('./generate_sprites');

const cycle = 12;
const length = {idle:4, walk:cycle, trot:cycle, run:cycle, stalk:8,
  climb_up:cycle, climb_down:cycle, jump:10, landing:3};

// x relative to the joint's neutral footprint, then clearance above ground.
// Walking is lateral sequence (hind, fore on the same side). Trotting
// synchronizes the diagonals. A bound groups the forefeet and hindfeet.
const tracks = {
  walk: [[-3,0],[-2,0],[-1,0],[0,0],[1,0],[2,0],[3,0],[4,1],[3,2],[1,3],[-2,3],[-4,2]],
  trot: [[-3,0],[-2,0],[-1,0],[0,0],[1,0],[2,0],[3,1],[4,3],[2,4],[-1,5],[-4,4],[-5,2]],
  run:  [[-4,0],[-2,0],[0,0],[2,0],[4,0],[5,2],[4,4],[2,5],[-1,5],[-4,4],[-6,3],[-6,2]]
};

function foot(action,i,hind,far) {
  const climb=action.startsWith('climb');
  const gait=climb?'walk':action;
  const root=hind?21:12;
  let x=root, up=0;
  if(tracks[gait]) {
    const rear=gait==='walk'?3:6;
    const phase=(i+(hind?rear:0)+(far?(gait==='run'?1:6):0))%cycle;
    const [dx,lift]=tracks[gait][phase];
    x+=dx;
    up=lift;
    if(hind && gait==='run' && phase>4) {
      x=root+[7,8,6,2,-2,-5,-6][phase-5];
      up=[2,3,4,4,4,3,2][phase-5];
    }
  } else {
    x+=far?-3:1;
    if(action==='stalk' && !hind && !far) {
      x-=[0,0,1,2,3,4,4,4][i];
      up=[0,1,3,3,2,0,0,0][i];
    }
    if(action==='jump') {
      x+=(hind?1:-1)*[0,0,2,4,5,4,3,2,1,0][i];
      up=(hind?[0,0,0,1,2,3,3,2,1,0]:[0,0,2,2,2,2,1,0,0,0])[i];
    }
  }
  if(gait==='run' && up>3) up--;
  if(far) {
    if(gait==='run') x+=hind?-1:1;
    if(action==='idle'||action==='landing'||(up>0 && gait==='run')) up+=1;
  }
  return {x,up};
}

function pose(action,i) {
  const grid=createGrid();
  const idle=action==='idle', jump=action==='jump', run=action==='run';
  const low=action==='stalk', climb=action.startsWith('climb');
  const clearance=jump?[2,2,2,5,7,8,7,5,2,2][i]:low||climb?2:0;
  const floor=34-clearance;
  const beat=i%6;
  const dip=idle?[0,-1,-1,0][i]:low?[0,0,0,1,2,3,3,3][i]:
    jump?[0,2,0,-1,0,0,0,0,2,0][i]:action==='landing'?[2,1,0][i]:
    run?[0,1,1,0,-1,-2][beat]:action==='trot'?[0,1,1,0,0,-1][beat]:[0,0,1,1,0,0][beat];
  const shoulder=floor-12+dip;
  const rump=low?floor-12+Math.floor(dip/2):idle?floor-12:
    run?floor-12+[0,-1,-2,-1,0,0,0,1,1,0,-1,0][i]:
    tracks[action]||climb?floor-12+[0,0,0,0,1,1][beat]:shoulder;
  const hip=run?21+[0,0,0,-1,-1,0,0,1,1,1,0,0][i]:21;

  function stamp(x,y,rows) {
    rows.split('/').forEach((row,j)=>[...row].forEach((p,k)=>{
      if(p==='.') return;
      if(x+k<1 || x+k>34 || y+j<1 || y+j>34) throw Error('Clipped '+action+' '+i);
      grid[y+j][x+k]=p;
    }));
  }

  // Tail rooted in the pelvis. Phase lag grows towards the white tip.
  if(run||jump) {
    stamp(hip,rump-4,'.......ww/......gww/....oogg/..gggoo/.gggg/ggg/gg');
  } else {
    const sway=idle?[0,1,1,0][i]:[0,0,1,1,1,1,0,0,-1,-1,-1,-1][i];
    const curve=[4,5,5,5,6,6,6,6,5,5,4,3,2,1];
    const start=rump-10;
    for(let j=0;j<curve.length;j++){
      const x=hip+curve[j]+Math.round(sway*(1-j/13));
      stamp(x,start+j,j<3?'ww':j===4||j===8?'oo':'gg');
    }
  }

  function leg(hind,far) {
    const {x,up}=foot(action,i,hind,far);
    const root=(hind?hip:12)-(far?1:0);
    const top=(hind?rump:shoulder)+(run?2:4), end=floor-up;
    for(let y=top;y<end-1;y++) {
      const t=(y-top)/(end-1-top);
      // Knee folds forward, hock turns back. The swinging wrist curls under.
      const bend=hind?-1.2*Math.sin(2*Math.PI*t):Math.sin(Math.PI*t)*(up?1.6:0.6);
      const cx=Math.round(root+(x-root)*t+bend);
      const wide=hind && t<0.46;
      stamp(cx-(wide?2:1),y,wide?'ggggg':far?'ogg':'ggg');
    }
    stamp(x-1,end-1,far?'oww':'www');
    stamp(x-2,end,'www');
  }
  leg(false,true);
  leg(true,true);
  // Rounded haunch and chest share one continuous back and belly.
  for(let x=9;x<=hip+3;x++) {
    const t=Math.min(1,Math.max(0,(x-12)/(hip-12)));
    const y=Math.round(shoulder+(rump-shoulder)*t);
    const edge=Math.max(0,12-x,x-hip-1);
    const top=y+[0,1,2,4][edge]-(x>=hip-2&&x<=hip+1?1:0);
    const bottom=y+(run?6:7)-[0,0,1,2][edge];
    for(let row=top;row<=bottom;row++) {
      const bib=x<14 && row<y+5-(x-10);
      const stripe=(x===hip-4||x===hip-1) && row>=y+1 && row<=y+2;
      stamp(x,row,stripe?'o':bib||row===bottom&&x>13&&x<18?'w':'g');
    }
  }
  leg(false,false);
  leg(true,false);
  stamp(9,shoulder-3,'..wwgggg/.wwwggggg/wwwwggggg/wwwwggggg/wwwwgggg/.wwwggg/..wwgg');

  // Raised muzzle, one visible eye, two ears laid back from the brow.
  const chin=shoulder-(low?6:run?7:9)+(action==='climb_down'?1:0);
  const nose=run?3:5;
  stamp(nose,chin,'.....gg....g/....ggpg..gg/...gggppggpg/..googgggggg/.ggggggggggg/wwwwoggggggg/pwwwoggggggg/wwwwwggggggg/.wwwwwgggggg/.wwwwwwgggg/..wwwwwwwg/....www');
  if(idle && i===2) stamp(nose+2,chin+5,'wwgg/wooo');
  const out=createGrid();
  for(let y=1;y<35;y++) for(let x=1;x<35;x++) {
    if(grid[y][x]==='.') continue;
    out[y][x]=grid[y][x];
    for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      if(grid[y+dy][x+dx]==='.') out[y+dy][x+dx]='o';
    }
  }
  return out;
}
module.exports={pose,length,foot};
