/* Boutique Facile · réunions vidéo à plusieurs (page /reunion) · © 2026 MESMIN — Tous droits réservés
   Le son et l'image passent par Cloudflare RealtimeKit. Ici : qui peut créer une réunion, le lien, la salle d'attente, les limites et les outils.
   Une personne reçoit sa clé d'entrée seulement quand l'organisateur est là et l'a acceptée : attendre ne coûte rien.
     bf:mt:<code>    la réunion (hash) : t titre, by créateur, n son nom, at date prévue, k g|c (réunion | conférence), lg langue,
                     tr texte et résumé, hk clé de l'organisateur, cf salle Cloudflare, on début, end fin, lock, rec, rt, g groupes (JSON), og anciens groupes
     bf:mtp:<code>   personnes (hash) : pid → {n, st: w attend | ok | l parti | no refusé | x exclu | d remplacé, o accepté le, j page ouverte, r: h|co|p|v, gr groupe, t, cp}
     bf:mts:<code>   dernière présence (hash) : pid → ms          bf:mtr:<code>  texte et résumé gardés après la réunion
     bf:mtl:<adr>    mes réunions (zset)     bf:mtlive  salles ouvertes (zset)     bf:mtat  réunions prévues, à rappeler (zset)
     bf:mtk          application et rôles créés chez Cloudflare                    bf:mtu:<AAAAMM>  consommation : s secondes × personnes, rec, n, o:<adr>
   Forfaits de minutes payés par les boutiques et les comptes de Cauriva Réunion : api/_mtw.js. za : salle endormie chez Cloudflare (à réveiller), pz : endormie faute de minutes.
   Variables Vercel : CLOUDFLARE_REALTIME_TOKEN (droit Realtime) ; compte : CLOUDFLARE_ACCOUNT_ID, sinon R2_ACCOUNT_ID.
   Réglages (bf:money, meet), tout est éteint au départ :
     apps : où l'on peut créer une réunion, chacune séparément : m Cauriva · p Cauriva Pro · l Cauriva Go · r Cauriva Réunion (toute personne qui a un compte)
     who : dans Cauriva Pro, quelles boutiques : list (choisies) | paid (abonnement payant) | shops (toutes) ; all : ancien réglage, toutes les boutiques avec Cauriva et Cauriva Go
     max personnes · cmax personnes en conférence · dur minutes · sim réunions en même temps par créateur · cap minutes par mois pour tout le monde (0 = sans limite)
     conf, poll, board, grp, blur, files : outils gratuits · rec enregistrement · tr texte et résumé · cap2 sous-titres en direct (payants)
     pay forfaits de minutes · free minutes offertes par mois à chaque créateur · packs [{m minutes, p prix}] · usd cours du dollar en FCFA (calcul de la marge) */
