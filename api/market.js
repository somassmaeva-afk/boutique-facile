/* Boutique Facile · Marché en ligne : boutiques et articles publiés, commandes des clients · © 2026 MESMIN — Tous droits réservés */
const MD=require('./_media.js'),L=require('./_lib.js'),RF=require('./_ref.js'),AL=require('./_alerts.js'),PU=require('./_push.js'),PL=require('./_places.js'),PX=require('./_plus.js'),V3=require('./_v3.js'),WA=require('./_wa.js');
const isO=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const s=(x,n)=>String(x==null?'':x).replace(/[\u0000-\u001f]/g,' ').trim().slice(0,n);
const OPEN=['nouvelle','acceptee','prete','livraison','remise'];
/* une commande réserve le stock tant qu'elle est en cours (une commande « nouvelle » jamais acceptée ne réserve que 48 h) */
/* une commande déjà vendue par la facture du livreur (lsale) ne réserve plus le stock : il a déjà baissé */
const holds=o=>isO(o)&&OPEN.includes(o.st)&&!isO(o.lsale)&&!(o.st==='nouvelle'&&Date.now()-o.t>2*L.DAY);
/* boutique publiée : son espace de données, sa fiche et ses articles */
async function shopData(id){if(!/^[\w-]{4,40}$/.test(id))return null;const r=await L.getShop(id);if(!r||!r.ns||L.isRO(r))return null;
  const D=r.ns+':d',[tm,pr,od]=await L.pipe([['HGET',D,'team'],['HGET',D,id+'_products'],['HGET',D,id+'_orders']]);
  let T,P,O;try{T=JSON.parse(tm||'null');P=JSON.parse(pr||'null')||{list:[]};O=JSON.parse(od||'null')||{list:[]}}catch(e){return null}
  if(!T||!isO(T.shop)||T.shop.id!==id||!isO(T.shop.mk)||!T.shop.mk.on)return null;return{r,T,P,O,D,R:r.ns+':r'}}
/* heures d'ouverture structurées : jours (0 = dimanche), ouverture et fermeture « HH:MM », fuseau horaire de la boutique */
const hm=x=>/^([01]\d|2[0-3]):[0-5]\d$/.test(String(x||''))?String(x):'';
const openOf=m=>{const d=Array.isArray(m.days)?[...new Set(m.days.map(n=>Math.round(+n)).filter(n=>n>=0&&n<=6))]:[];const o=hm(m.o),c=hm(m.c);return o&&c&&d.length?{days:d,o,c,tz:/^[A-Za-z_]+(\/[A-Za-z_+-]+){0,2}$/.test(String(m.tz||''))?String(m.tz).slice(0,40):''}:null};
const geoOf=g=>{if(!isO(g))return null;const la=+g.lat,ln=+g.lng;return isFinite(la)&&isFinite(ln)&&Math.abs(la)<=90&&Math.abs(ln)<=180&&(la||ln)?{lat:Math.round(la*1e4)/1e4,lng:Math.round(ln*1e4)/1e4}:null};
/* marché physique choisi par le commerçant : identifiant du marché et allée ou stand, ou « hors marché » */
const placeOf=m=>{const p=isO(m.place)?m.place:null;if(!p)return{mkt:'',stall:''};const id=String(p.m||'');return{mkt:!p.out&&/^[\w-]{2,40}$/.test(id)?id:'',stall:p.out?'':s(p.st,60)}};
/* type d'enseigne sur le Marché : boutique, supermarché ou grand magasin (par défaut, un supermarché dans Pro est un supermarché) */
const kindOf=h=>{const k=isO(h.mk)?String(h.mk.kind||''):'';if(k==='super'||k==='grand'||k==='mobile')return k;if(k==='boutique')return'';return h.btype==='super'?'super':''};
/* tarif de livraison : prix fixe, ou selon la distance (prix de base jusqu'à i km, puis k par km entamé, distance maximale x,
   livraison offerte dès f d'achat). La distance en ligne droite est multipliée par r (1,3 par défaut) pour approcher le trajet par la route. */
/* le tarif fixé par le Super admin pour la monnaie de la boutique passe avant tout ; sinon, les anciens réglages de la boutique */
const dkOf=(m,cur)=>L.lvFor(cur)||dkOld(m);
const dkOld=m=>{const n=(x,a,b)=>Math.min(b,Math.max(a,+x||0)),r=+m.fr;return{m:m.fm==='km'?'km':'fixe',b:Math.round(n(m.fb,0,1e7)),i:Math.round(n(m.fi,0,100)*10)/10,k:Math.round(n(m.fk,0,1e6)),x:Math.round(n(m.fx,0,500)*10)/10,f:Math.round(n(m.ff,0,1e9)),r:r>=1&&r<=2?Math.round(r*100)/100:1.3}};
/* rk : distance par la route donnée par Google (api/_route.js), quand le Super admin l'a allumée ; sinon ligne droite × détours */
function dFee(sh,sub,pos,rk){const d=sh.dk||dkOf({}),km=rk>0?rk:pos&&sh.geo?Math.round(KM(sh.geo,pos)*d.r*10)/10:null;
  if(d.m==='km'&&km!=null&&d.x>0&&km>d.x)return{fee:null,km,far:1};
  if(d.f>0&&sub>=d.f)return{fee:0,km,free:1};
  if(d.m!=='km')return{fee:sh.fee,km};if(km==null)return{fee:d.b,km};
  return{fee:Math.round(d.b+Math.max(0,Math.ceil(km-d.i-1e-9))*d.k),km}}
