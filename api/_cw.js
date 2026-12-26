/* Boutique Facile · portefeuille des livreurs · © 2026 MESMIN — Tous droits réservés
   Quand le livreur encaisse le client lui-même (espèces ou Mobile Money), Cauriva retient ses frais de service de la commande
   (commission sur les articles, part sur les frais de livraison) dans le portefeuille du livreur, au moment de la remise.
   Le livreur recharge son portefeuille par Mobile Money (référence vérifiée par le super administrateur).
   Réglages (bf:money, cw) : on · ca (retenir la commission) · da (retenir la part livraison) · keep (le livreur garde la retenue sur l'argent
   rendu à la boutique : la boutique paie ses frais ; sinon c'est une charge du livreur) · min (solde minimum pour prendre une course)
   Les frais retenus ainsi ne sont plus facturés à la boutique en fin de mois.
   - bf:cw:<portefeuille>  (hash, montants atomiques) : b = solde, in = total rechargé, ret = total retenu
   - bf:cwh:<portefeuille> (liste) : historique, le plus récent à la fin : {t, k:'top'|'ret'|'adj', amt, note, ref, no, shop}
   - bf:cwi                (hash) : portefeuille → {name, tel, shop, t} pour la liste du super administrateur
   Un livreur indépendant de l'annuaire a un seul portefeuille pour toutes ses boutiques ; sinon un portefeuille par code livreur. */
const L=require('./_lib.js');
const isO=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const s=(x,n)=>String(x==null?'':x).replace(/[\u0000-\u001f<>]/g,' ').trim().slice(0,n);
const r0=n=>Math.round(+n||0);
const DEF={on:false,ca:true,da:true,keep:true,min:0};
const cfg=()=>({...DEF,...(((L.moneyNow()||{}).cw)||{})});
const widOf=C=>C&&C.ind&&/^[0-9a-f]{64}$/.test(C.ind)?'i'+C.ind.slice(0,24):String(C&&C.cid||'');
const WID_RE=/^(i[0-9a-f]{24}|c[0-9a-f]{12})$/;
async function bal(w){const a=await L.kv1('HGETALL','bf:cw:'+w)||[],o={b:0,in:0,ret:0};for(let i=0;i<a.length;i+=2)o[a[i]]=r0(a[i+1]);return o}
async function log(w,e){await L.pipe([['RPUSH','bf:cwh:'+w,JSON.stringify({t:Date.now(),...e})],['LTRIM','bf:cwh:'+w,'-300','-1']])}
async function history(w,n=60){const raw=await L.kv1('LRANGE','bf:cwh:'+w,String(-n),'-1')||[],out=[];for(const x of raw){try{out.push(JSON.parse(x))}catch(e){}}return out.reverse()}
async function seen(w,C,shop){try{await L.kv1('HSET','bf:cwi',w,JSON.stringify({name:s(C.name,60),tel:s(C.tel,30),shop:s(shop,80),t:Date.now()}))}catch(e){}}
/* ce que Cauriva retient sur une commande remise par le livreur (rien si le client a déjà payé en ligne ou à la boutique) */
function cut(o){const C=cfg();if(!C.on||!isO(o)||!isO(o.bf)||isO(o.esc)||o.epay||(isO(o.for)&&o.for.pay==='moi'))return null;
  const ca=C.ca?r0(o.bf.ca):0,da=C.da?r0(o.bf.da):0,amt=ca+da;if(!(amt>0))return null;return{amt,ca,da,keep:C.keep?1:0}}
/* retenue au moment de la remise : appelée une seule fois, après l'enregistrement de la remise (la commande ne peut passer qu'une fois en « remise ») */
async function take(w,x,no,shop){if(!x||!(x.amt>0))return 0;await L.pipe([['HINCRBYFLOAT','bf:cw:'+w,'b',String(-x.amt)],['HINCRBYFLOAT','bf:cw:'+w,'ret',String(x.amt)]]);
  await log(w,{k:'ret',amt:-x.amt,no:s(no,20),shop:s(shop,60),note:x.note?s(x.note,120):[x.ca?'commission '+x.ca:'',x.da?'part livraison '+x.da:''].filter(Boolean).join(' + ')});return x.amt}
/* le livreur peut-il accepter ou prendre une course ? Son solde doit couvrir ce que Cauriva retiendra sur cette course
   et rester au-dessus du minimum ; avec un minimum de 0 ou plus, un portefeuille vide (0 ou moins) bloque toujours */
