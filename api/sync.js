/* Boutique Facile · synchronisation entre appareils (Upstash Redis) · © 2026 MESMIN — Tous droits réservés */
const L=require('./_lib.js'),AL=require('./_alerts.js'),BK=require('./_backup.js'),CT=require('./_ctl.js'),{pipe}=L,KV_URL=L.KV_URL,KV_TOK=L.KV_TOK;
const isO=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function mrg(b,s,c){
 if(s===undefined)return c;if(c===undefined)return s;
 if(typeof s==='number'&&typeof c==='number'&&typeof b==='number')return s+(c-b);
 if(eq(c,b))return s;if(eq(s,b))return c;
 if(Array.isArray(s)&&Array.isArray(c)){const B=Array.isArray(b)?b:[],idd=a=>a.every(x=>isO(x)&&x.id!=null);
  if(idd(s)&&idd(c)&&idd(B)){const mb=new Map(B.map(x=>[x.id,x])),ms=new Map(s.map(x=>[x.id,x])),mc=new Map(c.map(x=>[x.id,x])),out=[];
   for(const x of s){if(mc.has(x.id))out.push(mrg(mb.get(x.id),x,mc.get(x.id)));else if(mb.has(x.id)&&eq(mb.get(x.id),x)){}else out.push(x)}
   for(const x of c)if(!ms.has(x.id)&&!mb.has(x.id))out.push(x);return out}
  const k=x=>JSON.stringify(x),kb=new Set(B.map(k)),kc=new Set(c.map(k)),ks=new Set(s.map(k)),out=s.filter(x=>!(kb.has(k(x))&&!kc.has(k(x))));
  for(const x of c)if(!kb.has(k(x))&&!ks.has(k(x)))out.push(x);return out}
 if(isO(s)&&isO(c)){const B=isO(b)?b:{},o={};for(const key of new Set([...Object.keys(s),...Object.keys(c)])){const inB=key in B;
   if(!(key in c)&&inB&&eq(B[key],s[key]))continue;if(!(key in s)&&inB&&eq(B[key],c[key]))continue;
   const v=mrg(B[key],s[key],c[key]);if(v!==undefined)o[key]=v}return o}
 if(typeof s==='number'&&typeof c==='number'&&typeof b==='number')return s+(c-b);
 return c}
/* ---------- code vendeur : ce qu'un appareil vendeur reçoit et peut modifier ----------
   Caché : dépenses et transferts, prix d'achat, coût et bénéfice des ventes, fournisseurs, historique des actions,
   codes de synchronisation, codes et mots de passe de l'administrateur. Un champ retiré des deux côtés (envoi et base)
   est conservé tel quel par la fusion : le vendeur ne peut ni le voir ni l'effacer. */
const isMonth=n=>/_m\d{4}-\d{2}$/.test(n);
const SECRET=['salt','hash','opin'];
function vView(n,v,ko){if(v==null||typeof v!=='object')return v;v=JSON.parse(JSON.stringify(v));
  if(n==='team'){if(isO(v.shop))for(const k of['sk','tok','vk','gk'])delete v.shop[k];(v.users||[]).forEach(u=>{if(isO(u)&&u.role!=='vendeur')for(const k of SECRET)delete u[k]});return v}
  if(/_audit$/.test(n))return{list:[]};
  if(/_ctl$/.test(n))return CT.view(v,ko||{});
  if(/_sup$/.test(n))return{list:[],moves:[],orders:[]};
  const noCost=s=>{if(!isO(s))return;delete s.cost;(s.items||[]).forEach(i=>{if(isO(i)&&!i.x)delete i.cost});(s.refunds||[]).forEach(r=>{if(isO(r))delete r.cost})};
  /* gestionnaire de stock : il saisit les prix d'achat, il les voit donc dans le catalogue (mais ni dans les ventes, ni le bénéfice) */
  if(/_products$/.test(n)&&ko&&ko.g)return v;
  if(/_products$/.test(n)){(v.list||[]).forEach(p=>{if(!isO(p))return;delete p.cost;(p.lots||[]).forEach(l=>{if(isO(l))delete l.cost})});return v}
  if(isMonth(n)){delete v.exp;(v.sales||[]).forEach(noCost);return v}
  if(/_proforma$/.test(n)){(v.list||[]).forEach(noCost);return v}
  return v}
