/* Boutique Facile · paiement protégé des commandes avec expédition, et protection contre les arnaques · © 2026 MESMIN — Tous droits réservés
   Le client paie en ligne avec FedaPay. L'argent reste chez Boutique Facile ; la boutique est payée après la réception du colis :
   - le client touche « J'ai reçu mon colis », ou
   - 15 jours (réglable) après la remise au transporteur, sans problème signalé par le client.
   Si la boutique refuse la commande, ou si un problème est signalé, le super administrateur décide : verser à la boutique ou rembourser le client.
   L'argent est envoyé à la main par le super administrateur (Mobile Money), comme les gains des créateurs ; la référence est gardée.
   bf:esc (hash) « boutique|commande » → {sid, oid, no, amt, tx, ref, st, t, pt (payé), at (remis au transporteur), rt, how, why, vref, lit, shop, stel, cli,
             tkh (empreinte du code secret du client, notée au paiement), seen (date où le serveur a vu l'envoi pour la première fois)}
   Les commandes sont modifiables par la boutique : pour l'argent, seuls bf:esc et bf:disp font foi.
   st : att (paiement lancé) · held (payé, argent gardé) · rel (à verser à la boutique) · paid (versé à la boutique) · back (à rembourser) · refd (remboursé)
   bf:vf (hash) : comptes vérifiés par le super administrateur (boutique ou créateur) → {t, n (note)} */
const L=require('./_lib.js');
const isO=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const s=(x,n)=>String(x==null?'':x).replace(/[\u0000-\u001f<>]/g,' ').trim().slice(0,n);
const K=(sid,oid)=>sid+'|'+oid;
const ID_RE=/^[\w-]{4,40}$/,TK_RE=/^[0-9a-f]{16,40}$/;
const cfg=()=>({on:false,days:15,...((L.moneyNow()||{}).esc||{})});
const hold=()=>Math.max(3,Math.min(60,Math.round(+cfg().days||15)));
/* allumé par le super administrateur (avec la clé FedaPay dans Vercel), ou essai automatique sur la version d'essai avec une clé de test */
const on=country=>!!String(process.env.FEDAPAY_SECRET_KEY||'').trim()&&(!!cfg().on||L.fpTry())&&(country===undefined||!!require('./_trust.js').provOf(country));
async function get(k){try{const v=JSON.parse(await L.kv1('HGET','bf:esc',k)||'null');return isO(v)?v:null}catch(e){return null}}
const put=e=>L.kv1('HSET','bf:esc',K(e.sid,e.oid),JSON.stringify(e));
const ipOf=req=>String(req.headers['x-forwarded-for']||'').split(',')[0].trim()||'ip';
const toShop=(sid,m)=>require('./_alerts.js').toShop(sid,m).catch(()=>0);
const fmt=n=>Math.round(+n||0).toLocaleString('fr-FR').replace(/ | /g,' ')+' FCFA';
/* copie dans la commande, pour l'affichage dans Pro et dans le suivi du client : jamais lue pour décider */
async function mirror(e,extra){const r=await L.getShop(e.sid);if(!r||!r.ns)return null;let got=null;
  await L.update(r.ns+':d',r.ns+':r',e.sid+'_orders',raw=>{let O;try{O=JSON.parse(raw||'null')}catch(x){O=null}const o=O&&Array.isArray(O.list)&&O.list.find(x=>isO(x)&&x.id===e.oid);if(!o)return;
    o.esc={st:e.st,amt:e.amt,...(e.pt?{pt:e.pt}:{}),...(e.rt?{rt:e.rt}:{}),d:hold()};if(extra)extra(o);got={...o};return JSON.stringify(O)});return got}
const step=(o,st,by,n)=>{o.h=[...(Array.isArray(o.h)?o.h:[]),{st,t:Date.now(),by,...(n?{n:s(n,160)}:{})}].slice(-40)};
async function orderOf(sid,oid){const r=await L.getShop(sid);if(!r||!r.ns)return{r:null,o:null};let O=null;try{O=JSON.parse(await L.kv1('HGET',r.ns+':d',sid+'_orders')||'null')}catch(e){}
  return{r,o:O&&Array.isArray(O.list)?O.list.find(x=>isO(x)&&x.id===oid)||null:null}}

