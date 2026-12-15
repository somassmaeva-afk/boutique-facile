/* Boutique Facile · parrainage · © 2026 MESMIN — Tous droits réservés
   Client : chaque client a un code. Un ami qui arrive par son lien et passe sa première commande la fait compter ;
     quand cette commande est remise, le client et son ami gagnent chacun 50 points de fidélité (comptés dans Marché).
   Commerçant : chaque boutique a un code. Une boutique inscrite par son lien et ouverte sur le Marché
     lui donne une mise en avant gratuite de 3 jours (utilisée quand les mises en avant deviennent payantes).
   bf:refc:<code>  = {k:'c', d:empreinte du téléphone} ou {k:'s', sid:boutique}
   bf:ref:<code>   = filleuls : « boutique|commande » → {t, ok} (client) ou « s|boutique » → {t} (commerçant)
   bf:refd:<empr.> = ce téléphone a déjà été parrainé (une seule première commande comptée par téléphone)
   bf:refu:<sid>   = mises en avant offertes déjà utilisées par la boutique */
const L=require('./_lib.js');
const isO=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const RE=/^[A-Z2-9]{6}$/,DID=/^[0-9a-f]{16,40}$/,ABC='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PTS=50,MAX=200,BOOST_DAYS=3;
const devH=d=>L.sha('dev:'+d).slice(0,24);
const gen=()=>{let c='';for(let i=0;i<6;i++)c+=ABC[L.crypto.randomInt(0,ABC.length)];return c};
async function get(c){if(!RE.test(String(c||'')))return null;try{const o=JSON.parse(await L.kv1('GET','bf:refc:'+c)||'null');return isO(o)?o:null}catch(e){return null}}
async function create(o){for(let i=0;i<8;i++){const c=gen();if(await L.kv1('SET','bf:refc:'+c,JSON.stringify({...o,t:Date.now()}),'NX'))return c}return''}
async function kids(c){const a=await L.kv1('HGETALL','bf:ref:'+c)||[],out=[];for(let i=0;i<a.length;i+=2){let x={};try{x=JSON.parse(a[i+1])||{}}catch(e){}out.push({f:String(a[i]),...(isO(x)?x:{})})}return out}

/* commande passée sur le Marché avec un code d'ami : comptée si c'est la première fois pour ce téléphone */
async function onOrder(q,sid,order){const c=String(q.ref||''),d=String(q.d||'');if(!RE.test(c)||!DID.test(d)||!order)return 0;
  const R=await get(c);if(!R||R.k!=='c')return 0;const dh=devH(d);if(R.d===dh)return 0;
  if(+(await L.kv1('HLEN','bf:ref:'+c)||0)>=MAX)return 0;
  if(!await L.kv1('SET','bf:refd:'+dh,c,'NX'))return 0;
  await L.kv1('HSET','bf:ref:'+c,sid+'|'+order.id,JSON.stringify({t:order.t||Date.now()}));return 1}

/* état des amis invités par un client : remises (points gagnés), en cours, annulées */
async function clientState(c,shopData){const E=await kids(c),by={};E.forEach(x=>{const[sid,oid]=x.f.split('|');if(sid&&oid)(by[sid]=by[sid]||[]).push({...x,oid})});
  let ok=0,wait=0,no=0;const done=[];
  await Promise.all(Object.keys(by).slice(0,60).map(async sid=>{const list=by[sid];if(list.every(x=>x.ok)){ok+=list.length;return}let O=[];try{const d=await shopData(sid);O=(d&&d.O&&d.O.list)||[]}catch(e){}
    for(const x of list){if(x.ok){ok++;continue}const o=O.find(y=>isO(y)&&y.id===x.oid),st=o?o.st:'';
      if(st==='remise'||st==='livree'){ok++;done.push(x)}else if(!o||st==='refusee'||(st==='nouvelle'&&Date.now()-(o.t||0)>2*L.DAY))no++;else wait++}}));
  /* une commande remise reste comptée pour toujours, même quand la boutique fait le ménage dans ses commandes */
  if(done.length)await L.pipe(done.map(x=>['HSET','bf:ref:'+c,x.f,JSON.stringify({t:x.t||0,ok:1})]));
  return{n:E.length,ok,wait,no,pts:PTS}}

/* boutique inscrite avec le code d'une autre boutique */
async function onShop(c,sid){if(!RE.test(String(c||'')))return 0;const R=await get(c);if(!R||R.k!=='s'||R.sid===sid)return 0;
  if(+(await L.kv1('HLEN','bf:ref:'+c)||0)>=MAX)return 0;await L.kv1('HSET','bf:ref:'+c,'s|'+sid,JSON.stringify({t:Date.now()}));return 1}

/* état des boutiques invitées : ouvertes sur le Marché = une mise en avant offerte chacune */
async function shopState(r){const c=r&&r.refc;if(!RE.test(String(c||'')))return{code:'',list:[],ok:0,used:0,left:0,days:BOOST_DAYS};
  const E=(await kids(c)).filter(x=>x.f.startsWith('s|')).slice(0,MAX),ids=E.map(x=>x.f.slice(2));
  const on=ids.length?await L.pipe(ids.map(id=>['HGET','bf:mk:idx',id])):[],recs=ids.length?await L.pipe(ids.map(id=>['HGET','bf:shops',id])):[];
  const list=E.map((x,i)=>{let n='';try{n=String((JSON.parse(recs[i]||'null')||{}).name||'').slice(0,60)}catch(e){}return{name:n||'Boutique',t:x.t||0,on:!!on[i]}}).sort((a,b)=>b.t-a.t);
  const ok=list.filter(x=>x.on).length,used=+(await L.kv1('GET','bf:refu:'+r.id)||0);return{code:c,list,ok,used,left:Math.max(0,ok-used),days:BOOST_DAYS}}

/* une mise en avant offerte est prise : true si la boutique en avait une */
async function useBoost(sid){const r=await L.getShop(sid);if(!r)return false;const S=await shopState(r);if(S.left<1)return false;
  const n=+(await L.kv1('INCR','bf:refu:'+sid)||0);if(n>S.ok){await L.kv1('DECR','bf:refu:'+sid);return false}return true}

module.exports={RE,DID,PTS,BOOST_DAYS,devH,get,create,onOrder,clientState,onShop,shopState,useBoost};
