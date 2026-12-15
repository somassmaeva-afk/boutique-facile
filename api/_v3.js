/* Vague 3 : créneaux de livraison, points relais, commande pour un proche, panier commun, livreurs indépendants */
const isO=x=>x&&typeof x==='object'&&!Array.isArray(x);
const s=(v,n)=>String(v==null?'':v).replace(/[\u0000-\u001f<>]/g,' ').trim().slice(0,n);
const SLOTS=[['matin','Matin (8 h – 12 h)'],['midi','Midi (12 h – 15 h)'],['aprem','Après-midi (15 h – 18 h)'],['soir','Soir (18 h – 21 h)']];
/* créneaux proposés par la boutique : m.slots={on,k:[...],days} */
function slotsOf(m){const c=isO(m&&m.slots)?m.slots:null;if(!c||!c.on)return null;const k=(Array.isArray(c.k)?c.k:[]).filter(x=>SLOTS.some(z=>z[0]===x));if(!k.length)return null;
  return{list:SLOTS.filter(z=>k.includes(z[0])).map(([k,l])=>({k,l})),days:Math.max(0,Math.min(6,Math.round(+c.days||0)))}}
/* points relais : m.relays=[{id,name,adr,fee}] */
function relaysOf(m){return(Array.isArray(m&&m.relays)?m.relays:[]).filter(r=>isO(r)&&/^r[\w-]{1,20}$/.test(String(r.id||''))&&s(r.name,60).length>=2).slice(0,20).map(r=>({id:String(r.id),name:s(r.name,60),adr:s(r.adr,120),fee:Math.max(0,Math.round(+r.fee||0))}))}
const ymd=t=>new Date(t).toISOString().slice(0,10);
/* le créneau choisi par le client : jour entre aujourd'hui et aujourd'hui + days (un jour de marge pour les fuseaux) */
function slotPick(m,q){const S=slotsOf(m);if(!S||!isO(q))return null;const k=String(q.k||''),d=String(q.d||''),z=S.list.find(x=>x.k===k);if(!z||!/^\d{4}-\d{2}-\d{2}$/.test(d))return null;
  const now=Date.now();if(d<ymd(now-864e5)||d>ymd(now+(S.days+1)*864e5))return null;return{d,k,l:z.l}}
function relayPick(m,id){return relaysOf(m).find(r=>r.id===String(id||''))||null}
/* commande pour un proche : la personne qui reçoit, et qui paie */
function forOf(q){if(!isO(q))return null;const name=s(q.name,60),tel=s(q.tel,30).replace(/[^\d+ ]/g,'');if(name.length<2||tel.replace(/\D/g,'').length<8)return null;return{name,tel,pay:q.pay==='moi'?'moi':'lui',msg:s(q.msg,140)}}
module.exports={SLOTS,slotsOf,relaysOf,slotPick,relayPick,forOf,s,isO};
