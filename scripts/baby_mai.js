/**
 * Baby MAI. Author facing left, in the approved portrait's coordinates.
 * Rows separated by /, dots leave the lower layer untouched. Outline once
 * after compositing so limbs join the body without double borders.
 */
const { createGrid, mirrorGrid, gridToPNG, WIDTH, HEIGHT } = require('./generate_sprites');
const { colors } = require('../assets/mai/palettes/default.json');
const rgba = hex => [...Buffer.from(hex.slice(1), 'hex'), 255];
const palette = {
  '.': [0, 0, 0, 0],
  o: rgba(colors.outline), g: rgba(colors.silver),
  w: rgba(colors.soft_white), p: rgba(colors.kitten_pink)
};

const head = '.g........g/.gp......pg/.gppggggppg/.gggogogggg/ggggogoggggg/gggggwgggggg/ggggwwwggggg/ggowwwwogggg/wwowwwwowggg/.wwwpwwwwwg/..wwwwwwww/....wwwww';
// The gaze follows the centre of the bib, keeping the seated silhouette.
const forward = '.g........g/.gp......pg/.gppggggppg/.gggogogggg/ggggogoggggg/gggggwgggggg/ggggwwwggggg/gggowwwwoggg/ggwowwwwowgg/.wwwwpwwwww/..wwwwwwww/...wwwwww';
const seated = '..gggggg/.wwwwggggg/wwwwwwgoogg/wwwwwwgggoog/wwwwwwggggggg/wwwwwwggggggg/.wwwwwgggggggg/.gwwwwgggggggg/.ggwwwggogggggg/.ggoggggogggggg/.ggoggggogggggg/.wwowwwwogggggo/wwwowwwowwwggoo/wwwowwwowwwwwo';
const tail = '.....ww/....www/....wwg/.....gg/.....oo/.....gg/.....gg/....ooo/...ggg/..gggg/.oogg/oooo';
const upright = '.......ww/......www/......wwg/.....ggg/.....ggg/....ooo/....ggg/...ggg/..ooo/.ggg/ggg';
const torso = '....gggggggggg/..gggggggoggogg/.wwggggggoggoggg/wwwwwgggggggggggg/wwwwwggggggggggggg/.wwwgggggggggggggg/.ggggggggwwwwggggg';

