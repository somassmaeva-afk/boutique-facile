/* Boutique Facile · conducteurs en ligne et courses d'un point A à un point B (colis et personnes) · © 2026 MESMIN — Tous droits réservés
   Appelé par api/ops.js (actions « r_… ») et api/admin.js (actions « sr_… »).
   Un conducteur est un livreur indépendant de l'annuaire (bf:indep, téléphone + code secret) dont le dossier est accepté par le super administrateur.
   - bf:rdrv (hash)   : empreinte du téléphone → dossier {pid, st:'brouillon'|'att'|'ok'|'no'|'susp', pers, docs:[…], ex:{permis,assur,visite,taxi}, idno, …}
   - bf:rdoc:<h> (hash): pièces du dossier, lues seulement par le super administrateur ; la photo de profil, elle, est publique (bf:cph:<pid>)
   - bf:rpid (hash)   : identifiant public pid → h (l'empreinte du téléphone ne sort jamais vers les clients)
   - bf:rpres (hash)  : h → position et services tant que le conducteur est en ligne ; sans signal pendant 4 minutes, il est hors ligne
   - bf:ride + bf:rider (hash, versions) : courses · bf:rides (liste) : ordre d'arrivée · bf:rdh:<h> : courses d'un conducteur
   - bf:rbusy:<h> : course en cours · bf:roff:<h> : proposition en cours (une seule à la fois)
   Vie privée : le public ne voit qu'une position arrondie (environ 500 m) ; la position exacte n'est donnée qu'au client dont la course est acceptée. */
const L=require('./_lib.js'),PU=require('./_push.js'),CW=require('./_cw.js');
const isO=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const s=(x,n)=>String(x==null?'':x).replace(/[\u0000-\u001f<>]/g,' ').trim().slice(0,n);
const J=(v,d=null)=>{try{const o=JSON.parse(v||'null');return o==null?d:o}catch(e){return d}};
/* FRESH : position récente · STAY : téléphone verrouillé, le conducteur reste joignable par notification · CONF : délai laissé au passager pour confirmer l'arrivée · ADM : temps laissé au Super admin quand personne n'a répondu */
const FRESH=4*6e4,STAY=30*6e4,REMIND=20*6e4,CONF=3*6e4,ADM=10*6e4,OFFER=45e3,SEARCH=4*6e4,MAXTRY=8,BUSY_EX='43200';
/* tricycle : marchandises · trip : tricycle à passagers. Un ancien dossier de tricycle déjà accepté pour des personnes continue de recevoir ces courses */
const VEH=['moto','tricycle','voiture','velo'],VPERS=['moto','trip','voiture'],VALL=['moto','trip','tricycle','voiture','velo'],carry=(d,v)=>VPERS.includes(v)||(v==='tricycle'&&!!(d&&d.pers)),fit=(v,r)=>v===r.veh||(r.svc==='pers'&&r.veh==='trip'&&v==='tricycle'),SVC=['colis','pers'];
/* pièces : la première liste pour porter des colis, les deux pour transporter des personnes ; EXP : pièces avec une date de fin */
const NC=['photo','id1','id2','selfie'],NP=['permis','assur','grise','visite','taxi'],EXP=['permis','assur','visite','taxi'],DOCS=[...NC,...NP];
const IMG_RE=/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const LIVE=['acc','arr','go'],OPEN=['att',...LIVE];
/* ---------- réglages (bf:money → ride) : le transport de personnes est éteint tant que le super administrateur ne l'allume pas ---------- */
const TD={moto:{b:300,i:2,k:100},tricycle:{b:500,i:2,k:150},voiture:{b:800,i:2,k:250},velo:{b:300,i:2,k:100}};
function cfg(){const x=(L.moneyNow()||{}).ride||{},t=x.t||{},T={};for(const v of VEH)T[v]={...TD[v],...(t[v]||{})};/* sans tarif à lui, le tricycle à passagers garde celui du tricycle */T.trip={...T.tricycle,...(t.trip||{})};return{colis:x.colis!==false,pers:x.pers===true,com:Math.max(0,Math.min(50,+x.com||0)),rad:Math.max(1,Math.min(50,+x.rad||8)),r:x.r>=1&&x.r<=2?+x.r:1.3,max:Math.max(1,Math.min(300,+x.max||60)),t:T}}
const svcOn=v=>SVC.includes(v)&&cfg()[v];
/* ouvert au Bénin d'abord : départ et arrivée dans ce cadre */
const inZone=p=>p.lat>=6.1&&p.lat<=12.5&&p.lng>=.75&&p.lng<=3.9;
const geo=p=>{if(!isO(p)||p.lat==null||p.lng==null)return null;const la=+p.lat,ln=+p.lng;return isFinite(la)&&isFinite(ln)&&Math.abs(la)<=90&&Math.abs(ln)<=180&&(la||ln)?{lat:Math.round(la*1e5)/1e5,lng:Math.round(ln*1e5)/1e5}:null};
const place=p=>{const g=geo(p);return g?{...g,txt:s(p.txt,120)}:null};
const dist=(a,b)=>{const r=x=>x*Math.PI/180,h=Math.sin(r(b.lat-a.lat)/2)**2+Math.cos(r(a.lat))*Math.cos(r(b.lat))*Math.sin(r(b.lng-a.lng)/2)**2;return 12742*Math.asin(Math.sqrt(h))};
/* position montrée au public : arrondie, et la distance est calculée depuis ce point arrondi */
const blur=p=>({lat:Math.round(p.lat*200)/200,lng:Math.round(p.lng*200)/200});
const priceOf=(v,km)=>{const t=cfg().t[v];return Math.max(0,Math.ceil((t.b+Math.ceil(Math.max(0,km-t.i)-1e-9)*t.k)/50)*50)};
async function kmOf(a,b){const d=dist(a,b);let k=null;try{k=await require('./_route.js').roadKm(a,b,d)}catch(e){}return Math.max(.1,Math.round((k!=null?k:d*cfg().r)*10)/10)}
/* présence d'un conducteur : 0 hors ligne, 1 en ligne, 2 joignable par notification (alertes activées, position de moins de 30 minutes) */
const lv=(p,now=Date.now())=>!p?0:now-p.t<FRESH?1:p.pu&&now-p.t<STAY?2:0;
const digits=t=>String(t||'').replace(/\D/g,'').replace(/^00/,'');
const hOf=t=>L.sha('indep:'+digits(t));
const HRE=/^[0-9a-f]{64}$/,IDRE=/^t[0-9a-f]{16}$/,TKRE=/^[0-9a-f]{32}$/,PRE=/^c[0-9a-f]{12}$/;
const today=()=>new Date().toISOString().slice(0,10);
const step=(r,st,by,n)=>{r.h=Array.isArray(r.h)?r.h:[];r.h.push({st,t:Date.now(),by,...(n?{n:s(n,160)}:{})});if(r.h.length>40)r.h=r.h.slice(-40)};
const wid=h=>'i'+h.slice(0,24);
/* ---------- conducteurs ---------- */
const drvGet=async h=>J(await L.kv1('HGET','bf:rdrv',h));
const drvPut=(h,d)=>L.kv1('HSET','bf:rdrv',h,JSON.stringify(d));
const indGet=async h=>J(await L.kv1('HGET','bf:indep',h));
/* services permis par le dossier, aujourd'hui */
function allow(d,veh){if(!d||d.st!=='ok')return[];const o=['colis'],x=d.ex||{};if(d.pers&&carry(d,veh)&&EXP.every(k=>x[k]&&x[k]>=today()))o.push('pers');return o.filter(svcOn)}
async function drvOf(h){let d=await drvGet(h);if(!d){d={pid:'c'+L.rnd(6),st:'brouillon',docs:[],ex:{},t:Date.now()};if(+(await L.kv1('HSETNX','bf:rdrv',h,JSON.stringify(d))))await L.kv1('HSET','bf:rpid',d.pid,h);else d=await drvGet(h)}return d}
async function pairs(k){const a=await L.kv1('HGETALL',k)||[],o={};for(let i=0;i<a.length;i+=2){const v=J(a[i+1]);if(v)o[a[i]]=v}return o}
const phUrl=d=>d.phv?'/api/ops?a=cph&id='+d.pid+'&v='+d.phv:'';
const shortName=n=>{const p=s(n,60).split(/\s+/);return p[0]+(p[1]?' '+p[1][0].toUpperCase()+'.':'')};
/* note d'un conducteur : ses courses de A à B et ses livraisons pour les boutiques */
async function rating(list){const ids=[...new Set(list.flatMap(x=>[x.d.pid,...((x.r&&x.r.cids)||[])]))],m={};if(ids.length){const v=await L.kv1('HMGET','bf:crt',...ids)||[];ids.forEach((id,i)=>{const o=J(v[i]);if(o&&o.n>0)m[id]=o})}
  return list.map(x=>{let n=0,t=0;for(const id of[x.d.pid,...((x.r&&x.r.cids)||[])])if(m[id]){n+=m[id].n;t+=m[id].s}return n?{n,a:Math.round(t/n*10)/10}:null})}