/* ---------- client : payer en ligne une commande avec expédition ---------- */
async function start(q,req,res,X){if(req.method!=='POST')return L.err(res,405,'method');if(!on())return L.err(res,403,'off');
  if(await L.limited('epay:'+ipOf(req),20,3600))return L.err(res,429,'too_many');
  const sid=String(q.id||''),oid=String(q.o||''),tk=String(q.tk||'');if(!ID_RE.test(sid)||!ID_RE.test(oid)||!TK_RE.test(tk))return L.err(res,400,'bad');
  const d=await X.shopData(sid);if(!d)return L.err(res,404,'shop');const o=(d.O.list||[]).find(x=>isO(x)&&x.id===oid);
  if(!o||!L.same(o.tkh||'',L.sha(tk)))return L.err(res,404,'order');if(o.mode!=='expe')return L.err(res,400,'mode');
  if(String(d.T.shop.cur||'XOF').toUpperCase()!=='XOF')return L.err(res,400,'cur');if(!on(d.T.shop.country||''))return L.err(res,400,'prov');
  if(await require('./_trust.js').blHit([o.client&&o.client.tel]))return L.err(res,403,'bl');
  if(!['nouvelle','acceptee','prete'].includes(o.st))return L.err(res,409,'state');if(o.ship&&o.ship.paid)return L.err(res,409,'paid');
  const cur=await get(K(sid,oid));if(cur&&cur.st!=='att')return L.err(res,409,'paid');
  const amt=Math.round(+o.total||0);if(amt<100)return L.err(res,400,'amount');
  const host=String(req.headers['x-forwarded-host']||req.headers.host||'').split(',')[0].trim();if(!/^[\w.-]+(:\d+)?$/.test(host))return L.err(res,400,'host');
  const origin=(/^localhost(:\d+)?$/.test(host)?'http':'https')+'://'+host;
  const sh=s(d.T.shop.name||d.r.name,80);let j;
  try{j=await require('./_fedapay.js').startOrder({sid,oid,no:s(o.no,20),amt,shop:sh},origin)}catch(e){return L.err(res,502,'fedapay')}
  await put({sid,oid,no:s(o.no,20),amt,tkh:o.tkh,tx:j.tx,st:'att',t:Date.now(),shop:sh,stel:s(d.r.tel||'',40),cli:{name:s(o.client&&o.client.name,60),tel:s(o.client&&o.client.tel,30)}});
  return L.ok(res,{url:j.url})}
/* FedaPay a confirmé le paiement (appelé une seule fois par api/_fedapay.js) */
async function paid(rec,tx){const k=K(rec.sid,rec.oid),now=Date.now();const e=await get(k)||{sid:rec.sid,oid:rec.oid,no:s(rec.no,20),amt:rec.amt,t:rec.t,shop:'',stel:'',cli:{}};
  e.st='held';e.pt=now;e.tx=String(rec.tx);e.ref=s((tx&&tx.reference)||rec.ref,60);await put(e);
  const o=await mirror(e,o=>{o.ship={...(isO(o.ship)?o.ship:{}),paid:now,ol:1};step(o,'paye','Paiement en ligne (FedaPay)',e.ref?'réf. '+e.ref:'')});
  if(o&&o.st==='refusee'){e.st='back';e.why='Commande déjà refusée par la boutique';await put(e);await mirror(e)}
  await toShop(rec.sid,{title:'💳 Commande '+e.no+' payée en ligne',body:'Le client a payé '+fmt(e.amt)+'. Boutique Facile garde l’argent et vous le verse après la réception du colis. Préparez l’envoi.',tag:'e-'+rec.oid})}
/* client : « J'ai reçu mon colis » → l'argent est libéré pour la boutique */
async function recv(q,req,res){if(req.method!=='POST')return L.err(res,405,'method');if(await L.limited('erecv:'+ipOf(req),30,3600))return L.err(res,429,'too_many');
  const sid=String(q.id||''),oid=String(q.o||''),tk=String(q.tk||'');if(!ID_RE.test(sid)||!ID_RE.test(oid)||!TK_RE.test(tk))return L.err(res,400,'bad');
  const{o}=await orderOf(sid,oid),e=await get(K(sid,oid));if(!o||!L.same((e&&e.tkh)||o.tkh||'',L.sha(tk)))return L.err(res,404,'order');
  if(!e||e.st!=='held')return L.err(res,409,'state');if(!SHIPPED.includes(o.st))return L.err(res,409,'state');
  e.st='rel';e.rt=Date.now();e.how='client';await put(e);await mirror(e,x=>step(x,'recu','client','Colis reçu : argent libéré pour la boutique'));
  await toShop(sid,{title:'✅ Colis '+e.no+' reçu par le client',body:'Votre argent ('+fmt(e.amt)+') est libéré : Boutique Facile vous l’envoie par Mobile Money.',tag:'e-'+oid});
  return L.ok(res,{esc:{st:e.st,amt:e.amt,rt:e.rt}})}
