/* Boutique Facile · Vidéos du Marché : fil « Découvrir », publication par les commerçants, mises en avant, statistiques · © 2026 MESMIN — Tous droits réservés */
const L=require('./_lib.js'),SX=require('./_social.js'),CRE=()=>require('./_crea.js'),DM=()=>require('./_dm.js'),DF=()=>require('./_defi.js');
let _so=null;const SO=()=>_so||(_so=SX({getVid,putVid,getCr,putCr,isCr,crIdOf,sesUser,cfg,stats,FEED_C,merchant,IP,shIdx}));
const isO=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const s=(x,n)=>String(x==null?'':x).replace(/[\u0000-\u001f]/g,' ').trim().slice(0,n);
const RW=process.env.BLOB_READ_WRITE_TOKEN||'',STORE=RW.split('_')[3]||'',BAPI=(process.env.VERCEL_BLOB_API_URL||'https://vercel.com/api/blob').replace(/\/$/,''),BVER='13';
const blobOk=()=>!!(RW&&STORE);
/* Media Engine : vidéos, miniatures et photos chez Cloudflare R2 dès qu'il est relié (lecture gratuite) ; sinon Vercel Blob, comme avant */
const MD=require('./_media.js'),storeOk=()=>MD.on()||blobOk(),MB=1048576;
/* place de stockage par offre (Mo) : vidéos et miniatures ; réglable par le super administrateur */
const SQDEF={on:true,gratuit:500,starter:2000,essai:2000,pro:5000,business:20000,createur:2000};
const spaceOf=(rec,C)=>Math.max(10,+(rec.cr?C.sq.createur:C.sq[L.effPlan(rec)])||SQDEF.gratuit)*MB;
const MAXB=120*1024*1024,TYPES=['video/mp4','video/webm','video/quicktime'];
/* durée maximale d'une vidéo (secondes) selon l'offre : réglable par le super administrateur, 10 minutes au plus sur le stockage actuel */
const DURDEF={gratuit:180,starter:180,essai:600,pro:600,business:600},DMAX=600,PLANS=['gratuit','starter','essai','pro','business'];
/* longues vidéos (jusqu'à 60 min) : hébergées par Cloudflare Stream, payant ; éteintes tant que le super administrateur ne les allume pas */
const CF_ACC=process.env.CF_STREAM_ACCOUNT_ID||'',CF_TOK=process.env.CF_STREAM_API_TOKEN||'',CF_API='https://api.cloudflare.com/client/v4/accounts/'+CF_ACC+'/stream';
const cfOk=()=>!!(CF_ACC&&CF_TOK),UID_RE=/^[0-9a-f]{32}$/;
const cfF=async(path,o={})=>{const r=await fetch(CF_API+path,{...o,headers:{authorization:'Bearer '+CF_TOK,...(o.headers||{})}});let j=null;try{j=await r.json()}catch(e){}return{ok:r.ok,j:j&&j.result}};
/* vidéos publiées chaque semaine selon l'abonnement de la boutique (l'essai donne le niveau Pro) */
const QUOTA={gratuit:1,starter:3,essai:10,pro:10,business:30},MAXON=40,PUBS=['direct','new','all'];
/* la vidéo doit-elle attendre l'accord du super administrateur avant d'apparaître sur le Marché ? */
const needRev=(m,C)=>C.pub==='all'||C.pub==='new'&&!!m.cr&&(+m.cr.ok||0)<(+C.cr.rev||0);
const IP=req=>String(req.headers['x-forwarded-for']||'').split(',')[0].trim()||'ip';
const VID_RE=/^v[0-9a-f]{12}$/,DID_RE=/^[0-9a-f]{16,40}$/;
/* genre de la vidéo : publicité, animation, comédie, information (onglet « Actualités » du fil) ;
   aucune n'a besoin d'article : une publicité sans article montre « Contacter » (WhatsApp) ou « Voir la boutique » */
const CATS=['pub','anim','comedie','info','cuisine','mode','musique','sport','astuce','educ','foi'],catOf=x=>CATS.includes(String(x))?String(x):'pub',needIt=()=>false;
/* numéro WhatsApp à contacter (publicité libre) : chiffres seulement, indicatif du pays compris */
const waOf=x=>{const d=String(x==null?'':x).replace(/\D/g,'').replace(/^00/,'');return d.length>=8&&d.length<=15?d:''};
/* ---------- créateurs : clients du Marché (compte par téléphone ou e-mail) qui publient des vidéos libres, sans boutique ----------
   leurs premières vidéos attendent la vérification du super administrateur (état « rev ») avant d'apparaître dans le fil */
const CR_RE=/^c_[0-9a-f]{16}$/,isCr=x=>CR_RE.test(String(x||''));
async function sesUser(tk){if(!/^[0-9a-f]{48}$/.test(String(tk||'')))return null;return await L.kv1('GET','bf:mks:'+L.sha(tk))||null}
const crIdOf=e=>'c_'+L.sha('cr:'+e).slice(0,16);
async function getCr(id){if(!isCr(id))return null;try{const c=JSON.parse(await L.kv1('HGET','bf:vcr',id)||'null');return isO(c)?c:null}catch(e){return null}}
const putCr=c=>L.kv1('HSET','bf:vcr',c.id,JSON.stringify(c));
async function crAll(){const a=await L.kv1('HGETALL','bf:vcr')||[],m={};for(let i=0;i<a.length;i+=2){try{const c=JSON.parse(a[i+1]);if(isO(c))m[a[i]]=c}catch(e){}}return m}
/* ce que le créateur voit de son numéro de versement (jamais le code) */
const pvPub=p=>p?{num:p.num,op:p.op||'',holder:p.holder||'',st:p.st,t:p.t||0,...(p.why?{why:p.why}:{})}:null;
const pubCr=c=>({id:c.id,name:c.name||'',bio:c.bio||'',wa:c.wa||'',ok:c.ok||0,t:c.t,ban:c.ban?1:0,why:c.ban||''});
/* cadeaux envoyés pendant un live (prix en FCFA, 100 au moins pour FedaPay) */
const GIFTS=[{k:'rose',e:'🌹',n:'Rose',p:100},{k:'feu',e:'🔥',n:'Flamme',p:500},{k:'diam',e:'💎',n:'Diamant',p:2000},{k:'cour',e:'👑',n:'Couronne',p:5000}];
const E=()=>require('./_earn.js');
/* protections contre les fausses vues (réglables dans Super admin › Vidéos › Gains des créateurs) :
   sec    : secondes regardées pour qu'une vue soit payée (ou la moitié d'une vidéo plus courte)
   ipMax  : vues payées au plus par connexion internet, par créateur et par jour ; au-delà, mises de côté
   dMax   : vues payées au plus par téléphone et par jour (toutes vidéos)
   newMax : nouveaux téléphones par connexion et par jour ; au-delà, leurs vues sont mises de côté (téléphones « remis à zéro » en boucle)
   hold   : jours de blocage des gains des vues avant qu'ils soient disponibles (le temps de vérifier)
   ver    : versement seulement sur un numéro Mobile Money vérifié (code envoyé par l'équipe), un seul compte payé par numéro
   vmax   : gains des vues au plus par créateur et par mois (FCFA, 0 = sans limite) ; les cadeaux, payés par de vrais clients, ne sont pas limités */
const EDEF={sec:5,ipMax:40,dMax:300,newMax:5,hold:15,ver:true,vmax:0};
const today=()=>new Date().toISOString().slice(0,10).replace(/-/g,'');
/* le créateur et ses téléphones ne comptent jamais : chaque téléphone qui ouvre l'espace créateur est retenu */
const crDev=(cid,d)=>DID_RE.test(String(d||''))?L.pipe([['SADD','bf:crdev:'+cid,String(d)],['EXPIRE','bf:crdev:'+cid,String(400*86400)]]).catch(()=>{}):null;
/* vue payée ? Appelée quand le spectateur a regardé assez longtemps (événement « q »). Renvoie 'p' (payée), 'x' (mise de côté) ou '' (non comptée) */
async function payView(v,q,ip,d){if(!isCr(v.sid)||v.st!=='on'||v.mod||!DID_RE.test(String(q.d||'')))return'';const C=await cfg();if(!C.earn.on)return'';const E0={...EDEF,...C.earn},now=Date.now(),D=today(),iph=L.sha('ip:'+ip).slice(0,16);
  /* temps regardé vérifié par le serveur : la vue a commencé (événement « v ») assez tôt */
  const len=Math.max(0,(+v.b||+v.dur||0)-(+v.a||0)),need=Math.max(1,Math.min(+E0.sec||5,len>0?len/2:99)-2.5),t0=+(await L.kv1('GET','bf:vq0:'+v.id+':'+d))||0;if(!t0||now-t0<need*1000)return'';
  /* jamais le créateur lui-même : son compte ou un de ses téléphones */
  const e=q.ses?await sesUser(q.ses):null;if(e&&crIdOf(e)===v.sid)return'';if(+(await L.kv1('SISMEMBER','bf:crdev:'+v.sid,d)))return'';
  /* une seule vue payée par personne (téléphone) et par jour pour une vidéo */
  if(!(await L.kv1('SET','bf:vq1:'+D+':'+v.id+':'+d,'1','NX','EX','93600')))return'';
  const[nIp,,nD,,prev,,age]=await L.pipe([['INCR','bf:vqi:'+D+':'+v.sid+':'+iph],['EXPIRE','bf:vqi:'+D+':'+v.sid+':'+iph,'93600'],['INCR','bf:vqn:'+D+':'+d],['EXPIRE','bf:vqn:'+D+':'+d,'93600'],['GETSET','bf:vqd:'+d,String(now)],['EXPIRE','bf:vqd:'+d,'3600'],['GET','bf:dfs:'+d]]);
  let why='';if(+nIp>Math.max(1,+E0.ipMax||40))why='ip';else if(+nD>Math.max(10,+E0.dMax||300))why='tel';else if(prev&&now-(+prev)<3000)why='raf';
  else if(age&&now-(+age)<L.DAY){const K='bf:ipnd:'+D+':'+iph,[,n]=await L.pipe([['SADD',K,d],['SCARD',K],['EXPIRE',K,'93600']]);if(+n>Math.max(1,+E0.newMax||5))why='neuf'}
  const DK=(why?'bf:vxday:':'bf:vpday:')+D,P=[['HINCRBY','bf:vst:'+v.id,why?'px':'p','1'],['HINCRBY',DK,v.id,'1'],['EXPIRE',DK,String(40*86400)]];if(why)P.push(['HINCRBY','bf:vxr:'+v.sid,why,'1']);else if(C.pool&&C.pool.on)P.push(['HINCRBY','bf:vpm:'+D.slice(0,6),v.sid,'1'],['EXPIRE','bf:vpm:'+D.slice(0,6),String(120*L.DAY)]);await L.pipe(P);return why?'x':'p'}
/* tableau d'alerte : vidéos de créateurs dont les vues payées montent trop vite, ou sans j'aime, commentaires, partages ni ventes en rapport, ou avec beaucoup de vues mises de côté */
async function alerts(VA,CR){if(!VA.length)return[];const D=[0,1,2,3].map(i=>new Date(Date.now()-i*L.DAY).toISOString().slice(0,10).replace(/-/g,'')),ids=VA.map(x=>x.id);
  const r=await L.pipe([...D.map(k=>['HMGET','bf:vpday:'+k,...ids]),['HMGET','bf:vxday:'+D[0],...ids],...ids.map(id=>['HLEN','bf:vcm:'+id])]),out=[];
  VA.forEach((x,j)=>{const d=D.map((k,i)=>+((r[i]||[])[j])||0),xd=+((r[4]||[])[j])||0,cm=+r[5+j]||0,S=x.st,p=S.p||0,px=S.px||0,act=(S.l||0)+cm+(S.s||0)+(S.o||0),why=[];
    const rec=d[0]+d[1],old=d[2]+d[3];if(rec>=200&&rec>=3*Math.max(20,old))why.push('rise');if(p>=300&&act/p<0.005)why.push('eng');if(px>=50&&px/(p+px)>=0.25)why.push('aside');
    if(why.length)out.push({id:x.id,sid:x.sid,name:(CR[x.sid]||{}).name||'',p,px,l:S.l||0,cm,s:S.s||0,o:S.o||0,d,xd,why,sc:rec+px+(why.length-1)*500})});
  const V=await Promise.all(out.map(a=>getVid(a.id)));out.forEach((a,i)=>{const v=V[i]||{};a.ttl=s(v.ttl||v.cap||'',80);a.poster=posterUrl(v)});
  return out.sort((a,b)=>b.sc-a.sc).slice(0,50)}
/* gains sur les vues : calculés tout seuls (au plus toutes les 6 heures) pour chaque vidéo en ligne du créateur ; vues déjà comptées une fois par téléphone et par 6 heures,
   plafonnées par vidéo et par calcul ; jamais pour une vidéo retirée ni un créateur banni */
async function earnViews(sid,C,force){if(!C.earn.on||!(+C.earn.rate>0)||(C.pool&&C.pool.on)||!isCr(sid))return;const c=await getCr(sid);if(!c||c.ban)return;
  if(!force&&!(await L.kv1('SET','bf:earnt:'+sid,'1','NX','EX','21600')))return;const I=await shIdx(sid),V=(await Promise.all(I.ids.map(getVid))).filter(v=>v&&v.st==='on'&&!v.mod);if(!V.length)return;
  const St=await stats(V.map(v=>v.id)),seen=await L.pipe(V.map(v=>['HGET','bf:vpq',v.id]));let n=0;
  /* seules les vues payées (« p » : regardées assez longtemps, une par personne et par jour, hors créateur et hors vues suspectes) rapportent ; bf:vpq garde le total déjà compté */
  for(let i=0;i<V.length;i++){const v=V[i],tot=+(St[v.id]||{}).p||0,last=+seen[i]||0,d=Math.max(0,Math.min(tot-last,Math.max(100,+C.earn.cap||20000)));if(tot>last)await L.kv1('HSET','bf:vpq',v.id,String(tot));n+=d}
  if(!(n>0))return;let amt=n*(+C.earn.rate)/1000;const MK='bf:vmon:'+sid+':'+today().slice(0,6),vmax=+C.earn.vmax||0;
  if(vmax>0){const got=+(await L.kv1('GET',MK))||0;amt=Math.max(0,Math.min(amt,vmax-got));if(!(amt>0))return}
  await L.pipe([['INCRBYFLOAT',MK,String(amt)],['EXPIRE',MK,String(40*86400)]]);const hd=Math.max(0,Math.round(+C.earn.hold||0));
  await E().credit(sid,amt,'views',n+' vue'+(n>1?'s':'')+' de vos vidéos'+(hd?' · bloqué '+hd+' jours pour vérification':''),null,hd)}