/* état en ligne de quelques conducteurs (annuaire des boutiques, commandes) */
async function presOf(hs){const o={};hs=[...new Set(hs)].filter(h=>HRE.test(h)).slice(0,200);if(!hs.length)return o;const[p,d,b]=await L.pipe([['HMGET','bf:rpres',...hs],['HMGET','bf:rdrv',...hs],['MGET',...hs.map(h=>'bf:rbusy:'+h)]]);
  hs.forEach((h,i)=>{const x=J(p[i]),v=J(d[i]),l=lv(x),on=l>0;o[h]={on:on?1:0,...(l===2?{idle:1}:{}),busy:on&&b[i]?1:0,vf:v&&v.st==='ok'?1:0,pos:on?blur(x):null}});return o}
/* conducteurs proches : en ligne d'abord, puis ceux de la zone qui sont hors ligne */
async function near(p,o={}){const[P,D]=await Promise.all([pairs('bf:rpres'),pairs('bf:rdrv')]),now=Date.now(),C=cfg(),A=[],old=[];
  for(const h in D){const d=D[h],x=P[h],l=lv(x,now),on=l>0;if(x&&now-x.t>L.DAY)old.push(h);if(d.st!=='ok')continue;const fav=(o.ids||[]).includes(d.pid);
    if(on){const k=dist(p,blur(x));if(k<=C.rad||fav)A.push({h,d,x,on:1,idle:l===2,k})}else if(o.off&&(fav||(d.base&&dist(p,d.base)<=C.rad+8)))A.push({h,d,x:null,on:0,k:999,fav})}
  if(old.length)L.kv1('HDEL','bf:rpres',...old).catch(()=>{});
  A.sort((a,b)=>b.on-a.on||(b.fav?1:0)-(a.fav?1:0)||(a.idle?1:0)-(b.idle?1:0)||a.k-b.k);const T=A.slice(0,30);if(!T.length)return[];
  const[iv,bv]=await L.pipe([['HMGET','bf:indep',...T.map(z=>z.h)],['MGET',...T.map(z=>'bf:rbusy:'+z.h)]]);T.forEach((z,i)=>{z.r=J(iv[i]);z.busy=!!bv[i]});
  const G=T.filter(z=>z.r),R=await rating(G);
  return G.map((z,i)=>({h:z.h,x:z.x,idle:z.idle,busy:z.busy,svc:z.on?(z.x.svc||[]).filter(v=>allow(z.d,z.r.veh).includes(v)):allow(z.d,z.r.veh),pub:{pid:z.d.pid,name:shortName(z.r.name),ph:phUrl(z.d),veh:z.r.veh,city:s(z.r.city,40),n:z.d.n||0,rt:R[i],st:!z.on?'off':z.busy?'busy':'on',...(z.idle?{idle:1}:{}),...(z.on?{...blur(z.x),km:Math.round(z.k*2)/2}:{})}})).filter(z=>z.pub.st==='off'||z.svc.length)}
/* conducteur choisi par un client pour livrer sa commande : gardé avec la commande */
async function pick(pid){if(!PRE.test(String(pid||'')))return null;const h=await L.kv1('HGET','bf:rpid',pid);if(!h)return null;const[d,r]=await Promise.all([drvGet(h),indGet(h)]);return d&&d.st==='ok'&&r?{pid,name:s(r.name,60)}:null}
const indOf=async pid=>PRE.test(String(pid||''))?await L.kv1('HGET','bf:rpid',pid):null;
/* le livreur se retire de l'annuaire : son dossier et ses pièces sont effacés */
async function forget(h){const d=await drvGet(h);await L.pipe([['HDEL','bf:rdrv',h],['DEL','bf:rdoc:'+h],['HDEL','bf:rpres',h],['DEL','bf:rinv:'+h],['INCR','bf:rver:'+h],...(d?[['HDEL','bf:rpid',d.pid],['DEL','bf:cph:'+d.pid],['HDEL','bf:cpush',d.pid]]:[])])}
/* nom, véhicule ou plaque changés après l'accord : le dossier repasse en vérification */
async function changed(h,a,b){if(!a||(a.name===b.name&&a.veh===b.veh&&(a.pl||'')===(b.pl||'')))return;const d=await drvGet(h);if(d&&d.st==='ok'){d.st='att';d.t=Date.now();d.why='Nom, véhicule ou plaque modifiés';await drvPut(h,d);await L.kv1('HDEL','bf:rpres',h)}}
/* code d'accès d'une boutique remis directement dans l'application du livreur indépendant (48 heures) */
async function invite(h,code,shop){const d=await drvGet(h);await L.pipe([['RPUSH','bf:rinv:'+h,JSON.stringify({code,shop:s(shop,60),t:Date.now()})],['EXPIRE','bf:rinv:'+h,'172800']]);
  if(d)try{await PU.pushTo(d.pid,{kind:'cour',title:'🏪 '+s(shop,60)+' vous a choisi',body:'Ouvrez l’application : ses courses arrivent chez vous.',url:'/livreur?conduire=1',tag:'inv'})}catch(e){}}