const L=require('./_lib.js'),PU=require('./_push.js'),MW=require('./_mtw.js');
const isO=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const s=(x,n)=>String(x==null?'':x).replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e\u2066-\u2069<>]/g,' ').replace(/\s+/g,' ').trim().slice(0,n);
const J=(x,d)=>{try{const v=JSON.parse(x);return v==null?d:v}catch(e){return d}};
const hOf=a=>{const o={};for(let i=0;i<(a||[]).length;i+=2)o[a[i]]=a[i+1];return o};
const DEF={on:false,apps:null,who:'list',list:[],max:10,cmax:50,dur:60,sim:1,cap:10000,conf:true,poll:true,board:true,grp:true,blur:true,files:true,rec:false,tr:false,cap2:false,pay:false,free:100,packs:MW.PACKS,usd:615};
const NUM={max:[2,100],cmax:[2,500],dur:[5,720],sim:[1,20],cap:[0,1e7],free:[0,1e6],usd:[1,1e5]},BOOL=['on','pay','conf','poll','board','grp','blur','files','rec','tr','cap2'];
const APPS=['m','p','l','r'];
/* réglage d'avant les interrupteurs par application : Pro allumé, Cauriva et Cauriva Go seulement si c'était ouvert à tous */
const full=c=>{const A=isO(c.apps)?c.apps:{m:c.who==='all',p:true,l:c.who==='all',r:false};c.apps={};for(const k of APPS)c.apps[k]=!!A[k];return c};
const cfg=()=>full({...DEF,...(isO(L.moneyNow().meet)?L.moneyNow().meet:{})});
const ABC='abcdefghjkmnpqrstuvwxyz23456789',CODE=/^[a-hjkmnp-z2-9]{10}$/,G=/^[0-9a-f]{32}$/;
/* version de la page /reunion : une page plus ancienne propose de s'actualiser */
const VR=18,TOKJ=/^[0-9a-f]{8}$/,nmKey=n=>String(n||'').normalize('NFD').replace(/[^\p{L}\p{N}]/gu,'').toLowerCase();
const newCode=()=>{let c='';for(let i=0;i<10;i++)c+=ABC[L.crypto.randomInt(0,ABC.length)];return c};
const codeOf=x=>{const c=String(x||'').toLowerCase().replace(/[^a-z0-9]/g,'');return CODE.test(c)?c:''};
const pidOf=g=>G.test(String(g||''))?L.sha('mtg:'+g).slice(0,16):'';
const FRESH=80000,IDLE=6e5,KEEP=30*86400,mon=()=>new Date().toISOString().slice(0,7).replace('-','');
const K=c=>({m:'bf:mt:'+c,p:'bf:mtp:'+c,s:'bf:mts:'+c});
/* ---------- Cloudflare RealtimeKit ---------- */
const E=k=>String(process.env[k]||'').trim(),ACC=()=>E('CLOUDFLARE_ACCOUNT_ID')||E('R2_ACCOUNT_ID')||E('CF_STREAM_ACCOUNT_ID'),TOK=()=>E('CLOUDFLARE_REALTIME_TOKEN');
const ready=()=>!!(ACC()&&TOK()),API=()=>(process.env.VERCEL_ENV?'':E('MEET_API_TEST'))||'https://api.cloudflare.com/client/v4';
async function cf(method,path,body){const r=await fetch(API()+'/accounts/'+encodeURIComponent(ACC())+'/realtime/kit'+path,{method,signal:AbortSignal.timeout(12000),headers:{Authorization:'Bearer '+TOK(),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const j=await r.json().catch(()=>({}));if(!r.ok||j.success===false){const m=j.error&&j.error.message||(Array.isArray(j.errors)&&j.errors[0]&&j.errors[0].message)||'';console.error('realtimekit',method,path.replace(/[0-9a-f-]{30,}/g,'…'),r.status,String(m).slice(0,200));const e=new Error('cf');e.cf=r.status;e.msg=String(m).slice(0,200);throw e}return j}
/* l'application Cloudflare et ses rôles sont créés une seule fois, au premier besoin */
let KIT=null;
async function kit(){if(KIT&&KIT.acc===ACC())return KIT;let k=J(await L.kv1('GET','bf:mtk'),null);
  if(!k||k.acc!==ACC()||!k.app){if(!(await L.kv1('SET','bf:mtk:l','1','NX','EX','20'))){await new Promise(r=>setTimeout(r,2500));k=J(await L.kv1('GET','bf:mtk'),null);if(!k||k.acc!==ACC())throw new Error('kit')}
    else{const l=await cf('GET','/apps?per_page=100'),a=(Array.isArray(l.data)?l.data:[]).find(x=>x&&x.name==='Boutique Facile');let id=a&&a.id;if(!id){const n=await cf('POST','/apps',{name:'Boutique Facile'});id=n.data&&(n.data.app&&n.data.app.id||n.data.id)}
      if(!id)throw new Error('kit');k={acc:ACC(),app:id,pr:[]};await L.pipe([['SET','bf:mtk',JSON.stringify(k)],['DEL','bf:mtk:l']])}}
  return KIT=k}
const UI={design_tokens:{border_radius:'rounded',border_width:'thin',spacing_base:4,theme:'dark',colors:{brand:{300:'#9b9dff',400:'#7f82f8',500:'#5b5ff0',600:'#4a4ddc',700:'#3a3cc0'},background:{600:'#3a3d63',700:'#2c2e52',800:'#1f2142',900:'#161733',1000:'#0e0f24'},danger:'#ff3b5c',success:'#1fcf82',warning:'#ffb020',text:'#ffffff',text_on_brand:'#ffffff',video_bg:'#161733'}}};
/* rôles : h organise · p parle · v regarde ; « t » à la fin : sous-titres en direct (payants) */
function preset(r,live,files){const h=r==='h',v=r==='v',can=v?'NOT_ALLOWED':'ALLOWED';return{name:'bf2-'+r+(files?'':'n')+(live?'t':''),ui:UI,
  config:{view_type:'GROUP_CALL',max_screenshare_count:1,max_video_streams:{desktop:12,mobile:6},media:{audio:{enable_high_bitrate:false,enable_stereo:false},video:{quality:'vga',frame_rate:24,simulcast:true},screenshare:{quality:'hd',frame_rate:8}}},
  permissions:{accept_waiting_requests:false,can_accept_production_requests:h,can_change_participant_permissions:false,can_edit_display_name:false,can_livestream:false,can_record:false,can_spotlight:false,
    disable_participant_audio:h,disable_participant_screensharing:h,disable_participant_video:h,hidden_participant:false,kick_participant:h,pin_participant:h,show_participant_list:true,
    chat:{public:{can_send:true,text:true,files:!!files},private:{can_send:false,can_receive:false,text:false,files:false}},connected_meetings:{can_alter_connected_meetings:false,can_switch_connected_meetings:false,can_switch_to_parent_meeting:false},
    media:{audio:{can_produce:can},video:{can_produce:can},screenshare:{can_produce:can}},plugins:{can_close:false,can_edit_config:false,can_start:false,config:{}},polls:{can_create:h,can_view:true,can_vote:true},
    recorder_type:'NONE',waiting_room_type:'SKIP',stage_enabled:false,transcription_enabled:!!live}}}
async function role(r,C){const k=await kit(),P=preset(r==='h'||r==='co'?'h':r==='v'?'v':'p',C.cap2,C.files);if((k.pr||[]).includes(P.name))return P.name;
  let have=false;try{const l=await cf('GET','/'+k.app+'/presets?per_page=100');have=(l.data||[]).some(x=>x&&x.name===P.name)}catch(e){}if(!have)await cf('POST','/'+k.app+'/presets',P);
  k.pr=[...new Set([...(k.pr||[]),P.name])];await L.kv1('SET','bf:mtk',JSON.stringify(k));return P.name}
async function room(M,sub){const C=cfg(),k=await kit(),ai=!sub&&M.tr==='1'&&C.tr,lg=M.lg==='en'?'en':'fr';
  const j=await cf('POST','/'+k.app+'/meetings',{title:(M.t||'Réunion').slice(0,80)+(sub?' · groupe '+sub:''),persist_chat:true,...(ai?{transcribe_on_end:true,summarize_on_end:true}:{}),...(ai||C.cap2?{ai_config:{transcription:{language:lg},...(ai?{summarization:{summary_type:'general',text_format:'plain_text',word_limit:500}}:{})}}:{})});
  const id=j.data&&j.data.id;if(!id)throw new Error('cf');return id}
const shut=async id=>{const k=await kit();try{await cf('PATCH','/'+k.app+'/meetings/'+id,{status:'INACTIVE'});return true}catch(e){return e.cf===404}};
/* ---------- qui peut créer une réunion ---------- */
/* l'application d'où vient la demande ; une page plus ancienne ne le dit pas : code livreur → Cauriva Go, sinon Cauriva */
const appOf=(b,me)=>['m','l','r'].includes(b.app)?b.app:me&&me.role==='c'?'l':'m';
/* une réunion se crée avec un compte (numéro et code secret), même si la rubrique « Appels entre tous » est éteinte */
const pers=b=>{const C=cfg();return!!(C.on&&['m','l','r'].includes(b.app)&&C.apps[b.app])};
/* des minutes achetées restent utilisables même si la boutique n'est plus dans la liste, tant que Cauriva Pro est allumé */
async function maker(b){const x=await maker0(b),C=cfg();if(x&&!x.can&&!x.ro&&x.by[0]==='s'&&C.pay&&C.apps.p&&await MW.bal(x.by)>=60)x.can=1;return x}
async function maker0(b){let me=null;try{me=await require('./_msg.js').who(b)}catch(e){}if(b.ps&&!(me&&(me.p||me.role==='s'))&&pers(b)){const x=await require('./_pers.js').ofSes(b.ps);if(x&&x.on)me={...(me||{role:'p'}),p:x.pid}}if(!me)return null;const C=cfg();
  if(me.role==='s'&&me.sid){const r=await L.getShop(me.sid);if(!r||L.isRO(r))return{by:'s:'+me.sid,can:0,ro:1};const paid=r.status==='active'&&!(r.exp&&Date.now()>r.exp)&&!!r.plan&&!['gratuit','essai'].includes(r.plan);
    return{by:'s:'+me.sid,n:s(r.name,60),can:C.apps.p&&(C.who==='all'||C.who==='shops'||(C.who==='paid'?paid:C.list.includes(me.sid)))?1:0}}
  if(me.p)return{by:'p:'+me.p,n:s(((await require('./_pers.js').cardOf(me.p))||{}).nm,60),ap:appOf(b,me),can:C.apps[appOf(b,me)]?1:0,why:'app'};
  return null}
const pubM=(c,M)=>({c,t:M.t,n:M.n,at:+M.at||0,k:M.k||'g',tr:M.tr==='1'&&cfg().tr?1:0,on:+M.on||0,end:+M.end||0,ct:+M.ct||0});
const capHit=async C=>C.cap>0&&(+(await L.kv1('HGET','bf:mtu:'+mon(),'s'))||0)>=C.cap*60;
const alive=(S,p)=>Date.now()-(+S[p]||0)<FRESH;
/* fin : la salle est fermée chez Cloudflare, plus personne ne peut y rentrer ; si Cloudflare ne répond pas, la tâche de 5 minutes réessaie */
async function close(c,M,why){const k=K(c),now=Date.now();if(!M.end){await L.pipe([['HSET',k.m,'end',String(now),'why',why||'fin'],...[k.m,k.p,k.s].map(x=>['EXPIRE',x,String(KEEP)]),['ZREM','bf:mtat',c]]);M.end=String(now);await recOff(c,M)}
  const ids=[M.cf,...J(M.g,[]),...J(M.og,[])].filter(Boolean),r=await Promise.all(ids.map(shut));if(r.every(Boolean))await L.kv1('ZREM','bf:mtlive',c)}
async function recOff(c,M){if(!M.rec)return true;const k=await kit();try{await cf('PUT','/'+k.app+'/recordings/'+M.rec,{action:'stop'})}catch(e){if(!M.end&&e.cf!==404&&e.cf!==400)return false}
  if(+(await L.kv1('HDEL',K(c).m,'rec')))await L.kv1('HINCRBY','bf:mtu:'+mon(),'rec',String(Math.max(0,Math.round((Date.now()-(+M.rt||Date.now()))/1000))));M.rec='';return true}
/* temps passé : compté par personne, pour le plafond du mois et le tableau du Super admin */
async function seen(c,M,pid,last,leave){const C=cfg(),now=Date.now(),d=last>0&&now-last<FRESH?Math.round((now-last)/1000):0,u='bf:mtu:'+mon();
  const r=await L.pipe([['HSET',K(c).s,pid,String(leave?-now:now)],...(d?[['HINCRBY',u,'s',String(d)],['HINCRBY',u,'o:'+M.by,String(d)]]:[]),...(C.pay?[MW.cmd(M.by,d,C)]:[])]);return C.pay?MW.read(r[r.length-1],C):null}
/* une salle vide depuis 10 minutes repart de zéro : le même lien peut resservir */
/* plus de minutes : la salle s'endort chez Cloudflare et tout le monde sort ; le même lien resservira quand la boutique aura racheté des minutes */
async function sleep(c,M,pz){const k=K(c).m;if(!+(await L.kv1('HDEL',k,'on')))return;await L.pipe([['HDEL',k,'g','lock'],['HSET',k,'za','1','pz',pz]]);await recOff(c,M);const ids=[M.cf,...J(M.g,[]),...J(M.og,[])].filter(Boolean),r=await Promise.all(ids.map(shut));
  if(r.every(Boolean))await L.kv1('ZREM','bf:mtlive',c);else await close(c,M,'pack');M.on='';M.g='';M.lock='';M.za='1';M.pz=pz}
async function wakeUp(c,M){const k=await kit();try{await cf('PATCH','/'+k.app+'/meetings/'+M.cf,{status:'ACTIVE'})}catch(e){if(!e.cf)throw e;M.cf=await room(M);await L.kv1('HSET',K(c).m,'cf',M.cf)}await L.kv1('HDEL',K(c).m,'za','pz');M.za=M.pz=''}
async function idle(c,M,S){if(!M.on||M.end)return false;const last=Math.max(+M.on,...Object.values(S).map(x=>Math.abs(+x)||0));if(Date.now()-last<IDLE)return false;if(cfg().pay&&M.cf){await sleep(c,M,'');return true}await recOff(c,M);
  await L.pipe([['HDEL',K(c).m,'on','g','lock'],['ZREM','bf:mtlive',c]]);M.on='';M.g='';M.lock='';return true}
const load=async(c,o={})=>{const k=K(c),r=await L.pipe([['HGETALL',k.m],['HGETALL',k.p],['HGETALL',k.s]]),M=hOf(r[0]);if(!M.by)return null;const P=hOf(r[1]);for(const x in P)P[x]=J(P[x],{});return{M,P,S:hOf(r[2])}};
const crew=(P,S)=>Object.keys(P).filter(p=>P[p].st==='w'?alive(S,p):P[p].st==='ok'&&alive(S,p)).map(p=>({p,n:P[p].n,st:P[p].st,r:P[p].r||'p',gr:P[p].gr||0})).slice(0,520);
const toolsOf=(C,M)=>({poll:C.poll?1:0,board:C.board?1:0,grp:C.grp?1:0,blur:C.blur?1:0,files:C.files?1:0,rec:C.rec?1:0,cap:C.cap2?1:0,conf:M.k==='c'?1:0,tr:M.tr==='1'&&C.tr?1:0});
async function act(a,b,req,res){const C=cfg(),ip=String(req.headers['x-forwarded-for']||'').split(',')[0].trim()||'ip';
  /* ce que la page doit savoir avant toute connexion */
  if(a==='mt_app')return L.ok(res,{on:C.on?1:0,apps:C.on?C.apps:{}});
  /* ---------- mes réunions ---------- */
  if(['mt_me','mt_new','mt_del','mt_buy','mt_buyck'].includes(a)){if(!C.on)return L.err(res,403,'off');const me=await maker(b);if(!me)return L.err(res,403,'who');
    if(a==='mt_me'){const ids=await L.kv1('ZREVRANGE','bf:mtl:'+me.by,'0','39')||[],H=ids.length?await L.pipe(ids.map(c=>['HGETALL',K(c).m])):[],list=[],old=[];ids.forEach((c,i)=>{const M=hOf(H[i]);if(M.by===me.by)list.push({...pubM(c,M),hk:M.hk});else old.push(c)});
      if(old.length)await L.kv1('ZREM','bf:mtl:'+me.by,...old);return L.ok(res,{can:me.can&&ready()?1:0,why:!ready()?'key':me.can?'':me.why||'plan',n:me.n,lim:{max:C.max,cmax:C.cmax,dur:C.dur},conf:C.conf?1:0,tr:C.tr?1:0,list,...(C.pay?{pay:await MW.view(me.by,C,me.ap)}:{}),now:Date.now()})}
    if(a==='mt_del'){const c=codeOf(b.r),D=c&&await load(c);if(!D||D.M.by!==me.by)return L.err(res,404,'room');if(D.M.cf&&!D.M.end)await close(c,D.M,'fin');await L.pipe([['ZREM','bf:mtl:'+me.by,c],['ZREM','bf:mtat',c],...(D.M.cf?[]:[['DEL',K(c).m,K(c).p,K(c).s]])]);return L.ok(res,{ok:1})}
    if(a==='mt_buyck')return C.pay?await MW.check(me,C,res):L.err(res,403,'off');
    if(a==='mt_buy')return!C.pay?L.err(res,403,'off'):me.ro||!me.can?L.err(res,403,me.why||'plan'):await MW.buy(me,b,C,req,res);
    if(!ready())return L.err(res,503,'key');if(!me.can)return L.err(res,403,me.why||'plan');if(await L.limited('mtn:'+me.by,40,86400))return L.err(res,429,'too_many');if(C.pay?!+b.at&&!(await MW.fund(me.by,C)).go:await capHit(C))return L.err(res,403,C.pay?'pack':'cap');
    const c=newCode(),now=Date.now(),at=Math.round(+b.at||0),t=s(b.t,80)||'Réunion',hk=L.rnd(16),n=me.n||s(b.n,60)||'Organisateur',kk=b.kd==='c'&&C.conf?'c':'g';if(at&&(at<now-36e5||at>now+366*L.DAY))return L.err(res,400,'at');
    const ttl=String(Math.ceil(Math.max(0,at-now)/1000)+KEEP);
    await L.pipe([['HSET',K(c).m,'t',t,'by',me.by,'n',n,'at',String(at||0),'ct',String(now),'k',kk,'lg',b.lg==='en'?'en':'fr','tr',b.tr&&C.tr?'1':'0','hk',hk,'ap',me.ap||'p'],['EXPIRE',K(c).m,ttl],['ZADD','bf:mtl:'+me.by,String(at||now),c],['ZREMRANGEBYRANK','bf:mtl:'+me.by,'0','-101'],...(at>now+15*6e4?[['ZADD','bf:mtat',String(at),c]]:[])]);
    return L.ok(res,{...pubM(c,{t,n,at,k:kk,tr:b.tr?'1':'0',ct:now}),hk})}
  /* ---------- une réunion ---------- */
  const c=codeOf(b.r);if(!c)return L.err(res,404,'room');
  const D=await load(c);if(!D){if(await L.limited('mtx:'+ip,40,3600))return L.err(res,429,'too_many');return L.err(res,404,'room')}
  const{M,P,S}=D,k=K(c),host=!!(b.hk&&M.hk&&L.same(String(b.hk),M.hk)),now=Date.now();
  if(a==='mt_info')return L.ok(res,{...pubM(c,M),off:C.on?0:1,key:ready()?1:0,host:host?1:0,lim:{max:M.k==='c'?C.cmax:C.max,dur:C.dur},tools:toolsOf(C,M),vr:VR,now});
  if(a==='mt_res'){if(!host)return L.err(res,403,'host');return await results(c,M,res)}
  const pid=pidOf(b.g);if(!pid)return L.err(res,400,'g');const me=P[pid],last=+S[pid]||0,j0=TOKJ.test(String(b.j||''))?b.j:'';
  /* q : la personne a touché Quitter, il faudra de nouveau l'accepter. Une ancienne page fermée ne fait pas sortir la nouvelle */
  if(a==='mt_bye'){if(me&&!(j0&&me.j&&me.j!==j0)){if(me.st==='ok'&&last>0&&M.on)await seen(c,M,pid,last,true);else if(last>0)await L.kv1('HSET',k.s,pid,String(-now));if(b.q&&me.st==='ok'&&me.r!=='h')await L.kv1('HSET',k.p,pid,JSON.stringify({...me,st:'l',o:0}))}return L.ok(res,{ok:1})}
  if(!C.on){if(M.cf&&!M.end)await close(c,M,'off');return L.err(res,403,'off')}
  if(M.end)return L.err(res,410,M.why==='pack'?'pack':'end');if(!ready())return L.err(res,503,'key');
  await idle(c,M,S);const max=M.k==='c'?C.cmax:C.max,endAt=M.on?+M.on+C.dur*6e4:0;if(endAt&&now>endAt){await close(c,M,'time');return L.err(res,410,'time')}
  /* ---------- entrer (ou changer de groupe, de rôle) ---------- */
  if(a==='mt_join'){const n=s(b.n,40)||(me&&me.n)||'';if(n.length<2)return L.err(res,400,'name');if(!host&&require('./_pers.js').nameKo(n))return L.err(res,400,'nameko');
    if(me&&me.st==='x'&&!host)return L.err(res,403,'kick');if(me&&me.st==='no'&&!host&&now-me.t<6e4)return L.err(res,403,'no');
    if(!me){if(Object.keys(P).length>=max*8+50)return L.err(res,403,'full');if(!host&&await L.limited('mtj:'+ip,300,3600))return L.err(res,429,'too_many')}
    /* rx : empreinte de la connexion Internet, propre à cette réunion, pour prévenir de l'écho entre deux appareils proches */
    const x={...(me||{}),n,rx:L.sha('mtrx:'+c+':'+ip).slice(0,10),r:host?'h':me&&me.r&&me.r!=='h'?me.r:M.k==='c'?'v':'p',t:me&&me.t||now,st:'ok'};
    /* un même nom ne peut pas être deux fois dans la réunion ; l'organisateur qui change de téléphone prend la place de l'ancien */
    const here=me&&(me.st==='ok'||me.st==='w')&&alive(S,pid),twin=here?[]:Object.keys(P).filter(p=>p!==pid&&(P[p].st==='ok'||P[p].st==='w')&&alive(S,p)&&nmKey(P[p].n)===nmKey(n));
    if(twin.length&&!host)return L.err(res,409,'same');
    if(host)for(const p of twin)if(P[p].r==='h'){P[p]={...P[p],st:'d'};await L.pipe([['HSET',k.p,p,JSON.stringify(P[p])],['HSET',k.s,p,'0']]);S[p]='0'}
    if(!host){/* l'organisateur accepte toujours chaque personne ; seule une coupure de moins de 2 minutes ne redemande pas son accord */
      const okd=me&&me.st==='ok'&&(now-Math.abs(last)<12e4||now-(+me.o||0)<6e5);
      if(!M.on||!okd){x.st='w';x.o=0;if(!me||me.st!=='w'||me.n!==n)await L.kv1('HSET',k.p,pid,JSON.stringify(x));if(!last||now-last>25000)await L.pipe([['HSET',k.s,pid,String(now)],['EXPIRE',k.p,String(KEEP)],['EXPIRE',k.s,String(KEEP)]]);
        return L.ok(res,{wait:1,early:M.on?0:1,at:+M.at||0,lock:M.lock==='1'?1:0,vr:VR,now})}}
    x.o=0;x.j=j0;
    const inside=Object.keys(P).filter(p=>p!==pid&&P[p].st==='ok'&&alive(S,p)).length;if(inside>=max)return L.err(res,403,'full');
    if(!M.on){if(C.pay?!(await MW.fund(M.by,C)).go:await capHit(C))return L.err(res,403,C.pay?'pack':'cap');const mine=(await L.kv1('ZRANGE','bf:mtlive','0','-1')||[]).filter(y=>y!==c),W=mine.length?await L.pipe(mine.map(y=>['HMGET',K(y).m,'by','on','end'])):[];
      if(W.filter(w=>w[0]===M.by&&w[1]&&!w[2]).length>=C.sim)return L.err(res,409,'busy')}
    if(M.cf&&M.za==='1'&&!M.on)await wakeUp(c,M);
    if(!M.cf){/* la salle Cloudflare n'est créée qu'à la première entrée de l'organisateur */const id=await room(M);if(!+(await L.kv1('HSETNX',k.m,'cf',id))){await shut(id);M.cf=await L.kv1('HGET',k.m,'cf')}else M.cf=id}
    const gs=J(M.g,[]),gr=x.r==='h'&&b.gr!=null?Math.max(0,Math.min(gs.length,Math.round(+b.gr)||0)):gs.length?+x.gr||0:0;x.gr=gr;const cfid=gr&&gs[gr-1]||M.cf,kt=await kit(),pn=await role(x.r,C);
    const j=await cf('POST','/'+kt.app+'/meetings/'+cfid+'/participants',{name:n,preset_name:pn,custom_participant_id:pid});if(!j.data||!j.data.token)throw new Error('cf');x.cp=j.data.id||'';x.cm=cfid;
    if(!M.on){await L.kv1('HSETNX',k.m,'on',String(now));M.on=await L.kv1('HGET',k.m,'on');await L.pipe([['HINCRBY','bf:mtu:'+mon(),'n','1'],['EXPIRE','bf:mtu:'+mon(),String(400*86400)],['ZREM','bf:mtat',c]])}
    await L.pipe([['HSET',k.p,pid,JSON.stringify(x)],['HSET',k.s,pid,String(now)],['ZADD','bf:mtlive',String(+M.on),c],...[k.m,k.p,k.s].map(y=>['EXPIRE',y,String(KEEP)])]);
    let F=null;if(C.pay)F=me&&me.st==='ok'&&me.cp&&last>+M.on?await seen(c,M,pid,last):await MW.fund(M.by,C);
    P[pid]=x;S[pid]=String(now);const z=lefts(M,P,S,x,C,F);return L.ok(res,{tok:j.data.token,pid,r:x.r,gr,ng:gs.length,...z,rec:M.rec?1:0,tools:toolsOf(C,M),...(x.r==='h'||x.r==='co'?hostV(M,P,S):{}),...pubM(c,M),now})}
  if(me&&(me.st==='d'||(me.st==='ok'&&j0&&me.j&&me.j!==j0)))return L.err(res,403,'dup');if(!me||me.st!=='ok')return L.err(res,403,me&&me.st==='x'?'kick':'out');
  if(!M.on&&M.za==='1')return L.err(res,410,M.pz==='1'?'pack':'end');
  /* ---------- je suis là : temps restant, enregistrement, groupe ; l'organisateur voit qui attend ---------- */
  if(a==='mt_beat'){/* état du son et de l'image, sans nom ni adresse : sert à trouver une panne */if(b.d){const l=[c.slice(0,3),pid.slice(0,4),me.r,String(b.d).replace(/[^\w:=,. -]/g,'').slice(0,620)].join(' ');console.log('reunion',l);/* gardé 7 jours : une panne se raconte souvent le lendemain */L.pipe([['LPUSH','bf:mtd',now+' '+l],['LTRIM','bf:mtd','0','399'],['EXPIRE','bf:mtd','604800']]).catch(()=>{})}const F=await seen(c,M,pid,last);S[pid]=String(now);if(F&&F.all<=0){await sleep(c,M,'1');return L.err(res,410,'pack')}return L.ok(res,state(M,P,S,me,C,F))}
  if(a!=='mt_op')return L.err(res,400,'action');
  const boss=host||me.r==='h';if(!boss&&me.r!=='co')return L.err(res,403,'host');const op=String(b.op||''),to=String(b.p||''),X=P[to],save=(p,o)=>{P[p]=o;return['HSET',k.p,p,JSON.stringify(o)]};
  if(['ok','no','kick','role'].includes(op)&&!X)return L.err(res,404,'p');
  if(op==='ok')await L.pipe([save(to,{...X,st:'ok',o:now})]);
  else if(op==='okall'){const w=Object.keys(P).filter(p=>P[p].st==='w'&&alive(S,p));if(w.length)await L.pipe(w.map(p=>save(p,{...P[p],st:'ok',o:now})))}
  else if(op==='no')await L.pipe([save(to,{...X,st:'no',t:now})]);
  else if(op==='kick'){if(X.r==='h'||to===pid)return L.err(res,403,'host');await L.pipe([save(to,{...X,st:'x'}),['HSET',k.s,to,'0']]);if(X.cp&&X.cm){const kt=await kit();await cf('DELETE','/'+kt.app+'/meetings/'+X.cm+'/participants/'+X.cp).catch(()=>{})}}
  else if(op==='role'){if(!boss||X.r==='h'||!['co','p','v'].includes(b.v))return L.err(res,403,'host');await L.pipe([save(to,{...X,r:b.v})])}
  else if(op==='lock'){M.lock=b.v?'1':'0';await L.kv1('HSET',k.m,'lock',M.lock)}
  else if(op==='end'){if(!boss)return L.err(res,403,'host');await close(c,M,'fin');return L.ok(res,{end:1})}
  else if(op==='rec'){if(!C.rec)return L.err(res,403,'off');if(b.v){if(!M.rec){if(!(await L.kv1('SET','bf:mtrl:'+c,'1','NX','EX','8')))return L.err(res,409,'busy');const kt=await kit(),j=await cf('POST','/'+kt.app+'/recordings',{meeting_id:M.cf,max_seconds:Math.max(60,Math.round((endAt-now)/1000))});if(!j.data||!j.data.id)throw new Error('cf');M.rec=j.data.id;M.rt=String(now);await L.kv1('HSET',k.m,'rec',M.rec,'rt',M.rt,'hr','1')}}
    else if(!(await recOff(c,M)))return L.err(res,503,'cf')}
  else if(op==='grp'){if(!C.grp)return L.err(res,403,'off');const nb=Math.max(2,Math.min(10,Math.round(+b.v)||2)),W=Object.keys(P).filter(p=>P[p].st==='ok'&&alive(S,p)&&P[p].r!=='h');if(W.length<2)return L.err(res,400,'few');if(await L.limited('mtgr:'+c,30,86400))return L.err(res,429,'too_many');
    const n=Math.min(nb,W.length),ids=await Promise.all([...Array(n)].map((_,i)=>room(M,i+1)));for(let i=W.length-1;i>0;i--){const q=L.crypto.randomInt(0,i+1);[W[i],W[q]]=[W[q],W[i]]}
    const og=[...J(M.og,[]),...J(M.g,[])].slice(-60);M.g=JSON.stringify(ids);M.og=JSON.stringify(og);await L.pipe([['HSET',k.m,'g',M.g,'og',M.og],...W.map((p,i)=>save(p,{...P[p],gr:i%n+1}))])}
  else if(op==='move'){const gs=J(M.g,[]);if(!X||!gs.length)return L.err(res,404,'p');await L.pipe([save(to,{...X,gr:Math.max(0,Math.min(gs.length,Math.round(+b.v)||0))})])}
  else if(op==='back'){const W=Object.keys(P).filter(p=>P[p].gr);M.og=JSON.stringify([...J(M.og,[]),...J(M.g,[])].slice(-60));M.g='';await L.pipe([['HSET',k.m,'g','','og',M.og],...W.map(p=>save(p,{...P[p],gr:0}))])}
  else return L.err(res,400,'op');
  return L.ok(res,state(M,P,S,P[pid],C,C.pay?await MW.fund(M.by,C):null))}
const hostV=(M,P,S)=>({pp:crew(P,S),lock:M.lock==='1'?1:0});
/* temps restant : la durée permise, ou moins si les minutes du créateur finissent avant ; pk : ses minutes restantes, pour l'organisateur seul */
const lefts=(M,P,S,me,C,F)=>{const t=Math.max(0,Math.round((+M.on+C.dur*6e4-Date.now())/1000));if(!F)return{left:t};const q=Math.max(1,Object.keys(P).filter(p=>P[p].st==='ok'&&alive(S,p)).length);return{left:Math.min(t,Math.floor(F.all/q)),...(me.r==='h'?{pk:Math.floor(F.all/60)}:{})}};
const state=(M,P,S,me,C,F)=>{const ng=J(M.g,[]).length,h=me.r==='h'||me.r==='co',z=lefts(M,P,S,me,C,F);return{vr:VR,near:me.rx&&Object.keys(P).some(p=>P[p]!==me&&P[p].rx===me.rx&&P[p].st==='ok'&&alive(S,p)&&P[p].j!==me.j)?1:0,...z,rec:M.rec?1:0,r:me.r,gr:ng?me.gr||0:0,ng,nx:h?5:F?Math.max(5,Math.min(ng?8:30,z.left)):ng?8:30,...(h?hostV(M,P,S):{})}};
/* ---------- après la réunion : enregistrements, texte et résumé (gardés 7 jours par Cloudflare ; le texte reste 30 jours ici) ---------- */
async function txtOf(u){const x=new URL(String(u));if(x.protocol!=='https:'&&!API().startsWith('http://'))return'';const r=await fetch(x,{signal:AbortSignal.timeout(15000)});if(!r.ok)return'';return(await r.text()).slice(0,1500000)}
/* le texte arrive en JSON ou en tableau CSV selon la version du service */
function lines(raw){const j=J(raw,null),A=Array.isArray(j)?j:j&&(j.transcript||j.transcripts||j.segments||j.data);if(Array.isArray(A))return A.map(x=>({n:s(x.name||x.speaker||x.participant_name||(x.peerData&&x.peerData.displayName),40),x:s(x.transcript||x.text||x.sentence,1200)})).filter(x=>x.x);
  const rows=[];let row=[],q=false,v='';for(let i=0;i<raw.length;i++){const ch=raw[i];if(q){if(ch==='"'){if(raw[i+1]==='"'){v+='"';i++}else q=false}else v+=ch}else if(ch==='"')q=true;else if(ch===','){row.push(v);v=''}else if(ch==='\n'){row.push(v.replace(/\r$/,''));rows.push(row);row=[];v=''}else v+=ch}if(v||row.length){row.push(v);rows.push(row)}
  if(!rows.length)return[];const hd=rows[0].map(x=>x.trim().toLowerCase()),ti=hd.findIndex(x=>/^(transcript|text|sentence)$/.test(x)),ni=hd.findIndex(x=>/name|speaker/.test(x)),has=ti>=0;
  return(has?rows.slice(1):rows).map(r=>({n:s(has?(ni>=0?r[ni]:''):r.length>=2?r[r.length-2]:'',40),x:s(has?r[ti]:r[r.length-1],1200)})).filter(x=>x.x)}
async function results(c,M,res){const o={...pubM(c,M),recs:[],tx:[],sum:'',wait:0,now:Date.now()};if(!M.cf)return L.ok(res,o);if(await L.limited('mtres:'+c,400,3600))return L.err(res,429,'too_many');const k=await kit(),A='/'+k.app;
  if(M.hr){try{const r=await cf('GET',A+'/recordings?meeting_id='+M.cf+'&per_page=20&sort_order=DESC');o.recs=(r.data||[]).filter(x=>x&&x.status!=='ERRORED').map(x=>({t:Date.parse(x.started_time||x.invoked_time)||0,d:Math.round(+x.recording_duration||0),z:+x.file_size||0,ok:x.status==='UPLOADED'&&/^https:\/\//.test(String(x.download_url||''))?1:0,u:x.status==='UPLOADED'&&/^https:\/\//.test(String(x.download_url||''))?x.download_url:''}))}catch(e){o.ko=1}}
  if(M.tr==='1'){const kept=J(await L.kv1('GET','bf:mtr:'+c),null);let F=kept||{};try{const r=await cf('GET',A+'/sessions?associated_id='+M.cf+'&per_page=5&sort_by=createdAt&sort_order=DESC'),L0=(r.data&&r.data.sessions||[]).filter(x=>x&&x.status==='ENDED'),x=L0[0];
      if(x&&(F.id!==x.id||!F.sum||!(F.tx||[]).length)){const N={id:x.id,tx:F.id===x.id?F.tx||[]:[],sum:F.id===x.id?F.sum||'':''},late=Date.now()-(Date.parse(x.ended_at)||0)>36e5;
        if(!N.tx.length)try{const t=await cf('GET',A+'/sessions/'+x.id+'/transcript?format=JSON');if(t.data&&t.data.transcript_download_url)N.tx=lines(await txtOf(t.data.transcript_download_url)).slice(0,3000)}catch(e){}
        if(!N.sum)try{const z=await cf('GET',A+'/sessions/'+x.id+'/summary'),u=z.data&&(z.data.summaryDownloadUrl||z.data.summary_download_url);if(u)N.sum=(await txtOf(u)).slice(0,20000)}catch(e){}
        if(!N.sum&&N.tx.length&&await L.kv1('SET','bf:mtsum:'+x.id,'1','NX','EX','900'))await cf('POST',A+'/sessions/'+x.id+'/summary').catch(()=>{});
        if(N.tx.length||N.sum||F.id!==x.id)F=N;if(N.tx.length||N.sum)await L.kv1('SET','bf:mtr:'+c,JSON.stringify(N),'EX',String(KEEP));if(!late&&(!N.tx.length||!N.sum))o.wait=1}
      else if(!x&&M.end&&Date.now()-+M.end<36e5)o.wait=1}catch(e){if(!kept)o.ko=1}o.tx=F.tx||[];o.sum=F.sum||''}
  return L.ok(res,o)}
/* ---------- toutes les 5 minutes : ferme les salles oubliées, rappelle les réunions prévues ---------- */
async function sweep(){const now=Date.now();if(!(await L.kv1('SET','bf:mtsw','1','NX','EX','110')))return;const live=await L.kv1('ZRANGE','bf:mtlive','0','-1')||[],C=cfg();
  for(const c of live.slice(0,200)){try{const D=await load(c);if(!D){await L.kv1('ZREM','bf:mtlive',c);continue}if(!ready())break;if(D.M.end||!C.on)await close(c,D.M,'off');else if(!(await idle(c,D.M,D.S))){if(now>+D.M.on+C.dur*6e4)await close(c,D.M,'time');else if(C.pay&&(await MW.fund(D.M.by,C)).all<=0)await sleep(c,D.M,'1')}}catch(e){console.error('reunion',e&&e.message)}}
  if(process.env.VERCEL_ENV&&process.env.VERCEL_ENV!=='production')return;
  const soon=await L.kv1('ZRANGEBYSCORE','bf:mtat','-inf',String(now+10*6e4))||[];for(const c of soon.slice(0,100)){if(!+(await L.kv1('ZREM','bf:mtat',c))||!C.on)continue;const M=hOf(await L.kv1('HGETALL',K(c).m));if(!M.by||M.end||+M.at<now-9e5)continue;
    const m={title:'🎥 '+M.t,body:'Votre réunion commence dans quelques minutes. Touchez pour ouvrir la salle.',tag:'mt-'+c,kind:'cli',...(M.by[0]==='s'?{url:'/pro#bfr='+c}:M.ap==='r'?{url:'/reunion?r='+c}:require('./_pers.js').url('#bfr='+c))};try{await PU.pushTo(M.by.slice(2),m,M.by[0]==='s'?'bf:spush':'bf:mpush')}catch(e){}}}
/* ---------- super administrateur ---------- */
async function admin(a,b,res){
  if(a==='mt_give'){const r=await MW.give(b,res);if(r!==null)return r;a='mt_get'}
  if(a==='mt_get'||a==='mt_set'){if(a==='mt_set'){const M0=J(await L.kv1('GET','bf:money'),{}),c=full({...DEF,...(isO(M0.meet)?M0.meet:{})});if(isO(b.apps))for(const k of APPS)if(b.apps[k]!=null)c.apps[k]=!!b.apps[k];for(const k of BOOL)if(b[k]!=null)c[k]=!!b[k];for(const k in NUM)if(b[k]!=null&&isFinite(+b[k]))c[k]=Math.max(NUM[k][0],Math.min(NUM[k][1],Math.round(+b[k])));
      if(['list','paid','shops','all'].includes(b.who))c.who=b.who;if(Array.isArray(b.list))c.list=[...new Set(b.list.map(String).filter(x=>/^[\w-]{4,40}$/.test(x)))].slice(0,500);if(Array.isArray(b.packs))c.packs=MW.fix(b.packs);M0.meet=c;await L.kv1('SET','bf:money',JSON.stringify(M0))}await L.money(true);
    if(a==='mt_set'&&b.on===false){await L.kv1('DEL','bf:mtsw');if(ready())await sweep()}
    const U=hOf(await L.kv1('HGETALL','bf:mtu:'+mon())),ids=await L.kv1('ZREVRANGE','bf:mtlive','0','49')||[],live=[];for(const c of ids){const D=await load(c);if(D&&D.M.on&&!D.M.end)live.push({c,t:D.M.t,n:D.M.n,on:+D.M.on,k:D.M.k,rec:D.M.rec?1:0,p:crew(D.P,D.S).filter(x=>x.st==='ok').length})}
    const top=Object.keys(U).filter(x=>x.startsWith('o:')).map(x=>({by:x.slice(2),m:Math.round(+U[x]/60)})).sort((x,y)=>y.m-x.m).slice(0,10);for(const x of top)x.n=x.by[0]==='s'?s(((await L.getShop(x.by.slice(2)))||{}).name,60):s(((await require('./_pers.js').cardOf(x.by.slice(2)))||{}).nm,60);
    return L.ok(res,{cfg:cfg(),acc:ACC()?1:0,key:TOK()?1:0,use:{m:Math.round((+U.s||0)/60),rec:Math.round((+U.rec||0)/60),n:+U.n||0},live,top,pay:await MW.stats(U),now:Date.now()})}
  if(a==='mt_diag')return L.ok(res,{l:await L.kv1('LRANGE','bf:mtd','0','399')||[]});
  if(a==='mt_test'){if(!ready())return L.ok(res,{ok:0,why:TOK()?'acc':'key'});KIT=null;let id='';try{const C=cfg();for(const r of['h','p','v'])await role(r,C);const k=await kit();id=await room({t:'Essai',tr:'0'});const j=await cf('POST','/'+k.app+'/meetings/'+id+'/participants',{name:'Essai',preset_name:await role('p',C),custom_participant_id:'essai'});return L.ok(res,{ok:j.data&&j.data.token?1:0})}
    catch(e){if(e.cf===404)await L.kv1('DEL','bf:mtk');return L.ok(res,{ok:0,why:e.cf===401||e.cf===403?'right':'cf',st:e.cf||0,msg:e.msg||''})}finally{if(id)await shut(id).catch(()=>{})}}
  if(a==='mt_stop'){const c=codeOf(b.r),D=c&&await load(c);if(!D)return L.err(res,404,'room');await close(c,D.M,'off');return L.ok(res,{ok:1})}
  return L.err(res,400,'action')}
/* ce que les applications doivent savoir : bouton « Réunions » caché (0), pour cette boutique (1), pour toute personne (2) */
const flag=(sid,app)=>{const C=cfg();return!C.on?0:sid?(C.apps.p&&(C.who!=='list'||C.list.includes(sid))?1:0):C.apps[app]?2:0};
/* une boutique qui a encore des minutes achetées garde le bouton (relu une fois par minute au plus) */
const FL=new Map();
async function flagOf(sid,app){const f=flag(sid,app),C=cfg();if(f||!C.on||!C.pay||!C.apps.p||!sid)return f;let x=FL.get(sid);if(!x||Date.now()-x.t>6e4){if(FL.size>2000)FL.clear();x={t:Date.now(),v:await MW.bal('s:'+sid)>=60?1:0};FL.set(sid,x)}return x.v}
module.exports={act,admin,cfg,flag,flagOf,appOf,pers,sweep,lines};