/* état de l'argent pour le suivi du client (ajouté aux commandes renvoyées par « track ») */
async function decorate(sid,out,country){const ex=out.filter(o=>o&&o.mode==='expe'&&o.id),T=require('./_trust.js'),must=T.cfg().must;
  if(on(country||''))out.forEach(o=>{if(o&&o.mode==='expe'){o.epay=1;if(must){o.emust=1;if(o.ship)o.ship.pay=''}}});
  if(T.cfg().pnum){const pn=await T.payNum(sid);out.forEach(o=>{if(o&&!o.emust)o.pnum=pn})}if(!ex.length)return;
  const v=await L.kv1('HMGET','bf:esc',...ex.map(o=>K(sid,o.id)))||[];ex.forEach((o,i)=>{try{const e=JSON.parse(v[i]||'null');if(e&&e.st!=='att')o.esc={st:e.st,amt:e.amt,pt:e.pt||0,rt:e.rt||0,d:hold()}}catch(x){}})}
const SHIPPED=['livraison','remise','livree'];
/* passage régulier : libère l'argent 15 jours après l'envoi sans problème, signale les commandes refusées à rembourser */
async function sweep(force){if(!force&&!(await L.kv1('SET','bf:escsw','1','NX','EX','600')))return 0;
  const[all0,dl]=await L.pipe([['HGETALL','bf:esc'],['HGETALL','bf:disp']]),all=all0||[],now=Date.now(),D=hold()*L.DAY,DP={};let n=0;
  for(let i=0;i<(dl||[]).length;i+=2){try{DP[dl[i]]=JSON.parse(dl[i+1])}catch(x){DP[dl[i]]={st:'ouvert'}}}
  for(let i=0;i<all.length;i+=2){let e;try{e=JSON.parse(all[i+1])}catch(x){continue}if(!isO(e))continue;
    if(e.st==='att'){if(now-(+e.t||0)>7*L.DAY)await L.kv1('HDEL','bf:esc',all[i]);continue}
    if(e.st!=='held')continue;const{o}=await orderOf(e.sid,e.oid);if(!o)continue;const S=isO(o.ship)?o.ship:{};let ch=false;
    if(!e.tkh&&o.tkh){e.tkh=o.tkh;ch=true}
    /* délai de libération : compté à partir du moment où le serveur a vu l'envoi, jamais avant */
    if(+S.at&&!e.seen){e.seen=e.at?Math.max(+e.at,+e.pt||0):now;ch=true}
    if(!+S.at&&(e.seen||e.at)){delete e.seen;delete e.at;ch=true}
    const at=+S.at?Math.max(+S.at,e.seen):0;if(at&&e.at!==at){e.at=at;ch=true}
    /* problème signalé : le registre des problèmes fait foi, la commande ne sert qu'à défaut */
    const dp=DP[K(e.sid,e.oid)],lit=dp?dp.st==='ouvert':!!(o.disp&&o.disp.st==='ouvert');if(!!e.lit!==lit){e.lit=lit?1:0;ch=true}
    if(o.st==='refusee'||(o.st==='nouvelle'&&now-(+o.t||0)>2*L.DAY)){e.st='back';e.rt=now;e.why=o.st==='refusee'?'Commande refusée par la boutique'+(o.why?' : '+s(o.why,100):''):'Commande jamais acceptée par la boutique';await put(e);await mirror(e);n++;continue}
    if(!lit&&at&&SHIPPED.includes(o.st)&&now-at>D){e.st='rel';e.rt=now;e.how='auto';await put(e);await mirror(e,x=>step(x,'recu','Boutique Facile',hold()+' jours après l’envoi sans problème : argent libéré'));
      await toShop(e.sid,{title:'✅ Commande '+e.no+' : argent libéré',body:fmt(e.amt)+' vous seront envoyés par Mobile Money.',tag:'e-'+e.oid});n++;continue}
    if(ch)await put(e)}
  return n}

