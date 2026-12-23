/* Boutique Facile · contacts : appels et messages entre toutes les personnes qui ont l'application · © 2026 MESMIN — Tous droits réservés
   Chacun (client, vendeur, livreur) se connecte avec son compte (numéro et code secret, le même que sur le Marché), vérifie son numéro,
   puis ajoute ses contacts par leur numéro ou par un lien d'invitation. On ne peut écrire et appeler qu'après l'accord de l'autre.
   Le numéro de téléphone n'est jamais montré à l'autre personne.
     bf:pe:<compte>    identifiant de la personne (tiré au hasard)    bf:pers:<pid>  fiche (hash) : e, nm, tl, ok (vérifié le), c (code), fd, rs, ban, t
     bf:ptel:<numéro>  numéro vérifié → personne                      bf:pcode:<c>   code d'invitation → personne
     bf:pct:<pid>      ses contacts (hash) : autre → {st, t, p}       bf:prq:<pid>   demandes reçues en attente (zset)
     bf:pver:<pid>     code de vérification en cours                  bf:prep:<pid>  qui l'a signalé (set)   bf:pbans  personnes suspendues · bf:pall  personnes inscrites
   États d'un contact, vus de mon côté : ok · in (demande reçue) · out (demande envoyée) · no (refusée) · bl (bloqué, p = état d'avant)
   Les deux côtés doivent être « ok » pour se parler. Une personne bloquée ou refusée n'en est pas prévenue.
   Réglages (bf:money, msg) : pers (ouvrir les contacts, éteint par défaut) · pv (numéro vérifié obligatoire) */
const L=require('./_lib.js'),PU=require('./_push.js'),WA=require('./_wa.js');
const isO=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const s=(x,n)=>String(x==null?'':x).replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim().slice(0,n);
const J=(x,d)=>{try{const v=JSON.parse(x);return v==null?d:v}catch(e){return d}};
const hOf=a=>{const o={};for(let i=0;i<(a||[]).length;i+=2)o[a[i]]=a[i+1];return o};
const PID=/^p[0-9a-f]{20}$/,CODE=/^[A-HJ-NP-Z2-9]{8}$/,ABC='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const SES_S=180*86400,MAXC=300;
const cfg=()=>({pers:false,pv:true,...(isO(L.moneyNow().msg)?L.moneyNow().msg:{})});
/* ---------- numéros : une seule écriture par numéro, avec l'indicatif du pays ---------- */
/* indicatifs du monde entier : aucun n'est le début d'un autre */
const CC='1 7 20 27 30 31 32 33 34 36 39 40 41 43 44 45 46 47 48 49 51 52 53 54 55 56 57 58 60 61 62 63 64 65 66 81 82 84 86 90 91 92 93 94 95 98 211 212 213 216 218 220 221 222 223 224 225 226 227 228 229 230 231 232 233 234 235 236 237 238 239 240 241 242 243 244 245 248 249 250 251 252 253 254 255 256 257 258 260 261 262 263 264 265 266 267 268 269 291 297 298 299 350 351 352 353 354 355 356 357 358 359 370 371 372 373 374 375 376 377 378 380 381 382 383 385 386 387 389 420 421 423 501 502 503 504 505 506 507 508 509 590 591 592 593 594 595 596 597 598 599 670 673 675 676 677 678 679 681 685 687 689 852 853 855 856 880 886 960 961 962 963 964 965 966 967 968 970 971 972 973 974 975 976 977 992 993 994 995 996 998'.split(' ');
/* pays où le 0 du début disparaît après l'indicatif */
const TRUNK=new Set('20 27 31 32 33 40 41 43 44 46 49 51 54 55 57 58 60 61 62 63 64 66 81 82 84 86 90 91 92 93 94 95 98 211 212 213 218 231 232 233 234 241 243 249 250 251 252 254 255 256 260 261 262 263 264 265 291 353 355 358 359 370 373 374 380 381 382 383 385 386 387 389 421 590 591 593 594 595 596 598 855 856 880 886 961 962 963 964 966 967 970 971 972 976 977 994 995 996'.split(' '));
/* chiffres complets : indicatif puis numéro ; Bénin : anciens numéros à 8 chiffres passés à 10 (01) */
function full(t){let d=String(t||'').replace(/\D/g,'').replace(/^00/,'');const c=CC.find(x=>d.startsWith(x));if(!c)return null;let r=d.slice(c.length);if(c==='229'&&r.length===8)r='01'+r;if(c==='229'&&!/^01\d{8}$/.test(r))return null;if(c==='1'){r=r.replace(/^1/,'');if(r.length!==10)return null}if(c==='7'&&r.length===11)r=r.replace(/^8/,'');if(c==='36')r=r.replace(/^06/,'');if(TRUNK.has(c))r=r.replace(/^0/,'');if(r.length<6||r.length>12)return null;return c+r}
/* clé de recherche : avec ou sans le 0 du début, c'est le même numéro */
const telK=f=>{const c=CC.find(x=>f.startsWith(x));return'bf:ptel:'+L.sha('ptel:'+c+f.slice(c.length).replace(/^0/,''))};
const sameTel=(a,b)=>{const x=String(a||'').replace(/\D/g,''),y=String(b||'').replace(/\D/g,'');return x.length>=8&&y.length>=8&&x.slice(-8)===y.slice(-8)};
/* un nom qui se fait passer pour l'équipe est refusé */
const nameKo=n=>/boutique\s*facile|assistance|support|service\s*client|super\s*admin|administrat/i.test(n.normalize('NFD').replace(/[\u0300-\u036f]/g,''));
/* ---------- qui est-ce ? ---------- */
const cardOf=async pid=>{const h=hOf(await L.kv1('HGETALL','bf:pers:'+pid));return h.e?h:null};
const usable=P=>!!(P&&!P.ban&&P.nm&&(P.ok||!cfg().pv));
/* session du compte → personne ; une session ouverte avant un changement de code secret ne donne plus accès aux contacts */
async function ofSes(tk){if(!/^[0-9a-f]{48}$/.test(String(tk||'')))return null;const k='bf:mks:'+L.sha(tk),[e,ttl]=await L.pipe([['GET',k],['TTL',k]]);if(!e)return null;
  const pid=await L.kv1('GET','bf:pe:'+L.sha(e));if(!pid)return{e};const P=await cardOf(pid);if(!P)return{e};
  if(+P.rs&&Date.now()-(SES_S-(+ttl||0))*1000<+P.rs-10000)return{e,old:1};return{e,pid,P,on:usable(P)}}