/* ---------- courses ---------- */
const rGet=async id=>IDRE.test(String(id||''))?J(await L.kv1('HGET','bf:ride',id)):null;
/* modifie une course sans perte ; fn renvoie un motif de refus (texte) ou rien */
async function edit(id,fn){let why='',out=null;const ok=await L.update('bf:ride','bf:rider',id,raw=>{why='';out=null;const r=J(raw);if(!r){why='ride';return}why=fn(r)||'';if(why)return;out=r;return JSON.stringify(r)});return why?{why}:ok&&out?{r:out}:{why:'busy'}}
const free=(h,id)=>L.kv1('EVAL',"if redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('DEL',KEYS[1]) end return 0",'1','bf:rbusy:'+h,id);
const unoffer=(h,id)=>L.kv1('EVAL',"if redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('DEL',KEYS[1]) end return 0",'1','bf:roff:'+h,id);
const money=n=>String(Math.round(+n||0)).replace(/\B(?=(\d{3})+$)/g,' ')+' FCFA';
const toDrv=(pid,m)=>PU.pushTo(pid,{kind:'cour',url:'/livreur?conduire=1',ttl:60,...m}).catch(()=>0);
const toCli=(r,title,body)=>PU.pushTo('ride|'+r.id,{kind:'cli',title,body,url:'/marche?course='+r.id,tag:'t-'+r.id},'bf:opush').catch(()=>0);
const toSuper=(r,title,body)=>PU.pushTo('super',{kind:'shop',title,body,url:'/pro#super',tag:'a-'+r.id,ttl:600},'bf:spush').catch(()=>0);
/* résultat d'une affectation du Super admin, gardé avec la course */
const asgRes=(x,h,v)=>{const q=(x.asg||[]).filter(z=>z.h===h).pop();if(q&&!q.res)q.res=v};
/* la course est proposée à un conducteur à la fois : celui choisi par le client, puis les plus proches */
async function dispatch(r){if(r.st!=='att'){await L.kv1('SREM','bf:ratt',r.id);return r}const now=Date.now();if(r.offer&&now-r.offer.t<OFFER)return r;
  const lost=r.offer?r.offer.h:'',tried=lost?[...new Set([...(r.tried||[]),lost])]:(r.tried||[]),base=(r.again||r.t);
  let c=null;if(r.adm||tried.length<MAXTRY&&now-base<SEARCH){const N=(await near(r.from,{ids:r.want?[r.want]:[]})).filter(z=>z.pub.st==='on'&&z.svc.includes(r.svc)&&!tried.includes(z.h)&&(z.pub.pid===r.want||fit(z.pub.veh,r)));
    N.sort((a,b)=>(b.pub.pid===r.want)-(a.pub.pid===r.want)||(a.idle?1:0)-(b.idle?1:0)||dist(r.from,a.x)-dist(r.from,b.x));
    for(const z of N.slice(0,6)){if(!(await canPay(z.h,r)))continue;if(await L.kv1('SET','bf:roff:'+z.h,r.id,'NX','EX',String(OFFER/1000+5))){c=z;break}}}
  const ok1=L.rnd(8),ask=!c&&!r.adm&&(tried.length>=MAXTRY||now-base>=SEARCH),end=!c&&!!r.adm&&now-r.adm>=ADM,said=lost&&r.offer.adm?r.offer.name:'';if(!c&&!lost&&!end&&!ask)return r;
  const e=await edit(r.id,x=>{if(x.st!=='att'||((x.offer||{}).h||'')!==lost||((x.offer||{}).t||0)!==((r.offer||{}).t||0))return'state';x.tried=tried;if(lost&&r.offer.adm)asgRes(x,lost,'exp');if(ask){x.adm=now;step(x,'adm','')}if(c)x.offer={h:c.h,pid:c.pub.pid,name:c.pub.name,t:now,k:ok1};else delete x.offer;if(end){x.st='nul';step(x,'nul','')}});
  if(!e.r){if(c)await unoffer(c.h,r.id);return await rGet(r.id)||r}
  if(c){const n=await toDrv(c.pub.pid,{ttl:OFFER/1000,of:r.id,rk:ok1,title:(r.svc==='pers'?'🧍 Passager':'📦 Colis')+' · '+money(r.price),body:(r.from.txt||'Départ sur la carte')+' → '+(r.to.txt||'Arrivée sur la carte')+' · '+String(r.km).replace('.',',')+' km. Répondez en 45 secondes.',tag:'o-'+r.id});
    /* téléphone verrouillé et notification impossible à remettre : on passe tout de suite au suivant */
    if(!n&&c.idle){const p=J(await L.kv1('HGET','bf:rpres',c.h));if(p&&p.t===c.x.t)await L.kv1('HSET','bf:rpres',c.h,JSON.stringify({...p,pu:0}));
      const f=await edit(r.id,x=>{if(x.st!=='att'||!x.offer||x.offer.k!==ok1)return'state';x.tried=[...new Set([...(x.tried||[]),c.h])];delete x.offer});await unoffer(c.h,r.id);return f.r?dispatch(f.r):await rGet(r.id)||e.r}}
  if(said)await toSuper(e.r,'⏱️ '+said+' n’a pas répondu','La course attend toujours un conducteur.');
  if(ask){await toSuper(e.r,'🚨 Personne ne répond',(r.svc==='pers'?'Passager':'Colis')+' · '+(r.from.txt||'?')+' → '+(r.to.txt||'?')+' · '+money(r.price)+'. Choisissez un conducteur.');await toCli(r,'Nous cherchons encore','Cauriva cherche un conducteur pour vous.')}
  if(end)await toCli(r,'Aucun conducteur disponible','Personne n’a pu prendre votre course. Réessayez dans quelques minutes.');
  return e.r}
/* compte de conducteur retrouvé par son numéro ; avec un code, il est vérifié (même limite d'essais que la connexion) */
async function check(tel,pin){const h=hOf(tel),r=await indGet(h);if(!r)return null;if(pin!==undefined){if(await L.limited('irf:'+h,8,3600)||!r.pin||!L.same(r.pin.h,L.pwHash(String(pin),r.pin.s)))return{bad:1};await L.kv1('DEL','bf:rl:irf:'+h)}return{wid:wid(h),pid:((await drvOf(h))||{}).pid||''}}
/* frais de service : retenus dans le portefeuille du conducteur, seulement si le portefeuille est allumé */
const feeOf=r=>CW.cfg().on&&cfg().com>0?Math.round(r.price*cfg().com/100):0;
/* commission de la course en cours : elle passe avant le versement du véhicule (api/_flotte_wal.js) */
async function hold(tel){const id=await L.kv1('GET','bf:rbusy:'+hOf(tel)),r=id?await rGet(id):null;return r&&!['fin','ann','nul'].includes(r.st)?feeOf(r):0}
/* chauffeur d'une flotte dont le versement manque : pas de nouvelle course (api/_flotte_wal.js) */
async function canPay(h,r){if(await require('./_flotte.js').stop(wid(h)))return false;const f=feeOf(r);return!f||CW.okBal((await CW.bal(wid(h))).b,f)}
const posOf=async h=>{const p=J(await L.kv1('HGET','bf:rpres',h));return p&&Date.now()-p.t<15*6e4?{lat:p.lat,lng:p.lng,t:p.t}:null};
/* fin d'une course : le conducteur redevient libre, les frais sont retenus ; conf : confirmée par le passager (cli) ou sans réponse de sa part (auto) */
async function finish(r,conf){const h=r.drv.h,fee=feeOf(r),e=await edit(r.id,x=>{if(x.st!=='go'||conf==='auto'&&!(x.fq&&Date.now()-x.fq>=CONF))return'state';x.st='fin';x.end=Date.now();x.fee=fee;if(conf)x.conf=conf;delete x.fq;step(x,'fin',conf==='cli'?'client':x.drv.name)});if(e.why)return e;await closeRide(e.r);
  if(fee)try{await CW.take(wid(h),{amt:fee,ca:0,da:fee,note:'commission de Cauriva '+cfg().com+' % · course de '+r.price},'course',r.svc==='pers'?'Transport':'Colis')}catch(x){}
  const x=await drvGet(h);if(x){x.n=(x.n||0)+1;await drvPut(h,x)}await toCli(e.r,r.svc==='pers'?'✅ Vous êtes arrivé':'✅ Colis remis','Total : '+money(r.price)+'. Donnez une note à '+r.drv.name+'.');return e}
/* le passager n'a pas répondu à « Êtes-vous bien arrivé ? » : la course se termine toute seule */
async function settle(r){if(!r||r.st!=='go'||!r.fq||Date.now()-r.fq<CONF)return r;const e=await finish(r,'auto');return e.r||await rGet(r.id)||r}
/* passage régulier (toutes les 5 minutes environ) : rappel aux conducteurs joignables, recherches en attente */
async function sweep(){const P=await pairs('bf:rpres'),now=Date.now();let n=0;
  for(const h in P){const p=P[h],age=now-p.t;if(!p.pu||age<REMIND||age>2*STAY||p.rm>=(age<STAY?1:2)||n>=60)continue;const[d,bz,cur]=await Promise.all([drvGet(h),L.kv1('GET','bf:rbusy:'+h),L.kv1('HGET','bf:rpres',h)]);const c=J(cur);if(!d||d.st!=='ok'||bz||!c||c.t!==p.t)continue;n++;
    const off=age>=STAY;await L.kv1('HSET','bf:rpres',h,JSON.stringify({...c,rm:off?2:1}));
    await toDrv(d.pid,off?{ttl:3600,tag:'stay',title:'Vous êtes hors ligne',body:'Ouvrez l’application pour recevoir de nouveau des courses.'}:{ttl:600,tag:'stay',title:'Toujours disponible ?',body:'Touchez ici pour rester en ligne. Sinon, vous passerez hors ligne dans quelques minutes.'})}
  for(const id of(await L.kv1('SMEMBERS','bf:ratt')||[]).slice(0,20)){const w=await rGet(id);if(w)await dispatch(w);else await L.kv1('SREM','bf:ratt',id)}return n}