const giftsOn=C=>C.earn.on&&+C.earn.giftPct>0&&fpOk();
/* motifs de signalement d'une vidéo par les spectateurs */
const REP={faux:'Fausse information',choc:'Violent ou choquant',haine:'Haine ou harcèlement',sexe:'Contenu pour adultes',arnaque:'Arnaque',autre:'Autre'};
const FP=()=>require('./_fedapay.js');
/* paiement en ligne de la mise en avant : clé FedaPay dans Vercel et paiement en ligne allumé par le super administrateur (ou version d'essai avec clé de test) */
const fpOk=()=>{try{return FP().ready()&&(!!L.moneyNow().fpay.on||L.fpTry())}catch(e){return false}};
/* réglages du super administrateur : prix de la mise en avant, lancement gratuit */
async function cfg(){let c=null;try{c=JSON.parse(await L.kv1('GET','bf:vcfg')||'null')}catch(e){}c=isO(c)?c:{};const C=Object.assign({price:1000,free:true,freeMax:3},c);
  C.dur={...DURDEF,...(isO(c.dur)?c.dur:{})};
  /* créateurs : ouverts, vidéos par semaine, durée maximale (secondes), nombre de premières vidéos vérifiées ; signalements avant retrait automatique */
  C.cr={on:true,quota:3,dur:180,rev:3,...(isO(c.cr)?c.cr:{})};
  /* publication des vidéos : direct (tout passe tout de suite), new (premières vidéos des créateurs vérifiées), all (toutes les vidéos attendent l'accord du super administrateur) */
  C.pub=PUBS.includes(c.pub)?c.pub:'new';C.repMax=Math.max(1,Math.round(+c.repMax||3));
  /* lives en direct : éteints tant que le super administrateur ne les allume pas (Cloudflare Stream est payant) ; offres permises, créateurs, durée maximale (minutes), lives en même temps */
  C.live={on:false,plans:['essai','pro','business'],cr:true,max:60,maxOn:20,...(isO(c.live)?c.live:{})};if(!Array.isArray(C.live.plans))C.live.plans=[];
  /* gains des créateurs : éteints par défaut ; prix payé pour 1 000 vues, part des cadeaux reçus en live, minimum d'un versement, cadeaux proposés */
  C.earn={on:false,rate:0,giftPct:50,min:5000,cap:20000,...EDEF,...(isO(c.earn)?c.earn:{})};C.earn.gifts=Array.isArray(C.earn.gifts)&&C.earn.gifts.length?C.earn.gifts:GIFTS;C.long={on:false,plans:['pro','business'],max:60,...(isO(c.long)?c.long:{})};if(!Array.isArray(C.long.plans))C.long.plans=[];
  /* toutes les vidéos par Cloudflare Stream (qualité qui s'adapte au réseau) : éteint tant que le super administrateur ne l'allume pas (payant) */
  C.cfs={on:false,...(isO(c.cfs)?c.cfs:{})};C.sq={...SQDEF,...(isO(c.sq)?c.sq:{})};return DM().fix(CRE().fix(SX.fix(C,c),c),c)}
const durOf=(rec,C)=>Math.max(15,Math.min(DMAX,Math.round(rec.cr?+C.cr.dur||180:+C.dur[L.effPlan(rec)]||DURDEF.gratuit)));
/* Cloudflare Stream pour toutes les vidéos : allumé par le super administrateur et compte Cloudflare relié */
const cfsOf=C=>!!(C.cfs&&C.cfs.on&&cfOk());
/* durée permise en longue vidéo pour cette boutique (0 = pas de longue vidéo) */
const longOf=(rec,C)=>!rec.cr&&C.long.on&&cfOk()&&!L.isRO(rec)&&C.long.plans.includes(L.effPlan(rec))?Math.max(DMAX,Math.min(3600,Math.round(+C.long.max||60)*60)):0;
/* articles montrés dans la vidéo : [{p:article, t:seconde où il apparaît}] */
function itemsOf(x,max){let a=x;if(typeof a==='string'){try{a=JSON.parse(a)}catch(e){a=null}}if(!Array.isArray(a))return[];const seen=new Set(),out=[];
  for(const o of a){if(!isO(o))continue;const p=s(o.p,40);if(!/^[\w-]{1,40}$/.test(p)||seen.has(p))continue;seen.add(p);out.push({p,t:Math.max(0,Math.min(max||3600,Math.round((+o.t||0)*10)/10))});if(out.length>=20)break}
  return out.sort((a,b)=>a.t-b.t)}
