/* Boutique Facile · facture faite par le livreur à la remise · © 2026 MESMIN — Tous droits réservés
   Quand le livreur confirme la remise (code ou QR du client), le serveur crée tout de suite la vente de la boutique :
   - facture numérotée dans une série à part, « L-0001 », « L-0002 »… (bf:lseq:<boutique>), pour ne jamais tomber sur un numéro
     de la caisse, qui peut travailler hors ligne ;
   - la vente est ajoutée au mois (<boutique>_mAAAA-MM) et le stock baisse (<boutique>_products), comme une vente de la caisse ;
   - l'argent reste noté « chez le livreur » (vente.liv) jusqu'à ce que la boutique confirme l'avoir reçu ;
   - la commande garde le lien vers la facture (commande.lsale) : le livreur la montre ou l'envoie au client, l'administrateur est prévenu.
   Réglage (bf:money, linv) : on (éteint par défaut). */
const L=require('./_lib.js');
const isO=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const s=(x,n)=>String(x==null?'':x).replace(/[\u0000-\u001f]/g,' ').trim().slice(0,n);
const r4=n=>Math.round((+n||0)*1e4)/1e4;
const on=()=>!!(((L.moneyNow()||{}).linv)||{}).on;
const mkey=t=>{const d=new Date(t+3600e3);return d.getUTCFullYear()+'-'+String(d.getUTCMonth()+1).padStart(2,'0')};   /* heure de l'Afrique de l'Ouest (UTC+1) */
const rid=()=>Date.now().toString(36)+L.rnd(4);
/* lots du stock (prix d'achat) : on retire la quantité vendue des premiers lots, comme la caisse */
function lotTake(p,q){if(!Array.isArray(p.lots)||!p.lots.length)return;let left=q;for(const l of p.lots){if(left<=0)break;const t=Math.min(Math.max(0,+l.qty||0),left);l.qty=r4((+l.qty||0)-t);left=r4(left-t)}
  while(p.lots.length>1&&!(p.lots[0].qty>0))p.lots.shift()}
/* prix d'achat moyen des premiers lots (comme fifoCost de la caisse) */
function fifo(p,q){const L2=Array.isArray(p.lots)?p.lots:[];if(!L2.length)return+p.cost||0;let left=q,c=0;for(const l of L2){if(left<=0)break;const t=Math.min(Math.max(0,+l.qty||0),left);c+=t*(+l.cost||0);left=r4(left-t)}
  if(left>0)c+=left*(+L2[L2.length-1].cost||+p.cost||0);return q?Math.round(c/q*100)/100:+p.cost||0}
/* cachet de la boutique : le même que celui des factures de la caisse (rubrique Cachet de Pro), titre par défaut */
const FEM=new Set('jacqueline marie fatou fatoumata aicha aissatou awa adjoa akossiwa afi afiavi ami amina aminata mariam mariama fatima rose grace esther ruth sarah nadia olga judith bernadette abla ablavi ayaba edwige gisele josiane pelagie florence christelle chantal brigitte sylvie sandrine nathalie celine pauline claudine viviane yvonne yvette odile odette elise eugenie henriette therese irene ines laure laurence lucie madeleine martine monique nicole simone solange suzanne valerie victoire vivienne carine clarisse clementine colette denise diane dorothee emilie estelle flora francine gloria helene huguette jeanne josephine julienne justine larissa leontine lydie mireille nadege noelie octavie prisca prudence rachelle reine rosine sabine sonia stephanie tatiana ursule veronique zenabou zita hortense blandine berthe albertine adele agathe alice anne annette antoinette bella benedicte carole catherine cecile charlotte delphine eleonore elodie emma evelyne felicite germaine honorine isabelle jocelyne joelle juliette lea marguerite marthe micheline nana oceane perpetue regine roseline seraphine sophie therese'.split(' '));
const nrm=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
function guessGenre(n){const w=nrm(n).split(/[\s-]+/).filter(Boolean);if(w.some(x=>x==='mme'||x==='madame'||x==='mlle'||FEM.has(x)||/(ine|ette|elle|ienne|iane|ise|ette)$/.test(x)))return'f';return'm'}
async function stampOf(ns){try{const T=JSON.parse(await L.kv1('HGET',ns+':d','team')||'null'),b=T&&T.shop;if(!isO(b))return null;const st=isO(b.stamp)?b.stamp:{};
  const own=(Array.isArray(T.users)?T.users:[]).find(u=>isO(u)&&u.id===b.uid),g=st.genre||guessGenre(own&&own.name),def=st.def||'gerant';
  const role=def==='directrice'?(g==='f'?'La directrice':'Le directeur'):(g==='f'?'La gérante':'Le gérant');
  const tel=b.tel?((b.telCode&&!/^\+/.test(b.tel)?'+'+b.telCode+' ':'')+b.tel):'';
  return{name:s(st.name||b.name,40).toUpperCase(),band:s(st.band||b.act||(Array.isArray(b.acts2)&&b.acts2[0])||'Vente et Prestations de Services',60),tel1:s(st.tel1||tel,30),tel2:s(st.tel2,30),role}}catch(e){return null}}
