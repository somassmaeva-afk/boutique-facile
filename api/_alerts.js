/* Boutique Facile · alertes sonores sur les téléphones (même application fermée) · © 2026 MESMIN — Tous droits réservés
   - boutique (propriétaire et vendeurs) : nouvelle commande, rappel tant qu'elle n'est pas acceptée ou refusée, commande en retard,
     course refusée par un livreur, problème signalé par un client ;
   - livreur : nouvelle course (déjà envoyée par la boutique), rappel tant qu'elle n'est pas acceptée ;
   - client : commande acceptée, prête, en route, livreur arrivé, remise, refusée.
   Les rappels sont envoyés par « tick », appelé toutes les 5 minutes (tâche planifiée GitHub, gratuite) et au passage par les applications. */
const L=require('./_lib.js'),PU=require('./_push.js');
const isO=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const s=(x,n)=>String(x==null?'':x).replace(/[\u0000-\u001f]/g,' ').trim().slice(0,n);
const CUR={XOF:'FCFA',XAF:'FCFA'};
const money=(n,c)=>Math.round(+n||0).toLocaleString('fr-FR').replace(/[  ]/g,' ')+' '+(CUR[c]||c||'FCFA');
const dur=m=>m<60?m+' min':m<1440?Math.floor(m/60)+' h'+(m%60?' '+String(m%60).padStart(2,'0'):''):Math.floor(m/1440)+' j';
const OPEN=['nouvelle','acceptee','prete','livraison','remise'];
const ST={nouvelle:'Sans réponse',acceptee:'En préparation',prete:'Prête, pas encore partie',livraison:'En livraison',remise:'Livrée, pas encaissée'};
async function shopInfo(ns){try{const T=JSON.parse(await L.kv1('HGET',ns+':d','team')||'null');const h=T&&T.shop;return{name:s(h&&h.name,80),cur:s(h&&h.cur||'XOF',4)}}catch(e){return{name:'',cur:'XOF'}}}
/* ---------- boutique ---------- */
const toShop=(sid,m)=>PU.pushTo(sid,{kind:'shop',url:'/pro#commandes',ttl:6*3600,...m},'bf:spush').catch(()=>0);
const qx=n=>String(Math.round((+n||0)*1000)/1000).replace('.',',');
function newOrder(sid,o,sh){const it=(o.items||[]),txt=it.slice(0,2).map(i=>qx(i.qty)+' × '+s(i.name,40)).join(', ')+(it.length>2?' +'+(it.length-2):'');
  return toShop(sid,{title:'🛎️ Nouvelle commande '+o.no,body:[s(o.client&&o.client.name,60),txt,money(o.total,sh.cur),o.mode==='livraison'?'Livraison':o.mode==='expe'?'📦 Expédition vers '+s(o.client&&o.client.adr,80):'Retrait en boutique'].join(' · ')+'\nTouchez pour accepter.',tag:'o-'+o.id})}