/* réponse en vidéo (duo) : la vidéo répond à une autre vidéo en ligne du Marché */
async function reSet(v,q){if(!VID_RE.test(String(q.re||'')))return;const p=await getVid(q.re);if(p&&p.st==='on'&&!p.mod&&p.id!==v.id)v.re=p.id}
const pidsOf=v=>(Array.isArray(v.pids)&&v.pids.length?v.pids:[{p:v.pid,t:0}]).filter(x=>x&&x.p);
/* articles d'autres boutiques montrés par un créateur (commission) : {s: boutique, p: article} */
const affOf=v=>(Array.isArray(v.pids)?v.pids:[]).filter(x=>x&&x.s&&x.p);
/* début et fin gardés (coupe sans réencoder) : la lecture commence à a et s'arrête à b */
function trim(q,dur){const d=Math.max(0,+dur||0);let a=Math.max(0,Math.round((+q.ta||0)*10)/10),b=Math.round((+q.tb||0)*10)/10;if(!(b>a)||b>=d-.2)b=0;if(d&&a>=d-1)a=0;return{a,b}}
/* longue vidéo en cours de traitement chez Cloudflare : prête ? on demande alors la version MP4 lisible partout */
async function cfSync(v){if(!v.cf||v.st!=='proc'||!cfOk())return v;try{const g=await cfF('/'+v.cf);if(!g.ok||!g.j)return v;
  if(g.j.status&&g.j.status.state==='error'){v.st='err';await putVid(v);return v}if(!g.j.readyToStream)return v;if(+g.j.duration>0)v.dur=Math.round(+g.j.duration);const hl=String((g.j.playback&&g.j.playback.hls)||'');if(/^https:\/\/[\w.-]+\.(cloudflarestream\.com|videodelivery\.net)\/[0-9a-f]{32}\/manifest\/video\.m3u8$/.test(hl))v.hls=hl;
  const d=await cfF('/'+v.cf+'/downloads',{method:'POST'}),D=d.j&&d.j.default;if(D&&D.status==='ready'&&/^https:\/\/[\w.-]+\.(cloudflarestream\.com|videodelivery\.net)\//.test(String(D.url||''))){v.url=D.url;if(v.pv){v.st='rev';delete v.pv}else{v.st=v.hid?'off':'on';delete v.hid}await putVid(v);await L.kv1('DEL',FEED_C)}}catch(e){}return v}
async function allVids(){const a=await L.kv1('HGETALL','bf:vid')||[],out=[];for(let i=0;i<a.length;i+=2){try{const v=JSON.parse(a[i+1]);if(isO(v)&&v.id)out.push(v)}catch(e){}}return out}
async function getVid(id){if(!VID_RE.test(String(id||'')))return null;try{return JSON.parse(await L.kv1('HGET','bf:vid',id)||'null')}catch(e){return null}}
const putVid=v=>L.kv1('HSET','bf:vid',v.id,JSON.stringify(v));
async function spAll(){const a=await L.kv1('HGETALL','bf:vsp')||[],m={};for(let i=0;i<a.length;i+=2){try{m[a[i]]=JSON.parse(a[i+1])}catch(e){}}return m}
async function reqAll(){const a=await L.kv1('HGETALL','bf:vreq')||[],m={};for(let i=0;i<a.length;i+=2){try{m[a[i]]=JSON.parse(a[i+1])}catch(e){}}return m}
const spOn=sp=>!!sp&&+sp.until>Date.now();
/* statistiques : vues, clics « Voir l'article », ajouts au panier, commandes, montant commandé, partages, j'aime */
async function stats(ids){if(!ids.length)return{};const r=await L.pipe(ids.flatMap(id=>[['HGETALL','bf:vst:'+id],['SCARD','bf:vlk:'+id]])),m={};
  ids.forEach((id,j)=>{const a=r[2*j]||[],o={v:0,k:0,c:0,o:0,ca:0,s:0,p:0,px:0};for(let i=0;i<a.length;i+=2)o[a[i]]=+a[i+1]||0;o.l=+r[2*j+1]||0;m[id]=o});return m}
const posterUrl=v=>v.pu?v.pu:v.pv?'/api/video?a=poster&id='+v.id+'&v='+v.pv:'';
const IMG_RE=/^data:image\/(jpeg|webp|png);base64,([A-Za-z0-9+/=]+)$/;
/* ---------- Vercel Blob : jeton d'envoi direct depuis le téléphone, vérification, suppression ---------- */
function clientToken(pathname){const payload=Buffer.from(JSON.stringify({pathname,allowedContentTypes:TYPES,maximumSizeInBytes:MAXB,addRandomSuffix:false,allowOverwrite:false,validUntil:Date.now()+20*60000})).toString('base64');
  const key=L.crypto.createHmac('sha256',RW).update(payload).digest('hex');return'vercel_blob_client_'+STORE+'_'+Buffer.from(key+'.'+payload).toString('base64')}
const bHead=async url=>{const r=await fetch(BAPI+'/?'+new URLSearchParams({url}),{headers:{authorization:'Bearer '+RW,'x-api-version':BVER}});return r.ok?r.json():null};
const bDel=async urls=>{try{await fetch(BAPI+'/delete',{method:'POST',headers:{authorization:'Bearer '+RW,'x-api-version':BVER,'content-type':'application/json'},body:JSON.stringify({urls})})}catch(e){}};
const urlOk=u=>{try{const x=new URL(u);return x.protocol==='https:'&&x.hostname===STORE.toLowerCase()+'.public.blob.vercel-storage.com'}catch(e){return false}};
/* suppression d'un fichier, où qu'il soit rangé (R2 ou Vercel Blob) */
const rmUrl=async u=>{const k=MD.keyOfUrl(u);if(k)return MD.del(k);if(urlOk(u))return bDel([u])};
/* ---------- boutique du commerçant (code administrateur de la synchronisation) ---------- */
async function merchant(q){if(!q.k&&q.ses)return creator(q);const k=String(q.k||'');if(!/^[A-Z2-9]{20}$/.test(k))return null;const ko=await L.keyOf(k);if(!ko||ko.r!=='a')return null;
  const sid=await L.kv1('HGET','bf:nsmap',ko.ns),rec=sid&&await L.getShop(sid);if(!rec)return null;return{sid,rec}}
/* créateur connecté (session du compte client du Marché) : présenté comme une petite boutique sans articles */
async function creator(q){const e=await sesUser(q.ses);if(!e)return null;const c=await getCr(crIdOf(e));if(!c)return null;const C=await cfg();
  return{sid:c.id,cr:c,rec:{id:c.id,name:c.name,tel:c.tel||'',plan:'createur',status:c.ban||!C.cr.on?'blocked':'active',cr:1,_q:Math.max(1,Math.round(+C.cr.quota||3))}}}
async function shIdx(sid){try{const o=JSON.parse(await L.kv1('GET','bf:vsh:'+sid)||'null');if(isO(o))return{ids:Array.isArray(o.ids)?o.ids:[],ts:Array.isArray(o.ts)?o.ts:[]}}catch(e){}return{ids:[],ts:[]}}
const putIdx=(sid,o)=>L.kv1('SET','bf:vsh:'+sid,JSON.stringify({ids:o.ids.slice(-200),ts:o.ts.filter(t=>Date.now()-t<8*L.DAY).slice(-60)}));
const quotaOf=rec=>rec._q||QUOTA[L.effPlan(rec)]||QUOTA.gratuit;
async function mine(m){const I=await shIdx(m.sid),V=(await Promise.all(I.ids.map(getVid))).filter(Boolean);let np=0;for(const v of V)if(v.st==='proc'&&np++<4)await cfSync(v);const St=await stats(V.map(v=>v.id)),SP=await spAll(),RQ=await reqAll(),C=await cfg(),S=await L.settings();
  const wk=I.ts.filter(t=>Date.now()-t<7*L.DAY),qt=quotaOf(m.rec);
  const C0=await cfg(),sp=C0.sq.on?{space:spaceOf(m.rec,C0),spu:await MD.used(L,m.sid)}:{};
  return{blob:storeOk(),...sp,plan:m.rec.plan||'',ep:L.effPlan(m.rec),dmax:durOf(m.rec,C),lmax:longOf(m.rec,C),long:C.long.on&&cfOk()?C.long.plans:[],...(cfsOf(C)?{cfs:1}:{}),quota:qt,used:wk.length,next:wk.length>=qt?Math.min(...wk)+7*L.DAY:0,ro:L.isRO(m.rec),price:C.price,free:!!C.free,freeMax:C.freeMax,...(C.aff.on&&!m.cr?{aff:{pct:await CRE().pctOf(m.sid),max:+C.aff.max||20,share:+C.aff.share||0}}:{}),fdays:await CRE().freeOf(m.sid),...(fpOk()?{fpay:1}:{}),contact:S.contact||'',payUrl:S.payUrl||'',...(L.moneyNow().momo.on&&L.moneyNow().momo.num?{momo:L.moneyNow().momo}:{}),
    ...(liveOk(m.rec,m.cr,C)?{live:1,lmaxm:Math.round(+C.live.max||60)}:{}),
    ...(C.pub==='all'?{revAll:1}:{}),...(m.cr?{cr:pubCr(m.cr),crOn:!!C.cr.on,rev:C.pub==='new'?Math.max(0,(+C.cr.rev||0)-(m.cr.ok||0)):0}:{}),
    subs:+(await L.kv1('SCARD','bf:vsub:'+m.sid))||0,
    list:V.sort((a,b)=>b.t-a.t).map(v=>({id:v.id,cat:catOf(v.cat),...(v.fx?{fx:v.fx}:{}),...(v.nocm?{nocm:1}:{}),wa:v.wa||'',hid:v.hid?1:0,pid:v.pid,pids:pidsOf(v),ttl:v.ttl||'',a:v.a||0,b:v.b||0,lg:v.cf?1:0,cap:v.cap,t:v.t,st:v.st,mod:v.mod||'',url:v.url,poster:posterUrl(v),dur:v.dur||0,st2:St[v.id],sp:spOn(SP[v.id])?SP[v.id]:null,rq:RQ[v.id]&&RQ[v.id].st==='att'?RQ[v.id]:null}))}}
async function merch(a,q,req,res){const m=await merchant(q);if(!m)return L.err(res,403,'key');
  if(a==='mine')return L.ok(res,await mine(m));
  if(a==='affset'){if(req.method!=='POST')return L.err(res,405,'method');if(m.cr)return L.err(res,403,'shop');const C=await cfg();if(!C.aff.on)return L.err(res,403,'off');const p=await CRE().setPct(m.sid,q.pct,C);return L.ok(res,{...(await mine(m)),affp:p})}
  if(a==='cstats')return await SO().cstats(m,res);
  if(L.isRO(m.rec))return L.err(res,403,'ro');
  if(a==='tok'){if(!storeOk())return L.err(res,503,'blob');{const C=await cfg();if(C.sq.on&&(await MD.used(L,m.sid))+Math.max(0,+q.size||0)>spaceOf(m.rec,C))return L.err(res,507,'space')}const I=await shIdx(m.sid),wk=I.ts.filter(t=>Date.now()-t<7*L.DAY);
    if(wk.length>=quotaOf(m.rec))return L.err(res,429,'quota');if((await Promise.all(I.ids.map(getVid))).filter(v=>v&&v.st==='on').length>=MAXON)return L.err(res,429,'max');
    if(await L.limited('vtok:'+m.sid,30,86400))return L.err(res,429,'too_many');
    if(+q.dur>durOf(m.rec,await cfg())+2)return L.err(res,413,'long');
    const type=TYPES.includes(String(q.type))?String(q.type):'video/mp4',ext=type==='video/webm'?'webm':type==='video/quicktime'?'mov':'mp4',pathname='v/'+m.sid+'/'+L.rnd(10)+'.'+ext;
    await L.kv1('SET','bf:vpend:'+L.sha(pathname),m.sid,'EX','7200');
    if(MD.on()){await MD.cors(L);return L.ok(res,{r2:1,put:MD.presignPut(pathname,type),url:MD.urlOf(pathname),pathname,type,max:MAXB})}
    return L.ok(res,{token:clientToken(pathname),pathname,store:STORE,api:process.env.VIDEO_CLIENT_API||'https://vercel.com/api/blob',ver:BVER,type,max:MAXB})}
  if(a==='add'){if(req.method!=='POST')return L.err(res,405,'method');const url=String(q.url||''),pathname=String(q.pathname||'');
    const r2=!!MD.keyOfUrl(url);if(!/^v\/[\w-]{4,40}\/[0-9a-f]{20}\.(mp4|webm|mov)$/.test(pathname)||(r2?MD.keyOfUrl(url)!==pathname:(!urlOk(url)||new URL(url).pathname!=='/'+pathname)))return L.err(res,400,'url');
    if(await L.kv1('GET','bf:vpend:'+L.sha(pathname))!==m.sid)return L.err(res,403,'pending');
    const h=r2?await MD.head(pathname).then(x=>x&&{size:x.size,contentType:x.type}):await bHead(url);if(!h||!(+h.size>0))return L.err(res,404,'blob');
    /* l'envoi direct chez R2 ne borne pas la taille : on vérifie ici (taille maximale, place de la boutique) */
    if(+h.size>MAXB+MB){await rmUrl(url);return L.err(res,413,'big')}
    {const C=await cfg();if(C.sq.on&&(await MD.used(L,m.sid))+(+h.size)>spaceOf(m.rec,C)+MB){await rmUrl(url);return L.err(res,507,'space')}}
    const cat=catOf(q.cat),pid=m.cr?'':s(q.pid,40);if(!/^[\w-]{1,40}$/.test(pid)&&(needIt(cat)||pid))return L.err(res,400,'pid');
    const I=await shIdx(m.sid);if(I.ts.filter(t=>Date.now()-t<7*L.DAY).length>=quotaOf(m.rec)){await rmUrl(url);return L.err(res,429,'quota')}
    const C=await cfg(),dur=Math.max(0,Math.min(DMAX,Math.round(+q.dur||0))),id='v'+L.rnd(6),v={id,sid:m.sid,cat,pid,url,path:pathname,cap:s(q.cap,150),ttl:s(q.ttl,80),t:Date.now(),st:needRev(m,C)?'rev':'on',dur,wa:waOf(q.wa),size:+h.size,type:String(h.contentType||'').slice(0,40),...trim(q,dur)};await reSet(v,q);
    const it=m.cr?[]:itemsOf(q.items,dur||DMAX);v.pids=it.length?it:pid?[{p:pid,t:0}]:[];v.pid=v.pids.length?v.pids[0].p:'';if(((v.b||dur)-v.a)>durOf(m.rec,C)+3){await rmUrl(url);return L.err(res,413,'long')}
    const fx=SX.fxOf(q.fx,dur||DMAX);if(fx)v.fx=fx;const why=SO().checkText(C,v.ttl,v.cap,SX.fxText(fx));if(why){await rmUrl(url);return L.err(res,400,why)}
    if(v.st==='on'){const ai=await SO().checkImage(C,q.poster);if(ai){v.st='rev';v.aim=ai}}
    if(r2)v.r2=1;v.tr=1;await setPoster(v,q.poster);await putVid(v);await MD.addUsed(L,m.sid,v.size+(v.pvs||0),r2?'r2':'blob');I.ids.push(id);I.ts.push(v.t);await putIdx(m.sid,I);await L.kv1('DEL','bf:vpend:'+L.sha(pathname));await L.kv1('DEL',FEED_C);await SO().notifyNew(v,m.rec.name);return L.ok(res,await mine(m))}
  /* longue vidéo : adresse d'envoi unique chez Cloudflare Stream (envoi par morceaux, reprise possible), puis enregistrement */
  if(a==='ltok'){if(req.method!=='POST')return L.err(res,405,'method');const C=await cfg(),lm=longOf(m.rec,C)||(cfsOf(C)?durOf(m.rec,C):0);if(!lm)return L.err(res,403,'long_off');if(m.cr&&!C.cr.on)return L.err(res,403,'cr_off');
    const I=await shIdx(m.sid);if(I.ts.filter(t=>Date.now()-t<7*L.DAY).length>=quotaOf(m.rec))return L.err(res,429,'quota');
    if((await Promise.all(I.ids.map(getVid))).filter(v=>v&&(v.st==='on'||v.st==='proc')).length>=MAXON)return L.err(res,429,'max');
    if(await L.limited('vltok:'+m.sid,10,86400))return L.err(res,429,'too_many');const size=Math.round(+q.size||0);if(!(size>0)||size>4*1024**3)return L.err(res,400,'size');
    const b64=x=>Buffer.from(String(x)).toString('base64'),r=await fetch(CF_API+'?direct_user=true',{method:'POST',headers:{authorization:'Bearer '+CF_TOK,'Tus-Resumable':'1.0.0','Upload-Length':String(size),'Upload-Metadata':'maxDurationSeconds '+b64(lm)+',name '+b64(m.sid)}});
    const loc=r.headers.get('location')||'',uid=String(r.headers.get('stream-media-id')||(loc.match(/([0-9a-f]{32})(?:\?|$)/)||[])[1]||'');
    if(!r.ok||!/^https:\/\//.test(loc)||!UID_RE.test(uid))return L.err(res,502,'cf');await L.kv1('SET','bf:vpend:cf:'+uid,m.sid,'EX','86400');return L.ok(res,{loc,uid,max:lm})}
  if(a==='ladd'){if(req.method!=='POST')return L.err(res,405,'method');const C=await cfg();if(m.cr&&!cfsOf(C))return L.err(res,403,'long_off');const uid=String(q.uid||'');if(!UID_RE.test(uid))return L.err(res,400,'uid');
    if(await L.kv1('GET','bf:vpend:cf:'+uid)!==m.sid)return L.err(res,403,'pending');const lm=longOf(m.rec,C)||(cfsOf(C)?durOf(m.rec,C):0)||3600,cat=catOf(q.cat),pid=m.cr?'':s(q.pid,40);if(!/^[\w-]{1,40}$/.test(pid)&&(needIt(cat)||pid))return L.err(res,400,'pid');
    const I=await shIdx(m.sid),dur=Math.max(0,Math.min(lm,Math.round(+q.dur||0))),id='v'+L.rnd(6),v={id,sid:m.sid,cat,pid,cf:uid,url:'',wa:waOf(q.wa),cap:s(q.cap,150),ttl:s(q.ttl,80),t:Date.now(),st:'proc',dur,size:Math.round(+q.size||0),type:'cf',...trim(q,dur)};await reSet(v,q);
    const it=m.cr?[]:itemsOf(q.items,dur||lm);v.pids=it.length?it:pid?[{p:pid,t:0}]:[];v.pid=v.pids.length?v.pids[0].p:'';const fx=SX.fxOf(q.fx,dur||lm);if(fx)v.fx=fx;const why=SO().checkText(C,v.ttl,v.cap,SX.fxText(fx));if(why)return L.err(res,400,why);if(needRev(m,C))v.pv=1;if(await SO().checkImage(C,q.poster)){v.pv=1;v.aim=1}await setPoster(v,q.poster);
    await putVid(v);I.ids.push(id);I.ts.push(v.t);await putIdx(m.sid,I);await L.kv1('DEL','bf:vpend:cf:'+uid);await cfSync(v);return L.ok(res,await mine(m))}
  if(a==='vset'){if(req.method!=='POST')return L.err(res,405,'method');const v=await getVid(q.id);if(!v||v.sid!==m.sid)return L.err(res,404,'vid');const op=String(q.op||'');
    if(op==='hide'){if(v.st==='proc'||v.st==='rev')v.hid=1;else v.st='off'}else if(op==='show'){if(v.mod)return L.err(res,403,'mod');if(v.st==='proc'||v.st==='rev')delete v.hid;else if(v.st!=='err')v.st='on'}
    else if(op==='meta'){const C=await cfg(),why=SO().checkText(C,q.ttl,q.cap,SX.fxText(SX.fxOf(q.fx,v.dur||3600)));if(why)return L.err(res,400,why);if(q.fx!==undefined){const fx=SX.fxOf(q.fx,v.dur||3600);if(fx)v.fx=fx;else delete v.fx}if(q.cap!=null)v.cap=s(q.cap,150);if(q.ttl!=null)v.ttl=s(q.ttl,80);if(q.cat!=null)v.cat=catOf(q.cat);if(q.wa!=null)v.wa=waOf(q.wa);if(q.items!=null&&!m.cr){const it=itemsOf(q.items,v.dur||3600);if(!it.length&&needIt(catOf(v.cat)))return L.err(res,400,'pid');v.pids=it;v.pid=it.length?it[0].p:''}}else if(op==='cap'){v.cap=s(q.cap,150)}else if(op==='pid'){if(m.cr)return L.err(res,400,'pid');const p=s(q.pid,40);if(!/^[\w-]{1,40}$/.test(p))return L.err(res,400,'pid');v.pid=p}
    else if(op==='del'){await delVid(v);await L.kv1('DEL',FEED_C);return L.ok(res,await mine(m))}else return L.err(res,400,'op');
    await putVid(v);await L.kv1('DEL',FEED_C);return L.ok(res,await mine(m))}
  /* mise en avant : gratuite pendant le lancement (une à la fois), sinon demande validée par le super administrateur après paiement */
  if(a==='boost'){if(req.method!=='POST')return L.err(res,405,'method');const v=await getVid(q.id);if(!v||v.sid!==m.sid||v.st!=='on'||v.mod)return L.err(res,404,'vid');const C=await cfg(),SP=await spAll();
    if(spOn(SP[v.id]))return L.err(res,409,'already');const days=Math.max(1,Math.min(30,Math.round(+q.days||1)));
    if(C.free){const I=await shIdx(m.sid);if(I.ids.some(x=>spOn(SP[x])))return L.err(res,409,'one');const d=Math.min(days,C.freeMax||3);
      await L.kv1('HSET','bf:vsp',v.id,JSON.stringify({until:Date.now()+d*L.DAY,days:d,t:Date.now(),free:1,by:'lancement'}));await L.kv1('HDEL','bf:vreq',v.id);await L.kv1('DEL',FEED_C);return L.ok(res,{...(await mine(m)),done:d})}
    /* mise en avant offerte par le parrainage (une boutique invitée ouverte sur le Marché) : prise avant toute demande de paiement */
    try{const fd=await CRE().useFree(m.sid,days);if(fd){await L.kv1('HSET','bf:vsp',v.id,JSON.stringify({until:Date.now()+fd*L.DAY,days:fd,t:Date.now(),free:1,by:'palier'}));await L.kv1('HDEL','bf:vreq',v.id);await L.kv1('DEL',FEED_C);return L.ok(res,{...(await mine(m)),done:fd,gift:1})}}catch(e){}
    try{const RF=require('./_ref.js');if(await RF.useBoost(m.sid)){const d=Math.min(days,RF.BOOST_DAYS);
      await L.kv1('HSET','bf:vsp',v.id,JSON.stringify({until:Date.now()+d*L.DAY,days:d,t:Date.now(),free:1,by:'parrainage'}));await L.kv1('HDEL','bf:vreq',v.id);await L.kv1('DEL',FEED_C);return L.ok(res,{...(await mine(m)),done:d,gift:1})}}catch(e){}
    await L.kv1('HSET','bf:vreq',v.id,JSON.stringify({sid:m.sid,shop:s(m.rec.name,80),tel:s(m.rec.tel,30),days,price:days*C.price,t:Date.now(),st:'att'}));return L.ok(res,{...(await mine(m)),asked:1})}
  /* mise en avant payée en ligne (Mobile Money ou carte, par FedaPay) : elle démarre seule dès que FedaPay confirme le paiement */
  if(a==='fpboost'){if(req.method!=='POST')return L.err(res,405,'method');if(!fpOk())return L.err(res,403,'off');const v=await getVid(q.id);if(!v||v.sid!==m.sid||v.st!=='on'||v.mod)return L.err(res,404,'vid');
    const C=await cfg();if(C.free)return L.err(res,409,'free');const days=[1,3,7,14,30].includes(+q.days)?+q.days:0;if(!days)return L.err(res,400,'days');
    if(await L.limited('fpvb:'+m.sid,20,86400))return L.err(res,429,'too_many');
    const host=String(req.headers['x-forwarded-host']||req.headers.host||'').split(',')[0].trim();if(!/^[\w.-]+(:\d+)?$/.test(host))return L.err(res,400,'host');
    const proto=/^localhost(:\d+)?$/.test(host)?'http':'https';
    try{const j=await FP().startBoost(m.rec,v.id,days,Math.round(days*C.price),proto+'://'+host);return L.ok(res,{url:j.url,amt:j.amt})}catch(e){return L.err(res,e.code==='amount'?400:502,e.code==='amount'?'amount':'fedapay')}}
  if(a==='fpbcheck'){const tx=await L.kv1('GET','bf:fpvb:'+m.sid),st=tx?await FP().settle(tx).catch(()=>'wait'):'none';return L.ok(res,{...(await mine(m)),st})}
  if(a==='unboost'){if(req.method!=='POST')return L.err(res,405,'method');const v=await getVid(q.id);if(!v||v.sid!==m.sid)return L.err(res,404,'vid');await L.kv1('HDEL','bf:vreq',v.id);return L.ok(res,await mine(m))}
  if(a==='lstart'||a==='lbeat'||a==='lend'||a==='lpin'||a==='lsay')return liveOwner(a,q,m,req,res);
  return L.err(res,400,'action')}
async function delVid(v){await L.pipe([['HDEL','bf:vid',v.id],['HDEL','bf:vidp',v.id],['HDEL','bf:vsp',v.id],['HDEL','bf:vreq',v.id],['DEL','bf:vst:'+v.id],['DEL','bf:vlk:'+v.id],['DEL','bf:vcm:'+v.id],['DEL','bf:vcmi:'+v.id],['DEL','bf:vsrc:'+v.id]]);
  const I=await shIdx(v.sid);I.ids=I.ids.filter(x=>x!==v.id);await putIdx(v.sid,I);if(v.url)await rmUrl(v.url);if(v.pu)await rmUrl(v.pu);if(v.tr)await MD.addUsed(L,v.sid,-((v.size||0)+(v.pvs||0)),v.r2?'r2':'blob');if(v.cf&&cfOk())await cfF('/'+v.cf,{method:'DELETE'}).catch(()=>{})}
/* miniature : chez R2 si relié (servie directement, sans passer par le serveur ni la base), sinon dans la base comme avant */
async function setPoster(v,pd){pd=String(pd||'');if(!(IMG_RE.test(pd)&&pd.length<200000))return;v.pv=L.sha(pd).slice(0,10);
  if(MD.on()){try{v.pu=await MD.putData('p/'+v.sid+'/'+v.id+'-'+v.pv,pd);v.pvs=Math.round(pd.length*.75);return}catch(e){console.error('poster r2',e&&e.message)}}
  await L.kv1('HSET','bf:vidp',v.id,pd)}
/* ---------- fil « Découvrir » : vidéos sponsorisées intercalées, puis les plus fraîches et les plus appréciées ---------- */
const FEED_C='bf:vfeed1';
async function base(){const raw=await L.kv1('GET',FEED_C);if(raw){try{return JSON.parse(raw)}catch(e){}}
  const F=await require('./market.js').buildAll(),SH={},IT={},CRS={};F.shops.forEach(x=>SH[x.id]=x);F.items.forEach(i=>IT[i.s+'|'+i.id]=i);
  /* créateurs (non bannis) : montrés comme une « boutique » sans articles, avec leur page de vidéos */
  const CR=await crAll();for(const id in CR){const c=CR[id];if(c.ban)continue;SH[id]={id,name:c.name||'Créateur',logo:'',cur:'XOF',city:'',cr:1};CRS[id]={name:c.name||'',bio:c.bio||''}}
  const A=await allVids();let np=0;for(const v of A)if(v.st==='proc'&&Date.now()-v.t<3*L.DAY&&np++<3)await cfSync(v);
  const its=v=>pidsOf(v).map(x=>{const i=IT[(x.s||v.sid)+'|'+x.p];return i?{id:i.id,name:i.name,price:i.price,old:i.old||0,img:i.img,avail:i.avail,unit:i.unit,t:x.t,...(x.s&&SH[x.s]?{s:x.s,sn:SH[x.s].name,cur:SH[x.s].cur}:{})}:null}).filter(Boolean);
  const V=A.filter(v=>v.st==='on'&&v.url&&!v.mod&&SH[v.sid]&&(its(v).length||!pidsOf(v).length)).sort((a,b)=>b.t-a.t).slice(0,300),St=await stats(V.map(v=>v.id)),SP=await spAll();
  /* comptes vérifiés par l'équipe : badge ✔ ; sans article, le bouton WhatsApp n'est gardé que pour eux (arnaque au faux vendeur) */
  const VF=await require('./_esc.js').vfMap(V.map(v=>v.sid)).catch(()=>({}));
  const list=V.map(v=>{const sh=SH[v.sid],I=its(v),st=St[v.id];return{id:v.id,cat:catOf(v.cat),url:v.url,...(v.hls?{hls:v.hls}:{}),poster:posterUrl(v),cap:v.cap,ttl:v.ttl||'',t:v.t,dur:v.dur||0,a:v.a||0,b:v.b||0,sp:spOn(SP[v.id])?1:0,
    shop:{id:sh.id,name:sh.name,logo:sh.logo,cur:sh.cur,city:sh.city,...(sh.cr?{cr:1}:{}),...(VF[sh.id]?{vf:VF[sh.id]}:{})},...(v.wa&&(VF[v.sid]||I.length)?{wa:v.wa}:{}),item:I[0]||null,items:I.length>1?I:undefined,l:st.l,v:st.v,
    ...(v.fx?{fx:v.fx}:{}),...(v.nocm?{nocm:1}:{}),...(v.re?{re:v.re}:{}),m:Math.max(0,st.m||0),tags:SX.tagsOf(v.ttl,v.cap),
    /* vidéos regardées jusqu'au bout et commentées : signe qu'elles plaisent */
    sc:(st.l*3+st.c*5+st.o*12+st.s*4+st.k*2+Math.max(0,st.m||0)*3+(st.wf||0)*2)/(st.v+25)+(st.wn>=5?(st.wt/st.wn-50)/100:0)}});
  /* abonnés de chaque chaîne */
  const FN=await SO().subCount(list.map(x=>x.shop.id));list.forEach(x=>x.shop.fn=FN[x.shop.id]||0);
  {const NR={},BY={};list.forEach(x=>{BY[x.id]=x;if(x.re)NR[x.re]=(NR[x.re]||0)+1});list.forEach(x=>{if(NR[x.id])x.nre=NR[x.id];if(x.re&&BY[x.re])x.ren=BY[x.re].shop.name;else delete x.re})}
  const B={t:Date.now(),list,crs:CRS};try{await L.kv1('SET',FEED_C,JSON.stringify(B),'EX','60')}catch(e){}return B}
/* fil « Pour vous » : selon ce que la vidéo fait (j'aime, partages, achats, regardée jusqu'au bout), sa fraîcheur, et les goûts de ce téléphone ;
   onglets : abonnements (chaînes suivies), tendances (vues des 3 derniers jours), genres ; recherche par mot ou mot-dièse */
async function feed(q,res){const B=await base(),fol=new Set(String(q.fol||'').split(',').filter(x=>/^[\w-]{4,40}$/.test(x))),seen=new Set(String(q.seen||'').split(',').filter(x=>VID_RE.test(x)));
  const tab=['sub','tr'].includes(String(q.tab||''))?String(q.tab):'',qs=s(q.q,80),tag=SX.norm(String(q.tag||'').replace(/^#/,'')).replace(/\s/g,'').slice(0,30);
  const T=await SO().tasteOf(q.d).catch(()=>null),TR=tab==='tr'||qs||tag?(await SO().trendOf(B.list.map(v=>v.id))):{};
  const one=String(q.id||''),now=Date.now(),cat=CATS.includes(String(q.cat||''))?String(q.cat):'',
    rk=v=>v.sc*2+Math.exp(-(now-v.t)/(4*L.DAY))*1.5+(fol.has(v.shop.id)?.8:0)+(seen.has(v.id)?-2:0)+(!v.item||v.item.avail>0?0:-3)+SO().tasteScore(T,v)+Math.random()*.6;
  const own=/^[\w-]{4,40}$/.test(String(q.own||''))?String(q.own):'';
  let pool=B.list.filter(v=>(!cat||v.cat===cat)&&(!own||v.shop.id===own)&&(tab!=='sub'||fol.has(v.shop.id)));
  {const rid=VID_RE.test(String(q.re||''))?String(q.re):'',mu=/^[a-z]{2,12}$/.test(String(q.mu||''))?String(q.mu):'',ids=String(q.ids||'').split(',').filter(x=>VID_RE.test(x)).slice(0,100);
    if(rid||mu||ids.length||q.ids){const L0=ids.length?ids.map(id=>B.list.find(v=>v.id===id)).filter(Boolean):pool.filter(v=>rid?v.re===rid||v.id===rid:v.fx&&v.fx.mu&&v.fx.mu.k===mu).sort((a,b)=>(a.id===rid?-1:b.id===rid?1:0)||b.t-a.t);return L.ok(res,{t:B.t,list:L0.slice(0,80).map(({sc,...v})=>v)})}}
  if(qs||tag){pool=pool.filter(v=>SO().match(v,qs,tag)).map(v=>[(TR[v.id]||0)+v.sc*20+Math.exp(-(now-v.t)/(7*L.DAY))*5,v]).sort((a,b)=>b[0]-a[0]).map(x=>x[1]).slice(0,60);
    return L.ok(res,{t:B.t,list:pool.map(({sc,...v})=>v)})}
  /* abonnements : les plus récentes d'abord ; tendances : les plus vues ces 3 derniers jours */
  if(tab==='sub'||tab==='tr'){const key=tab==='sub'?v=>v.t:v=>(TR[v.id]||0)*3+v.sc*10+(seen.has(v.id)?-1:0);let L0=pool.slice().sort((a,b)=>key(b)-key(a));if(tab==='tr')L0=L0.filter(v=>(TR[v.id]||0)>0||v.sc>0).concat(L0.filter(v=>!((TR[v.id]||0)>0||v.sc>0)));
    if(one&&VID_RE.test(one)){const i=L0.findIndex(v=>v.id===one);const v=i>=0?L0.splice(i,1)[0]:B.list.find(x=>x.id===one);if(v)L0.unshift(v)}
    return L.ok(res,{t:B.t,list:L0.slice(0,80).map(({sc,...v})=>v)})}
  const sp=pool.filter(v=>v.sp).map(v=>[rk(v)+Math.random()*2,v]).sort((a,b)=>b[0]-a[0]).map(x=>x[1]),rest=pool.filter(v=>!v.sp).map(v=>[rk(v),v]).sort((a,b)=>b[0]-a[0]).map(x=>x[1]),out=[];
  /* une vidéo sponsorisée en premier, puis une toutes les 4 vidéos ; une même boutique n'apparaît pas deux fois de suite */
  let a=0,b=0;while(out.length<60&&(a<sp.length||b<rest.length)){const wantSp=out.length%4===0&&a<sp.length;let pick=null;
    if(wantSp)pick=sp[a++];else if(b<rest.length){let j=b;const last=out[out.length-1];while(j<rest.length&&last&&rest[j].shop.id===last.shop.id&&j<b+4)j++;if(j>=rest.length)j=b;pick=rest.splice(j,1)[0]}else pick=sp[a++];if(pick)out.push(pick)}
  if(one&&VID_RE.test(one)){const i=out.findIndex(v=>v.id===one);let v=i>=0?out.splice(i,1)[0]:B.list.find(x=>x.id===one);if(v)out.unshift(v)}
  return L.ok(res,{t:B.t,list:out.map(({sc,...v})=>v),...(own&&B.crs&&B.crs[own]?{cr:{id:own,...B.crs[own]}}:{}),...(own?{fn:+(await L.kv1('SCARD','bf:vsub:'+own))||0}:{})})}
/* tendances : mots-dièse les plus regardés et vidéos qui montent */
async function trend(q,res){const B=await base(),{tags,T}=await SO().trends(B);
  const top=B.list.filter(v=>(T[v.id]||0)>0).sort((a,b)=>(T[b.id]||0)-(T[a.id]||0)).slice(0,12).map(({sc,...v})=>({...v,tr:Math.round(T[v.id]||0)}));
  const ch={};for(const v of B.list){const k=v.shop.id;if(!ch[k])ch[k]={id:k,name:v.shop.name,logo:v.shop.logo||'',cr:v.shop.cr?1:0,fn:v.shop.fn||0,n:0};ch[k].n++}
  return L.ok(res,{tags,top,chans:Object.values(ch).sort((a,b)=>b.fn-a.fn||b.n-a.n).slice(0,10)})}
/* signalement par un spectateur : une fois par téléphone ; au-delà du seuil réglé par le super administrateur, la vidéo est retirée en attendant sa vérification */
async function rep(q,req,res){if(req.method!=='POST')return L.err(res,405,'method');const ip=IP(req);if(await L.limited('vrep:'+ip,20,3600))return L.err(res,429,'too_many');
  const v=await getVid(q.id),d=DID_RE.test(String(q.d||''))?String(q.d):L.sha(ip).slice(0,20),why=String(q.why||'');if(!v)return L.err(res,404,'vid');if(!REP[why])return L.err(res,400,'why');
  if(!+(await L.kv1('SADD','bf:vrp:'+v.id,d)))return L.ok(res,{ok:1,dup:1});
  let r=null;try{r=JSON.parse(await L.kv1('HGET','bf:vrps',v.id)||'null')}catch(e){}r=isO(r)?r:{n:0,w:{}};r.n=(+r.n||0)+1;r.w=isO(r.w)?r.w:{};r.w[why]=(+r.w[why]||0)+1;r.t=Date.now();
  const note=s(q.note,140);if(note){r.notes=[...(Array.isArray(r.notes)?r.notes:[]),note].slice(-5)}await L.kv1('HSET','bf:vrps',v.id,JSON.stringify(r));
  const C=await cfg();if(v.st==='on'&&!v.mod&&r.n-(+v.rok||0)>=C.repMax){v.st='off';v.mod='Signalée par les spectateurs : en attente de vérification';v.rph=1;await putVid(v);await L.kv1('DEL',FEED_C)}
  return L.ok(res,{ok:1})}
async function repAll(){const a=await L.kv1('HGETALL','bf:vrps')||[],m={};for(let i=0;i<a.length;i+=2){try{m[a[i]]=JSON.parse(a[i+1])}catch(e){}}return m}
/* page « Créer » du Marché : le compte client devient créateur (nom affiché, présentation, WhatsApp facultatif) */
async function crAct(a,q,req,res){const e=await sesUser(q.ses);if(!e)return L.err(res,401,'session');const C=await cfg(),id=crIdOf(e);let c=await getCr(id);if(c)crDev(c.id,q.d);
  /* numéro Mobile Money à vérifier avant d'être payé : l'équipe envoie 100 FCFA avec un code à 4 chiffres dans le message, le créateur saisit le code ;
     un numéro ne sert qu'à un seul compte créateur (bf:crnum) */
  if(a==='pvnum'||a==='pvcode'){if(!c)return L.err(res,403,'key');if(req.method!=='POST')return L.err(res,405,'method');if(c.ban)return L.err(res,403,'ban');if(await L.limited('pv:'+c.id,12,86400))return L.err(res,429,'too_many');
    if(a==='pvnum'){const num=String(q.num||'').replace(/\D/g,'').replace(/^00/,''),holder=s(q.holder,60);if(num.length<8||num.length>15)return L.err(res,400,'num');if(holder.length<3)return L.err(res,400,'holder');
      if(await require('./_trust.js').blHit([num]))return L.err(res,403,'bl');const other=await L.kv1('HGET','bf:crnum',num);if(other&&other!==c.id)return L.err(res,409,'dup');
      const code=String(1000+require('crypto').randomInt(9000));c.pv={num,op:s(q.op,20),holder,st:'att',cv:code,t:Date.now()};await putCr(c);return L.ok(res,{pv:pvPub(c.pv)})}
    if(!c.pv||c.pv.st!=='att')return L.err(res,400,'pv');if(await L.limited('pvf:'+c.id,6,86400))return L.err(res,429,'too_many');if(!L.same(String(q.code||'').replace(/\D/g,''),String(c.pv.cv)))return L.err(res,400,'code');
    if(!(await L.kv1('HSETNX','bf:crnum',c.pv.num,c.id))&&await L.kv1('HGET','bf:crnum',c.pv.num)!==c.id)return L.err(res,409,'dup');
    c.pv={...c.pv,st:'ok',ok:Date.now()};delete c.pv.cv;await putCr(c);return L.ok(res,{pv:pvPub(c.pv)})}
  /* « Mes gains » : solde, historique, versements ; les vues sont comptées à l'ouverture */
  if(a==='earn'||a==='payask'){if(!c)return L.err(res,403,'key');if(!C.earn.on)return L.ok(res,{on:0});await earnViews(c.id,C).catch(()=>{});await CRE().settle().catch(()=>{});
    if(a==='payask'){if(req.method!=='POST')return L.err(res,405,'method');if(c.ban)return L.err(res,403,'ban');if(await L.limited('pay:'+c.id,10,86400))return L.err(res,429,'too_many');
      /* vol de compte : pas de versement dans les 3 jours qui suivent un changement de code secret ; un numéro différent de celui du compte est signalé à l'équipe */
      const rst=+(await L.kv1('GET','bf:mkrsto:'+L.sha(e)))||0;if(await require('./_trust.js').blHit([q.num,/^tel:/.test(e)?e.slice(4):'']))return L.err(res,403,'bl');if(rst&&Date.now()-rst<3*L.DAY)return L.err(res,403,'hold');
      /* compte vérifié pour être payé : le versement part seulement sur le numéro Mobile Money vérifié, au nom de son titulaire */
      let pq=q;if(C.earn.ver!==false){if(!c.pv||c.pv.st!=='ok')return L.err(res,403,'ver');pq={...q,num:c.pv.num,op:c.pv.op||q.op,holder:c.pv.holder}}
      const r=await E().ask(c.id,c.name,{...pq,own:C.earn.ver!==false?c.pv.num:/^tel:/.test(e)?e.slice(4):String(c.wa||'')},Math.max(100,+C.earn.min||5000));if(r.err)return L.err(res,400,r.err)}
    const P=(await E().all()).filter(p=>p.sid===c.id).slice(0,20);
    return L.ok(res,{on:1,ver:C.earn.ver!==false?1:0,pv:pvPub(c.pv),hold:Math.max(0,Math.round(+C.earn.hold||0)),sec:+C.earn.sec||5,rate:+C.earn.rate||0,giftPct:+C.earn.giftPct||0,gifts:giftsOn(C)?1:0,min:Math.max(100,+C.earn.min||5000),bal:await E().bal(c.id),hist:await E().history(c.id),pays:P.map(({sid,...p})=>p),num:c.tel||(c.wa?'+'+c.wa:''),...(C.aff.on?{aff:{share:+C.aff.share||0,...(await CRE().mine(c.id))}}:{}),...(C.pool.on?{pool:{subs:+C.pool.subs||0,vids:+C.pool.vids||0}}:{})})}
  if(a==='affitems'){if(!c)return L.err(res,403,'key');if(!C.aff.on)return L.ok(res,{on:0,list:[]});return L.ok(res,{on:1,share:+C.aff.share||0,list:await CRE().items(q.q,C)})}
  if(a==='vaff'){if(req.method!=='POST')return L.err(res,405,'method');if(!c||c.ban)return L.err(res,403,'key');if(!C.aff.on)return L.err(res,403,'off');const v=await getVid(q.id);if(!v||v.sid!==c.id)return L.err(res,404,'vid');
    let w=q.items;if(typeof w==='string'){try{w=JSON.parse(w)}catch(x){w=null}}w=(Array.isArray(w)?w:[]).filter(isO).slice(0,3);const F=await require('./market.js').buildAll(),IT={};(F.items||[]).forEach(i=>IT[i.s+'|'+i.id]=i);const out=[];
    for(const o of w){const sid=s(o.s,40),p=s(o.p,40);if(!/^[\w-]{1,40}$/.test(sid)||!/^[\w-]{1,40}$/.test(p)||!IT[sid+'|'+p]||out.some(x=>x.s===sid&&x.p===p))continue;if(!(await CRE().pctOf(sid)>0))return L.err(res,400,'aff');out.push({s:sid,p,t:0})}
    v.pids=out;delete v.pid;await putVid(v);await L.kv1('DEL',FEED_C);return L.ok(res,{ok:1,n:out.length})}
  if(a==='crme')return L.ok(res,{on:!!C.cr.on,earn:C.earn.on?1:0,aff:C.aff.on?1:0,memb:C.memb.on&&fpOk()?1:0,...(c?{pal:(await CRE().palOf([c.id]))[c.id]||0,free:await CRE().freeOf(c.id)}:{}),cr:c?pubCr(c):null,quota:Math.max(1,Math.round(+C.cr.quota||3)),dur:Math.round(+C.cr.dur||180),rev:Math.max(0,+C.cr.rev||0),reps:REP});
  if(req.method!=='POST')return L.err(res,405,'method');if(c&&c.ban)return L.err(res,403,'ban');
  const name=s(q.name,40);if(name.length<2)return L.err(res,400,'name');if(!c&&!C.cr.on)return L.err(res,403,'off');if(await L.limited('crj:'+id,20,86400))return L.err(res,429,'too_many');
  {const why=SO().checkText(C,name,q.bio);if(why)return L.err(res,400,why)}c=c||{id,e,t:Date.now(),ok:0};c.name=name;c.bio=s(q.bio,150);c.wa=waOf(q.wa);if(/^tel:/.test(e))c.tel='+'+e.slice(4);await putCr(c);await L.kv1('DEL',FEED_C);return L.ok(res,{on:!!C.cr.on,cr:pubCr(c)})}
/* événements de lecture : la vidéo est gardée une minute en mémoire, et un téléphone déjà vu n'est pas réécrit (moins d'opérations de la base) */
const VMEM=new Map(),DFS=new Set();
async function vidMem(id){const c=VMEM.get(id);if(c&&Date.now()-c.t<60000)return c.v;const v=await getVid(id);if(VMEM.size>3000)VMEM.clear();if(v)VMEM.set(id,{v,t:Date.now()});return v}
async function ev(q,req,res){if(req.method!=='POST')return L.err(res,405,'method');const ip=IP(req);if(await L.limited('vev:'+ip,900,3600))return L.err(res,429,'too_many');
  const v=await vidMem(q.id),e=String(q.e||''),d=DID_RE.test(String(q.d||''))?String(q.d):L.sha(ip).slice(0,20);if(!v)return L.err(res,404,'vid');
  if(!['v','k','c','s','w','x','q'].includes(e))return L.err(res,400,'e');
  /* vue payée des créateurs : regardée assez longtemps (5 secondes ou la moitié de la vidéo), contrôlée par payView */
  if(e==='q'){await payView(v,q,ip,d).catch(x=>console.error('payView',x&&x.message));return L.ok(res,{ok:1})}
  /* début de la vue (pour vérifier le temps regardé) et première apparition du téléphone (téléphones neufs) */
  if(e==='v'&&DID_RE.test(String(q.d||''))){const P=[['SET','bf:vq0:'+v.id+':'+d,String(Date.now()),'NX','EX','1800']];if(!DFS.has(d)){P.push(['SET','bf:dfs:'+d,String(Date.now()),'NX','EX',String(90*86400)]);if(DFS.size>20000)DFS.clear();DFS.add(d)}await L.pipe(P).catch(()=>{})}
  /* une vue, un clic, un ajout ou un partage comptés une fois par téléphone toutes les 6 heures */
  const fresh=await L.kv1('SET','bf:vsee:'+L.sha(e+'|'+v.id+'|'+d),'1','NX','EX','21600');if(fresh&&!['w','x'].includes(e))await L.kv1('HINCRBY','bf:vst:'+v.id,e,1);await SO().evMore(v,e,q,d,!!fresh);return L.ok(res,{ok:1})}
async function like(q,req,res){if(req.method!=='POST')return L.err(res,405,'method');const ip=IP(req);if(await L.limited('vlk:'+ip,300,3600))return L.err(res,429,'too_many');
  const v=await getVid(q.id),d=String(q.d||'');if(!v||!DID_RE.test(d))return L.err(res,400,'like');const K='bf:vlk:'+v.id;
  const[ch,n]=await L.pipe([[q.on?'SADD':'SREM',K,d],['SCARD',K]]);if(+ch&&q.on)SO().taste(v,d,'l').catch(()=>{});return L.ok(res,{l:+n||0})}
async function poster(q,res){const id=String(q.id||'');if(!VID_RE.test(id))return L.err(res,400,'id');const d=await L.kv1('HGET','bf:vidp',id)||'',m=String(d).match(IMG_RE);if(!m)return L.err(res,404,'img');
  const buf=Buffer.from(m[2],'base64');res.statusCode=200;res.setHeader('Content-Type','image/'+m[1]);res.setHeader('Cache-Control','public, max-age=31536000, s-maxage=31536000, immutable');res.setHeader('Content-Length',buf.length);res.end(buf)}
/* commande passée après une vidéo : le commerçant voit ce que sa vidéo a fait vendre */
async function attrib(sid,order,vat){if(!isO(vat)||!order)return;try{await CRE().onOrder(sid,order,vat,getVid,pidsOf,await cfg())}catch(e){}const per={};for(const l of order.items||[]){const vid=String(vat[l.pid]||'');if(VID_RE.test(vid))per[vid]=(per[vid]||0)+Math.round(l.qty*l.price)}
  for(const[vid,amt]of Object.entries(per).slice(0,10)){const v=await getVid(vid);if(!v||v.sid!==sid)continue;await L.pipe([['HINCRBY','bf:vst:'+vid,'o',1],['HINCRBY','bf:vst:'+vid,'ca',amt]])}}
/* ---------- lives en direct : Cloudflare Stream en WebRTC (WHIP pour filmer depuis le navigateur, WHEP pour regarder, moins d'une seconde de décalage) ----------
   la diffusion ne coûte rien chez Cloudflare ; seules les minutes regardées sont payées (1 $ pour 1 000 minutes) ; rien n'est enregistré chez Cloudflare :
   le replay est gardé sur le téléphone de celui qui filme, s'il le souhaite */
const LI_API=()=>'https://api.cloudflare.com/client/v4/accounts/'+CF_ACC+'/stream/live_inputs',LID_RE=/^l[0-9a-f]{12}$/,CFS_RE=/^https:\/\/[\w.-]+\.cloudflarestream\.com\//;
async function getLive(id){if(!LID_RE.test(String(id||'')))return null;try{const l=JSON.parse(await L.kv1('HGET','bf:live',id)||'null');return isO(l)?l:null}catch(e){return null}}
const putLive=l=>L.kv1('HSET','bf:live',l.id,JSON.stringify(l));
/* un live est en cours tant que le téléphone qui filme donne des nouvelles (toutes les 20 secondes) */
const liveUp=l=>!!l&&l.st==='on'&&Date.now()-(+l.beat||+l.t)<75000;
function liveOk(rec,cr,C){if(!C.live.on||!cfOk()||L.isRO(rec))return false;if(cr)return!!C.live.cr&&!!C.cr.on&&(C.pub==='direct'||(+cr.ok||0)>=1||C.pub==='new'&&!(+C.cr.rev));return C.live.plans.includes(L.effPlan(rec))}
async function liveEnd(l,why){if(!l||l.st==='end')return l;l.st='end';l.end=Date.now();if(why)l.why=why;await putLive(l);await L.pipe([['HDEL','bf:liveon',l.id],['DEL','bf:livecur:'+l.sid]]);
  if(l.cf&&cfOk())await fetch(LI_API()+'/'+l.cf,{method:'DELETE',headers:{authorization:'Bearer '+CF_TOK}}).catch(()=>{});return l}
/* spectateurs : chaque téléphone se signale dans la minute en cours ; le nombre affiché est celui de la minute la plus remplie des deux dernières */
async function viewers(id){const mn=Math.floor(Date.now()/60000),[a,b]=await L.pipe([['SCARD','bf:lvw:'+id+':'+mn],['SCARD','bf:lvw:'+id+':'+(mn-1)]]);return Math.max(+a||0,+b||0)}
async function comments(id,since){const raw=await L.kv1('LRANGE','bf:lvc:'+id,'-40','-1')||[],out=[];for(const x of raw){try{const c=JSON.parse(x);if(+c.i>(+since||0))out.push(c)}catch(e){}}return out}
const BADW=/(^|[^\p{L}])(connard|connasse|salope|pute|putain|enculé|encule|fdp|niquer|nique ta|batard|bâtard|negro|nègre)(?=$|[^\p{L}])/iu;
/* lives : badge ✔ des comptes vérifiés ; sans article montré, le bouton WhatsApp n'est gardé que pour eux */
async function lvSafe(list){const VF=await require('./_esc.js').vfMap(list.map(x=>x.own&&x.own.id)).catch(()=>({}));list.forEach(x=>{if(VF[x.own.id])x.own.vf=VF[x.own.id];else if(!x.pin)delete x.wa});return list}
const pubLive=l=>({id:l.id,ttl:l.ttl||'',cat:catOf(l.cat),t:l.t,own:{id:l.sid,name:l.name||'',cr:isCr(l.sid)?1:0,city:l.city||''},...(l.wa?{wa:l.wa}:{}),pin:l.pin||null,...(liveUp(l)?{whep:l.whep}:{end:1})});
async function livesOn(){const a=await L.kv1('HGETALL','bf:liveon')||[],out=[];for(let i=0;i<a.length;i+=2){const l=await getLive(a[i]);if(!l){await L.kv1('HDEL','bf:liveon',a[i]);continue}if(!liveUp(l)){await liveEnd(l,'coupé');continue}out.push(l)}return out}
/* abonnés prévenus au début d'un live (Web Push) : bf:lfol:<boutique ou créateur> garde un abonnement par téléphone */
async function liveNotify(l){try{const PU=require('./_push.js'),a=await L.kv1('HGETALL','bf:lfol:'+l.sid)||[],subs=[];for(let i=1;i<a.length&&subs.length<300;i+=2){try{subs.push([a[i-1],JSON.parse(a[i])])}catch(e){}}
  const msg={kind:'cli',title:'🔴 '+(l.name||'Une boutique')+' est en direct',body:l.ttl||'Rejoignez le live sur Cauriva',url:'/marche?v=live&id='+l.id,tag:'live-'+l.sid,ttl:3600};
  await Promise.all(subs.map(async([k,sub])=>{let st=0;try{st=await PU.send1(sub,msg)}catch(e){}if(st===404||st===410)await L.kv1('HDEL','bf:lfol:'+l.sid,k)}))}catch(e){}}
/* celui qui filme : commencer, donner des nouvelles, montrer un article, répondre, terminer */
async function liveOwner(a,q,m,req,res){if(req.method!=='POST')return L.err(res,405,'method');const C=await cfg(),now=Date.now();
  if(a==='lstart'){if(!liveOk(m.rec,m.cr,C))return L.err(res,403,'live_off');if(await L.limited('lst:'+m.sid,12,86400))return L.err(res,429,'too_many');
    const cur=await getLive(await L.kv1('GET','bf:livecur:'+m.sid));if(cur)await liveEnd(cur,'relancé');
    if((await livesOn()).length>=Math.max(1,+C.live.maxOn||20))return L.err(res,429,'busy');
    const r=await fetch(LI_API(),{method:'POST',headers:{authorization:'Bearer '+CF_TOK,'content-type':'application/json'},body:JSON.stringify({meta:{name:'bf-'+m.sid},recording:{mode:'off'}})});
    let j=null;try{j=(await r.json()).result}catch(e){}const uid=String(j&&j.uid||''),whip=String(j&&j.webRTC&&j.webRTC.url||''),whep=String(j&&j.webRTCPlayback&&j.webRTCPlayback.url||'');
    if(!r.ok||!UID_RE.test(uid)||!CFS_RE.test(whip)||!CFS_RE.test(whep))return L.err(res,502,'cf');
    const l={id:'l'+L.rnd(6),sid:m.sid,name:s(m.rec.name,80),city:s(m.rec.city,60),cf:uid,whep,ttl:s(q.ttl,80),cat:catOf(q.cat),wa:waOf(q.wa)||(m.cr&&m.cr.wa)||'',t:now,beat:now,st:'on',max:Math.max(5,Math.min(240,Math.round(+C.live.max||60)))*60,pin:null,peak:0};
    await putLive(l);await L.pipe([['HSET','bf:liveon',l.id,m.sid],['SET','bf:livecur:'+m.sid,l.id,'EX','86400']]);await liveNotify(l);
    return L.ok(res,{id:l.id,whip,max:l.max})}
  const l=await getLive(q.id);if(!l||l.sid!==m.sid)return L.err(res,404,'live');
  if(a==='lend'){await liveEnd(l,'fin');return L.ok(res,{end:1,peak:l.peak||0,h:+(await L.kv1('GET','bf:lvh:'+l.id))||0})}
  if(l.st!=='on')return L.err(res,410,'ended');
  if(a==='lbeat'){if(now-l.t>l.max*1000){await liveEnd(l,'temps');return L.ok(res,{end:1,why:'temps'})}const n=await viewers(l.id);l.beat=now;if(n>(l.peak||0))l.peak=n;await putLive(l);
    return L.ok(res,{n,peak:l.peak,h:+(await L.kv1('GET','bf:lvh:'+l.id))||0,c:await comments(l.id,q.since),left:Math.max(0,Math.round(l.max-(now-l.t)/1000))})}
  /* article montré pendant le live (boutique seulement) : copié depuis la vitrine, pour l'afficher sans relire tout le Marché */
  if(a==='lpin'){if(m.cr)return L.err(res,400,'pin');const p=s(q.p,40);if(!p){l.pin=null}else{const F=await require('./market.js').buildAll(),i=F.items.find(x=>x.s===m.sid&&x.id===p);if(!i)return L.err(res,404,'item');
      l.pin={id:i.id,name:i.name,price:i.price,old:i.old||0,img:i.img||'',avail:i.avail,unit:i.unit||'',cur:(F.shops.find(x=>x.id===m.sid)||{}).cur||'XOF'}}await putLive(l);return L.ok(res,{pin:l.pin})}
  if(a==='lsay')return say(l,q,s(m.rec.name,40)||'Boutique',1,res);
  return L.err(res,400,'action')}
async function say(l,q,name,own,res){const x=s(q.txt,200);if(x.length<1)return L.err(res,400,'txt');if(BADW.test(x))return L.err(res,400,'mot');{const C=await cfg();if(C.am.on&&SX.bad(x,C,{link:!!own}))return L.err(res,400,'mot')}
  const i=await L.kv1('INCR','bf:lvcn:'+l.id),c={i,n:name,x,t:Date.now(),...(own?{o:1}:{})};await L.pipe([['RPUSH','bf:lvc:'+l.id,JSON.stringify(c)],['LTRIM','bf:lvc:'+l.id,'-200','-1'],['EXPIRE','bf:lvc:'+l.id,'172800']]);return L.ok(res,{c})}
/* spectateurs : liste des lives, regarder, commentaires, cœurs, signalement, être prévenu */
async function livePub(a,q,req,res){const ip=IP(req),d=DID_RE.test(String(q.d||''))?String(q.d):L.sha(ip).slice(0,20);
  if(a==='lives'){const C=await cfg();return L.ok(res,{list:await lvSafe((await livesOn()).map(pubLive)),...(giftsOn(C)?{gifts:C.earn.gifts}:{})})}
  if(a==='lfol'){if(req.method!=='POST')return L.err(res,405,'method');const own=String(q.own||'');if(!/^[\w-]{4,40}$/.test(own))return L.err(res,400,'own');if(await L.limited('lfol:'+ip,30,3600))return L.err(res,429,'too_many');
    const PU=require('./_push.js'),sub=PU.cleanSub(q.sub);if(!sub)return L.err(res,400,'sub');const k=L.sha(sub.endpoint).slice(0,24);
    if(q.on===0||q.on==='0'||q.on===false)await L.kv1('HDEL','bf:lfol:'+own,k);else await L.kv1('HSET','bf:lfol:'+own,k,JSON.stringify(sub));return L.ok(res,{ok:1})}
  const l=await getLive(q.id);if(!l)return L.err(res,404,'live');
  if(a==='lget'){const C=await cfg();return L.ok(res,{live:(await lvSafe([pubLive(l)]))[0],...(giftsOn(C)?{gifts:C.earn.gifts}:{}),h:+(await L.kv1('GET','bf:lvh:'+l.id))||0,n:liveUp(l)?await viewers(l.id):0})}
  if(!liveUp(l))return L.ok(res,{end:1});
  if(a==='lping'){if(await L.limited('lping:'+d,40,60))return L.err(res,429,'too_many');const K='bf:lvw:'+l.id+':'+Math.floor(Date.now()/60000);await L.pipe([['SADD',K,d],['EXPIRE',K,'180']]);
    return L.ok(res,{n:await viewers(l.id),h:+(await L.kv1('GET','bf:lvh:'+l.id))||0,c:await comments(l.id,q.since),pin:l.pin||null})}
  if(req.method!=='POST')return L.err(res,405,'method');
  /* cadeau payé avec FedaPay : seulement aux créateurs, pendant leur live */
  if(a==='lgift'){const C=await cfg();if(!giftsOn(C)||!isCr(l.sid))return L.err(res,403,'off');const g=C.earn.gifts.find(x=>x.k===String(q.g||''));if(!g)return L.err(res,400,'gift');
    if(await L.limited('lgift:'+ip,20,3600))return L.err(res,429,'too_many');const host=String(req.headers['x-forwarded-host']||req.headers.host||'').split(',')[0].trim();if(!/^[\w.-]+(:\d+)?$/.test(host))return L.err(res,400,'host');
    const e=await sesUser(q.ses);let from='';if(e){try{const u=JSON.parse(await L.kv1('GET','bf:mku:'+L.sha('mail:'+e))||'null');from=s(u&&u.name,40).split(/\s+/)[0]||''}catch(x){}}
    try{const j=await FP().startGift({sid:l.sid,lid:l.id,k:g.k,e:g.e,name:g.n,amt:Math.round(+g.p),to:l.name,from,pct:+C.earn.giftPct},(/^localhost(:\d+)?$/.test(host)?'http':'https')+'://'+host);return L.ok(res,{url:j.url})}
    catch(x){return L.err(res,x.code==='amount'?400:502,x.code==='amount'?'amount':'fedapay')}}
  if(a==='lheart'){if(await L.limited('lh:'+d,60,60))return L.ok(res,{});const n=Math.max(1,Math.min(10,Math.round(+q.n||1)));return L.ok(res,{h:await L.kv1('INCRBY','bf:lvh:'+l.id,String(n))})}
  if(a==='lsay'){const e=await sesUser(q.ses);if(!e)return L.err(res,401,'session');const h=L.sha('u:'+e).slice(0,16);if(await L.limited('lsay:'+h,8,60))return L.err(res,429,'too_many');
    let u=null;try{u=JSON.parse(await L.kv1('GET','bf:mku:'+L.sha('mail:'+e))||'null')}catch(x){}
    const own=isCr(l.sid)&&crIdOf(e)===l.sid,nm=own?l.name:s(u&&u.name,40).split(/\s+/)[0]||'Client';return say(l,q,nm,own?1:0,res)}
  if(a==='lrep'){if(!REP[String(q.why||'')])return L.err(res,400,'why');if(await L.limited('lrep:'+ip,10,3600))return L.err(res,429,'too_many');if(!+(await L.kv1('SADD','bf:lvrp:'+l.id,d)))return L.ok(res,{ok:1,dup:1});
    const n=await L.kv1('SCARD','bf:lvrp:'+l.id),C=await cfg();l.rp=n;l.rpw=[...new Set([...(l.rpw||[]),String(q.why)])];await putLive(l);
    /* trop de signalements : le live est coupé, le super administrateur le voit */
    if(n>=Math.max(3,(+C.repMax||3)*2))await liveEnd(l,'signalements');return L.ok(res,{ok:1})}
  return L.err(res,400,'action')}
/* ---------- super administrateur (session vérifiée par admin.js) ---------- */
/* ---------- Media Engine : tableau de bord (super administrateur) ---------- */
const GB=1024**3,BLOB_FREE={st:1*GB,tr:10*GB},KV_FREE=500000;
const dKey=t=>new Date(t).toISOString().slice(0,10).replace(/-/g,'');
async function mediaDash(){const C=await cfg(),V=(await allVids()).filter(v=>!v.cf),now=Date.now(),mo=new Date().toISOString().slice(0,7).replace('-','');
  const st={r2:0,blob:0,n:{r2:0,blob:0},pdb:0};for(const v of V){const w=v.r2?'r2':'blob';st[w]+=(+v.size||0)+(v.pu?+v.pvs||0:0);st.n[w]++}
  /* miniatures encore dans la base */
  const vp=await L.kv1('HLEN','bf:vidp').catch(()=>0);st.pdb=+vp||0;
  /* vues du mois, jour par jour : transfert estimé = vues × poids de la vidéo (au plus, une vue ne lit pas toujours tout) */
  const dom=new Date().getUTCDate(),days=[...Array(dom)].map((_,i)=>dKey(now-i*L.DAY)),R=await L.pipe(days.map(k=>['HGETALL','bf:vday:'+k])),SZ={},WH={};V.forEach(v=>{SZ[v.id]=+v.size||0;WH[v.id]=v.r2?'r2':'blob'});
  const tr={r2:0,blob:0},views={r2:0,blob:0};R.forEach(a=>{a=a||[];for(let i=0;i<a.length;i+=2){const id=a[i],n=+a[i+1]||0;if(!(id in SZ))continue;tr[WH[id]]+=n*SZ[id];views[WH[id]]+=n}});
  const kd=await L.pipe(days.map(k=>['GET','bf:kvn:'+k])),kvT=+kd[0]||0,kvM=kd.reduce((x,y)=>x+(+y||0),0),dim=new Date(new Date().getUTCFullYear(),new Date().getUTCMonth()+1,0).getDate(),kvP=Math.round(kvM/Math.max(1,dom-1+new Date().getUTCHours()/24)*dim);
  const tot=await L.kv1('HGETALL','bf:mtot')||[],TT={};for(let i=0;i<tot.length;i+=2)TT[tot[i]]=+tot[i+1]||0;const img=Math.max(0,TT.img||0);
  const r2GB=(st.r2+img)/GB,cost={r2:Math.max(0,r2GB-10)*0.0185,kv:kvP>KV_FREE?kvP/100000*0.2:0};
  const al=[],pc=(x,y)=>Math.round(x/y*100);
  if(st.blob>.8*BLOB_FREE.st)al.push('Vercel Blob : '+pc(st.blob,BLOB_FREE.st)+' % de l’espace gratuit (1 Go) utilisé. Au-delà, Vercel coupe les vidéos pendant 30 jours.');
  if(tr.blob>.8*BLOB_FREE.tr)al.push('Vercel Blob : environ '+pc(tr.blob,BLOB_FREE.tr)+' % de la lecture gratuite du mois (10 Go) utilisée.');
  if(kvP>.8*KV_FREE)al.push('Base Upstash : environ '+Math.round(kvP/1000)+' 000 opérations prévues ce mois, pour 500 000 gratuites. Passez-la en paiement à l’usage avec un plafond.');
  if(!MD.on()&&V.length)al.push('Cloudflare R2 n’est pas encore relié : les nouvelles vidéos vont encore chez Vercel Blob.');
  const cs=MD.on()?await MD.corsState(L):'';
  const MU=await L.kv1('HGETALL','bf:mused')||[],top=[];for(let i=0;i<MU.length;i+=2)top.push({sid:MU[i],b:+MU[i+1]||0});top.sort((x,y)=>y.b-x.b);
  const CR=await crAll();for(const t of top.slice(0,15)){if(isCr(t.sid)){const c=CR[t.sid];t.name=c?c.name||'Créateur':'Créateur';t.lim=spaceOf({cr:1},C)}else{const r=await L.getShop(t.sid);t.name=r?r.name||'':'';t.plan=r?L.effPlan(r):'';t.lim=r?spaceOf(r,C):0}}
  return{r2:MD.on(),cors:cs,pub:MD.on()?MD.pub():'',blob:blobOk(),st,img,tr,views,kv:{today:kvT,month:kvM,proj:kvP,free:KV_FREE},free:{blobSt:BLOB_FREE.st,blobTr:BLOB_FREE.tr},cost,alerts:al,top:top.slice(0,15),sq:C.sq,left:await migLeft()}}
/* fichiers encore hors de R2 : vidéos chez Vercel Blob, miniatures et photos dans la base */
async function migLeft(){const V=(await allVids()).filter(v=>!v.cf&&!v.r2&&!v.mige&&v.url&&urlOk(v.url));const p=+(await L.kv1('HLEN','bf:vidp').catch(()=>0))||0;const c=JSON.parse(await L.kv1('GET','bf:mmig')||'{}');return{vids:V.length,posters:p,shops:c.done?0:1}}
async function migrateOne(){
  /* 1. une vidéo chez Vercel Blob → R2 */
  const V=(await allVids()).filter(v=>!v.cf&&!v.r2&&!v.mige&&v.url&&urlOk(v.url));if(V.length){const v=V[0];try{const r=await fetch(v.url);if(!r.ok)throw new Error('get '+r.status);const buf=Buffer.from(await r.arrayBuffer());
    const key=v.path&&/^v\//.test(v.path)?v.path:'v/'+v.sid+'/'+L.rnd(10)+'.mp4',url=await MD.put(key,buf,v.type&&/^video\//.test(v.type)?v.type:'video/mp4');const old=v.url;const cur=await getVid(v.id);if(!cur)return{did:'vid',left:V.length-1};
    cur.url=url;cur.r2=1;cur.path=key;await putVid(cur);await bDel([old]);await L.kv1('DEL',FEED_C);return{did:'vid',id:v.id,left:V.length-1}}catch(e){console.error('mig vid',e&&e.message);const cur=await getVid(v.id);if(cur){cur.mige=1;await putVid(cur)}return{did:'err',id:v.id,err:String(e&&e.message||e).slice(0,80)}}}
  /* 2. miniatures dans la base → R2 (20 à la fois) */
  const ids=(await L.kv1('HKEYS','bf:vidp'))||[];if(ids.length){let n=0;for(const id of ids.slice(0,20)){const pd=await L.kv1('HGET','bf:vidp',id),v=await getVid(id);if(v&&IMG_RE.test(String(pd||''))){try{v.pu=await MD.putData('p/'+v.sid+'/'+v.id+'-'+(v.pv||L.sha(pd).slice(0,10)),pd);v.pvs=Math.round(pd.length*.75);await putVid(v);n++}catch(e){continue}}await L.kv1('HDEL','bf:vidp',id)}await L.kv1('DEL',FEED_C);return{did:'posters',n,left:Math.max(0,ids.length-20)}}
  /* 3. photos des vitrines dans la base → R2 (une boutique à la fois) */
  const c=JSON.parse(await L.kv1('GET','bf:mmig')||'{}');if(c.done)return{did:'done'};const sids=((await L.kv1('HKEYS','bf:shops'))||[]).sort(),i=+c.i||0;
  if(i>=sids.length){await L.kv1('SET','bf:mmig',JSON.stringify({done:1,t:Date.now()}));return{did:'done'}}
  const sid=sids[i],a=await L.kv1('HGETALL','bf:mkimg:'+sid)||[];let n=0,b=0;for(let j=0;j<a.length;j+=2){const f=a[j],d=String(a[j+1]||'');if(!MD.DATA_RE.test(d))continue;
    try{const u=await MD.putData('i/'+sid+'/'+f.replace(/[^\w-]/g,'-')+'-'+L.sha(d).slice(0,12),d);await L.kv1('HSET','bf:mkimg:'+sid,f,'r2:'+u);n++;b+=Math.round(d.length*.75)}catch(e){console.error('mig img',e&&e.message)}}
  if(b)await MD.addUsed(L,null,b,'img');await L.kv1('SET','bf:mmig',JSON.stringify({i:i+1}));return{did:'shop',sid,n,left:sids.length-i-1}}
async function admin(a,b,res){
  if(a==='v_list'){const V=await allVids(),St=await stats(V.map(v=>v.id)),SP=await spAll(),RQ=await reqAll(),RP=await repAll(),CR=await crAll(),C=await cfg(),names={};
    for(const v of V)if(!(v.sid in names)){if(isCr(v.sid)){const c=CR[v.sid];names[v.sid]={name:c?c.name||'':'',tel:c&&(c.tel||(c.wa?'+'+c.wa:''))||'',plan:'createur',ban:c&&c.ban?1:0};continue}
      const r=await L.getShop(v.sid);names[v.sid]=r?{name:r.name||'',tel:r.tel||'',plan:r.plan||''}:{name:'',tel:'',plan:''}}
    const list=V.sort((x,y)=>y.t-x.t).map(v=>({...v,shop:names[v.sid].name,stel:names[v.sid].tel,plan:names[v.sid].plan,cr:isCr(v.sid)?1:0,crban:names[v.sid].ban||0,poster:posterUrl(v),st2:St[v.id],sp:SP[v.id]||null,rq:RQ[v.id]||null,rp:RP[v.id]||null}));
    const crs=Object.values(CR).map(c=>({...pubCr(c),tel:c.tel||'',n:V.filter(v=>v.sid===c.id).length})).sort((x,y)=>y.t-x.t);
    const lives=(await livesOn()).map(l=>({...pubLive(l),rp:l.rp||0,rpw:l.rpw||[],peak:l.peak||0,whep:undefined}));
    return L.ok(res,{list,crs,lives,reps:REP,cfg:C,blob:storeOk(),cf:cfOk(),now:Date.now()})}
  /* gains des créateurs : soldes, demandes de versement à envoyer par Mobile Money, contrôle des fausses vues */
  if(a.startsWith('v_defi'))return await DF().admin(a,b,res,{base});
  if(a==='v_pool')return L.ok(res,await CRE().poolPlan(b.m,{cfg,crAll,shIdx,getVid}));
  if(a==='v_poolpay'){const r=await CRE().poolPay(b.m,{cfg,crAll,shIdx,getVid});if(r.err)return L.err(res,400,r.err);return L.ok(res,{...r,plan:await CRE().poolPlan(b.m,{cfg,crAll,shIdx,getVid})})}
  if(a==='v_prog'){const r=await CRE().progSet(String(b.id||''),!!b.on,await cfg());if(r.err)return L.err(res,400,r.err);return L.ok(res,{ok:1,plan:await CRE().poolPlan(b.m,{cfg,crAll,shIdx,getVid})})}
  if(a==='v_earn'){await CRE().settle().catch(()=>{});const C=await cfg(),CR=await crAll(),P=await E().all(),out=[],pvs=[],VA=[];for(const id in CR){await earnViews(id,C).catch(()=>{});const cr=CR[id];if(cr.pv&&cr.pv.st==='att')pvs.push({id,name:cr.name||'',tel:cr.tel||'',...cr.pv});
      const I=await shIdx(id),St=await stats(I.ids),T={v:0,p:0,px:0,l:0,s:0};Object.values(St).forEach(x=>{T.v+=x.v||0;T.p+=x.p||0;T.px+=x.px||0;T.l+=x.l||0;T.s+=x.s||0});I.ids.forEach(v=>St[v]&&(St[v].p||St[v].px)&&VA.push({id:v,sid:id,st:St[v]}));
      const B=await E().bal(id);if(!(B.tot>0)&&!P.some(p=>p.sid===id))continue;const xr=await L.kv1('HGETALL','bf:vxr:'+id)||[],XR={};for(let i=0;i<xr.length;i+=2)XR[xr[i]]=+xr[i+1]||0;
      out.push({id,name:cr.name||'',tel:cr.tel||'',ban:cr.ban?1:0,bal:B,views:T.v,paid:T.p,aside:T.px,xr:XR,pv:cr.pv?{num:cr.pv.num,holder:cr.pv.holder||'',st:cr.pv.st}:null,eng:T.p?Math.round((T.l+T.s)/T.p*1000)/10:0,odd:T.p>=1000&&(T.l+T.s)/T.p<0.005})}
    return L.ok(res,{list:out.sort((x,y)=>y.bal.b+y.bal.h-x.bal.b-x.bal.h),pays:P.slice(0,200),pvs,alerts:await alerts(VA,CR),cfg:{...EDEF,...C.earn}})}
  /* numéro de versement d'un créateur : vérifié par l'équipe (après un appel) ou refusé (le créateur recommence) */
  if(a==='v_pv'){const c=await getCr(String(b.id||''));if(!c||!c.pv)return L.err(res,404,'cr');
    if(b.op==='ok'){if(!(await L.kv1('HSETNX','bf:crnum',c.pv.num,c.id))&&await L.kv1('HGET','bf:crnum',c.pv.num)!==c.id)return L.err(res,409,'dup');c.pv={...c.pv,st:'ok',ok:Date.now()};delete c.pv.cv}
    else{const why=String(b.why||'').trim();if(why.length<5)return L.err(res,400,'why');c.pv={...c.pv,st:'no',why:s(why,160)};delete c.pv.cv;if(await L.kv1('HGET','bf:crnum',c.pv.num)===c.id)await L.kv1('HDEL','bf:crnum',c.pv.num)}
    await putCr(c);return L.ok(res,{ok:1})}
  /* triche prouvée : gains bloqués et disponibles annulés, versement en attente refusé, créateur suspendu */
  if(a==='v_fcancel'){const c=await getCr(String(b.id||''));const why=String(b.why||'').trim();if(!c)return L.err(res,404,'cr');if(why.length<5)return L.err(res,400,'why');
    const n=await E().cancel(c.id,why,true);if(b.ban!==false){c.ban='Fausses vues : '+s(why,140);await putCr(c);await L.kv1('DEL',FEED_C)}return L.ok(res,{n})}
  if(a==='v_pay'){const ok=b.op==='ok',ref=String(b.ref||'').trim(),why=String(b.why||'').trim();if(ok&&ref.length<3)return L.err(res,400,'ref');if(!ok&&why.length<5)return L.err(res,400,'why');
    const p=await E().settle(String(b.id||''),ok,ref,why);if(!p)return L.err(res,404,'pay');return L.ok(res,{p})}
  if(a==='v_cmq')return L.ok(res,{list:await SO().cmQueue()});
  if(a==='v_cm'){if(!(await SO().cmAdmin(b)))return L.err(res,404,'cm');return L.ok(res,{ok:1})}
  if(a==='v_lstop'){const l=await getLive(b.id);if(!l)return L.err(res,404,'live');await liveEnd(l,'assistance');return L.ok(res,{ok:1})}
  /* ---------- Media Engine : stockage, transfert estimé, opérations de la base, coûts ---------- */
  if(a==='v_media')return L.ok(res,await mediaDash());
  /* recompte l'espace vidéo de chaque boutique à partir des vidéos rangées */
  if(a==='v_mrecount'){const V=await allVids(),U={};for(const v of V){if(v.cf)continue;U[v.sid]=(U[v.sid]||0)+(+v.size||0)+(+v.pvs||0);if(!v.tr){v.tr=1;await putVid(v)}}
    await L.kv1('DEL','bf:mused');const ks=Object.keys(U);if(ks.length)await L.kv1('HSET','bf:mused',...ks.flatMap(k=>[k,String(Math.round(U[k]))]));
    const T={r2:0,blob:0};for(const v of V)if(!v.cf)T[v.r2?'r2':'blob']+=(+v.size||0)+(+v.pvs||0);await L.kv1('HSET','bf:mtot','r2',String(T.r2),'blob',String(T.blob));return L.ok(res,await mediaDash())}
  /* transfert des anciens fichiers vers R2, un morceau à la fois (le super administrateur relance jusqu'à la fin) */
  if(a==='v_mmig'){if(!MD.on())return L.err(res,503,'r2');await MD.cors(L);const r=await migrateOne();return L.ok(res,{...r,dash:await mediaDash()})}
  if(a==='v_cfg'){const C=await cfg();if(b.price!=null)C.price=Math.max(0,Math.min(1e7,Math.round(+b.price)||0));if(b.free!=null)C.free=!!b.free;if(b.freeMax!=null)C.freeMax=Math.max(1,Math.min(30,Math.round(+b.freeMax)||3));
    if(isO(b.dur))for(const k of PLANS)if(b.dur[k]!=null)C.dur[k]=Math.max(15,Math.min(DMAX,Math.round(+b.dur[k]*60)||DURDEF[k]));
    if(isO(b.cr)){C.cr.on=b.cr.on!=null?!!b.cr.on:C.cr.on;if(b.cr.quota!=null)C.cr.quota=Math.max(1,Math.min(50,Math.round(+b.cr.quota)||3));
      if(b.cr.dur!=null)C.cr.dur=Math.max(15,Math.min(DMAX,Math.round(+b.cr.dur*60)||180));if(b.cr.rev!=null)C.cr.rev=Math.max(0,Math.min(50,Math.round(+b.cr.rev)||0))}
    if(isO(b.live)){if(b.live.on!=null)C.live.on=!!b.live.on;if(b.live.cr!=null)C.live.cr=!!b.live.cr;if(Array.isArray(b.live.plans))C.live.plans=b.live.plans.filter(x=>PLANS.includes(x));
      if(b.live.max!=null)C.live.max=Math.max(5,Math.min(240,Math.round(+b.live.max)||60));if(b.live.maxOn!=null)C.live.maxOn=Math.max(1,Math.min(500,Math.round(+b.live.maxOn)||20))}
    if(isO(b.earn)){const x=b.earn;if(x.on!=null)C.earn.on=!!x.on;if(x.rate!=null)C.earn.rate=Math.max(0,Math.min(100000,Math.round(+x.rate)||0));if(x.giftPct!=null)C.earn.giftPct=Math.max(0,Math.min(100,Math.round(+x.giftPct)||0));
      if(x.min!=null)C.earn.min=Math.max(100,Math.min(1e7,Math.round(+x.min)||5000));if(x.cap!=null)C.earn.cap=Math.max(100,Math.min(1e7,Math.round(+x.cap)||20000));
      const nb=(k,lo,hi)=>{if(x[k]!=null&&String(x[k]).trim()!==''){const n=Math.round(+String(x[k]).replace(',','.'));if(isFinite(n))C.earn[k]=Math.max(lo,Math.min(hi,n))}};
      nb('sec',3,60);nb('ipMax',1,10000);nb('dMax',10,10000);nb('newMax',1,1000);nb('hold',0,90);nb('vmax',0,1e8);if(x.ver!=null)C.earn.ver=!!x.ver}
    SX.adminCfg(C,b);CRE().adminCfg(C,b);DM().adminCfg(C,b);
    if(PUBS.includes(b.pub))C.pub=b.pub;
    if(b.repMax!=null)C.repMax=Math.max(1,Math.min(100,Math.round(+b.repMax)||3));
    if(isO(b.cfs)&&b.cfs.on!=null)C.cfs.on=!!b.cfs.on;
    if(isO(b.sq)){if(b.sq.on!=null)C.sq.on=!!b.sq.on;for(const k of Object.keys(SQDEF))if(k!=='on'&&b.sq[k]!=null)C.sq[k]=Math.max(10,Math.min(1e6,Math.round(+String(b.sq[k]).replace(',','.')||SQDEF[k])))}
    if(isO(b.long)){if(b.long.on!=null)C.long.on=!!b.long.on;if(Array.isArray(b.long.plans))C.long.plans=b.long.plans.filter(x=>PLANS.includes(x));if(b.long.max!=null)C.long.max=Math.max(11,Math.min(60,Math.round(+b.long.max)||60))}
    await L.kv1('SET','bf:vcfg',JSON.stringify(C));return L.ok(res,{cfg:C})}
  /* tout publier : les vidéos en attente passent en ligne, sauf celles que l'IA ou les spectateurs ont signalées */
  if(a==='v_okall'){const V=(await allVids()).filter(v=>v.st==='rev'&&!v.aim&&!v.mod),RP=await repAll();let n=0;
    for(const v of V){if(RP[v.id]&&+RP[v.id].n>0)continue;v.st=v.hid?'off':'on';delete v.hid;await putVid(v);const c=await getCr(v.sid);if(c){c.ok=(+c.ok||0)+1;await putCr(c)}await SO().notifyNew(v,c?c.name:((await L.getShop(v.sid))||{}).name);n++}
    await L.kv1('DEL',FEED_C);return L.ok(res,{n})}
  if(a==='v_set'){const v=await getVid(b.id);if(!v)return L.err(res,404,'vid');const op=String(b.op||''),why=String(b.why||'').replace(/\s+/g,' ').trim().slice(0,160);
    if(op==='sponsor'){const d=Math.max(1,Math.min(90,Math.round(+b.days)||1)),SP=await spAll(),cur=SP[v.id],from=spOn(cur)?+cur.until:Date.now();
      await L.kv1('HSET','bf:vsp',v.id,JSON.stringify({until:from+d*L.DAY,days:d+(spOn(cur)?+cur.days||0:0),t:Date.now(),by:'admin',paid:Math.max(0,Math.round(+b.paid||0))}));
      const r=await reqAll();if(r[v.id]){r[v.id].st='ok';r[v.id].done=Date.now();await L.kv1('HSET','bf:vreq',v.id,JSON.stringify(r[v.id]))}}
    else if(op==='unsponsor')await L.kv1('HDEL','bf:vsp',v.id);
    else if(op==='refuse'){const r=await reqAll();if(r[v.id]){r[v.id].st='non';r[v.id].why=why;await L.kv1('HSET','bf:vreq',v.id,JSON.stringify(r[v.id]))}}
    else if(op==='hide'){if(why.length<5)return L.err(res,400,'why');v.mod=why;v.st='off';await putVid(v);await L.kv1('HDEL','bf:vsp',v.id);await SO().strike(v)}
    else if(op==='unhide'){delete v.mod;if(v.rph){const r=(await repAll())[v.id];v.rok=r?+r.n||0:0;delete v.rph}v.st='on';await putVid(v)}
    /* première vidéo d'un créateur vérifiée : elle passe en ligne (sauf s'il l'a masquée) et compte dans ses vidéos vérifiées */
    else if(op==='approve'){if(v.st!=='rev')return L.err(res,409,'state');v.st=v.hid?'off':'on';delete v.hid;delete v.aim;await putVid(v);const c=await getCr(v.sid);if(c){c.ok=(+c.ok||0)+1;await putCr(c)}await SO().notifyNew(v,c?c.name:((await L.getShop(v.sid))||{}).name)}
    /* signalements jugés sans fondement : effacés, la vidéo reste en ligne */
    else if(op==='rclear'){await L.pipe([['HDEL','bf:vrps',v.id],['DEL','bf:vrp:'+v.id]]);if(v.rph){delete v.mod;delete v.rph;v.st='on'}v.rok=0;await putVid(v)}
    /* créateur banni : plus aucune de ses vidéos dans le fil, il ne peut plus publier */
    else if(op==='crban'||op==='crunban'){const c=await getCr(v.sid);if(!c)return L.err(res,404,'cr');if(op==='crban'){if(why.length<5)return L.err(res,400,'why');c.ban=why}else delete c.ban;await putCr(c)}
    else if(op==='del'){if(why.length<5)return L.err(res,400,'why');await delVid(v);await SO().strike(v)}
    else return L.err(res,400,'op');
    await L.kv1('DEL',FEED_C);return L.ok(res,{ok:1})}
  return L.err(res,400,'action')}
const CRA=['crme','crjoin','earn','payask','pvnum','pvcode','affitems','vaff'],LIV=['lives','lget','lping','lsay','lheart','lrep','lfol','lgift'],MER=['cstats','lstart','lbeat','lend','lpin','lsay','mine','tok','add','ltok','ladd','vset','boost','unboost','fpboost','fpbcheck','affset'];
module.exports=async(req,res)=>{if(L.KV_URL&&L.KV_TOK)await L.money().catch(()=>{});res.setHeader('Cache-Control','no-store');if(!L.KV_URL||!L.KV_TOK)return L.err(res,503,'not_configured');
  try{const q=req.method==='GET'?(req.query||{}):L.body(req),a=String(q.a||'');
    if(a==='feed')return await feed(q,res);
    if(a==='poster')return await poster(q,res);
    if(a==='ev')return await ev(q,req,res);
    if(a==='like')return await like(q,req,res);
    if(a==='rep')return await rep(q,req,res);
    if(['dmlist','dmget','dmsend','dmblock','mbinfo','mbset','mbme','mbjoin'].includes(a))return await DM().act(a,q,req,res,{sesUser,crIdOf,getCr,cfg,fpOk,bad:(x,C)=>SX.bad(x,C)});
    if(a==='defis')return L.ok(res,{list:(await DF().all()).filter(DF().live).map(DF().pub)});
    if(a==='sub')return await SO().sub(q,req,res);
    if(a==='trend')return await trend(q,res);
    if(a==='cms')return await SO().cms(q,res);
    if(['cmadd','cmdel','cmrep','cmlike','cmoff'].includes(a))return await SO().cmAct(a,q,req,res);
    if(CRA.includes(a))return await crAct(a,q,req,res);
    if(LIV.includes(a)&&!(a==='lsay'&&q.k))return await livePub(a,q,req,res);
    if(MER.includes(a))return await merch(a,q,req,res);
    return L.err(res,400,'action')}catch(e){console.error('video',e&&e.message);return L.err(res,500,'server')}};
/* compte ou boutique supprimé (api/_legal.js) : ses vidéos, puis sa chaîne */
async function eraseVids(sid){const a=await L.kv1('HGETALL','bf:vid')||[];for(let i=0;i<a.length;i+=2){let v=null;try{v=JSON.parse(a[i+1])}catch(e){}if(isO(v)&&v.sid===sid)await delVid(v)}await L.pipe([['DEL','bf:vsh:'+sid,'bf:vsub:'+sid,'bf:vsubd:'+sid,'bf:lfol:'+sid,'bf:vpal:'+sid,'bf:vfreeb:'+sid,'bf:lvh:'+sid],['DEL',FEED_C]])}
module.exports.eraseShopVideos=eraseVids;
module.exports.eraseCreator=async id=>{const c=await getCr(id);if(!c)return;await eraseVids(id);const p=[['HDEL','bf:vmp',id],['HDEL','bf:vprog',id],['HDEL','bf:vf',id],['DEL','bf:crdev:'+id,'bf:earn:'+id,'bf:earnh:'+id,'bf:bal:'+id,'bf:affs:'+id]];
  if(c.pv&&c.pv.num&&await L.kv1('HGET','bf:crnum',c.pv.num)===id)p.push(['HDEL','bf:crnum',c.pv.num]);
  /* une chaîne suspendue pour triche garde son identifiant bloqué, sans nom ni photo */
  p.push(c.ban?['HSET','bf:vcr',id,JSON.stringify({id,name:'Compte supprimé',ban:c.ban,t:c.t})]:['HDEL','bf:vcr',id]);await L.pipe(p)};
module.exports.attrib=attrib;
/* aperçu d'un lien de vidéo partagé (api/og.js) : seulement une vidéo en ligne */
module.exports.meta=async id=>{const v=await getVid(id);if(!v||v.st!=='on'||v.mod)return null;const c=isCr(v.sid)?await getCr(v.sid):null;if(c&&c.ban)return null;return{sid:v.sid,...(c?{cr:c.name||'Créateur'}:{}),cap:s(v.cap,160),ttl:s(v.ttl,100),poster:posterUrl(v),pids:pidsOf(v)}};
module.exports.admin=admin;module.exports.vcfg=cfg;
