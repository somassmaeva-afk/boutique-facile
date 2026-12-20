/* Boutique Facile · Vidéos du Marché, partie sociale : abonnements aux chaînes, commentaires, recherche et tendances, goûts de chaque téléphone,
   statistiques détaillées des créateurs, montage léger (réglages lus à la lecture) et modération automatique · © 2026 MESMIN — Tous droits réservés
   Rien ici ne demande de service extérieur : tout est gardé dans la base (Upstash Redis), comme le reste des vidéos.
   Clés :
   bf:vsub:<chaîne>          téléphones abonnés (identifiant de l'appareil)           bf:vsubd:<chaîne>   gains d'abonnés par jour (aaaammjj → +n)
   bf:lfol:<chaîne>          abonnements Web Push des abonnés (déjà utilisé par les lives)
   bf:vcm:<vidéo>            commentaires (numéro → JSON)                             bf:vcmi:<vidéo>     dernier numéro de commentaire
   bf:vcmr:<vidéo>:<numéro>  téléphones qui ont signalé ce commentaire                 bf:vcmq             commentaires masqués à revoir (vidéo|numéro → date)
   bf:vday:<aaaammjj>        vues du jour par vidéo (tendances, courbes)              bf:vsrc:<vidéo>     d'où viennent les vues (fil, abonnements, recherche…)
   bf:vtaste:<appareil>      goûts du téléphone : genres (c:), chaînes (o:), mots-dièse (t:)
   bf:vstk:<chaîne>          vidéos retirées par l'équipe (suspension automatique au-delà du seuil) */
const L=require('./_lib.js');
const isO=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const s=(x,n)=>String(x==null?'':x).replace(/[\u0000-\u001f]/g,' ').trim().slice(0,n);
const DID_RE=/^[0-9a-f]{16,40}$/,OWN_RE=/^[\w-]{4,40}$/;
const day=(t=Date.now())=>new Date(t).toISOString().slice(0,10).replace(/-/g,'');
const days=n=>Array.from({length:n},(_,i)=>day(Date.now()-(n-1-i)*L.DAY));