/* ce que voit le client */
async function cliRide(r){const live=LIVE.includes(r.st);return{id:r.id,t:r.t,st:r.st,svc:r.svc,veh:r.veh,from:r.from,to:r.to,km:r.km,price:r.price,pay:r.pay,note:r.note,fq:r.fq||0,fno:r.fno||0,adm:r.st==='att'&&r.adm?1:0,rcv:r.rcv||null,code:OPEN.includes(r.st)?r.code:'',h:(r.h||[]).map(x=>({st:x.st,t:x.t,n:x.n})),rate:r.rate||0,can:r.can||null,sos:(r.sos||[]).length,
  ask:r.st==='att'&&r.offer?r.offer.name:'',want:r.want||'',drv:r.drv&&(live||r.st==='fin')?{pid:r.drv.pid,name:r.drv.name,ph:r.drv.ph,pl:r.drv.pl,veh:r.drv.veh,rt:r.drv.rt||null,...(live||Date.now()-(r.end||0)<L.DAY?{tel:r.drv.tel}:{})}:null,pos:live&&r.drv?await posOf(r.drv.h):null}}
/* ce que voit le conducteur : le téléphone du client seulement une fois la course acceptée, et un jour après la fin */
const drvRide=(r,mine)=>({id:r.id,t:r.t,st:r.st,svc:r.svc,veh:r.veh,from:r.from,to:r.to,km:r.km,price:r.price,fee:r.fee!=null?r.fee:feeOf(r),pay:r.pay,note:r.note,fq:r.fq||0,fno:r.fno||0,end:r.end||0,can:r.can||null,rate:r.rate||0,cli:{name:mine?r.cli.name:s(r.cli.name,60).split(/\s+/)[0],...(mine&&(LIVE.includes(r.st)||Date.now()-(r.end||0)<L.DAY)?{tel:r.cli.tel}:{})},rcv:mine&&LIVE.includes(r.st)?r.rcv||null:null});
async function alertAdmin(x,urgent){await L.pipe([['LPUSH','bf:rsos',JSON.stringify({id:'a'+L.rnd(6),t:Date.now(),st:'ouvert',...x})],['LTRIM','bf:rsos','0','499']]);
  try{await PU.pushTo('super',{kind:'shop',title:(urgent?'🆘 Urgence':'⚠️ Signalement')+' · course',body:s(x.who,60)+' : '+s(x.msg,140),url:'/pro#super',tag:'sos-'+x.ride,ttl:86400},'bf:spush')}catch(e){}}
async function byDrv(tok){if(!/^[0-9a-f]{64}$/.test(String(tok||'')))return null;const o=J(await L.kv1('GET','bf:rtok:'+L.sha(tok)));if(!o)return null;const[r,v]=await L.pipe([['HGET','bf:indep',o.h],['GET','bf:rver:'+o.h]]);const me=J(r);return me&&String(v||0)===String(o.v)?{h:o.h,r:me,d:await drvOf(o.h)}:null}
const pubMe=async X=>{const p=J(await L.kv1('HGET','bf:rpres',X.h)),on=lv(p)>0,R=await rating([X]);return{pid:X.d.pid,name:X.r.name,tel:X.r.tel,city:X.r.city,country:X.r.country,zone:X.r.zone,veh:X.r.veh,pl:X.r.pl,ph:phUrl(X.d),on:on?1:0,al:on&&p.pu?1:0,svc:on?p.svc:X.d.svc||null,may:allow(X.d,X.r.veh),rt:R[0],pon:cfg().pers?1:0,
  dos:{st:X.d.st,docs:X.d.docs||[],ex:X.d.ex||{},idno:X.d.idno||'',why:X.d.why||'',pers:X.d.pers?1:0,late:X.d.st==='ok'&&X.d.pers?EXP.filter(k=>!((X.d.ex||{})[k]>=today())):[]}}};
const needOf=pers=>pers?[...NC,...NP]:NC;
/* une fois terminée ou annulée, le conducteur redevient libre */
async function closeRide(r){if(r.drv)await free(r.drv.h,r.id);if(r.offer)await unoffer(r.offer.h,r.id)}

