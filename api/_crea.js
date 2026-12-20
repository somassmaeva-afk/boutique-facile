/* Boutique Facile · rémunération des créateurs (suite) : commission sur les ventes (affiliation), cagnotte mensuelle des vues,
   programme de lancement des créateurs, paliers d'abonnés · © 2026 MESMIN — Tous droits réservés
   Tout ce qui coûte de l'argent ou fait payer quelqu'un est ÉTEINT par défaut : Super admin › Vidéos › Gains des créateurs.
   Clés :
   bf:affp             boutiques qui acceptent les créateurs : boutique → % de commission (0 = non)
   bf:affq             ventes amenées par un créateur, en attente de la remise : « boutique|commande » → {c, vid, amt, pct, t}
   bf:affd:<aaaa-mm>   ventes remises : « boutique|commande » → {c, sid, amt, pct, com (dû par la boutique), cr (part du créateur), t}
   bf:affs:<créateur>  total des ventes amenées et des commissions gagnées (hash : n, ca, gain)
   bf:vpm:<aaaamm>     vues payées du mois par créateur (base de la cagnotte)
   bf:vpoolp:<aaaamm>  cagnotte du mois déjà partagée {t, tot, n, prog}
   bf:vprog            programme de lancement : créateur → {t, name}
   bf:vpal:<chaîne>    paliers d'abonnés atteints : palier → date
   bf:vfreeb:<chaîne>  jours de mise en avant offerts par les paliers, pas encore utilisés */
const L=require('./_lib.js');
const isO=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const s=(x,n)=>String(x==null?'':x).replace(/[\u0000-\u001f]/g,' ').trim().slice(0,n);
const CR_RE=/^c_[0-9a-f]{16}$/,SID_RE=/^[\w-]{4,40}$/,MON_RE=/^\d{6}$/;
const E=()=>require('./_earn.js');
const PALS=[1000,10000,100000,1000000];
const monOf=(t=Date.now())=>new Date(t).toISOString().slice(0,7).replace('-','');
const prevMon=()=>{const n=new Date();return monOf(Date.UTC(n.getUTCFullYear(),n.getUTCMonth()-1,15))};

/* réglages par défaut (rangés avec les autres réglages des vidéos, bf:vcfg) */
function fix(C,c){c=isO(c)?c:{};
  C.aff={on:false,share:80,max:20,...(isO(c.aff)?c.aff:{})};        /* share : part du créateur dans la commission (%) ; max : commission la plus haute qu'une boutique peut offrir */
  C.pool={on:false,amt:0,pct:30,subs:500,vids:3,...(isO(c.pool)?c.pool:{})}; /* amt : montant fixe du mois ; pct : part des mises en avant payées du mois ; conditions : abonnés, vidéos du mois */
  C.prog={on:false,amt:15000,need:12,max:50,...(isO(c.prog)?c.prog:{})};   /* bonus du mois pour les créateurs du programme qui publient assez */
  C.pal={on:true,days:3,...(isO(c.pal)?c.pal:{})};                  /* paliers : badge et mise en avant offerte (ne coûte rien) */
  return C}
function adminCfg(C,b){const n=(v,lo,hi,d)=>{const x=Math.round(+String(v).replace(',','.'));return isFinite(x)?Math.max(lo,Math.min(hi,x)):d};
  if(isO(b.aff)){const x=b.aff;if(x.on!=null)C.aff.on=!!x.on;if(x.share!=null)C.aff.share=n(x.share,0,100,80);if(x.max!=null)C.aff.max=n(x.max,1,50,20)}
  if(isO(b.pool)){const x=b.pool;if(x.on!=null)C.pool.on=!!x.on;if(x.amt!=null)C.pool.amt=n(x.amt,0,1e9,0);if(x.pct!=null)C.pool.pct=n(x.pct,0,100,30);if(x.subs!=null)C.pool.subs=n(x.subs,0,1e7,500);if(x.vids!=null)C.pool.vids=n(x.vids,0,100,3)}
  if(isO(b.prog)){const x=b.prog;if(x.on!=null)C.prog.on=!!x.on;if(x.amt!=null)C.prog.amt=n(x.amt,0,1e7,15000);if(x.need!=null)C.prog.need=n(x.need,1,100,12);if(x.max!=null)C.prog.max=n(x.max,1,1000,50)}
  if(isO(b.pal)){const x=b.pal;if(x.on!=null)C.pal.on=!!x.on;if(x.days!=null)C.pal.days=n(x.days,0,30,3)}}

