/* Boutique Facile · messagerie et appels audio / vidéo entre client, boutique et livreur · © 2026 MESMIN — Tous droits réservés
   Personne n'a besoin de donner son numéro : on s'écrit et on s'appelle dans l'application, par internet.
   Une conversation = « boutique|référence|genre » :
     sid|<commande>|cb        client et boutique, sur une commande
     sid|v<empreinte>|cb      client et boutique, avant de commander (question depuis la vitrine)
     sid|<commande>|cl:<cid>  client et livreur de cette commande
     sid|-|bl:<cid>           boutique et livreur
     pers|<pid>-<pid>|pp      deux personnes en contact, sans commande (api/_pers.js)
   Qui parle : client = jeton de sa commande (ou jeton de visiteur), boutique = code de synchronisation, livreur = code livreur,
   personne = session de son compte (ps), en plus de ce qu'elle est dans l'application.
   Chacun a une adresse : o:sid|commande · v:<empreinte> · s:sid · c:cid · p:pid
     bf:msg:<conv>   messages (liste « n°|json », 300 au plus)     bf:msgm:<conv>  fiche : n, ra, rb (lu jusqu'à), na, nb, no, bk, t
     bf:msgi:<adr>   mes conversations (zset)                      bf:msgu:<adr>   non lus par conversation (hash)
     bf:msgf:<id>    photo ou message vocal (r2:adresse ou data:)  bf:msgr2        fichiers R2 à effacer après 180 jours (zset)
     bf:msgrep       conversations signalées (hash)
     bf:msgup:<id>   envoi direct d'un fichier vers R2, en attente de vérification     bf:msgx:<conv>  réactions (« n°:côté » → emoji)
   Sortes de messages : x texte · ph photo (o : original HD) · au vocal · fi fichier · st sticker (stickers.js) · loc position · call appel
   Appels : le son et l'image passent directement d'un téléphone à l'autre (WebRTC). Ici, seulement la mise en relation :
     bf:call:<id>    l'appel (hash)   bf:calls:<id>:<0|1>  messages de mise en relation   bf:callin:<adr>  appel qui sonne
   Relais Cloudflare (TURN) quand les réseaux empêchent la liaison directe : variables Vercel CLOUDFLARE_TURN_KEY_ID et CLOUDFLARE_TURN_API_TOKEN.
   Réglages (bf:money, msg) : on · call · video · hide (masquer les numéros de téléphone) · pers et pv (contacts, api/_pers.js) */
const L=require('./_lib.js'),PU=require('./_push.js'),MD=require('./_media.js'),PE=require('./_pers.js');
const isO=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const s=(x,n)=>String(x==null?'':x).replace(/[\u0000-\u0009\u000b-\u001f]/g,' ').trim().slice(0,n);
const J=(x,d)=>{try{const v=JSON.parse(x);return v==null?d:v}catch(e){return d}};
const DEF={on:true,call:true,video:true,hide:false,pers:false,pv:true};
const cfg=()=>({...DEF,...(isO(L.moneyNow().msg)?L.moneyNow().msg:{})});
const hide=()=>{const C=cfg();return!!(C.on&&C.hide)};
const TTL=String(180*86400),RING=45,CALL_EX='86400';
const SID=/^[\w-]{4,40}$/,CID=/^c[0-9a-f]{12}$/,CAL=/^[0-9a-f]{24}$/;
const TK={id:()=>process.env.CLOUDFLARE_TURN_KEY_ID||'',tok:()=>process.env.CLOUDFLARE_TURN_API_TOKEN||''};
const turnOn=()=>!!(TK.id().trim()&&TK.tok().trim());
/* petite mémoire du serveur : évite de relire la base à chaque passage (l'application demande souvent s'il y a du nouveau) */
const M=new Map();
async function memo(k,ms,f){const x=M.get(k);if(x&&Date.now()-x.t<ms)return x.v;const v=await f();if(M.size>3000)M.clear();if(v)M.set(k,{t:Date.now(),v});return v}
/* boutique : nom, ouverte ou non */
const shopOf=(sid,fresh)=>{if(fresh)M.delete('s:'+sid);return memo('s:'+sid,6e4,async()=>{if(!SID.test(sid))return null;const r=await L.getShop(sid);if(!r||!r.ns||r.status==='blocked')return null;
  const T=J(await L.kv1('HGET',r.ns+':d','team'),null),h=T&&T.shop;return{sid,ns:r.ns,name:s(h&&h.name||r.name,80)||'Boutique',mk:!!(h&&isO(h.mk)&&h.mk.on)}})};
/* résumé d'une commande, gardé une minute dans la base (la liste complète des commandes est lourde) */
async function ordOf(sid,oid,fresh){if(!SID.test(sid)||!SID.test(oid))return null;const K='bf:msgo:'+sid+'|'+oid;
  if(!fresh){const v=await L.kv1('GET',K);if(v)return J(v,null)}
  const S=await shopOf(sid);if(!S)return null;const O=J(await L.kv1('HGET',S.ns+':d',sid+'_orders'),{}),o=(O.list||[]).find(x=>isO(x)&&x.id===oid);if(!o)return null;
  const c=isO(o.cour)?o.cour:isO(o.rem)&&o.rem.cid?{id:o.rem.cid,name:o.rem.by}:null;
  const x={id:oid,no:s(o.no,20),st:o.st,tkh:String(o.tkh||''),cn:s(o.client&&o.client.name,60)||'Client',cid:c?String(c.id||''):'',cname:c?s(c.name,60):'',end:['remise','livree','refusee'].includes(o.st)?+(o.done||(o.rem&&o.rem.t)||o.t)||1:0};
  await L.kv1('SET',K,JSON.stringify(x),'EX','60');return x}
/* ---------- qui parle ? ---------- */
async function who(b,quick){const me=await who0(b,quick);if(!b.ps||!cfg().pers)return me;
  const x=await memo('p:'+L.sha(b.ps),quick?6e4:1500,()=>PE.ofSes(b.ps).then(x=>x&&x.on?{pid:x.pid}:null));if(!x)return me;const m=me||{addr:new Set(),role:'p',ord:{},cour:{}};m.p=x.pid;m.addr.add('p:'+x.pid);return m}