function pubShop(T,IX){const h=T.shop,m=h.mk,kd=kindOf(h);return{kind:kd,open:openOf(m),geo:kd==='mobile'?null:geoOf(m.geo),cover:IX&&IX._cover&&IX._cover[0]?imgUrl(h.id,'_cover',1,IX._cover[0]):'',id:h.id,name:s(h.name,80),city:s([h.quart,h.commune,h.city].filter(Boolean).join(', '),120),country:s(h.country,40),cur:s(h.cur||'XOF',4),tel:m.tel===false||require('./_msg.js').hide()?'':s(h.tel?((h.telCode||'')+' '+h.tel).trim():'',30),
  desc:s(m.desc,300),hours:s(m.hours,120),retrait:m.retrait!==false,livraison:!!m.livraison,fee:Math.max(0,Math.round(+m.fee||0)),dk:dkOf(m,h.cur),zone:s(m.zone,160),...placeOf(m),...(()=>{const sl=V3.slotsOf(m),rl=V3.relaysOf(m);return{...(sl?{slots:sl}:{}),...(rl.length?{relays:rl}:{})}})(),logo:typeof h.logo==='string'&&h.logo.length<60000&&/^data:image\//.test(h.logo)?h.logo:''}}
function reservedBy(O){const m={};(O.list||[]).filter(holds).forEach(o=>(o.items||[]).forEach(i=>{m[i.pid]=(m[i.pid]||0)+(+i.qty||0)}));return m}
const availOf=(p,res)=>Math.max(0,(+p.qty||0)-Object.values(p.dist||{}).reduce((a,b)=>a+(+b||0),0)-(res[p.id]||0));
/* photos de la vitrine : servies comme de vraies images (mises en cache), gardées hors des données synchronisées */
const IMG_RE=/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/;
const vOf=d=>L.sha(String(d)).slice(0,12);
const imgUrl=(sid,pid,i,v)=>'/api/market?a=img&id='+encodeURIComponent(sid)+'&p='+encodeURIComponent(pid)+'&i='+i+'&v='+v;
const RT=require('./_route.js');
async function roadOf(sh,pos){if(!pos||!sh.geo||!sh.dk||!sh.dk.g)return null;return await RT.roadKm(sh.geo,pos,KM(sh.geo,pos))}
async function imgIdx(sid){const a=await L.kv1('HGETALL','bf:mkimgi:'+sid)||[],m={};for(let i=0;i<a.length;i+=2){try{m[a[i]]=JSON.parse(a[i+1])}catch(e){}}return m}
/* prix promotionnel en ligne : plus bas que le prix normal, jusqu'à la date choisie (incluse) */
const today=()=>new Date(Date.now()+0).toISOString().slice(0,10);
const promoOf=p=>{const v=Math.round(+p.mpro||0);if(!(v>0)||!(v<+p.price))return 0;if(p.mpend&&/^\d{4}-\d{2}-\d{2}$/.test(p.mpend)&&p.mpend<today())return 0;return v};
function pubItems(P,O,IX,sid){const res=reservedBy(O);return(P.list||[]).filter(p=>isO(p)&&p.pub&&+p.price>0).map(p=>{const pr=promoOf(p);const main=typeof p.img==='string'&&IMG_RE.test(p.img)?imgUrl(sid,p.id,0,vOf(p.img)):'',ex=((IX&&IX[p.id])||[]).map((v,i)=>v?imgUrl(sid,p.id,i+1,v):'').filter(Boolean);/* listes : petite version (repli sur la grande si elle n'existe pas) */
  return{id:p.id,name:s(p.name,80),cat:s(p.cat,40),unit:s(p.unit,20),price:pr||+p.price,...(!pr&&negOf(p)?{neg:1}:{}),...(pr?{old:+p.price,pend:/^\d{4}-\d{2}-\d{2}$/.test(p.mpend||'')?p.mpend:''}:{}),t0:+p.t0||0,avail:availOf(p,res),img:ex[0]?ex[0]+'&s=t':main,photos:[...ex,main].filter(Boolean),desc:String(p.mdesc==null?'':p.mdesc).replace(/[\u0000-\u0009\u000b-\u001f]/g,' ').trim().slice(0,600),car:carOf(p.mcar)}})}
/* caractéristiques saisies par le commerçant : « Poids : 5 kg », une par ligne */
const carOf=t=>String(t||'').split(/\r?\n/).map(l=>l.replace(/[\u0000-\u001f]/g,' ').trim()).filter(Boolean).slice(0,12).map(l=>{const m=l.match(/^([^:]{1,40}?)\s*:\s*(.+)$/);return m?[m[1].trim().slice(0,40),m[2].trim().slice(0,80)]:['',l.slice(0,100)]});
async function imgGet(q,res){const id=String(q.id||''),pid=String(q.p||''),i=Math.round(+q.i||0);if(!/^[\w-]{4,40}$/.test(id)||!/^[\w-]{1,40}$/.test(pid)||i<0||i>3)return L.err(res,400,'img');
  let d='';if(i===0){const sd=await shopData(id);const p=sd&&(sd.P.list||[]).find(x=>isO(x)&&x.id===pid&&x.pub);d=p&&p.img||''}
  else{const r=await L.getShop(id);if(r&&!L.isRO(r)){if(q.s==='t')d=await L.kv1('HGET','bf:mkimg:'+id,pid+':'+i+':t')||'';if(!d)d=await L.kv1('HGET','bf:mkimg:'+id,pid+':'+i)||''}}
  /* photo rangée chez Cloudflare R2 : renvoi vers son adresse, gardé en cache (le serveur et la base ne sont presque plus sollicités) */
  if(MD.R2_REF.test(d)){res.statusCode=302;res.setHeader('Location',String(d).slice(3));res.setHeader('Cache-Control','public, max-age=31536000, s-maxage=31536000, immutable');return res.end()}
  const m=String(d).match(IMG_RE);if(!m)return L.err(res,404,'img');const buf=Buffer.from(m[2],'base64');
  res.statusCode=200;res.setHeader('Content-Type','image/'+m[1]);res.setHeader('Cache-Control','public, max-age=31536000, s-maxage=31536000, immutable');res.setHeader('Content-Length',buf.length);res.end(buf)}
/* ajout ou retrait d'une photo par l'administrateur de la boutique (code administrateur) */
async function imgSet(q,res,del){const k=String(q.k||'');if(!/^[A-Z2-9]{20}$/.test(k))return L.err(res,403,'key');const ko=await L.keyOf(k);if(!ko||ko.r!=='a')return L.err(res,403,'role');
  const sid=await L.kv1('HGET','bf:nsmap',ko.ns),rec=sid&&await L.getShop(sid);if(!rec||L.isRO(rec))return L.err(res,403,'shop');
  const pid=String(q.p||''),i=Math.round(+q.i||0);if(!/^[\w-]{1,40}$/.test(pid)||i<1||i>3||(pid==='_cover'&&i!==1))return L.err(res,400,'img');
  const IK='bf:mkimgi:'+sid;let cur;try{cur=JSON.parse(await L.kv1('HGET',IK,pid)||'null')}catch(e){cur=null}cur=Array.isArray(cur)?cur.slice(0,3):[];while(cur.length<3)cur.push('');
  /* anciennes photos chez R2 : retirées du compartiment, la place de la boutique est rendue */
  const old=await L.pipe([['HGET','bf:mkimg:'+sid,pid+':'+i],['HGET','bf:mkimg:'+sid,pid+':'+i+':t']]).catch(()=>[]),drop=async(keep=[])=>{for(const o of old||[])if(MD.R2_REF.test(String(o||''))&&!keep.includes(o)){const k=MD.keyOfUrl(String(o).slice(3));if(k){const h=await MD.head(k);await MD.del(k);if(h)await MD.addUsed(L,null,-h.size,'img')}}};
  if(del){await L.kv1('HDEL','bf:mkimg:'+sid,pid+':'+i,pid+':'+i+':t');await drop();cur[i-1]=''}
  else{if(await L.limited('mkimg:'+sid,400,86400))return L.err(res,429,'too_many');const d=String(q.data||''),th=String(q.th||'');if(!IMG_RE.test(d)||d.length>1000000)return L.err(res,400,'data');if(th&&(!IMG_RE.test(th)||th.length>250000))return L.err(res,400,'data');
    /* grande photo (jusqu'à 2048 px) + petite version pour les listes du Marché */
    let D=d,T=th;if(MD.on()){try{const base='i/'+sid+'/'+pid+'-'+i+'-'+vOf(d);D='r2:'+await MD.putData(base,d);if(th)T='r2:'+await MD.putData(base+'-t',th)}catch(e){console.error('img r2',e&&e.message);D=d;T=th}}
    await drop([D,T]);{const add=[[D,d],[T,th]].filter(([x,raw])=>raw&&MD.R2_REF.test(x)&&!(old||[]).includes(x)).reduce((n,[,raw])=>n+Math.round(raw.length*.75),0);if(add)await MD.addUsed(L,null,add,'img')}await L.kv1('HSET','bf:mkimg:'+sid,pid+':'+i,D);if(T)await L.kv1('HSET','bf:mkimg:'+sid,pid+':'+i+':t',T);else await L.kv1('HDEL','bf:mkimg:'+sid,pid+':'+i+':t');cur[i-1]=vOf(d)}
  if(cur.some(Boolean))await L.kv1('HSET',IK,pid,JSON.stringify(cur));else await L.kv1('HDEL',IK,pid);
  return L.ok(res,{sid,list:cur.map((v,j)=>v?imgUrl(sid,pid,j+1,v):'')})}
const pubOrder=o=>({id:o.id,no:o.no,t:o.t,st:o.st,why:o.why||'',mode:o.mode,...(isO(o.relay)?{relay:o.relay}:{}),...(isO(o.slot)?{slot:o.slot}:{}),...(isO(o.for)?{for:o.for}:{}),...(o.grp?{grp:1}:{}),items:o.items.map(i=>({name:i.name,qty:i.qty,price:i.price,unit:i.unit})),sub:o.sub,fee:o.fee,km:o.km,total:o.total,code:o.code,sale:o.sale||'',
  ...(o.ready?{ready:+o.ready}:{}),...(isO(o.rep)?{rep:{a:o.rep.a?1:0,p:o.rep.p?1:0}}:{}),
  ...(o.st==='nouvelle'&&isO(o.prop)&&Array.isArray(o.prop.items)?{prop:{t:+o.prop.t||0,n:s(o.prop.n,160),items:o.prop.items.filter(isO).map(i=>({name:s(i.name,80),qty:+i.qty||0,price:+i.price||0,unit:s(i.unit,20),was:s(i.was,80)})),sub:+o.prop.sub||0,total:(+o.prop.sub||0)+(+o.fee||0),ready:+o.prop.ready||0}}:{})});
/* ---------- compte client (facultatif) : connexion par un code envoyé à l'adresse e-mail ---------- */
const MAIL_KEY=process.env.BREVO_API_KEY||'',MAIL_FROM=process.env.MAIL_FROM||'',MAIL_NAME=process.env.MAIL_FROM_NAME||'Cauriva';
const mailOk=()=>!!(MAIL_KEY&&MAIL_FROM);
const emailOf=x=>{const e=String(x||'').trim().toLowerCase().slice(0,120);return/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(e)?e:''};
async function sendCode(to,code){const r=await fetch('https://api.brevo.com/v3/smtp/email',{method:'POST',headers:{'api-key':MAIL_KEY,'Content-Type':'application/json',accept:'application/json'},
  body:JSON.stringify({sender:{email:MAIL_FROM,name:MAIL_NAME},to:[{email:to}],subject:'Votre code de connexion : '+code,
    htmlContent:`<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;padding:20px;color:#1b1d2b"><h2 style="color:#4f5bd5">Cauriva</h2><p>Voici votre code pour vous connecter :</p><p style="font-size:34px;font-weight:bold;letter-spacing:6px;color:#4f5bd5">${code}</p><p>Ce code est valable 15 minutes. Si vous n’avez rien demandé, ignorez ce message.</p></div>`,
    textContent:'Cauriva. Votre code de connexion : '+code+' (valable 15 minutes). Si vous n’avez rien demandé, ignorez ce message.'})});
  return r.ok}
const uKey=e=>'bf:mku:'+L.sha('mail:'+e);
async function sesUser(tk){if(!/^[0-9a-f]{48}$/.test(String(tk||'')))return null;const e=await L.kv1('GET','bf:mks:'+L.sha(tk));return e||null}
async function getUser(e){try{return JSON.parse(await L.kv1('GET',uKey(e))||'null')||{email:e,name:'',tel:'',adr:'',orders:[]}}catch(x){return{email:e,name:'',tel:'',adr:'',orders:[]}}}
const putUser=(e,u)=>L.kv1('SET',uKey(e),JSON.stringify(u));
const cleanOrd=a=>(Array.isArray(a)?a:[]).filter(isO).map(x=>({sid:s(x.sid,40),id:s(x.id,40),tk:s(x.tk,40),no:s(x.no,12),t:+x.t||0,shop:s(x.shop,80),tel:s(x.tel,30),cur:s(x.cur,4)})).filter(x=>/^[\w-]{4,40}$/.test(x.sid)&&x.id&&/^[0-9a-f]{16,40}$/.test(x.tk));
function addOrd(u,list){const m=new Map((u.orders||[]).map(x=>[x.sid+'|'+x.id,x]));for(const x of cleanOrd(list))m.set(x.sid+'|'+x.id,x);u.orders=[...m.values()].sort((a,b)=>a.t-b.t).slice(-100);return u}
const pubUser=u=>({ref:RF.RE.test(u.ref||'')?u.ref:'',email:u.email,name:u.name||'',tel:u.tel||'',adr:u.adr||'',orders:u.orders||[],fav:u.fav||[],fol:u.fol||[]});
/* favoris (« boutique|article ») et boutiques suivies, gardés avec le compte */
const cleanFav=a=>(Array.isArray(a)?a:[]).map(x=>String(x||'')).filter(x=>/^[\w-]{4,40}\|[\w-]{1,40}$/.test(x)).slice(-200);
const cleanFol=a=>[...new Set((Array.isArray(a)?a:[]).map(x=>String(x||'')).filter(x=>/^[\w-]{4,40}$/.test(x)))].slice(-100);
async function account(a,q,req,res){
  if(a==='cfg')return L.ok(res,{mail:mailOk(),tel:1});
  /* connexion par numéro de téléphone et code secret (4 à 6 chiffres), sans e-mail : le compte est créé à la première connexion */
  if(a==='tlogin'){if(req.method!=='POST')return L.err(res,405,'method');const raw=String(q.tel||'').trim(),dg=raw.replace(/\D/g,'').replace(/^00/,'');if(dg.length<8||dg.length>15)return L.err(res,400,'tel');
    const pin=String(q.pin||'');if(!/^\d{4,6}$/.test(pin))return L.err(res,400,'pin');const ip=String(req.headers['x-forwarded-for']||'').split(',')[0].trim()||'ip';if(await L.limited('mktl:'+ip,30,3600))return L.err(res,429,'too_many');
    const e='tel:'+dg,K='bf:mkpin:'+L.sha(e),FK='bf:rl:mktf:'+L.sha(e);let r=null;try{r=JSON.parse(await L.kv1('GET',K)||'null')}catch(x){}
    if(!r){if(!q.create)return L.err(res,404,'new');if(L.weakPw(pin,dg))return L.err(res,400,'weak');const salt=L.rnd(8);r={s:salt,h:L.pwHash(pin,salt),t:Date.now(),...(/^\d{4}-\d{2}-\d{2}$/.test(String(q.cg||''))?{cg:q.cg}:{})/* version des conditions acceptée */};await L.kv1('SET',K,JSON.stringify(r))}
    else{if((+await L.kv1('GET',FK)||0)>=8)return L.err(res,429,'locked');if(!L.same(r.h,L.pwHash(pin,r.s))){await L.limited('mktf:'+L.sha(e),8,3600);return L.err(res,401,'pin')}}
    const tk=L.rnd(24);await L.pipe([['SET','bf:mks:'+L.sha(tk),e],['EXPIRE','bf:mks:'+L.sha(tk),180*L.DAY/1000]]);
    const u=addOrd(await getUser(e),q.orders);if(!u.tel)u.tel=s(raw,30);await putUser(e,u);return L.ok(res,{tk,user:pubUser(u),...(L.weakPw(pin,dg)?{weak:1}:{})})}
  /* code secret oublié : un code à 6 chiffres envoyé par WhatsApp (API WhatsApp si elle est configurée, sinon par l'assistance depuis l'espace super admin) */
  if(a==='treset1'){if(req.method!=='POST')return L.err(res,405,'method');const raw=String(q.tel||'').trim(),dg=raw.replace(/\D/g,'').replace(/^00/,'');if(dg.length<8||dg.length>15)return L.err(res,400,'tel');
    const ip=String(req.headers['x-forwarded-for']||'').split(',')[0].trim()||'ip';if(await L.limited('mkr1:'+ip,10,3600)||await L.limited('mkr1t:'+dg,3,3600))return L.err(res,429,'too_many');
    const e='tel:'+dg,ex=await L.kv1('GET','bf:mkpin:'+L.sha(e));const via=WA.on()?'auto':'admin';if(!ex)return L.ok(res,{ok:1,via});
    const code=String(L.crypto.randomInt(100000,1000000));await L.kv1('SET','bf:mkrst:'+L.sha(e),JSON.stringify({h:L.sha('rst:'+code),n:0,t:Date.now()}),'EX','900');
    if(via==='auto'){try{await WA.code(dg,code)}catch(x){await L.kv1('HSET','bf:rstq',dg,JSON.stringify({tel:raw,dg,code,t:Date.now(),err:1}));return L.ok(res,{ok:1,via:'admin'})}}
    else await L.kv1('HSET','bf:rstq',dg,JSON.stringify({tel:raw,dg,code,t:Date.now()}));return L.ok(res,{ok:1,via})}
  if(a==='treset2'){if(req.method!=='POST')return L.err(res,405,'method');const dg=String(q.tel||'').replace(/\D/g,'').replace(/^00/,''),e='tel:'+dg,pin=String(q.pin||''),c=String(q.code||'').trim();
    if(!/^\d{4,6}$/.test(pin))return L.err(res,400,'pin');if(L.weakPw(pin,dg))return L.err(res,400,'weak');const K='bf:mkrst:'+L.sha(e);let r=null;try{r=JSON.parse(await L.kv1('GET',K)||'null')}catch(x){}if(!r)return L.err(res,410,'expired');
    if(r.n>=5){await L.kv1('DEL',K);return L.err(res,410,'expired')}if(!L.same(r.h,L.sha('rst:'+c))){r.n++;await L.kv1('SET',K,JSON.stringify(r),'EX','900');return L.err(res,401,'code')}
    const salt=L.rnd(8);await L.pipe([['SET','bf:mkpin:'+L.sha(e),JSON.stringify({s:salt,h:L.pwHash(pin,salt),t:Date.now()})],['SET','bf:mkrsto:'+L.sha(e),String(Date.now()),'EX',String(30*86400)],['DEL',K],['DEL','bf:rl:mktf:'+L.sha(e)],['HDEL','bf:rstq',dg]]);try{await require('./_pers.js').reset(e)}catch(x){console.error('pers',x&&x.message)}
    const tk=L.rnd(24);await L.pipe([['SET','bf:mks:'+L.sha(tk),e],['EXPIRE','bf:mks:'+L.sha(tk),180*L.DAY/1000]]);const u=addOrd(await getUser(e),q.orders);await putUser(e,u);return L.ok(res,{tk,user:pubUser(u)})}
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
  if(a==='mesave'){if(req.method!=='POST')return L.err(res,405,'method');const u=addOrd(await getUser(e),q.orders);if(isO(q.prof)){u.name=s(q.prof.name,60);u.tel=s(q.prof.tel,30).replace(/[^\d+ ]/g,'');u.adr=s(q.prof.adr,160)}if(Array.isArray(q.fav))u.fav=cleanFav(q.fav);if(Array.isArray(q.fol))u.fol=cleanFol(q.fol);await putUser(e,u);return L.ok(res,{user:pubUser(u)})}
  /* changer son code secret : l'ancien code est demandé */
  if(a==='tpin'){if(req.method!=='POST')return L.err(res,405,'method');if(!e.startsWith('tel:'))return L.err(res,400,'tel');const np=String(q.np||''),K='bf:mkpin:'+L.sha(e),F='mktf:'+L.sha(e);if(!/^\d{4,6}$/.test(np))return L.err(res,400,'np');
    if(L.weakPw(np,e))return L.err(res,400,'weak');if((+await L.kv1('GET','bf:rl:'+F)||0)>=8)return L.err(res,429,'locked');let r=null;try{r=JSON.parse(await L.kv1('GET',K)||'null')}catch(x){}
    if(!r||!L.same(r.h,L.pwHash(q.pin||'',r.s))){await L.limited(F,8,3600);return L.err(res,401,'pin')}
    const salt=L.rnd(8);await L.kv1('SET',K,JSON.stringify({s:salt,h:L.pwHash(np,salt),t:Date.now()}));return L.ok(res,{ok:true})}
  if(a==='logout'){try{await require('./_pers.js').out(q.ses,q.ep)}catch(x){}await L.kv1('DEL','bf:mks:'+L.sha(q.ses));return L.ok(res,{ok:true})}
  return L.err(res,400,'action')}
const ACC=['cfg','login','verify','me','mesave','logout','tlogin','treset1','treset2','tpin'];
/* ---------- parrainage client (api/_ref.js) : code d'invitation et amis invités ---------- */
async function refAct(a,q,req,res){const ip=String(req.headers['x-forwarded-for']||'').split(',')[0].trim()||'ip';
  if(a==='refnew'){if(req.method!=='POST')return L.err(res,405,'method');const d=String(q.d||'');if(!RF.DID.test(d))return L.err(res,400,'d');
    const e=q.ses?await sesUser(q.ses):null,u=e?await getUser(e):null;if(u&&RF.RE.test(u.ref||''))return L.ok(res,{code:u.ref});
    /* le téléphone propose son code (créé sur place pour partager tout de suite) : gardé s'il est libre ou déjà à lui, sinon un autre est donné */
    let code='';const c0=String(q.c||''),dh=RF.devH(d);if(RF.RE.test(c0)){const R=await RF.get(c0);if(R&&R.k==='c'&&R.d===dh)code=c0}
    if(!code){if(await L.limited('refn:'+ip,10,3600))return L.err(res,429,'too_many');
      if(RF.RE.test(c0)&&await L.kv1('SET','bf:refc:'+c0,JSON.stringify({k:'c',d:dh,t:Date.now()}),'NX'))code=c0;else code=await RF.create({k:'c',d:dh});if(!code)return L.err(res,503,'busy')}
    if(u){u.ref=code;await putUser(e,u)}return L.ok(res,{code})}
  if(a==='refst'){const c=String(q.c||''),R=await RF.get(c);if(!R||R.k!=='c')return L.err(res,404,'ref');if(await L.limited('refs:'+ip,120,3600))return L.err(res,429,'too_many');
    return L.ok(res,await RF.clientState(c,shopData))}
  return L.err(res,400,'action')}
/* ---------- accueil du marché : toutes les boutiques et tous leurs articles, gardés 2 minutes en mémoire ---------- */
const FEED_K='bf:mk:feed4';
const pad2=n=>String(n).padStart(2,'0'),mkey=d=>d.getUTCFullYear()+'-'+pad2(d.getUTCMonth()+1);
const logoUrl=(id,logo)=>logo?'/api/market?a=logo&id='+encodeURIComponent(id)+'&v='+vOf(logo):'';
const rtOf=v=>{try{const o=JSON.parse(v||'null');return o&&o.n>0?{n:o.n,a:Math.round(o.s/o.n*10)/10}:null}catch(e){return null}};
async function buildAll(){const raw=await L.kv1('GET',FEED_K);if(raw){try{return JSON.parse(raw)}catch(e){}}
  const all=await L.kv1('HGETALL','bf:mk:idx')||[],idx=[];for(let i=0;i<all.length;i+=2){try{idx.push(JSON.parse(all[i+1]))}catch(e){}}
  idx.sort((x,y)=>(y.t||0)-(x.t||0));const rta=await L.kv1('HGETALL','bf:mkrt')||[],RT={};for(let i=0;i<rta.length;i+=2)RT[rta[i]]=rtOf(rta[i+1]);
  const n=new Date(),ms=[mkey(n),mkey(new Date(Date.UTC(n.getUTCFullYear(),n.getUTCMonth()-1,1)))],shops=[],items=[];
  const HID=await require('./_trust.js').hidden().catch(()=>({}));
  await Promise.all(idx.slice(0,80).filter(x=>!HID[String(x.id||'')]).map(async x=>{try{const d=await shopData(String(x.id||''));if(!d)return;const id=d.T.shop.id,IX=await imgIdx(id),sh=pubShop(d.T,IX),its=pubItems(d.P,d.O,IX,id);
    /* articles les plus vendus : ventes en caisse du mois et du mois précédent, plus les commandes en ligne remises */
    const sold={};const[m1,m0]=await L.pipe([['HGET',d.D,id+'_m'+ms[0]],['HGET',d.D,id+'_m'+ms[1]]]);
    for(const m of[m1,m0]){let M=null;try{M=JSON.parse(m||'null')}catch(e){}for(const sl of(M&&M.sales)||[])if(isO(sl)&&!sl.void)for(const i of sl.items||[])if(isO(i)&&i.pid)sold[i.pid]=(sold[i.pid]||0)+(+i.qty||0)}
    for(const o of d.O.list||[])if(isO(o)&&(o.st==='remise'||o.st==='livree'))for(const i of o.items||[])if(isO(i))sold[i.pid]=(sold[i.pid]||0)+(+i.qty||0);
    shops.push({id,kind:sh.kind,name:sh.name,city:sh.city,country:sh.country,cur:sh.cur,desc:sh.desc.slice(0,140),hours:sh.hours,logo:logoUrl(id,x.logo),cover:sh.cover,retrait:sh.retrait,livraison:sh.livraison,fee:sh.fee,dk:sh.dk,open:sh.open,geo:sh.geo,mkt:sh.mkt,stall:sh.stall,rt:RT[id]||null,n:its.length,t:x.t||0});
    for(const i of its)items.push({s:id,id:i.id,name:i.name,cat:i.cat,unit:i.unit,price:i.price,old:i.old||0,img:i.img,avail:i.avail,t0:i.t0||0,sold:Math.round((sold[i.id]||0)*1000)/1000})}catch(e){}}));
  shops.sort((a,b)=>b.t-a.t);let F={t:Date.now(),shops,items:items.slice(0,4000)},js=JSON.stringify(F);
  while(js.length>900000&&F.items.length>200){F.items=F.items.slice(0,Math.floor(F.items.length*.8));js=JSON.stringify(F)}
  try{await L.kv1('SET',FEED_K,js,'EX','120')}catch(e){}return F}
/* ---------- marchés : nombre de boutiques par marché, boutiques d'un marché et boutiques proches ---------- */
const KM=(a,b)=>{const r=x=>x*Math.PI/180,dl=r(b.lat-a.lat),dn=r(b.lng-a.lng),h=Math.sin(dl/2)**2+Math.cos(r(a.lat))*Math.cos(r(b.lat))*Math.sin(dn/2)**2;return 12742*Math.asin(Math.sqrt(h))};
/* ---------- vendeurs mobiles : position partagée par le vendeur quand il touche « Je suis en vente » (bf:vpos) ----------
   Jamais sans son accord : « J'arrête » efface la position. Une position de plus de 10 minutes n'est plus montrée
   (application fermée, plus de réseau) : le vendeur apparaît alors « pas en vente en ce moment ». */
const LIVE_MS=10*6e4;
const liveOf=v=>{try{const p=JSON.parse(v||'null');return p&&Date.now()-p.t<LIVE_MS?{lat:Math.round(p.lat*1e4)/1e4,lng:Math.round(p.lng*1e4)/1e4,t:p.t}:null}catch(e){return null}};
async function livePos(ids){if(ids&&!ids.length)return{};const out={};
  if(ids){const v=await L.kv1('HMGET','bf:vpos',...ids)||[];ids.forEach((id,j)=>{const p=liveOf(v[j]);if(p)out[id]=p});return out}
  const a=await L.kv1('HGETALL','bf:vpos')||[];for(let i=0;i<a.length;i+=2){const p=liveOf(a[i+1]);if(p)out[a[i]]=p}return out}
/* fiche d'un vendeur mobile : sa position du moment remplace l'adresse fixe (distance, frais de livraison) */
const withLive=(x,LV)=>x&&x.kind==='mobile'?{...x,geo:LV[x.id]?{lat:LV[x.id].lat,lng:LV[x.id].lng}:null,live:LV[x.id]||null}:x;
async function liveList(L0){const ids=L0.filter(x=>x&&x.kind==='mobile').map(x=>x.id);if(!ids.length)return L0;const LV=await livePos(ids);return L0.map(x=>withLive(x,LV))}
async function idxAll(){const all=await L.kv1('HGETALL','bf:mk:idx')||[],idx=[];for(let i=0;i<all.length;i+=2){try{idx.push(JSON.parse(all[i+1]))}catch(e){}}return idx}
async function places(){let raw=await L.kv1('GET','bf:places:c');if(raw){try{return JSON.parse(raw)}catch(e){}}
  const list=PL.pubList(await PL.all(L)),ids=new Set(list.map(m=>m.id)),n={},out={};
  for(const x of await idxAll()){if(x.mkt&&ids.has(x.mkt))n[x.mkt]=(n[x.mkt]||0)+1;else if(x.country)out[x.country]=(out[x.country]||0)+1}
  const P={list,n,out,t:Date.now()};try{await L.kv1('SET','bf:places:c',JSON.stringify(P),'EX','120')}catch(e){}return P}
async function cardOf(x){const d=await shopData(String(x.id||''));if(!d)return null;const id=d.T.shop.id,IX=await imgIdx(id),sh=pubShop(d.T,IX),its=pubItems(d.P,d.O,IX,id),rt=rtOf(await L.kv1('HGET','bf:mkrt',id));
  return{id,kind:sh.kind,name:sh.name,city:sh.city,country:sh.country,cur:sh.cur,desc:sh.desc.slice(0,140),hours:sh.hours,logo:logoUrl(id,x.logo),cover:sh.cover,retrait:sh.retrait,livraison:sh.livraison,fee:sh.fee,dk:sh.dk,open:sh.open,geo:sh.geo,mkt:sh.mkt,stall:sh.stall,rt,n:its.length,t:x.t||0}}
async function market(q,res){const id=String(q.id||'');if(!/^[\w-]{2,40}$/.test(id))return L.err(res,400,'id');const CK='bf:mkt:c:'+id;
  const raw=await L.kv1('GET',CK);if(raw)return mktOut(raw,res);
  const P=await places(),m=P.list.find(x=>x.id===id);if(!m)return L.err(res,404,'mkt');const idx=await idxAll();
  /* dans le marché : le commerçant l'a choisi ; près du marché : boutique hors marché à moins de 2 km */
  const inM=idx.filter(x=>x.mkt===id),near=idx.filter(x=>x.mkt!==id&&x.geo&&KM(m,x.geo)<=2).sort((a,b)=>KM(m,a.geo)-KM(m,b.geo));
  const build=async L0=>(await Promise.all(L0.slice(0,60).map(x=>cardOf(x).catch(()=>null)))).filter(Boolean);
  const out=JSON.stringify({mkt:{...m,n:inM.length},shops:await build(inM),near:await build(near.slice(0,20))});
  try{await L.kv1('SET',CK,out,'EX','60')}catch(e){}return mktOut(out,res)}
/* positions des vendeurs mobiles du marché, ajoutées à chaque réponse (jamais gardées en mémoire) */
async function mktOut(raw,res){let j;try{j=JSON.parse(raw)}catch(e){j=null}if(j&&Array.isArray(j.shops)){j.shops=await liveList(j.shops);j.near=await liveList(j.near||[])}return L.ok(res,j||{})}
const nrm=x=>String(x||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
const disc=i=>i.old>0?(i.old-i.price)/i.old:0;
async function feed(q,res){const F=await buildAll(),live=F.items.filter(i=>i.avail>0),top=(L0,f,n)=>L0.slice().sort(f).slice(0,n);
  const cats={};for(const i of live){const c=i.cat||'Divers';cats[c]=(cats[c]||0)+1}
  const fol=String(q.fol||'').split(',').filter(x=>/^[\w-]{4,40}$/.test(x)).slice(0,100),fs=new Set(fol),wk=Date.now()-7*L.DAY;
  return L.ok(res,{t:F.t,shops:await liveList(F.shops),
    promo:top(live.filter(i=>i.old>0),(a,b)=>disc(b)-disc(a),12),
    nouv:top(live.filter(i=>i.t0>0),(a,b)=>b.t0-a.t0,16),
    best:top(live.filter(i=>i.sold>0),(a,b)=>b.sold-a.sold,16),
    cheap:top(live,(a,b)=>a.price-b.price,16),
    cats:Object.entries(cats).sort((a,b)=>b[1]-a[1]).slice(0,24).map(([c,n])=>({c,n})),
    /* Prix du jour : produits de base au prix le plus bas, par pays */
    pj:await PX.prices(F).then(x=>x.c).catch(()=>({})),
    /* promotions et nouveautés des boutiques suivies, pour prévenir le client */
    fp:fol.length?F.items.filter(i=>fs.has(i.s)&&(i.old>0||i.t0>wk)).slice(0,40):[]})}
/* recherche d'articles ; k=sup : seulement les supermarchés et grands magasins ; c : un pays */
function find(q,res){return buildAll().then(F=>{const w=nrm(q.q).split(/\s+/).filter(Boolean).slice(0,6),cat=String(q.cat||''),sid=String(q.s||''),SN={},ok=new Set(),sup=q.k==='sup',c=String(q.c||'');
  F.shops.forEach(x=>{SN[x.id]=nrm(x.name);if((!sup||x.kind==='super'||x.kind==='grand')&&(!c||!x.country||x.country===c))ok.add(x.id)});
  let L0=F.items.filter(i=>ok.has(i.s)&&(!cat||(i.cat||'Divers')===cat)&&(!sid||i.s===sid)&&w.every(t=>nrm(i.name+' '+i.cat).includes(t)||(SN[i.s]||'').includes(t)));
  const so=String(q.sort||'prix');L0.sort(so==='promo'?(a,b)=>disc(b)-disc(a):so==='new'?(a,b)=>b.t0-a.t0:so==='best'?(a,b)=>b.sold-a.sold:(a,b)=>(b.avail>0)-(a.avail>0)||a.price-b.price);
  return L.ok(res,{n:L0.length,list:L0.slice(0,90)})})}
async function logoGet(q,res){const id=String(q.id||'');if(!/^[\w-]{4,40}$/.test(id))return L.err(res,400,'id');let x=null;try{x=JSON.parse(await L.kv1('HGET','bf:mk:idx',id)||'null')}catch(e){}
  const m=String(x&&x.logo||'').match(/^data:image\/(jpeg|png|webp|gif);base64,([A-Za-z0-9+/=]+)$/);if(!m)return L.err(res,404,'img');const buf=Buffer.from(m[2],'base64');
  res.statusCode=200;res.setHeader('Content-Type','image/'+m[1]);res.setHeader('Cache-Control','public, max-age=31536000, s-maxage=31536000, immutable');res.setHeader('Content-Length',buf.length);res.end(buf)}
/* avis du client : une note de 1 à 5 étoiles par commande remise, vérifiée avec le jeton de la commande */
async function rate(q,req,res){if(req.method!=='POST')return L.err(res,405,'method');const ip=String(req.headers['x-forwarded-for']||'').split(',')[0].trim()||'ip';if(await L.limited('mkr:'+ip,40,3600))return L.err(res,429,'too_many');
  const d=await shopData(String(q.id||''));if(!d)return L.err(res,404,'shop');const id=d.T.shop.id,o=(d.O.list||[]).find(x=>isO(x)&&x.id===String(q.o||'')),tk=String(q.tk||''),n=Math.round(+q.n||0);
  if(!o||!/^[0-9a-f]{16,40}$/.test(tk)||!L.same(o.tkh||'',L.sha(tk)))return L.err(res,403,'order');if(!(o.st==='remise'||o.st==='livree'))return L.err(res,409,'state');if(n<1||n>5)return L.err(res,400,'n');
  await L.kv1('HSET','bf:mkrate:'+id,o.id,String(n));const a=await L.kv1('HVALS','bf:mkrate:'+id)||[];const S0=a.reduce((t,v)=>t+(+v||0),0);
  await L.kv1('HSET','bf:mkrt',id,JSON.stringify({n:a.length,s:S0}));return L.ok(res,{rt:rtOf(JSON.stringify({n:a.length,s:S0}))})}
/* ---------- marchandage : la boutique fixe un prix plancher (jamais montré) ; au-dessus il est accepté tout de suite,
   en dessous la boutique répond par un dernier prix, entre l'offre et le prix affiché. Trois offres par article et par jour. ---------- */
const negOf=p=>{const m=Math.round(+p.pmin||0);return m>0&&m<+p.price?m:0};
const stepOf=v=>v>=20000?500:v>=5000?100:v>=1000?50:25;
async function offer(q,req,res){if(req.method!=='POST')return L.err(res,405,'method');const ip=String(req.headers['x-forwarded-for']||'').split(',')[0].trim()||'ip';if(await L.limited('mkof:'+ip,60,3600))return L.err(res,429,'too_many');
  const d=await shopData(String(q.id||''));if(!d)return L.err(res,404,'shop');const sid=d.T.shop.id,pid=String(q.pid||''),p=(d.P.list||[]).find(x=>isO(x)&&x.id===pid&&x.pub&&+x.price>0);if(!p)return L.err(res,404,'item');
  const min=negOf(p);if(!min||promoOf(p))return L.err(res,409,'noneg');const v=Math.round(+q.price||0);if(!(v>0))return L.err(res,400,'price');
  if(await L.limited('mkofi:'+ip+':'+sid+':'+pid,3,86400))return L.err(res,429,'too_many');
  const put=async price=>{const tk=L.rnd(8);await L.kv1('SET','bf:off:'+tk,JSON.stringify({sid,pid,price,t:Date.now()}),'EX','86400');return tk};
  if(v>=min){const price=Math.min(v,+p.price);return L.ok(res,{ok:1,price,tk:await put(price),until:Date.now()+L.DAY})}
  const st=stepOf(+p.price),c=Math.min(+p.price,Math.max(min,Math.ceil((v+(+p.price))/2/st)*st));return L.ok(res,{ok:0,counter:c,tk:await put(c),until:Date.now()+L.DAY})}
/* note du livreur donnée par le client après la remise */
async function crate(q,req,res){if(req.method!=='POST')return L.err(res,405,'method');const ip=String(req.headers['x-forwarded-for']||'').split(',')[0].trim()||'ip';if(await L.limited('mkcr:'+ip,40,3600))return L.err(res,429,'too_many');
  const d=await shopData(String(q.id||''));if(!d)return L.err(res,404,'shop');const sid=d.T.shop.id,o=(d.O.list||[]).find(x=>isO(x)&&x.id===String(q.o||'')),tk=String(q.tk||''),n=Math.round(+q.n||0);
  if(!o||!/^[0-9a-f]{16,40}$/.test(tk)||!L.same(o.tkh||'',L.sha(tk)))return L.err(res,403,'order');if(!(o.st==='remise'||o.st==='livree'))return L.err(res,409,'state');if(n<1||n>5)return L.err(res,400,'n');
  const cid=String((isO(o.rem)&&o.rem.cid)||(isO(o.cour)&&o.cour.id)||'');if(!/^c[0-9a-f]{12}$/.test(cid))return L.err(res,409,'cour');
  await L.kv1('HSET','bf:cratev:'+cid,sid+'|'+o.id,String(n));const a=await L.kv1('HVALS','bf:cratev:'+cid)||[],S0=a.reduce((t,v)=>t+(+v||0),0);
  await L.kv1('HSET','bf:crt',cid,JSON.stringify({n:a.length,s:S0}));return L.ok(res,{rt:{n:a.length,a:Math.round(S0/a.length*10)/10}})}
/* le client répond à la proposition de la boutique (quantités ajustées, article remplacé) : il l'accepte ou la refuse */
async function oprop(q,req,res){if(req.method!=='POST')return L.err(res,405,'method');const ip=String(req.headers['x-forwarded-for']||'').split(',')[0].trim()||'ip';if(await L.limited('mkp:'+ip,40,3600))return L.err(res,429,'too_many');
  const d=await shopData(String(q.id||''));if(!d)return L.err(res,404,'shop');const sid=d.T.shop.id,oid=String(q.o||''),tk=String(q.tk||''),yes=!!q.ok;if(!/^[0-9a-f]{16,40}$/.test(tk))return L.err(res,403,'order');
  let why='',out=null;const ok=await L.update(d.D,d.R,sid+'_orders',raw=>{let O;try{O=JSON.parse(raw||'null')}catch(e){O=null}const o=O&&Array.isArray(O.list)&&O.list.find(x=>isO(x)&&x.id===oid);
    if(!o||!L.same(o.tkh||'',L.sha(tk))){why='order';return}if(o.st!=='nouvelle'||!isO(o.prop)||!Array.isArray(o.prop.items)){why='state';return}
    if(String(q.t||'')&&String(q.t)!==String(o.prop.t)){why='changed';return}
    const step=(st,n)=>{o.h=Array.isArray(o.h)?o.h:[];o.h.push({st,t:Date.now(),by:'client',...(n?{n:s(n,160)}:{})});if(o.h.length>40)o.h=o.h.slice(-40)};
    if(!yes){o.st='refusee';o.why='Proposition de la boutique refusée par le client';o.done=Date.now();step('refusee',o.why);delete o.prop;out=o;return JSON.stringify(O)}
    /* stock : les autres commandes en cours gardent leur réserve, celle-ci libère la sienne */
    const res0=reservedBy({list:O.list.filter(x=>x!==o)}),by=new Map((d.P.list||[]).filter(isO).map(p=>[p.id,p])),lines=[];
    for(const i of o.prop.items){if(!isO(i))continue;const n=Math.round((+i.qty||0)*1000)/1000;if(!(n>0))continue;const p=by.get(String(i.pid));if(!p){why='item';return}
      if(n>availOf(p,res0)+1e-9){why='stock';return}lines.push({pid:p.id,name:s(p.name,80),unit:s(p.unit,20),qty:n,price:Math.max(0,+i.price||0)})}
    if(!lines.length){why='items';return}
    const sub=Math.round(lines.reduce((a,l)=>a+l.qty*l.price,0));o.items=lines;o.sub=sub;o.total=sub+(+o.fee||0);if(o.bf){const b=bfOf(sub,+o.fee||0);if(b.bf)o.bf=b.bf}
    if(o.prop.ready>Date.now())o.ready=+o.prop.ready;delete o.prop;o.st='acceptee';step('acceptee','Proposition de la boutique acceptée');out=o;return JSON.stringify(O)});
  if(why)return L.err(res,why==='order'?404:409,why);if(!ok||!out)return L.err(res,503,'busy');
  try{await AL.toShop(sid,{title:(yes?'👍 Proposition acceptée · ':'👎 Proposition refusée · ')+out.no,body:s(out.client&&out.client.name,60)+(yes?' accepte vos changements : préparez la commande.':' refuse vos changements : la commande est annulée.'),tag:'o-'+out.id})}catch(e){}
  return L.ok(res,{order:pubOrder(out)})}
/* repère de livraison d'une commande, pour la boutique (code administrateur ou vendeur) */
async function orep(q,req,res){const k=String(q.k||'');if(!/^[A-Z2-9]{20}$/.test(k))return L.err(res,403,'key');const ko=await L.keyOf(k);if(!ko)return L.err(res,403,'key');
  const sid=await L.kv1('HGET','bf:nsmap',ko.ns);if(!sid||sid!==String(q.id||''))return L.err(res,403,'shop');const oid=String(q.o||'');if(!/^[\w-]{4,40}$/.test(oid))return L.err(res,400,'order');
  const r=await PX.repGet(sid,oid);if(!r)return L.err(res,404,'rep');return L.ok(res,{rep:r})}
/* frais de service Cauriva, figés sur la commande au moment où elle est passée (seulement si la commission ou la part livraison est allumée) :
   c : % de commission sur les articles, ca : montant · d : % sur les frais de livraison, da : montant. Jamais sur les ventes en caisse. */
function bfOf(sub,fee){const M=L.moneyNow(),b={};if(M.com.on&&M.com.pct>0){b.c=M.com.pct;b.ca=Math.round(sub*M.com.pct/100)}if(M.dlv.on&&M.dlv.pct>0&&fee>0){b.d=M.dlv.pct;b.da=Math.round(fee*M.dlv.pct/100)}return b.c||b.d?{bf:b}:{}}
module.exports=async(req,res)=>{if(L.KV_URL&&L.KV_TOK)await L.money().catch(()=>{});
  res.setHeader('Cache-Control','no-store');
  if(!L.KV_URL||!L.KV_TOK)return L.err(res,503,'not_configured');
  try{const q=req.method==='GET'?(req.query||{}):L.body(req),a=String(q.a||'');
    if(ACC.includes(a))return await account(a,q,req,res);
    if(a==='refnew'||a==='refst')return await refAct(a,q,req,res);
    if(a==='shops'){const all=await L.kv1('HGETALL','bf:mk:idx')||[],list=[];for(let i=0;i<all.length;i+=2){try{list.push(JSON.parse(all[i+1]))}catch(e){}}
      list.sort((x,y)=>(y.t||0)-(x.t||0));const out=list.slice(0,300);
      /* photo de couverture de chaque boutique (les 60 premières) */
      await Promise.all(out.slice(0,60).map(async x=>{try{const c=JSON.parse(await L.kv1('HGET','bf:mkimgi:'+x.id,'_cover')||'null');x.cover=Array.isArray(c)&&c[0]?imgUrl(x.id,'_cover',1,c[0]):''}catch(e){}}));return L.ok(res,{list:await liveList(out)})}
    if(a==='shop'){const d=await shopData(String(q.id||''));if(!d)return L.err(res,404,'shop');if((await require('./_trust.js').hidden())[d.T.shop.id])return L.err(res,404,'shop');const IX=await imgIdx(d.T.shop.id);const sh=(await liveList([pubShop(d.T,IX)]))[0];sh.rt=rtOf(await L.kv1('HGET','bf:mkrt',d.T.shop.id));{const ex=require('./_ship.js').exOf(d.T.shop.mk);if(ex)sh.ex=ex}try{const ES=require('./_esc.js');{const vf=(await ES.vfMap([d.T.shop.id]))[d.T.shop.id];if(vf)sh.vf=vf}if(sh.ex&&ES.on(d.T.shop.country||'')){sh.epay=1;if(require('./_trust.js').cfg().must){sh.emust=1;sh.ex={...sh.ex,pay:''}}}}catch(x){}return L.ok(res,{shop:sh,items:pubItems(d.P,d.O,IX,d.T.shop.id)})}
    /* positions du moment des vendeurs mobiles (le point qui bouge sur la carte), demandées toutes les 30 secondes */
    if(a==='live'){const ids=[...new Set(String(q.ids||'').split(',').filter(x=>/^[\w-]{4,40}$/.test(x)))].slice(0,40);return L.ok(res,{live:await livePos(ids),now:Date.now()})}
    /* le vendeur mobile partage sa position (« Je suis en vente ») ou l'arrête (« J'arrête ») : code de la boutique, administrateur ou vendeur */
    if(a==='vpos'){if(req.method!=='POST')return L.err(res,405,'method');const k=String(q.k||'');if(!/^[A-Z2-9]{20}$/.test(k))return L.err(res,403,'key');const ko=await L.keyOf(k);if(!ko)return L.err(res,403,'key');
      const sid=await L.kv1('HGET','bf:nsmap',ko.ns),rec=sid&&await L.getShop(sid);if(!rec)return L.err(res,403,'shop');
      if(q.off){await L.kv1('HDEL','bf:vpos',sid);return L.ok(res,{off:true})}
      if(L.isRO(rec))return L.err(res,403,'ro');let T=null;try{T=JSON.parse(await L.kv1('HGET',ko.ns+':d','team')||'null')}catch(e){}
      const h=T&&T.shop;if(!isO(h)||h.id!==sid||kindOf(h)!=='mobile')return L.err(res,409,'kind');if(!isO(h.mk)||!h.mk.on)return L.err(res,409,'off');
      const la=+q.lat,ln=+q.lng;if(!isFinite(la)||!isFinite(ln)||Math.abs(la)>90||Math.abs(ln)>180||(!la&&!ln))return L.err(res,400,'pos');
      if(await L.limited('vpo:'+sid,240,3600))return L.err(res,429,'too_many');const t=Date.now();
      await L.kv1('HSET','bf:vpos',sid,JSON.stringify({lat:Math.round(la*1e5)/1e5,lng:Math.round(ln*1e5)/1e5,acc:Math.min(5000,Math.round(+q.acc||0)),t}));return L.ok(res,{t})}
    /* annuaire des marchés : pays, villes, marchés (gardé 5 minutes en mémoire) */
    if(a==='places')return L.ok(res,await places());
    if(a==='mkt')return await market(q,res);
    /* commande avec expédition par transporteur (autre ville ou autre pays) : voir _ship.js */
    if(a==='xorder'){const T=require('./_trust.js'),xd=await shopData(String(q.id||''));if(xd){if((await T.hidden())[xd.T.shop.id])return L.err(res,404,'shop');if(await T.blHit([isO(q.client)?q.client.tel:'']))return L.err(res,403,'bl')}
      const cap=xd?await T.capFor(xd.T.shop.id,xd.O,require('./_esc.js').on(xd.T.shop.country||'')&&T.cfg().must):Infinity;
      return await require('./_ship.js').order(q,req,res,{cap,shopData,pubShop,pubItems,holds,bfOf,pubOrder,after:async(id,order,tk,sh,q,cl)=>{
      try{const e=q.ses&&await sesUser(q.ses);if(e){const u=addOrd(await getUser(e),[{sid:id,id:order.id,tk,no:order.no,t:order.t,shop:sh.name,tel:sh.tel,cur:sh.cur}]);if(!u.name)u.name=cl.name;if(!u.tel)u.tel=cl.tel;await putUser(e,u)}}catch(x){}
      try{await AL.newOrder(id,order,sh)}catch(x){}try{await require('./video.js').attrib(id,order,q.vat)}catch(x){}}})}
    /* un commerçant propose un marché qui manque : le super administrateur le valide */
    if(a==='psug'){if(req.method!=='POST')return L.err(res,405,'method');const k=String(q.k||'');if(!/^[A-Z2-9]{20}$/.test(k))return L.err(res,403,'key');const ko=await L.keyOf(k);if(!ko||ko.r!=='a')return L.err(res,403,'role');
      const sid=await L.kv1('HGET','bf:nsmap',ko.ns),rec=sid&&await L.getShop(sid);if(!rec||L.isRO(rec))return L.err(res,403,'shop');
      const name=PL.s(q.name,80),city=PL.s(q.city,60),c=PL.s(q.country,40);if(name.length<3||city.length<2||!c)return L.err(res,400,'name');
      if(await L.limited('psug:'+sid,10,86400))return L.err(res,429,'too_many');
      const id='p-'+L.rnd(5),g=PL.geo(q.lat,q.lng);await L.kv1('HSET','bf:places:sug',id,JSON.stringify({id,name,city,c,...(g||{}),sid,shop:s(rec.name,80),t:Date.now()}));return L.ok(res,{id})}
    if(a==='img')return await imgGet(q,res);
    if(a==='feed')return await feed(q,res);
    if(a==='find')return await find(q,res);
    if(a==='logo')return await logoGet(q,res);
    /* paiement protégé (argent gardé jusqu'à la réception) : payer en ligne, confirmer la réception (api/_esc.js) */
    /* vérification de la boutique (pièces privées, code Mobile Money) : api/_kyc.js, éteinte par défaut */
    if(['kyst','kydoc','kysend','kycode'].includes(a))return await require('./_kyc.js').shopAct(a,q,req,res);
    if(a==='epay')return await require('./_esc.js').start(q,req,res,{shopData});
    if(a==='erecv')return await require('./_esc.js').recv(q,req,res);
    if(a==='rate')return await rate(q,req,res);
    if(a==='oprop')return await oprop(q,req,res);
    if(a==='offer')return await offer(q,req,res);
    if(a==='crate')return await crate(q,req,res);
    if(a==='orep')return await orep(q,req,res);
    /* panier commun : la boutique voit les autres boutiques du même panier (avec sa clé) */
    if(a==='grp'){const k=String(q.k||''),id=String(q.id||''),g=String(q.g||'');if(!/^[A-Z2-9]{20}$/.test(k)||!/^[0-9a-f]{16}$/.test(g))return L.err(res,400,'g');const ko=await L.keyOf(k);if(!ko)return L.err(res,403,'key');
      const sid=await L.kv1('HGET','bf:nsmap',ko.ns);if(!sid||sid!==id)return L.err(res,403,'key');const all=await L.kv1('HGETALL','bf:grp:'+g)||[],out=[];let me=false;
      for(let i=0;i<all.length;i+=2){try{const x=JSON.parse(all[i+1]);if(!x)continue;if(x.sid===sid){me=true;continue}out.push({name:x.name,tel:x.tel,city:x.city,no:x.no,mode:x.mode})}catch(e){}}if(!me)return L.err(res,403,'key');return L.ok(res,{list:out})}
    if(a==='imgput'||a==='imgdel'){if(req.method!=='POST')return L.err(res,405,'method');return await imgSet(q,res,a==='imgdel')}
    if(a==='imgs'){const id=String(q.id||'');if(!/^[\w-]{4,40}$/.test(id))return L.err(res,400,'id');const IX=await imgIdx(id),out={};for(const[k,v]of Object.entries(IX))out[k]=(v||[]).map((x,j)=>x?imgUrl(id,k,j+1,x):'');return L.ok(res,{list:out})}
    if(a==='track'){try{await AL.tick()}catch(x){}const d=await shopData(String(q.id||''));if(!d)return L.err(res,404,'shop');const tk=String(q.tk||''),ids=String(q.o||'').split(',').slice(0,20),out=[];
      for(const oid of ids){const o=(d.O.list||[]).find(x=>isO(x)&&x.id===oid);if(o&&/^[0-9a-f]{16,40}$/.test(tk)&&L.same(o.tkh||'',L.sha(tk)))out.push({...pubOrder(o),...require('./_ship.js').pub(o,d.T.shop.mk),h:(Array.isArray(o.h)?o.h:[]).slice(-20).map(x=>({st:x.st,t:x.t,n:x.st==='litige'||x.st==='echec'?x.n:undefined})),cour:o.cour&&o.cour.name?{id:s(o.cour.id,20),cid:s(o.cour.id,20),name:s(o.cour.name,60),tel:require('./_msg.js').hide()?'':s(o.cour.tel,30),ok:+o.cour.ok||0}:null,arr:o.st==='livraison'?+o.arr||0:0,pay:o.rem&&o.rem.pay||'',disp:o.disp||null})}
      /* position du livreur, seulement pendant la livraison et si elle a moins de 15 minutes */
      const en=out.filter(o=>o.st==='livraison'&&o.cour&&o.cour.id);if(en.length){const pv=await L.kv1('HMGET','bf:cpos',...en.map(o=>o.cour.id))||[];en.forEach((o,j)=>{try{const p=JSON.parse(pv[j]||'null');if(p&&Date.now()-p.t<15*6e4)o.pos={lat:p.lat,lng:p.lng,t:p.t}}catch(e){}})}
      {const cids=[...new Set(out.filter(o=>o.cour&&o.cour.id).map(o=>o.cour.id))];if(cids.length){const[rv,cv]=await Promise.all([L.kv1('HMGET','bf:crt',...cids),L.kv1('HMGET',d.r.ns+':cour',...cids)]);const R={},C={};cids.forEach((c,i)=>{try{const x=JSON.parse((rv||[])[i]||'null');if(x&&x.n>0)R[c]={n:x.n,a:Math.round(x.s/x.n*10)/10}}catch(e){}try{C[c]=JSON.parse((cv||[])[i]||'null')}catch(e){}});
        out.forEach(o=>{if(!o.cour||!o.cour.id)return;const x=C[o.cour.id];if(R[o.cour.id])o.cour.rt=R[o.cour.id];if(x&&x.pl)o.cour.pl=s(x.pl,20);if(x&&x.phv)o.cour.ph='/api/ops?a=cph&id='+encodeURIComponent(x.cid)+'&v='+x.phv})}}
      out.forEach(o=>{if(o.cour)delete o.cour.id});
      /* vendeur mobile : sa position du moment, pour aller vers lui ou le voir arriver (commande en cours seulement) */
      if(kindOf(d.T.shop)==='mobile'){const sid0=d.T.shop.id,p=(await livePos([sid0]))[sid0];out.forEach(o=>{o.mob=1;if(p&&OPEN.includes(o.st))o.spos=p})}
      if(out.length){const rv=await L.kv1('HMGET','bf:mkrate:'+d.T.shop.id,...out.map(o=>o.id))||[];out.forEach((o,j)=>{if(rv[j])o.rate=+rv[j]})}/* paiement protégé des expéditions : état de l'argent, et passage régulier (libération après 15 jours) */
      try{const ES=require('./_esc.js');await ES.decorate(d.T.shop.id,out,d.T.shop.country||'');await ES.sweep()}catch(x){}return L.ok(res,{orders:out})}
    /* frais de livraison exacts avant de commander, quand le vrai trajet par la route est allumé (même calcul que la commande) */
    if(a==='dfee'){const ip=String(req.headers['x-forwarded-for']||'').split(',')[0].trim()||'ip';if(await L.limited('mkdf:'+ip,60,3600))return L.err(res,429,'too_many');
      const d=await shopData(String(q.id||''));if(!d)return L.err(res,404,'shop');const sh=pubShop(d.T),pos=geoOf(isO(q.pos)?q.pos:{lat:q.lat,lng:q.lng});if(!pos)return L.err(res,400,'pos');
      const rk=await roadOf(sh,pos),df=dFee(sh,Math.max(0,Math.round(+q.sub||0)),pos,rk);return L.ok(res,{...df,...(rk?{road:1}:{})})}
    if(a==='order'){if(req.method!=='POST')return L.err(res,405,'method');
      const ip=String(req.headers['x-forwarded-for']||'').split(',')[0].trim()||'ip';if(await L.limited('mko:'+ip,15,3600))return L.err(res,429,'too_many');
      const id=String(q.id||''),d=await shopData(id);if(!d)return L.err(res,404,'shop');const sh=(await liveList([pubShop(d.T)]))[0];
      {const T=require('./_trust.js');if((await T.hidden())[id])return L.err(res,404,'shop');if(await T.blHit([isO(q.client)?q.client.tel:'']))return L.err(res,403,'bl')}
      const c=isO(q.client)?q.client:{},name=s(c.name,60),tel=s(c.tel,30).replace(/[^\d+ ]/g,'');
      /* point relais choisi : l'adresse de livraison devient celle du point relais, avec ses frais */
      const RL=q.mode==='livraison'&&q.relay?V3.relayPick(d.T.shop.mk,q.relay):null;if(q.mode==='livraison'&&q.relay&&!RL)return L.err(res,400,'relay');
      const adr=RL?s(RL.name+(RL.adr?' · '+RL.adr:''),160):s(c.adr,160),SL=q.slot?V3.slotPick(d.T.shop.mk,q.slot):null,FOR=q.for?V3.forOf(q.for):null;
      if(q.slot&&!SL)return L.err(res,400,'slot');if(q.for&&!FOR)return L.err(res,400,'for');const G=/^[0-9a-f]{16,40}$/.test(String(q.grp||''))?L.sha('g:'+q.grp).slice(0,16):'';if(name.length<2||tel.replace(/\D/g,'').length<8)return L.err(res,400,'client');
      const mode=q.mode==='livraison'?'livraison':'retrait';if(mode==='livraison'&&!sh.livraison||mode==='retrait'&&!sh.retrait)return L.err(res,400,'mode');if(mode==='livraison'&&adr.length<4)return L.err(res,400,'adr');
      /* frais selon la distance : la position du client (partagée au moment de commander) est nécessaire */
      const pos=mode==='livraison'&&!RL?geoOf(q.pos):null;if(mode==='livraison'&&!RL&&!pos&&((sh.dk.m==='km'&&sh.geo)||sh.kind==='mobile'))return L.err(res,400,'pos');
      const want=(Array.isArray(q.items)?q.items:[]).slice(0,60);if(!want.length)return L.err(res,400,'items');
      const RK=mode==='livraison'&&!RL&&pos?await roadOf(sh,pos):null;
      const tk=L.rnd(16),code=String(L.crypto.randomInt(100000,1000000)),oid='w'+L.rnd(8);let bad=null,order=null;
      /* livreur en ligne choisi par le client : la boutique le voit et peut lui confier la course */
      const WD=mode==='livraison'&&q.drv?await require('./_ride.js').pick(q.drv).catch(()=>null):null;
      /* repère de livraison (note vocale, photo du portail) : gardé à part, la commande n'en porte que la trace */
      let rp=null;if(mode==='livraison'&&isO(q.rep)){try{rp=await PX.repPut(id,oid,q.rep)}catch(e){rp=null}}
      if(await L.limited('mks:'+id,200,86400))return L.err(res,429,'too_many');
      /* prix obtenus en marchandant (valables 24 h, pour cet article de cette boutique) */
      const OFF={};{const tks=[...new Set(want.map(w=>isO(w)?String(w.off||''):'').filter(x=>/^[0-9a-f]{16}$/.test(x)))].slice(0,60);if(tks.length){const v=await L.kv1('MGET',...tks.map(t=>'bf:off:'+t))||[];tks.forEach((t,i)=>{try{const o=JSON.parse(v[i]||'null');if(o&&o.sid===id)OFF[t]=o}catch(e){}})}}
      /* écriture sans perte : le stock et les commandes sont relus juste avant d'enregistrer */
      const ok=await L.update(d.D,d.R,id+'_orders',raw=>{let O;try{O=JSON.parse(raw||'null')||{list:[],seq:0}}catch(e){O={list:[],seq:0}}O.list=Array.isArray(O.list)?O.list:[];
        const items=pubItems(d.P,O),by=new Map(items.map(i=>[i.id,i])),lines=[];bad=null;
        for(const w of want){const it=isO(w)&&by.get(String(w.pid));const n=Math.round((+w.qty||0)*1000)/1000;if(!it||!(n>0)){bad={error:'item'};return}if(n>it.avail+1e-9){bad={error:'stock',name:it.name,avail:it.avail};return}const of=OFF[String(w.off||'')],np=of&&of.pid===it.id&&of.price>0&&of.price<it.price?of.price:0;lines.push({pid:it.id,name:it.name,unit:it.unit,qty:n,price:np||it.price,...(np?{neg:it.price}:{})})}
        const sub=Math.round(lines.reduce((a,l)=>a+l.qty*l.price,0)),df=mode==='livraison'?(RL?{fee:RL.fee,km:null}:dFee(sh,sub,pos,RK)):{fee:0,km:null};if(df.far){bad={error:'far',km:df.km,max:sh.dk.x};return}const fee=df.fee;O.seq=(+O.seq||0)+1;
        order={id:oid,no:'W'+String(O.seq).padStart(4,'0'),t:Date.now(),st:'nouvelle',mode,client:{name,tel,adr},note:s(q.note,240),items:lines,sub,fee,total:sub+fee,code,tkh:L.sha(tk),...(df.km!=null?{km:df.km}:{}),...(pos?{cpos:pos}:{}),...(rp?{rep:rp}:{}),...(RL?{relay:{id:RL.id,name:RL.name,adr:RL.adr}}:{}),...(SL?{slot:SL}:{}),...(FOR?{for:FOR}:{}),...(G?{grp:G}:{}),...(WD?{wdrv:WD}:{}),...bfOf(sub,fee)};
        O.list.push(order);if(O.list.length>800)O.list=O.list.filter(x=>holds(x)||Date.now()-(x.t||0)<120*L.DAY).slice(-800);return JSON.stringify(O)});
      if(bad&&bad.error==='far')return L.err(res,400,'far');if(bad)return L.err(res,409,bad.error==='stock'?'stock':'item');if(!ok||!order)return L.err(res,503,'busy');
      try{const e=q.ses&&await sesUser(q.ses);if(e){const u=addOrd(await getUser(e),[{sid:id,id:oid,tk,no:order.no,t:order.t,shop:sh.name,tel:sh.tel,cur:sh.cur}]);if(!u.name)u.name=name;if(!u.tel)u.tel=tel;if(adr)u.adr=adr;await putUser(e,u)}}catch(x){}
      /* alerte sonore sur les téléphones de la boutique (propriétaire et vendeurs), même application fermée */
      try{await AL.newOrder(id,order,sh)}catch(x){}
      /* panier commun : les boutiques d'un même panier se voient entre elles (2 jours) */
      if(G){try{await L.pipe([['HSET','bf:grp:'+G,id,JSON.stringify({sid:id,name:sh.name,tel:sh.tel,city:sh.city,oid,no:order.no,mode,t:order.t})],['EXPIRE','bf:grp:'+G,2*86400]])}catch(x){}}
      /* articles commandés après une vidéo du fil « Découvrir » : comptés dans les statistiques de la vidéo */
      try{await require('./video.js').attrib(id,order,q.vat)}catch(x){}
      let rf=0;try{rf=await RF.onOrder(q,id,order)}catch(x){}
      return L.ok(res,{order:pubOrder(order),id:oid,tk,shop:{id,name:sh.name,tel:sh.tel},...(rf?{ref:1}:{})})}
    /* le client demande à être prévenu sur son téléphone quand ses commandes avancent */
    if(a==='osub'){if(req.method!=='POST')return L.err(res,405,'method');const ip=String(req.headers['x-forwarded-for']||'').split(',')[0].trim()||'ip';if(await L.limited('osub:'+ip,60,3600))return L.err(res,429,'too_many');
      const d=await shopData(String(q.id||''));if(!d)return L.err(res,404,'shop');const tk=String(q.tk||''),ids=String(q.o||'').split(',').slice(0,20);let n=0;
      for(const oid of ids){const o=(d.O.list||[]).find(x=>isO(x)&&x.id===oid);if(!o||!OPEN.includes(o.st)||!/^[0-9a-f]{16,40}$/.test(tk)||!L.same(o.tkh||'',L.sha(tk)))continue;if(await PU.addSub(d.T.shop.id+'|'+oid,q.sub,'bf:opush'))n++}
      return L.ok(res,{n})}
    return L.err(res,400,'action')
  }catch(e){return L.err(res,500,'server')}
};
module.exports.holds=holds;module.exports.dFee=dFee;module.exports.dkOf=dkOf;module.exports.placesData=places;module.exports.pubShop=pubShop;module.exports.buildAll=buildAll;
