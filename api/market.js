/* Boutique Facile · Marché en ligne : boutiques et articles publiés, commandes des clients · © 2026 MESMIN — Tous droits réservés */
const L=require('./_lib.js');
const isO=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const s=(x,n)=>String(x==null?'':x).replace(/[\u0000-\u001f]/g,' ').trim().slice(0,n);
const OPEN=['nouvelle','acceptee','prete','livraison','remise'];
/* une commande réserve le stock tant qu'elle est en cours (une commande « nouvelle » jamais acceptée ne réserve que 48 h) */
const holds=o=>isO(o)&&OPEN.includes(o.st)&&!(o.st==='nouvelle'&&Date.now()-o.t>2*L.DAY);
/* boutique publiée : son espace de données, sa fiche et ses articles */
async function shopData(id){if(!/^[\w-]{4,40}$/.test(id))return null;const r=await L.getShop(id);if(!r||!r.ns||L.isRO(r))return null;
  const D=r.ns+':d',[tm,pr,od]=await L.pipe([['HGET',D,'team'],['HGET',D,id+'_products'],['HGET',D,id+'_orders']]);
  let T,P,O;try{T=JSON.parse(tm||'null');P=JSON.parse(pr||'null')||{list:[]};O=JSON.parse(od||'null')||{list:[]}}catch(e){return null}
  if(!T||!isO(T.shop)||T.shop.id!==id||!isO(T.shop.mk)||!T.shop.mk.on)return null;return{r,T,P,O,D,R:r.ns+':r'}}
