/* Boutique Facile · contrôle du stock : journal gardé sur le serveur, bilans, arrivages, comptages · © 2026 MESMIN — Tous droits réservés
   Journal (<ns>:j) : liste où le serveur ajoute des lignes et rien d'autre. Aucune action de l'application ne modifie ni n'efface une ligne,
   même avec le code administrateur. Il disparaît seulement avec la boutique (suppression du compte, api/_legal.js).
   Deux sources, écrites en même temps que la donnée (api/_lib.js, CAS) :
   1. ce que l'appareil déclare : mouvements de stock (products.mv) et actions importantes (audit), avec la personne et l'heure de l'action ;
   2. ce que le serveur constate : il compare l'ancien et le nouveau catalogue et note (k:'srv') tout changement que l'appareil n'a pas déclaré. */
const L=require('./_lib.js'),MD=require('./_media.js');
const isO=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const s=(x,n)=>String(x==null?'':x).slice(0,n),r4=x=>Math.round((+x||0)*1e4)/1e4,arr=x=>Array.isArray(x)?x:[];
const JK=ns=>ns+':j',PH=ns=>ns+':ph',PD=(ns,id)=>ns+':phd:'+id;
const FIELDS=['name','price','cost','unit','code','cat','min','exp'];
const DAY=864e5,MANY=60;
/* ---------- qui envoie ---------- */
const whoOf=(ko,body)=>{const w=isO(body.who)?body.who:{};return{uid:s(w.id,40),n:s(w.n,60),dk:ko.r==='a'?'a':ko.g?'g':'v',kn:ko.g?s(ko.n,60):'',ku:ko.g?ko.uid:'',dv:s(body.dev,6)}};
const line=(w,now,o)=>{const e={t:now,at:now,u:w.ku?w.kn:w.n,uid:w.ku||w.uid,dk:w.dk,...o};if(w.kn&&w.kn!==e.u)e.kn=w.kn;if(w.dv)e.dv=w.dv;for(const k of Object.keys(e))if(e[k]===undefined||e[k]==='')delete e[k];return e};
const atOf=(t,now)=>typeof t==='number'&&t>1e12&&t<now+DAY?t:now;
/* ---------- catalogue : mouvements déclarés, puis changements constatés ---------- */
function products(cv,m,w,now){const out=[];if(!isO(m))return out;const A=new Map(arr(cv&&cv.list).filter(isO).map(p=>[p.id,p])),B=new Map(arr(m.list).filter(isO).map(p=>[p.id,p]));
  if(!isO(cv)){if(B.size)out.push(line(w,now,{k:'bulk',what:'first',nb:B.size}));return out}
  const old=new Set(arr(cv.mv).map(x=>JSON.stringify(x))),nw=arr(m.mv).filter(x=>isO(x)&&!old.has(JSON.stringify(x)));
  const sum={},made=new Set(),gone=new Set(),mod={};
  for(const x of nw){const p=s(x.pid,40);if(typeof x.qty==='number'&&x.type!=='transfert'&&x.type!=='suppr'&&x.type!=='creation')sum[p]=r4((sum[p]||0)+x.qty);
    if(x.type==='creation')made.add(p);if(x.type==='suppr')gone.add(p);if(x.type==='modif')for(const f of arr(x.fs))if(Array.isArray(f))(mod[p]=mod[p]||{})[f[0]]=f[2]}
  /* ancienne sauvegarde remise : des centaines de vieux mouvements reviennent d'un coup, une seule ligne suffit */
  const stale=nw.filter(x=>x.type!=='vente'&&now-(+x.t||0)>40*DAY),skip=stale.length>300?new Set(stale):null;if(skip)out.push(line(w,now,{k:'bulk',what:'old',nb:stale.length}));
  /* une « vente » notée par un gestionnaire qui n'a pas le droit de vendre reste écrite dans le journal */
  for(const x of nw){if((x.type==='vente'&&!w.ns)||(skip&&skip.has(x)))continue;const p=s(x.pid,40),q=B.get(p)||A.get(p)||{};
    out.push(line(w,now,{k:s(x.type,14)||'?',at:atOf(x.t,now),pid:p,n:s(x.n||q.name,80),un:s(q.unit,20),q:typeof x.qty==='number'?r4(x.qty):undefined,note:s(x.note,160),
      ...(x.u?{u:s(x.u,60),uid:s(x.uid,40)}:{}),s:s(x.s,40),fs:x.fs?arr(x.fs).slice(0,12).map(f=>arr(f).slice(0,3).map(v=>typeof v==='number'?v:s(v,80))):undefined,
      p:typeof x.p==='number'?x.p:undefined,c:typeof x.c==='number'?x.c:undefined}))}
  const srv=[];
  for(const[id,p]of B)if(!A.has(id)&&!made.has(id))srv.push({op:'new',pid:id,n:s(p.name,80),un:s(p.unit,20),q:r4(p.qty),p:+p.price||0,c:+p.cost||0});
  for(const[id,p]of A)if(!B.has(id)&&!gone.has(id))srv.push({op:'del',pid:id,n:s(p.name,80),un:s(p.unit,20),q:r4(p.qty),p:+p.price||0});
  for(const[id,p]of B){const o=A.get(id);if(!o)continue;const fs=[],lots=arr(o.lots).concat(arr(p.lots)).filter(isO);
    const dq=r4((+p.qty||0)-(+o.qty||0)-(sum[id]||0));if(Math.abs(dq)>.001)fs.push(['qty',r4(r4(p.qty)-dq),r4(p.qty)]);
    for(const f of FIELDS){const a=o[f],b=p[f];if(eq(a,b)||(!a&&!b)||(f==='cat'&&!a))continue;if(mod[id]&&f in mod[id]&&String(mod[id][f])===String(b))continue;
      /* le lot suivant est entamé : son prix devient celui de l'article, personne n'a rien changé */
      if((f==='cost'||f==='price')&&lots.some(l=>l[f]===b))continue;fs.push([f,typeof a==='number'?a:s(a,80),typeof b==='number'?b:s(b,80)])}
    if(fs.length)srv.push({op:'mod',pid:id,n:s(p.name,80),un:s(p.unit,20),fs})}
  for(const op of['new','del','mod']){const X=srv.filter(x=>x.op===op);if(X.length>MANY)out.push(line(w,now,{k:'bulk',what:op,nb:X.length,ex:X.slice(0,40).map(x=>x.n).join(', ').slice(0,900)}));else for(const x of X)out.push(line(w,now,{k:'srv',...x}))}
  return out}
