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
function pubShop(T,IX){const h=T.shop,m=h.mk;return{cover:IX&&IX._cover&&IX._cover[0]?imgUrl(h.id,'_cover',1,IX._cover[0]):'',id:h.id,name:s(h.name,80),city:s([h.quart,h.commune,h.city].filter(Boolean).join(', '),120),country:s(h.country,40),cur:s(h.cur||'XOF',4),tel:m.tel===false?'':s(h.tel?((h.telCode||'')+' '+h.tel).trim():'',30),
  desc:s(m.desc,300),hours:s(m.hours,120),retrait:m.retrait!==false,livraison:!!m.livraison,fee:Math.max(0,Math.round(+m.fee||0)),zone:s(m.zone,160),logo:typeof h.logo==='string'&&h.logo.length<60000&&/^data:image\//.test(h.logo)?h.logo:''}}
function reservedBy(O){const m={};(O.list||[]).filter(holds).forEach(o=>(o.items||[]).forEach(i=>{m[i.pid]=(m[i.pid]||0)+(+i.qty||0)}));return m}
const availOf=(p,res)=>Math.max(0,(+p.qty||0)-Object.values(p.dist||{}).reduce((a,b)=>a+(+b||0),0)-(res[p.id]||0));
/* photos de la vitrine : servies comme de vraies images (mises en cache), gardées hors des données synchronisées */
const IMG_RE=/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/;
const vOf=d=>L.sha(String(d)).slice(0,12);
const imgUrl=(sid,pid,i,v)=>'/api/market?a=img&id='+encodeURIComponent(sid)+'&p='+encodeURIComponent(pid)+'&i='+i+'&v='+v;
async function imgIdx(sid){const a=await L.kv1('HGETALL','bf:mkimgi:'+sid)||[],m={};for(let i=0;i<a.length;i+=2){try{m[a[i]]=JSON.parse(a[i+1])}catch(e){}}return m}
function pubItems(P,O,IX,sid){const res=reservedBy(O);return(P.list||[]).filter(p=>isO(p)&&p.pub&&+p.price>0).map(p=>{const main=typeof p.img==='string'&&IMG_RE.test(p.img)?imgUrl(sid,p.id,0,vOf(p.img)):'',ex=((IX&&IX[p.id])||[]).map((v,i)=>v?imgUrl(sid,p.id,i+1,v):'').filter(Boolean);
  return{id:p.id,name:s(p.name,80),cat:s(p.cat,40),unit:s(p.unit,20),price:+p.price,avail:availOf(p,res),img:ex[0]||main,photos:[...ex,main].filter(Boolean),desc:String(p.mdesc==null?'':p.mdesc).replace(/[\u0000-\u0009\u000b-\u001f]/g,' ').trim().slice(0,600),car:carOf(p.mcar)}})}
/* caractéristiques saisies par le commerçant : « Poids : 5 kg », une par ligne */
const carOf=t=>String(t||'').split(/\r?\n/).map(l=>l.replace(/[\u0000-\u001f]/g,' ').trim()).filter(Boolean).slice(0,12).map(l=>{const m=l.match(/^([^:]{1,40}?)\s*:\s*(.+)$/);return m?[m[1].trim().slice(0,40),m[2].trim().slice(0,80)]:['',l.slice(0,100)]});
async function imgGet(q,res){const id=String(q.id||''),pid=String(q.p||''),i=Math.round(+q.i||0);if(!/^[\w-]{4,40}$/.test(id)||!/^[\w-]{1,40}$/.test(pid)||i<0||i>3)return L.err(res,400,'img');
  let d='';if(i===0){const sd=await shopData(id);const p=sd&&(sd.P.list||[]).find(x=>isO(x)&&x.id===pid&&x.pub);d=p&&p.img||''}
  else{const r=await L.getShop(id);if(r&&!L.isRO(r))d=await L.kv1('HGET','bf:mkimg:'+id,pid+':'+i)||''}
  const m=String(d).match(IMG_RE);if(!m)return L.err(res,404,'img');const buf=Buffer.from(m[2],'base64');
  res.statusCode=200;res.setHeader('Content-Type','image/'+m[1]);res.setHeader('Cache-Control','public, max-age=31536000, s-maxage=31536000, immutable');res.setHeader('Content-Length',buf.length);res.end(buf)}
/* ajout ou retrait d'une photo par l'administrateur de la boutique (code administrateur) */
async function imgSet(q,res,del){const k=String(q.k||'');if(!/^[A-Z2-9]{20}$/.test(k))return L.err(res,403,'key');const ko=await L.keyOf(k);if(!ko||ko.r!=='a')return L.err(res,403,'role');
  const sid=await L.kv1('HGET','bf:nsmap',ko.ns),rec=sid&&await L.getShop(sid);if(!rec||L.isRO(rec))return L.err(res,403,'shop');
  const pid=String(q.p||''),i=Math.round(+q.i||0);if(!/^[\w-]{1,40}$/.test(pid)||i<1||i>3||(pid==='_cover'&&i!==1))return L.err(res,400,'img');
  const IK='bf:mkimgi:'+sid;let cur;try{cur=JSON.parse(await L.kv1('HGET',IK,pid)||'null')}catch(e){cur=null}cur=Array.isArray(cur)?cur.slice(0,3):[];while(cur.length<3)cur.push('');
  if(del){await L.kv1('HDEL','bf:mkimg:'+sid,pid+':'+i);cur[i-1]=''}
  else{if(await L.limited('mkimg:'+sid,400,86400))return L.err(res,429,'too_many');const d=String(q.data||'');if(!IMG_RE.test(d)||d.length>450000)return L.err(res,400,'data');await L.kv1('HSET','bf:mkimg:'+sid,pid+':'+i,d);cur[i-1]=vOf(d)}
  if(cur.some(Boolean))await L.kv1('HSET',IK,pid,JSON.stringify(cur));else await L.kv1('HDEL',IK,pid);
  return L.ok(res,{sid,list:cur.map((v,j)=>v?imgUrl(sid,pid,j+1,v):'')})}
const pubOrder=o=>({id:o.id,no:o.no,t:o.t,st:o.st,why:o.why||'',mode:o.mode,items:o.items.map(i=>({name:i.name,qty:i.qty,price:i.price,unit:i.unit})),sub:o.sub,fee:o.fee,total:o.total,code:o.code,sale:o.sale||''});
/* ---------- compte client (facultatif) : connexion par un code envoyé à l'adresse e-mail ---------- */
const MAIL_KEY=process.env.BREVO_API_KEY||'',MAIL_FROM=process.env.MAIL_FROM||'',MAIL_NAME=process.env.MAIL_FROM_NAME||'Marché Boutique Facile';
const mailOk=()=>!!(MAIL_KEY&&MAIL_FROM);
const emailOf=x=>{const e=String(x||'').trim().toLowerCase().slice(0,120);return/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(e)?e:''};
async function sendCode(to,code){const r=await fetch('https://api.brevo.com/v3/smtp/email',{method:'POST',headers:{'api-key':MAIL_KEY,'Content-Type':'application/json',accept:'application/json'},
  body:JSON.stringify({sender:{email:MAIL_FROM,name:MAIL_NAME},to:[{email:to}],subject:'Votre code de connexion : '+code,
    htmlContent:`<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;padding:20px;color:#1b1d2b"><h2 style="color:#4f5bd5">Marché Boutique Facile</h2><p>Voici votre code pour vous connecter :</p><p style="font-size:34px;font-weight:bold;letter-spacing:6px;color:#4f5bd5">${code}</p><p>Ce code est valable 15 minutes. Si vous n’avez rien demandé, ignorez ce message.</p></div>`,
    textContent:'Marché Boutique Facile. Votre code de connexion : '+code+' (valable 15 minutes). Si vous n’avez rien demandé, ignorez ce message.'})});
  return r.ok}
const uKey=e=>'bf:mku:'+L.sha('mail:'+e);
async function sesUser(tk){if(!/^[0-9a-f]{48}$/.test(String(tk||'')))return null;const e=await L.kv1('GET','bf:mks:'+L.sha(tk));return e||null}
async function getUser(e){try{return JSON.parse(await L.kv1('GET',uKey(e))||'null')||{email:e,name:'',tel:'',adr:'',orders:[]}}catch(x){return{email:e,name:'',tel:'',adr:'',orders:[]}}}
const putUser=(e,u)=>L.kv1('SET',uKey(e),JSON.stringify(u));
const cleanOrd=a=>(Array.isArray(a)?a:[]).filter(isO).map(x=>({sid:s(x.sid,40),id:s(x.id,40),tk:s(x.tk,40),no:s(x.no,12),t:+x.t||0,shop:s(x.shop,80),tel:s(x.tel,30),cur:s(x.cur,4)})).filter(x=>/^[\w-]{4,40}$/.test(x.sid)&&x.id&&/^[0-9a-f]{16,40}$/.test(x.tk));
function addOrd(u,list){const m=new Map((u.orders||[]).map(x=>[x.sid+'|'+x.id,x]));for(const x of cleanOrd(list))m.set(x.sid+'|'+x.id,x);u.orders=[...m.values()].sort((a,b)=>a.t-b.t).slice(-100);return u}
const pubUser=u=>({email:u.email,name:u.name||'',tel:u.tel||'',adr:u.adr||'',orders:u.orders||[]});
async function account(a,q,req,res){
  if(a==='cfg')return L.ok(res,{mail:mailOk()});
  if(a==='login'){if(req.method!=='POST')return L.err(res,405,'method');if(!mailOk())return L.err(res,503,'mail');const e=emailOf(q.email);if(!e)return L.err(res,400,'email');
    const ip=String(req.headers['x-forwarded-for']||'').split(',')[0].trim()||'ip';if(await L.limited('mkl:'+ip,20,3600)||await L.limited('mkle:'+L.sha(e),5,3600))return L.err(res,429,'too_many');
    const code=String(L.crypto.randomInt(100000,1000000));await L.pipe([['SET','bf:mkc:'+L.sha(e),JSON.stringify({h:L.sha('code:'+code),n:0})],['EXPIRE','bf:mkc:'+L.sha(e),900]]);
    let sent=false;try{sent=await sendCode(e,code)}catch(x){}if(!sent)return L.err(res,502,'send');return L.ok(res,{sent:true})}
  if(a==='verify'){if(req.method!=='POST')return L.err(res,405,'method');const e=emailOf(q.email),code=String(q.code||'').replace(/\D/g,'');if(!e||code.length!==6)return L.err(res,400,'code');
    const K='bf:mkc:'+L.sha(e);let c;try{c=JSON.parse(await L.kv1('GET',K)||'null')}catch(x){c=null}if(!c)return L.err(res,410,'expired');
    if(c.n>=5){await L.kv1('DEL',K);return L.err(res,410,'expired')}
    if(!L.same(c.h,L.sha('code:'+code))){c.n=(c.n||0)+1;await L.pipe([['SET',K,JSON.stringify(c)],['EXPIRE',K,900]]);return L.err(res,401,'code')}
    await L.kv1('DEL',K);const tk=L.rnd(24);await L.pipe([['SET','bf:mks:'+L.sha(tk),e],['EXPIRE','bf:mks:'+L.sha(tk),180*L.DAY/1000]]);
    const u=addOrd(await getUser(e),q.orders);await putUser(e,u);return L.ok(res,{tk,user:pubUser(u)})}
  const e=await sesUser(q.ses);if(!e)return L.err(res,401,'session');
  if(a==='me'){const u=await getUser(e);return L.ok(res,{user:pubUser(u)})}
  if(a==='mesave'){if(req.method!=='POST')return L.err(res,405,'method');const u=addOrd(await getUser(e),q.orders);if(isO(q.prof)){u.name=s(q.prof.name,60);u.tel=s(q.prof.tel,30).replace(/[^\d+ ]/g,'');u.adr=s(q.prof.adr,160)}await putUser(e,u);return L.ok(res,{user:pubUser(u)})}
  if(a==='logout'){await L.kv1('DEL','bf:mks:'+L.sha(q.ses));return L.ok(res,{ok:true})}
  return L.err(res,400,'action')}
const ACC=['cfg','login','verify','me','mesave','logout'];
module.exports=async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  if(!L.KV_URL||!L.KV_TOK)return L.err(res,503,'not_configured');
  try{const q=req.method==='GET'?(req.query||{}):L.body(req),a=String(q.a||'');
    if(ACC.includes(a))return await account(a,q,req,res);
    if(a==='shops'){const all=await L.kv1('HGETALL','bf:mk:idx')||[],list=[];for(let i=0;i<all.length;i+=2){try{list.push(JSON.parse(all[i+1]))}catch(e){}}
      list.sort((x,y)=>(y.t||0)-(x.t||0));const out=list.slice(0,300);
      /* photo de couverture de chaque boutique (les 60 premières) */
      await Promise.all(out.slice(0,60).map(async x=>{try{const c=JSON.parse(await L.kv1('HGET','bf:mkimgi:'+x.id,'_cover')||'null');x.cover=Array.isArray(c)&&c[0]?imgUrl(x.id,'_cover',1,c[0]):''}catch(e){}}));return L.ok(res,{list:out})}
    if(a==='shop'){const d=await shopData(String(q.id||''));if(!d)return L.err(res,404,'shop');const IX=await imgIdx(d.T.shop.id);return L.ok(res,{shop:pubShop(d.T,IX),items:pubItems(d.P,d.O,IX,d.T.shop.id)})}
    if(a==='img')return await imgGet(q,res);
    if(a==='imgput'||a==='imgdel'){if(req.method!=='POST')return L.err(res,405,'method');return await imgSet(q,res,a==='imgdel')}
    if(a==='imgs'){const id=String(q.id||'');if(!/^[\w-]{4,40}$/.test(id))return L.err(res,400,'id');const IX=await imgIdx(id),out={};for(const[k,v]of Object.entries(IX))out[k]=(v||[]).map((x,j)=>x?imgUrl(id,k,j+1,x):'');return L.ok(res,{list:out})}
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
      try{const e=q.ses&&await sesUser(q.ses);if(e){const u=addOrd(await getUser(e),[{sid:id,id:oid,tk,no:order.no,t:order.t,shop:sh.name,tel:sh.tel,cur:sh.cur}]);if(!u.name)u.name=name;if(!u.tel)u.tel=tel;if(adr)u.adr=adr;await putUser(e,u)}}catch(x){}
      return L.ok(res,{order:pubOrder(order),id:oid,tk,shop:{id,name:sh.name,tel:sh.tel}})}
    return L.err(res,400,'action')
  }catch(e){return L.err(res,500,'server')}
};
module.exports.holds=holds;module.exports.pubShop=pubShop;