const okBal=(b,need)=>{const m=r0(cfg().min);return b-need>=m&&!(m>=0&&b<=0)};
async function canTake(w,o){if(!cfg().on)return true;const x=o?cut(o):null;return okBal((await bal(w)).b,x?x.amt:0)}
/* plusieurs portefeuilles d'un coup (boutique : état de ses livreurs ; rappels des courses) */
async function bals(ws){ws=[...new Set(ws.filter(w=>WID_RE.test(w)))];const out={};if(!ws.length)return out;const v=await L.pipe(ws.map(w=>['HGET','bf:cw:'+w,'b']));ws.forEach((w,i)=>out[w]=r0(v[i]));return out}
async function credit(w,amt,k,note,ref){amt=r0(amt);if(!amt)return 0;const p=[['HINCRBYFLOAT','bf:cw:'+w,'b',String(amt)]];if(k==='top'&&amt>0)p.push(['HINCRBYFLOAT','bf:cw:'+w,'in',String(amt)]);
  await L.pipe(p);await log(w,{k,amt,note:s(note,120),...(ref?{ref:s(ref,60)}:{})});
  /* chauffeur d'une flotte : son versement est prélevé dès que l'argent arrive (api/_flotte_wal.js) */
  if(amt>0)try{await require('./_flotte.js').topped(w)}catch(e){console.error('flotte',e&&e.message)}return amt}
/* ce que l'application livreur reçoit */
/* recharge en ligne par FedaPay (crédit automatique) : clé FedaPay dans Vercel et paiement en ligne allumé (rubrique 6), ou version d'essai avec une clé de test */
const fpOK=()=>{const M=L.moneyNow();return!!String(process.env.FEDAPAY_SECRET_KEY||'').trim()&&(!!(M.fpay&&M.fpay.on)||L.fpTry())};
async function pub(w){const C=cfg();if(!C.on)return null;const B=await bal(w),M=L.moneyNow();return{low:okBal(B.b,0)?0:1,b:B.b,in:B.in,ret:B.ret,min:r0(C.min),keep:C.keep?1:0,ca:C.ca?1:0,da:C.da?1:0,...(fpOK()?{fp:1}:{}),...(M.momo&&M.momo.on&&M.momo.num?{mm:1}:{})}}
/* recharge déclarée : rangée avec les autres paiements à vérifier (onglet Revenus du super administrateur) */
async function topAsk(w,C,shop,b){const M=L.moneyNow(),amt=Math.max(0,Math.min(1e7,r0(b.amt))),ref=s(b.ref,80);if(amt<100)return{err:'amt'};if(ref.length<4)return{err:'ref'};
  const open=await pending(w);if(open.length>=3)return{err:'open'};
  const q={id:'q'+L.rnd(6),kind:'cw',wid:w,sid:C.sid,cid:C.cid,shop:s(C.name,60)+' (livreur'+(shop?' · '+s(shop,60):'')+')',tel:s(C.tel,30),amt,ref,how:s(b.how||(M.momo&&M.momo.name)||'Mobile Money',40),t:Date.now(),st:'att'};
  await L.kv1('HSET','bf:payreq',q.id,JSON.stringify(q));await log(w,{k:'ask',amt:0,note:'Recharge de '+amt+' déclarée, en vérification',ref});return{q}}
async function pending(w){const a=await L.kv1('HGETALL','bf:payreq')||[],out=[];for(let i=0;i<a.length;i+=2){try{const q=JSON.parse(a[i+1]);if(isO(q)&&q.kind==='cw'&&q.wid===w&&q.st==='att')out.push({id:q.id,amt:q.amt,ref:q.ref,t:q.t})}catch(e){}}return out}
/* liste des portefeuilles pour le super administrateur */
async function list(){const a=await L.kv1('HGETALL','bf:cwi')||[],out=[];for(let i=0;i<a.length;i+=2){if(!WID_RE.test(a[i]))continue;let x={};try{x=JSON.parse(a[i+1])||{}}catch(e){}out.push({w:a[i],...x})}
  const vals=out.length?await L.pipe(out.map(x=>['HGETALL','bf:cw:'+x.w])):[];out.forEach((x,j)=>{const v=vals[j]||[];x.b=0;x.in=0;x.ret=0;for(let i=0;i<v.length;i+=2)x[v[i]]=r0(v[i+1])});
  return out.sort((x,y)=>x.b-y.b).slice(0,500)}
module.exports={okBal,bals,fpOK,DEF,cfg,widOf,WID_RE,bal,history,seen,cut,take,canTake,credit,pub,topAsk,pending,list};