/* un vendeur ou un gestionnaire ne supprime jamais un article : ceux qui manquent dans son envoi sont remis */
function keepProducts(cv,m){if(!isO(cv)||!isO(m)||!Array.isArray(cv.list))return;m.list=arr(m.list);const has=new Set(m.list.filter(isO).map(p=>p.id));for(const p of cv.list)if(isO(p)&&!has.has(p.id))m.list.push(p)}
/* gestionnaire sans droit de vente (gv) : ses ventes, versements et encaissements de commandes sont refusés, et le refus est noté.
   Une vente faite avant le retrait du droit (gvt), restée hors ligne, est gardée. GV0 : mise en ligne de cette règle. */
const GV0=Date.UTC(2026,11,23,18);
const cutOf=u=>isO(u)&&+u.gvt||GV0;
function noSales(cv,m,cut,w,now){if(!isO(m))return[];const old=arr(cv&&cv.sales),has=new Set(old.filter(isO).map(x=>x.id)),nw=arr(m.sales).filter(x=>isO(x)&&!has.has(x.id)),ok=nw.filter(x=>+x.t>0&&+x.t<cut),ko=nw.filter(x=>!ok.includes(x));
  m.sales=old.concat(ok);if(!ok.length&&isO(cv)){if(cv.seq===undefined)delete m.seq;else m.seq=cv.seq}if(cv&&cv.reg!==undefined)m.reg=cv.reg;else delete m.reg;
  return ko.slice(0,50).map(x=>line(w,now,{k:'act',ak:'refus',at:atOf(x.t,now),d:'Vente refusée au gestionnaire de stock : n° '+s(x.no,30)+' · '+(+x.total||0)+' · '+arr(x.items).filter(isO).map(i=>r4(i.qty)+' × '+s(i.name,40)).join(', ').slice(0,140)}))}
const PAID=['sale','ver','cash','lsale','rem','vers'];
function noCash(cv,m,cut){if(!isO(m)||!isO(cv))return;const I=new Map(arr(cv.list).filter(isO).map(o=>[o.id,o]));
  m.list=arr(m.list).map(o=>{const b=isO(o)&&I.get(o.id);if(!b||(isO(o.ver)&&+o.ver.t>0&&+o.ver.t<cut))return o;return PAID.some(k=>!eq(o[k],b[k]))||(o.st==='livree'&&b.st!=='livree')?b:o})}