/* ---------- relations ---------- */
const cvOf=(a,b)=>'pers|'+[a,b].sort().join('-')+'|pp';
const rel=async(a,b)=>{const[x,y]=await L.pipe([['HGET','bf:pct:'+a,b],['HGET','bf:pct:'+b,a]]);return[J(x,null),J(y,null)]};
const put=(a,b,o)=>['HSET','bf:pct:'+a,b,JSON.stringify({t:Date.now(),...o})];
const alert=async(pid,m)=>{try{return await PU.pushTo(pid,{ttl:86400,kind:'msg',...m},'bf:mpush')}catch(e){return 0}};
const url=h=>({url:'/marche'+h,urls:{m:'/marche'+h,p:'/pro'+h,l:'/livreur'+h}});
/* conversation entre deux personnes, pour api/_msg.js : les noms, et si elles peuvent se parler maintenant */
async function pair(a,b){const[[m,t],A,B]=await Promise.all([rel(a,b),cardOf(a),cardOf(b)]);if(!A||!B)return null;
  return{na:s(A.nm,40),nb:s(B.nm,40),bl:!!(m&&m.st==='bl'),ok:!!(m&&t&&m.st==='ok'&&t.st==='ok'&&usable(A)&&usable(B))}}
async function block(me,to,on){const[m]=await rel(me,to);if(on){if(m&&m.st==='bl')return;await L.pipe([put(me,to,{st:'bl',p:m?m.st:''}),['ZREM','bf:prq:'+me,to]])}
  else if(m&&m.st==='bl')await L.pipe([m.p==='ok'?put(me,to,{st:'ok'}):['HDEL','bf:pct:'+me,to]])}
