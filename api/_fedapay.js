/* Boutique Facile · paiement en ligne des abonnements avec FedaPay (MTN MoMo, Moov Money, Celtiis Cash, cartes) · © 2026 MESMIN — Tous droits réservés
   Variables à ajouter dans Vercel (Settings › Environment Variables), jamais dans le code ni dans une discussion :
   - FEDAPAY_SECRET_KEY     : clé secrète FedaPay (sk_sandbox_… pour les essais, sk_live_… pour le vrai argent)
   - FEDAPAY_WEBHOOK_SECRET : secret du webhook FedaPay (wh_sandbox_… ou wh_live_…), conseillé
   - FEDAPAY_ENV            : facultatif, « sandbox » ou « live » ; sinon déduit du début de la clé secrète
   Une boutique choisit une offre → on crée une transaction FedaPay au bon montant (calculé ici, jamais par l'application)
   → la boutique paie sur la page FedaPay → FedaPay prévient /api/pay (webhook) et y renvoie la boutique.
   Dans les deux cas on redemande la transaction à FedaPay : l'offre n'est activée que si FedaPay confirme le paiement. */
const L=require('./_lib.js');
const KEY=()=>String(process.env.FEDAPAY_SECRET_KEY||'').trim();
const WH=()=>String(process.env.FEDAPAY_WEBHOOK_SECRET||'').trim();
const ENV=()=>{const e=String(process.env.FEDAPAY_ENV||'').trim().toLowerCase();if(e==='live'||e==='production')return'live';if(e==='sandbox'||e==='test')return'sandbox';return/^sk_live_/.test(KEY())?'live':'sandbox'};
const BASE=()=>String(process.env.FEDAPAY_API_BASE||'').trim().replace(/\/$/,'')||(ENV()==='live'?'https://api.fedapay.com':'https://sandbox-api.fedapay.com');
const ready=()=>!!KEY();
const PAID=['approved','transferred'];
const PN={starter:'Starter',pro:'Pro',business:'Business'};
async function api(method,path,body){const r=await fetch(BASE()+'/v1'+path,{method,headers:{Authorization:'Bearer '+KEY(),'Content-Type':'application/json',Accept:'application/json'},body:body?JSON.stringify(body):undefined});
  const j=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error('fedapay '+r.status),{status:r.status,j});return j}
const unwrap=j=>(j&&(j['v1/transaction']||j.transaction))||j||{};
/* montant d'un abonnement : prix de l'offre (remise membres fondateurs comprise) × nombre de mois, comme l'affiche l'application */
function price(M,r,plan,months){const P=M.subs.plans[plan];if(!P)return 0;const p=+P.p||0;return Math.round(L.founder(r)?Math.round(p*(100-M.found.pct)/100):p)*months}
/* crée la transaction et renvoie l'adresse de la page de paiement FedaPay */
async function start(r,plan,months,origin){const M=await L.money(true),amt=price(M,r,plan,months);if(amt<100)throw Object.assign(new Error('amount'),{code:'amount'});
  const tx=unwrap(await api('POST','/transactions',{description:`Cauriva · offre ${PN[plan]||plan} · ${months} mois · ${String(r.name||r.id).slice(0,60)}`,amount:amt,currency:{iso:'XOF'},
    callback_url:origin+'/api/pay',custom_metadata:{sid:r.id,plan,months}}));
  if(!tx.id)throw new Error('no_id');const tk=await api('POST','/transactions/'+tx.id+'/token');if(!tk.url)throw new Error('no_url');
  const rec={tx:String(tx.id),sid:r.id,plan,months,amt,env:ENV(),t:Date.now(),st:'att',ref:String(tx.reference||'')};
  await L.kv1('HSET','bf:fpay',rec.tx,JSON.stringify(rec));
  r.fpq=[...(r.fpq||[]).filter(x=>x!==rec.tx),rec.tx].slice(-6);await L.putShop(r);
  return{url:tk.url,amt}}