/* deux personnes en contact : on lit tant qu'on en fait partie, on n'écrit et n'appelle que si les deux sont d'accord (nc : pas en contact) */
async function pairOf(me,cv,fresh){const m=cv.match(/^pers\|(p[0-9a-f]{20})-(p[0-9a-f]{20})\|pp$/);if(!m||m[1]>=m[2]||(me.p!==m[1]&&me.p!==m[2]))return null;const side=me.p===m[1]?0:1,mine=me.p,other=m[2-side],k='pp:'+mine+other;
  if(fresh)M.delete(k);const x=await memo(k,4000,()=>PE.pair(mine,other));if(!x)return null;
  return{cv,sid:'pers',ref:'',k:'pp',cid:'',S:{name:'Entre contacts'},no:'',old:0,side,me:'p:'+mine,to:'p:'+other,name:x.na,peer:x.nb,pr:'p',mr:'p',nc:x.ok?0:1,bl:x.bl?1:0,pid:other}}
async function who0(b,quick){const me={addr:new Set(),role:'',ord:{},cour:{}},ms=quick?6e4:1500;
  if(b.k){const k=String(b.k);if(!/^[A-Z2-9]{20}$/.test(k))return null;const x=await memo('k:'+L.sha(k),ms,async()=>{const ko=await L.keyOf(k);if(!ko)return null;const sid=await L.kv1('HGET','bf:nsmap',ko.ns);return sid?{sid}:null});
    if(!x||!(await shopOf(x.sid)))return null;me.role='s';me.sid=x.sid;me.addr.add('s:'+x.sid);return me}
  if(Array.isArray(b.cs)){me.role='c';for(const c0 of b.cs.slice(0,6)){const c=String(c0||'').toUpperCase().replace(/[^A-Z0-9]/g,'');if(c.length!==10)continue;
      const C=await memo('c:'+L.sha(c),ms,async()=>{const o=J(await L.kv1('HGET','bf:cour',L.sha('cour:'+c)),null);return o&&o.cid&&!o.x?{cid:o.cid,sid:o.sid,name:s(o.name,60)}:null});
      if(C){me.cour[C.cid]=C;me.addr.add('c:'+C.cid)}}
    return me.addr.size?me:null}
  me.role='m';if(/^[0-9a-f]{32}$/.test(String(b.v||''))){me.v='v'+L.sha('msgv:'+b.v).slice(0,20);me.addr.add('v:'+me.v)}
  const L0=(Array.isArray(b.os)?b.os:[]).filter(isO).slice(0,20).map(o=>({s:String(o.s||''),o:String(o.o||''),k:String(o.k||'')})).filter(o=>SID.test(o.s)&&SID.test(o.o)&&/^[0-9a-f]{16,40}$/.test(o.k));
  await Promise.all(L0.map(async o=>{const h=L.sha(o.k),k='t:'+o.s+'|'+o.o+':'+h;/* le jeton d'une commande ne change jamais */
    const okk=await memo(k,36e5,async()=>{const x=await ordOf(o.s,o.o);return x&&L.same(x.tkh,h)?1:0});if(okk){me.ord[o.s+'|'+o.o]=1;me.addr.add('o:'+o.s+'|'+o.o)}}));
  return me.addr.size?me:null}
/* ---------- une conversation : les deux personnes, et de quel côté je suis ---------- */
async function convOf(me,cv,fresh){if(String(cv||'').startsWith('pers|'))return pairOf(me,String(cv),fresh);const m=String(cv||'').match(/^([\w-]{4,40})\|([\w-]{1,40})\|(cb|cl|bl)(?::(c[0-9a-f]{12}))?$/);if(!m)return null;const[,sid,ref,k,cid]=m;if((k==='cb')!==!cid)return null;
  const S=await shopOf(sid);if(!S)return null;let a='',b='',na='',nb='',ra='',rb='',no='',old=0;
  if(k==='bl'){if(ref!=='-')return null;a='s:'+sid;b='c:'+cid;na=S.name;ra='s';rb='c';
    const c=J(await memo('cn:'+sid+cid,6e4,()=>L.kv1('HGET',S.ns+':cour',cid)),null);if(!c||c.x)return null;nb=s(c.name,60)}
  else if(/^v[0-9a-f]{20}$/.test(ref)){if(k!=='cb')return null;a='v:'+ref;b='s:'+sid;na='';nb=S.name;ra='m';rb='s'}
  else{let o=await ordOf(sid,ref,fresh);if(!o)return null;if(k==='cl'&&o.cid!==cid&&!fresh)o=await ordOf(sid,ref,true);if(!o)return null;
    a='o:'+sid+'|'+ref;na=o.cn;ra='m';no=o.no;
    /* client et livreur : pendant la course, et un jour après ; client et boutique : 30 jours après la fin */
    if(k==='cl'){b='c:'+cid;nb=o.cid===cid?o.cname:'Livreur';rb='c';old=o.cid!==cid||(o.end&&Date.now()-o.end>L.DAY)?1:0}else{b='s:'+sid;nb=S.name;rb='s';old=o.end&&Date.now()-o.end>30*L.DAY?1:0}}
  const side=me.addr.has(a)?0:me.addr.has(b)?1:-1;if(side<0)return null;
  /* le client a pris un autre livreur : l'ancien ne lit plus la conversation */
  return{cv:m[0],sid,ref,k,cid:cid||'',S,no,old,side,me:side?b:a,to:side?a:b,name:side?nb:na,peer:side?na:nb,pr:side?ra:rb,mr:side?rb:ra}}
const K=cv=>({l:'bf:msg:'+cv,m:'bf:msgm:'+cv});
const hOf=a=>{const o={};for(let i=0;i<(a||[]).length;i+=2)o[a[i]]=a[i+1];return o};
const parse=raw=>(raw||[]).map(x=>{const i=String(x).indexOf('|'),o=J(String(x).slice(i+1),null);return o?{i:+String(x).slice(0,i),...o}:null}).filter(Boolean);
/* ajoute un message : numéro, liste et non lus en une seule opération (deux envois au même instant gardent leur ordre) */
const ADD="local n=redis.call('HINCRBY',KEYS[1],'n',1) redis.call('HSET',KEYS[1],'t',ARGV[2],ARGV[4],n) redis.call('RPUSH',KEYS[2],n..'|'..ARGV[1]) redis.call('LTRIM',KEYS[2],-300,-1) redis.call('EXPIRE',KEYS[1],ARGV[3]) redis.call('EXPIRE',KEYS[2],ARGV[3]) return n";
async function add(C,msg,quiet){const k=K(C.cv),t=Date.now(),mine=C.side?'rb':'ra';
  const n=+(await L.kv1('EVAL',ADD,'2',k.m,k.l,JSON.stringify({f:C.side,t,...msg}),String(t),TTL,mine));
  await L.pipe([['ZADD','bf:msgi:'+C.me,String(t),C.cv],['ZADD','bf:msgi:'+C.to,String(t),C.cv],['EXPIRE','bf:msgi:'+C.me,TTL],['EXPIRE','bf:msgi:'+C.to,TTL],...(quiet?[]:[['HINCRBY','bf:msgu:'+C.to,C.cv,'1'],['EXPIRE','bf:msgu:'+C.to,TTL]]),
    ['HSET',k.m,'no',C.no,'pv',msg.x?s(msg.x,80):msg.k,...(C.name?[C.side?'nb':'na',C.name]:[])]]);
  return{i:n,f:C.side,t,...msg}}
