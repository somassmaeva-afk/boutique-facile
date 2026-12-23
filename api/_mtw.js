/* Boutique Facile · forfaits de minutes des réunions vidéo · © 2026 MESMIN — Tous droits réservés
   Éteint au départ (bf:money, meet.pay). Allumé : chaque créateur a des minutes offertes par mois, puis utilise les minutes qu'il a achetées avec FedaPay.
   Peuvent acheter : les boutiques (s:<boutique>) et les comptes entrés par Cauriva Réunion (p:<personne>).
   Une minute compte pour chaque personne présente. Les minutes offertes partent en premier ; les minutes achetées n'expirent pas.
     bf:mtw          minutes achetées restantes, en secondes (hash) : <adresse du créateur> → s
     bf:mtwh:<adr>   achats et cadeaux (liste)          bf:mtwt:<adr>  dernier paiement commencé
     bf:mtu:<AAAAMM> f:<adr> secondes offertes utilisées · p secondes achetées utilisées · vm minutes vendues · va montant encaissé */
const L=require('./_lib.js'),PE=()=>require('./_pers.js');
const mon=()=>new Date().toISOString().slice(0,7).replace('-',''),U=()=>'bf:mtu:'+mon(),W='bf:mtw';
const PACKS=[{m:300,p:1000},{m:1000,p:2500},{m:3000,p:6000},{m:10000,p:18000}];
const n=(x,a,b)=>Math.max(a,Math.min(b,Math.round(+x)||0));
const fix=A=>[0,1,2,3].map(i=>{const x=Array.isArray(A)&&A[i]||{};return{m:n(x.m,0,1e6),p:n(x.p,0,1e7)}});
/* un forfait à 0 minute, ou à moins de 100 F (minimum FedaPay), n'est pas proposé */
const offers=C=>fix(C.packs).map((x,i)=>({...x,i})).filter(x=>x.m>0&&x.p>=100);
/* retire d secondes (offertes d'abord, achetées ensuite, jamais en dessous de 0) et rend ce qui reste ; d = 0 : lecture seule */
const LUA="local f=tonumber(redis.call('HGET',KEYS[1],'f:'..ARGV[1]) or '0') local d=tonumber(ARGV[2]) local r=math.max(0,tonumber(ARGV[3])-f) local a=math.min(d,r) if a>0 then redis.call('HINCRBY',KEYS[1],'f:'..ARGV[1],string.format('%d',a)) end local b=tonumber(redis.call('HGET',KEYS[2],ARGV[1]) or '0') local p=math.min(d-a,math.max(0,b)) if p>0 then b=redis.call('HINCRBY',KEYS[2],ARGV[1],string.format('%d',-p)) redis.call('HINCRBY',KEYS[1],'p',string.format('%d',p)) end return {r-a,b,tonumber(redis.call('HGET',KEYS[1],'s') or '0')-tonumber(redis.call('HGET',KEYS[1],'p') or '0')}";
const cmd=(by,d,C)=>['EVAL',LUA,'2',U(),W,by,String(d),String(C.free*60)];
/* free, bal : secondes · all : tout ce qui reste · go : de quoi démarrer (le plafond du mois ne bloque que les minutes offertes) */
const read=(r,C)=>{const free=+r[0]||0,bal=Math.max(0,+r[1]||0),hit=C.cap>0&&(+r[2]||0)>=C.cap*60;return{free,bal,all:free+bal,go:bal+(hit?0:free)>=60}};
const fund=async(by,C)=>read(await L.kv1(...cmd(by,0,C)),C);
const bal=async by=>Math.max(0,+(await L.kv1('HGET',W,by))||0);
/* ajoute des minutes (achat, cadeau ou correction du Super admin) */
async function credit(by,m,o={}){const sec=Math.round(m*60),h='bf:mtwh:'+by;await L.pipe([['HINCRBY',W,by,String(sec)],['RPUSH',h,JSON.stringify({t:Date.now(),m,k:o.k||'buy',...(o.p?{p:o.p}:{}),...(o.ref?{ref:String(o.ref).slice(0,40)}:{}),...(o.test?{test:1}:{})})],['LTRIM',h,'-100','-1'],
  ...(o.k==='gift'||o.test?[]:[['HINCRBY',U(),'vm',String(m)],['HINCRBY',U(),'va',String(o.p||0)],['EXPIRE',U(),String(400*86400)]])])}