/* ---------- affiliation : la boutique choisit sa commission, le créateur montre ses articles, il gagne à la remise ---------- */
async function pctOf(sid){return Math.max(0,Math.min(50,+(await L.kv1('HGET','bf:affp',sid))||0))}
async function pctAll(){const a=await L.kv1('HGETALL','bf:affp')||[],m={};for(let i=0;i<a.length;i+=2){const p=+a[i+1]||0;if(p>0)m[a[i]]=p}return m}
async function setPct(sid,p,C){p=Math.max(0,Math.min(+C.aff.max||20,Math.round(+p||0)));if(p>0)await L.kv1('HSET','bf:affp',sid,String(p));else await L.kv1('HDEL','bf:affp',sid);return p}
/* articles que les créateurs peuvent montrer : boutiques ouvertes à la commission, articles en stock ; recherche par mot */
async function items(q,C){const P=await pctAll(),ids=Object.keys(P);if(!ids.length)return[];const F=await require('./market.js').buildAll(),SH={};(F.shops||[]).forEach(x=>{SH[x.id]=x});
  const w=String(q||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
  return(F.items||[]).filter(i=>P[i.s]&&SH[i.s]&&i.avail>0&&i.price>0&&(!w||(String(i.name||'')+' '+SH[i.s].name).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').includes(w)))
    .slice(0,400).sort((a,b)=>(P[b.s]-P[a.s])||(b.price-a.price)).slice(0,60)
    .map(i=>({s:i.s,id:i.id,name:i.name,price:i.price,img:i.img||'',cur:SH[i.s].cur,shop:SH[i.s].name,city:SH[i.s].city||'',pct:Math.min(P[i.s],+C.aff.max||20),gain:Math.floor(i.price*Math.min(P[i.s],+C.aff.max||20)/100*(+C.aff.share||0)/100)}))}
/* commande passée depuis la vidéo d'un créateur qui montre l'article : retenue jusqu'à la remise */
async function onOrder(sid,order,vat,getVid,pidsOf,C){if(!C.aff.on||!isO(vat)||!order)return;const pct=Math.min(await pctOf(sid),+C.aff.max||20);if(!(pct>0))return;const per={};
  for(const l of order.items||[]){const vid=String(vat[l.pid]||'');if(!/^v[0-9a-f]{12}$/.test(vid))continue;const v=await getVid(vid);
    if(!v||!CR_RE.test(String(v.sid))||!pidsOf(v).some(x=>x.s===sid&&x.p===l.pid))continue;const k=v.sid+'|'+vid;per[k]=(per[k]||0)+Math.round((+l.qty||0)*(+l.price||0))}
  const ks=Object.keys(per);if(!ks.length)return;const[k]=ks.sort((a,b)=>per[b]-per[a]),[c,vid]=k.split('|');  /* une seule commission par commande : le créateur qui a amené le plus */
  await L.kv1('HSET','bf:affq',sid+'|'+order.id,JSON.stringify({c,vid,amt:per[k],pct,t:Date.now()}))}
/* ventes en attente : payées au créateur quand la commande est remise ou livrée, oubliées si elle est refusée ou trop ancienne */
async function settle(force){if(!force&&!(await L.kv1('SET','bf:afflk','1','NX','EX','300')))return 0;const a=await L.kv1('HGETALL','bf:affq')||[];if(!a.length)return 0;
  const C=await require('./video.js').vcfg(),by={};for(let i=0;i<a.length&&i<4000;i+=2){let x=null;try{x=JSON.parse(a[i+1])}catch(e){}const[sid,oid]=String(a[i]).split('|');if(!isO(x)||!sid||!oid){await L.kv1('HDEL','bf:affq',a[i]);continue}(by[sid]=by[sid]||[]).push({key:a[i],oid,...x})}
  let n=0;for(const sid of Object.keys(by)){const r=await L.getShop(sid);if(!r||!r.ns){for(const x of by[sid])if(Date.now()-x.t>60*L.DAY)await L.kv1('HDEL','bf:affq',x.key);continue}
    let O=null;try{O=JSON.parse(await L.kv1('HGET',r.ns+':d',sid+'_orders')||'null')}catch(e){}const OL=O&&Array.isArray(O.list)?O.list.filter(isO):[];
    for(const x of by[sid]){const o=OL.find(z=>z.id===x.oid),st=o?o.st:'';
      if(st==='remise'||st==='livree'){const com=Math.round(x.amt*x.pct/100),cr=Math.floor(com*(+C.aff.share||0)/100),mon=new Date(o.done||Date.now()).toISOString().slice(0,7);
        if(!(await L.kv1('HSETNX','bf:affd:'+mon,x.key,JSON.stringify({c:x.c,sid,vid:x.vid,amt:x.amt,pct:x.pct,com,cr,t:Date.now()})))){await L.kv1('HDEL','bf:affq',x.key);continue}
        await L.pipe([['EXPIRE','bf:affd:'+mon,String(800*L.DAY)],['HDEL','bf:affq',x.key],['HINCRBY','bf:affs:'+x.c,'n','1'],['HINCRBY','bf:affs:'+x.c,'ca',String(Math.round(x.amt))],['HINCRBY','bf:affs:'+x.c,'gain',String(cr)]]);
        if(cr>0)await E().credit(x.c,cr,'aff','Commission sur une vente ('+x.pct+' %) : '+s(r.name,40),x.key);n++}
      else if(st==='refusee'||st==='echec'||st==='annulee'||(!o&&Date.now()-x.t>2*L.DAY)||Date.now()-x.t>60*L.DAY)await L.kv1('HDEL','bf:affq',x.key)}}
  return n}
/* commissions dues par chaque boutique, par mois (onglet Revenus du super administrateur) : {sid: {'aaaa-mm': montant}} */
async function dues(mons){const out={};for(const m of mons){const a=await L.kv1('HGETALL','bf:affd:'+m)||[];for(let i=0;i<a.length;i+=2){try{const x=JSON.parse(a[i+1]);if(isO(x)&&x.sid){const o=out[x.sid]=out[x.sid]||{};o[m]=(o[m]||0)+(+x.com||0)}}catch(e){}}}return out}
async function mine(c){const a=await L.kv1('HGETALL','bf:affs:'+c)||[],o={n:0,ca:0,gain:0};for(let i=0;i<a.length;i+=2)o[a[i]]=+a[i+1]||0;
  const q=await L.kv1('HGETALL','bf:affq')||[];let wait=0;for(let i=0;i<q.length;i+=2){try{const x=JSON.parse(q[i+1]);if(x&&x.c===c)wait++}catch(e){}}return{...o,wait}}

/* ---------- cagnotte mensuelle des vues : un montant décidé à l'avance, partagé selon les vues payées (vérifiées) du mois ---------- */
const countView=(sid,D)=>L.pipe([['HINCRBY','bf:vpm:'+String(D).slice(0,6),sid,'1'],['EXPIRE','bf:vpm:'+String(D).slice(0,6),String(120*L.DAY)]]).catch(()=>{});
/* argent des mises en avant payées pendant le mois (FedaPay ou paiement déclaré et validé) */
async function boostRev(m){const a=await L.kv1('HGETALL','bf:payreq')||[];let t=0;for(let i=0;i<a.length;i+=2){try{const q=JSON.parse(a[i+1]);if(isO(q)&&q.kind==='pub'&&q.st==='ok'&&monOf(q.rt||q.t)===m)t+=+q.amt||0}catch(e){}}return t}
/* calcul de la cagnotte d'un mois : qui touche combien (aperçu, rien n'est versé) */
async function poolPlan(m,X){const C=await X.cfg();m=MON_RE.test(String(m||''))?String(m):prevMon();const CR=await X.crAll(),a=await L.kv1('HGETALL','bf:vpm:'+m)||[],PV={};for(let i=0;i<a.length;i+=2)PV[a[i]]=+a[i+1]||0;
  const ids=Object.keys(CR),subs=ids.length?await L.pipe(ids.map(id=>['SCARD','bf:vsub:'+id])):[],SUB={};ids.forEach((id,i)=>SUB[id]=+subs[i]||0);
  const y=+m.slice(0,4),mo=+m.slice(4)-1,t0=Date.UTC(y,mo,1),t1=Date.UTC(y,mo+1,1),nv={};
  for(const id of ids){const I=await X.shIdx(id);let n=0;for(const vid of I.ids.slice(-200)){const v=await X.getVid(vid);if(v&&v.t>=t0&&v.t<t1)n++}nv[id]=n}
  const rev=await boostRev(m),tot=C.pool.on?Math.floor((+C.pool.amt||0)+rev*(+C.pool.pct||0)/100):0;
  const ok=ids.filter(id=>!CR[id].ban&&(PV[id]||0)>0&&SUB[id]>=(+C.pool.subs||0)&&nv[id]>=(+C.pool.vids||0)),sum=ok.reduce((x,id)=>x+PV[id],0);
  const P=await progAll(),prog=C.prog.on?Object.keys(P).filter(id=>CR[id]&&!CR[id].ban&&nv[id]>=(+C.prog.need||12)):[];
  const rows=ids.filter(id=>PV[id]||P[id]).map(id=>({id,name:CR[id].name||'',views:PV[id]||0,subs:SUB[id],vids:nv[id],ok:ok.includes(id)?1:0,pool:sum&&ok.includes(id)?Math.floor(tot*PV[id]/sum):0,prog:prog.includes(id)?(+C.prog.amt||0):0,inProg:P[id]?1:0})).sort((x,y)=>(y.pool+y.prog)-(x.pool+x.prog));
  const done=await L.kv1('GET','bf:vpoolp:'+m);return{m,cur:monOf(),rev,tot,sum,rows,done:done?JSON.parse(done):null,cfg:{pool:C.pool,prog:C.prog}}}
/* versement de la cagnotte d'un mois terminé (une seule fois par mois) */
async function poolPay(m,X){const P=await poolPlan(m,X);if(P.m>=P.cur)return{err:'month'};if(P.done)return{err:'done'};
  if(!(await L.kv1('SET','bf:vpoolp:'+P.m,JSON.stringify({t:Date.now(),wip:1}),'NX')))return{err:'done'};let tot=0,n=0;
  for(const r of P.rows){if(r.pool>0){await E().credit(r.id,r.pool,'pool','Cagnotte des vues de '+P.m.slice(4)+'/'+P.m.slice(0,4)+' ('+r.views+' vues payées)','pool'+P.m);tot+=r.pool;n++}
    if(r.prog>0){await E().credit(r.id,r.prog,'prog','Bonus du programme créateurs ('+r.vids+' vidéos en '+P.m.slice(4)+'/'+P.m.slice(0,4)+')','prog'+P.m);tot+=r.prog;n++}}
  await L.kv1('SET','bf:vpoolp:'+P.m,JSON.stringify({t:Date.now(),tot,n}));return{ok:1,tot,n}}
async function progAll(){const a=await L.kv1('HGETALL','bf:vprog')||[],m={};for(let i=0;i<a.length;i+=2){try{m[a[i]]=JSON.parse(a[i+1])}catch(e){m[a[i]]={}}}return m}
async function progSet(id,on,C){if(!CR_RE.test(String(id||'')))return{err:'id'};if(on){const P=await progAll();if(!P[id]&&Object.keys(P).length>=(+C.prog.max||50))return{err:'full'};await L.kv1('HSET','bf:vprog',id,JSON.stringify({t:Date.now()}))}else await L.kv1('HDEL','bf:vprog',id);return{ok:1}}

/* ---------- paliers d'abonnés : badge sur la chaîne, mise en avant offerte, alerte au créateur ---------- */
async function palier(own,n,C){if(!C.pal||!C.pal.on||!SID_RE.test(String(own||'')))return;const p=PALS.filter(x=>n>=x).pop();if(!p)return;
  if(!(+(await L.kv1('HSETNX','bf:vpal:'+own,String(p),String(Date.now())))))return;
  if(+C.pal.days>0)await L.kv1('INCRBY','bf:vfreeb:'+own,String(Math.round(+C.pal.days)));
  try{const PU=require('./_push.js'),msg={kind:'shop',title:'🏆 '+p.toLocaleString('fr-FR')+' abonnés !',body:'Bravo ! Votre chaîne a passé un palier.'+(+C.pal.days>0?' Une mise en avant de '+C.pal.days+' jours vous est offerte.':''),url:CR_RE.test(own)?'/marche?v=crea':'/pro',tag:'pal-'+own,ttl:86400};
    const subs=await PU.subsOf(own,'bf:spush').catch(()=>[]);await Promise.all((subs||[]).filter(x=>x.r!=='v').map(x=>{const{r,who,...sub}=x;return PU.send1(sub,msg).catch(()=>0)}))}catch(e){}}
async function palOf(ids){ids=ids.filter(x=>SID_RE.test(String(x||'')));if(!ids.length)return{};const r=await L.pipe(ids.map(id=>['HKEYS','bf:vpal:'+id])),m={};ids.forEach((id,i)=>{const k=(r[i]||[]).map(Number).filter(Boolean);if(k.length)m[id]=Math.max(...k)});return m}
/* mise en avant offerte par un palier : prend les jours disponibles (renvoie le nombre de jours pris, 0 sinon) */
async function useFree(sid,days){const have=+(await L.kv1('GET','bf:vfreeb:'+sid))||0;if(have<=0)return 0;const d=Math.min(have,Math.max(1,days||have));const left=+(await L.kv1('DECRBY','bf:vfreeb:'+sid,String(d)));if(left<0){await L.kv1('INCRBY','bf:vfreeb:'+sid,String(d));return 0}return d}
const freeOf=async sid=>Math.max(0,+(await L.kv1('GET','bf:vfreeb:'+sid))||0);

module.exports={fix,adminCfg,pctOf,setPct,items,onOrder,settle,dues,mine,countView,poolPlan,poolPay,progAll,progSet,palier,palOf,useFree,freeOf,PALS};
