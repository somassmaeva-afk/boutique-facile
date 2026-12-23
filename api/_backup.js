/* Boutique Facile · protection des données des boutiques · © 2026 MESMIN — Tous droits réservés
   A. Historique : avant la première modification de chaque jour, le serveur garde l'ancienne version de chaque document
      d'une boutique (compressée) pendant 31 jours. Le super administrateur peut remettre une boutique comme elle était.
   B. Garde-fou : quand un envoi vide d'un coup une grosse liste (articles, ventes, clients…), l'ancienne version est
      gardée tout de suite et le super administrateur est prévenu. L'envoi n'est pas refusé : un refus bloquerait
      « Tout effacer » et ferait réessayer les téléphones sans fin.
   C. Copie de nuit : toute la base est copiée chaque nuit, compressée et chiffrée, dans Vercel Blob (hors de la base). */
const zlib=require('zlib'),L=require('./_lib.js');
const isO=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const KEEP=31,BK_KEEP=30;
const dayOf=t=>new Date(t).toISOString().slice(0,10);
const gz=s=>zlib.gzipSync(Buffer.from(String(s))).toString('base64');
const gunz=s=>zlib.gunzipSync(Buffer.from(String(s),'base64')).toString();
const HK=(ns,p)=>ns+':hist:'+p,HD=ns=>ns+':hd';
/* ---------- A. historique : un point par jour et par document ---------- */
const seen=new Map();
async function keep(ns,n,cur,nv){if(cur==null||cur===nv)return;try{await guard(ns,n,cur,nv)}catch(e){}
  const day=dayOf(Date.now()),mk=ns+'|'+n+'|'+day;if(seen.has(mk))return;
  try{const[has]=await L.pipe([['HEXISTS',HK(ns,day),n]]);if(!has){await L.pipe([['HSETNX',HK(ns,day),n,gz(cur)],['EXPIRE',HK(ns,day),String(KEEP*86400)],['SADD',HD(ns),day],['EXPIRE',HD(ns),String((KEEP+10)*86400)]])}
    if(seen.size>5000)seen.clear();seen.set(mk,1)}catch(e){}}
/* ---------- B. garde-fou : une liste de 20 éléments ou plus perd plus de la moitié de ses éléments d'un coup ---------- */
/* nom de liste affiché au super administrateur : lettres, chiffres et . : _ - seulement */
const kName=k=>String(k==null?'':k).replace(/[^\w:.-]/g,'').slice(0,40)||'?';
function drops(a,b){const out=[];let A,B;try{A=JSON.parse(a);B=JSON.parse(b)}catch(e){return out}if(!isO(A))return out;
  for(const k of Object.keys(A)){const x=A[k];if(!Array.isArray(x)||x.length<20)continue;const y=isO(B)&&Array.isArray(B[k])?B[k].length:0;if(y<x.length/2)out.push({k:kName(k),from:x.length,to:y})}return out.slice(0,20)}
async function guard(ns,n,cur,nv){const d=drops(cur,nv);if(!d.length)return;const t=Date.now(),p='g'+t,sid=await L.kv1('HGET','bf:nsmap',ns);
  await L.pipe([['HSET',HK(ns,p),n,gz(cur)],['EXPIRE',HK(ns,p),String(KEEP*86400)],['SADD',HD(ns),p],['EXPIRE',HD(ns),String((KEEP+10)*86400)],
    ['LPUSH','bf:guard',JSON.stringify({t,sid:sid||'',ns,n,p,d})],['LTRIM','bf:guard','0','199']])}
/* ---------- points de restauration d'une boutique ---------- */
async function points(ns){const ids=(await L.kv1('SMEMBERS',HD(ns))||[]).filter(x=>/^(\d{4}-\d{2}-\d{2}|[ga]\d{13})$/.test(x));if(!ids.length)return[];
  const lens=await L.pipe(ids.map(p=>['HKEYS',HK(ns,p)])),out=[];
  ids.forEach((p,i)=>{const docs=lens[i]||[];if(!docs.length)return;
    if(p[0]==='g')out.push({id:p,t:+p.slice(1),kind:'garde',docs});else if(p[0]==='a')out.push({id:p,t:+p.slice(1),kind:'avant',docs});
    else out.push({id:p,t:Date.parse(p+'T00:00:00Z'),kind:'jour',docs})});
  return out.sort((x,y)=>y.t-x.t)}
