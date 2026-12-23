/* Boutique Facile · mentions légales, droits sur les données et suppression des comptes · © 2026 MESMIN — Tous droits réservés
   Pages publiques : /conditions, /confidentialite et /donnees (textes dans les fichiers .html du même nom).
   Appelé par api/ops.js (actions « lg_… ») et api/admin.js (actions « sg_… »).
     bf:legal   identité de l'éditeur, saisie par le super administrateur (jamais dans le code, qui est public)
     bf:dreq    demandes sur les données (hash) : numéro → {id, k, app, tel, name, msg, vf (compte prouvé), e|sid|cid, t, st:'att'|'ok'|'no', rt, note}
     bf:gone    boutiques supprimées (hash) : identifiant → date ; un ancien téléphone ne peut pas les recréer en se synchronisant
   Compte client du Marché : supprimé tout de suite par la personne. Boutique et livreur d'une boutique : demande, traitée par le super administrateur.
   Rien n'est supprimé tant que de l'argent est en jeu (gains, paiement protégé, portefeuille d'un livreur) ou qu'une commande ou une course est en cours.
   Une boutique attend WAIT jours après la demande faite dans l'application : jusque-là, elle peut annuler (demande faite par erreur). */
const L=require('./_lib.js'),PU=require('./_push.js');
const isO=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const s=(x,n)=>String(x==null?'':x).replace(/[\u0000-\u001f<>]/g,' ').replace(/\s+/g,' ').trim().slice(0,n);
const J=(x,d=null)=>{try{const v=JSON.parse(x||'null');return v==null?d:v}catch(e){return d}};
const hOf=a=>{const o={};for(let i=0;i<(a||[]).length;i+=2)o[a[i]]=a[i+1];return o};
const KINDS=['del','acces','rect','oppo','autre'],APPS=['marche','pro','go'];
const FIELDS={name:80,form:60,rccm:40,ifu:40,adr:160,mail:120,tel:40,apdp:80};
const WAIT=7;/* jours pour annuler la suppression d'une boutique */
const DAYS=30,KEEP=365;/* délai de réponse annoncé · durée de garde d'une demande traitée */
const fail=(code,x={})=>Object.assign(new Error(code),{code,...x});
async function info(){const o=J(await L.kv1('GET','bf:legal'),{}),r={};for(const k in FIELDS)r[k]=s(o[k],FIELDS[k]);return r}
const digits=t=>String(t||'').replace(/\D/g,'').replace(/^00/,'');
const chunk=async(c,n=100)=>{for(let i=0;i<c.length;i+=n)await L.pipe(c.slice(i,i+n))};
/* toutes les clés qui commencent par « p » (préfixe sans caractère spécial) */
async function scan(p,fn){let cur='0';do{const[n,ks]=await L.kv1('SCAN',cur,'MATCH',p+'*','COUNT','1000');cur=String(n);if(ks&&ks.length)await fn(ks)}while(cur!=='0')}
/* ---------- argent en jeu : la suppression attend ---------- */
const HELD=new Set(['held','rel','back']);
async function escOf(keys){if(!keys.length)return false;const v=await L.kv1('HMGET','bf:esc',...keys)||[];return v.some(x=>HELD.has((J(x)||{}).st))}
/* gains disponibles, bloqués ou en cours de versement (créateur ou boutique) */
async function owed(id){const B=hOf(await L.kv1('HGETALL','bf:bal:'+id));return(+B.b||0)+(+B.h||0)+(+B.pend||0)>=1}
/* ---------- commande en cours : la suppression attend. Une commande jamais acceptée compte 2 jours, une commande oubliée 30 jours : personne ne reste bloqué ---------- */
const OPEN=['nouvelle','acceptee','prete','livraison','remise'];
const live=o=>isO(o)&&OPEN.includes(o.st)&&Date.now()-(+o.t||0)<(o.st==='nouvelle'?2:30)*L.DAY;
const ordsOf=async(ns,sid)=>{const O=ns?J(await L.kv1('HGET',ns+':d',sid+'_orders')):null;return O&&Array.isArray(O.list)?O.list:[]};
async function userBusy(list){const by={};for(const o of list)(by[o.sid]=by[o.sid]||new Set()).add(o.id);
  for(const sid in by){const r=await L.getShop(sid);if(r&&(await ordsOf(r.ns,sid)).some(o=>live(o)&&by[sid].has(o.id)))return true}return false}