/* ---------- client ---------- */
function cliMsg(o,ev,shop){const no=o.no||'',sn=shop||'la boutique',c=isO(o.cour)?s(o.cour.name,60):'';
  switch(ev){
    case'acceptee':{const m=o.ready?Math.round((o.ready-Date.now())/6e4):0;return{title:'✅ Commande '+no+' acceptée',body:sn+' prépare votre commande'+(m>=5?', prête dans '+dur(Math.round(m/5)*5)+' environ':'')+'.'}}
    case'prete':return o.mode==='livraison'?{title:'📦 Commande '+no+' prête',body:'Elle part bientôt en livraison.'}:{title:'🛍️ Commande '+no+' prête',body:'Venez la retirer chez '+sn+'. Montrez votre code ou votre QR code.'};
    case'livraison':return{title:'🛵 Votre commande est en route',body:(c?c+' vous apporte':'Le livreur apporte')+' la commande '+no+'. Préparez le paiement et votre code.'};
    case'cacc':return{title:'🛵 Un livreur pour votre commande',body:(c||'Le livreur')+' a accepté de livrer la commande '+no+'.'};
    case'arrive':return{title:'📍 Votre livreur est arrivé',body:(c||'Le livreur')+' est devant chez vous avec la commande '+no+'.'};
    case'remise':case'livree':return{title:'🎉 Commande '+no+' remise',body:'Merci pour votre achat chez '+sn+' !'};
    case'refusee':return{title:'❌ Commande '+no+' refusée',body:sn+(o.why?' : '+s(o.why,120):' ne peut pas la préparer.')};
    case'prop':return{title:'✏️ Commande '+no+' : la boutique propose un changement',body:sn+' ne peut pas tout fournir. Touchez pour accepter ou refuser sa proposition.'};
    case'echec':return{title:'⚠️ Livraison '+no+' pas encore faite',body:'Le livreur n’a pas pu livrer. '+sn+' va vous recontacter.'}}
  return null}
/* expédition par transporteur : ses propres messages (colis parti, arrivé à l'agence) */
{const base=cliMsg;cliMsg=(o,ev,shop)=>require('./_ship.js').cliMsg(o,ev,shop)||base(o,ev,shop)}
const FINAL=['remise','livree','refusee'];
async function toClient(sid,o,ev,shop){const m=cliMsg(o,ev,shop);if(!m)return 0;const f=sid+'|'+o.id;
  const n=await PU.pushTo(f,{kind:'cli',url:'/marche?v=mine',tag:'m-'+o.id,ttl:24*3600,...m},'bf:opush').catch(()=>0);
  if(FINAL.includes(ev))await L.kv1('HDEL','bf:opush',f).catch(()=>{});return n}
/* ce qui a changé entre deux versions des commandes : une alerte par commande et par nouvelle étape */
function diff(before,after){const B=new Map(((isO(before)&&before.list)||[]).filter(isO).map(o=>[o.id,o])),ev=[];
  for(const o of(isO(after)&&after.list)||[]){if(!isO(o))continue;const b=B.get(o.id);if(!b)continue;
    if(b.st!==o.st&&['acceptee','prete','livraison','remise','livree','refusee'].includes(o.st))ev.push({o,ev:o.st});
    else if(o.st==='livraison'&&o.arr&&!b.arr)ev.push({o,ev:'arrive'});
    else if(o.st==='nouvelle'&&isO(o.prop)&&(!isO(b.prop)||b.prop.t!==o.prop.t))ev.push({o,ev:'prop'});
    /* course confiée à un livreur (ou à un autre livreur) : son téléphone sonne dès l'enregistrement, sans attendre l'application de la boutique */
    if(isO(o.cour)&&o.cour.id&&!o.cour.ok&&['acceptee','prete','livraison'].includes(o.st)&&(!isO(b.cour)||b.cour.id!==o.cour.id))ev.push({o,ev:'cour'})}
  return ev}
/* ---------- livreur : nouvelle course (une seule alerte par course et par livreur, que la demande vienne de l'enregistrement ou de la boutique) ---------- */
async function courNew(ns,sid,o,sh){if(!isO(o)||!isO(o.cour)||!/^c[0-9a-f]{12}$/.test(String(o.cour.id||'')))return 0;const cid=o.cour.id;
  const craw=await L.kv1('HGET',ns+':cour',cid);if(!craw)return 0;
  /* portefeuille du livreur trop bas pour cette course : pas d'alerte (il ne peut pas l'accepter) ; -3 le dit à la boutique */
  try{const CW=require('./_cw.js');if(CW.cfg().on){const c=JSON.parse(craw);if(c&&!(await CW.canTake(CW.widOf(c),o)))return -3}}catch(e){}
  if(!(await L.kv1('SET','bf:cnew:'+sid+'|'+o.id+'|'+cid,'1','NX','EX','86400')))return -1;
  sh=sh||await shopInfo(ns);
  const n=await PU.pushTo(cid,{kind:'cour',title:'🛵 Nouvelle course '+(o.no||''),body:[sh.name,s(o.client&&o.client.adr,120),'À encaisser : '+money(o.total,sh.cur)].filter(Boolean).join(' · '),url:'/livreur',tag:'c-'+o.id,ttl:6*3600}).catch(()=>0);
  if(!n)await L.kv1('DEL','bf:cnew:'+sid+'|'+o.id+'|'+cid).catch(()=>{});return n}
