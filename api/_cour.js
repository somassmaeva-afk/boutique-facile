/* Boutique Facile · création d'un livreur pour une boutique : par la boutique (api/ops.js) ou par le Super admin (api/_disp.js)
   © 2026 MESMIN — Tous droits réservés */
const L=require('./_lib.js');
const ABC='ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newCode=()=>{let c='';for(let i=0;i<10;i++)c+=ABC[L.crypto.randomInt(0,ABC.length)];return c};
const cKey=c=>L.sha('cour:'+c);
/* S : {ns,sid} · d : {name,tel,ind} ; ind : livreur indépendant de l'annuaire, sa plaque est reprise et ses notes le suivent d'une boutique à l'autre */
async function add(S,d,shop){const code=newCode(),cid='c'+L.rnd(6),x={cid,sid:S.sid,ns:S.ns,name:d.name,tel:d.tel,t:Date.now(),kh:cKey(code)};
  let IR=null;if(/^[0-9a-f]{64}$/.test(String(d.ind||''))){try{IR=JSON.parse(await L.kv1('HGET','bf:indep',d.ind)||'null')}catch(e){}if(IR){x.pl=IR.pl||'';x.ind=d.ind;IR.cids=[...new Set([...(IR.cids||[]),cid])].slice(-50);await L.kv1('HSET','bf:indep',d.ind,JSON.stringify(IR))}}
  await L.pipe([['HSET','bf:cour',x.kh,JSON.stringify(x)],['HSET',S.ns+':cour',cid,JSON.stringify(x)]]);
  if(IR)try{await require('./_ride.js').invite(d.ind,code,await shop())}catch(e){}return{x,code}}
module.exports={newCode,cKey,add};
