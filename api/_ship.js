/* Boutique Facile · expédition par transporteur (bus, compagnie de colis) vers une autre ville ou un autre pays · © 2026 MESMIN — Tous droits réservés
   La boutique choisit dans Pro les destinations qu'elle dessert (pays, villes, prix fixe, délai) et comment le client la paie.
   Le client commande sur Marché et paie la boutique avant l'envoi (Mobile Money, transfert) : on ne livre pas un colis payé à la réception dans un autre pays.
   La boutique remet le colis au transporteur (gare, agence), saisit le transporteur et le numéro de bordereau ; le client le récupère à l'agence de sa ville.
   Étapes (mêmes statuts que les autres commandes, pour le stock et les rappels) : nouvelle → acceptee → prete → livraison (« expédiée ») → livree.
   o.ship : c pays, v ville, r personne qui récupère (facultatif), d délai annoncé · paid paiement reçu (date) · tr transporteur, no bordereau, ag agence d'arrivée, at date d'envoi.
   o.arr : arrivé à l'agence (même champ que « livreur arrivé », pour la notification du client). */
const L=require('./_lib.js');
const isO=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const s=(x,n)=>String(x==null?'':x).replace(/[\u0000-\u001f]/g,' ').trim().slice(0,n);
const MAXD=40;
/* réglage de la boutique (shop.mk.ex) : seulement si l'expédition est allumée et qu'au moins une destination a un prix */
function exOf(m){const e=isO(m)&&isO(m.ex)?m.ex:null;if(!e||!e.on)return null;
  const list=(Array.isArray(e.list)?e.list:[]).filter(isO).map(x=>({c:s(x.c,40),v:s(x.v,160),f:Math.max(0,Math.min(1e8,Math.round(+x.f||0))),d:s(x.d,40)})).filter(x=>x.c).slice(0,MAXD);
  if(!list.length)return null;return{list,tr:s(e.tr,160),pay:s(e.pay,240),n:s(e.n,300)}}