async function api(a,b,req,res){const ip=String(req.headers['x-forwarded-for']||'').split(',')[0].trim()||'ip',bad=(c,e)=>L.err(res,c,e),ok=o=>L.ok(res,{...o,now:Date.now()}),lim=(k,n,t)=>L.limited(k,n,t);
  if(await lim('ride:'+ip,20000,3600))return bad(429,'too_many');
  /* ---------- client ---------- */
  if(a==='r_vapid')return ok({key:(await PU.vapid()).pub});
  if(a==='r_cfg'){const S=await L.settings();return ok({cfg:{colis:cfg().colis,pers:cfg().pers,rad:cfg().rad},contact:S.contact||''})}
  if(a==='r_near'){const p=geo(b);if(!p)return bad(400,'pos');const ids=(Array.isArray(b.ids)?b.ids:[]).map(String).filter(x=>PRE.test(x)).slice(0,20);const N=await near(p,{ids,off:1});
    return ok({list:N.map(z=>({...z.pub,svc:z.svc})),zone:inZone(p)?1:0})}
  if(a==='r_quote'){if(await lim('rq:'+ip,900,3600))return bad(429,'too_many');const f=geo(b.from),t=geo(b.to);if(!f||!t)return bad(400,'pos');if(!svcOn(b.svc))return bad(403,'off');if(!inZone(f)||!inZone(t))return bad(400,'zone');const km=await kmOf(f,t);if(km>cfg().max)return bad(400,'far');
    return ok({km,p:Object.fromEntries((b.svc==='pers'?VPERS:VEH).map(v=>[v,priceOf(v,km)]))})}
  if(a==='r_new'){const f=place(b.from),t=place(b.to);if(!svcOn(b.svc))return bad(403,'off');if(!f||!t)return bad(400,'pos');if(!inZone(f)||!inZone(t))return bad(400,'zone');if(dist(f,t)<.05)return bad(400,'same');
    if(!(b.svc==='pers'?VPERS:VEH).includes(b.veh))return bad(400,'veh');const c=isO(b.cli)?b.cli:{},name=s(c.name,60),tel=s(c.tel,30).replace(/[^\d+ ]/g,'');if(name.length<2||digits(tel).length<8)return bad(400,'client');
    let rcv=null;if(b.svc==='colis'){const x=isO(b.rcv)?b.rcv:{};rcv={name:s(x.name,60),tel:s(x.tel,30).replace(/[^\d+ ]/g,'')};if(rcv.name.length<2||digits(rcv.tel).length<8)return bad(400,'rcv')}
    if(await require('./_trust.js').blHit([tel]))return bad(403,'bl');if(await lim('rnw:'+ip,60,3600)||await lim('rnt:'+digits(tel).slice(-8),8,3600))return bad(429,'too_many');
    const km=await kmOf(f,t);if(km>cfg().max)return bad(400,'far');const price=priceOf(b.veh,km);if(b.price!=null&&+b.price!==price)return bad(409,'price');
    const tk=L.rnd(16),sh=L.rnd(16),r={id:'t'+L.rnd(8),t:Date.now(),st:'att',svc:b.svc,veh:b.veh,from:f,to:t,km,price,pay:b.pay==='mobile'?'mobile':'especes',cli:{name,tel},...(rcv?{rcv}:{}),note:s(b.note,200),tkh:L.sha(tk),shh:L.sha(sh),code:String(L.crypto.randomInt(1000,10000)),tried:[],...(PRE.test(String(b.want||''))?{want:b.want}:{})};
    step(r,'att',name);await L.pipe([['HSET','bf:ride',r.id,JSON.stringify(r)],['HSET','bf:rider',r.id,'1'],['LPUSH','bf:rides',r.id],['SADD','bf:ratt',r.id]]);if(Math.random()<.05)purge().catch(()=>{});
    return ok({ride:await cliRide(await dispatch(r)),tk,sh})}
  if(['r_get','r_fin','r_cancel','r_rate','r_sos','r_rep','r_csub'].includes(a)&&b.id&&!b.tok){let r=await rGet(b.id);if(!r||!TKRE.test(String(b.tk||''))||!L.same(r.tkh,L.sha(b.tk)))return bad(404,'ride');
    if(a==='r_get'){r=await settle(await dispatch(r));return ok({ride:await cliRide(r)})}
    if(a==='r_csub'){if(await lim('rcs:'+r.id,20,86400))return bad(429,'too_many');return await PU.addSub('ride|'+r.id,b.sub,'bf:opush')?ok({}):bad(400,'sub')}
    if(a==='r_cancel'){const was=r,e=await edit(r.id,x=>{if(!['att','acc','arr'].includes(x.st))return'state';x.st='ann';x.end=Date.now();x.can={by:'cli',why:s(b.why,160)};step(x,'ann','client',b.why)});if(e.why)return bad(409,e.why);await closeRide(e.r);
      const p=(e.r.drv||e.r.offer||{}).pid;if(p)await toDrv(p,{title:'Course annulée',body:'Le client a annulé la course.',tag:'o-'+was.id});return ok({ride:await cliRide(e.r)})}
    /* réponse du passager à « Êtes-vous bien arrivé ? » */
    if(a==='r_fin'){if(r.svc!=='pers'||r.st!=='go'||!r.fq)return bad(409,'state');if(b.ok){const e=await finish(r,'cli');if(e.why)return bad(409,e.why);await toDrv(r.drv.pid,{ttl:600,title:'✅ Course terminée',body:'Le passager a confirmé son arrivée. '+money(r.price),tag:'o-'+r.id});return ok({ride:await cliRide(e.r)})}
      const first=!r.fno,e=await edit(r.id,x=>{if(x.st!=='go'||!x.fq)return'state';delete x.fq;x.fno=Date.now();step(x,'fno','client')});if(e.why)return bad(409,e.why);
      await toDrv(r.drv.pid,{ttl:600,title:'Le passager n’est pas encore arrivé',body:'Il a répondu non. Terminez le trajet, puis demandez de nouveau.',tag:'o-'+r.id});
      if(first)await alertAdmin({k:'sig',ride:r.id,by:'client',who:r.cli.name,tel:r.cli.tel,msg:'Le conducteur a demandé la fin de la course, mais le passager dit ne pas être arrivé.',drv:{name:r.drv.name,tel:r.drv.tel,pl:r.drv.pl},cli:r.cli,pos:await posOf(r.drv.h)},false);return ok({ride:await cliRide(e.r)})}
    if(a==='r_rate'){const n=Math.round(+b.n);if(!(n>=1&&n<=5))return bad(400,'n');let old=0;const e=await edit(r.id,x=>{if(x.st!=='fin')return'state';old=x.rate||0;x.rate=n});if(e.why)return bad(409,e.why);
      const o=J(await L.kv1('HGET','bf:crt',e.r.drv.pid),{n:0,s:0});if(old)o.s+=n-old;else{o.n++;o.s+=n}await L.kv1('HSET','bf:crt',e.r.drv.pid,JSON.stringify(o));return ok({ride:await cliRide(e.r)})}
    return await help(a,b,r,'client',r.cli,lim,bad,ok,async x=>({ride:await cliRide(x)}))}
  if(a==='r_share'){const r=await rGet(b.id);if(!r||!TKRE.test(String(b.sh||''))||!L.same(r.shh,L.sha(b.sh)))return bad(404,'ride');const live=LIVE.includes(r.st);
    return ok({ride:{st:r.st,svc:r.svc,t:r.t,end:r.end||0,who:shortName(r.cli.name),...(live?{from:r.from,to:r.to,pos:await posOf(r.drv.h),drv:{name:r.drv.name,ph:r.drv.ph,pl:r.drv.pl,veh:r.drv.veh}}:{})}})}
  /* ---------- conducteur ---------- */
  if(a==='r_login'){const dg=digits(b.tel),pin=String(b.pin||'');if(dg.length<8||dg.length>15)return bad(400,'tel');if(!/^\d{4,6}$/.test(pin))return bad(400,'pin');const h=hOf(b.tel);if(await lim('ir:'+ip,30,3600))return bad(429,'too_many');
    const r=await indGet(h);if(!r)return bad(404,'none');if(await lim('irf:'+h,8,3600))return bad(429,'locked');if(!L.same(r.pin.h,L.pwHash(pin,r.pin.s)))return bad(401,'pin');await L.kv1('DEL','bf:rl:irf:'+h);
    const tok=L.rnd(32);await L.kv1('SET','bf:rtok:'+L.sha(tok),JSON.stringify({h,v:String(await L.kv1('GET','bf:rver:'+h)||0)}),'EX',String(90*86400));return ok({tok,me:await pubMe({h,r,d:await drvOf(h)})})}
  /* demandé par le téléphone qui sonne : la demande attend-elle encore une réponse ? (rk : secret envoyé avec la notification) */
  if(a==='r_ost'){let r=await rGet(b.id);const live=x=>!!(x&&x.st==='att'&&x.offer&&x.offer.k&&L.same(x.offer.k,String(b.rk||''))&&Date.now()-x.offer.t<OFFER);if(live(r))return ok({st:'ring'});if(r&&r.st==='att')await dispatch(r);return ok({st:'end'})}
  const X=await byDrv(b.tok);if(!X)return bad(401,'tok');const h=X.h,d=X.d;
  if(a==='r_logout'){await L.pipe([['DEL','bf:rtok:'+L.sha(b.tok)],['HDEL','bf:rpres',h]]);return ok({})}
  if(a==='r_me'){/* une recherche avance aussi quand le client a fermé son application : chaque conducteur connecté la fait avancer */
    try{for(const id of(await L.kv1('SMEMBERS','bf:ratt')||[]).slice(0,4)){const w=await rGet(id);if(w)await dispatch(w);else await L.kv1('SREM','bf:ratt',id)}}catch(e){}
    const[bz,of,inv,ids]=await L.pipe([['GET','bf:rbusy:'+h],['GET','bf:roff:'+h],['LRANGE','bf:rinv:'+h,'0','-1'],['LRANGE','bf:rdh:'+h,'0',b.hist?'99':'0']]);
    let ride=bz?await settle(await rGet(bz)):null,offer=!ride&&of?await rGet(of):null;if(ride&&!(LIVE.includes(ride.st)&&ride.drv.h===h)){await free(h,bz);ride=null}if(offer&&!(offer.st==='att'&&offer.offer&&offer.offer.h===h&&Date.now()-offer.offer.t<OFFER))offer=null;
    const w=IDRE.test(String(b.was||''))?await rGet(b.was):null;const out={...(w&&w.drv&&w.drv.h===h?{was:w.st}:{}),me:await pubMe(X),ride:ride?drvRide(ride,true):null,offer:offer?{...drvRide(offer,false),adm:offer.offer.adm?1:0,left:Math.max(0,Math.round((OFFER-(Date.now()-offer.offer.t))/1000))}:null,inv:(inv||[]).map(x=>J(x)).filter(Boolean)};
    if(offer){const p=await posOf(h);if(p)out.offer.away=Math.round(dist(p,offer.from)*cfg().r*10)/10}
    if(b.hist&&ids.length){const v=await L.kv1('HMGET','bf:ride',...ids);out.hist=v.map(x=>J(x)).filter(x=>x&&x.drv&&x.drv.h===h).map(x=>drvRide(x,true))}else if(b.hist)out.hist=[];
    if(b.hist&&CW.cfg().on&&cfg().com>0){const M=L.moneyNow();out.cw={...(await CW.pub(wid(h))),com:cfg().com,pend:await CW.pending(wid(h)),momo:M.momo&&M.momo.on&&M.momo.num?{name:M.momo.name,num:M.momo.num,holder:M.momo.holder}:null}}return ok(out)}
  if(a==='r_inv'){await L.kv1('DEL','bf:rinv:'+h);return ok({})}
  if(a==='r_top'){if(!CW.cfg().on)return bad(403,'off');if(await lim('cwt:'+wid(h),10,86400))return bad(429,'too_many');const C={cid:d.pid,sid:'',name:X.r.name,tel:X.r.tel,ind:h},x=await CW.topAsk(wid(h),C,'',b);if(x.err)return bad(400,x.err);await CW.seen(wid(h),C,'Conducteur indépendant');return ok({})}
  if(a==='r_psub'){if(await lim('rps:'+h,20,86400))return bad(429,'too_many');if(!await PU.addSub(d.pid,b.sub))return bad(400,'sub');{const p=J(await L.kv1('HGET','bf:rpres',h));if(p&&!p.pu)await L.kv1('HSET','bf:rpres',h,JSON.stringify({...p,pu:1}))}if(b.test)await toDrv(d.pid,{title:'🔔 Alertes activées',body:'Ce téléphone sonnera à chaque demande de course.',tag:'test'});return ok({})}
  if(a==='r_doc'){if(d.st==='att'||d.st==='susp')return bad(409,'state');const f=String(b.f||''),v=String(b.data||'');if(!DOCS.includes(f))return bad(400,'doc');if(!IMG_RE.test(v)||v.length>(f==='photo'?220000:500000))return bad(400,'img');if(await lim('rdc:'+h,80,86400))return bad(429,'too_many');
    if(f==='photo'){await L.kv1('SET','bf:cph:'+d.pid,v);d.phv=L.sha(v).slice(0,10)}else await L.kv1('HSET','bf:rdoc:'+h,f,v);
    /* une pièce remplacée après l'accord doit être revue : le dossier est à renvoyer */
    d.docs=[...new Set([...(d.docs||[]),f])];if(d.st==='ok'||d.st==='no'){d.st='brouillon';await L.kv1('HDEL','bf:rpres',h)}await drvPut(h,d);return ok({me:await pubMe(X)})}
  if(a==='r_send'){if(d.st==='att'||d.st==='susp')return bad(409,'state');const pers=!!b.pers&&carry(d,X.r.veh),miss=needOf(pers).filter(f=>!(d.docs||[]).includes(f));if(miss.length)return bad(400,'docs');
    const idno=s(b.idno,40);if(idno.replace(/[^A-Za-z0-9]/g,'').length<5)return bad(400,'idno');const ex={};if(pers){if(!X.r.pl||X.r.pl.length<4)return bad(400,'pl');for(const k of EXP){const v=String((b.ex||{})[k]||'');if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||v<today())return bad(400,'ex');ex[k]=v}}
    if(await require('./_trust.js').blHit([X.r.tel],[idno]))return bad(403,'bl');Object.assign(d,{st:'att',pers,ex,idno,why:'',t:Date.now()});await drvPut(h,d);await L.kv1('HDEL','bf:rpres',h);
    try{await PU.pushTo('super',{kind:'shop',title:'🪪 Dossier de conducteur',body:X.r.name+' ('+X.r.city+') attend votre vérification.',url:'/pro#super',tag:'dos'},'bf:spush')}catch(e){}return ok({me:await pubMe(X)})}
  if(a==='r_on'){if(!b.on){await L.kv1('HDEL','bf:rpres',h);return ok({me:await pubMe(X)})}const p=geo(b);if(!p)return bad(400,'pos');const may=allow(d,X.r.veh),svc=(Array.isArray(b.svc)?b.svc:may).filter(x=>may.includes(x));if(d.st!=='ok')return bad(403,'dossier');if(!svc.length)return bad(403,'svc');
    d.svc=svc;d.base={lat:Math.round(p.lat*20)/20,lng:Math.round(p.lng*20)/20};await drvPut(h,d);await L.kv1('HSET','bf:rpres',h,JSON.stringify({...p,t:Date.now(),svc,pu:(await PU.subsOf(d.pid)).length?1:0}));return ok({me:await pubMe(X)})}
  if(a==='r_pos'){const p=geo(b);if(!p)return bad(400,'pos');const o=J(await L.kv1('HGET','bf:rpres',h));if(!o||d.st!=='ok'||Date.now()-o.t>STAY&&!(await L.kv1('GET','bf:rbusy:'+h)))return bad(409,'off');await L.kv1('HSET','bf:rpres',h,JSON.stringify({...p,t:Date.now(),svc:o.svc,pu:o.pu?1:0}));return ok({})}
  /* actions sur une course */
  const r=await rGet(b.id);if(!r)return bad(404,'ride');
  if(a==='r_acc'){if(!allow(d,X.r.veh).includes(r.svc))return bad(403,'svc');if(!(await canPay(h,r)))return bad(409,'cw_low');if(!(await L.kv1('SET','bf:rbusy:'+h,r.id,'NX','EX',BUSY_EX)))return bad(409,'busy2');const R=await rating([X]);
    const e=await edit(r.id,x=>{if(x.st!=='att'||!x.offer||x.offer.h!==h)return'state';x.st='acc';x.acc=Date.now();x.how=x.offer.adm?'adm':x.want===d.pid?'cli':'auto';asgRes(x,h,'acc');delete x.offer;delete x.adm;x.drv={h,pid:d.pid,name:s(X.r.name,60),tel:X.r.tel,ph:phUrl(d),pl:X.r.pl||'',veh:X.r.veh,rt:R[0]};step(x,'acc',X.r.name)});
    if(e.why){await free(h,r.id);return bad(409,e.why)}await unoffer(h,r.id);await L.pipe([['LREM','bf:rdh:'+h,'0',r.id],['LPUSH','bf:rdh:'+h,r.id],['LTRIM','bf:rdh:'+h,'0','299']]);
    await toCli(e.r,'🛵 '+X.r.name+' arrive','Plaque '+(X.r.pl||'non indiquée')+'. Suivez son arrivée sur la carte.');return ok({ride:drvRide(e.r,true)})}
  if(a==='r_ref'){let was=0;const e=await edit(r.id,x=>{if(x.st!=='att'||!x.offer||x.offer.h!==h)return'state';was=x.offer.adm?1:0;asgRes(x,h,'ref');x.tried=[...new Set([...(x.tried||[]),h])];delete x.offer});await unoffer(h,r.id);if(e.r){if(was)await toSuper(e.r,'❌ '+X.r.name+' a refusé','La course attend toujours un conducteur.');await dispatch(e.r)}return ok({})}
  if(!r.drv||r.drv.h!==h)return bad(403,'not_mine');
  if(a==='r_arr'){const e=await edit(r.id,x=>{if(x.st!=='acc')return'state';x.st='arr';step(x,'arr',X.r.name)});if(e.why)return bad(409,e.why);await toCli(e.r,'📍 Votre conducteur est arrivé','Vérifiez la plaque '+(r.drv.pl||'')+(r.svc==='pers'?' puis donnez-lui votre code de départ.':' puis remettez-lui le colis.'));return ok({ride:drvRide(e.r,true)})}
  if(a==='r_go'){if(r.svc==='pers'){if(await lim('rcd:'+r.id,8,600))return bad(429,'too_many');if(!L.same(String(b.code||'').replace(/\D/g,''),r.code))return bad(403,'code')}
    const e=await edit(r.id,x=>{if(!['acc','arr'].includes(x.st))return'state';x.st='go';x.go=Date.now();step(x,'go',X.r.name)});if(e.why)return bad(409,e.why);await toCli(e.r,r.svc==='pers'?'Bon voyage !':'📦 Votre colis est en route','Suivez le trajet sur la carte.');return ok({ride:drvRide(e.r,true)})}
  if(a==='r_end'){if(r.svc==='colis'){if(await lim('rcd:'+r.id,8,600))return bad(429,'too_many');if(!L.same(String(b.code||'').replace(/\D/g,''),r.code))return bad(403,'code')}
    /* passager : c'est lui qui confirme son arrivée ; sans réponse, la course se termine seule après 3 minutes */
    if(r.svc==='pers'){const e=await edit(r.id,x=>{if(x.st!=='go')return'state';if(!x.fq){x.fq=Date.now();step(x,'fq',X.r.name)}});if(e.why)return bad(409,e.why);if(!r.fq)await toCli(e.r,'Êtes-vous bien arrivé ?','Touchez ici pour confirmer la fin du trajet.');return ok({ride:drvRide(await settle(e.r),true)})}
    const e=await finish(r,'');if(e.why)return bad(409,e.why);return ok({ride:drvRide(e.r,true)})}
  if(a==='r_dcan'){const w=s(b.why,160);if(w.length<3)return bad(400,'why');let back=false;const e=await edit(r.id,x=>{if(!['acc','arr'].includes(x.st))return'state';back=x.st==='acc';
      if(back){x.st='att';x.again=Date.now();delete x.adm;x.tried=[...new Set([...(x.tried||[]),h])];x.code=String(L.crypto.randomInt(1000,10000));delete x.drv;delete x.want;step(x,'dcan',X.r.name,w)}else{x.st='ann';x.end=Date.now();x.can={by:'drv',why:w};step(x,'ann',X.r.name,w)}});
    if(e.why)return bad(409,e.why);await free(h,r.id);if(back){await L.kv1('SADD','bf:ratt',r.id);await toCli(e.r,'Votre conducteur a annulé','Nous cherchons quelqu’un d’autre.');await dispatch(e.r)}else await toCli(e.r,'Course annulée',X.r.name+' : '+w);return ok({})}
  if(a==='r_sos'||a==='r_rep')return await help(a,b,r,'conducteur',{name:X.r.name,tel:X.r.tel},lim,bad,ok,async x=>({ride:drvRide(x,true)}));
  return bad(400,'action')}