/* équipe envoyée par un vendeur : seuls ses propres réglages de vendeur (code, signature, langue) sont pris en compte */
const V_FIELDS=['salt','hash','opin','pinReset','sig','sigAuto','lang'];
function vTeam(cur,c,b){if(!isO(cur)||!isO(c))return cur;const T=JSON.parse(JSON.stringify(cur)),B=new Map(((isO(b)&&b.users)||[]).filter(isO).map(u=>[u.id,u]));
  for(const u of c.users||[]){if(!isO(u))continue;const t=(T.users||[]).find(x=>isO(x)&&x.id===u.id);if(!t||t.role!=='vendeur')continue;const o=B.get(u.id)||{};
    for(const k of V_FIELDS)if(!eq(u[k],o[k])){if(u[k]===undefined)delete t[k];else t[k]=u[k]}}
  return T}
/* ventes nouvelles envoyées par un vendeur : le coût d'achat est calculé ici, avec les prix d'achat du serveur */
function fillCost(m,before,PC){if(!isO(m)||!Array.isArray(m.sales))return;const had=new Set(((isO(before)&&before.sales)||[]).filter(isO).map(s=>s.id));
  for(const s of m.sales){if(!isO(s)||had.has(s.id))continue;let t=0;for(const i of s.items||[]){if(!isO(i))continue;if(!i.x||!(typeof i.cost==='number'&&isFinite(i.cost)))i.cost=+PC[i.pid]||0;t+=(+i.qty||0)*i.cost}s.cost=Math.round(t*100)/100}}
/* commandes en ligne : le code secret du client et le problème signalé sont écrits par le serveur seulement ; un appareil ne peut ni les changer ni les effacer */
const SRV=['tkh','disp'];
function keepSrv(m,before){if(!isO(m)||!Array.isArray(m.list)||!isO(before)||!Array.isArray(before.list))return;const B=new Map(before.list.filter(isO).map(o=>[o.id,o]));
  for(const o of m.list){const b=isO(o)&&B.get(o.id);if(!b)continue;for(const k of SRV){if(b[k]===undefined)delete o[k];else o[k]=b[k]}}}
