/* Boutique Facile · gains des créateurs du Marché : solde, historique, versements par Mobile Money · © 2026 MESMIN — Tous droits réservés
   - bf:bal:<créateur>  (hash, montants atomiques) : b = solde disponible, h = gains bloqués (vérification), tot = total gagné, pend = versements demandés en attente, out = total versé
   - bf:earnh:<créateur> (zset, score = date de déblocage) : gains bloqués {i, amt, t, k} ; ils passent seuls dans le solde disponible à leur date,
     sauf si l'équipe les annule avant (triche prouvée)
   - bf:earn:<créateur> (liste) : historique, le plus récent à la fin : {t, k:'views'|'gift'|'payout'|'back'|'cancel', amt, note, ref, rel (date de déblocage d'un gain bloqué)}
   - bf:payout          (hash) : demandes de versement {id, sid, name, num, op, holder, amt, t, st:'att'|'ok'|'no', ref, why, rt}
   Tout l'argent qui entre (abonnements, mises en avant, cadeaux) est aussi rangé dans bf:payreq, l'onglet « Revenus » du super administrateur. */
const L=require('./_lib.js');
const isO=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const s=(x,n)=>String(x==null?'':x).replace(/[\u0000-\u001f]/g,' ').trim().slice(0,n);
const r2=n=>Math.round((+n||0)*100)/100;
async function bal(sid){await release(sid).catch(()=>{});const a=await L.kv1('HGETALL','bf:bal:'+sid)||[],o={b:0,h:0,tot:0,pend:0,out:0};for(let i=0;i<a.length;i+=2)o[a[i]]=r2(a[i+1]);
  if(o.h>0){const nx=await L.kv1('ZRANGE','bf:earnh:'+sid,'0','0','WITHSCORES')||[];if(nx[1])o.hn=+nx[1]}return o}
/* gains bloqués arrivés à leur date : passent dans le solde disponible (ZREM garantit qu'un gain n'est débloqué qu'une fois) */
async function release(sid){const K='bf:earnh:'+sid,due=await L.kv1('ZRANGEBYSCORE',K,'-inf',String(Date.now()))||[];
  for(const m of due){if(!(+(await L.kv1('ZREM',K,m))))continue;let x=null;try{x=JSON.parse(m)}catch(e){}const amt=r2(x&&x.amt);if(!(amt>0))continue;
    await L.pipe([['HINCRBYFLOAT','bf:bal:'+sid,'h',String(-amt)],['HINCRBYFLOAT','bf:bal:'+sid,'b',String(amt)]])}}
/* triche prouvée : les gains bloqués sont annulés, et le solde disponible aussi si all ; une demande de versement en attente est refusée */
async function cancel(sid,why,all){let n=0;const K='bf:earnh:'+sid;for(const m of await L.kv1('ZRANGE',K,'0','-1')||[]){if(!(+(await L.kv1('ZREM',K,m))))continue;let x=null;try{x=JSON.parse(m)}catch(e){}const amt=r2(x&&x.amt);if(!(amt>0))continue;
    n+=amt;await L.pipe([['HINCRBYFLOAT','bf:bal:'+sid,'h',String(-amt)],['HINCRBYFLOAT','bf:bal:'+sid,'tot',String(-amt)]])}
  if(all){for(const p of(await all_()).filter(p=>p.sid===sid&&p.st==='att'))await settle(p.id,false,'','Gains annulés : '+s(why,120));
    const b=r2((await L.kv1('HGET','bf:bal:'+sid,'b'))||0);if(b>0){n+=b;await L.pipe([['HINCRBYFLOAT','bf:bal:'+sid,'b',String(-b)],['HINCRBYFLOAT','bf:bal:'+sid,'tot',String(-b)]])}}
  n=r2(n);if(n>0)await log(sid,{k:'cancel',amt:-n,note:'Gains annulés par l’équipe : '+s(why,120)});return n}