/* ---------- comptes vérifiés (badge ✔ et bouton WhatsApp) ---------- */
async function vfMap(ids){ids=[...new Set(ids.filter(x=>typeof x==='string'&&x))];if(!ids.length)return{};const v=await L.kv1('HMGET','bf:vf',...ids)||[],m={};ids.forEach((id,i)=>{if(v[i])m[id]=/"lv":"ent"/.test(v[i])?2:1});return m}
async function vfAll(){const a=await L.kv1('HGETALL','bf:vf')||[],m={};for(let i=0;i<a.length;i+=2){try{m[a[i]]=JSON.parse(a[i+1])}catch(e){m[a[i]]={t:0}}}return m}

/* ---------- super administrateur : onglet « Sécurité » ---------- */
async function admin(a,b,res){
  if(a==='sf_get'){await sweep(true).catch(()=>{});const all=await L.kv1('HGETALL','bf:esc')||[],list=[];for(let i=0;i<all.length;i+=2){try{const e=JSON.parse(all[i+1]);if(isO(e)&&e.st!=='att')list.push({key:all[i],...e})}catch(x){}}
    const R={back:0,lit:1,rel:2,held:3,paid:4,refd:5};list.sort((x,y)=>((x.lit&&x.st==='held'?R.lit:R[x.st])-(y.lit&&y.st==='held'?R.lit:R[y.st]))||(y.pt||y.t)-(x.pt||x.t));
    const ca=await L.kv1('HGETALL','bf:vcr')||[],crs=[];for(let i=0;i<ca.length;i+=2){try{const c=JSON.parse(ca[i+1]);if(isO(c))crs.push({id:c.id,name:s(c.name,60),tel:s(c.tel||(c.wa?'+'+c.wa:''),30),ban:c.ban?1:0,t:+c.t||0})}catch(x){}}
    const F=require('./_fedapay.js');
    return L.ok(res,{cfg:{...cfg(),days:hold(),live:on()?1:0,key:F.ready()?1:0,env:F.ENV(),try:L.fpTry()?1:0},list:list.slice(0,500),vf:await vfAll(),crs})}
  if(a==='sf_cfg'){const M=await L.money(true),X=L.moneyFix(M),c=isO(b.cfg)?b.cfg:{};X.esc={...cfg(),...(X.esc||{})};
    if(c.on!=null)X.esc.on=!!c.on;if(c.days!=null)X.esc.days=Math.max(3,Math.min(60,Math.round(+c.days)||15));
    await L.kv1('SET','bf:money',JSON.stringify(X));await L.money(true);return L.ok(res,{cfg:{...X.esc,live:on()?1:0}})}
  if(a==='sf_set'){const key=String(b.key||''),e=await get(key),op=String(b.op||''),ref=s(b.ref,60),now=Date.now();if(!e)return L.err(res,404,'esc');
    const T={rel:['held','back'],back:['held','rel'],paid:['rel'],refd:['back']};if(!T[op]||!T[op].includes(e.st))return L.err(res,409,'state');
    if((op==='paid'||op==='refd')&&ref.length<3)return L.err(res,400,'ref');
    e.st=op;e.rt=now;if(op==='rel'||op==='back')e.how='admin';if(op==='paid'||op==='refd')e.vref=ref;if(b.why)e.why=s(b.why,160);await put(e);
    await mirror(e,op==='paid'?o=>step(o,'verse','Boutique Facile','Argent versé à la boutique · réf. '+ref):op==='refd'?o=>step(o,'rembourse','Boutique Facile','Client remboursé · réf. '+ref):null);
    if(op==='rel')await toShop(e.sid,{title:'✅ Commande '+e.no+' : argent libéré',body:fmt(e.amt)+' vous seront envoyés par Mobile Money.',tag:'e-'+e.oid});
    if(op==='paid')await toShop(e.sid,{title:'💰 Argent envoyé · commande '+e.no,body:fmt(e.amt)+' envoyés par Mobile Money (réf. '+ref+').',tag:'e-'+e.oid});
    return L.ok(res,{e:{key,...e}})}
  if(a==='sf_vf'){const id=String(b.id||'');if(!ID_RE.test(id))return L.err(res,400,'id');
    if(b.on)await L.kv1('HSET','bf:vf',id,JSON.stringify({t:Date.now(),n:s(b.n,120)}));else await L.kv1('HDEL','bf:vf',id);
    await L.pipe([['DEL','bf:vfeed1'],['DEL','bf:mk:feed4']]).catch(()=>{});return L.ok(res,{vf:await vfAll()})}
  return L.err(res,400,'action')}
module.exports={on,start,paid,recv,decorate,sweep,vfMap,vfAll,admin,hold};