function draw(action, frame) {
  const detail = frame;
  if (action==='sit' || action==='sleep_loaf') frame %= 4;
  const grid = createGrid();
  function stamp(x, y, rows) {
    rows.split('/').forEach((row, j) => {
      [...row].forEach((pixel, i) => {
        if (pixel === '.') return;
        const line = grid[y+j];
        if (!line || x+i < 0 || x+i >= WIDTH || !palette[pixel]) {
          throw Error('Invalid pixel in ' + action + ' frame ' + frame);
        }
        line[x+i] = pixel;
      });
    });
  }
  const phase = [0, 1, 0, -1][frame];
  const inhale = frame === 1 || frame === 2 ? 1 : 0;
  function face(x, y, eyes = 'open') {
    stamp(x, y, head);
    if (eyes !== 'open') {
      stamp(x+1, y+7, eyes === 'happy' ? '.o....o/owo..owo' : 'ggwwwwg/ooo..ooo');
    }
    if (action === 'watching' && frame === 1) stamp(x+10, y, 'g/gg/gp');
  }

  if (action === 'settle') {
    // Sit, blink, let the chin sink, then fold the forelegs under the bib.
    // The wake sequence travels these same poses in reverse.
    if (frame === 9) return draw('sleep_loaf',0);
    const drop = [0,0,1,1,2,3,4,6,7][frame];
    const tuck = Math.max(0,drop-2);
    stamp(19,14+tuck,tail.split('/').slice(0,12-tuck).join('/'));
    if (tuck < 4) {
      stamp(7,12+tuck,seated.split('/').slice(0,14-tuck).join('/'));
      stamp(7,24,'wwwowwwowwwwww/wwwowwwowwwwwo');
    } else {
      stamp(4,16,'......ggggooggg/....gggoogggggoog/..gggggoogggggoogg/.gggggggggggggggggg/gggggggggggggggggggg/gggggggggggggggggggg/gggggggggggggggggggg');
      stamp(5,22,'ggwwwwwwwwggggggggg/gggwwwwwwwgggooogg/.wwwwowwwwooggoog/.wwwwowwwwoowww');
    }
    face(4,4+drop,frame === 2 || frame >= 4 ? 'closed' : 'open');
  } else if (action === 'sleep_curl') {
    stamp(3,11-inhale,'.......ggoooggg/....gggggoogggggg/...ggooggoogggoogg/..ggggoogggggggooggg/.ggggggggggggggggggg/.ggggggggggggggggggg/gggwwwwwwgggggggggggg/ggwwwwwwwwggggggggggg/ggwwwwwwwwwgggggggggg/ggwwwwwwwwwoggggggggg/.gwwwwwwwwwowwwwwwwww/.ggwwwwwwwwwwwwwoowwww/..gggwwwwwwwwwwooowwww');
    stamp(3,20,'gg/.ggo/.ggooooooooo/..ggooggooggooww/....ggggooggoowww/.......ggggoooow');
    stamp(14,13,'..oo/.oggo/.ogppogggg/.ogggggooggggg/oggggggoggggpg/ogggggwggggppg/ogoggwwgggggg/owwoowwwggggg/.owwwwwwooggg/..owwpwwwwww/...oowwwwwg/.....oooww');
  } else if (action === 'sleep_loaf') {
    stamp(4,15-inhale,'......ggggooggg/....gggoogggggoog/..gggggoogggggoogg/.gggggggggggggggggg/gggggggggggggggggggg/gggggggggggggggggggg/gggggggggggggggggggg/gggwwwwwwwwggggggggg/.ggwwwwwwwwwggggggg');
    stamp(5,22,'ggwwwwwwwwggggggggg/gggwwwwwwwgggooogg/.wwwwowwwwooggoog/.wwwwowwwwoowww');
    face(4,12-inhale,'closed');
    if (detail===4) stamp(13,11,'gg/ggg');
  } else if (['sit','idle','watching','groom','petted','playing'].includes(action)) {
    const pet = action === 'petted';
    const wash = action === 'groom';
    const bat = action === 'playing';
    const watch = action === 'watching';
    const reach = (wash || bat) && frame !== 0;
    stamp(detail===6 ? 20 : 19,14-(pet ? 2 : 0)-phase,tail);
    stamp(7,12,seated);
    if (inhale) stamp(6,16,'w/w');
    if (action === 'idle' && frame === 3) stamp(14,4,'gg/gp');
    const blink = (action === 'idle' || action === 'sit') && frame === 2;
    const bob = detail===7 ? 1 : wash ? [0,1,2,1][frame] : pet ? -1-inhale : watch ? -inhale : 0;
    const shift = detail===8 ? -1 : detail===9 ? 1 : watch ? [0,-1,-1,0][frame] : pet ? -inhale : 0;
    if (detail>=10) {
      const y=detail===11 ? 3 : 4;
      stamp(5,y,forward);
      if(detail===12) stamp(7,y+7,'ggwwwwgg/woo..oow');
      if(detail===13) stamp(7,y+7,'ggwwwwgg/ooo..ooo');
      if(detail===14) stamp(7,y+7,'.o....o/owo..owo');
    } else face(4+shift,4+bob,pet || detail===8 ? 'happy' : (blink || (wash && reach)) ? 'closed' : 'open');
    if (detail===4) stamp(4,4,'gg/ggp');
    if (detail===5) stamp(13,3,'gg/ggg');
    if (detail===7) stamp(8,14,'pp');
    if (reach) {
      // Fold the near foreleg, keeping weight on the far paw.
      for (let y=21; y<=25; y++) grid[y].fill('.',7,11);
      const x = bat ? [0,4,1,4][frame] : 6;
      const y = bat ? [0,17,14,18][frame] : [0,16,13,15][frame];
      stamp(x,y,'owwo/owww/owwgo');
      for (let i=0; i<=8-x; i++) stamp(x+1+i, y+2+Math.round((18-y)*i/(8-x)), 'gg/gg');
    }
  } else {
    // Airborne and braced poses have their own paw targets.
    const stretch = action === 'stretch';
    const carry = action === 'carried';
    const fall = action === 'falling';
    let y = 15;
    if (stretch) y = 15 + inhale;
    if (carry) y = 12;
    if (fall) y = 14 + phase;

    if (carry) {
      stamp(20,15,'gggg/ggggg/.ggggg/...ggg/...ooo/....gg/....gg/....oo');
      stamp(23+phase,23,'gg/ww');
    } else if (fall) {
      stamp(20,y-2+phase,'.........www/......oogwww/...ggoogggg/.gggooggo/ggggg/ggg');
    } else {
      stamp(18,y-9-phase,upright);
    }
    stamp(5,y,torso);
    if (stretch) stamp(15,11-inhale,'...ggg/.gggoog/gggggoog/gggggggg/gggggggg/gggggggg');
    function leg(x,dx,lift,far) {
      const end = 25-lift;
      for (let j=y+5; j<=end; j++) {
        const pos = x+Math.round(dx*(j-y-5)/(end-y-5));
        stamp(pos,j,j>=end-1 ? 'www' : far ? 'ogg' : 'ggg');
      }
      stamp(x+dx-1,end,'www');
    }
    let front=-1, back=1, lift=0, farLift=0;
    if (carry) { front=phase; back=phase; lift=2+phase; farLift=3-phase; }
    if (fall) { front=-2; back=2; lift=2+phase; farLift=2-phase; }
    if (stretch) { front=-4-inhale; back=1; }
    leg(7, front+1, farLift, true);
    leg(17, back-1, lift, true);
    leg(11, front, lift, false);
    leg(21, back, farLift, false);
    face(2,stretch ? 13+inhale : y-6,stretch && inhale ? 'happy' : 'open');
  }

  // The path follows the perimeter. Allow a small clearance in the
  // rotated sprite itself, without displacing her route or hit target.
  const out = createGrid();
  let bottom = 0;
  for (let y=0; y<HEIGHT; y++) for (let x=0; x<WIDTH; x++) {
    if (grid[y][x] !== '.') bottom = y;
  }
  const dy = HEIGHT - 2 - bottom;
  for (let y=0; y<HEIGHT; y++) for (let x=0; x<WIDTH; x++) {
    if (grid[y][x] === '.') continue;
    const X=x+2, Y=y+dy;
    if (X<1 || X>=WIDTH-1 || Y<1 || Y>=HEIGHT-1) throw Error('Clipped '+action);
    out[Y][X]=grid[y][x];
    if (grid[y][x-1]==='.') out[Y][X-1]='o';
    if (grid[y][x+1]==='.') out[Y][X+1]='o';
    if (grid[y-1][x]==='.') out[Y-1][X]='o';
    if (grid[y+1][x]==='.') out[Y+1][X]='o';
  }
  return out;
}

const side = require('./approved_poses');
function sequence(action) {
  if (Object.hasOwn(side.length,action)) {
    return Array.from({length:side.length[action]},(_,i)=>mirrorGrid(side.pose(action,i)));
  }
  const length = action==='sit' ? 15 : action==='settle' ? 10 : action==='nap' ? 5 : 4;
  return Array.from({length}, (_,i) => {
    const frame = draw(action === 'nap' ? 'sleep_loaf' : action,i);
    return action.startsWith('sleep') ? frame : mirrorGrid(frame);
  });
}
module.exports = { sequence, palette, encode: grid => gridToPNG(grid,palette) };