async function log(sid,e){await L.pipe([['RPUSH','bf:earn:'+sid,JSON.stringify({t:Date.now(),...e})],['LTRIM','bf:earn:'+sid,'-300','-1']])}
async function history(sid,n=60){const raw=await L.kv1('LRANGE','bf:earn:'+sid,String(-n),'-1')||[],out=[];for(const x of raw){try{out.push(JSON.parse(x))}catch(e){}}return out.reverse()}
/* gain crédité : vues payées, part d'un cadeau */
/* days > 0 : le gain reste bloqué ce nombre de jours (vérification des vues) avant d'être disponible */
async function credit(sid,amt,k,note,ref,days){amt=r2(amt);if(!(amt>0))return 0;days=Math.max(0,+days||0);
  if(days>0){const rel=Date.now()+days*L.DAY;await L.pipe([['HINCRBYFLOAT','bf:bal:'+sid,'h',String(amt)],['HINCRBYFLOAT','bf:bal:'+sid,'tot',String(amt)],['ZADD','bf:earnh:'+sid,String(rel),JSON.stringify({i:L.rnd(4),amt,t:Date.now(),k})]]);
    await log(sid,{k,amt,note:s(note,120),rel,...(ref?{ref:s(ref,60)}:{})});return amt}
  await L.pipe([['HINCRBYFLOAT','bf:bal:'+sid,'b',String(amt)],['HINCRBYFLOAT','bf:bal:'+sid,'tot',String(amt)]]);await log(sid,{k,amt,note:s(note,120),...(ref?{ref:s(ref,60)}:{})});return amt}
/* demande de versement : le montant est réservé tout de suite (il ne peut pas être demandé deux fois) */
async function ask(sid,name,o,min){await release(sid).catch(()=>{});const amt=Math.floor(+o.amt||0),num=String(o.num||'').replace(/\D/g,'').replace(/^00/,'');if(!(amt>=min))return{err:'min'};if(num.length<8||num.length>15)return{err:'num'};
  const open=(await all()).find(p=>p.sid===sid&&p.st==='att');if(open)return{err:'open'};
  const left=+(await L.kv1('HINCRBYFLOAT','bf:bal:'+sid,'b',String(-amt)));if(left<-0.001){await L.kv1('HINCRBYFLOAT','bf:bal:'+sid,'b',String(amt));return{err:'bal'}}
  await L.kv1('HINCRBYFLOAT','bf:bal:'+sid,'pend',String(amt));const own=String(o.own||'').replace(/\D/g,''),p={id:'p'+L.rnd(5),sid,name:s(name,80),num,op:s(o.op,20),holder:s(o.holder,60),amt,t:Date.now(),st:'att',...(own&&own!==num?{nd:1}:{})};
  await L.kv1('HSET','bf:payout',p.id,JSON.stringify(p));await log(sid,{k:'payout',amt:-amt,note:'Versement demandé sur +'+num});return{p}}
const all_=()=>all();
async function all(){const a=await L.kv1('HGETALL','bf:payout')||[],out=[];for(let i=0;i<a.length;i+=2){try{const p=JSON.parse(a[i+1]);if(isO(p))out.push(p)}catch(e){}}return out.sort((x,y)=>y.t-x.t)}
/* le super administrateur a envoyé l'argent (référence Mobile Money gardée) ou refuse (le montant revient au solde) */
async function settle(id,ok,ref,why){let p=null;try{p=JSON.parse(await L.kv1('HGET','bf:payout',id)||'null')}catch(e){}if(!p||p.st!=='att')return null;
  await L.kv1('HINCRBYFLOAT','bf:bal:'+p.sid,'pend',String(-p.amt));
  if(ok){p.st='ok';p.ref=s(ref,60);await L.kv1('HINCRBYFLOAT','bf:bal:'+p.sid,'out',String(p.amt));await log(p.sid,{k:'paid',amt:0,note:'Versement envoyé : '+p.amt+' sur +'+p.num,ref:p.ref})}
  else{p.st='no';p.why=s(why,160);await L.kv1('HINCRBYFLOAT','bf:bal:'+p.sid,'b',String(p.amt));await log(p.sid,{k:'back',amt:p.amt,note:'Versement refusé'+(p.why?' : '+p.why:'')+', montant rendu'})}
  p.rt=Date.now();await L.kv1('HSET','bf:payout',p.id,JSON.stringify(p));return p}
/* message dans le fil du live (cadeau reçu) */
async function liveNote(lid,text){if(!/^l[0-9a-f]{12}$/.test(String(lid||'')))return;const i=await L.kv1('INCR','bf:lvcn:'+lid);
  await L.pipe([['RPUSH','bf:lvc:'+lid,JSON.stringify({i,n:'🎁',x:s(text,160),t:Date.now(),o:1,g:1})],['LTRIM','bf:lvc:'+lid,'-200','-1']])}
module.exports={bal,release,cancel,credit,history,ask,all,settle,liveNote,r2};