/* urgence ou signalement, par le client ou par le conducteur */
async function help(a,b,r,by,who,lim,bad,ok,out){if(await lim('rhp:'+r.id,12,3600))return bad(429,'too_many');const sos=a==='r_sos',msg=sos?'Demande d’aide pendant une course':s(b.msg,400);if(!sos&&msg.length<5)return bad(400,'msg');if(!r.drv)return bad(409,'state');const p=geo(b);
  const e=await edit(r.id,x=>{if(sos)x.sos=[...(x.sos||[]),{t:Date.now(),by}].slice(-20);step(x,sos?'sos':'sig',by,msg)});if(e.why)return bad(409,e.why);
  await alertAdmin({ride:r.id,k:sos?'sos':'sig',by,who:who.name,tel:who.tel,drv:{name:r.drv.name,tel:r.drv.tel,pl:r.drv.pl},cli:r.cli,msg,pos:p||(sos?await posOf(r.drv.h):null)},sos);return ok(await out(e.r))}
/* les courses de plus de 6 mois sont effacées, et les adresses des courses de plus de 60 jours */
async function purge(){for(let i=0;i<10;i++){const id=await L.kv1('LINDEX','bf:rides','-1');if(!id)return;const r=await rGet(id);if(r&&Date.now()-r.t<180*L.DAY)break;await L.pipe([['RPOP','bf:rides'],['HDEL','bf:ride',id],['HDEL','bf:rider',id],['HDEL','bf:opush','ride|'+id]])}}