async function clientEvents(ns,sid,ev){const cr=ev.filter(e=>e.ev==='cour');ev=ev.filter(e=>e.ev!=='cour');
  if(cr.length){const sh=await shopInfo(ns);await Promise.all(cr.slice(0,20).map(e=>courNew(ns,sid,e.o,sh).catch(()=>0)))}
  if(!ev.length)return;const has=await L.kv1('HMGET','bf:opush',...ev.map(e=>sid+'|'+e.o.id))||[];const go=ev.filter((e,i)=>has[i]);if(!go.length)return;
  const sh=await shopInfo(ns);await Promise.all(go.slice(0,20).map(e=>toClient(sid,e.o,e.ev,sh.name)))}
/* ---------- rappels (toutes les 5 minutes) ---------- */
const since=o=>{const h=(Array.isArray(o.h)?o.h:[]).filter(x=>x&&x.st===o.st);return h.length?h[h.length-1].t:o.t};
async function tick(force){await L.money().catch(()=>{});
  const trial=!!process.env.VERCEL_ENV&&process.env.VERCEL_ENV!=='production';
  if(!force&&!(await L.kv1('SET',trial?'bf:tick:essai':'bf:tick','1','NX','EX','110')))return{skip:1};
  /* rapport du soir des patrons qui l'ont demandé (une fois par jour, à l'heure choisie) */
  let rep=0;if(!trial){try{rep=await require('./_plus.js').reports()}catch(e){}/* argent protégé : date d'envoi vue par le serveur, libération au bout du délai */try{await require('./_esc.js').sweep()}catch(e){}/* messages d'un litige ouvert : gardés jusqu'à la décision */try{await require('./_msg.js').keepAll()}catch(e){}}
  const ids=(await L.kv1('HKEYS','bf:mk:idx'))||[];if(!ids.length)return{shops:0,rep};
  const recs=await L.kv1('HMGET','bf:shops',...ids)||[],shops=[];
  /* version d'essai (lien de test) : seules les boutiques d'essai reçoivent les rappels, jamais les vraies boutiques */
  ids.forEach((id,i)=>{try{const r=JSON.parse(recs[i]||'null');if(r&&r.ns&&!L.isRO(r)&&(!trial||/essai|test|d[ée]mo/i.test(r.name||'')))shops.push({id,ns:r.ns})}catch(e){}});if(!shops.length)return{shops:0};
  const S=await L.settings(),now=Date.now(),od=await L.pipe(shops.map(x=>['HGET',x.ns+':d',x.id+'_orders'])),cand=[],aid=[];
  shops.forEach((x,i)=>{let O;try{O=JSON.parse(od[i]||'null')}catch(e){O=null}/* un colis expédié met des jours : pas de rappel « en retard » après l'acceptation */if(O&&Array.isArray(O.list))O={...O,list:O.list.filter(o=>!(isO(o)&&o.mode==='expe'&&o.st!=='nouvelle'))}
    for(const o of(O&&O.list)||[]){if(!isO(o)||!OPEN.includes(o.st)||now-(o.t||0)>2*L.DAY)continue;const age=Math.floor((now-since(o))/6e4),K='bf:rem:'+x.id+':'+o.id+':';
      if(o.st==='nouvelle'){if(age>=2&&!isO(o.prop))cand.push({x,o,k:'new',key:K+'new',age})}
      else if(age>(S.al[o.st]||1e9))cand.push({x,o,k:'late',key:K+'late:'+o.st,age});
      if(isO(o.cour)&&o.cour.id&&!o.cour.ok&&['acceptee','prete'].includes(o.st)){const hc=(o.h||[]).filter(h=>h&&h.st==='cour').slice(-1)[0],a2=Math.floor((now-((hc&&hc.t)||since(o)))/6e4);if(a2>=3)cand.push({x,o,k:'cour',key:K+'cour:'+o.cour.id,age:a2});if(a2>=10&&o.mode==='livraison')aid.push({x,o})}
      else if(isO(o.cref)&&!o.cour&&o.mode==='livraison'&&['acceptee','prete'].includes(o.st)&&now-(+o.cref.t||now)>=6e5)aid.push({x,o})}});
  /* livreur qui a refusé ou ne répond pas depuis 10 minutes : le Super admin peut aider la boutique */
  try{const D=require('./_disp.js');for(const z of aid.slice(0,20))await D.help(z.x.id,z.o,(await shopInfo(z.x.ns)).name,'auto')}catch(e){}
  if(!cand.length)return{shops:shops.length,sent:0};
  const st=await L.kv1('MGET',...cand.map(c=>c.key))||[],go=[];
  cand.forEach((c,i)=>{let r=null;try{r=JSON.parse(st[i]||'null')}catch(e){}const n=r?+r.n||0:0,last=r?+r.t||0:0;
    if(c.k==='late'){if(!r)go.push({...c,n})}
    else if(c.k==='new'){const gap=c.age<60?4.5:c.age<240?15:30;if(now-last>=gap*6e4)go.push({...c,n})}
    else if(n<6&&now-last>=4.5*6e4)go.push({...c,n})});
  if(!go.length)return{shops:shops.length,sent:0};
  const names={};await Promise.all([...new Set(go.map(g=>g.x.ns))].map(async ns=>{names[ns]=await shopInfo(ns)}));
  let sent=0;await Promise.all(go.slice(0,60).map(async g=>{const o=g.o,cl=s(o.client&&o.client.name,60),sh=names[g.x.ns]||{name:'',cur:'XOF'};
    if(g.k==='new')sent+=await toShop(g.x.id,{title:'🔔 Commande '+o.no+' en attente',body:cl+' attend votre réponse depuis '+dur(g.age)+' · '+money(o.total,sh.cur)+'\nTouchez pour accepter ou refuser.',tag:'o-'+o.id});
    else if(g.k==='late')sent+=await toShop(g.x.id,{title:'⏰ Commande '+o.no+' en retard',body:(ST[o.st]||o.st)+' depuis '+dur(g.age)+' · '+cl,tag:'l-'+o.id});
    else{/* portefeuille du livreur trop bas pour cette course : pas de rappel (il ne peut pas l'accepter) */
      try{const CW=require('./_cw.js');if(CW.cfg().on){const c=JSON.parse(await L.kv1('HGET',g.x.ns+':cour',o.cour.id)||'null');if(c&&!(await CW.canTake(CW.widOf(c),o)))return}}catch(e){}
      sent+=await PU.pushTo(o.cour.id,{kind:'cour',title:'🛵 Course '+o.no+' à accepter',body:(sh.name||'La boutique')+' attend votre réponse depuis '+dur(g.age)+'.\n'+s(o.client&&o.client.adr,120),url:'/livreur',tag:'c-'+o.id}).catch(()=>0)}}));
  await L.pipe(go.slice(0,60).map(g=>['SET',g.key,JSON.stringify({n:g.n+1,t:now}),'EX',String(3*86400)]));
  return{shops:shops.length,sent,due:go.length}}
module.exports={newOrder,toShop,toClient,diff,clientEvents,courNew,tick,shopInfo,money};