/* tout effacer pour une personne (compte fermé, ou numéro repris par son vrai propriétaire) */
async function wipe(pid,P){const c=[['DEL','bf:pct:'+pid,'bf:prq:'+pid,'bf:pver:'+pid,'bf:msgi:p:'+pid,'bf:msgu:p:'+pid,'bf:pers:'+pid,'bf:mtwh:p:'+pid,'bf:mtwt:p:'+pid],['HDEL','bf:mtw','p:'+pid],['DEL','bf:pe:'+L.sha(P.e)],['HDEL','bf:mpush',pid],['SREM','bf:pall',pid]];if(P.c)c.push(['DEL','bf:pcode:'+P.c]);
  if(P.tl){const k=telK(P.tl);if(await L.kv1('GET',k)===pid)c.push(['DEL',k])}await L.pipe(c)}
/* code secret changé avec un code envoyé au numéro : les anciennes sessions perdent les contacts ; si le numéro n'était pas vérifié, on repart de zéro */
async function reset(e){const pid=await L.kv1('GET','bf:pe:'+L.sha(e));if(!pid)return;const P=await cardOf(pid);if(!P)return;
  if(P.ban||(P.ok&&sameTel(P.tl,e)))await L.pipe([['HSET','bf:pers:'+pid,'rs',String(Date.now())],['HDEL','bf:mpush',pid]]);else await wipe(pid,P)}
/* compte supprimé : la fiche, les contacts et les messages entre contacts disparaissent, des deux côtés */
async function erase(e){const pid=await L.kv1('GET','bf:pe:'+L.sha(e));if(!pid)return;const P=await cardOf(pid);if(!P)return;const ids=Object.keys(hOf(await L.kv1('HGETALL','bf:pct:'+pid))),c=[],rep=ids.length?await L.kv1('HMGET','bf:msgrep',...ids.map(o=>cvOf(pid,o)))||[]:[];
  /* conversation signalée : gardée comme preuve jusqu'à la décision, puis effacée (ms_done dans api/_msg.js) */
  for(const[i,o]of ids.entries()){const cv=cvOf(pid,o);c.push(['HDEL','bf:pct:'+o,pid],['ZREM','bf:prq:'+o,pid],...(rep[i]?[['HSET','bf:msgm:'+cv,'del','1'],['EXPIRE','bf:msgm:'+cv,'2592000','NX']]:[['DEL','bf:msg:'+cv,'bf:msgm:'+cv,'bf:msgx:'+cv]]),['ZREM','bf:msgi:p:'+o,cv],['HDEL','bf:msgu:p:'+o,cv])}
  for(let i=0;i<c.length;i+=100)await L.pipe(c.slice(i,i+100));
  /* une personne suspendue le reste : son numéro garde sa fiche, sans rien d'autre */
  if(P.ban)await L.pipe([['DEL','bf:pct:'+pid,'bf:prq:'+pid],['HDEL','bf:mpush',pid]]);else await wipe(pid,P)}
/* déconnexion : ce téléphone ne reçoit plus les messages ni les appels de cette personne */
async function out(tk,ep){const x=await ofSes(tk);if(!x||!x.pid)return;if(ep)await PU.delSub(x.pid,String(ep),'bf:mpush');else await L.kv1('HDEL','bf:mpush',x.pid)}
/* ---------- vérification du numéro ---------- */
async function sendCode(pid,tl){if(await L.limited('pv:'+pid,5,86400)||await L.limited('pvt:'+L.sha(tl),5,86400))return null;
  const code=String(L.crypto.randomInt(100000,1000000));let via=WA.on()?'auto':'admin';
  if(via==='auto'){try{await WA.code(tl,code)}catch(e){console.error('wa',e&&e.message);via='admin'}}
  await L.kv1('SET','bf:pver:'+pid,JSON.stringify({h:L.sha('pver:'+code),n:0,tl,via,t:Date.now()}),'EX',via==='auto'?'900':'86400');
  /* sans WhatsApp automatique : la demande arrive chez le super administrateur, qui envoie le code à la main */
  if(via==='admin')await L.kv1('HSET','bf:rstq','v'+tl,JSON.stringify({tel:'+'+tl,dg:'v'+tl,code,v:1,t:Date.now(),...(WA.on()?{err:1}:{})}));
  return via}