const hist=async(by,k=5)=>(await L.kv1('LRANGE','bf:mtwh:'+by,String(-k),'-1')||[]).map(x=>{try{return JSON.parse(x)}catch(e){return null}}).filter(Boolean).reverse();
const fpOK=()=>{const M=L.moneyNow();return require('./_fedapay.js').ready()&&(!!(M.fpay&&M.fpay.on)||L.fpTry())};
const mayBuy=(by,ap)=>by[0]==='s'||ap==='r';
/* ce que voit le créateur dans ses réunions ; ap : application d'où vient un compte sans boutique */
async function view(by,C,ap){const F=await fund(by,C),shop=mayBuy(by,ap);return{free:Math.floor(F.free/60),q:C.free,bal:Math.floor(F.bal/60),go:F.go?1:0,...(shop?{packs:offers(C),buy:fpOK()?1:0,hist:await hist(by)}:{})}}
/* achat : le prix vient toujours des réglages, jamais de l'application */
async function buy({by,n:name,ap},b,C,req,res){if(!mayBuy(by,ap))return L.err(res,403,'who');if(!fpOK())return L.err(res,403,'fp_off');const k=offers(C).find(x=>x.i===+b.i);if(!k||(b.m!=null&&+b.m!==k.m)||(b.p!=null&&+b.p!==k.p))return L.err(res,409,'pack_new');
  if(await L.limited('mtb:'+by,20,86400))return L.err(res,429,'too_many');const host=String(req.headers['x-forwarded-host']||req.headers.host||'').split(',')[0].trim();if(!/^[\w.-]+(:\d+)?$/.test(host))return L.err(res,400,'host');
  try{const j=await require('./_fedapay.js').startMin({by,name,min:k.m,amt:k.p},(/^localhost(:\d+)?$/.test(host)?'http':'https')+'://'+host);await L.kv1('SET','bf:mtwt:'+by,j.tx,'EX',String(3*86400));return L.ok(res,{url:j.url})}catch(e){console.error('forfait',e&&e.message);return L.err(res,502,'fedapay')}}
/* retour de paiement : on redemande à FedaPay où en est le dernier achat */
async function check({by,ap},C,res){const t=await L.kv1('GET','bf:mtwt:'+by),st=t?await require('./_fedapay.js').settle(t).catch(()=>'wait'):'none';return L.ok(res,{st,pay:await view(by,C,ap)})}
/* Super admin : ventes du mois, boutiques et comptes qui ont encore des minutes achetées */
async function stats(use){const A=await L.kv1('HGETALL',W)||[],l=[];for(let i=0;i<A.length;i+=2)if(+A[i+1]>=60)l.push({by:A[i],m:Math.floor(A[i+1]/60)});l.sort((x,y)=>y.m-x.m);const top=l.slice(0,30);for(const x of top){const id=x.by.slice(2);x.n=String(x.by[0]==='s'?((await L.getShop(id))||{}).name||id:((await PE().cardOf(id))||{}).nm||id).slice(0,60)}
  const f=require('./_fedapay.js').status();return{vm:+use.vm||0,va:+use.va||0,pm:Math.round((+use.p||0)/60),left:l.reduce((a,x)=>a+x.m,0),w:top,key:f.key?1:0,live:f.env==='live'?1:0,fp:L.moneyNow().fpay.on?1:0}}
async function give(b,res){const per=String(b.by||'').startsWith('p:'),sid=per?b.by.slice(2):String(b.sid||''),m=Math.round(+b.m||0),r=per?PE().PID.test(sid)&&await PE().cardOf(sid):/^[\w-]{4,40}$/.test(sid)&&await L.getShop(sid);if(!r)return L.err(res,404,'shop');if(!m||Math.abs(m)>1e6)return L.err(res,400,'m');const by=(per?'p:':'s:')+sid;
  const have=Math.floor(await bal(by)/60),x=m<0?-Math.min(have,-m):m;if(x)await credit(by,x,{k:'gift'});return null}
module.exports={PACKS,fix,offers,cmd,read,fund,bal,credit,view,buy,check,stats,give};