const keyOk=k=>/^[A-Z2-9]{20}$/.test(k);
module.exports=async(req,res)=>{if(L.KV_URL&&L.KV_TOK)await L.money().catch(()=>{});
  res.setHeader('Cache-Control','no-store');
  if(req.method==='GET'){res.status(200).json({ok:!!(KV_URL&&KV_TOK)});return}
  if(req.method!=='POST'){res.status(405).json({error:'method'});return}
  if(!KV_URL||!KV_TOK){res.status(503).json({error:'not_configured'});return}
  try{
    let body=req.body;if(typeof body==='string')body=JSON.parse(body);body=body||{};
    const k=String(body.k||'');if(!keyOk(k)){res.status(400).json({error:'bad_key'});return}
    const ko=await L.keyOf(k);if(!ko){res.status(403).json({error:'revoked'});return}
    const ns=ko.ns,role=ko.r,D=ns+':d',R=ns+':r';
    const sid=await L.kv1('HGET','bf:nsmap',ns),rec=sid?await L.getShop(sid):null,ro=L.isRO(rec);
    /* journal du stock : lu avec le code administrateur, jamais modifié (api/_ctl.js) */
    if(body.op==='jr'){if(role!=='a'){res.status(403).json({error:'role'});return}if(await L.limited('jr:'+ns,900,3600)){res.status(429).json({error:'too_many'});return}res.status(200).json(await CT.read(ns,body));return}
    /* photo d'un bon de livraison : envoyée une fois par la personne qui a fait l'arrivage, montrée à l'administrateur (et à elle) */
    if(body.op==='php'||body.op==='phg'){if(role!=='a'&&!ko.g){res.status(403).json({error:'role'});return}
      if(body.op==='php'){if(ro){res.status(403).json({error:'ro'});return}if(await L.limited('php:'+ns,300,86400)){res.status(429).json({error:'too_many'});return}const e=await CT.phPut(ns,sid,String(body.id||''),body.d);if(e)res.status(400).json({error:e});else res.status(200).json({ok:true});return}
      if(role!=='a'){const C=JSON.parse(await L.kv1('HGET',D,sid+'_ctl')||'null');if(!((C&&C.list)||[]).some(x=>isO(x)&&x.id===body.id&&x.uid===ko.uid)){res.status(403).json({error:'role'});return}}
      res.status(200).json({d:await CT.phGet(ns,String(body.id||''))});return}
    /* code personnel d'un gestionnaire de stock : gk le crée ou le change, gx le retire */
    if(body.op==='gk'||body.op==='gx'){if(role!=='a'){res.status(403).json({error:'role'});return}const uid=String(body.uid||''),nk=String(body.nk||'');if(!/^[\w-]{4,40}$/.test(uid)||(body.op==='gk'&&(!keyOk(nk)||nk===k))){res.status(400).json({error:'bad_key'});return}
      if(await L.limited('keys:'+ns,30,86400)){res.status(429).json({error:'too_many'});return}
      if(body.op==='gk'&&await L.kv1('HEXISTS','bf:keys',L.sha('key:'+nk))){res.status(409).json({error:'state'});return}
      const M=ns+':meta',old=await L.kv1('HGET',M,'g:'+uid),cmds=old?[['HSET','bf:keys',old,JSON.stringify({x:1,ns,t:Date.now()})]]:[];
      if(body.op==='gk')cmds.push(['HSET','bf:keys',L.sha('key:'+nk),JSON.stringify({ns,r:'v',g:1,uid,n:String(body.n||'').slice(0,60),t:Date.now()})],['HSET',M,'g:'+uid,L.sha('key:'+nk)]);else cmds.push(['HDEL',M,'g:'+uid]);
      await pipe(cmds);res.status(200).json({ok:true});return}
    /* gestion des codes (administrateur seulement) : créer ou changer le code vendeur, changer le code administrateur */
    if(body.op==='vk'||body.op==='ak'){if(role!=='a'){res.status(403).json({error:'role'});return}
      const nk=String(body.nk||'');if(!keyOk(nk)||nk===k){res.status(400).json({error:'bad_key'});return}
      if(await L.limited('keys:'+ns,30,86400)){res.status(429).json({error:'too_many'});return}
      const[used,[has]]=[await L.kv1('HEXISTS','bf:keys',L.sha('key:'+nk)),await pipe([['HEXISTS',D,'team']])];if(used||!has){res.status(409).json({error:'state'});return}
      const M=ns+':meta',cmds=[['HSET','bf:keys',L.sha('key:'+nk),JSON.stringify({ns,r:body.op==='vk'?'v':'a',t:Date.now()})]];
      if(body.op==='vk'){const old=await L.kv1('HGET',M,'vk');if(old)cmds.push(['HSET','bf:keys',old,JSON.stringify({x:1,t:Date.now()})]);cmds.push(['HSET',M,'vk',L.sha('key:'+nk)])}
      else cmds.push(['HSET','bf:keys',L.sha('key:'+k),JSON.stringify({x:1,t:Date.now()})]);
      await pipe(cmds);
      if(body.op==='ak'&&rec){rec.sk=nk;rec.log=[...(rec.log||[]),{t:Date.now(),m:'Code administrateur changé par la boutique'}].slice(-30);await L.putShop(rec)}
      res.status(200).json({ok:true});return}
    const push=body.push&&typeof body.push==='object'?body.push:{},revs=body.revs&&typeof body.revs==='object'?body.revs:{};
    const names=Object.keys(push).filter(n=>/^[\w:.-]{1,80}$/.test(n)).slice(0,80);
    if(body.join){const[n]=await pipe([['HEXISTS',D,'team']]);if(!n){res.status(404).json({error:'unknown'});return}}
    /* un espace nouveau n'est ouvert qu'à une boutique inscrite (api/shop.js, « hello ») ; les espaces qui existent déjà continuent */
    if(!sid&&names.length){const[n]=await pipe([['EXISTS',D]]);if(!+n){res.status(403).json({error:'unregistered'});return}}
    const fail=[],idOk=x=>typeof x==='string'&&/^[A-Za-z0-9]{8,40}$/.test(x),dev=idOk(body.dev)?body.dev:'';
    /* prix d'achat du serveur, pour les ventes envoyées par un appareil vendeur */
    const PCs={},pcOf=async n=>{const pk=n.replace(/_m\d{4}-\d{2}$/,'')+'_products';if(!PCs[pk]){const[v]=await pipe([['HGET',D,pk]]);const m={};try{for(const p of(JSON.parse(v||'{}').list||[]))if(isO(p))m[p.id]=p.cost}catch(e){}PCs[pk]=m}return PCs[pk]};
    /* Envoi sans doublon : chaque envoi porte un numéro (id) et le numéro du dernier envoi dont l'appareil a reçu la réponse (ack).
       Le serveur garde, pour chaque appareil et document, le dernier envoi appliqué. Si l'appareil n'a pas reçu la réponse de cet envoi
       (coupure de connexion), on part de ce qu'il avait envoyé au lieu de son ancienne base : rien n'est compté deux fois. */
    const W=CT.whoOf(ko,body),als=[];
    /* gestionnaire de stock : le droit de vendre est lu dans l'équipe du serveur, pas dans ce que son appareil envoie */
    let gcut=0;if(ko.g&&names.some(n=>isMonth(n)||/_(orders|products)$/.test(n))){let u=null;try{u=(JSON.parse(await L.kv1('HGET',D,'team')||'{}').users||[]).find(x=>isO(x)&&x.id===ko.uid)}catch(e){}if(!u||!u.gv){gcut=CT.cutOf(u);W.ns=1}}
    const evs={};/* commandes en ligne qui ont changé d'étape : le client est prévenu */
    if(!ro)for(const n of names){const p=push[n];let c=p&&p.c;if(c===undefined)continue;const id=dev&&idOk(p.id)?p.id:'',ack=typeof p.ack==='string'?p.ack:'';
      let b0=p.b;
      if(role==='v'){if(/_audit$/.test(n))b0={list:[]};else if(/_ctl$/.test(n)){}else if(n==='team')b0=vView(n,b0);else{c=vView(n,c,ko);b0=vView(n,b0,ko)}}
      const PC=role==='v'&&isMonth(n)?await pcOf(n):null;
      const o=id?{LK:ns+':l:'+L.sha(n+'|'+dev).slice(0,32),rec:JSON.stringify({id,c}),ttl:120*86400}:{};
      let was=null,now=null,jn=[],al=[];o.jk=CT.JK(ns);o.js=()=>jn.map(x=>JSON.stringify(x));
      const ok=await L.update(D,R,n,(cur,rec)=>{was=cur;now=null;jn=[];al=[];const r=((cur,rec)=>{let base=b0;if(id&&rec){try{const x=JSON.parse(rec);if(x&&x.id&&x.id!==ack)base=x.c}catch(e){}}
        const cv=cur==null?undefined:JSON.parse(cur);
        if(role==='v'&&n==='team')return cv===undefined?undefined:JSON.stringify(vTeam(cv,c,base));
        const nt=Date.now();
        if(/_audit$/.test(n)){const x=CT.audit(cv,c,base,W,nt);jn=x.j;return JSON.stringify(x.doc)}
        if(/_ctl$/.test(n)){const x=CT.ctl(cv,c,base,ko,W,nt);jn=x.j;al=x.al;return JSON.stringify(x.doc)}
        const m=mrg(base,cv,c);if(/_products$/.test(n)){if(role==='v')CT.keepProducts(cv,m);jn=CT.products(cv,m,W,nt)}if(gcut&&isMonth(n))jn=CT.noSales(cv,m,gcut,W,nt);if(PC)fillCost(m,cv,PC);if(/_orders$/.test(n)){if(gcut)CT.noCash(cv,m,gcut);keepSrv(m,cv);try{evs[n]=AL.diff(cv,m)}catch(e){}}return JSON.stringify(m)})(cur,rec);now=r===undefined?null:r;return r},o);if(!ok){fail.push(n);delete evs[n]}
      /* historique et garde-fou (api/_backup.js) : l'ancienne version est gardée avant d'être remplacée */
      else{if(now!=null)await BK.keep(ns,n,was,now);als.push(...al)}}
    if(als.length)await CT.alerts(sid,als).catch(()=>{});
    for(const[n,ev]of Object.entries(evs)){if(ev&&ev.length){try{await AL.clientEvents(ns,n.replace(/_orders$/,''),ev)}catch(e){}}}
    /* Marché en ligne : la liste publique des boutiques suit le réglage « boutique en ligne » de l'administrateur */
    if(role==='a'&&sid&&names.includes('team')&&!fail.includes('team')){try{const[tv]=await pipe([['HGET',D,'team']]);const T=JSON.parse(tv||'null'),h=T&&T.shop;
      if(isO(h)&&h.id===sid&&isO(h.mk)&&h.mk.on&&!ro){const ps=require('./market.js').pubShop(T);await pipe([['HSET','bf:mk:idx',sid,JSON.stringify({id:sid,kind:ps.kind,name:ps.name,city:ps.city,country:ps.country,cur:ps.cur,desc:ps.desc.slice(0,140),logo:ps.logo.length<15000?ps.logo:'',retrait:ps.retrait,livraison:ps.livraison,mkt:ps.mkt,stall:ps.stall,geo:ps.geo,t:Date.now()})]])}
      else await pipe([['HDEL','bf:mk:idx',sid]])}catch(e){}}
    /* rapport du soir du patron : la liste des boutiques qui l'ont allumé suit le réglage de l'administrateur */
    if(role==='a'&&sid&&names.includes('team')&&!fail.includes('team')){try{const[tv]=await pipe([['HGET',D,'team']]);const T=JSON.parse(tv||'null');if(T&&isO(T.shop)&&T.shop.id===sid)await require('./_plus.js').repIdx(sid,ns,ro?null:T)}catch(e){}}
    const[all]=await pipe([['HGETALL',R]]),RV={};for(let i=0;i<(all||[]).length;i+=2)RV[all[i]]=+all[i+1];
    const want=Object.keys(RV).filter(n=>(!ro&&names.includes(n))||fail.includes(n)||!(+revs[n]>=RV[n])),docs={};
    for(const n of want){const[v]=await pipe([['HGET',D,n]]);if(v!=null){const val=JSON.parse(v);docs[n]={v:role==='v'?vView(n,val,ko):val,rev:RV[n]}}}
    const out={docs,revs:RV,t:Date.now(),ro,fail,role,...(ko.g?{g:ko.uid}:{})};
    if(role==='v'&&rec)out.lic=L.pub(rec,await L.settings());
    res.status(200).json(out)
  }catch(e){res.status(500).json({error:'server',msg:String(e&&e.message||e).slice(0,120)})}
};