async function newCode(pid){for(let i=0;i<6;i++){let c='';for(let j=0;j<8;j++)c+=ABC[L.crypto.randomInt(0,ABC.length)];if(await L.kv1('SET','bf:pcode:'+c,pid,'NX'))return c}throw new Error('code')}
/* mes informations, mes contacts et mes demandes */
async function state(x){const C=cfg(),b={pv:C.pv?1:0};if(!x.P)return{st:'new',...b,tel:/^tel:/.test(x.e)?x.e.slice(4):''};const P=x.P;if(P.ban)return{st:'ban',...b};
  const me={nm:P.nm,tl:P.tl||'',vf:P.ok?1:0,c:P.c,fd:P.fd==='0'?0:1};
  if(!usable(P)){const v=J(await L.kv1('GET','bf:pver:'+x.pid),null);return{st:'ver',...b,me,wait:v?v.via:'',tel:v?v.tl:P.tl||''}}
  const R=hOf(await L.kv1('HGETALL','bf:pct:'+x.pid)),ids=Object.keys(R).slice(0,MAXC+100),N=ids.length?await L.pipe(ids.map(i=>['HMGET','bf:pers:'+i,'nm','ok','ban'])):[],list=[];
  ids.forEach((id,i)=>{const r=J(R[id],null),n=N[i]||[];if(!r||r.st==='no'||!n[0]||(n[2]&&r.st!=='bl'))return;list.push({id,n:n[0],vf:n[1]?1:0,st:r.st,t:r.t,cv:cvOf(x.pid,id)})});
  return{st:'on',...b,me,list:list.sort((p,q)=>p.n.localeCompare(q.n,'fr'))}}