/* mise en avant payante d'une vidéo du Marché : même chemin que l'abonnement, le montant (jours × prix du jour) est calculé par api/video.js */
async function startBoost(r,vid,days,amt,origin){if(!(amt>=100))throw Object.assign(new Error('amount'),{code:'amount'});
  const tx=unwrap(await api('POST','/transactions',{description:`Cauriva · mise en avant d'une vidéo · ${days} jour${days>1?'s':''} · ${String(r.name||r.id).slice(0,60)}`,amount:amt,currency:{iso:'XOF'},
    callback_url:origin+'/api/pay',custom_metadata:{sid:r.id,kind:'vb',vid,days}}));
  if(!tx.id)throw new Error('no_id');const tk=await api('POST','/transactions/'+tx.id+'/token');if(!tk.url)throw new Error('no_url');
  const rec={tx:String(tx.id),kind:'vb',sid:r.id,vid,days,amt,env:ENV(),t:Date.now(),st:'att',ref:String(tx.reference||'')};
  await L.kv1('HSET','bf:fpay',rec.tx,JSON.stringify(rec));await L.kv1('SET','bf:fpvb:'+r.id,rec.tx,'EX',String(3*86400));
  return{url:tk.url,amt}}
/* cadeau envoyé pendant un live : le spectateur paie, le créateur reçoit sa part (api/_earn.js) une fois le paiement confirmé */
async function startGift(g,origin){if(!(g.amt>=100))throw Object.assign(new Error('amount'),{code:'amount'});
  const tx=unwrap(await api('POST','/transactions',{description:`Cauriva · cadeau ${String(g.name||'').slice(0,30)} pour ${String(g.to||'').slice(0,60)}`,amount:g.amt,currency:{iso:'XOF'},
    callback_url:origin+'/api/pay',custom_metadata:{sid:g.sid,kind:'gift',lid:g.lid,gift:g.k}}));
  if(!tx.id)throw new Error('no_id');const tk=await api('POST','/transactions/'+tx.id+'/token');if(!tk.url)throw new Error('no_url');
  const rec={tx:String(tx.id),kind:'gift',sid:g.sid,lid:g.lid,gift:g.k,gn:String(g.e||'')+' '+String(g.name||''),from:String(g.from||'').slice(0,40),to:String(g.to||'').slice(0,80),pct:g.pct,amt:g.amt,env:ENV(),t:Date.now(),st:'att',ref:String(tx.reference||'')};
  await L.kv1('HSET','bf:fpay',rec.tx,JSON.stringify(rec));return{url:tk.url,amt:g.amt,tx:rec.tx}}
/* abonnement payant à une chaîne de créateur (membres) : le fan paie, le créateur reçoit sa part une fois le paiement confirmé */
async function startMemb(g,origin){if(!(g.amt>=100))throw Object.assign(new Error('amount'),{code:'amount'});
  const tx=unwrap(await api('POST','/transactions',{description:`Cauriva · membre de la chaîne ${String(g.to||'').slice(0,60)} · ${g.months} mois`,amount:g.amt,currency:{iso:'XOF'},
    callback_url:origin+'/api/pay',custom_metadata:{sid:g.cr,kind:'memb',months:g.months}}));
  if(!tx.id)throw new Error('no_id');const tk=await api('POST','/transactions/'+tx.id+'/token');if(!tk.url)throw new Error('no_url');
  const rec={tx:String(tx.id),kind:'memb',sid:g.cr,cr:g.cr,u:g.u,from:String(g.from||'').slice(0,40),to:String(g.to||'').slice(0,80),months:g.months,pct:g.pct,amt:g.amt,env:ENV(),t:Date.now(),st:'att',ref:String(tx.reference||'')};
  await L.kv1('HSET','bf:fpay',rec.tx,JSON.stringify(rec));return{url:tk.url,amt:g.amt,tx:rec.tx}}