/* ---------- historique des actions : on ajoute, on ne retire ni ne modifie rien (les plus anciennes lignes sortent après 4 000, le journal les garde) ---------- */
const AUD=new Set(['suppression','annulation','equipe','retour','remise','refus','action','connexion','deconnexion']);
function audit(cv,c,base,w,now){const cur=arr(cv&&cv.list),has=new Set(cur.filter(isO).map(x=>x.id)),bs=new Set(arr(base&&base.list).filter(isO).map(x=>x.id));
  const nw=arr(c&&c.list).filter(x=>isO(x)&&x.id&&!has.has(x.id)&&!bs.has(x.id));let list=cur.concat(nw);if(nw.length)list=list.map((x,i)=>[x,i]).sort((a,b)=>((a[0]&&a[0].t)||0)-((b[0]&&b[0].t)||0)||a[1]-b[1]).map(x=>x[0]);if(list.length>4000)list=list.slice(-3500);
  const old=nw.filter(x=>now-(+x.t||0)>40*DAY),skip=cv&&old.length>300?new Set(old):null,j=cv?[]:null;
  if(j)for(const x of nw){if(!AUD.has(x.k)||(skip&&skip.has(x)))continue;j.push(line(w,now,{k:'act',ak:x.k,at:atOf(x.t,now),d:s(x.d,220),u:s(x.u,60)||undefined,uid:s(x.uid,40)||undefined}))}
  return{doc:{...(isO(cv)?cv:{}),list},j:j||[]}}
/* ---------- bilans de séance (sea), arrivages (arr), comptages (cnt) : un appareil ajoute ; seul l'administrateur donne son avis (rv) ---------- */
const KINDS=['sea','arr','cnt'];
const gapOf=x=>x.k==='arr'?arr(x.lines).filter(l=>isO(l)&&r4(l.qb)!==r4(l.qr)).length:0;
function ctl(cv,c,base,ko,w,now){const list=arr(cv&&cv.list).filter(isO).map(x=>({...x})),I=new Map(list.map(x=>[x.id,x])),bs=new Map(arr(base&&base.list).filter(isO).map(x=>[x.id,x])),j=[],al=[];
  for(const x of arr(c&&c.list)){if(!isO(x)||!/^[a-z0-9]{8,40}$/.test(String(x.id))||!KINDS.includes(x.k))continue;const o=I.get(x.id);
    if(o){if(ko.r!=='a'||!isO(x.rv)||eq(x.rv,o.rv)||eq(x.rv,(bs.get(x.id)||{}).rv))continue;
      const rv={st:x.rv.st==='ok'?'ok':'err',by:s(x.rv.by,60),t:atOf(x.rv.t,now),...(x.rv.note?{note:s(x.rv.note,300)}:{}),...(x.rv.ap||(o.rv&&o.rv.ap)?{ap:1}:{})};o.rv=rv;
      j.push(line(w,now,{k:'rv',at:rv.t,of:o.k,ref:o.id,who2:o.u,st:rv.st,note:rv.note,ap:rv.ap}));continue}
    if(bs.has(x.id)||JSON.stringify(x).length>90000)continue;const y={...x};if(ko.r!=='a')delete y.rv;if(ko.g){y.uid=ko.uid;y.u=s(ko.n,60)||y.u}y.t=atOf(x.t,now);list.push(y);I.set(y.id,y);
    const b={k:y.k,at:y.t,ref:y.id,u:s(y.u,60),uid:s(y.uid,40),s:s(y.s,40),note:s(y.note,300)};
    if(y.k==='sea')j.push(line(w,now,{...b,s:y.id,t0:+y.t0||undefined,nb:isO(y.n)?Object.values(y.n).reduce((a,n)=>a+(+n||0),0):0}));
    if(y.k==='arr')j.push(line(w,now,{...b,four:s(y.four,80),no:s(y.no,60),ph:y.ph?1:undefined,why:s(y.why,160),gap:gapOf(y),ls:arr(y.lines).filter(isO).slice(0,80).map(l=>[s(l.name,60),r4(l.qb),r4(l.qr),+l.c||0])}));
    if(y.k==='cnt')j.push(line(w,now,{...b,ls:arr(y.lines).filter(isO).slice(0,300).map(l=>[s(l.name,60),r4(l.th),r4(l.q)])}));
    if(ko.r!=='a')al.push(y)}
  /* les plus anciens éléments déjà vus sortent d'abord ; le journal garde leur contenu */
  while(list.length>400){const i=list.findIndex(x=>x.rv);list.splice(i<0?0:i,1)}
  return{doc:{list},j,al}}
