/* Cauriva Go · gestion de flotte : reversement automatique aux propriétaires par FedaPay · © 2026 MESMIN — Tous droits réservés
   Éteint par défaut. Il faut : flotte.rev et flotte.auto allumés par le Super admin, la clé FedaPay réelle (sk_live_…), et un numéro MTN, Moov ou Celtiis du Bénin donné par le propriétaire.
   Jamais dans la version d'essai, jamais avec une clé d'essai : un faux envoi ne doit pas passer pour un vrai.
   Un ordre (rvo) garde sa place d'un passage à l'autre : new (somme mise de côté) → cre (créé chez FedaPay, rien n'est parti) → go (envoi demandé) → ok | no (échec : la somme revient) | dou (doute : une personne vérifie).
   L'envoi n'est demandé qu'une seule fois. Si la réponse se perd, on interroge FedaPay ; on ne redemande jamais. Doc : docs.fedapay.com (payouts, merchant_reference). */
const L=require('./_lib.js'),C=require('./_flotte_calc.js'),FP=require('./_fedapay.js');
/* une seule opération : un seul ordre ouvert par propriétaire, jamais plus que la somme gardée */
const TAKE="--flotte-rev-take\nif redis.call('HEXISTS',KEYS[2],ARGV[1])==1 then return 0 end local b=tonumber(redis.call('HGET',KEYS[1],ARGV[1]) or '0') if b<tonumber(ARGV[2]) then return -1 end redis.call('HINCRBYFLOAT',KEYS[1],ARGV[1],'-'..ARGV[2]) redis.call('HSET',KEYS[2],ARGV[1],ARGV[3]) redis.call('HSET',KEYS[3],ARGV[3],ARGV[4]) return 1";
/* fin d'un ordre, une seule fois ; ARGV[4] : somme à rendre au compte du propriétaire (0 si l'argent est parti) */
const DONE="--flotte-rev-done\nif redis.call('HGET',KEYS[2],ARGV[1])~=ARGV[2] then return 0 end redis.call('HDEL',KEYS[2],ARGV[1]) redis.call('HSET',KEYS[3],ARGV[2],ARGV[3]) if tonumber(ARGV[4])>0 then redis.call('HINCRBYFLOAT',KEYS[1],ARGV[1],ARGV[4]) end return 1";
const MODE={mtn:'mtn_open',moov:'moov',celtiis:'sbin'},MIN=500,HOLD=864e5,LOST=36e5;
module.exports=X=>{const{K,J,toH,money,TRY}=X,cfg=()=>(L.moneyNow()||{}).flotte||{};
const on=()=>!TRY()&&!!cfg().rev&&!!cfg().auto&&FP.ready()&&FP.ENV()==='live';
/* 01 23 45 67 89 → +2290123456789 ; tout autre numéro reste au reversement à la main */
const num=m=>{const d=String((m||{}).num||'').replace(/\D/g,'').replace(/^(00)?229/,'');return/^01\d{8}$/.test(d)?'+229'+d:''};
const keys=()=>[K('rv'),K('rvu'),K('rvo')],save=r=>L.kv1('HSET',K('rvo'),r.id,JSON.stringify(r));
const un=j=>{const p=(j&&(j['v1/payout']||j.payout))||j||{};return Array.isArray(p)?p[0]||{}:p};
async function open(O,now){const m=O.momo||{},n=num(m);if(!n||!MODE[m.op]||now-(m.t||0)<HOLD)return null;const amt=Math.floor(+(await L.kv1('HGET',K('rv'),O.id))||0),d=C.day(now);if(amt<MIN)return null;if(!(await L.kv1('SET',K('rvd:'+O.id+':'+d),'1','NX','EX','172800')))return null;
  const r={id:L.rnd(10),o:O.id,name:O.name,amt,num:n,op:m.op,nm:m.nm,t:now,st:'new'};return+(await L.kv1('EVAL',TAKE,'3',...keys(),O.id,String(amt),r.id,JSON.stringify(r)))===1?r:null}
async function end(O,r,st,why,ref){Object.assign(r,{st,why:why||'',rt:Date.now(),...(ref?{ref}:{})});if(+(await L.kv1('EVAL',DONE,'3',...keys(),r.o,r.id,JSON.stringify(r),st==='no'?String(r.amt):'0'))!==1)return false;
  await L.kv1('RPUSH',K('j:'+r.o),JSON.stringify({t:Date.now(),a:st==='ok'?'rv':'rvno',by:{r:'auto',n:'Cauriva'},amt:r.amt,why:r.ref||why||''}));if(O)await toH(O.h,st==='ok'?{title:'💸 Cauriva vous a reversé '+money(r.amt),body:'Sur le '+r.num+(r.ref?'. Référence '+r.ref:''),tag:'frv'}:{title:'Reversement non passé',body:money(r.amt)+' restent gardés pour vous. Vérifiez votre numéro Mobile Money.',tag:'frv'},'own');return true}
/* fait avancer un ordre d'autant d'étapes que possible */
async function step(O,r,now){if(r.st==='dou')return;
  if(r.st==='new'){const ref='CVF-'+r.id;let p=null;/* déjà créé lors d'un passage coupé ? */
    if(r.try)try{p=un(await FP.api('GET','/payouts/merchant/'+ref))}catch(e){if(e.status!==404)return}
    if(!p||!p.id){r.try=(r.try||0)+1;await save(r);try{p=un(await FP.api('POST','/payouts',{amount:r.amt,currency:{iso:'XOF'},mode:MODE[r.op],merchant_reference:ref,description:'Cauriva · versements de flotte',customer:{firstname:r.nm,lastname:r.nm,phone_number:{number:r.num,country:'BJ'}}}))}catch(e){if(e.status>=400&&e.status<500)await end(O,r,'no','refus '+e.status);return}}
    if(!p.id||Math.round(+p.amount)!==r.amt){r.st='dou';r.why='montant différent';await save(r);return}r.fid=String(p.id);r.st='cre';await save(r)}
  /* « go » est écrit avant la demande : même si tout s'arrête ici, elle ne sera pas refaite */
  if(r.st==='cre'){if(!on())return;r.st='go';r.gt=now;await save(r);try{await FP.api('PUT','/payouts/start',{payouts:[{id:+r.fid,phone_number:{number:r.num,country:'BJ'}}]})}catch(e){r.err=e.status||'réseau';await save(r)}}
  if(r.st==='go'){let p;try{p=un(await FP.api('GET','/payouts/'+r.fid))}catch(e){return}const s=String(p.status||'');if(String(p.id)!==r.fid)return;
    if(s==='sent')await end(O,r,'ok','',String(p.reference||r.fid));else if(s==='failed')await end(O,r,'no',String(p.last_error_code||'échec'));else if(s==='pending'&&now-r.gt>LOST){r.st='dou';r.why='envoi demandé, sans confirmation';await save(r)}}}
/* passage régulier : les ordres commencés se terminent même si l'interrupteur vient d'être éteint ; aucun nouvel ordre avant 8 h */
async function run(V,now=Date.now()){if(TRY()||!FP.ready())return 0;const by={};for(const O of V)by[O.id]=O;let n=0;const u=await L.kv1('HGETALL',K('rvu'))||[];
  const go=async r=>{if(!(await L.kv1('SET',K('rvl:'+r.id),'1','NX','EX','100')))return;try{await step(by[r.o],r,now);n++}catch(e){console.error('reversement',e&&e.message)}finally{await L.kv1('DEL',K('rvl:'+r.id))}};
  for(let i=0;i<u.length;i+=2){const r=J(await L.kv1('HGET',K('rvo'),u[i+1]));if(r)await go(r)}
  if(on()&&C.hm(now)>='08:00')for(const O of V)if(!O.moi){const r=await open(O,now).catch(()=>null);if(r)await go(r)}return n}
/* une personne tranche un ordre en doute, après avoir regardé son compte FedaPay */
async function settle(V,id,ok,ref){const r=J(await L.kv1('HGET',K('rvo'),String(id||'')));if(!r||r.st!=='dou')return false;return end(V.find(O=>O.id===r.o),r,ok?'ok':'no',ok?'':'vérifié : rien envoyé',ref)}
const list=async()=>{const u=await L.kv1('HVALS',K('rvu'))||[],o=[];for(const i of u){const r=J(await L.kv1('HGET',K('rvo'),i));if(r)o.push({id:r.id,name:r.name,amt:r.amt,num:r.num,st:r.st,t:r.t,why:r.why||''})}return o};
const busy=async o=>!!(+(await L.kv1('HEXISTS',K('rvu'),o)));
return{on,run,settle,list,busy}};