/* commande du Marché avec expédition payée en ligne : l'argent est gardé jusqu'à la réception du colis (api/_esc.js) */
async function startOrder(e,origin){if(!(e.amt>=100))throw Object.assign(new Error('amount'),{code:'amount'});
  const tx=unwrap(await api('POST','/transactions',{description:`Cauriva · commande ${String(e.no||'').slice(0,20)} · ${String(e.shop||'').slice(0,60)} · paiement protégé`,amount:e.amt,currency:{iso:'XOF'},
    callback_url:origin+'/api/pay',custom_metadata:{sid:e.sid,kind:'ord',oid:e.oid}}));
  if(!tx.id)throw new Error('no_id');const tk=await api('POST','/transactions/'+tx.id+'/token');if(!tk.url)throw new Error('no_url');
  const rec={tx:String(tx.id),kind:'ord',sid:e.sid,oid:e.oid,no:e.no,amt:e.amt,env:ENV(),t:Date.now(),st:'att',ref:String(tx.reference||'')};
  await L.kv1('HSET','bf:fpay',rec.tx,JSON.stringify(rec));return{url:tk.url,tx:rec.tx}}
/* recharge du portefeuille d'un livreur (api/_cw.js) : le solde est crédité tout seul quand FedaPay confirme le paiement */
async function startCw(g,origin){if(!(g.amt>=100))throw Object.assign(new Error('amount'),{code:'amount'});
  const tx=unwrap(await api('POST','/transactions',{description:`Cauriva · recharge du portefeuille livreur · ${String(g.name||'').slice(0,60)}`,amount:g.amt,currency:{iso:'XOF'},
    callback_url:origin+'/api/pay',custom_metadata:{sid:g.sid,kind:'cw',wid:g.wid}}));
  if(!tx.id)throw new Error('no_id');const tk=await api('POST','/transactions/'+tx.id+'/token');if(!tk.url)throw new Error('no_url');
  const rec={tx:String(tx.id),kind:'cw',sid:g.sid,wid:g.wid,cid:g.cid,name:String(g.name||'').slice(0,60),shop:String(g.shop||'').slice(0,60),tel:String(g.tel||'').slice(0,30),amt:g.amt,env:ENV(),t:Date.now(),st:'att',ref:String(tx.reference||'')};
  await L.kv1('HSET','bf:fpay',rec.tx,JSON.stringify(rec));return{url:tk.url,amt:g.amt,tx:rec.tx}}
/* forfait de minutes des réunions vidéo (api/_mtw.js) : les minutes sont ajoutées toutes seules quand FedaPay confirme le paiement */
async function startMin(g,origin){const sid=g.by.slice(2);if(!(g.amt>=100))throw Object.assign(new Error('amount'),{code:'amount'});
  const tx=unwrap(await api('POST','/transactions',{description:`Cauriva · ${g.min} minutes de réunion vidéo · ${String(g.name||sid).slice(0,60)}`,amount:g.amt,currency:{iso:'XOF'},
    callback_url:origin+'/api/pay',custom_metadata:{sid,kind:'mt',min:g.min}}));
  if(!tx.id)throw new Error('no_id');const tk=await api('POST','/transactions/'+tx.id+'/token');if(!tk.url)throw new Error('no_url');
  const rec={tx:String(tx.id),kind:'mt',by:g.by,sid,name:String(g.name||'').slice(0,60),min:g.min,amt:g.amt,env:ENV(),t:Date.now(),st:'att',ref:String(tx.reference||'')};
  await L.kv1('HSET','bf:fpay',rec.tx,JSON.stringify(rec));return{url:tk.url,amt:g.amt,tx:rec.tx}}
