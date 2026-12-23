// A single small pixel layer. The box lip overlaps her paws, everything
// else sits beside her or behind her. No additional animation loop.
class Keepsake {
  constructor() {
    this.el=document.createElement('canvas');
    this.el.width=this.el.height=36;
    this.el.style.cssText='position:absolute;pointer-events:none;image-rendering:pixelated;display:none';
    document.body.appendChild(this.el);
    this.ctx=this.el.getContext('2d');
    this.glyphs={
      yarn:'..oooo/.oppppo/opwwpppo/oppppppo/oppooppo/.oppopo..oo/..ooooooo',
      box:'bbbbbbbbbbbbbbbbbbbbbbbbbb/bttttttttttttttttttttttttb/bbbbbbbbbbbbbbbbbbbbbbbbbb/.btttttttttwwwttttttttttb/.btttttttttwwwttttttttttb/.bttttttttttttttttttttttb/.bttttttttttttttttttttttb/.bbbbbbbbbbbbbbbbbbbbbbbb',
      feather:'.....ppp/....pwwp/...ppwp/..ppwp/.ppwp/.pwp/..b/.b/b',
      butterfly:'pp...pp/pwp.opwp/.ppopp/.ppopp/.p...p',
      treat:'.bb...bb/bttbbbtb/.bttttb/bttbbbtb/.bb...bb',
      cushion:'..oooooooooooooooooooooo/.opppwwwwwwwwwwwwwwppppo/opppppppppppppppppppppppo/.ooooooooooooooooooooooo',
      sunlight:'...yyyyyyyyyyyyyyyyyyy/yyyyyyyyyyyyyyyyyyyyyyyyy/..yyyyyyyyyyyyyyyyyyyyyy',
      plant:'......ggg/..gg.gggg/..ggggg/....g/ggg.g/.gggg/....g/.bbbbbbb/..btttb/..btttb/...bbb',
      rain:'..a....a/..a....a/.....a/.....a/.a.......a/.a.......a/...a/...a'
    };
    this.colors={o:'#252534',p:'#edaaa9',w:'#fffaf1',b:'#89594c',t:'#dfac7f',g:'#73937a',y:'#ffce637a',a:'#9fbadf'};
  }

  render(item,m,facing,rotation,now) {
    const el=this.el;
    if(!item) {
      if(this.item) el.style.display='none';
      this.item=null;
      return;
    }
    const kind=item.kind, size=m.catSize.width;
    const beat=Math.floor((now-item.start)/320)%2;
    if(this.item===item && this.beat===beat && this.size===size && this.x===m.x && this.y===m.y && this.facing===facing) return;
    this.item=item;
    this.beat=beat;
    this.size=size;
    this.x=m.x;
    this.y=m.y;
    this.facing=facing;
    const under=kind==='sunlight'||kind==='cushion';
    const center=under||kind==='box';
    const fly=kind==='feather'||kind==='butterfly'||kind==='rain';
    const rows=this.glyphs[kind].split('/');
    const ctx=this.ctx;
    ctx.clearRect(0,0,36,36);
    const x=center?5:13+(kind==='yarn'?beat*3:0);
    const y=36-rows.length-(fly?8+beat*4:0);
    rows.forEach((row,j)=>[...row].forEach((c,i)=>{
      if(c!=='.') {
        ctx.fillStyle=this.colors[c];
        ctx.fillRect(x+i,y+j,1,1);
      }
    }));
    const dx=center?0:size*(facing==='left'?-0.45:0.45);
    el.style.display='block';
    el.style.zIndex=under?'-1':'1';
    el.style.width=el.style.height=size+'px';
    el.style.left=Math.round((window.MaiPhone?0:m.x)+dx*Math.cos(rotation))+'px';
    el.style.top=Math.round((window.MaiPhone?0:m.y)+dx*Math.sin(rotation))+'px';
    el.style.transform='rotate('+rotation+'rad)';
  }
}