/* alerte sur le téléphone de l'autre, même application fermée */
const APP={m:'/marche?v=mine',s:'/pro',c:'/livreur'};
async function push(C,m){const to=C.to,id=to.slice(2),h=m.call?'#bfcall='+m.call:'#bfm='+encodeURIComponent(C.cv),d={ttl:86400,tag:'g-'+L.sha(C.cv).slice(0,20),kind:'msg',cv:C.cv,...m,...(C.pr==='p'?PE.url(h):{url:APP[C.pr]+h})};
  try{if(to[0]==='s')return await PU.pushTo(id,d,'bf:spush');if(to[0]==='c')return await PU.pushTo(id,d);
    return to[0]==='o'?(await PU.pushTo(id,d,'bf:mpush')||await PU.pushTo(id,d,'bf:opush')):await PU.pushTo(id,d,'bf:mpush')}catch(e){return 0}}
/* l'autre a-t-il un téléphone enregistré ? (alerte non partie : panne passagère, et non alertes éteintes) */
const known=async to=>{const id=to.slice(2);for(const H of to[0]==='s'?['bf:spush']:to[0]==='c'?['bf:cpush']:to[0]==='o'?['bf:mpush','bf:opush']:['bf:mpush'])if((await PU.subsOf(id,H)).length)return true;return false};
const nameOf=C=>C.name||'Client',whoOf=C=>C.mr==='c'?'🛵 '+nameOf(C):C.mr==='s'?'🏪 '+nameOf(C):nameOf(C);
/* ---------- photos et messages vocaux ---------- */
const PH=/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/,AU=/^data:audio\/(webm|mp4|ogg|mpeg|aac);base64,([A-Za-z0-9+/=]+)$/;
async function store(data,m,type){const id=L.rnd(16);let v=data;
  if(MD.on()){try{const ext={jpeg:'jpg',mpeg:'mp3'}[m[1]]||m[1],key='g/'+id+'.'+ext,buf=Buffer.from(m[2],'base64');v='r2:'+await MD.put(key,buf,type+'/'+m[1]);await L.kv1('ZADD','bf:msgr2',String(Date.now()),key);await MD.addUsed(L,null,buf.length,'img')}catch(e){v=data}}
  await L.kv1('SET','bf:msgf:'+id,v,'EX',TTL);return id}
/* ménage : une fois par jour, les fichiers de plus de 180 jours sont effacés de R2 */
async function sweep(){if(!MD.on()||!(await L.kv1('SET','bf:msgsw','1','NX','EX','86400')))return;const old=await L.kv1('ZRANGEBYSCORE','bf:msgr2','0',String(Date.now()-180*L.DAY),'LIMIT','0','100')||[];if(old.length){await MD.del(old);await L.kv1('ZREM','bf:msgr2',...old);if(old.length===100)await L.kv1('EXPIRE','bf:msgsw','300')}}
/* ---------- litige : la conversation est gardée jusqu'à la décision (Code du numérique du Bénin, article 443 : preuves pour la défense de droits) ----------
   Un problème de commande ouvert (bf:disp) ou une conversation signalée (bf:msgrep) : tant que ce n'est pas réglé, les messages et leurs fichiers
   ont toujours au moins GRACE jours devant eux. Une fois réglé, plus rien ne les prolonge : 180 jours après le dernier message, ou GRACE jours après la fin. */
const GRACE=30;
async function keepConv(cv){const k=K(cv),g=String(GRACE*86400),l=await L.kv1('LRANGE',k.l,'0','-1')||[];if(!l.length)return 0;
  const ids=[...new Set(parse(l).flatMap(x=>[x.m,x.o]).filter(x=>/^[0-9a-f]{32}$/.test(String(x||''))))],c=[k.l,k.m,'bf:msgx:'+cv,...ids.map(i=>'bf:msgf:'+i)].map(x=>['EXPIRE',x,g,'GT']);
  if(!cv.startsWith('pers|'))c.push(['EXPIRE','bf:msgi:o:'+cv.split('|').slice(0,2).join('|'),g,'GT']);
  /* fichiers rangés dans R2 : le ménage des 180 jours est repoussé aussi (GT : jamais avancé) */
  if(ids.length)(await L.pipe(ids.map(i=>['GET','bf:msgf:'+i]))).forEach(v=>{const key=MD.R2_REF.test(String(v||''))?MD.keyOfUrl(String(v).slice(3)):'';if(key)c.push(['ZADD','bf:msgr2','XX','GT',String(Date.now()-(180-GRACE)*L.DAY),key])});
  for(let i=0;i<c.length;i+=100)await L.pipe(c.slice(i,i+100));return 1}
/* toutes les conversations d'une commande : client et boutique, client et livreur */
const convsOf=async key=>(await L.kv1('ZRANGE','bf:msgi:o:'+key,'0','-1')||[]).filter(cv=>String(cv).startsWith(key+'|'));
async function keepOrder(key){let n=0;for(const cv of await convsOf(key))n+=await keepConv(cv);return n}
/* une fois par jour (api/_alerts.js) */
async function keepAll(force){if(!force&&!(await L.kv1('SET','bf:msgkp','1','NX','EX','86400')))return 0;let n=0;
  try{const[d,r]=await L.pipe([['HGETALL','bf:disp'],['HKEYS','bf:msgrep']]),D=hOf(d);
    for(const key in D)if((J(D[key],{})||{}).st==='ouvert')n+=await keepOrder(key);
    for(const cv of r||[])n+=await keepConv(cv)}catch(e){await L.kv1('EXPIRE','bf:msgkp','600');throw e}return n}