/* vérifie une transaction auprès de FedaPay et active l'offre une seule fois ; renvoie 'ok', 'wait' ou 'no' */
async function settle(txid){txid=String(txid||'').replace(/\D/g,'').slice(0,20);if(!txid||!ready())return'no';
  const raw=await L.kv1('HGET','bf:fpay',txid);if(!raw)return'no';const rec=JSON.parse(raw);if(rec.st==='ok')return'ok';if(rec.st==='no')return'no';
  let tx;try{tx=unwrap(await api('GET','/transactions/'+txid))}catch(e){return'wait'}
  const st=String(tx.status||''),cur=String((tx.currency&&tx.currency.iso)||tx.currency_iso||'XOF').toUpperCase();
  if(!PAID.includes(st)){if(['declined','canceled','cancelled','refunded','expired'].includes(st)){rec.st='no';rec.why=st;rec.rt=Date.now();await L.kv1('HSET','bf:fpay',txid,JSON.stringify(rec));return'no'}return'wait'}
  if(String(tx.id)!==txid||Math.round(+tx.amount||0)<rec.amt||cur!=='XOF')return'wait';
  /* une seule activation, même si le webhook et le retour de la boutique arrivent en même temps */
  if(!+(await L.kv1('HSETNX','bf:fpdone',txid,String(Date.now()))))return'ok';
  const r=await L.getShop(rec.sid),now=Date.now();
  if(rec.kind==='cw'){const CW=require('./_cw.js');rec.ref=String(tx.reference||rec.ref||'');
    if(CW.WID_RE.test(String(rec.wid||'')))await CW.credit(rec.wid,rec.amt,'top','Recharge FedaPay'+(rec.env==='live'?'':' (test)'),rec.ref);
    rec.st='ok';rec.rt=now;await L.kv1('HSET','bf:fpay',txid,JSON.stringify(rec));
    const q={id:'f'+txid,kind:'cw',wid:rec.wid,sid:rec.sid,cid:rec.cid,shop:rec.name+' (livreur'+(rec.shop?' · '+rec.shop:'')+')',tel:rec.tel,plan:'',months:0,mons:[],amt:rec.amt,ref:rec.ref,how:'FedaPay'+(rec.env==='live'?'':' (test)')+' · recharge automatique',t:rec.t,st:'ok',rt:now};
    await L.kv1('HSET','bf:payreq',q.id,JSON.stringify(q));
    try{await require('./_push.js').pushTo(rec.cid,{title:'💳 Portefeuille rechargé',body:'+'+rec.amt+' sur votre portefeuille Cauriva.',url:'/livreur',tag:'cw'})}catch(e){}
    return'ok'}
  if(rec.kind==='mt'){const test=rec.env!=='live',by=rec.by||'s:'+rec.sid,per=by[0]==='p';rec.ref=String(tx.reference||rec.ref||'');await require('./_mtw.js').credit(by,rec.min,{p:rec.amt,ref:rec.ref,test});
    rec.st='ok';rec.rt=now;await L.kv1('HSET','bf:fpay',txid,JSON.stringify(rec));
    const q={id:'f'+txid,sid:rec.sid,shop:per?String(rec.name||'Compte').slice(0,60)+' (Cauriva Réunion)':String((r&&r.name)||'').slice(0,80),tel:String((r&&r.tel)||'').slice(0,80),kind:'mt',plan:'',months:0,mons:[],min:rec.min,amt:rec.amt,ref:rec.ref,how:'FedaPay'+(test?' (test)':'')+' · '+rec.min+' minutes de réunion',t:rec.t,st:'ok',rt:now};
    await L.kv1('HSET','bf:payreq',q.id,JSON.stringify(q));
    try{await require('./_push.js').pushTo(rec.sid,{title:'🎥 Minutes ajoutées',body:rec.min+' minutes de réunion sont prêtes à être utilisées.',url:per?'/reunion?app=1':'/pro',tag:'mtw',kind:'cli'},per?'bf:mpush':'bf:spush')}catch(e){}
    return'ok'}
  if(rec.kind==='ord'){await require('./_esc.js').paid(rec,tx);rec.st='ok';rec.rt=now;rec.ref=String(tx.reference||rec.ref||'');await L.kv1('HSET','bf:fpay',txid,JSON.stringify(rec));return'ok'}
  if(rec.kind==='memb'){const E=require('./_earn.js'),share=E.r2(rec.amt*(Math.max(0,Math.min(100,+rec.pct||0)))/100);await require('./_dm.js').paid(rec);
    await E.credit(rec.cr,share,'memb',(rec.from||'Un fan')+' devient membre de votre chaîne ('+rec.months+' mois, '+rec.amt+' payés, votre part '+(+rec.pct||0)+' %)',String(tx.reference||rec.ref||''));
    rec.st='ok';rec.rt=now;rec.share=share;rec.ref=String(tx.reference||rec.ref||'');await L.kv1('HSET','bf:fpay',txid,JSON.stringify(rec));
    const q={id:'f'+txid,sid:rec.cr,shop:'⭐ '+String(rec.to||'').slice(0,70),tel:'',kind:'membre',plan:'',months:rec.months,mons:[],amt:rec.amt,share,ref:rec.ref,how:'FedaPay'+(rec.env==='live'?'':' (test)')+' · membre de chaîne ('+rec.months+' mois, part du créateur '+share+')',t:rec.t,st:'ok',rt:now};
    await L.kv1('HSET','bf:payreq',q.id,JSON.stringify(q));return'ok'}
  if(rec.kind==='gift'){const E=require('./_earn.js'),share=E.r2(rec.amt*(Math.max(0,Math.min(100,+rec.pct||0)))/100);
    await E.credit(rec.sid,share,'gift',(rec.from||'Un spectateur')+' : '+rec.gn+' pendant un live ('+rec.amt+' payés, votre part '+(+rec.pct||0)+' %)',String(tx.reference||rec.ref||''));
    await E.liveNote(rec.lid,(rec.from||'Un spectateur')+' a envoyé '+rec.gn+' !');
    rec.st='ok';rec.rt=now;rec.share=share;rec.ref=String(tx.reference||rec.ref||'');await L.kv1('HSET','bf:fpay',txid,JSON.stringify(rec));
    const q={id:'f'+txid,sid:rec.sid,shop:'🎁 '+String(rec.to||'').slice(0,70),tel:'',kind:'cadeau',plan:'',months:0,mons:[],amt:rec.amt,share,ref:rec.ref,how:'FedaPay'+(rec.env==='live'?'':' (test)')+' · cadeau en live ('+rec.gn.trim()+', part du créateur '+share+')',t:rec.t,st:'ok',rt:now};
    await L.kv1('HSET','bf:payreq',q.id,JSON.stringify(q));return'ok'}
  if(rec.kind==='vb'){/* vidéo mise en avant : la durée payée s'ajoute à une mise en avant déjà en cours */
    let cur=null;try{cur=JSON.parse(await L.kv1('HGET','bf:vsp',rec.vid)||'null')}catch(e){}const on=cur&&+cur.until>now,from=on?+cur.until:now;
    await L.kv1('HSET','bf:vsp',rec.vid,JSON.stringify({until:from+rec.days*L.DAY,days:rec.days+(on?+cur.days||0:0),t:now,by:'fedapay',paid:rec.amt}));
    await L.kv1('HDEL','bf:vreq',rec.vid);await L.kv1('DEL','bf:vfeed1');
    if(r){r.log=[...(r.log||[]),{t:now,m:`Paiement FedaPay reçu (${rec.amt}${tx.reference?' · réf. '+tx.reference:''}) : vidéo mise en avant ${rec.days} jour${rec.days>1?'s':''}`}].slice(-30);await L.putShop(r)}
    rec.st='ok';rec.rt=now;rec.ref=String(tx.reference||rec.ref||'');await L.kv1('HSET','bf:fpay',txid,JSON.stringify(rec));
    let nm=(r&&r.name)||'',tl=(r&&r.tel)||'';if(!r&&/^c_/.test(String(rec.sid))){try{const c=JSON.parse(await L.kv1('HGET','bf:vcr',rec.sid)||'null');if(c){nm='🎥 '+(c.name||'Créateur');tl=c.tel||''}}catch(e){}}
    const q={id:'f'+txid,sid:rec.sid,shop:String(nm).slice(0,80),tel:String(tl).slice(0,80),kind:'pub',plan:'',months:0,mons:[],days:rec.days,vid:rec.vid,amt:rec.amt,ref:rec.ref,how:'FedaPay'+(rec.env==='live'?'':' (test)')+' · mise en avant',t:rec.t,st:'ok',rt:now};
    await L.kv1('HSET','bf:payreq',q.id,JSON.stringify(q));return'ok'}
  if(r){r.plan=rec.plan;r.status='active';r.exp=Math.max(now,r.exp||0)+rec.months*30*L.DAY;
    r.log=[...(r.log||[]),{t:now,m:`Paiement FedaPay reçu (${rec.amt}${tx.reference?' · réf. '+tx.reference:''}) : abonnement ${PN[rec.plan]||rec.plan} activé pour ${rec.months} mois`}].slice(-30);await L.putShop(r)}
  rec.st='ok';rec.rt=now;rec.ref=String(tx.reference||rec.ref||'');await L.kv1('HSET','bf:fpay',txid,JSON.stringify(rec));
  /* visible dans l'onglet Revenus du super administrateur, avec les paiements déjà traités */
  const q={id:'f'+txid,sid:rec.sid,shop:String((r&&r.name)||'').slice(0,80),tel:String((r&&r.tel)||'').slice(0,80),kind:'abo',plan:rec.plan,months:rec.months,mons:[],amt:rec.amt,ref:rec.ref,how:'FedaPay'+(rec.env==='live'?'':' (test)'),t:rec.t,st:'ok',rt:now};
  await L.kv1('HSET','bf:payreq',q.id,JSON.stringify(q));return'ok'}