/* valeur de chaque document au point choisi.
   Point du jour J : pour chaque document, la plus ancienne copie gardée le jour J ou après ; sinon il n'a pas changé depuis. */
async function stateAt(ns,pid){const P=await points(ns),pt=P.find(x=>x.id===pid);if(!pt)return null;const out={};
  if(pt.kind!=='jour'){const all=await L.kv1('HGETALL',HK(ns,pid))||[];for(let i=0;i<all.length;i+=2)out[all[i]]=gunz(all[i+1]);return out}
  const days=P.filter(x=>x.kind==='jour'&&x.id>=pid).sort((a,b)=>a.id<b.id?-1:1);
  for(const d of days){const all=await L.kv1('HGETALL',HK(ns,d.id))||[];for(let i=0;i<all.length;i+=2)if(!(all[i] in out))out[all[i]]=gunz(all[i+1])}
  return out}
/* remet la boutique au point choisi ; l'état actuel est gardé d'abord, pour pouvoir annuler */
async function restore(ns,pid){const S=await stateAt(ns,pid);if(!S)return{error:'point'};const names=Object.keys(S);if(!names.length)return{n:0};
  const D=ns+':d',R=ns+':r',cur=await L.pipe(names.map(n=>['HGET',D,n])),t=Date.now(),a='a'+t,cmds=[];
  names.forEach((n,i)=>{if(cur[i]!=null)cmds.push(['HSET',HK(ns,a),n,gz(cur[i])])});
  if(cmds.length)cmds.push(['EXPIRE',HK(ns,a),String(KEEP*86400)],['SADD',HD(ns),a],['EXPIRE',HD(ns),String((KEEP+10)*86400)]);
  for(const n of names)cmds.push(['HSET',D,n,S[n]],['HINCRBY',R,n,'1']);
  for(let i=0;i<cmds.length;i+=50)await L.pipe(cmds.slice(i,i+50));
  await require('./_ctl.js').add(ns,[{t,at:t,k:'bulk',what:'sa',dk:'s',u:'Service Cauriva'}]).catch(()=>{});
  return{n:names.length,undo:a}}
/* ---------- C. copie de nuit chiffrée dans Vercel Blob ---------- */
const RW=()=>process.env.BLOB_READ_WRITE_TOKEN||'',BAPI=()=>(process.env.VERCEL_BLOB_API_URL||'https://vercel.com/api/blob').replace(/\/$/,''),BVER='13';
const blobOk=()=>!!(RW()&&RW().split('_')[3]);
/* clé de chiffrement : BACKUP_KEY (réglage Vercel) ; à défaut, dérivée du jeton Blob */
const encKey=()=>L.crypto.createHash('sha256').update('bf-backup:'+(process.env.BACKUP_KEY||RW())).digest();
function seal(buf){const iv=L.crypto.randomBytes(12),c=L.crypto.createCipheriv('aes-256-gcm',encKey(),iv),e=Buffer.concat([c.update(buf),c.final()]);
  return Buffer.concat([Buffer.from('BFBK1'),iv,c.getAuthTag(),e])}
function open(buf,key){if(buf.slice(0,5).toString()!=='BFBK1')throw new Error('format');const iv=buf.slice(5,17),tag=buf.slice(17,33),d=L.crypto.createDecipheriv('aes-256-gcm',key||encKey(),iv);
  d.setAuthTag(tag);return Buffer.concat([d.update(buf.slice(33)),d.final()])}
/* clés qu'on ne copie pas : limites d'essais, sessions, reçus d'envoi des appareils, historique (déjà une copie), état des copies */
const SKIP=k=>/^bf:(rl|sess|bk|calls?|callin|msgo|msgq):|:hist:|:hd$|:l:[0-9a-f]{32}$|:phd:|^bf:places:c$|^bf:mk:feed/.test(k);
async function dump(){let cur='0';const keys=[];do{const[n,ks]=await L.kv1('SCAN',cur,'COUNT','1000');cur=String(n);for(const k of ks||[])if(!SKIP(k))keys.push(k)}while(cur!=='0');
  const out={};for(let i=0;i<keys.length;i+=200){const part=keys.slice(i,i+200),ty=await L.pipe(part.map(k=>['TYPE',k]));
    const q=part.map((k,j)=>({string:['GET',k],hash:['HGETALL',k],list:['LRANGE',k,'0','-1'],set:['SMEMBERS',k],zset:['ZRANGE',k,'0','-1','WITHSCORES']})[ty[j]]||null);
    const ok=part.map((k,j)=>q[j]?j:-1).filter(j=>j>=0),vals=ok.length?await L.pipe(ok.map(j=>q[j])):[],ttls=ok.length?await L.pipe(ok.map(j=>['PTTL',part[j]])):[];
    ok.forEach((j,x)=>{const o={t:ty[j],v:vals[x]};if(+ttls[x]>0)o.e=Date.now()+(+ttls[x]);out[part[j]]=o})}
  return{v:1,at:Date.now(),n:Object.keys(out).length,keys:out}}
