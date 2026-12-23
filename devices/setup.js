// Run once on the Windows host. Never put the generated files in the repo.
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const dir=path.join(process.env.APPDATA,'mai0501','home');
const ip=process.argv[2];
if(!require('os').networkInterfaces || !Object.values(require('os').networkInterfaces()).flat()
  .some(i=>i.address===ip&&i.family==='IPv4'&&!i.internal) ||
  !/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip)) throw Error('Provide the private IPv4 address of this PC');
fs.mkdirSync(dir,{recursive:true});
const pair=path.join(dir,'Mai.mai');
if(fs.existsSync(pair)) throw Error('Already paired. Move the home folder before generating a replacement.');
const key=path.join(dir,'home.key'),cert=path.join(dir,'home.pem');
const openssl=path.join(process.env.ProgramFiles,'Git','usr','bin','openssl.exe');
require('child_process').execFileSync(fs.existsSync(openssl)?openssl:'openssl',[
 'req','-x509','-newkey','rsa:3072','-nodes','-days','730','-sha256','-subj','/CN=Mai Home',
 '-addext','subjectAltName=IP:'+ip,'-keyout',key,'-out',cert
],{stdio:'ignore'});
fs.writeFileSync(pair,JSON.stringify({ip,token:crypto.randomBytes(32).toString('hex'),cert:fs.readFileSync(cert,'utf8')}),{flag:'wx'});
console.log('Private pairing file saved to',pair);