const nrm=x=>String(x||'').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[’']/g,' ').toLowerCase().replace(/\s+/g,' ').trim();
/* destination choisie par le client : le pays doit être desservi ; si la boutique a listé des villes, la ville doit en faire partie */
function destOf(ex,c,v){const D=ex.list.filter(x=>nrm(x.c)===nrm(c));if(!D.length)return null;const vn=nrm(v);
  for(const x of D){const m=x.v?x.v.split(/[,;/]/).map(y=>y.trim()).filter(Boolean).find(y=>nrm(y)===vn):'';if(m)return{...x,vv:m}}
  return D.find(x=>!x.v)||null}
/* commande avec expédition : mêmes vérifications que la commande ordinaire (stock relu juste avant d'enregistrer) */
async function order(q,req,res,X){if(req.method!=='POST')return L.err(res,405,'method');
  const ip=String(req.headers['x-forwarded-for']||'').split(',')[0].trim()||'ip';if(await L.limited('mko:'+ip,15,3600))return L.err(res,429,'too_many');
  const id=String(q.id||''),d=await X.shopData(id);if(!d)return L.err(res,404,'shop');const sh=X.pubShop(d.T),ex=exOf(d.T.shop.mk);if(!ex)return L.err(res,400,'mode');
  const c=isO(q.client)?q.client:{},name=s(c.name,60),tel=s(c.tel,30).replace(/[^\d+ ]/g,'');if(name.length<2||tel.replace(/\D/g,'').length<8)return L.err(res,400,'client');
  const sp=isO(q.ship)?q.ship:{},pays=s(sp.c,40),ville=s(sp.v,60),rcv=s(sp.r,120);if(ville.length<2)return L.err(res,400,'city');
  const dst=destOf(ex,pays,ville);if(!dst)return L.err(res,400,'dest');const vil=dst.vv||ville;
  const want=(Array.isArray(q.items)?q.items:[]).slice(0,60);if(!want.length)return L.err(res,400,'items');
  const tk=L.rnd(16),code=String(L.crypto.randomInt(100000,1000000)),oid='w'+L.rnd(8);let bad=null,out=null;
  if(await L.limited('mks:'+id,200,86400))return L.err(res,429,'too_many');
  const ok=await L.update(d.D,d.R,id+'_orders',raw=>{let O;try{O=JSON.parse(raw||'null')||{list:[],seq:0}}catch(e){O={list:[],seq:0}}O.list=Array.isArray(O.list)?O.list:[];
    const items=X.pubItems(d.P,O),by=new Map(items.map(i=>[i.id,i])),lines=[];bad=null;
    for(const w of want){const it=isO(w)&&by.get(String(w.pid));const n=Math.round((+w.qty||0)*1000)/1000;if(!it||!(n>0)){bad='item';return}if(n>it.avail+1e-9){bad='stock';return}lines.push({pid:it.id,name:it.name,unit:it.unit,qty:n,price:it.price})}
    const sub=Math.round(lines.reduce((a,l)=>a+l.qty*l.price,0)),fee=dst.f;O.seq=(+O.seq||0)+1;
    out={id:oid,no:'W'+String(O.seq).padStart(4,'0'),t:Date.now(),st:'nouvelle',mode:'expe',client:{name,tel,adr:vil+', '+dst.c},note:s(q.note,240),items:lines,sub,fee,total:sub+fee,code,tkh:L.sha(tk),
      ship:{c:dst.c,v:vil,...(rcv?{r:rcv}:{}),...(dst.d?{d:dst.d}:{})},...X.bfOf(sub,fee)};
    /* paiement à l'avance hors de l'appli : plafond des boutiques non vérifiées ou nouvelles (api/_trust.js) */
    if(X.cap!=null&&out.total>X.cap){bad='cap';return}
    O.list.push(out);if(O.list.length>800)O.list=O.list.filter(x=>X.holds(x)||Date.now()-(x.t||0)<120*L.DAY).slice(-800);return JSON.stringify(O)});
  if(bad)return L.err(res,409,bad);if(!ok||!out)return L.err(res,503,'busy');
  try{await X.after(id,out,tk,sh,q,{name,tel,adr:vil+', '+dst.c})}catch(e){}
  return L.ok(res,{order:{...X.pubOrder(out),...pub(out,d.T.shop.mk)},id:oid,tk,shop:{id,name:sh.name,tel:sh.tel}})}
/* ce que le client voit de l'expédition dans son suivi (sans code de retrait : le colis se récupère à l'agence du transporteur) */
function pub(o,m){if(!isO(o)||o.mode!=='expe')return{};const S=isO(o.ship)?o.ship:{},ex=exOf(m)||{};
  return{code:'',ship:{c:s(S.c,40),v:s(S.v,60),r:s(S.r,120),d:s(S.d,40),paid:S.paid?1:0,tr:s(S.tr,80),no:s(S.no,60),ag:s(S.ag,160),at:+S.at||0,pay:s(ex.pay,240)},...(o.arr?{arr:+o.arr}:{})}}
/* notifications du client : textes propres à l'expédition */
function cliMsg(o,ev,shop){if(!isO(o)||o.mode!=='expe')return null;const no=o.no||'',sn=shop||'la boutique',S=isO(o.ship)?o.ship:{};
  switch(ev){
    case'acceptee':return{title:'✅ Commande '+no+' acceptée',body:S.paid?sn+' prépare votre colis.':sn+' attend votre paiement avant d’envoyer le colis. Voyez comment payer dans « Mes commandes ».'};
    case'prete':return{title:'📦 Colis '+no+' prêt',body:sn+' va le remettre au transporteur.'};
    case'livraison':return{title:'🚌 Votre colis est parti',body:'Commande '+no+(S.tr?' · '+s(S.tr,60):'')+(S.no?' · bordereau '+s(S.no,40):'')+'. Vous serez prévenu à son arrivée à l’agence.'};
    case'arrive':return{title:'📍 Votre colis est arrivé',body:'Commande '+no+' : récupérez-le à l’agence'+(S.ag?' '+s(S.ag,80):'')+(S.no?' avec le bordereau '+s(S.no,40):'')+' et une pièce d’identité.'};
    case'remise':case'livree':return{title:'🎉 Colis '+no+' récupéré',body:'Merci pour votre achat chez '+sn+' !'}}
  return null}
module.exports={exOf,destOf,order,pub,cliMsg};
