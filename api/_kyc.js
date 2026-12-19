/* Boutique Facile · vérification des boutiques (badge « Vérifiée » ou « Entreprise vérifiée ») · © 2026 MESMIN — Tous droits réservés
   Éteint par défaut : le super administrateur l'allume dans Sécurité (bf:money → kyc.on). Éteint, rien ne change pour les boutiques.
   La boutique envoie depuis Pro (code administrateur) : pièce d'identité recto et verso, selfie avec la pièce, photo de la devanture,
   registre de commerce (RCCM) ou IFU facultatif, numéro Mobile Money et nom du titulaire, adresse et position.
   Mobile Money : à l'envoi, un code à 4 chiffres est créé ; le super administrateur envoie 100 FCFA au numéro avec ce code dans le message,
   la boutique saisit le code dans Pro : le numéro est prouvé (mv).
   Les pièces sont privées : gardées dans bf:kycd:<boutique>, lues seulement par l'espace super administrateur.
   bf:kyc (hash) boutique → {sid, st:'brouillon'|'att'|'ok'|'no', name, holder, momo, op, adr, geo, rc, docs:[…], code (empreinte), cv (code en clair pour l'équipe), mv, t, rt, why, lv} */
const L=require('./_lib.js');
const isO=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const s=(x,n)=>String(x==null?'':x).replace(/[\u0000-\u001f<>]/g,' ').trim().slice(0,n);
const DOCS=['id1','id2','selfie','front','rccm'],NEED=['id1','id2','selfie','front'];
const IMG_RE=/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const on=()=>!!((L.moneyNow()||{}).kyc||{}).on;
async function get(sid){try{const v=JSON.parse(await L.kv1('HGET','bf:kyc',sid)||'null');return isO(v)?v:null}catch(e){return null}}
const put=k=>L.kv1('HSET','bf:kyc',k.sid,JSON.stringify(k));
/* ce que la boutique voit de son dossier (jamais le code) */
const pubK=k=>k?{st:k.st,name:k.name||'',idno:k.idno||'',holder:k.holder||'',momo:k.momo||'',op:k.op||'',adr:k.adr||'',geo:k.geo||null,rc:k.rc||null,docs:k.docs||[],mv:k.mv?1:0,t:k.t||0,rt:k.rt||0,why:k.why||'',lv:k.lv||''}:null;
/* boutique authentifiée par son code administrateur (comme les photos de la vitrine) */
async function shopCountry(r){if(!r.ns)return'';try{const T=JSON.parse(await L.kv1('HGET',r.ns+':d','team')||'null');return(T&&T.shop&&T.shop.country)||''}catch(e){return''}}
async function shopOf(q){const k=String(q.k||'');if(!/^[A-Z2-9]{20}$/.test(k))return null;const ko=await L.keyOf(k);if(!ko||ko.r!=='a')return null;
  const sid=await L.kv1('HGET','bf:nsmap',ko.ns);const r=sid&&await L.getShop(sid);return r&&r.id===sid?r:null}
async function shopAct(a,q,req,res){const r=await shopOf(q);if(!r)return L.err(res,403,'key');const sid=r.id;
  if(a==='kyst'){const k=await get(sid),T=require('./_trust.js'),tr=T.pubCfg();tr.must=tr.must&&require('./_esc.js').on(r.country||(await shopCountry(r)))?1:0;return L.ok(res,{on:on()?1:0,k:pubK(k),tr})}
  if(req.method!=='POST')return L.err(res,405,'method');if(!on())return L.err(res,403,'off');
  if(await L.limited('kyc:'+sid,60,86400))return L.err(res,429,'too_many');
  let k=await get(sid)||{sid,st:'brouillon',docs:[]};
  if(a==='kydoc'){if(k.st==='att'||k.st==='ok')return L.err(res,409,'state');const f=String(q.f||''),d=String(q.data||'');if(!DOCS.includes(f))return L.err(res,400,'doc');
    if(!IMG_RE.test(d)||d.length>900000)return L.err(res,400,'img');await L.kv1('HSET','bf:kycd:'+sid,f,d);k.docs=[...new Set([...(k.docs||[]),f])];if(k.st==='no')k.st='brouillon';await put(k);return L.ok(res,{k:pubK(k)})}
  if(a==='kysend'){if(k.st==='att'||k.st==='ok')return L.err(res,409,'state');const miss=NEED.filter(f=>!(k.docs||[]).includes(f));if(miss.length)return L.err(res,400,'docs');
    const name=s(q.name,80),holder=s(q.holder,80),momo=String(q.momo||'').replace(/\D/g,'').replace(/^00/,''),adr=s(q.adr,200);
    if(name.length<3)return L.err(res,400,'name');if(holder.length<3)return L.err(res,400,'holder');if(momo.length<8||momo.length>15)return L.err(res,400,'momo');if(adr.length<5)return L.err(res,400,'adr');
    const la=+((q.geo||{}).lat),ln=+((q.geo||{}).lng),geo=isFinite(la)&&isFinite(ln)&&Math.abs(la)<=90&&Math.abs(ln)<=180&&(la||ln)?{lat:Math.round(la*1e5)/1e5,lng:Math.round(ln*1e5)/1e5}:null;
    const idno=s(q.idno,40);if(idno.replace(/[^A-Za-z0-9]/g,'').length<5)return L.err(res,400,'idno');
    if(await require('./_trust.js').blHit([momo,r.tel],[idno]))return L.err(res,403,'bl');
    const rcNo=s(q.rcno,60),rc=rcNo?{no:rcNo,kind:q.rckind==='ifu'?'ifu':'rccm'}:null;
    const code=String(L.crypto.randomInt(1000,10000));
    Object.assign(k,{st:'att',name,idno,holder,momo,op:s(q.op,20),adr,geo,rc,mv:0,code:L.sha('kyc:'+code),cv:code,n:0,t:Date.now(),why:'',rt:0,shop:s(r.name,80),tel:s(r.tel,40)});await put(k);return L.ok(res,{k:pubK(k)})}
  if(a==='kycode'){if(k.st!=='att'&&k.st!=='ok')return L.err(res,409,'state');if(k.mv)return L.ok(res,{k:pubK(k)});if((k.n||0)>=6)return L.err(res,429,'locked');
    const c=String(q.code||'').replace(/\D/g,'');if(!L.same(k.code||'',L.sha('kyc:'+c))){k.n=(k.n||0)+1;await put(k);return L.err(res,401,'code')}
    k.mv=Date.now();await put(k);return L.ok(res,{k:pubK(k)})}
  return L.err(res,400,'action')}