/* ce qu'un appareil sans code administrateur reçoit : ses propres envois, sans la quantité attendue des comptages */
function view(v,ko){const L0=arr(v&&v.list).filter(x=>isO(x)&&(ko.g?x.uid===ko.uid:x.k==='cnt'));return{list:L0.map(x=>x.k==='cnt'?{...x,lines:arr(x.lines).map(l=>{const{th,...r}=isO(l)?l:{};return r})}:x)}}
async function alerts(sid,al){if(!sid||!al.length)return;const PL=require('./_plus.js');
  for(const y of al.slice(0,5)){const who=s(y.u,40)||'Quelqu’un';let m=null;const g=gapOf(y);
    if(y.k==='sea')m={title:'📋 Bilan de '+who+' à vérifier',body:'Séance terminée : touchez pour voir ce qui a été enregistré, puis validez.'};
    if(y.k==='cnt')m={title:'🔢 Comptage de '+who,body:arr(y.lines).length+' article(s) compté(s). Touchez pour voir les écarts.'};
    if(y.k==='arr'&&(g||!y.ph))m={title:'⚠️ Arrivage à vérifier',body:who+(g?' : '+g+' article(s) avec une quantité différente du bon.':' a enregistré un arrivage sans photo du bon.')};
    if(m)await PL.toOwner(sid,{kind:'shop',url:'/pro#controle',ttl:24*3600,tag:'ctl-'+y.id,...m}).catch(()=>0)}}
/* ---------- lecture du journal (administrateur) : du plus récent au plus ancien ---------- */
async function read(ns,b){const f=isO(b.f)?b.f:{},want=Math.max(1,Math.min(200,+b.n||60)),out=[];let hi=b.before==null?+(await L.kv1('LLEN',JK(ns)))||0:Math.max(0,Math.floor(+b.before)||0),scan=0,end=false;const since=+f.since||0;
  while(hi>0&&out.length<want&&scan<8000&&!end){const lo=Math.max(0,hi-400),part=await L.kv1('LRANGE',JK(ns),String(lo),String(hi-1))||[];scan+=part.length;
    for(let i=part.length-1;i>=0;i--){hi=lo+i;let e;try{e=JSON.parse(part[i])}catch(x){continue}if(since&&e.t<since){end=true;hi=0;break}
      if(f.uid&&e.uid!==f.uid)continue;if(f.s&&e.s!==f.s)continue;if(f.pid&&e.pid!==f.pid)continue;if(f.k&&!String(f.k).split(',').includes(e.k))continue;e.i=lo+i;out.push(e);if(out.length>=want)break}
    if(!part.length)break}
  return{list:out,next:hi>0?hi:null}}
/* ---------- photos des bons de livraison : écrites une fois, jamais remplacées ---------- */
async function phPut(ns,sid,id,d){if(!/^[a-z0-9]{8,40}$/.test(id))return'id';const m=/^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(String(d||''));if(!m||m[1].length>400000)return'photo';const buf=Buffer.from(m[1],'base64');if(buf[0]!==0xff||buf[1]!==0xd8)return'photo';
  if(await L.kv1('HEXISTS',PH(ns),id))return'';
  if(MD.on()){const key='bon/'+(sid||'x')+'/'+L.rnd(16)+'.jpg';await MD.put(key,buf,'image/jpeg');if(!+(await L.kv1('HSETNX',PH(ns),id,'r2:'+key)))await MD.del(key)}
  else if(+(await L.kv1('HSETNX',PH(ns),id,'kv')))await L.kv1('SET',PD(ns,id),m[1]);return''}
async function phGet(ns,id){const v=await L.kv1('HGET',PH(ns),String(id));if(!v)return'';if(v.startsWith('r2:'))return MD.presignGet(v.slice(3),'bon.jpg',900);const d=await L.kv1('GET',PD(ns,id));return d?'data:image/jpeg;base64,'+d:''}
async function phErase(ns){const all=await L.kv1('HVALS',PH(ns))||[],keys=all.filter(x=>String(x).startsWith('r2:')).map(x=>x.slice(3));if(keys.length&&MD.on())await MD.del(keys)}
const add=(ns,items)=>items.length?L.kv1('RPUSH',JK(ns),...items.map(x=>JSON.stringify(x))):0;
module.exports={cutOf,noSales,noCash,JK,whoOf,products,keepProducts,audit,ctl,view,alerts,read,phPut,phGet,phErase,add};
