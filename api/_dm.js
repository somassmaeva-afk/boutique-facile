/* Boutique Facile · messages privés du Marché et abonnements payants aux chaînes (membres) · © 2026 MESMIN — Tous droits réservés
   Messages : entre comptes clients du Marché et créateurs. On écrit à une chaîne de créateur depuis sa page ; on répond depuis « Mes messages ».
     Chaque compte a une adresse de messagerie : son identifiant de créateur (c_…) s'il en a un, sinon u_<empreinte du compte>.
     bf:dm:<conv>      messages (liste, 300 au plus) {i, f, x, t, v?}      bf:dmx:<conv>  numéro du dernier message
     bf:dmi:<moi>      mes conversations (zset : date du dernier message)  bf:dmu:<moi>   messages non lus par conversation (hash)
     bf:dmn            noms affichés (hash adresse → nom)                  bf:dmb:<moi>   adresses que j'ai bloquées (set)
   Membres : le fan paie un mois d'abonnement à la chaîne avec FedaPay ; le créateur reçoit sa part, le fan a le badge ⭐ dans les commentaires et les messages.
     ÉTEINT par défaut (Super admin › Vidéos › Membres des chaînes).
     bf:vmp            prix mensuel choisi par chaque créateur (hash créateur → FCFA, 0 = pas d'abonnement)
     bf:vmem:<créa>    membres (hash adresse → date de fin)                bf:vmemn:<créa> nombre de mois payés (hash adresse → n) */
const L=require('./_lib.js');
const isO=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const s=(x,n)=>String(x==null?'':x).replace(/[\u0000-\u0009\u000b-\u001f]/g,' ').trim().slice(0,n);
const ID_RE=/^(c_[0-9a-f]{16}|u_[0-9a-f]{16})$/,VID_RE=/^v[0-9a-f]{12}$/;
const conv=(a,b)=>[a,b].sort().join('~');
const PMIN=200,PMAX=10000;
function fix(C,c){c=isO(c)?c:{};C.dm={on:true,...(isO(c.dm)?c.dm:{})};C.memb={on:false,pct:30,...(isO(c.memb)?c.memb:{})};return C}
function adminCfg(C,b){if(isO(b.dm)&&b.dm.on!=null)C.dm.on=!!b.dm.on;if(isO(b.memb)){const x=b.memb;if(x.on!=null)C.memb.on=!!x.on;if(x.pct!=null)C.memb.pct=Math.max(0,Math.min(90,Math.round(+x.pct)||0))}}
/* qui écrit : compte client connecté, avec son adresse de messagerie et son nom */
async function me(q,X){const e=await X.sesUser(q.ses);if(!e)return null;const cid=X.crIdOf(e),c=await X.getCr(cid);
  let u=null;try{u=JSON.parse(await L.kv1('GET','bf:mku:'+L.sha('mail:'+e))||'null')}catch(x){}
  const id=c&&!c.ban?cid:'u_'+L.sha('u:'+e).slice(0,16),name=c&&!c.ban?c.name:s(u&&u.name,40).split(/\s+/).slice(0,2).join(' ')||'Client';
  await L.kv1('HSET','bf:dmn',id,s(name,40));return{e,id,name,ban:!!(c&&c.ban)}}