/* ---------- super administrateur ---------- */
async function admin(a,b,res){
  if(a==='sr_get'){const[P,D,al,ids]=await Promise.all([pairs('bf:rpres'),pairs('bf:rdrv'),L.kv1('LRANGE','bf:rsos','0','99'),L.kv1('LRANGE','bf:rides','0','149')]),hs=Object.keys(D),iv=hs.length?await L.kv1('HMGET','bf:indep',...hs):[],now=Date.now();
    const drv=hs.map((h,i)=>{const r=J(iv[i]),d=D[h],p=P[h];return r?{h,name:r.name,tel:r.tel,city:r.city,zone:r.zone,veh:r.veh,pl:r.pl,st:d.st,pers:d.pers?1:0,docs:d.docs||[],ex:d.ex||{},idno:d.idno||'',why:d.why||'',t:d.t,n:d.n||0,ph:phUrl(d),on:lv(p,now)?1:0,idle:lv(p,now)===2?1:0,late:d.st==='ok'&&d.pers?EXP.filter(k=>!((d.ex||{})[k]>=today())):[]}:null}).filter(Boolean).sort((x,y)=>(y.st==='att')-(x.st==='att')||y.t-x.t);
    const R=(ids||[]).length?(await L.kv1('HMGET','bf:ride',...ids)).map(x=>J(x)).filter(Boolean).map(r=>({id:r.id,t:r.t,st:r.st,svc:r.svc,veh:r.veh,from:r.from.txt,to:r.to.txt,km:r.km,price:r.price,fee:r.fee||0,cli:r.cli,drv:r.drv?{name:r.drv.name,tel:r.drv.tel,pl:r.drv.pl}:null,can:r.can||null,conf:r.conf||'',how:r.how||'',fno:r.fno?1:0,rate:r.rate||0,sos:(r.sos||[]).length})):[];
    return L.ok(res,{cfg:cfg(),cw:CW.cfg().on?1:0,drv,rides:R,al:(al||[]).map(x=>J(x)).filter(Boolean),need:{NC,NP}})}
  if(a==='sr_cfg'){const M=L.moneyFix(await L.money(true)),c=isO(b.cfg)?b.cfg:{},o=cfg(),n=(v,lo,hi,d)=>{v=+v;return isFinite(v)?Math.max(lo,Math.min(hi,v)):d};
    for(const k of SVC)if(c[k]!=null)o[k]=!!c[k];if(c.com!=null)o.com=n(c.com,0,50,o.com);if(c.rad!=null)o.rad=n(c.rad,1,50,o.rad);if(c.max!=null)o.max=n(c.max,1,300,o.max);
    if(isO(c.t))for(const v of VALL)if(isO(c.t[v]))o.t[v]={b:Math.round(n(c.t[v].b,0,1e6,o.t[v].b)),i:n(c.t[v].i,0,100,o.t[v].i),k:Math.round(n(c.t[v].k,0,1e5,o.t[v].k))};
    M.ride=o;await L.kv1('SET','bf:money',JSON.stringify(M));await L.money(true);return L.ok(res,{cfg:cfg()})}
  if(a==='sr_psub'){return await PU.addSub('super',b.sub,'bf:spush')?L.ok(res,{}):L.err(res,400,'sub')}
  if(a==='sr_adone'){const id=String(b.id||''),all=await L.kv1('LRANGE','bf:rsos','0','499')||[],i=all.findIndex(x=>(J(x)||{}).id===id);if(i<0)return L.err(res,404,'id');await L.kv1('LSET','bf:rsos',String(i),JSON.stringify({...J(all[i]),st:'regle',rt:Date.now()}));return L.ok(res,{})}
  if(a==='sr_close'){const e=await edit(String(b.id||''),x=>{if(!OPEN.includes(x.st))return'state';x.st='ann';x.end=Date.now();x.can={by:'adm',why:s(b.why,160)||'Fermée par Cauriva'};step(x,'ann','Cauriva',x.can.why)});if(e.why)return L.err(res,409,e.why);await closeRide(e.r);await toCli(e.r,'Course fermée',e.r.can.why);return L.ok(res,{})}
  const h=String(b.h||'');if(!HRE.test(h))return L.err(res,400,'h');const d=await drvGet(h),r=await indGet(h);if(!d||!r)return L.err(res,404,'drv');
  if(a==='sr_doc'){const f=String(b.f||'');if(!DOCS.includes(f))return L.err(res,400,'doc');return L.ok(res,{data:(f==='photo'?await L.kv1('GET','bf:cph:'+d.pid):await L.kv1('HGET','bf:rdoc:'+h,f))||''})}
  if(a==='sr_set'){const op=String(b.op||''),why=s(b.why,200);
    if(op==='ok'){if(!['att','susp'].includes(d.st))return L.err(res,409,'state');if(needOf(d.pers).some(f=>!(d.docs||[]).includes(f)))return L.err(res,409,'docs');d.st='ok';d.why='';if(b.pers===false)d.pers=false}
    else if(op==='no'||op==='susp'){if(why.length<3)return L.err(res,400,'why');if(op==='no'&&d.st!=='att'||op==='susp'&&d.st!=='ok')return L.err(res,409,'state');d.st=op;d.why=why;await L.kv1('HDEL','bf:rpres',h)}
    else return L.err(res,400,'op');d.rt=Date.now();await drvPut(h,d);
    await toDrv(d.pid,{ttl:86400,tag:'dos',title:op==='ok'?'✅ Dossier accepté':op==='no'?'Dossier refusé':'Compte suspendu',body:op==='ok'?'Passez en ligne pour recevoir des courses.':'Motif : '+why});return L.ok(res,{st:d.st,pers:d.pers?1:0})}
  return L.err(res,400,'action')}