/* un livreur : colis à livrer, ou argent encaissé pas encore rendu à la boutique */
const courBusy=async x=>(await ordsOf(x.ns,x.sid||await L.kv1('HGET','bf:nsmap',x.ns)||'')).some(o=>live(o)&&((isO(o.cour)&&o.cour.id===x.cid&&o.st!=='remise')||(o.st==='remise'&&isO(o.rem)&&o.rem.cid===x.cid)));
const rideBusy=async h=>!!(await L.kv1('EXISTS','bf:rbusy:'+h));
/* ---------- compte client du Marché (« tel:… » ou adresse e-mail) ---------- */
const uKey=e=>'bf:mku:'+L.sha('mail:'+e);
async function userExists(e){const[a,b]=await L.pipe([['EXISTS',uKey(e)],['EXISTS','bf:mkpin:'+L.sha(e)]]);return!!(+a||+b)}
async function eraseUser(e){const V=require('./video.js'),PE=require('./_pers.js'),u=J(await L.kv1('GET',uKey(e)),{}),h=L.sha(e),mine=(Array.isArray(u.orders)?u.orders:[]).filter(isO),ords=mine.map(o=>o.sid+'|'+o.id);
  if(await escOf(ords))throw fail('esc');
  const cr='c_'+L.sha('cr:'+e).slice(0,16);if(await owed(cr))throw fail('bal');if(await userBusy(mine))throw fail('cmd');
  await V.eraseCreator(cr);await PE.erase(e);
  /* messages privés du Marché, avec l'adresse de créateur ou de client */
  for(const id of[cr,'u_'+L.sha('u:'+e).slice(0,16)]){const cv=await L.kv1('ZRANGE','bf:dmi:'+id,'0','-1')||[],c=[];
    for(const x of cv){const o=String(x).split('~').find(y=>y!==id);c.push(['DEL','bf:dm:'+x,'bf:dmx:'+x]);if(o)c.push(['ZREM','bf:dmi:'+o,x],['HDEL','bf:dmu:'+o,x])}
    c.push(['DEL','bf:dmi:'+id,'bf:dmu:'+id,'bf:dmb:'+id],['HDEL','bf:dmn',id]);await chunk(c)}
  const c=[['DEL',uKey(e),'bf:mkpin:'+h,'bf:mkrst:'+h,'bf:mkrsto:'+h,'bf:mkc:'+h,'bf:rl:mktf:'+h]];if(ords.length)c.push(['HDEL','bf:opush',...ords]);if(e.startsWith('tel:'))c.push(['HDEL','bf:rstq',e.slice(4)]);
  await chunk(c);
  /* toutes les sessions ouvertes, sur tous les téléphones */
  await scan('bf:mks:',async ks=>{const v=await L.kv1('MGET',...ks)||[],d=ks.filter((k,i)=>v[i]===e);if(d.length)await L.kv1('DEL',...d)})}
/* ---------- boutique : toutes ses données, ses codes, ses photos, ses vidéos et ses livreurs ---------- */
async function eraseShop(r){const V=require('./video.js'),MD=require('./_media.js'),sid=r.id,ns=r.ns||'';if(!/^[\w-]{4,40}$/.test(sid))throw fail('shop');
  const E=hOf(await L.kv1('HGETALL','bf:esc'));if(Object.keys(E).some(k=>k.startsWith(sid+'|')&&HELD.has((J(E[k])||{}).st)))throw fail('esc');
  if(await owed(sid))throw fail('bal');if((await ordsOf(ns,sid)).some(live))throw fail('cmd');
  /* litige ouvert : la boutique reste joignable et ses preuves restent, jusqu'à la décision */
  const DP=hOf(await L.kv1('HGETALL','bf:disp'));if(Object.keys(DP).some(k=>k.startsWith(sid+'|')&&(J(DP[k])||{}).st==='ouvert'))throw fail('lit');
  const co=ns?Object.values(hOf(await L.kv1('HGETALL',ns+':cour'))).map(x=>J(x)).filter(isO):[],CW=require('./_cw.js');
  for(const x of co)if(!x.ind&&!x.x&&(await CW.bal(CW.widOf(x))).b>=1)throw fail('cwb');
  await L.kv1('HSET','bf:gone',sid,String(Date.now()));
  /* les codes ne marchent plus avant d'effacer : aucun appareil ne peut réécrire pendant la suppression */
  if(ns){const K=hOf(await L.kv1('HGETALL','bf:keys')),off=JSON.stringify({x:1,t:Date.now()}),c=Object.keys(K).filter(k=>(J(K[k])||{}).ns===ns).map(k=>['HSET','bf:keys',k,off]);if(r.sk)c.push(['HSET','bf:keys',L.sha('key:'+r.sk),off]);if(c.length)await chunk(c)}
  await V.eraseShopVideos(sid);
  const im=hOf(await L.kv1('HGETALL','bf:mkimg:'+sid)),urls=Object.values(im).filter(x=>MD.R2_REF.test(String(x))).map(x=>MD.keyOfUrl(String(x).slice(3))).filter(Boolean);if(urls.length&&MD.on())await MD.del(urls);
  if(ns){await require('./_ctl.js').phErase(ns);for(const x of co)await eraseCour(x);
    await scan(ns+':',async ks=>{await L.kv1('DEL',...ks)})}
  const c=[['DEL','bf:mkimg:'+sid,'bf:mkimgi:'+sid,'bf:kycd:'+sid,'bf:bal:'+sid,'bf:earn:'+sid,'bf:earnh:'+sid]];for(const H of['bf:mk:idx','bf:kyc','bf:spush','bf:vpos','bf:mkrt','bf:affp','bf:shops'])c.push(['HDEL',H,sid]);if(ns)c.push(['HDEL','bf:nsmap',ns]);
  await chunk(c)}