/* signature tracée au doigt : des traits de points [x,y] entre 0 et 1 ; au plus 60 traits, 2 000 points en tout */
function sigOk(v){if(!Array.isArray(v))return[];const out=[];let n=0;for(const l of v.slice(0,60)){if(!Array.isArray(l))continue;const t=[];for(const p of l.slice(0,400)){if(!Array.isArray(p)||n>=2000)break;const x=+p[0],y=+p[1];if(!(x>=0&&x<=1&&y>=0&&y<=1))continue;t.push([Math.round(x*1e3)/1e3,Math.round(y*1e3)/1e3]);n++}if(t.length)out.push(t)}return out}
/* crée la facture d'une commande remise ; renvoie {no} ou null (déjà faite, rien à faire, erreur) */
async function make(ns,sid,o,C,sg){if(!on()||!isO(o)||isO(o.lsale)||isO(o.esc))return null;
  const n=+(await L.kv1('INCR','bf:lseq:'+sid)),no='L-'+String(n).padStart(4,'0'),now=Date.now(),pay=o.rem&&o.rem.pay==='mobile'?'Mobile Money':'Espèces';
  const by=s(C.name,50)+' (livreur)';
  /* 1. stock : quantité, mouvement « vente », lots ; prix d'achat repris pour le bénéfice */
  const cost={};
  const okP=await L.update(ns+':d',ns+':r',sid+'_products',raw=>{let P;try{P=JSON.parse(raw||'null')}catch(e){P=null}if(!P||!Array.isArray(P.list))return;P.mv=Array.isArray(P.mv)?P.mv:[];
    for(const i of o.items||[]){const p=P.list.find(x=>isO(x)&&x.id===i.pid);if(!p||p.x)continue;const q=r4(+i.qty||0);if(!(q>0))continue;
      cost[i.pid]=fifo(p,q);p.qty=r4((+p.qty||0)-q);lotTake(p,q);P.mv.push({pid:p.id,type:'vente',qty:-q,note:'Reçu '+no+' (livreur)',t:now})}
    return JSON.stringify(P)});
  if(!okP)return null;
  /* 2. la vente, dans le mois */
  const items=(o.items||[]).filter(i=>isO(i)&&+i.qty>0).map(i=>({pid:String(i.pid||''),name:s(i.name,120),code:'',unit:s(i.unit,20),qty:r4(+i.qty),price:+i.price||0,cost:cost[i.pid]!=null?cost[i.pid]:0,...(cost[i.pid]==null?{x:1,ok:'commande en ligne '+o.no}:{})}));
  if(+o.fee>0)items.push({x:1,ok:'commande en ligne '+o.no,pid:'x'+rid(),name:o.mode==='expe'?'Frais d’expédition':'Frais de livraison',code:'',unit:'pièce',qty:1,price:+o.fee,cost:0});
  const sub=items.reduce((a,i)=>a+i.qty*i.price,0),c=o.client||{};
  const sale={id:rid(),no,t:now,items,desc:('Commande en ligne '+(o.no||'')+' · livrée par '+s(C.name,50)).slice(0,240),sub,disc:Math.max(0,Math.round(sub-(+o.total||sub))),total:Math.round(+o.total||sub),
    cost:items.reduce((a,i)=>a+i.qty*(+i.cost||0),0),pay,client:{name:s(c.name,60),tel:s(c.tel,30),adr:s(c.adr,160),mail:'',ifu:''},recu:0,by,
    liv:{cid:C.cid,name:s(C.name,60),oid:o.id,st:'att'},mk:o.id};
  const stamp=await stampOf(ns),sig={client:sigOk(sg&&sg.client),seller:sigOk(sg&&sg.seller)};if(stamp)sale.stamp=stamp;if(sig.client.length||sig.seller.length)sale.sig=sig;
  const okM=await L.update(ns+':d',ns+':r',sid+'_m'+mkey(now),raw=>{let M;try{M=JSON.parse(raw||'null')}catch(e){M=null}if(!isO(M))M={sales:[],exp:[],seq:0};M.sales=Array.isArray(M.sales)?M.sales:[];
    if(M.sales.some(x=>isO(x)&&x.no===no))return;M.sales.push(sale);return JSON.stringify(M)});
  if(!okM)return null;
  /* 3. la commande garde le lien vers sa facture */
  const lsale={no,t:now,m:mkey(now),pay,by:s(C.name,60),...(stamp?{stamp}:{}),...(sale.sig?{sg:1}:{})};
  await L.update(ns+':d',ns+':r',sid+'_orders',raw=>{let O;try{O=JSON.parse(raw||'null')}catch(e){O=null}const x=O&&Array.isArray(O.list)&&O.list.find(z=>isO(z)&&z.id===o.id);if(!x||isO(x.lsale))return;
    x.lsale=lsale;x.h=[...(Array.isArray(x.h)?x.h:[]),{st:'facture',t:now,by,n:'Facture '+no}].slice(-40);return JSON.stringify(O)});
  return{no,sale}}
module.exports={on,make,mkey,sigOk,stampOf};
