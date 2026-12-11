/* Boutique Facile · livreurs, suivi des commandes et litiges · © 2026 MESMIN — Tous droits réservés
   - la boutique (code administrateur) crée et retire ses livreurs ;
   - le livreur (code livreur) voit les courses qui lui sont confiées, part en livraison et confirme la remise avec le code ou le QR du client ;
   - le client (jeton de sa commande) signale un problème : il apparaît chez la boutique et dans la console super administrateur. */
const L=require('./_lib.js');
const isO=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const s=(x,n)=>String(x==null?'':x).replace(/[\u0000-\u001f]/g,' ').trim().slice(0,n);
const ipOf=req=>String(req.headers['x-forwarded-for']||'').split(',')[0].trim()||'ip';
const ABC='ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newCode=()=>{let c='';for(let i=0;i<10;i++)c+=ABC[L.crypto.randomInt(0,ABC.length)];return c};
const cleanCode=c=>String(c||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const cKey=c=>L.sha('cour:'+c);
/* une étape de la commande : quoi, quand, par qui */
const step=(o,st,by,n)=>{o.h=Array.isArray(o.h)?o.h:[];o.h.push({st,t:Date.now(),by:s(by,60),...(n?{n:s(n,160)}:{})});if(o.h.length>40)o.h=o.h.slice(-40)};
/* la boutique liée à un code de synchronisation */
async function shopOfKey(k){if(!/^[A-Z2-9]{20}$/.test(String(k||'')))return null;const ko=await L.keyOf(k);if(!ko)return null;
  const sid=await L.kv1('HGET','bf:nsmap',ko.ns);if(!sid)return null;const r=await L.getShop(sid);if(!r)return null;return{ns:ko.ns,role:ko.r,sid,r}}
async function courOf(c){c=cleanCode(c);if(c.length!==10)return null;const v=await L.kv1('HGET','bf:cour',cKey(c));if(!v)return null;try{const o=JSON.parse(v);return o&&o.cid&&!o.x?o:null}catch(e){return null}}
const pubCour=x=>({id:x.cid,name:x.name,tel:x.tel||'',t:x.t});
async function cList(ns){const all=await L.kv1('HGETALL',ns+':cour')||[],out=[];for(let i=0;i<all.length;i+=2){try{const x=JSON.parse(all[i+1]);if(x&&!x.x)out.push(x)}catch(e){}}return out.sort((a,b)=>a.t-b.t)}
async function orders(ns,sid){const v=await L.kv1('HGET',ns+':d',sid+'_orders');try{return JSON.parse(v||'null')||{list:[]}}catch(e){return{list:[]}}}
async function shopName(ns,sid){try{const T=JSON.parse(await L.kv1('HGET',ns+':d','team')||'null');const h=T&&T.shop;return{name:s(h&&h.name,80),tel:h&&h.tel?s(((h.telCode||'')+' '+h.tel).trim(),30):'',cur:s(h&&h.cur||'XOF',4)}}catch(e){return{name:'',tel:'',cur:'XOF'}}}
/* ce que voit le livreur d'une commande : jamais le code du client */
const courOrder=o=>({id:o.id,no:o.no,t:o.t,st:o.st,client:{name:s(o.client&&o.client.name,60),tel:s(o.client&&o.client.tel,30),adr:s(o.client&&o.client.adr,160)},note:s(o.note,240),
  items:(o.items||[]).map(i=>({name:i.name,qty:i.qty,unit:i.unit,price:i.price})),sub:o.sub,fee:o.fee,total:o.total,h:(o.h||[]).slice(-12),rem:o.rem||null});
const MINE_ST=['acceptee','prete','livraison','remise'];
module.exports=async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST')return L.err(res,405,'method');
  if(!L.KV_URL||!L.KV_TOK)return L.err(res,503,'not_configured');
  try{const b=L.body(req),a=String(b.a||''),ip=ipOf(req);
    /* ---------- boutique : gestion des livreurs (administrateur seulement) ---------- */
    if(a==='clist'||a==='cadd'||a==='cdel'||a==='cnew'){const S=await shopOfKey(b.k);if(!S)return L.err(res,403,'key');if(S.role!=='a')return L.err(res,403,'role');
      if(a==='clist')return L.ok(res,{list:(await cList(S.ns)).map(pubCour)});
      if(await L.limited('cour:'+S.ns,60,86400))return L.err(res,429,'too_many');
      if(a==='cadd'){const name=s(b.name,60),tel=s(b.tel,30).replace(/[^\d+ ]/g,'');if(name.length<2)return L.err(res,400,'name');
        if((await cList(S.ns)).length>=50)return L.err(res,409,'max');
        const code=newCode(),cid='c'+L.rnd(6),x={cid,sid:S.sid,ns:S.ns,name,tel,t:Date.now(),kh:cKey(code)};
        await L.pipe([['HSET','bf:cour',x.kh,JSON.stringify(x)],['HSET',S.ns+':cour',cid,JSON.stringify(x)]]);return L.ok(res,{cour:pubCour(x),code})}
      const raw=await L.kv1('HGET',S.ns+':cour',String(b.cid||''));if(!raw)return L.err(res,404,'cour');const x=JSON.parse(raw);
      if(a==='cdel'){await L.pipe([['HDEL','bf:cour',x.kh],['HDEL',S.ns+':cour',x.cid]]);return L.ok(res,{ok:true})}
      /* nouveau code : l'ancien ne marche plus */
      const code=newCode(),kh=cKey(code),old=x.kh;x.kh=kh;await L.pipe([['HDEL','bf:cour',old],['HSET','bf:cour',kh,JSON.stringify(x)],['HSET',S.ns+':cour',x.cid,JSON.stringify(x)]]);return L.ok(res,{cour:pubCour(x),code})}
    /* ---------- livreur ---------- */
    if(['login','list','take','deliver','fail'].includes(a)){
      if(await L.limited('cl:'+ip,120,900))return L.err(res,429,'too_many');
      const C=await courOf(b.c);if(!C){await L.limited('clbad:'+ip,30,900);return L.err(res,403,'code')}
      const r=await L.getShop(C.sid);if(!r||r.ns!==C.ns)return L.err(res,403,'code');const sh=await shopName(C.ns,C.sid);
      const me={id:C.cid,name:C.name,tel:C.tel||'',shop:sh.name,stel:sh.tel,sid:C.sid,cur:sh.cur};
      if(a==='login')return L.ok(res,{me});
      if(a==='list'){const O=await orders(C.ns,C.sid),now=Date.now();
        const list=(O.list||[]).filter(o=>isO(o)&&isO(o.cour)&&o.cour.id===C.cid&&o.mode==='livraison'&&(MINE_ST.includes(o.st)||(o.st==='livree'&&now-(o.done||o.t)<2*L.DAY))).map(courOrder).sort((x,y)=>x.t-y.t);
        return L.ok(res,{me,list,ro:L.isRO(r),now})}
      if(L.isRO(r))return L.err(res,403,'ro');
      const oid=String(b.oid||'');if(!/^[\w-]{4,40}$/.test(oid))return L.err(res,400,'order');
      if(a==='deliver'&&await L.limited('cdv:'+C.sid+':'+oid,6,600))return L.err(res,429,'too_many');
      let why='',out=null;
      const done=await L.update(C.ns+':d',C.ns+':r',C.sid+'_orders',raw=>{let O;try{O=JSON.parse(raw||'null')}catch(e){O=null}if(!O||!Array.isArray(O.list)){why='order';return}
        const o=O.list.find(x=>isO(x)&&x.id===oid);if(!o){why='order';return}if(!isO(o.cour)||o.cour.id!==C.cid){why='not_mine';return}
        if(a==='take'){if(o.st==='livraison'){out=o;return}if(!['acceptee','prete'].includes(o.st)){why='state';return}o.st='livraison';step(o,'livraison',C.name+' (livreur)')}
        else if(a==='fail'){if(o.st!=='livraison'){why='state';return}const w=s(b.why,160);if(w.length<3){why='why';return}o.st='prete';step(o,'echec',C.name+' (livreur)',w)}
        else{if(!['prete','livraison'].includes(o.st)){why=o.st==='remise'||o.st==='livree'?'already':'state';return}
          let code=String(b.code||'').trim(),how='code saisi';const m=code.match(/^BF1:([\w-]+):([\w-]+):(\d{4,8})$/);
          if(m){if(m[1]!==C.sid||m[2]!==oid){why='other';return}code=m[3];how='QR code'}code=code.replace(/\D/g,'');
          if(!code||!L.same(code,String(o.code||''))){why='bad_code';return}
          o.st='remise';o.rem={t:Date.now(),by:C.name,cid:C.cid,how};step(o,'remise',C.name+' (livreur)',how)}
        out=o;return JSON.stringify(O)});
      if(why)return L.err(res,why==='order'?404:409,why);if(!done||!out)return L.err(res,503,'busy');return L.ok(res,{order:courOrder(out)})}
    /* ---------- client : signaler un problème sur sa commande ---------- */
    if(a==='disp'){if(await L.limited('dsp:'+ip,10,3600))return L.err(res,429,'too_many');
      const sid=String(b.id||''),oid=String(b.o||''),tk=String(b.tk||''),msg=s(b.msg,400);if(!/^[\w-]{4,40}$/.test(sid)||!/^[\w-]{4,40}$/.test(oid)||!/^[0-9a-f]{16,40}$/.test(tk))return L.err(res,400,'bad');
      if(msg.length<5)return L.err(res,400,'msg');const r=await L.getShop(sid);if(!r||!r.ns)return L.err(res,404,'shop');
      let why='',out=null;const done=await L.update(r.ns+':d',r.ns+':r',sid+'_orders',raw=>{let O;try{O=JSON.parse(raw||'null')}catch(e){O=null}const o=O&&Array.isArray(O.list)&&O.list.find(x=>isO(x)&&x.id===oid);
        if(!o||!L.same(o.tkh||'',L.sha(tk))){why='order';return}if(o.disp&&o.disp.st==='ouvert'){why='open';return}
        o.disp={t:Date.now(),msg,st:'ouvert'};step(o,'litige','client',msg);out=o;return JSON.stringify(O)});
      if(why)return L.err(res,why==='order'?404:409,why);if(!done||!out)return L.err(res,503,'busy');
      const sh=await shopName(r.ns,sid);
      await L.kv1('HSET','bf:disp',sid+'|'+oid,JSON.stringify({sid,oid,no:out.no,shop:sh.name||r.name||'',stel:sh.tel||r.tel||'',client:out.client||{},total:out.total,cur:sh.cur,t:out.disp.t,msg,st:'ouvert'}));
      return L.ok(res,{disp:out.disp})}
    return L.err(res,400,'action')
  }catch(e){return L.err(res,500,'server')}
};
module.exports.step=step;