/* signature du webhook : en-tête X-FEDAPAY-SIGNATURE « t=…,s=… », HMAC SHA-256 de « t.corps » avec le secret du webhook */
function sigOk(rawBody,header,tol=600){const sec=WH();if(!sec)return true;let t=-1;const S=[];
  for(const it of String(header||'').split(',')){const i=it.indexOf('='),k=it.slice(0,i).trim(),v=it.slice(i+1).trim();if(k==='t')t=parseInt(v,10);else if(k==='s')S.push(v)}
  if(t<0||!S.length||Math.abs(Date.now()/1000-t)>tol)return false;
  const exp=L.crypto.createHmac('sha256',sec).update(`${t}.${rawBody}`,'utf8').digest('hex');return S.some(s=>L.same(s,exp))}
/* type de paiement, pour renvoyer au bon endroit : abonnement (Pro), mise en avant d'une boutique (Pro) ou d'un créateur (Marché) */
const kindOf=async txid=>{try{const o=JSON.parse(await L.kv1('HGET','bf:fpay',String(txid||'').replace(/\D/g,'').slice(0,20))||'null');return o&&o.kind==='vb'&&/^c_/.test(String(o.sid||''))?'vbc':o&&o.kind||'abo'}catch(e){return'abo'}};
const status=()=>({key:ready(),env:ENV(),wh:!!WH(),try:L.fpTry()});
const recOf=async txid=>{try{return JSON.parse(await L.kv1('HGET','bf:fpay',String(txid||'').replace(/\D/g,'').slice(0,20))||'null')}catch(e){return null}};
module.exports={api,startMin,startCw,startOrder,recOf,startGift,startMemb,kindOf,ready,start,startBoost,settle,sigOk,status,price,ENV};