/* ---------- fichiers du téléphone : liste fermée de types, contenu vérifié (un programme renommé en .pdf est refusé) ---------- */
const FMAX=50e6,FDAY=300e6,at=(b,o,x)=>b.subarray(o,o+x.length/2).toString('hex')===x,OLE=b=>at(b,0,'d0cf11e0a1b11ae1'),ZIP=b=>at(b,0,'504b0304'),FTYP=b=>b.toString('latin1',4,8)==='ftyp',TXT=b=>!b.includes(0)&&!/^\s*(<|#!|MZ)/.test(b.toString('latin1',0,64)),OX='application/vnd.openxmlformats-officedocument.';
const FT={pdf:['application/pdf',b=>b.toString('latin1',0,1024).includes('%PDF-')],doc:['application/msword',OLE],xls:['application/vnd.ms-excel',OLE],ppt:['application/vnd.ms-powerpoint',OLE],docx:[OX+'wordprocessingml.document',ZIP],xlsx:[OX+'spreadsheetml.sheet',ZIP],pptx:[OX+'presentationml.presentation',ZIP],odt:['application/vnd.oasis.opendocument.text',ZIP],ods:['application/vnd.oasis.opendocument.spreadsheet',ZIP],
  txt:['text/plain',TXT],csv:['text/csv',TXT],jpg:['image/jpeg',b=>at(b,0,'ffd8ff')],png:['image/png',b=>at(b,0,'89504e470d0a1a0a')],webp:['image/webp',b=>at(b,0,'52494646')&&b.toString('latin1',8,12)==='WEBP'],gif:['image/gif',b=>b.toString('latin1',0,4)==='GIF8'],heic:['image/heic',FTYP],
  mp4:['video/mp4',FTYP],mov:['video/quicktime',FTYP],webm:['video/webm',b=>at(b,0,'1a45dfa3')],'3gp':['video/3gpp',FTYP],mp3:['audio/mpeg',b=>b.toString('latin1',0,3)==='ID3'||(b[0]===255&&(b[1]&0xe0)===0xe0)],m4a:['audio/mp4',FTYP],ogg:['audio/ogg',b=>b.toString('latin1',0,4)==='OggS'],wav:['audio/wav',b=>at(b,0,'52494646')],aac:['audio/aac',b=>b[0]===255&&(b[1]&0xf0)===0xf0]};
const fName=x=>{const n=s(x,200).replace(/[\\/:*?"<>|\u202a-\u202e\u2066-\u2069\u200e\u200f]/g,' ').replace(/\s+/g,' ').trim(),m=n.match(/^(.*)\.([A-Za-z0-9]{1,5})$/);if(!m)return null;let e=m[2].toLowerCase();if(e==='jpeg')e='jpg';if(e==='heif')e='heic';return Object.hasOwn(FT,e)?{n:(m[1].trim().slice(0,70)||'fichier')+'.'+e,e}:null};
/* le téléphone a fini son envoi : taille et contenu vérifiés, sinon le fichier est effacé */
async function upDone(id,me,cv){if(!/^[0-9a-f]{32}$/.test(String(id||'')))return null;const[u0,done]=await L.pipe([['GET','bf:msgup:'+id],['EXISTS','bf:msgf:'+id]]),u=J(u0,null);if(!u||u.me!==me||u.cv!==cv)return null;if(+done)return u;
  const h=await MD.head(u.key);if(!h)return{wait:1};const b=h.size>0&&h.size<=Math.min(FMAX,u.sz)?await MD.peek(u.key):null;
  if(!b||!FT[u.e][1](b)){await MD.del(u.key);await L.pipe([['DEL','bf:msgup:'+id],['ZREM','bf:msgr2',u.key]]);return null}
  await L.pipe([['SET','bf:msgf:'+id,'r2:'+MD.urlOf(u.key),'EX',TTL],['ZADD','bf:msgr2',String(Date.now()),u.key]]);await MD.addUsed(L,null,h.size,'img');u.sz=h.size;await L.kv1('SET','bf:msgup:'+id,JSON.stringify(u),'EX','86400');return u}
/* fichier d'une conversation : photos, vidéos et sons s'affichent ; le reste se télécharge */
function fileOut(v,id,l,dl){const x=parse(l).find(y=>y.m===id||y.o===id)||{},url=MD.R2_REF.test(v)?v.slice(3):'';if(!url)return{d:v};if(x.k!=='fi'&&!dl)return{u:url};const key=MD.keyOfUrl(url);
  return!dl&&/^(image|video|audio)\//.test((FT[String(x.n||'').split('.').pop()]||[''])[0])?{u:url}:key?{u:MD.presignGet(key,x.n||(x.k==='au'?'message-vocal.':'photo-')+id.slice(0,6)+(x.k==='au'?key.split('.').pop():'.jpg'))}:{u:url}}
const RX=['👍','❤️','😂','😮','😢','🙏','🔥','👏'];
/* ---------- appels ---------- */
let ICE=null;
async function ice(){const stun={urls:['stun:stun.cloudflare.com:3478','stun:stun.l.google.com:19302']};if(!turnOn())return[stun];if(ICE&&Date.now()-ICE.t<30*6e4)return ICE.v;
  try{const r=await fetch('https://rtc.live.cloudflare.com/v1/turn/keys/'+encodeURIComponent(TK.id().trim())+'/credentials/generate-ice-servers',{method:'POST',signal:AbortSignal.timeout(5000),headers:{Authorization:'Bearer '+TK.tok().trim(),'Content-Type':'application/json'},body:JSON.stringify({ttl:86400})});
    if(!r.ok)throw new Error('turn '+r.status);const j=await r.json(),v=(Array.isArray(j.iceServers)?j.iceServers:[j.iceServers]).filter(isO);ICE={t:Date.now(),v};return v}catch(e){console.error('turn',e&&e.message);return[stun]}}
const callOf=async id=>{if(!CAL.test(String(id||'')))return null;const c=hOf(await L.kv1('HGETALL','bf:call:'+id));return c.cv?c:null};
/* fin d'un appel : une seule fois, gardée comme trace dans la conversation */
async function endCall(id,c,C,why){if(!(+(await L.kv1('HSETNX','bf:call:'+id,'end',String(Date.now())))))return;
  const on=+c.on||0,dur=on?Math.round((Date.now()-on)/1000):0,st=on?'ok':why==='no'||why==='busy'?why:'miss',caller=+c.side,X=C.side===caller?C:{...C,side:caller,me:C.to,to:C.me,name:C.peer,peer:C.name,mr:C.pr,pr:C.mr};
  await L.pipe([['HSET','bf:call:'+id,'why',why,'st','end'],['EVAL',"if redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('DEL',KEYS[1]) end return 0",'1','bf:callin:'+X.to,id]]);
  await add(X,{k:'call',v:+c.vid?1:0,st,d:dur},!!on||st==='no');
  if(!on)await push(X,{title:'📵 '+(st==='no'?'Appel refusé':'Appel manqué')+' · '+whoOf(X),body:(X.no?'Commande '+X.no+' · ':'')+(st==='no'?'Touchez pour écrire un message.':'Touchez pour rappeler.'),tag:'call-'+id.slice(0,20),end:id})}
/* appel qui sonne pour moi */
async function inCall(me,id){if(!id)return null;const c=await callOf(id);if(!c||c.st!=='ring')return null;const C=await convOf(me,c.cv);return C&&!C.nc&&C.side!==+c.side?{id,cv:c.cv,vid:+c.vid,n:C.peer||'Client',r:C.pr,no:C.no}:null}
/* notification d'appel : elle sonne, puis on la renvoie toutes les 10 secondes tant que personne n'a répondu */
const ringMsg=(C,id,vid,rk,left)=>({title:(vid?'🎥 Appel vidéo':'📞 Appel')+' · '+whoOf(C),body:(C.no?'Commande '+C.no+' · ':'')+'Touchez pour répondre.',tag:'call-'+id.slice(0,20),kind:'call',ttl:Math.max(5,Math.round(left)),call:id,rk});
async function ringAgain(id,c,C){const age=(Date.now()-+c.t)/1000;if(c.st!=='ring'||c.q||C.nc||age<8||age>RING-3||!(await L.kv1('SET','bf:callr:'+id,'1','NX','EX','10')))return;await push(C,ringMsg(C,id,+c.vid,c.rk||'',RING-age))}
/* le téléphone qui sonne, application fermée : sonne-t-il encore ? · q : notification écartée, on n'insiste plus · no : bouton « Refuser » (clé rk reçue dans la notification) */
async function callSt(b,res){const id=String(b.id||''),c=await callOf(id);if(!c)return L.ok(res,{st:'end'});const ok=/^[0-9a-f]{32}$/.test(c.rk||'')&&L.same(c.rk,String(b.rk||''));
  if(ok&&c.st==='ring'&&b.q)await L.kv1('HSET','bf:call:'+id,'q','1');
  if(ok&&c.st==='ring'&&b.no){const me={addr:new Set([c.to]),ord:{},cour:{}};if(String(c.to).startsWith('p:'))me.p=c.to.slice(2);if(c.to&&c.to.startsWith('v:'))me.v=c.to.slice(2);const C=await convOf(me,c.cv);if(C){await endCall(id,c,C,'no');return L.ok(res,{st:'end'})}}
  return L.ok(res,{st:c.st})}
async function act(a,b,req,res){const G=cfg(),ip=String(req.headers['x-forwarded-for']||'').split(',')[0].trim()||'ip';
  if(!G.on)return L.err(res,403,'off');
  if(a==='ms_cst')return await callSt(b,res);
  const me=await who(b,a==='ms_poll');if(!me)return L.err(res,403,'who');const one=[...me.addr][0];
  /* y a-t-il du nouveau ? (messages non lus, appel qui sonne) */
  if(a==='ms_poll'){const A=[...me.addr],r=await L.pipe([['MGET',...A.map(x=>'bf:callin:'+x)],...A.map(x=>['HVALS','bf:msgu:'+x]),...(me.p?[['ZCARD','bf:prq:'+me.p]]:[])]);let n=0;const rq=me.p?+r.pop()||0:0;r.slice(1).forEach(l=>(l||[]).forEach(x=>{n+=Math.max(0,+x||0)}));
    const id=(r[0]||[]).find(Boolean);const call=await inCall(me,id);
    return L.ok(res,{n:n+rq,rq,...(call?{call}:{}),c:G.call?1:0,vd:G.video?1:0,pr:G.pers?1:0,mt:await require('./_meet.js').flagOf(me.sid,require('./_meet.js').appOf(b,me))})}
  if(a==='ms_list'){const A=[...me.addr],r=await L.pipe(A.flatMap(x=>[['ZREVRANGE','bf:msgi:'+x,'0','59','WITHSCORES'],['HGETALL','bf:msgu:'+x]])),T={},U={};
    A.forEach((x,i)=>{const z=r[i*2]||[];for(let j=0;j<z.length;j+=2)T[z[j]]=Math.max(T[z[j]]||0,+z[j+1]);Object.assign(U,hOf(r[i*2+1]))});
    const ids=Object.keys(T).sort((x,y)=>T[y]-T[x]).slice(0,60),H=ids.length?await L.pipe(ids.map(c=>['HGETALL',K(c).m])):[],list=[];
    ids.forEach((cv,i)=>{const h=hOf(H[i]);if(!h.n)return;const[sid,ref,k0]=cv.split('|');if(k0==='pp'){const sd=ref.slice(0,21)===me.p?0:1;list.push({cv,n:s(sd?h.na:h.nb,80),r:'p',no:'',x:h.pv||'',t:T[cv],u:Math.max(0,+U[cv]||0),sid,cid:''});return}const k=k0.slice(0,2),cid=k0.slice(3),a0=k==='bl'?'s:'+sid:ref[0]==='v'&&ref.length===21?'v:'+ref:'o:'+sid+'|'+ref,side=me.addr.has(a0)?0:1;
      list.push({cv,n:s(side?h.na:h.nb,80),r:side?(k==='bl'?'s':'m'):(k==='cb'?'s':'c'),no:h.no||'',x:h.pv||'',t:T[cv],u:Math.max(0,+U[cv]||0),sid,cid})});
    /* nom de l'autre quand il n'a pas encore écrit */
    await Promise.all(list.filter(x=>!x.n).map(async x=>{const C=await convOf(me,x.cv).catch(()=>null);x.n=C&&C.peer||'Client'}));
    try{await sweep()}catch(e){}return L.ok(res,{list})}
  /* ce téléphone reçoit les messages et les appels de ses commandes et questions (client) */
  if(a==='ms_psub'&&b.po){/* contacts : ce téléphone, avec l'application où il faut ouvrir l'alerte */
    if(!me.p)return L.err(res,403,'who');if(await L.limited('msp:p:'+me.p,40,86400))return L.err(res,429,'too_many');return await PU.addSub(me.p,b.sub,'bf:mpush',{ap:['m','p','l'].includes(b.ap)?b.ap:'m'})?L.ok(res,{n:1}):L.err(res,400,'sub')}
  if(a==='ms_psub'){if(me.role!=='m')return L.err(res,403,'who');if(await L.limited('msp:'+one,40,86400))return L.err(res,429,'too_many');let n=0;for(const x of me.addr)if(x[0]!=='p'&&await PU.addSub(x.slice(2),b.sub,'bf:mpush'))n++;return n?L.ok(res,{n}):L.err(res,400,'sub')}
  if(a==='ms_ice'){if(!G.call)return L.err(res,403,'off');if(await L.limited('msi:'+one,60,3600))return L.err(res,429,'too_many');return L.ok(res,{ice:await ice()})}
  /* ---------- appel en cours ---------- */
  if(a==='ms_cget'||a==='ms_csig'||a==='ms_cans'||a==='ms_cend'){const id=String(b.id||''),c=await callOf(id);if(!c)return L.err(res,404,'call');const C=await convOf(me,c.cv);if(!C)return L.err(res,403,'who');
    const sd=C.side===+c.side?0:1,dev=s(b.d,40);/* 0 : celui qui appelle, 1 : celui qui reçoit */
    if(a==='ms_cans'){if(sd!==1||!dev)return L.err(res,403,'side');if(c.st==='end')return L.err(res,409,'end');
      /* plusieurs téléphones de la boutique sonnent : le premier qui décroche a l'appel */
      if(!(+(await L.kv1('HSETNX','bf:call:'+id,'dev',dev)))&&(await L.kv1('HGET','bf:call:'+id,'dev'))!==dev)return L.err(res,409,'taken');
      await L.pipe([['HSET','bf:call:'+id,'st','on','on',String(Date.now())],['DEL','bf:callin:'+C.me]]);
      const[sg]=await L.pipe([['LRANGE','bf:calls:'+id+':1','0','-1']]);return L.ok(res,{ice:await ice(),sig:(sg||[]).map(x=>J(x,null)).filter(Boolean),n:(sg||[]).length})}
    /* seul le téléphone de l'appel peut lire et envoyer la mise en relation */
    const own=sd===0?c.cdev===dev:c.dev===dev;
    if(a==='ms_cend'){const why=['fin','no','busy','miss','perm','net'].includes(b.why)?b.why:'fin';if(c.on&&!own)return L.ok(res,{ok:1});await endCall(id,c,C,why);return L.ok(res,{ok:1})}
    if(a==='ms_cget'){if(!own)return L.ok(res,{st:c.st==='ring'?'ring':'end',why:c.st==='on'?'taken':c.why||''});
      const from=Math.max(0,Math.round(+b.n||0)),sg=await L.kv1('LRANGE','bf:calls:'+id+':'+sd,String(from),'-1')||[];
      if(sd===0&&c.st==='ring'&&Date.now()-+c.t>(RING+5)*1000){await endCall(id,c,C,'miss');return L.ok(res,{st:'end',why:'miss',sig:[],n:from})}
      if(sd===0&&c.st==='ring')try{await ringAgain(id,c,C)}catch(e){}
      return L.ok(res,{st:c.st,why:c.why||'',sig:sg.map(x=>J(x,null)),n:from+sg.length})}
    if(!own)return L.err(res,403,'side');if(c.st==='end')return L.err(res,409,'end');
    const S0=(Array.isArray(b.sig)?b.sig:[]).filter(isO).slice(0,40).map(x=>x.t==='o'||x.t==='a'?{t:x.t,sdp:String(x.sdp||'').slice(0,20000)}:x.t==='i'&&isO(x.c)?{t:'i',c:{candidate:s(x.c.candidate,500),sdpMid:s(x.c.sdpMid,40),sdpMLineIndex:Math.max(0,Math.round(+x.c.sdpMLineIndex||0))}}:null).filter(Boolean);
    if(!S0.length)return L.err(res,400,'sig');const KS='bf:calls:'+id+':'+(1-sd);await L.pipe([['RPUSH',KS,...S0.map(x=>JSON.stringify(x))],['LTRIM',KS,'0','399'],['EXPIRE',KS,CALL_EX]]);return L.ok(res,{ok:1})}
  /* ---------- dans une conversation ---------- */
  /* question d'un client avant de commander : la conversation porte son empreinte de visiteur, calculée ici */
  let cv=String(b.cv||'');if(me.v&&/^[\w-]{4,40}\|v\|cb$/.test(cv))cv=cv.replace('|v|','|'+me.v+'|');
  const C=await convOf(me,cv,cv.startsWith('pers|')&&a!=='ms_get'&&a!=='ms_file');if(!C)return L.err(res,404,'conv');if(!C.name&&C.mr==='m')C.name=s(b.nm,40);const k=K(cv);
  if(a==='ms_get'){const since=Math.max(0,Math.round(+b.since||0)),[h0,ci]=await L.pipe([['HGETALL',k.m],['GET','bf:callin:'+C.me]]),h=hOf(h0),n=+h.n||0,call=await inCall(me,ci);let list=[];
    if(n>since)list=parse(await L.kv1('LRANGE',k.l,String(-Math.min(120,n-since)),'-1')).filter(x=>x.i>since);
    const rk=C.side?'rb':'ra';if(n&&(+h[rk]||0)<n&&!b.bg)await L.pipe([['HSET',k.m,rk,String(n)],['HDEL','bf:msgu:'+C.me,cv]]);
    if(!C.peer)C.peer=s(h[C.side?'na':'nb'],40)||'Client';
    return L.ok(res,{cv,side:C.side,n,list,...(call?{call}:{}),rd:+h[C.side?'ra':'rb']||0,...(+h.xv&&+h.xv!==+b.xv?{xv:+h.xv,rx:hOf(await L.kv1('HGETALL','bf:msgx:'+cv))}:{}),up:MD.on()?1:0,peer:{n:C.peer,r:C.pr},no:C.no,old:C.old,nc:C.nc||0,bk:C.k==='pp'?(C.bl?C.side:-1):h.bk===undefined||h.bk===''?-1:+h.bk,c:G.call?1:0,vd:G.video?1:0})}
  if(a==='ms_file'){const id=String(b.f||'');if(!/^[0-9a-f]{32}$/.test(id))return L.err(res,400,'f');
    /* seulement un fichier de cette conversation */
    const l=await L.kv1('LRANGE',k.l,'0','-1')||[];if(!l.some(x=>String(x).includes('"m":"'+id+'"')||String(x).includes('"o":"'+id+'"')))return L.err(res,404,'f');
    const v=await L.kv1('GET','bf:msgf:'+id);if(!v)return L.err(res,404,await L.kv1('EXISTS','bf:msgup:'+id)?'wait':'f');return L.ok(res,fileOut(v,id,l,b.dl))}
  /* photo HD arrivée : elle devient lisible (son aperçu est déjà parti) */
  if(a==='ms_upok'){const u=await upDone(b.f,C.me,cv);return u&&!u.wait?L.ok(res,{ok:1}):L.err(res,u?409:400,u?'wait':'ftype')}
  if(a==='ms_block'&&C.k==='pp'){await PE.block(me.p,C.pid,!!b.on);M.delete('pp:'+me.p+C.pid);return L.ok(res,{bk:b.on?C.side:-1})}
  if(a==='ms_block'){const h=hOf(await L.kv1('HGETALL',k.m)),cur=h.bk===undefined||h.bk===''?-1:+h.bk;if(!h.n)return L.err(res,404,'conv');if(cur>=0&&cur!==C.side)return L.err(res,403,'blocked');await L.kv1('HSET',k.m,'bk',b.on?String(C.side):'');return L.ok(res,{bk:b.on?C.side:-1})}
  if(a==='ms_rep'){const why=s(b.why,200);if(why.length<3)return L.err(res,400,'why');if(await L.limited('msr:'+one,10,86400))return L.err(res,429,'too_many');
    if(C.k==='pp'){const[P,Q]=await Promise.all([PE.cardOf(me.p),PE.cardOf(C.pid)]);if(!P||!Q)return L.err(res,404,'conv');await PE.report(me.p,C.pid,P,Q,why);return L.ok(res,{ok:1})}
    if(!+(await L.kv1('EXISTS',k.l)))return L.err(res,404,'conv');await L.kv1('HSET','bf:msgrep',cv,JSON.stringify({cv,t:Date.now(),why,by:C.mr,n:nameOf(C),peer:C.peer||'Client',pr:C.pr,no:C.no,shop:C.S.name}));await keepConv(cv).catch(()=>{});return L.ok(res,{ok:1})}
  if(!['ms_send','ms_call','ms_up','ms_react'].includes(a))return L.err(res,400,'action');
  if(C.old)return L.err(res,403,'old');if(C.nc)return L.err(res,403,C.bl?'blocked':'nc');
  const[bk,ex]=await L.pipe([['HGET',k.m,'bk'],['EXISTS',k.l]]);if(bk!=null&&bk!=='')return L.err(res,403,'blocked');
  if(C.ref[0]==='v'&&C.ref.length===21&&!+ex){/* premier message d'un visiteur : seulement vers une boutique ouverte sur le Marché, et jamais dans l'autre sens */
    if(C.side||a==='ms_call'||!(C.S.mk||((await shopOf(C.sid,true))||{}).mk)||(await require('./_trust.js').hidden())[C.sid])return L.err(res,403,'to');if(await L.limited('msv:'+ip,12,86400))return L.err(res,429,'too_many')}
  /* réaction à un message : une par personne, vide pour l'enlever */
  if(a==='ms_react'){const i=Math.round(+b.i||0),e=String(b.e||'');if(e&&!RX.includes(e))return L.err(res,400,'e');if(i<1||i>(+(await L.kv1('HGET',k.m,'n'))||0))return L.err(res,404,'i');if(await L.limited('msx:'+C.me,60,300))return L.err(res,429,'too_many');
    const X='bf:msgx:'+cv,f=i+':'+C.side,r=await L.pipe([e?['HSET',X,f,e]:['HDEL',X,f],['EXPIRE',X,TTL],['HINCRBY',k.m,'xv','1']]);return L.ok(res,{xv:+r[2]||0})}
  /* envoi direct d'un fichier du téléphone vers R2 : place réservée, adresse valable 20 minutes */
  if(a==='ms_up'){if(!MD.on())return L.err(res,503,'r2');if(!+ex)return L.err(res,403,'first');const F=fName(b.n),sz=Math.round(+b.sz||0);if(!F)return L.err(res,400,'ftype');if(!(sz>0&&sz<=FMAX))return L.err(res,400,'fbig');
    if(await L.limited('msu:'+C.me,60,86400))return L.err(res,429,'quota');const Q='bf:rl:msb:'+C.me,[tot]=await L.pipe([['INCRBY',Q,String(sz)],['EXPIRE',Q,'86400','NX']]);if(+tot>FDAY){await L.kv1('DECRBY',Q,String(sz));return L.err(res,429,'quota')}
    const id=L.rnd(16),key='g/'+id+'.'+F.e,type=FT[F.e][0];await MD.cors(L);await L.pipe([['SET','bf:msgup:'+id,JSON.stringify({me:C.me,cv,key,e:F.e,n:F.n,sz}),'EX','86400'],['ZADD','bf:msgr2',String(Date.now()-179*L.DAY),key]]);
    return L.ok(res,{f:id,put:MD.presignPut(key,type),type})}
  if(a==='ms_send'){if(await L.limited('msg:'+C.me,40,300))return L.err(res,429,'too_many');let msg=null;
    if(b.ph||b.au){const m=String(b.ph||b.au).match(b.ph?PH:AU);if(!m||m[2].length>900000)return L.err(res,400,'data');if(await L.limited('msf:'+C.me,80,86400))return L.err(res,429,'too_many');
      let hd='';if(b.ph&&/^[0-9a-f]{32}$/.test(String(b.o||''))){const u=J(await L.kv1('GET','bf:msgup:'+b.o),null);if(u&&u.me===C.me&&u.cv===cv&&u.e==='jpg')hd=b.o}
      const id=await store(String(b.ph||b.au),m,b.ph?'image':'audio');
      msg=b.ph?{k:'ph',m:id,...(+b.w>0&&+b.h>0?{w:Math.min(4000,Math.round(+b.w)),h:Math.min(4000,Math.round(+b.h))}:{}),...(hd?{o:hd}:{})}:{k:'au',m:id,d:Math.max(1,Math.min(120,Math.round(+b.dur||1))),wv:(Array.isArray(b.wv)?b.wv:[]).slice(0,40).map(x=>Math.max(0,Math.min(9,Math.round(+x||0)))).join('')}}
    else if(b.st){if(!/^[a-z0-9]{2,16}$/.test(String(b.st)))return L.err(res,400,'st');msg={k:'st',s:String(b.st),x:'Sticker'}}
    else if(isO(b.loc)){const la=+b.loc.la,lo=+b.loc.lo;if(!(Math.abs(la)<=85&&Math.abs(lo)<=180)||(!la&&!lo))return L.err(res,400,'loc');msg={k:'loc',la:+la.toFixed(6),lo:+lo.toFixed(6),ac:Math.max(1,Math.min(99999,Math.round(+b.loc.ac||0))),x:'📍 Position'}}
    else if(b.up){const u=await upDone(b.up,C.me,cv);if(!u||u.wait)return L.err(res,400,u?'wait':'ftype');msg={k:'fi',m:String(b.up),n:u.n,z:u.sz,x:'📎 '+u.n}}
    else if(b.fd){/* petit fichier, quand R2 n'est pas réglé */const F=fName(b.n),m=String(b.fd).match(/^[A-Za-z0-9+/=]{1,900000}$/);if(!m)return L.err(res,400,'fbig');const B=Buffer.from(String(b.fd),'base64');if(!F||!FT[F.e][1](B.subarray(0,4096)))return L.err(res,400,'ftype');if(await L.limited('msf:'+C.me,80,86400))return L.err(res,429,'quota');
      const id=L.rnd(16);await L.kv1('SET','bf:msgf:'+id,'data:'+FT[F.e][0]+';base64,'+b.fd,'EX',TTL);msg={k:'fi',m:id,n:F.n,z:B.length,x:'📎 '+F.n}}
    else{const x=s(b.x,1000);if(!x)return L.err(res,400,'empty');msg={k:'x',x}}
    if(/^[\w-]{6,24}$/.test(String(b.q||''))){/* le même envoi répété après une coupure n'est enregistré qu'une fois */
      msg.q=String(b.q);const dk='bf:msgq:'+L.sha(C.me+'|'+b.q).slice(0,24);if(!(await L.kv1('SET',dk,'1','NX','EX','600')))return L.ok(res,{dup:1})}
    const out=await add(C,msg);
    await push(C,{title:whoOf(C)+(C.no?' · '+C.no:''),body:msg.k==='ph'?'📷 Photo':msg.k==='au'?'🎤 Message vocal ('+msg.d+' s)':s(msg.x,160)});return L.ok(res,{msg:out,cv})}
  /* ---------- appeler ---------- */
  if(!G.call)return L.err(res,403,'off');const dev=s(b.d,40),vid=b.vid&&G.video?1:0,off=isO(b.off)?String(b.off.sdp||''):'';if(!dev||!off||off.length>20000)return L.err(res,400,'sig');
  if(await L.limited('msc:'+C.me,30,3600))return L.err(res,429,'too_many');
  const id=L.rnd(12),rk=L.rnd(16);await L.pipe([['HSET','bf:call:'+id,'cv',cv,'side',String(C.side),'vid',String(vid),'st','ring','t',String(Date.now()),'cdev',dev,'to',C.to,'rk',rk],['EXPIRE','bf:call:'+id,CALL_EX],['RPUSH','bf:calls:'+id+':1',JSON.stringify({t:'o',sdp:off})],['EXPIRE','bf:calls:'+id+':1',CALL_EX]]);
  if(!(await L.kv1('SET','bf:callin:'+C.to,id,'NX','EX',String(RING+5)))){await L.kv1('DEL','bf:call:'+id,'bf:calls:'+id+':1');return L.err(res,409,'busy')}
  const n=await push(C,ringMsg(C,id,vid,rk,RING));
  return L.ok(res,{id,ring:n||(await known(C.to)?-1:0)})}
/* ---------- super administrateur ---------- */
async function admin(a,b,res){
  if(a==='ms_get'||a==='ms_set'){if(a==='ms_set'){const M0=J(await L.kv1('GET','bf:money'),{}),c={...DEF,...(isO(M0.msg)?M0.msg:{})};for(const k of Object.keys(DEF))if(b[k]!=null)c[k]=!!b[k];M0.msg=c;await L.kv1('SET','bf:money',JSON.stringify(M0));await L.money(true)}else await L.money(true);
    const r=hOf(await L.kv1('HGETALL','bf:msgrep'));return L.ok(res,{cfg:cfg(),turn:turnOn()?1:0,wa:require('./_wa.js').on()?1:0,bans:await PE.bans(),np:+(await L.kv1('SCARD','bf:pall'))||0,rep:Object.values(r).map(x=>J(x,null)).filter(Boolean).sort((x,y)=>y.t-x.t).slice(0,100)})}
  if(a==='ms_test'){ICE=null;const v=await ice();return L.ok(res,{ok:v.some(x=>[].concat(x.urls||[]).some(u=>/^turns?:/.test(u)))?1:0})}
  if(a==='ms_pban'){if(!(await PE.ban(String(b.id||''),!!b.on)))return L.err(res,404,'id');return L.ok(res,{ok:1})}
  if(a==='ms_done'){const cv=String(b.cv||'');await L.kv1('HDEL','bf:msgrep',cv);
    /* une des deux personnes a supprimé son compte pendant le signalement : la conversation part maintenant */
    if(cv.startsWith('pers|')&&await L.kv1('HGET',K(cv).m,'del'))await L.kv1('DEL',K(cv).l,K(cv).m,'bf:msgx:'+cv);return L.ok(res,{ok:1})}
  /* messages d'une conversation : seulement si elle est signalée, ou si la commande a un litige */
  if(a==='ms_conv'){let L0=[];if(b.cv){if(!(await L.kv1('HEXISTS','bf:msgrep',String(b.cv))))return L.err(res,403,'rep');L0=[String(b.cv)]}
    else{const key=String(b.key||'');if(!/^[\w-]{4,40}\|[\w-]{4,40}$/.test(key)||!+(await L.kv1('HEXISTS','bf:disp',key)))return L.err(res,403,'disp');L0=await L.kv1('ZRANGE','bf:msgi:o:'+key,'0','9')||[]}
    const out=[];for(const cv of L0){const[h,l]=await L.pipe([['HGETALL',K(cv).m],['LRANGE',K(cv).l,'0','-1']]);const H=hOf(h);out.push({cv,na:H.na||'Client',nb:H.nb||(cv.includes('|cl:')?'Livreur':'Boutique'),no:H.no||'',list:parse(l)})}return L.ok(res,{list:out})}
  if(a==='ms_afile'){const cv=String(b.cv||''),id=String(b.f||''),key=cv.split('|').slice(0,2).join('|');const[r,d,l]=await L.pipe([['HEXISTS','bf:msgrep',cv],['HEXISTS','bf:disp',key],['LRANGE',K(cv).l,'0','-1']]);
    if((!+r&&!+d)||!/^[0-9a-f]{32}$/.test(id)||!(l||[]).some(x=>String(x).includes('"m":"'+id+'"')||String(x).includes('"o":"'+id+'"')))return L.err(res,403,'f');const v=await L.kv1('GET','bf:msgf:'+id);if(!v)return L.err(res,404,'f');return L.ok(res,fileOut(v,id,l))}
  return L.err(res,400,'action')}
module.exports={act,admin,cfg,hide,who,convOf,keepOrder,keepConv,keepAll};
