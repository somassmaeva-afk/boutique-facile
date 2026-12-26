/* Cauriva Go · gestion de flotte : versement prélevé dans le portefeuille du conducteur · © 2026 MESMIN — Tous droits réservés
   Le portefeuille est celui de api/_cw.js (un seul par conducteur, rechargé par FedaPay ou Mobile Money). Rien ne marche sans quatre accords :
   l'interrupteur du Super admin (bf:money → flotte.wal), le portefeuille allumé (cw.on), un contrat accepté qui prévoit le prélèvement (k.wal), et le portefeuille relié par le chauffeur avec son code (a.w).
   - wd (hash)  : prélèvement → montant ; écrit dans la même opération que le solde : un versement ne peut pas être prélevé deux fois. « r:… » : remboursement
   - rv (hash)  : propriétaire → argent gardé par Cauriva, à lui reverser. Aucun reversement automatique : le Super admin le note quand il est fait.
   - nogo (hash): portefeuille → le chauffeur ne prend pas de nouvelle course tant que son versement manque ; une course déjà commencée se termine toujours
   Parc de Cauriva (O.moi, choisi par le Super admin) : l'argent reste chez Cauriva. Parc d'un autre propriétaire : il faut aussi l'interrupteur du reversement (flotte.rev), à allumer seulement avec les autorisations.
   En cas de panne (réseau, base, tâche planifiée), rien n'est décidé : pas de prélèvement, donc pas de blocage.
   Version d'essai : portefeuille fictif à part, jamais l'argent réel. */