/* ---------- livreur d'une boutique ---------- */
async function eraseCour(x,strict){const CW=require('./_cw.js'),w=CW.widOf(x),b=(await CW.bal(w)).b,c=[];if(strict&&!x.ind&&b>=1)throw fail('bal');if(strict&&await courBusy(x))throw fail('cmd');if(!x.ind&&b<1)c.push(['HDEL','bf:cwi',w],['DEL','bf:cwh:'+w]);if(x.kh)c.push(['HDEL','bf:cour',x.kh]);if(x.ns)c.push(['HDEL',x.ns+':cour',x.cid]);for(const H of['bf:cpush','bf:cst','bf:cpos','bf:cseen'])c.push(['HDEL',H,x.cid]);c.push(['DEL','bf:cph:'+x.cid]);await L.pipe(c)}
const courAll=async()=>Object.values(hOf(await L.kv1('HGETALL','bf:cour'))).map(x=>J(x)).filter(x=>isO(x)&&!x.x&&x.cid);
/* ---------- demandes ---------- */
const all=async()=>Object.values(hOf(await L.kv1('HGETALL','bf:dreq'))).map(x=>J(x)).filter(isO).sort((a,b)=>b.t-a.t);
const put=q=>L.kv1('HSET','bf:dreq',q.id,JSON.stringify(q));
async function file(q){const old=(await all()).find(x=>x.st==='att'&&x.k===q.k&&x.app===q.app&&(q.sid?x.sid===q.sid:q.cid?x.cid===q.cid:q.e?x.e===q.e:!x.vf&&digits(x.tel)===digits(q.tel)));if(old)return old;
  const r={id:'D'+L.rnd(4).toUpperCase(),...q,t:Date.now(),st:'att'};await put(r);
  try{await PU.pushTo('super',{kind:'shop',title:q.k==='del'?'🗑️ Demande de suppression':'📄 Demande sur les données',body:'À traiter sous '+DAYS+' jours : Super admin › Données et légal.',url:'/pro#super',tag:'dreq',ttl:86400},'bf:spush')}catch(e){}
  return r}