/* ---------- texte : minuscules sans accents, mots-dièse ---------- */
const norm=x=>String(x||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9#@\s]/g,' ').replace(/\s+/g,' ').trim();
const tagsOf=(...a)=>{const out=new Set();for(const x of a)for(const m of String(x||'').matchAll(/#([\p{L}\p{N}_]{2,30})/gu))out.add(norm(m[1]).replace(/\s/g,''));return[...out].filter(Boolean).slice(0,10)};

/* ---------- modération automatique ----------
   - mots interdits (insultes, haine) : liste de base + mots ajoutés par le super administrateur ;
   - publicité sauvage dans les commentaires : liens et numéros de téléphone (sauf pour le propriétaire de la vidéo) ;
   - texte criard : lettres répétées, tout en majuscules sur un long message. */
const BASEW=['connard','connasse','salope','pute','putain','encule','fdp','niquer','nique ta','nique sa','ntm','batard','negro','negre','pd','tapette','gouine','sale noir','sale arabe','sale juif','bougnoule','youpin','chintok','macaque','fils de pute','fuck','bitch','nigga','nigger','motherfucker','asshole','faggot','whore','slut','porno','xxx','sexe gratuit','nude','nudes'];
let RX=null,RXk='';
function wordsRe(extra){const k=(extra||[]).join('|');if(RX&&RXk===k)return RX;const W=[...new Set([...BASEW,...(extra||[])].map(w=>norm(w)).filter(w=>w.length>=2))].map(w=>w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/ /g,'\\s+'));
  RXk=k;RX=new RegExp('(^|[^a-z0-9])('+W.join('|')+')(?=$|[^a-z0-9])');return RX}
/* raison du refus, ou '' si le texte peut passer · o.link : liens et numéros permis */
function bad(x,C,o={}){const t=String(x||'');if(!t.trim())return'';const n=norm(t).replace(/(.)\1{2,}/g,'$1$1');
  if(wordsRe(C&&C.am&&C.am.words).test(n)||wordsRe(C&&C.am&&C.am.words).test(n.replace(/(.)\1+/g,'$1')))return'mot';
  if(!o.link&&(/(https?:\/\/|www\.|\b[\w-]+\.(com|net|org|xyz|io|me|ly|link|site|online|info)\b|wa\.me|t\.me|bit\.ly)/i.test(t)||(t.replace(/[^\d]/g,'').length>=8&&/\d[\d\s.-]{7,}\d/.test(t))))return'lien';
  if(/(.)\1{7,}/u.test(t))return'spam';const let_=t.replace(/[^\p{L}]/gu,'');if(let_.length>=24&&let_===let_.toUpperCase()&&let_!==let_.toLowerCase())return'cri';
  return''}
/* réglages de la modération et des commentaires (dans bf:vcfg, avec les autres réglages des vidéos) */
function fix(C,c){c=isO(c)?c:{};C.am={on:true,words:[],cmRep:3,strikes:3,ai:false,...(isO(c.am)?c.am:{})};if(!Array.isArray(C.am.words))C.am.words=[];
  C.cm={on:true,...(isO(c.cm)?c.cm:{})};return C}
function adminCfg(C,b){if(isO(b.am)){const x=b.am;if(x.on!=null)C.am.on=!!x.on;if(x.ai!=null)C.am.ai=!!x.ai;
    if(x.words!=null)C.am.words=String(Array.isArray(x.words)?x.words.join('\n'):x.words).split(/[\n,;]+/).map(w=>s(w,40).toLowerCase()).filter(w=>w.length>=2).slice(0,300);
    if(x.cmRep!=null)C.am.cmRep=Math.max(1,Math.min(50,Math.round(+x.cmRep)||3));if(x.strikes!=null)C.am.strikes=Math.max(0,Math.min(50,Math.round(+x.strikes)||0))}
  if(isO(b.cm)&&b.cm.on!=null)C.cm.on=!!b.cm.on}

/* ---------- montage léger : réglages appliqués à la lecture (aucun réencodage sur le téléphone) ----------
   f : filtre · tx : textes posés sur la vidéo · sb : sous-titres · mu : musique libre de droits (créée par l'application) */
const FILTERS=['','chaud','froid','nb','vif','doux','retro'],MUS=['','afro','calme','joyeux','energie','romance'],POS=['h','m','b'],STY=['','b','n'];
function fxOf(x,dur){let o=x;if(typeof o==='string'){try{o=JSON.parse(o)}catch(e){o=null}}if(!isO(o))return null;const D=Math.max(1,+dur||3600),tm=v=>Math.max(0,Math.min(D,Math.round((+v||0)*10)/10)),out={};
  if(FILTERS.includes(o.f)&&o.f)out.f=o.f;
  if(Array.isArray(o.tx)){const t=o.tx.filter(isO).slice(0,5).map(z=>({x:s(z.x,80),p:POS.includes(z.p)?z.p:'m',st:STY.includes(z.st)?z.st:'',a:tm(z.a),b:tm(z.b)})).filter(z=>z.x);if(t.length)out.tx=t}
  if(Array.isArray(o.sb)){const t=o.sb.filter(isO).slice(0,200).map(z=>({x:s(z.x,120),a:tm(z.a),b:tm(z.b)})).filter(z=>z.x&&z.b>z.a).sort((p,q)=>p.a-q.a);if(t.length)out.sb=t}
  if(isO(o.mu)&&MUS.includes(o.mu.k)&&o.mu.k)out.mu={k:o.mu.k,vo:Math.max(0,Math.min(100,Math.round(+o.mu.vo||0))),vm:Math.max(0,Math.min(100,Math.round(o.mu.vm==null?70:+o.mu.vm)))};
  return Object.keys(out).length?out:null}
/* textes du montage (texte posé, sous-titres) passés à la modération */
const fxText=fx=>fx?[...(fx.tx||[]).map(z=>z.x),...(fx.sb||[]).map(z=>z.x)].join(' \n '):'';

module.exports=function(X){
/* X : outils de api/video.js (getVid, putVid, getCr, isCr, crIdOf, sesUser, cfg, stats, FEED_C, merchant, IP, VID_RE) */

/* ---------- abonnements aux chaînes (boutiques et créateurs) ---------- */
async function subCount(ids){ids=[...new Set(ids)].filter(x=>OWN_RE.test(x));if(!ids.length)return{};const r=await L.pipe(ids.map(id=>['SCARD','bf:vsub:'+id])),m={};ids.forEach((id,i)=>m[id]=+r[i]||0);return m}
async function sub(q,req,res){if(req.method!=='POST')return L.err(res,405,'method');const own=String(q.own||''),d=String(q.d||'');if(!OWN_RE.test(own)||!DID_RE.test(d))return L.err(res,400,'own');
  if(await L.limited('vsub:'+X.IP(req),120,3600))return L.err(res,429,'too_many');const on=!(q.on===0||q.on==='0'||q.on===false),K='bf:vsub:'+own;
  const[ch]=await L.pipe([[on?'SADD':'SREM',K,d]]);if(+ch)await L.pipe([['HINCRBY','bf:vsubd:'+own,day(),on?'1':'-1']]);
  /* prévenu sur ce téléphone (nouvelles vidéos et lives) : abonnement Web Push gardé avec ceux des lives */
  if(q.sub||!on){try{const PU=require('./_push.js'),sb=q.sub?PU.cleanSub(q.sub):null;if(sb){const k=L.sha(sb.endpoint).slice(0,24);if(on)await L.kv1('HSET','bf:lfol:'+own,k,JSON.stringify(sb));else await L.kv1('HDEL','bf:lfol:'+own,k)}}catch(e){}}
  if(+ch&&on)tasteAdd(d,[['o:'+own,4]]).catch(()=>{});
  const n=+(await L.kv1('SCARD',K))||0;if(+ch&&on)try{await require('./_crea.js').palier(own,n,await X.cfg())}catch(e){}
  return L.ok(res,{on:on?1:0,n})}
/* nouvelle vidéo en ligne : les abonnés prévenus (une alerte par chaîne et par heure au plus) */
async function notifyNew(v,name){try{if(!v||v.st!=='on'||v.mod)return;if(!(await L.kv1('SET','bf:vnn:'+v.sid,'1','NX','EX','3600')))return;
  const PU=require('./_push.js'),a=await L.kv1('HGETALL','bf:lfol:'+v.sid)||[],subs=[];for(let i=1;i<a.length&&subs.length<500;i+=2){try{subs.push([a[i-1],JSON.parse(a[i])])}catch(e){}}if(!subs.length)return;
  const msg={kind:'cli',title:'🎬 '+(name||'Une chaîne que vous suivez')+' a publié une vidéo',body:v.ttl||v.cap||'Regardez-la sur le Marché Boutique Facile',url:'/marche?v=vid&id='+v.id,tag:'nv-'+v.sid,ttl:86400};
  await Promise.all(subs.map(async([k,sb])=>{let st=0;try{st=await PU.send1(sb,msg)}catch(e){}if(st===404||st===410)await L.kv1('HDEL','bf:lfol:'+v.sid,k)}))}catch(e){}}

/* ---------- goûts du téléphone (recommandation) ----------
   chaque geste ajoute des points au genre, à la chaîne et aux mots-dièse de la vidéo ; les points comptent moins avec le temps (on repart de la moitié tous les 30 jours) */
async function tasteAdd(d,pairs){if(!DID_RE.test(String(d||''))||!pairs.length)return;const K='bf:vtaste:'+d;await L.pipe([...pairs.map(([f,n])=>['HINCRBY',K,f,String(Math.round(n))]),['EXPIRE',K,String(90*86400)]])}
async function tasteOf(d){if(!DID_RE.test(String(d||'')))return null;const a=await L.kv1('HGETALL','bf:vtaste:'+d)||[];if(!a.length)return null;const m={};let tot=0;for(let i=0;i<a.length;i+=2){const n=+a[i+1]||0;m[a[i]]=n;if(n>0)tot+=n}
  if(tot>4000){const P=[];for(const f in m){const h=Math.round(m[f]/2);m[f]=h;P.push(['HSET','bf:vtaste:'+d,f,String(h)])}L.pipe(P).catch(()=>{});tot/=2}return{m,tot}}
const gest={v:2,w:0,k:3,c:5,s:4,l:3,m:3,x:-2};
async function taste(v,d,e,pct){let n=gest[e]||0;if(e==='w')n=pct>=90?4:pct>=50?2:pct<15?-2:0;if(!n)return;const P=[['c:'+(v.cat||'pub'),n],['o:'+v.sid,n]];for(const t of tagsOf(v.ttl,v.cap))P.push(['t:'+t,n]);await tasteAdd(d,P)}
/* note de goût d'une vidéo pour ce téléphone (entre -1 et 3 environ) */
function tasteScore(T,v){if(!T||!T.tot)return 0;const M=T.m,base=Math.max(20,T.tot/6),g=f=>(M[f]||0)/base;let x=g('c:'+v.cat)*0.8+g('o:'+v.shop.id)*1.5;for(const t of v.tags||[])x+=g('t:'+t)*0.6;return Math.max(-1,Math.min(3,x))}

/* ---------- vues, temps regardé, provenance ---------- */
const SRC=['pour','abo','tend','rech','chaine','accueil','lien','live','autre'];
async function evMore(v,e,q,d,fresh){const P=[];
  if(e==='v'&&fresh){const src=SRC.includes(String(q.src))?String(q.src):'autre',K='bf:vday:'+day();P.push(['HINCRBY',K,v.id,'1'],['HINCRBY','bf:vsrc:'+v.id,src,'1']);if(Math.random()<.05)P.push(['EXPIRE',K,String(40*86400)])}
  if(e==='w'&&fresh){const p=Math.max(0,Math.min(100,Math.round(+q.p||0))),sec=Math.max(0,Math.min(7200,Math.round(+q.sec||0)));P.push(['HINCRBY','bf:vst:'+v.id,'wt',String(p)],['HINCRBY','bf:vst:'+v.id,'wn','1'],['HINCRBY','bf:vst:'+v.id,'ws',String(sec)]);if(p>=90)P.push(['HINCRBY','bf:vst:'+v.id,'wf','1'])}
  if(P.length)await L.pipe(P);if(fresh)await taste(v,d,e,+q.p||0).catch(()=>{})}
/* vues des derniers jours par vidéo */
async function daily(ids,n){if(!ids.length)return{};const D=days(n),r=await L.pipe(D.map(k=>['HMGET','bf:vday:'+k,...ids])),m={};ids.forEach((id,j)=>m[id]=D.map((k,i)=>+((r[i]||[])[j])||0));return{D,m}}
async function trendOf(ids){if(!ids.length)return{};const{m}=await daily(ids,3),out={};for(const id of ids)out[id]=(m[id][0]||0)*.5+(m[id][1]||0)*.8+(m[id][2]||0);return out}

/* ---------- commentaires sous les vidéos ----------
   un compte client du Marché (téléphone ou e-mail) pour écrire ; réponses à un commentaire (un niveau), mentions @Nom ;
   le propriétaire de la vidéo peut effacer ; signalé par plusieurs téléphones, le commentaire est masqué en attendant l'équipe */
const CM_MAX=1000;
async function cmAll(id){const a=await L.kv1('HGETALL','bf:vcm:'+id)||[],out=[];for(let i=0;i<a.length;i+=2){try{const c=JSON.parse(a[i+1]);if(isO(c))out.push(c)}catch(e){}}return out.sort((x,y)=>x.i-y.i)}
const cmPub=(c,me)=>({i:c.i,n:c.n,x:c.x,t:c.t,...(c.r?{r:c.r}:{}),...(c.o?{o:1}:{}),...(c.cr?{cr:1}:{}),...(c.mb?{mb:1}:{}),...(me&&c.u===me?{me:1}:{}),...(c.lk?{lk:c.lk}:{})});
async function userOf(q){const e=await X.sesUser(q.ses);if(!e)return null;let u=null;try{u=JSON.parse(await L.kv1('GET','bf:mku:'+L.sha('mail:'+e))||'null')}catch(x){}
  const c=await X.getCr(X.crIdOf(e));return{e,h:L.sha('u:'+e).slice(0,16),name:c&&!c.ban?c.name:s(u&&u.name,40).split(/\s+/).slice(0,2).join(' ')||'Client',cr:c&&!c.ban?c.id:'',ban:!!(c&&c.ban)}}
/* propriétaire de la vidéo : créateur connecté, ou boutique avec son code administrateur */
async function isOwner(v,q){if(q.k){const m=await X.merchant({k:q.k});return!!(m&&m.sid===v.sid)}const e=await X.sesUser(q.ses);return!!(e&&X.isCr(v.sid)&&X.crIdOf(e)===v.sid)}
async function cms(q,res){const v=await X.getVid(q.id);if(!v)return L.err(res,404,'vid');const C=await X.cfg();const u=q.ses?await userOf(q):null,own=await isOwner(v,q).catch(()=>false);
  const all=(await cmAll(v.id)).filter(c=>!c.del&&(!c.h||own||(u&&c.u===u.h)));const top=all.filter(c=>!c.r),rep=all.filter(c=>c.r);
  const liked=u?new Set((await L.kv1('SMEMBERS','bf:vcml:'+v.id+':'+u.h)||[]).map(Number)):new Set();
  /* les plus aimés d'abord parmi les 200 derniers, puis les plus récents */
  const T=top.slice(-200).sort((a,b)=>(b.lk||0)-(a.lk||0)||b.t-a.t).map(c=>({...cmPub(c,u&&u.h),...(c.h?{h:1}:{}),...(liked.has(c.i)?{ml:1}:{}),rs:rep.filter(r=>r.r===c.i).slice(-50).map(r=>({...cmPub(r,u&&u.h),...(r.h?{h:1}:{}),...(liked.has(r.i)?{ml:1}:{})}))}));
  return L.ok(res,{on:C.cm.on&&!v.nocm?1:0,n:all.filter(c=>!c.h).length,list:T,own:own?1:0,me:u?{name:u.name}:null})}
async function cmAct(a,q,req,res){if(req.method!=='POST')return L.err(res,405,'method');const v=await X.getVid(q.id);if(!v)return L.err(res,404,'vid');const C=await X.cfg(),K='bf:vcm:'+v.id;
  if(a==='cmrep'){const i=Math.round(+q.c||0),d=DID_RE.test(String(q.d||''))?String(q.d):L.sha(X.IP(req)).slice(0,20);if(await L.limited('cmrep:'+X.IP(req),30,3600))return L.err(res,429,'too_many');
    const c=JSON.parse(await L.kv1('HGET',K,String(i))||'null');if(!c)return L.err(res,404,'cm');if(!+(await L.kv1('SADD','bf:vcmr:'+v.id+':'+i,d)))return L.ok(res,{ok:1,dup:1});
    const n=+(await L.kv1('SCARD','bf:vcmr:'+v.id+':'+i))||0;if(!c.h&&n>=C.am.cmRep){c.h=1;c.why='signalements';await L.pipe([['HSET',K,String(i),JSON.stringify(c)],['HSET','bf:vcmq',v.id+'|'+i,String(Date.now())],['HINCRBY','bf:vst:'+v.id,'m','-1']])}
    return L.ok(res,{ok:1})}
  if(a==='cmoff'){if(!(await isOwner(v,q)))return L.err(res,403,'owner');if(q.on===0||q.on==='0'||q.on===false)v.nocm=1;else delete v.nocm;await X.putVid(v);await L.kv1('DEL',X.FEED_C);return L.ok(res,{on:v.nocm?0:1})}
  /* la boutique répond depuis Pro avec son code (sans compte client) */
  let u=null;if(q.k&&!X.isCr(v.sid)){const m=await X.merchant({k:q.k});if(!m||m.sid!==v.sid)return L.err(res,403,'owner');u={h:L.sha('shop:'+m.sid).slice(0,16),name:s(m.rec.name,40)||'Boutique',cr:'',shop:1}}else u=await userOf(q);
  if(a==='cmdel'){const i=Math.round(+q.c||0),c=JSON.parse(await L.kv1('HGET',K,String(i))||'null');if(!c||c.del)return L.err(res,404,'cm');const own=await isOwner(v,q);if(!own&&!(u&&c.u===u.h))return L.err(res,403,'owner');
    c.del=1;c.x='';await L.pipe([['HSET',K,String(i),JSON.stringify(c)],...(c.h?[]:[['HINCRBY','bf:vst:'+v.id,'m','-1']])]);
    /* les réponses d'un commentaire effacé partent avec lui */
    if(!c.r){for(const r of await cmAll(v.id))if(r.r===i&&!r.del){r.del=1;r.x='';await L.pipe([['HSET',K,String(r.i),JSON.stringify(r)],...(r.h?[]:[['HINCRBY','bf:vst:'+v.id,'m','-1']])])}}return L.ok(res,{ok:1})}
  if(a==='cmlike'){if(!u)return L.err(res,401,'session');const i=Math.round(+q.c||0),c=JSON.parse(await L.kv1('HGET',K,String(i))||'null');if(!c||c.del)return L.err(res,404,'cm');if(await L.limited('cml:'+u.h,200,3600))return L.err(res,429,'too_many');
    const on=!(q.on===0||q.on==='0'),ch=+(await L.kv1(on?'SADD':'SREM','bf:vcml:'+v.id+':'+u.h,String(i)));if(ch){const c2=JSON.parse(await L.kv1('HGET',K,String(i))||'null');if(c2){c2.lk=Math.max(0,(+c2.lk||0)+(on?1:-1));await L.kv1('HSET',K,String(i),JSON.stringify(c2));return L.ok(res,{lk:c2.lk})}}return L.ok(res,{lk:+c.lk||0})}
  if(a!=='cmadd')return L.err(res,400,'action');
  if(!u)return L.err(res,401,'session');if(u.ban)return L.err(res,403,'ban');if(!C.cm.on||v.nocm)return L.err(res,403,'off');if(v.st!=='on'||v.mod)return L.err(res,404,'vid');
  if(await L.limited('cma:'+u.h,6,60)||await L.limited('cmah:'+u.h,60,3600))return L.err(res,429,'too_many');
  const x=s(String(q.x||'').replace(/\s+/g,' '),300);if(x.length<1)return L.err(res,400,'txt');
  const own=X.isCr(v.sid)?u.cr===v.sid:!!u.shop;
  if(C.am.on){const why=bad(x,C,{link:own});if(why)return L.err(res,400,why)}
  /* même message répété : refusé */
  const last=await L.kv1('GET','bf:vcmlast:'+u.h);if(last&&last===L.sha(v.id+'|'+norm(x)))return L.err(res,400,'double');
  if(+(await L.kv1('HLEN',K))>=CM_MAX)return L.err(res,429,'full');
  let r=Math.round(+q.r||0);if(r){const p=JSON.parse(await L.kv1('HGET',K,String(r))||'null');if(!p||p.del)return L.err(res,404,'cm');if(p.r)r=p.r}
  const i=+(await L.kv1('INCR','bf:vcmi:'+v.id)),c={i,u:u.h,n:u.name,x,t:Date.now(),...(r?{r}:{}),...(own?{o:1}:{}),...(u.cr&&!own?{cr:1}:{}),...(!own&&X.isCr(v.sid)&&await require('./_dm.js').isMem(v.sid,u.cr||'u_'+u.h)?{mb:1}:{})};
  await L.pipe([['HSET',K,String(i),JSON.stringify(c)],['HINCRBY','bf:vst:'+v.id,'m','1'],['SET','bf:vcmlast:'+u.h,L.sha(v.id+'|'+norm(x)),'EX','600']]);
  taste(v,String(q.d||''),'m').catch(()=>{});
  return L.ok(res,{c:cmPub(c,u.h)})}
/* super administrateur : commentaires masqués par les signalements */
async function cmQueue(){const a=await L.kv1('HGETALL','bf:vcmq')||[],out=[];for(let i=0;i<a.length&&out.length<200;i+=2){const[vid,n]=String(a[i]).split('|');let c=null;try{c=JSON.parse(await L.kv1('HGET','bf:vcm:'+vid,n)||'null')}catch(e){}
  if(!c||c.del||!c.h){await L.kv1('HDEL','bf:vcmq',a[i]);continue}out.push({vid,i:c.i,n:c.n,x:c.x,t:c.t,rp:+(await L.kv1('SCARD','bf:vcmr:'+vid+':'+c.i))||0})}return out.sort((x,y)=>y.t-x.t)}
async function cmAdmin(b){const vid=String(b.vid||''),i=String(Math.round(+b.i||0)),K='bf:vcm:'+vid;const c=JSON.parse(await L.kv1('HGET',K,i)||'null');await L.kv1('HDEL','bf:vcmq',vid+'|'+i);if(!c)return false;
  if(b.op==='ok'){if(c.h){delete c.h;delete c.why;await L.pipe([['HSET',K,i,JSON.stringify(c)],['DEL','bf:vcmr:'+vid+':'+i],['HINCRBY','bf:vst:'+vid,'m','1']])}}
  else{c.del=1;c.x='';await L.kv1('HSET',K,i,JSON.stringify(c))}return true}

/* ---------- statistiques détaillées (boutique ou créateur) ---------- */
async function cstats(m,res){const I=await X.shIdx(m.sid),V=(await Promise.all(I.ids.slice(-60).map(X.getVid))).filter(Boolean),ids=V.map(v=>v.id);
  const St=await X.stats(ids),{D,m:dm}=await daily(ids,28),src=ids.length?await L.pipe(ids.map(id=>['HGETALL','bf:vsrc:'+id])):[];
  const[nsub,sd]=await L.pipe([['SCARD','bf:vsub:'+m.sid],['HGETALL','bf:vsubd:'+m.sid]]),SD={};for(let i=0;i<(sd||[]).length;i+=2)SD[sd[i]]=+sd[i+1]||0;
  const SRCT={},list=V.sort((a,b)=>b.t-a.t).map((v,j)=>{const st=St[v.id]||{},so={},a=src[ids.indexOf(v.id)]||[];for(let i=0;i<a.length;i+=2){so[a[i]]=+a[i+1]||0;SRCT[a[i]]=(SRCT[a[i]]||0)+(+a[i+1]||0)}
    const len=Math.max(1,((+v.b||+v.dur||0)-(+v.a||0)));return{id:v.id,ttl:v.ttl||v.cap||'',t:v.t,st:v.st,dur:Math.round(len),poster:v.pv?'/api/video?a=poster&id='+v.id+'&v='+v.pv:'',
      v:st.v||0,l:st.l||0,s:st.s||0,k:st.k||0,c:st.c||0,o:st.o||0,ca:st.ca||0,m:Math.max(0,st.m||0),fin:st.wn?Math.round((st.wf||0)/st.wn*100):0,
      avg:st.wn?Math.round(st.wt/st.wn):0,sec:st.wn?Math.round((st.ws||0)/st.wn):0,ws:st.ws||0,src:so,d:dm[v.id]}});
  const tot={v:0,l:0,s:0,m:0,c:0,o:0,ca:0,ws:0};list.forEach(x=>{for(const k in tot)tot[k]+=x[k]||0});
  const dv=D.map((_,i)=>list.reduce((a,x)=>a+(x.d[i]||0),0));
  return L.ok(res,{days:D,dv,subs:nsub||0,sd:D.map(k=>SD[k]||0),src:SRCT,tot,avg:list.filter(x=>x.avg).length?Math.round(list.filter(x=>x.avg).reduce((a,x)=>a+x.avg,0)/list.filter(x=>x.avg).length):0,list})}

/* ---------- recherche et tendances ---------- */
function match(v,q,tag){if(tag)return(v.tags||[]).includes(tag);const W=norm(q).split(' ').filter(w=>w.length>=2);if(!W.length)return false;
  const hay=norm([v.ttl,v.cap,v.shop.name,v.shop.city,...(v.tags||[]).map(t=>'#'+t),...(v.items||(v.item?[v.item]:[])).map(i=>i.name)].join(' '));
  return W.every(w=>hay.includes(w.replace(/^#/,'')))}
async function trends(B){const T=await trendOf(B.list.map(v=>v.id)),tags={};for(const v of B.list){const n=(T[v.id]||0)+1;for(const t of v.tags||[])tags[t]=(tags[t]||0)+n}
  return{tags:Object.entries(tags).sort((a,b)=>b[1]-a[1]).slice(0,12).map(([t,n])=>({t,n:Math.round(n)})),T}}

/* ---------- modération automatique d'une nouvelle vidéo ----------
   textes : refus tout de suite (le commerçant corrige) ; image de couverture : vérifiée par l'IA si le super administrateur l'a allumée (clé ANTHROPIC_API_KEY) ;
   une image douteuse met la vidéo en vérification au lieu de la publier */
function checkText(C,...a){if(!C.am.on)return'';for(const x of a){const w=bad(x,C,{link:true});if(w)return w}return''}
async function checkImage(C,dataUrl){if(!C.am.on||!C.am.ai||!process.env.ANTHROPIC_API_KEY)return'';const m=String(dataUrl||'').match(/^data:image\/(jpeg|png|webp);base64,(.+)$/);if(!m)return'';
  try{if(await L.limited('vaimod',2000,86400))return'';const Anthropic=require('@anthropic-ai/sdk'),cl=new Anthropic({timeout:15000,maxRetries:1});
    const r=await cl.messages.create({model:'claude-haiku-5-5',max_tokens:20,messages:[{role:'user',content:[{type:'image',source:{type:'base64',media_type:'image/'+m[1],data:m[2]}},
      {type:'text',text:'This is the cover image of a short video posted on a public marketplace app used by all ages. Reply with exactly one word: NUDITY if it shows nudity or sexual content, VIOLENCE if it shows gore, weapons used against people or graphic violence, HATE if it shows hate symbols, otherwise OK.'}]}]});
    const t=String((r.content||[]).map(c=>c.text||'').join('')).toUpperCase();return/NUDITY|VIOLENCE|HATE/.test(t)?t.match(/NUDITY|VIOLENCE|HATE/)[0].toLowerCase():''}catch(e){console.error('aimod',e&&e.message);return''}}
/* vidéos retirées par l'équipe : au-delà du seuil, le créateur est suspendu tout seul (le super administrateur peut lever la suspension) */
async function strike(v){try{if(!X.isCr(v.sid))return;const C=await X.cfg();const n=+(await L.kv1('INCR','bf:vstk:'+v.sid))||0;if(!C.am.on||!C.am.strikes||n<C.am.strikes)return;
  const c=await X.getCr(v.sid);if(c&&!c.ban){c.ban='Suspendu automatiquement : '+n+' vidéos retirées par l’équipe';await X.putCr(c)}}catch(e){}}

return{sub,subCount,notifyNew,tasteOf,tasteScore,taste,evMore,cms,cmAct,cmQueue,cmAdmin,cstats,match,trends,trendOf,checkText,checkImage,strike}};
module.exports.norm=norm;module.exports.tagsOf=tagsOf;module.exports.bad=bad;module.exports.fix=fix;module.exports.adminCfg=adminCfg;module.exports.fxOf=fxOf;module.exports.fxText=fxText;module.exports.day=day;
