/** Standalone gallery, including the exact sheet produced by this build. */
const fs = require('fs');
const path = require('path');
const AnimationController = require('../src/animation/AnimationController');
const dir = path.join(__dirname,'../assets/mai/sprites');
const manifest = JSON.parse(fs.readFileSync(path.join(dir,'sprite_manifest.json'),'utf8'));
const clock = new AnimationController(manifest);
const clips = Object.entries(manifest.frames).map(([name,frames]) => ({
  name, frames, ms:clock.getClipFrameDuration(name)
}));
const sheet = fs.readFileSync(path.join(dir,'spritesheet.png')).toString('base64');
const html = `<!doctype html>
<html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Baby MAI · Motion studies</title>
<style>
*{box-sizing:border-box}body{background:#f4f0e8;color:#282732;max-width:1180px;margin:auto;padding:4vw;font:15px system-ui}
header,nav,section,footer{display:flex;gap:12px;flex-wrap:wrap;align-items:center}header,footer{justify-content:space-between}
h1{font:normal 44px Georgia;margin:8px 0 14px}small,footer{font:12px monospace;letter-spacing:1px}
i{display:inline-block;width:21px;height:21px;margin-right:4px;border:1px solid #28273220}
nav{margin:16px 0 24px;position:sticky;top:0;background:#f4f0e8;padding:12px 0;border-block:1px solid #28273225;z-index:1}
button,select{font:inherit;color:inherit;background:transparent;border:1px solid #28273255;border-radius:24px;padding:8px 14px;cursor:pointer}
button:hover{background:#fffbf4}
main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(194px,100%),1fr));gap:12px}
figure{margin:0;text-align:center;border-radius:16px;background:#e8e4df;padding:12px 0 16px}
canvas{width:144px;height:144px;image-rendering:pixelated;display:block;margin:0 auto 14px}
.small canvas{width:var(--size,83px);height:var(--size,83px)}figcaption{text-transform:capitalize;font-weight:600}footer{margin-top:28px}
</style>
<header><div><small>MAI &nbsp; / &nbsp; 01</small><h1>Little rituals</h1>${clips.length} clips · ${manifest.meta.totalFrames} frames · 36 × 36 pixels</div>
<section>${Object.values(require('../assets/mai/palettes/default.json').colors).filter(Boolean).map(c=>'<i title="'+c+'" style="background:'+c+'"></i>').join('')}</section></header>
<nav><button id="toggle">Pause</button><button id="step">Next frame</button><select id="size" aria-label="Preview size"><option value="144">Enlarged</option><option value="54">1.5× · 54 px</option><option value="63">1.75× · 63 px</option><option value="68">1.90× · 68 px</option><option value="72">2× · 72 px</option><option value="83">2.3× · 83 px</option></select>
<select aria-label="Playback speed" id="speed"><option value="1">Normal speed</option><option value="0.5">Half speed</option><option value="0.25">Quarter speed</option></select></nav>
<main></main><footer>Baby MAI · Indian domestic shorthair</footer>
<script>
const clips=${JSON.stringify(clips)};
const img=new Image(),main=document.querySelector('main');
const toggle=document.querySelector('#toggle'), speed=document.querySelector('#speed');
let timer;
function pause(){clearInterval(timer);timer=null;toggle.textContent='Play'}
function paint(c){
  const f=c.frames[c.index],ctx=c.ctx;
  ctx.clearRect(0,0,36,36);
  ctx.drawImage(img,f.x,f.y,36,36,0,0,36,36);
}
function advance(c){
  if(c.name.startsWith('settle_')){
    if(c.index===0)c.direction=1;
    if(c.index===c.frames.length-1)c.direction=-1;
    c.index+=c.direction;
  }else c.index=(c.index+1)%c.frames.length;
  paint(c);
}
function play(){
  toggle.textContent='Pause';
  timer=setInterval(()=>{
    for(const c of clips){
      c.elapsed+=20*Number(speed.value);
      const duration=/^(idle|sit)_/.test(c.name)&&c.index===2?120:c.ms;
      if(c.elapsed>=duration){c.elapsed-=duration;advance(c)}
    }
  },20)
}
img.onload=()=>{
  for(const c of clips){
    const card=document.createElement('figure');
    card.innerHTML='<canvas width="36" height="36"></canvas><figcaption>'+c.name.replaceAll('_',' ')+'</figcaption>';
    main.append(card);
    c.ctx=card.firstChild.getContext('2d');c.index=c.elapsed=0;paint(c);
  }
  toggle.onclick=()=>timer?pause():play();
  document.querySelector('#step').onclick=()=>{pause();for(const c of clips){c.elapsed=0;advance(c)}};
  document.querySelector('#size').onchange=e=>{main.classList.add('small');main.style.setProperty('--size',e.target.value+'px')};
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)pause();else play();
};
img.src='data:image/png;base64,${sheet}';
</script></html>`;
fs.writeFileSync(path.join(dir,'preview.html'),html);