async function api(a,b,req,res){const ip=String(req.headers['x-forwarded-for']||'').split(',')[0].trim()||'ip';
  if(a==='lg_info')return L.ok(res,{i:await info(),days:DAYS});
  /* suppression immédiate du compte client, avec son code secret (ou une session ouverte par e-mail) */
  if(a==='lg_del'){if(await L.limited('lgd:'+ip,20,3600))return L.err(res,429,'too_many');const tk=String(b.ses||'');if(!/^[0-9a-f]{48}$/.test(tk))return L.err(res,401,'session');const e=await L.kv1('GET','bf:mks:'+L.sha(tk));if(!e)return L.err(res,401,'session');
    if(e.startsWith('tel:')){const F='mktf:'+L.sha(e);if((+await L.kv1('GET','bf:rl:'+F)||0)>=8)return L.err(res,429,'locked');const r=J(await L.kv1('GET','bf:mkpin:'+L.sha(e)));
      if(!r||!L.same(r.h,L.pwHash(b.pin||'',r.s))){await L.limited(F,8,3600);return L.err(res,401,'pin')}}
    else if(b.sure!==1)return L.err(res,400,'sure');
    try{await eraseUser(e);return L.ok(res,{st:'ok'})}
    catch(x){if(x.code==='cmd')return L.err(res,409,'cmd');if(x.code!=='bal'&&x.code!=='esc')throw x;const q=await file({k:'del',app:'marche',tel:e.startsWith('tel:')?'+'+e.slice(4):'',mail:e.startsWith('tel:')?'':e,name:'',msg:'',vf:1,e});return L.ok(res,{st:'att',why:x.code,id:q.id,days:DAYS})}}
  /* boutique : voir ou annuler sa demande de suppression (code administrateur) */
  if(a==='lg_mine'||a==='lg_undo'){if(await L.limited('lgm:'+ip,30,3600))return L.err(res,429,'too_many');const ko=/^[A-Z2-9]{20}$/.test(String(b.key||''))?await L.keyOf(b.key):null;if(!ko||ko.r!=='a')return L.err(res,403,'key');
    const sid=await L.kv1('HGET','bf:nsmap',ko.ns),q=sid&&(await all()).find(x=>x.st==='att'&&x.k==='del'&&x.app==='pro'&&x.vf&&x.sid===sid);
    if(a==='lg_undo'&&q)await L.kv1('HDEL','bf:dreq',q.id);return L.ok(res,{q:a==='lg_mine'&&q?{id:q.id,t:q.t}:null,wait:WAIT})}
  /* demande : depuis une application (compte prouvé par son code) ou depuis la page /donnees (à vérifier) */
  if(a==='lg_ask'){const k=String(b.k||''),app=String(b.app||'');if(!KINDS.includes(k)||!APPS.includes(app))return L.err(res,400,'kind');if(await L.limited('lga:'+ip,8,3600)||await L.limited('lgall',300,86400))return L.err(res,429,'too_many');
    let q={k,app,tel:s(b.tel,30).replace(/[^\d+ ]/g,''),mail:s(b.mail,120),name:s(b.name,80),msg:s(b.msg,500)};
    if(app==='pro'&&b.key){const ko=/^[A-Z2-9]{20}$/.test(String(b.key))?await L.keyOf(b.key):null;if(!ko||ko.r!=='a')return L.err(res,403,'key');const sid=await L.kv1('HGET','bf:nsmap',ko.ns),r=sid&&await L.getShop(sid);if(!r)return L.err(res,404,'shop');q={...q,vf:1,sid,name:s(r.name,80),tel:q.tel||s(r.tel,30)}}
    else if(app==='go'&&b.c){const c=String(b.c).toUpperCase().replace(/[^A-Z0-9]/g,''),x=c.length===10?J(await L.kv1('HGET','bf:cour',L.sha('cour:'+c))):null;if(!x||x.x||!x.cid)return L.err(res,403,'key');q={...q,vf:1,cid:x.cid,name:s(x.name,80),tel:s(x.tel,30)}}
    else{const d=digits(q.tel);if(!(d.length>=8&&d.length<=15)&&!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(q.mail))return L.err(res,400,'tel');if(q.name.length<2)return L.err(res,400,'name');if(k!=='del'&&q.msg.length<5)return L.err(res,400,'msg')}
    const r=await file(q);return L.ok(res,{id:r.id,days:DAYS,wait:WAIT})}
  return L.err(res,400,'action')}
