const https=require('https'),fs=require('fs'),path=require('path');
const {Companion}=require('../src/behaviour/Companion');
const bundle=require('./runtime');

function merge(current,incoming){
  if(incoming?.id!==current.id) return current;
  const other=Companion.memory(incoming);
  const merged={...(other.touched>current.touched?other:current),
    id:current.id,born:current.born,seen:Math.max(current.seen,other.seen)};
  for(const key of ['spots','toys','hours']) merged[key]=current[key].map((v,i)=>Math.max(v,other[key][i]));
  for(const key of ['familiarity','comfort','affection','play']) merged[key]=Math.max(current[key],other[key]);
  const entries=new Map();
  for(const e of [...current.diary,...other.diary]) entries.set(e.time+e.event,e);
  merged.diary=[...entries.values()].sort((a,b)=>a.time-b.time).slice(-128);
  return merged;
}

function start(dir,tray){
  const config=path.join(dir,'Mai.mai');
  if(!fs.existsSync(config)) return;
  const {ip,token,cert}=JSON.parse(fs.readFileSync(config));
  const {revision,html}=bundle();
  const presence=require('./presence').attach(dir,tray);
  const server=https.createServer({key:fs.readFileSync(path.join(dir,'home.key')),cert,minVersion:'TLSv1.2'},(req,res)=>{
    res.setHeader('Cache-Control','no-store');
    if(req.method!=='POST'||req.url!=='/mai'||req.headers.authorization!=='Bearer '+token){
      res.writeHead(403).end(); return;
    }
    let body='';
    req.on('data',chunk=>{body+=chunk;if(body.length>65536)req.destroy();});
    req.on('end',()=>{
      try{
        const data=JSON.parse(body);
        const view=data.device?presence(data):undefined;
        if(!view && !tray.host.last.has('android') && data.memory?.id===tray.memory.id){
          const combined=merge(tray.memory,data.memory);
          if(JSON.stringify(combined)!==JSON.stringify(tray.memory)) tray.applyRemote(combined);
        }
        res.setHeader('Content-Type','application/json');
        res.end(JSON.stringify({presence:view,revision,html:data.revision===revision?undefined:html,memory:tray.memory}));
      }catch{res.writeHead(400).end();}
    });
  });
  server.on('error',e=>console.warn('Mai home unavailable',e.message));
  server.listen(39451,ip);
  return server;
}
function exchange(pair,revision,memory,packet={}){
  return new Promise((resolve,reject)=>{
    const req=https.request({hostname:pair.ip,port:39451,ca:pair.cert,path:'/mai',method:'POST',
      headers:{Authorization:'Bearer '+pair.token,'Content-Type':'application/json'}},res=>{
      let body='';
      res.setEncoding('utf8');
      res.on('data',s=>{body+=s;if(body.length>4000000)res.destroy();});
      res.on('error',reject);
      res.on('end',()=>{
        try{if(res.statusCode!==200)throw Error('Pairing refused');resolve(JSON.parse(body));}
        catch(e){reject(e);}
      });
    });
    req.on('error',reject);
    req.setTimeout(6000,()=>req.destroy(Error('Home unavailable')));
    req.end(JSON.stringify({...packet,revision,memory}));
  });
}
module.exports={start,merge,exchange};