async function names(ids){ids=ids.filter(x=>ID_RE.test(x));if(!ids.length)return{};const r=await L.kv1('HMGET','bf:dmn',...ids)||[],m={};ids.forEach((id,i)=>m[id]=r[i]||'Client');return m}
async function isMem(cr,id){const u=+(await L.kv1('HGET','bf:vmem:'+cr,id))||0;return u>Date.now()?u:0}
async function act(a,q,req,res,X){const C=await X.cfg();
  if(a==='mbinfo'){const cr=String(q.c||'');if(!/^c_[0-9a-f]{16}$/.test(cr))return L.err(res,400,'id');const p=+(await L.kv1('HGET','bf:vmp',cr))||0;const m=q.ses?await me(q,X):null;
    return L.ok(res,{on:C.memb.on&&p>0&&X.fpOk()?1:0,price:p,n:+(await L.kv1('HLEN','bf:vmem:'+cr))||0,...(m?{until:await isMem(cr,m.id)}:{})})}
  const m=await me(q,X);if(!m)return L.err(res,401,'session');
  if(a==='mbset'){if(req.method!=='POST')return L.err(res,405,'method');if(!/^c_/.test(m.id))return L.err(res,403,'key');if(!C.memb.on)return L.err(res,403,'off');
    const p=Math.round(+q.price||0);if(p&&(p<PMIN||p>PMAX))return L.err(res,400,'price');if(p)await L.kv1('HSET','bf:vmp',m.id,String(p));else await L.kv1('HDEL','bf:vmp',m.id);
    const a2=await L.kv1('HGETALL','bf:vmem:'+m.id)||[];let act0=0;for(let i=1;i<a2.length;i+=2)if(+a2[i]>Date.now())act0++;return L.ok(res,{price:p,members:act0,pct:+C.memb.pct||0})}
  if(a==='mbme'){if(!/^c_/.test(m.id))return L.ok(res,{on:0});const p=+(await L.kv1('HGET','bf:vmp',m.id))||0,a2=await L.kv1('HGETALL','bf:vmem:'+m.id)||[];let n=0;for(let i=1;i<a2.length;i+=2)if(+a2[i]>Date.now())n++;
    return L.ok(res,{on:C.memb.on&&X.fpOk()?1:0,price:p,members:n,pct:+C.memb.pct||0,min:PMIN,max:PMAX})}
  if(a==='mbjoin'){if(req.method!=='POST')return L.err(res,405,'method');const cr=String(q.c||'');if(!C.memb.on||!X.fpOk())return L.err(res,403,'off');if(!/^c_[0-9a-f]{16}$/.test(cr)||cr===m.id)return L.err(res,400,'id');
    const p=+(await L.kv1('HGET','bf:vmp',cr))||0,c=await X.getCr(cr);if(!(p>=PMIN)||!c||c.ban)return L.err(res,404,'off');if(await L.limited('mbj:'+m.id,10,3600))return L.err(res,429,'too_many');
    const months=Math.max(1,Math.min(12,Math.round(+q.months||1))),host=String(req.headers['x-forwarded-host']||req.headers.host||'').split(',')[0].trim();if(!/^[\w.-]+(:\d+)?$/.test(host))return L.err(res,400,'host');
    try{const j=await require('./_fedapay.js').startMemb({cr,to:c.name||'',u:m.id,from:m.name,months,amt:p*months,pct:100-(+C.memb.pct||0)},(/^localhost(:\d+)?$/.test(host)?'http':'https')+'://'+host);return L.ok(res,{url:j.url})}
    catch(e){return L.err(res,e.code==='amount'?400:502,e.code==='amount'?'amount':'fedapay')}}
  if(!C.dm.on)return L.err(res,403,'off');
  if(a==='dmlist'){const a2=await L.kv1('ZREVRANGE','bf:dmi:'+m.id,'0','49','WITHSCORES')||[],ids=[],T={};for(let i=0;i<a2.length;i+=2){const o=String(a2[i]).split('~').find(x=>x!==m.id)||m.id;ids.push(o);T[o]=+a2[i+1]}
    const N=await names(ids),U=await L.kv1('HGETALL','bf:dmu:'+m.id)||[],UN={};for(let i=0;i<U.length;i+=2)UN[U[i]]=+U[i+1]||0;
    return L.ok(res,{me:{id:m.id,name:m.name},list:ids.map(o=>({id:o,name:N[o],t:T[o],n:UN[conv(m.id,o)]||0})),unread:Object.values(UN).reduce((x,y)=>x+(y>0?y:0),0)})}
  const to=String(q.to||'');if(!ID_RE.test(to)||to===m.id)return L.err(res,400,'to');const cv=conv(m.id,to);
  if(a==='dmget'){const raw=await L.kv1('LRANGE','bf:dm:'+cv,'-100','-1')||[],out=[];for(const x of raw){try{out.push(JSON.parse(x))}catch(e){}}await L.kv1('HDEL','bf:dmu:'+m.id,cv);
    const N=await names([to]),bl=+(await L.kv1('SISMEMBER','bf:dmb:'+m.id,to)),mem=/^c_/.test(to)?await isMem(to,m.id):0,memo=/^c_/.test(m.id)?await isMem(m.id,to):0;
    return L.ok(res,{me:m.id,to:{id:to,name:N[to],...(/^c_/.test(to)?{cr:1}:{}),...(memo?{mem:1}:{})},list:out.map(x=>({...x,me:x.f===m.id?1:0})),bl:bl?1:0,...(mem?{until:mem}:{})})}
  if(a==='dmblock'){if(req.method!=='POST')return L.err(res,405,'method');const on=!(q.on===0||q.on==='0');await L.kv1(on?'SADD':'SREM','bf:dmb:'+m.id,to);if(on)await L.kv1('ZREM','bf:dmi:'+m.id,cv);return L.ok(res,{bl:on?1:0})}
  if(a==='dmsend'){if(req.method!=='POST')return L.err(res,405,'method');if(m.ban)return L.err(res,403,'ban');
    const x=s(q.x,500),v=VID_RE.test(String(q.v||''))?String(q.v):'';if(!x&&!v)return L.err(res,400,'empty');
    if(await L.limited('dm:'+m.id,60,3600))return L.err(res,429,'too_many');
    /* première prise de contact : seulement vers une chaîne de créateur, ou vers quelqu'un qui m'a déjà écrit */
    const known=+(await L.kv1('LLEN','bf:dm:'+cv))>0;if(!known&&!/^c_/.test(to))return L.err(res,403,'to');if(!known&&!(await X.getCr(to)))return L.err(res,404,'to');
    if(+(await L.kv1('SISMEMBER','bf:dmb:'+to,m.id)))return L.err(res,403,'blocked');
    const why=X.bad(x,C);if(why)return L.err(res,400,why);
    const i=+(await L.kv1('INCR','bf:dmx:'+cv)),now=Date.now(),msg={i,f:m.id,x,t:now,...(v?{v}:{}),...(/^c_/.test(to)&&await isMem(to,m.id)?{mb:1}:{})};
    await L.pipe([['RPUSH','bf:dm:'+cv,JSON.stringify(msg)],['LTRIM','bf:dm:'+cv,'-300','-1'],['ZADD','bf:dmi:'+m.id,String(now),cv],['ZADD','bf:dmi:'+to,String(now),cv],['HINCRBY','bf:dmu:'+to,cv,'1']]);
    return L.ok(res,{msg:{...msg,me:1}})}
  return L.err(res,400,'action')}
/* paiement confirmé par FedaPay (api/_fedapay.js) : le mois s'ajoute à un abonnement déjà en cours */
async function paid(rec){const K='bf:vmem:'+rec.cr,cur=+(await L.kv1('HGET',K,rec.u))||0,from=Math.max(Date.now(),cur);
  await L.pipe([['HSET',K,rec.u,String(from+rec.months*30*L.DAY)],['HINCRBY','bf:vmemn:'+rec.cr,rec.u,String(rec.months)]])}
module.exports={fix,adminCfg,act,paid,isMem,ID_RE};