async function act(a,b,req,res){const C=cfg();
  /* créer son compte et vérifier son numéro sert aussi aux réunions vidéo : permis même quand les contacts sont éteints */
  if((!C.pers||C.on===false)&&!(['mp_me','mp_on','mp_code'].includes(a)&&require('./_meet.js').pers(b)))return L.err(res,403,'off');
  const x=await ofSes(b.ps);if(!x)return L.err(res,401,'ses');if(x.old)return L.err(res,401,'ses');const P=x.P,pid=x.pid,ip=String(req.headers['x-forwarded-for']||'').split(',')[0].trim()||'ip';
  if(a==='mp_me')return L.ok(res,await state(x));
  if(P&&P.ban)return L.err(res,403,'ban');
  /* activer : nom affiché et numéro à vérifier */
  if(a==='mp_on'){const nm=s(b.nm,40),tl=full(b.tel);if(nm.length<2)return L.err(res,400,'name');if(nameKo(nm))return L.err(res,400,'nameko');if(!tl)return L.err(res,400,'tel');if(await L.limited('pon:'+ip,20,86400))return L.err(res,429,'too_many');
    const cur=await L.kv1('GET',telK(tl)),O=cur&&cur!==pid?await cardOf(cur):null;if(O&&O.ban)return L.err(res,403,'ban');
    let id=pid;if(!id){id='p'+L.rnd(10);if(!(await L.kv1('SET','bf:pe:'+L.sha(x.e),id,'NX')))id=await L.kv1('GET','bf:pe:'+L.sha(x.e))}
    const same=P&&P.ok&&P.tl===tl,c=P&&P.c||await newCode(id);
    /* un nouveau numéro n'efface l'ancien qu'une fois vérifié */
    await L.kv1('HSET','bf:pers:'+id,'e',x.e,'nm',nm,'c',c,'t',P&&P.t||String(Date.now()),...(P&&P.ok?[]:['tl',tl]));
    let via='';if(!same){if(C.pv||(P&&P.ok)){via=await sendCode(id,tl);if(!via)return L.err(res,429,'too_many')}else await L.pipe([['SET',telK(tl),id,'NX'],['SADD','bf:pall',id]])}
    return L.ok(res,{...await state({...x,pid:id,P:await cardOf(id)}),...(via?{via,tel:tl}:{})})}
  if(!P)return L.err(res,409,'new');
  if(a==='mp_code'){const K='bf:pver:'+pid,v=J(await L.kv1('GET',K),null);if(!v)return L.err(res,410,'expired');if(await L.limited('pvn:'+pid+':'+v.t,5,86400)){await L.kv1('DEL',K);return L.err(res,410,'expired')}
    if(!L.same(v.h,L.sha('pver:'+String(b.code||'').replace(/\D/g,''))))return L.err(res,401,'code');
    /* le numéro appartient à celui qui vient de recevoir le code : une autre fiche qui l'utilisait le perd */
    const k=telK(v.tl),o=await L.kv1('GET',k),c=[['SET',k,pid],['HSET','bf:pers:'+pid,'tl',v.tl,'ok',String(Date.now())],['DEL',K],['HDEL','bf:rstq','v'+v.tl],['SADD','bf:pall',pid]];
    if(o&&o!==pid){const O=await cardOf(o);if(O&&O.ban)return L.err(res,403,'ban');if(O)c.push(['HSET','bf:pers:'+o,'tl','','ok',''])}
    if(P.tl&&telK(P.tl)!==k&&await L.kv1('GET',telK(P.tl))===pid)c.push(['DEL',telK(P.tl)]);
    await L.pipe(c);return L.ok(res,await state({...x,P:await cardOf(pid),on:true}))}
  if(a==='mp_off'){await wipe(pid,P);return L.ok(res,{st:'new'})}
  if(!x.on)return L.err(res,403,'ver');
  if(a==='mp_set'){const c=[];if(b.nm!=null){const nm=s(b.nm,40);if(nm.length<2)return L.err(res,400,'name');if(nameKo(nm))return L.err(res,400,'nameko');if(await L.limited('pnm:'+pid,5,86400))return L.err(res,429,'too_many');c.push('nm',nm)}if(b.fd!=null)c.push('fd',b.fd?'1':'0');if(c.length)await L.kv1('HSET','bf:pers:'+pid,...c);return L.ok(res,await state({...x,P:await cardOf(pid)}))}
  /* trouver quelqu'un : par son numéro exact ou par son code d'invitation. Jamais de liste ni de recherche par nom */
  if(a==='mp_find'){if(await L.limited('pf:'+pid,40,86400)||await L.limited('pfi:'+ip,150,86400))return L.err(res,429,'too_many');let id='',byTel=0;
    if(b.c){const c=String(b.c).toUpperCase();id=CODE.test(c)?await L.kv1('GET','bf:pcode:'+c):''}else{const f=full(b.tel);if(!f)return L.err(res,400,'tel');byTel=1;id=await L.kv1('GET',telK(f))}
    if(id===pid)return L.err(res,400,'self');const Q=id?await cardOf(id):null;if(!usable(Q)||(byTel&&Q.fd==='0'))return L.err(res,404,'none');
    const[m]=await rel(pid,id);return L.ok(res,{id,n:Q.nm,vf:Q.ok?1:0,st:m&&m.st!=='no'?m.st:'',cv:cvOf(pid,id)})}
  const to=String(b.id||'');if(!PID.test(to)||to===pid)return L.err(res,400,'id');const Q=await cardOf(to);if(!Q)return L.err(res,404,'none');const[m,t]=await rel(pid,to),done=async(o={})=>L.ok(res,{...await state(x),...o});
  const both=async()=>{await L.pipe([put(pid,to,{st:'ok'}),put(to,pid,{st:'ok'}),['ZREM','bf:prq:'+pid,to],['ZREM','bf:prq:'+to,pid]])};
  if(a==='mp_add'){if(!usable(Q))return L.err(res,404,'none');if(m&&m.st==='bl')return L.err(res,403,'bl');if(m&&m.st==='ok'&&t&&t.st==='ok')return done({r:'ok'});
    if(+(await L.kv1('HLEN','bf:pct:'+pid))>=MAXC)return L.err(res,403,'full');
    if((m&&m.st==='in'&&t&&t.st==='out')||(t&&t.st==='ok')){await both();await alert(to,{title:'👋 '+P.nm,body:'Vous êtes maintenant en contact : écrivez ou appelez.',tag:'pc-'+pid.slice(1,17),cv:cvOf(pid,to),...url('#bfm='+encodeURIComponent(cvOf(pid,to)))});return done({r:'ok'})}
    if(m&&m.st==='out'&&t&&t.st==='in')return done({r:'out'});if(await L.limited('pa:'+pid,20,86400))return L.err(res,429,'too_many');
    /* bloqué, ou refusé il y a moins de 30 jours : l'autre n'est pas dérangé, et on ne le dit pas */
    if(t&&(t.st==='bl'||(t.st==='no'&&Date.now()-t.t<30*L.DAY))){await L.pipe([put(pid,to,{st:'out'})]);return done({r:'out'})}
    await L.pipe([put(pid,to,{st:'out'}),put(to,pid,{st:'in'}),['ZADD','bf:prq:'+to,String(Date.now()),pid]]);
    await alert(to,{title:'👋 '+P.nm+' veut vous ajouter',body:'Acceptez pour pouvoir vous écrire et vous appeler.',tag:'pr-'+pid.slice(1,17),...url('#bfp=1')});return done({r:'out'})}
  if(a==='mp_ans'){if(!m||m.st!=='in')return done();if(!b.ok){await L.pipe([put(pid,to,{st:'no'}),['ZREM','bf:prq:'+pid,to]]);return done()}
    if(!t||t.st!=='out'){await L.pipe([['HDEL','bf:pct:'+pid,to],['ZREM','bf:prq:'+pid,to]]);return L.err(res,404,'none')}
    await both();await alert(to,{title:'✅ '+P.nm+' a accepté',body:'Vous pouvez maintenant vous écrire et vous appeler.',tag:'pc-'+pid.slice(1,17),cv:cvOf(pid,to),...url('#bfm='+encodeURIComponent(cvOf(pid,to)))});return done({r:'ok'})}
  if(a==='mp_del'){if(m&&m.st!=='bl')await L.pipe([['HDEL','bf:pct:'+pid,to],['ZREM','bf:prq:'+pid,to],...(t&&t.st==='in'?[['HDEL','bf:pct:'+to,pid],['ZREM','bf:prq:'+to,pid]]:[])]);return done()}
  if(a==='mp_block'){await block(pid,to,!!b.on);return done()}
  if(a==='mp_rep'){const why=s(b.why,200);if(why.length<3)return L.err(res,400,'why');if(!m&&!t)return L.err(res,404,'none');if(await L.limited('msr:p:'+pid,10,86400))return L.err(res,429,'too_many');
    await report(pid,to,P,Q,why);if(b.bl)await block(pid,to,true);return done()}
  return L.err(res,400,'action')}