function pubShop(T){const h=T.shop,m=h.mk;return{id:h.id,name:s(h.name,80),city:s([h.quart,h.commune,h.city].filter(Boolean).join(', '),120),country:s(h.country,40),cur:s(h.cur||'XOF',4),tel:m.tel===false?'':s(h.tel?((h.telCode||'')+' '+h.tel).trim():'',30),
  desc:s(m.desc,300),hours:s(m.hours,120),retrait:m.retrait!==false,livraison:!!m.livraison,fee:Math.max(0,Math.round(+m.fee||0)),zone:s(m.zone,160),logo:typeof h.logo==='string'&&h.logo.length<60000&&/^data:image\//.test(h.logo)?h.logo:''}}
function reservedBy(O){const m={};(O.list||[]).filter(holds).forEach(o=>(o.items||[]).forEach(i=>{m[i.pid]=(m[i.pid]||0)+(+i.qty||0)}));return m}
const availOf=(p,res)=>Math.max(0,(+p.qty||0)-Object.values(p.dist||{}).reduce((a,b)=>a+(+b||0),0)-(res[p.id]||0));
function pubItems(P,O){const res=reservedBy(O);return(P.list||[]).filter(p=>isO(p)&&p.pub&&+p.price>0).map(p=>({id:p.id,name:s(p.name,80),cat:s(p.cat,40),unit:s(p.unit,20),price:+p.price,avail:availOf(p,res),img:typeof p.img==='string'&&p.img.length<40000&&/^data:image\//.test(p.img)?p.img:''}))}
const pubOrder=o=>({id:o.id,no:o.no,t:o.t,st:o.st,why:o.why||'',mode:o.mode,items:o.items.map(i=>({name:i.name,qty:i.qty,price:i.price,unit:i.unit})),sub:o.sub,fee:o.fee,total:o.total,code:o.code,sale:o.sale||''});
module.exports=async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  if(!L.KV_URL||!L.KV_TOK)return L.err(res,503,'not_configured');
  try{const q=req.method==='GET'?(req.query||{}):L.body(req),a=String(q.a||'');
    if(a==='shops'){const all=await L.kv1('HGETALL','bf:mk:idx')||[],list=[];for(let i=0;i<all.length;i+=2){try{list.push(JSON.parse(all[i+1]))}catch(e){}}
      list.sort((x,y)=>(y.t||0)-(x.t||0));return L.ok(res,{list:list.slice(0,300)})}
    if(a==='shop'){const d=await shopData(String(q.id||''));if(!d)return L.err(res,404,'shop');return L.ok(res,{shop:pubShop(d.T),items:pubItems(d.P,d.O)})}
    if(a==='track'){const d=await shopData(String(q.id||''));if(!d)return L.err(res,404,'shop');const tk=String(q.tk||''),ids=String(q.o||'').split(',').slice(0,20),out=[];
      for(const oid of ids){const o=(d.O.list||[]).find(x=>isO(x)&&x.id===oid);if(o&&/^[0-9a-f]{16,40}$/.test(tk)&&L.same(o.tkh||'',L.sha(tk)))out.push({...pubOrder(o),h:(Array.isArray(o.h)?o.h:[]).slice(-20).map(x=>({st:x.st,t:x.t,n:x.st==='litige'||x.st==='echec'?x.n:undefined})),cour:o.cour&&o.cour.name?{name:s(o.cour.name,60),tel:s(o.cour.tel,30)}:null,disp:o.disp||null})}return L.ok(res,{orders:out})}
    if(a==='order'){if(req.method!=='POST')return L.err(res,405,'method');
      const ip=String(req.headers['x-forwarded-for']||'').split(',')[0].trim()||'ip';if(await L.limited('mko:'+ip,15,3600))return L.err(res,429,'too_many');
      const id=String(q.id||''),d=await shopData(id);if(!d)return L.err(res,404,'shop');const sh=pubShop(d.T);
      const c=isO(q.client)?q.client:{},name=s(c.name,60),tel=s(c.tel,30).replace(/[^\d+ ]/g,''),adr=s(c.adr,160);if(name.length<2||tel.replace(/\D/g,'').length<8)return L.err(res,400,'client');
      const mode=q.mode==='livraison'?'livraison':'retrait';if(mode==='livraison'&&!sh.livraison||mode==='retrait'&&!sh.retrait)return L.err(res,400,'mode');if(mode==='livraison'&&adr.length<4)return L.err(res,400,'adr');
      const want=(Array.isArray(q.items)?q.items:[]).slice(0,60);if(!want.length)return L.err(res,400,'items');
      const tk=L.rnd(16),code=String(L.crypto.randomInt(100000,1000000)),oid='w'+L.rnd(8);let bad=null,order=null;
      if(await L.limited('mks:'+id,200,86400))return L.err(res,429,'too_many');
      /* écriture sans perte : le stock et les commandes sont relus juste avant d'enregistrer */
      const ok=await L.update(d.D,d.R,id+'_orders',raw=>{let O;try{O=JSON.parse(raw||'null')||{list:[],seq:0}}catch(e){O={list:[],seq:0}}O.list=Array.isArray(O.list)?O.list:[];
        const items=pubItems(d.P,O),by=new Map(items.map(i=>[i.id,i])),lines=[];bad=null;
        for(const w of want){const it=isO(w)&&by.get(String(w.pid));const n=Math.round((+w.qty||0)*1000)/1000;if(!it||!(n>0)){bad={error:'item'};return}if(n>it.avail+1e-9){bad={error:'stock',name:it.name,avail:it.avail};return}lines.push({pid:it.id,name:it.name,unit:it.unit,qty:n,price:it.price})}
        const sub=Math.round(lines.reduce((a,l)=>a+l.qty*l.price,0)),fee=mode==='livraison'?sh.fee:0;O.seq=(+O.seq||0)+1;
        order={id:oid,no:'W'+String(O.seq).padStart(4,'0'),t:Date.now(),st:'nouvelle',mode,client:{name,tel,adr},note:s(q.note,240),items:lines,sub,fee,total:sub+fee,code,tkh:L.sha(tk)};
        O.list.push(order);if(O.list.length>800)O.list=O.list.filter(x=>holds(x)||Date.now()-(x.t||0)<120*L.DAY).slice(-800);return JSON.stringify(O)});
      if(bad)return L.err(res,409,bad.error==='stock'?'stock':'item');if(!ok||!order)return L.err(res,503,'busy');
      return L.ok(res,{order:pubOrder(order),id:oid,tk,shop:{id,name:sh.name,tel:sh.tel}})}
    return L.err(res,400,'action')
  }catch(e){return L.err(res,500,'server')}
};
module.exports.holds=holds;module.exports.pubShop=pubShop;