const L=require('./_lib.js'),C=require('./_flotte_calc.js'),CW=require('./_cw.js');
/* flotte-wal : une seule opération pour vérifier, retirer, marquer et écrire l'historique */
const PULL="--flotte-wal-pull\nlocal d=redis.call('HGET',KEYS[3],ARGV[1]) if d then return {2,d} end local b=tonumber(redis.call('HGET',KEYS[1],'b') or '0') local m=tonumber(ARGV[2]) if b-tonumber(ARGV[5])<m then return {-1,tostring(b)} end redis.call('HINCRBYFLOAT',KEYS[1],'b',tostring(-m)) redis.call('HSET',KEYS[3],ARGV[1],ARGV[2]) redis.call('HINCRBYFLOAT',KEYS[4],ARGV[3],ARGV[2]) redis.call('RPUSH',KEYS[2],ARGV[4]) return {1,ARGV[2]}";
const PUSH="--flotte-wal-push\nlocal d=redis.call('HGET',KEYS[3],ARGV[1]) if not d then return {0,'0'} end if redis.call('HSETNX',KEYS[3],'r:'..ARGV[1],d)==0 then return {2,d} end redis.call('HINCRBYFLOAT',KEYS[1],'b',d) redis.call('HINCRBYFLOAT',KEYS[4],ARGV[3],'-'..d) redis.call('RPUSH',KEYS[2],ARGV[4]) return {1,d}";
module.exports=X=>{const{K,J,no,edO,edL,getO,mine,led,cur,receipt,money,toDrv,TRY,hTel}=X;
const wk=w=>TRY()?K('cw:'+w):'bf:cw:'+w,hk=w=>TRY()?K('cwh:'+w):'bf:cwh:'+w;
const on=()=>TRY()||!!((L.moneyNow()||{}).flotte||{}).wal&&CW.cfg().on;
/* prélèvement permis pour ce parc ? */
const ok=O=>TRY()||on()&&(!!O.moi||!!((L.moneyNow()||{}).flotte||{}).rev);
const bal=async w=>Math.round(+(await L.kv1('HGET',wk(w),'b'))||0),pend=async w=>TRY()?[]:CW.pending(w);
/* un numéro par échéance et par rang : le même tant que son reçu n'est pas écrit, donc jamais deux retraits pour un reçu */
const pidOf=(aid,d,n)=>L.sha('flotte:'+aid+':'+d+(n?':'+n:'')).slice(0,16);
/* keep : commission de la course en cours, laissée de côté : la commission passe toujours avant le versement */
const pull=(w,o,pid,amt,note,keep)=>L.kv1('EVAL',PULL,'4',wk(w),hk(w),K('wd'),K('rv'),pid,String(amt),o,JSON.stringify({t:Date.now(),k:'flt',amt:-amt,note}),String(keep||0));
const refund=(w,o,p)=>L.kv1('EVAL',PUSH,'4',wk(w),hk(w),K('wd'),K('rv'),p.id,'',o,JSON.stringify({t:Date.now(),k:'flt',amt:p.amt,note:'Versement annulé par le propriétaire'}));
const isW=a=>{const k=cur(a,C.day(Date.now()));return!a.end&&!!a.w&&!!k&&!!k.ok&&!!k.wal};
/* prélève tout ce qui est dû et prévu au contrat, du plus ancien au plus récent. Réponse : {got, short:{d,amt,b}|null, st} */
async function charge(O,a,now=Date.now()){if(!ok(O)||!isW(a))return null;const today=C.day(now),l=await led(a.id),B=C.book(a,l.pay,now,0),V={};for(const k of a.k)V[k.v]=k;
  for(const p of l.pay)if(p.how==='wal'&&p.cor)await refund(p.w||a.w,O.id,p);
  if(B.pend)return{got:0,short:null,st:'pend'};
  /* un prélèvement annulé aujourd'hui n'est pas repris avant demain : le propriétaire a le temps d'annuler aussi l'échéance */
  if(l.pay.some(p=>p.how==='wal'&&p.of&&C.day(p.t)===today))return{got:0,short:null,st:'man'};let got=0,short=null,st='';const keep=TRY()?0:await require('./_ride.js').hold((O.drv[a.did]||{}).tel);
  for(const x of B.D){const k=V[x.v]||{},left=x.amt-x.paid;if(x.d>today||!(left>0)||!k.wal||x.d<C.day(k.ok.t)||(x.d===today&&C.hm(now)<'05:00'))continue;const pid=pidOf(a.id,x.d,l.pay.filter(p=>p.how==='wal'&&p.d===x.d).length);
    const[r,v]=await pull(a.w,O.id,pid,left,'Versement du '+x.d.split('-').reverse().join('/')+' · '+O.name,keep);if(+r===-1){short={d:x.d,amt:left,b:Math.round(+v||0)};break}
    const amt=Math.round(+v),no0=await receipt(O.id,now);let rec=null;await edL(a.id,O.id,(l,log)=>{rec=null;if(l.pay.some(p=>p.id===pid))return false;const t=Date.now();rec={id:pid,amt,how:'wal',ref:'',w:a.w,d:x.d,st:'ok',t,by:{r:'auto',n:'Portefeuille'},ok:{t,by:'Portefeuille'},no:no0};l.pay.push(rec);log('wal',{by:{r:'auto',n:'Cauriva'},g:a.id,x:(O.drv[a.did]||{}).name,amt,no:no0})});got+=amt;if(rec)await toDrv(O,a,{title:'✅ Versement prélevé : '+money(amt),body:'Reçu '+no0+'. Bonne route !',tag:'fp'})}
  return{got,short,st}}
const nogo=(a,x)=>a.w?x?L.kv1('HSET',K('nogo'),a.w,JSON.stringify({a:a.id,t:Date.now(),need:x.amt})):L.kv1('HDEL',K('nogo'),a.w):0;
/* une nouvelle course est-elle refusée ? Une erreur de lecture ne bloque jamais */
async function stop(w){if(!w||TRY()||!on())return false;try{return!!(+(await L.kv1('HEXISTS',K('nogo'),w)))}catch(e){return false}}
const view=async(O,a)=>{const k=a.k.filter(z=>z.ok).pop(),q=a.k.filter(z=>!z.ok).pop();if(!ok(O)||a.end||!((k||{}).wal||(q||{}).wal))return null;if(!a.w)return{link:0};const M=L.moneyNow(),mm=M.momo&&M.momo.on&&M.momo.num?{name:M.momo.name,num:M.momo.num,holder:M.momo.holder}:null;return{link:1,b:await bal(a.w),pend:(await pend(a.w)).length,stop:+(await L.kv1('HEXISTS',K('nogo'),a.w))||0,...(TRY()?{t:1}:{fp:CW.fpOK()?1:0,mm})}};
const A={
  /* le chauffeur relie son portefeuille Cauriva Go avec le code secret de son compte de conducteur : personne d'autre ne peut le faire à sa place */
  async f_wal(b){const Q=await mine(b);if(!ok(Q.O))no('waloff',403);if(!Q.a.k.some(k=>k.wal))no('state',409);if(await L.limited('fl:wal:'+Q.a.id,8,3600))no('too_many',429);const r=TRY()?{wid:'i'+Q.h.slice(0,24)}:await require('./_ride.js').check(Q.O.drv[Q.a.did].tel,String(b.pin||''));if(!r)no('walnone',404);if(r.bad)no('pin',403);
    const O=await edO(Q.O.id,(O,log)=>{O.asg[Q.a.id].w=r.wid;log('wal1',{by:Q.by,g:Q.a.id,x:Q.by.n})});return X.detail(O,O.asg[Q.a.id],1)},
  /* il retire son accord quand il veut ; le propriétaire est prévenu */
  async f_walx(b){const Q=await mine(b);if(!Q.a.w)no('state',409);await nogo(Q.a,null);const O=await edO(Q.O.id,(O,log)=>{delete O.asg[Q.a.id].w;log('wal0',{by:Q.by,g:Q.a.id,x:Q.by.n})});await X.toOwn(O,{title:'💳 Prélèvement arrêté',body:Q.by.n+' a retiré l’accès à son portefeuille.',tag:'fw'});return X.detail(O,O.asg[Q.a.id],1)},
  async f_top(b,ip,req){const Q=await mine(b),w=Q.a.w,amt=Math.round(+b.amt||0);if(!ok(Q.O)||!w)no('waloff',403);if(!(amt>=100&&amt<=1e6))no('amt');if(await L.limited('cwt:'+w,10,86400))no('too_many',429);
    if(TRY()){await L.kv1('HINCRBYFLOAT',wk(w),'b',String(amt));await after(w);const O=await getO(Q.O.id);return X.detail(O,O.asg[Q.a.id],1)}
    const c=await require('./_ride.js').check(Q.O.drv[Q.a.did].tel),C0={cid:c&&c.pid||'',sid:'',name:Q.by.n,tel:Q.O.drv[Q.a.did].tel};
    if(b.fp){if(!CW.fpOK())no('waloff',403);const host=String(req.headers['x-forwarded-host']||req.headers.host||'').split(',')[0].trim();if(!/^[\w.-]+(:\d+)?$/.test(host))no('state');const j=await require('./_fedapay.js').startCw({...C0,wid:w,amt},(/^localhost(:\d+)?$/.test(host)?'http':'https')+'://'+host);return{url:j.url}}
    const x=await CW.topAsk(w,C0,'Conducteur de flotte',b);if(x.err)no(x.err==='open'?'topopen':x.err);return X.detail(Q.O,Q.a,1)}
};
/* argent arrivé dans le portefeuille : on prélève tout de suite, et le démarrage revient */
async function after(w){if(!on())return;const v=(await L.kv1('HVALS',K('o'))||[]).map(x=>J(x)).filter(Boolean);for(const O of v)for(const a of Object.values(O.asg||{}))if(a.w===w&&!a.end)await run(O,a)}
let settle=async()=>{},bar=async()=>{};
async function run(O,a,now=Date.now()){const r=await charge(O,a,now);if(!r)return null;if(r.got||(!r.short&&r.st!=='pend'&&r.st!=='man'))await settle(O,a);if(r.short)await bar(O,a,r.short,now);return r}
async function sweep(O,now){if(!ok(O))return 0;let n=0;for(const a of Object.values(O.asg||{}))if(isW(a))try{const r=await run(O,a,now);if(r&&r.got)n++}catch(e){console.error('prélèvement',e&&e.message)}return n}
return{A,ok,on,run,sweep,after,stop,view,refund,nogo,bal,pend,isW,hook:(f,g)=>{settle=f;bar=g}}};