async function blobPut(path,buf){const r=await fetch(BAPI()+'/?'+new URLSearchParams({pathname:path}),{method:'PUT',body:buf,headers:{authorization:'Bearer '+RW(),'x-api-version':BVER,
  'x-vercel-blob-access':'public','x-content-type':'application/octet-stream','x-add-random-suffix':'1'}});if(!r.ok)throw new Error('blob '+r.status+' '+(await r.text()).slice(0,120));return r.json()}
async function blobList(prefix){const out=[];let cursor='';for(let i=0;i<20;i++){const q=new URLSearchParams({prefix,limit:'1000'});if(cursor)q.set('cursor',cursor);
  const r=await fetch(BAPI()+'/?'+q,{headers:{authorization:'Bearer '+RW(),'x-api-version':BVER}});if(!r.ok)break;const j=await r.json();out.push(...(j.blobs||[]));if(!j.hasMore||!j.cursor)break;cursor=j.cursor}return out}
const blobDel=urls=>fetch(BAPI()+'/delete',{method:'POST',headers:{authorization:'Bearer '+RW(),'x-api-version':BVER,'content-type':'application/json'},body:JSON.stringify({urls})}).catch(()=>{});
/* une copie au plus toutes les 20 heures, sauf « force » (super administrateur, une fois par heure au plus) */
async function nightly(force){if(!blobOk())return{skip:'no_blob'};
  const last=JSON.parse(await L.kv1('GET','bf:bk:last')||'null');if(last&&last.ok&&Date.now()-last.t<(force?3600e3:20*3600e3))return{skip:'recent',last};
  if(!(await L.kv1('SET','bf:bk:lock','1','NX','EX','300')))return{skip:'busy'};
  const t=Date.now();let st;
  try{const d=await dump(),raw=Buffer.from(JSON.stringify(d)),enc=seal(zlib.gzipSync(raw,{level:9}));
    const b=await blobPut('sauvegardes/copie-'+new Date(t).toISOString().slice(0,16).replace(/[:T]/g,'-')+'.bfbk',enc);
    st={t,ok:true,url:b.url,size:enc.length,raw:raw.length,keys:d.n,ms:Date.now()-t,key:process.env.BACKUP_KEY?'BACKUP_KEY':'blob'};
    /* on ne garde que les 30 dernières copies */
    try{const all=(await blobList('sauvegardes/copie-')).sort((x,y)=>Date.parse(y.uploadedAt)-Date.parse(x.uploadedAt));const old=all.slice(BK_KEEP).map(x=>x.url);if(old.length)await blobDel(old)}catch(e){}}
  catch(e){st={t,ok:false,err:String(e&&e.message||e).slice(0,160)}}
  finally{await L.kv1('DEL','bf:bk:lock').catch(()=>{})}
  await L.pipe([['SET','bf:bk:last',JSON.stringify(st.ok?st:{...(last||{}),fail:st})],['LPUSH','bf:bk:log',JSON.stringify(st)],['LTRIM','bf:bk:log','0','59']]);return st}
async function status(){const[last,log,g]=await L.pipe([['GET','bf:bk:last'],['LRANGE','bf:bk:log','0','59'],['LRANGE','bf:guard','0','99']]);const P=x=>{try{return JSON.parse(x)}catch(e){return null}};
  let copies=[];if(blobOk()){try{copies=(await blobList('sauvegardes/copie-')).map(x=>({url:x.url,size:x.size,t:Date.parse(x.uploadedAt)})).sort((a,b)=>b.t-a.t)}catch(e){}}
  return{blob:blobOk(),key:!!process.env.BACKUP_KEY,last:P(last),log:(log||[]).map(P).filter(Boolean),guard:(g||[]).map(P).filter(Boolean),copies}}
module.exports={keep,drops,points,stateAt,restore,nightly,status,dump,seal,open,gz,gunz,SKIP};
