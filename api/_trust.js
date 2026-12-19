/* Boutique Facile · confiance entre clients et boutiques (encaissement mixte) · © 2026 MESMIN — Tous droits réservés
   Tout est éteint par défaut ; chaque protection a son interrupteur dans Super admin › Sécurité (bf:money → trust).
   - must : expédition (autre ville, autre pays) payée seulement en ligne, argent gardé jusqu'à la réception (api/_esc.js)
   - cap  : paiement à l'avance hors de l'appli seulement pour une boutique vérifiée ; tant qu'elle a moins de « sales » commandes réussies,
            pas plus de « amt » par commande
   - pnum : numéro Mobile Money de la boutique affiché par l'appli (celui prouvé lors de la vérification), jamais envoyé par message
   - bl   : liste noire commune à tous les pays (numéros, pièces d'identité) : commandes, vérification, versements bloqués
   - low  : boutique masquée du Marché quand sa note moyenne est sous « min » avec au moins « n » avis
   - susp : boutique suspendue (masquée, sans nouvelles commandes) après « max » problèmes signalés en « days » jours
   Paiement en ligne selon le pays de la boutique : FedaPay aujourd'hui ; d'autres prestataires (Flutterwave, Paystack, Stripe)
   se branchent ici quand leurs comptes sont ouverts. */
const L=require('./_lib.js');
const isO=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const s=(x,n)=>String(x==null?'':x).replace(/[\u0000-\u001f<>]/g,' ').trim().slice(0,n);
const TDEF={must:false,cap:{on:false,amt:50000,sales:10},pnum:false,bl:false,low:{on:false,min:2.5,n:5},susp:{on:false,max:3,days:30}};
function cfg(){const x=(L.moneyNow()||{}).trust||{};return{...TDEF,...x,cap:{...TDEF.cap,...(x.cap||{})},low:{...TDEF.low,...(x.low||{})},susp:{...TDEF.susp,...(x.susp||{})}}}
/* ---------- prestataires de paiement en ligne selon le pays ---------- */
const nrm=x=>String(x||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z]/g,'');
/* pays où FedaPay encaisse le Mobile Money (à confirmer avec FedaPay pour chaque pays avant d'ouvrir) */
const FEDAPAY=['benin','togo','cotedivoire','senegal','niger','burkinafaso','mali','guinee'];
const PROVIDERS=[{id:'fedapay',name:'FedaPay',countries:FEDAPAY,ready:()=>!!String(process.env.FEDAPAY_SECRET_KEY||'').trim()}];
const provOf=country=>{const c=nrm(country);return PROVIDERS.find(p=>p.ready()&&(!c||p.countries.includes(c)))||null};
/* ---------- liste noire ---------- */
const telKey=v=>{const d=String(v||'').replace(/\D/g,'').replace(/^00/,'');return d.length>=8?'tel:'+d.slice(-8):''};
const idKey=v=>{const d=String(v||'').toUpperCase().replace(/[^A-Z0-9]/g,'');return d.length>=5?'id:'+d:''};
async function blHit(tels,ids){if(!cfg().bl)return null;const keys=[...(tels||[]).map(telKey),...(ids||[]).map(idKey)].filter(Boolean);if(!keys.length)return null;
  const v=await L.kv1('HMGET','bf:bl',...keys)||[];for(let i=0;i<keys.length;i++)if(v[i]){try{return{key:keys[i],...JSON.parse(v[i])}}catch(e){return{key:keys[i]}}}return null}
/* ---------- boutiques masquées : mal notées ou suspendues après trop de problèmes ---------- */
let HID=null,HID_T=0;
async function hidden(){const C=cfg();if(!C.low.on&&!C.susp.on)return{};if(HID&&Date.now()-HID_T<120000)return HID;const out={};
  if(C.low.on){const a=await L.kv1('HGETALL','bf:mkrt')||[];for(let i=0;i<a.length;i+=2){try{const o=JSON.parse(a[i+1]);if(o&&o.n>=C.low.n&&o.s/o.n<C.low.min)out[a[i]]={k:'low',a:Math.round(o.s/o.n*10)/10,n:o.n}}catch(e){}}}
  if(C.susp.on){const[d,x]=await L.pipe([['HGETALL','bf:disp'],['HGETALL','bf:suspx']]);const lift={},cnt={},since=Date.now()-C.susp.days*L.DAY;for(let i=0;i<(x||[]).length;i+=2)lift[x[i]]=+x[i+1]||0;
    for(let i=0;i<(d||[]).length;i+=2){try{const o=JSON.parse(d[i+1]);if(o&&o.sid&&o.t>=since&&o.t>(lift[o.sid]||0))cnt[o.sid]=(cnt[o.sid]||0)+1}catch(e){}}
    for(const sid in cnt)if(cnt[sid]>=C.susp.max)out[sid]={k:'susp',n:cnt[sid]}}
  HID=out;HID_T=Date.now();return out}