/* ---------- super administrateur ---------- */
/* ce qui correspond à la demande : le compte est montré avant toute suppression */
async function target(q){if(q.app==='marche'){let L0=[];if(q.vf&&q.e)L0=[q.e];else{const d=digits(q.tel),c=d?['tel:'+d,'tel:229'+d,...(d.startsWith('229')?['tel:'+d.slice(3)]:[])]:[];if(q.mail)c.push(q.mail.toLowerCase());L0=c}
    const out=[];for(const e of L0)if(await userExists(e)){const u=J(await L.kv1('GET',uKey(e)),{});out.push({x:e,l:(e.startsWith('tel:')?'+'+e.slice(4):e)+(u.name?' · '+s(u.name,60):'')})}return out}
  if(q.app==='pro'){if(q.vf){const r=await L.getShop(q.sid);return r?[{x:r.id,l:s(r.name,80)+' · '+s(r.tel,30)+' · '+s(r.city,40)}]:[]}
    const d=digits(q.tel).slice(-8);if(d.length<8)return[];const S=hOf(await L.kv1('HGETALL','bf:shops'));return Object.values(S).map(x=>J(x)).filter(x=>isO(x)&&(digits(x.tel).endsWith(d)||digits(x.login).endsWith(d))).map(x=>({x:x.id,l:s(x.name,80)+' · '+s(x.tel,30)+' · '+s(x.city,40)}))}
  const C=await courAll(),d=digits(q.tel).slice(-8),out=C.filter(x=>q.vf?x.cid===q.cid:d.length===8&&digits(x.tel).endsWith(d)).map(x=>({x:x.cid,l:'Livreur · '+s(x.name,60)+' · '+s(x.tel,30)}));
  if(d.length===8){const I=hOf(await L.kv1('HGETALL','bf:indep'));for(const h in I){const r=J(I[h]);if(isO(r)&&digits(r.tel).endsWith(d))out.push({x:h,l:'Annuaire · '+s(r.name,60)+' · '+s(r.tel,30)})}}return out}
async function admin(a,b,res){
  if(a==='sg_get'){const list=await all(),now=Date.now(),old=list.filter(x=>x.st!=='att'&&now-(x.rt||x.t)>KEEP*L.DAY).map(x=>x.id);if(old.length)await L.kv1('HDEL','bf:dreq',...old);return L.ok(res,{i:await info(),list:list.filter(x=>!old.includes(x.id)).slice(0,300).map(({e,...x})=>x),days:DAYS,wait:WAIT,now})}
  if(a==='sg_set'){const c=isO(b.i)?b.i:{},o=await info();for(const k in FIELDS)if(c[k]!=null)o[k]=s(c[k],FIELDS[k]);if(o.mail&&!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(o.mail))return L.err(res,400,'mail');await L.kv1('SET','bf:legal',JSON.stringify(o));return L.ok(res,{i:o})}
  const q=J(await L.kv1('HGET','bf:dreq',String(b.id||'')));if(!q)return L.err(res,404,'req');if(q.st!=='att')return L.err(res,409,'done');
  /* une demande traitée garde seulement la preuve qu'on y a répondu : ni nom, ni message, ni numéro complet */
  const close=async(st,note)=>{const d=digits(q.tel);await put({id:q.id,k:q.k,app:q.app,t:q.t,vf:q.vf||0,st,rt:Date.now(),note:s(note,160),tel:d?'…'+d.slice(-3):''});return L.ok(res,{ok:true})};
  if(a==='sg_find')return L.ok(res,{list:await target(q)});
  if(a==='sg_close'){const note=s(b.note,160);if(note.length<3)return L.err(res,400,'note');return close(b.ok?'ok':'no',note)}
  if(a==='sg_erase'){if(q.k!=='del')return L.err(res,400,'kind');if(!q.vf&&b.chk!==1)return L.err(res,400,'chk');const x=String(b.x||''),T=(await target(q)).find(y=>y.x===x);if(!T)return L.err(res,404,'target');
    if(q.app==='pro'&&q.vf&&Date.now()-q.t<WAIT*L.DAY)return L.err(res,409,'wait');
    try{if(q.app==='marche')await eraseUser(x);else if(q.app==='pro')await eraseShop(await L.getShop(x));
      else if(/^[0-9a-f]{64}$/.test(x)){const CW=require('./_cw.js'),w=CW.widOf({ind:x});if((await CW.bal(w)).b>=1)throw fail('bal');if(await rideBusy(x))throw fail('cmd');await L.pipe([['HDEL','bf:indep',x],['HDEL','bf:cwi',w],['DEL','bf:cwh:'+w]]);await require('./_ride.js').forget(x)}else{const c=(await courAll()).find(y=>y.cid===x);if(c)await eraseCour(c,true)}}
    catch(e){if(['bal','esc','cmd','cwb','lit'].includes(e.code))return L.err(res,409,e.code);throw e}
    /* un livreur peut avoir plusieurs fiches : la demande reste ouverte tant qu'il en reste */
    if(q.app==='go'&&(await target(q)).length)return L.ok(res,{ok:true,more:1});
    return close('ok','Compte et données supprimés')}
  return L.err(res,400,'action')}
const gone=async sid=>!!(await L.kv1('HEXISTS','bf:gone',sid));
module.exports={api,admin,gone,rideBusy,eraseUser,eraseShop};