const report=async(me,to,P,Q,why)=>{const[,n]=await L.pipe([['SADD','bf:prep:'+to,me],['SCARD','bf:prep:'+to]]),c=+n||1,cv=cvOf(me,to);
  await L.kv1('HSET','bf:msgrep',cv,JSON.stringify({cv,t:Date.now(),why,by:'p',n:P.nm,peer:Q.nm,pr:'p',no:'',shop:'Entre contacts',pid:to,c}));await require('./_msg.js').keepConv(cv).catch(()=>{})};
/* super administrateur : suspendre une personne signalée, ou lever la suspension */
async function ban(pid,on){if(!PID.test(pid)||!(await cardOf(pid)))return false;await L.pipe(on?[['HSET','bf:pers:'+pid,'ban',String(Date.now())],['SADD','bf:pbans',pid],['HDEL','bf:mpush',pid]]:[['HDEL','bf:pers:'+pid,'ban'],['SREM','bf:pbans',pid]]);return true}
async function bans(){const ids=await L.kv1('SMEMBERS','bf:pbans')||[];if(!ids.length)return[];const r=await L.pipe(ids.slice(0,100).map(i=>['HMGET','bf:pers:'+i,'nm','ban','tl']));return ids.slice(0,100).map((id,i)=>({id,n:r[i][0]||'',t:+r[i][1]||0,tl:r[i][2]||''}))}
module.exports={nameKo,act,ofSes,pair,block,report,cardOf,reset,erase,out,ban,bans,cvOf,url,PID};