/* ---------- paiement à l'avance (hors de l'appli) : plafond des boutiques non vérifiées ou nouvelles ---------- */
/* renvoie le montant maximum d'une commande payée d'avance (Infinity : pas de limite ; 0 : refusée) */
async function capFor(sid,O,escOn){const C=cfg();if(!C.cap.on||escOn)return Infinity;
  const vf=(await require('./_esc.js').vfMap([sid]))[sid];if(!vf)return 0;
  const done=(O&&Array.isArray(O.list)?O.list:[]).filter(o=>isO(o)&&(o.st==='livree'||o.st==='remise')).length;return done>=C.cap.sales?Infinity:Math.max(0,+C.cap.amt||0)}
/* ---------- numéro de paiement vérifié (dossier de vérification accepté, numéro prouvé par le code) ---------- */
async function payNum(sid){if(!cfg().pnum)return undefined;let k=null;try{k=JSON.parse(await L.kv1('HGET','bf:kyc',sid)||'null')}catch(e){}
  return k&&k.st==='ok'&&k.mv?{num:'+'+k.momo,op:k.op||'',holder:k.holder||''}:null}
/* ce que l'application Pro et le Marché ont besoin de savoir */
const pubCfg=()=>{const C=cfg();return{must:C.must?1:0,pnum:C.pnum?1:0,cap:C.cap.on?{amt:C.cap.amt,sales:C.cap.sales}:null}};
/* ---------- super administrateur ---------- */
async function admin(a,b,res){
  if(a==='sf_tget'){const bl=await L.kv1('HGETALL','bf:bl')||[],list=[];for(let i=0;i<bl.length;i+=2){try{list.push({key:bl[i],...JSON.parse(bl[i+1])})}catch(e){}}list.sort((x,y)=>(y.t||0)-(x.t||0));
    HID=null;const H=await hidden(),names={};for(const sid in H){const r=await L.getShop(sid);names[sid]={name:r?r.name||'':'',tel:r?r.tel||'':''}}
    return L.ok(res,{cfg:cfg(),bl:list.slice(0,1000),hid:Object.entries(H).map(([sid,h])=>({sid,...h,...names[sid]})),prov:PROVIDERS.map(p=>({id:p.id,name:p.name,ready:p.ready()?1:0,countries:p.countries}))})}
  if(a==='sf_tcfg'){const X=L.moneyFix(await L.money(true)),c=isO(b.cfg)?b.cfg:{},T=cfg(),n=(v,lo,hi,d)=>{v=+v;return isFinite(v)?Math.max(lo,Math.min(hi,v)):d};
    for(const k of['must','pnum','bl'])if(c[k]!=null)T[k]=!!c[k];
    if(isO(c.cap)){if(c.cap.on!=null)T.cap.on=!!c.cap.on;if(c.cap.amt!=null)T.cap.amt=Math.round(n(c.cap.amt,0,1e9,50000));if(c.cap.sales!=null)T.cap.sales=Math.round(n(c.cap.sales,0,1000,10))}
    if(isO(c.low)){if(c.low.on!=null)T.low.on=!!c.low.on;if(c.low.min!=null)T.low.min=Math.round(n(c.low.min,1,5,2.5)*10)/10;if(c.low.n!=null)T.low.n=Math.round(n(c.low.n,1,1000,5))}
    if(isO(c.susp)){if(c.susp.on!=null)T.susp.on=!!c.susp.on;if(c.susp.max!=null)T.susp.max=Math.round(n(c.susp.max,1,100,3));if(c.susp.days!=null)T.susp.days=Math.round(n(c.susp.days,1,365,30))}
    X.trust=T;await L.kv1('SET','bf:money',JSON.stringify(X));await L.money(true);HID=null;await L.kv1('DEL','bf:mk:feed4').catch(()=>{});return L.ok(res,{cfg:cfg()})}
  if(a==='sf_bladd'){const k=b.kind==='id'?idKey(b.v):telKey(b.v);if(!k)return L.err(res,400,'v');await L.kv1('HSET','bf:bl',k,JSON.stringify({v:s(b.v,40),why:s(b.why,160),t:Date.now()}));return L.ok(res,{key:k})}
  if(a==='sf_bldel'){await L.kv1('HDEL','bf:bl',String(b.key||''));return L.ok(res,{ok:1})}
  if(a==='sf_lift'){const sid=String(b.sid||'');if(!/^[\w-]{4,40}$/.test(sid))return L.err(res,400,'id');await L.kv1('HSET','bf:suspx',sid,String(Date.now()));HID=null;await L.kv1('DEL','bf:mk:feed4').catch(()=>{});return L.ok(res,{ok:1})}
  return L.err(res,400,'action')}
module.exports={cfg,provOf,blHit,hidden,capFor,payNum,pubCfg,admin,telKey,idKey,PROVIDERS};