/* historique de la boutique : commandes remises, refusées, problèmes signalés (pour juger un « historique propre ») */
async function hist(r){const out={done:0,ref:0,disp:0,open:0,days:r.created?Math.floor((Date.now()-r.created)/L.DAY):0};if(!r.ns)return out;
  let O=null;try{O=JSON.parse(await L.kv1('HGET',r.ns+':d',r.id+'_orders')||'null')}catch(e){}
  for(const o of(O&&Array.isArray(O.list)?O.list:[])){if(!isO(o))continue;if(o.st==='livree'||o.st==='remise')out.done++;else if(o.st==='refusee')out.ref++;if(o.disp){out.disp++;if(o.disp.st==='ouvert')out.open++}}return out}
async function admin(a,b,res){
  if(a==='sf_kget'){const all=await L.kv1('HGETALL','bf:kyc')||[],list=[];for(let i=0;i<all.length;i+=2){try{const k=JSON.parse(all[i+1]);if(isO(k)&&k.st!=='brouillon'){const r=await L.getShop(k.sid);const{code,...x}=k;list.push({...x,h:r?await hist(r):null})}}catch(e){}}
    list.sort((x,y)=>(x.st==='att'?0:1)-(y.st==='att'?0:1)||y.t-x.t);return L.ok(res,{on:on()?1:0,list:list.slice(0,300)})}
  if(a==='sf_kon'){const X=L.moneyFix(await L.money(true));X.kyc={on:!!b.on};await L.kv1('SET','bf:money',JSON.stringify(X));await L.money(true);return L.ok(res,{on:on()?1:0})}
  if(a==='sf_kdocs'){const sid=String(b.sid||'');if(!/^[\w-]{4,40}$/.test(sid))return L.err(res,400,'id');const v=await L.kv1('HGETALL','bf:kycd:'+sid)||[],o={};for(let i=0;i<v.length;i+=2)o[v[i]]=v[i+1];return L.ok(res,{docs:o})}
  if(a==='sf_kset'){const sid=String(b.sid||''),k=await get(sid),op=String(b.op||'');if(!k)return L.err(res,404,'kyc');if(k.st!=='att'&&!(op==='no'&&k.st==='ok'))return L.err(res,409,'state');
    const now=Date.now();if(op==='ok'){const lv=b.lv==='ent'?'ent':'id';k.st='ok';k.lv=lv;k.rt=now;k.why='';
      await L.kv1('HSET','bf:vf',sid,JSON.stringify({t:now,lv,n:(lv==='ent'?'Entreprise vérifiée':'Boutique vérifiée')+' (dossier)'}))}
    else if(op==='no'){const why=s(b.why,200);if(why.length<3)return L.err(res,400,'why');k.st='no';k.why=why;k.rt=now;k.lv='';await L.kv1('HDEL','bf:vf',sid)}
    else return L.err(res,400,'op');
    await put(k);await L.pipe([['DEL','bf:vfeed1'],['DEL','bf:mk:feed4']]).catch(()=>{});
    try{await require('./_alerts.js').toShop(sid,{title:op==='ok'?(k.lv==='ent'?'✔ Entreprise vérifiée':'✔ Boutique vérifiée'):'Vérification refusée',body:op==='ok'?'Votre badge apparaît sur votre boutique, vos vidéos et vos lives.':'Motif : '+k.why+'. Corrigez votre dossier dans Pro › Boutique en ligne.',url:'/pro'})}catch(e){}
    const{code,...x}=k;return L.ok(res,{k:x})}
  return L.err(res,400,'action')}
module.exports={on,shopAct,admin};