/* ---------- console du Super admin (api/_disp.js) ---------- */
const many=async ids=>{const o={};if(ids.length)(await L.kv1('HMGET','bf:ride',...ids)||[]).forEach(x=>{const r=J(x);if(r)o[r.id]=r});return o};
/* tous les conducteurs acceptés avec leur état, leur position exacte et la course en cours */
async function fleet(){const[P,D]=await Promise.all([pairs('bf:rpres'),pairs('bf:rdrv')]),hs=Object.keys(D).filter(h=>D[h].st==='ok'),now=Date.now();if(!hs.length)return[];const[iv,bv]=await L.pipe([['HMGET','bf:indep',...hs],['MGET',...hs.map(h=>'bf:rbusy:'+h)]]);
  return hs.map((h,i)=>{const r=J(iv[i]),p=P[h],l=lv(p,now);return r?{h,d:D[h],r,p:p&&(l||bv[i]&&now-p.t<STAY)?p:null,l,ride:bv[i]||''}:null}).filter(Boolean)}
async function liveAll(){const[F,ids]=await Promise.all([fleet(),L.kv1('LRANGE','bf:rides','0','299')]),R=Object.values(await many(ids||[])).filter(r=>OPEN.includes(r.st)).sort((a,b)=>(b.adm?1:0)-(a.adm?1:0)||b.t-a.t),out=[];
  for(const r0 of R.slice(0,100)){const r=r0.st==='att'?await dispatch(r0):await settle(r0);if(!OPEN.includes(r.st))continue;const o=r.offer;out.push({id:r.id,t:r.t,st:r.st,svc:r.svc,veh:r.veh,from:r.from,to:r.to,km:r.km,price:r.price,cli:r.cli,adm:r.st==='att'&&r.adm?Math.max(0,Math.round((ADM-(Date.now()-r.adm))/6e4)):null,wait:r.st==='att'&&r.adm?1:0,ask:o?{name:o.name,left:Math.max(0,Math.round((OFFER-(Date.now()-o.t))/1000)),adm:o.adm?1:0}:null,no:(r.tried||[]).length,how:r.how||'',drv:r.drv?{h:r.drv.h,name:r.drv.name,tel:r.drv.tel}:null})}
  return{drv:F.filter(z=>z.p).map(z=>({h:z.h,name:z.r.name,tel:z.r.tel,veh:z.r.veh,lat:z.p.lat,lng:z.p.lng,t:z.p.t,st:z.ride?'busy':z.l===2?'idle':'on'})),rides:out,offl:F.filter(z=>!z.p).length}}
/* no : pourquoi ce conducteur ne peut pas être choisi */
async function cands(from,ride){const F=await fleet(),out=[];const R=await rating(F);
  for(let i=0;i<F.length;i++){const z=F[i];if(ride&&!fit(z.r.veh,ride))continue;const no=ride&&ride.drv&&ride.drv.h===z.h&&LIVE.includes(ride.st)?'same':z.ride?'busy':!z.l?'off':ride&&!allow(z.d,z.r.veh).includes(ride.svc)?'svc':ride&&!(await canPay(z.h,ride))?'cw_low':'';
    out.push({h:z.h,pid:z.d.pid,name:z.r.name,tel:z.r.tel,veh:z.r.veh,city:s(z.r.city,40),n:z.d.n||0,rt:R[i],idle:z.l===2?1:0,no,said:ride&&(ride.tried||[]).includes(z.h)?1:0,km:from&&z.p?Math.round(dist(from,z.p)*cfg().r*10)/10:null})}
  return out.sort((a,b)=>(a.no?1:0)-(b.no?1:0)||(a.km==null?1:0)-(b.km==null?1:0)||a.km-b.km).slice(0,40)}
/* le Super admin propose la course à un conducteur ; déjà acceptée par un autre, elle lui est retirée tant que le trajet n'a pas commencé */
async function assign(id,h){const r=await rGet(id);if(!r)return{why:'ride'};if(!['att','acc','arr'].includes(r.st))return{why:'state'};const c=(await cands(r.from,r)).find(z=>z.h===h);if(!c)return{why:'off'};if(c.no)return{why:c.no};
  if(r.offer&&r.offer.h===h&&Date.now()-r.offer.t<OFFER)return{why:'asked'};
  if(!(await L.kv1('SET','bf:roff:'+h,id,'NX','EX',String(OFFER/1000+5)))&&await L.kv1('GET','bf:roff:'+h)!==id)return{why:'asked2'};
  const d=await drvGet(h),k=L.rnd(8),at=Date.now();let po='',pd=null;const e=await edit(id,x=>{po='';pd=null;if(!['att','acc','arr'].includes(x.st))return'state';if(x.offer&&x.offer.h!==h){po=x.offer.h;if(x.offer.adm)asgRes(x,po,'chg')}
    if(x.drv){if(x.drv.h===h)return'same';pd=x.drv;x.tried=[...new Set([...(x.tried||[]),pd.h])];x.code=String(L.crypto.randomInt(1000,10000));delete x.drv;delete x.want;delete x.how;x.again=Date.now()}
    x.st='att';x.adm=Date.now();x.offer={h,pid:d.pid,name:shortName(c.name),t:Date.now(),k,adm:1};x.asg=[...(x.asg||[]),{t:at,h,name:c.name,...(pd?{from:pd.name}:{})}].slice(-20);step(x,'asg','Cauriva',c.name)});
  if(!e.r){await unoffer(h,id);return e}await L.kv1('SADD','bf:ratt',id);if(po)await unoffer(po,id);
  if(pd){await free(pd.h,id);await toDrv(pd.pid,{ttl:600,title:'Course confiée à un autre conducteur',body:'Cauriva a repris cette course.',tag:'o-'+id});await toCli(e.r,'Nous changeons votre conducteur','Cauriva en a choisi un autre pour vous.')}
  await toDrv(d.pid,{ttl:OFFER/1000,of:id,rk:k,title:(r.svc==='pers'?'🧍 Passager':'📦 Colis')+' · '+money(r.price),body:'Cauriva vous a choisi. '+(r.from.txt||'Départ sur la carte')+' → '+(r.to.txt||'Arrivée sur la carte')+'. Répondez en 45 secondes.',tag:'o-'+id});
  return{r:e.r,t:at,name:c.name,old:pd?pd.name:''}}
module.exports={hold,walOf:tel=>wid(hOf(tel)),check,api,admin,liveAll,cands,assign,many,get:rGet,sweep,cfg,presOf,pick,indOf,forget,changed,invite,near,allow,priceOf,dist,inZone};
