/* Boutique Facile · livreurs, suivi des commandes et litiges · © 2026 MESMIN — Tous droits réservés
   - la boutique (code administrateur) crée et retire ses livreurs ;
   - le livreur (code livreur) voit les courses qui lui sont confiées, part en livraison et confirme la remise avec le code ou le QR du client ;
   - le client (jeton de sa commande) signale un problème : il apparaît chez la boutique et dans la console super administrateur. */
const L=require('./_lib.js'),PU=require('./_push.js'),AL=require('./_alerts.js'),CW=require('./_cw.js');
const isO=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const s=(x,n)=>String(x==null?'':x).replace(/[\u0000-\u001f]/g,' ').trim().slice(0,n);
const ipOf=req=>String(req.headers['x-forwarded-for']||'').split(',')[0].trim()||'ip';
const CR=require('./_cour.js'),{newCode,cKey}=CR;
const cleanCode=c=>String(c||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
/* une étape de la commande : quoi, quand, par qui */
const step=(o,st,by,n)=>{o.h=Array.isArray(o.h)?o.h:[];o.h.push({st,t:Date.now(),by:s(by,60),...(n?{n:s(n,160)}:{})});if(o.h.length>40)o.h=o.h.slice(-40)};
/* la boutique liée à un code de synchronisation */
async function shopOfKey(k){if(!/^[A-Z2-9]{20}$/.test(String(k||'')))return null;const ko=await L.keyOf(k);if(!ko)return null;
  const sid=await L.kv1('HGET','bf:nsmap',ko.ns);if(!sid)return null;const r=await L.getShop(sid);if(!r)return null;return{ns:ko.ns,role:ko.r,sid,r}}
async function courOf(c){c=cleanCode(c);if(c.length!==10)return null;const v=await L.kv1('HGET','bf:cour',cKey(c));if(!v)return null;try{const o=JSON.parse(v);return o&&o.cid&&!o.x?o:null}catch(e){return null}}
const pubCour=x=>({id:x.cid,...(x.ind?{ind:x.ind}:{}),name:x.name,tel:x.tel||'',t:x.t,...(x.pl?{pl:x.pl}:{}),...(x.phv?{ph:phUrl(x)}:{})});
/* photo du livreur (servie comme une image) et note donnée par les clients */
const phUrl=x=>x&&x.phv?'/api/ops?a=cph&id='+encodeURIComponent(x.cid)+'&v='+x.phv:'';
async function rates(ids){const out={};if(!ids.length)return out;const v=await L.kv1('HMGET','bf:crt',...ids)||[];ids.forEach((id,i)=>{try{const o=JSON.parse(v[i]||'null');if(o&&o.n>0)out[id]={n:o.n,a:Math.round(o.s/o.n*10)/10}}catch(e){}});return out}
/* argent encaissé en espèces par ce livreur, pas encore rendu à la boutique (commandes remises, pas encore encaissées par la boutique) */
const cashOf=(O,cid)=>((O&&O.list)||[]).filter(o=>isO(o)&&o.st==='remise'&&isO(o.rem)&&o.rem.cid===cid&&o.rem.pay!=='mobile'&&!isO(o.vers)).reduce((a,o)=>a+(+o.rem.amt||+o.total||0),0);
const IMG_RE=/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/;
async function cList(ns){const all=await L.kv1('HGETALL',ns+':cour')||[],out=[];for(let i=0;i<all.length;i+=2){try{const x=JSON.parse(all[i+1]);if(x&&!x.x)out.push(x)}catch(e){}}return out.sort((a,b)=>a.t-b.t)}
async function orders(ns,sid){const v=await L.kv1('HGET',ns+':d',sid+'_orders');try{return JSON.parse(v||'null')||{list:[]}}catch(e){return{list:[]}}}
async function shopName(ns,sid){try{const T=JSON.parse(await L.kv1('HGET',ns+':d','team')||'null');const h=T&&T.shop;return{name:s(h&&h.name,80),tel:h&&h.tel?s(((h.telCode||'')+' '+h.tel).trim(),30):'',cur:s(h&&h.cur||'XOF',4),cmax:Math.max(0,Math.round(+(h&&isO(h.mk)&&h.mk.cmax)||0))}}catch(e){return{name:'',tel:'',cur:'XOF',cmax:0}}}
/* ce que voit le livreur d'une commande : jamais le code du client */
const courOrder=o=>({need:(()=>{try{const x=['acceptee','prete','livraison'].includes(o.st)?CW.cut(o):null;return x?x.amt:0}catch(e){return 0}})(),id:o.id,no:o.no,t:o.t,st:o.st,client:{name:s(o.client&&o.client.name,60),tel:require('./_msg.js').hide()?'':s(o.client&&o.client.tel,30),adr:s(o.client&&o.client.adr,160)},note:s(o.note,240),
  items:(o.items||[]).map(i=>({name:i.name,qty:i.qty,unit:i.unit,price:i.price})),sub:o.sub,fee:o.fee,km:o.km,pos:isO(o.cpos)?{lat:+o.cpos.lat,lng:+o.cpos.lng}:null,total:o.total,h:(o.h||[]).slice(-12),rem:o.rem||null,
  ok:isO(o.cour)&&o.cour.ok?o.cour.ok:0,lsale:isO(o.lsale)?{no:s(o.lsale.no,20),t:+o.lsale.t||0,...(isO(o.lsale.stamp)?{stamp:o.lsale.stamp}:{}),...(o.lsale.sg?{sg:1}:{})}:null,cw:isO(o.cw)?{amt:+o.cw.amt||0,ca:+o.cw.ca||0,da:+o.cw.da||0,keep:o.cw.keep?1:0}:null,arr:o.arr||0,cash:o.cash||null,done:o.done||0,ready:+o.ready||0,vers:isO(o.vers)?{t:+o.vers.t||0,ref:s(o.vers.ref,40)}:null,relay:isO(o.relay)?o.relay:null,slot:isO(o.slot)?o.slot:null,for:isO(o.for)?o.for:null,grp:o.grp||'',rep:isO(o.rep)?{a:o.rep.a?1:0,p:o.rep.p?1:0}:null});
const MINE_ST=['acceptee','prete','livraison','remise'];
/* état du livreur : disponible ou en pause (bf:cst), dernière connexion (bf:cseen), dernière position pendant une livraison (bf:cpos) */
const POS_FRESH=15*6e4;
async function cState(ids){if(!ids.length)return{};const[a,b,c,d]=await L.pipe([['HMGET','bf:cst',...ids],['HMGET','bf:cseen',...ids],['HMGET','bf:cpos',...ids],['HMGET','bf:cpush',...ids]]),out={},now=Date.now();
  ids.forEach((id,i)=>{let st=null,pos=null;try{st=JSON.parse(a[i]||'null')}catch(e){}try{pos=JSON.parse(c[i]||'null')}catch(e){}
    let np=0;try{np=(JSON.parse(d[i]||'[]')||[]).length}catch(e){}out[id]={on:st?!!st.on:true,seen:+b[i]||0,pos:pos&&now-pos.t<POS_FRESH?pos:null,push:np}});return out}
module.exports=async(req,res)=>{if(L.KV_URL&&L.KV_TOK)await L.money().catch(()=>{});
  res.setHeader('Cache-Control','no-store');
  if(!L.KV_URL||!L.KV_TOK)return L.err(res,503,'not_configured');
  /* rappels des alertes : appelé toutes les 5 minutes par la tâche planifiée (sans effet s'il a tourné il y a moins de 2 minutes) */
  if(String((req.query&&req.query.a)||'')==='tick'||(req.method==='POST'&&L.body(req).a==='tick')){try{await require('./_meet.js').sweep()}catch(e){console.error('reunion',e&&e.message)}try{await require('./_ride.js').sweep()}catch(e){console.error('courses',e&&e.message)}try{await require('./_flotte.js').sweep()}catch(e){console.error('flotte',e&&e.message)}try{return L.ok(res,await AL.tick())}catch(e){return L.err(res,500,'server')}}
  /* photo d'un livreur (affichée au client pendant le suivi et à la boutique) */
  if(req.method==='GET'&&String((req.query&&req.query.a)||'')==='cph'){try{const id=String(req.query.id||'');if(!/^c[0-9a-f]{12}$/.test(id))return L.err(res,400,'id');const d=await L.kv1('GET','bf:cph:'+id);const m=String(d||'').match(IMG_RE);if(!m)return L.err(res,404,'img');
    const buf=Buffer.from(m[2],'base64');res.statusCode=200;res.setHeader('Content-Type','image/'+m[1]);res.setHeader('Cache-Control','public, max-age=31536000, immutable');res.end(buf);return}catch(e){return L.err(res,500,'server')}}
  if(req.method!=='POST')return L.err(res,405,'method');
  try{const b=L.body(req),a=String(b.a||''),ip=ipOf(req);
    /* conducteurs en ligne, courses de A à B (colis et personnes) */
    if(a.startsWith('r_'))return await require('./_ride.js').api(a,b,req,res);
    /* gestion de flotte : parc, contrats, versements (api/_flotte.js) */
    if(String((req.query&&req.query.a)||'')==='f_trk')return await require('./_flotte.js').track(req,res);
    if(a.startsWith('f_'))return await require('./_flotte.js').api(a,b,req,res);
    /* ---------- boutique : gestion des livreurs (administrateur seulement) ---------- */
    /* ---------- boutique : état des livreurs en direct, alerte d'une nouvelle course (administrateur ou vendeur) ---------- */
    if(a==='cstat'||a==='cping'){const S=await shopOfKey(b.k);if(!S)return L.err(res,403,'key');const CL=await cList(S.ns);
      if(a==='cstat'){const st=await cState(CL.map(x=>x.cid)),R=await rates(CL.map(x=>x.cid)),on=CW.cfg().on,B=on?await CW.bals(CL.map(x=>CW.widOf(x))):{};const PR=await require('./_ride.js').presOf(CL.map(x=>x.ind).filter(Boolean));return L.ok(res,{list:CL.map(x=>({...pubCour(x),...(x.ind&&PR[x.ind]?{ride:PR[x.ind]}:{}),...st[x.cid],...(R[x.cid]?{rt:R[x.cid]}:{}),...(on?{cwlow:CW.okBal(B[CW.widOf(x)]||0,0)?0:1}:{})})),now:Date.now()})}
      if(await L.limited('cping:'+S.ns,300,86400))return L.err(res,429,'too_many');const x=CL.find(c=>c.cid===String(b.cid||''));if(!x)return L.err(res,404,'cour');
      const O=await orders(S.ns,S.sid),o=(O.list||[]).find(z=>isO(z)&&z.id===String(b.oid||''));if(!o||!isO(o.cour)||o.cour.id!==x.cid)return L.ok(res,{sent:-2});/* pas encore enregistrée : l'alerte partira à l'enregistrement */
      let n=0;try{n=await AL.courNew(S.ns,S.sid,o)}catch(e){}
      /* -1 : le téléphone du livreur a déjà été prévenu à l'enregistrement de la course */
      if(n===-3)return L.ok(res,{sent:0,cw_low:1});
      return L.ok(res,{sent:n})}
    /* ---------- boutique : ce téléphone reçoit les alertes des commandes (propriétaire ou vendeur) ---------- */
    if(a==='spsub'){const S=await shopOfKey(b.k);if(!S)return L.err(res,403,'key');if(await L.limited('sps:'+S.ns,60,86400))return L.err(res,429,'too_many');
      const okS=await PU.addSub(S.sid,b.sub,'bf:spush',{r:S.role,who:s(b.who,40)});if(!okS)return L.err(res,400,'sub');
      if(b.test){try{await AL.toShop(S.sid,{title:'🔔 Alertes activées',body:'Ce téléphone sonnera à chaque nouvelle commande en ligne, même application fermée.',tag:'test',url:'/pro'})}catch(e){}}
      return L.ok(res,{ok:true})}
    if(a==='sptest'){const S=await shopOfKey(b.k);if(!S)return L.err(res,403,'key');if(await L.limited('spt:'+S.ns,30,3600))return L.err(res,429,'too_many');
      let n=0;try{n=await AL.toShop(S.sid,{title:'🔔 Essai des alertes',body:'Si vous lisez ceci, ce téléphone est prêt à recevoir les commandes.',tag:'test',url:'/pro'})}catch(e){}return L.ok(res,{sent:n})}
    /* ---------- livreurs indépendants : annuaire où les boutiques les trouvent ---------- */
    /* mentions légales, droits sur les données, suppression du compte (api/_legal.js) */
    if(typeof a==='string'&&a.startsWith('lg_'))return await require('./_legal.js').api(a,b,req,res);
    if(a==='ireg'||a==='iget'||a==='idel'){if(await L.limited('ir:'+ip,30,3600))return L.err(res,429,'too_many');const dg=String(b.tel||'').replace(/\D/g,'').replace(/^00/,'');if(dg.length<8||dg.length>15)return L.err(res,400,'tel');
      const pin=String(b.pin||'');if(!/^\d{4,6}$/.test(pin))return L.err(res,400,'pin');const h=L.sha('indep:'+dg);let r=null;try{r=JSON.parse(await L.kv1('HGET','bf:indep',h)||'null')}catch(e){}
      if(r){if(await L.limited('irf:'+h,8,3600))return L.err(res,429,'locked');if(!L.same(r.pin.h,L.pwHash(pin,r.pin.s)))return L.err(res,401,'pin');await L.kv1('DEL','bf:rl:irf:'+h)}else if(a!=='ireg')return L.err(res,404,'none');else if(L.weakPw(pin,dg))return L.err(res,400,'weak');
      if(a==='idel'){if(await require('./_legal.js').rideBusy(h))return L.err(res,409,'cmd');await L.kv1('HDEL','bf:indep',h);await require('./_ride.js').forget(h);return L.ok(res,{ok:true})}
      if(a==='ireg'){const was=r?{name:r.name,veh:r.veh,pl:r.pl}:null,name=s(b.name,60);if(name.length<2)return L.err(res,400,'name');const salt=r?r.pin.s:L.rnd(8);
        r={...(r||{}),h,name,tel:s(b.tel,30).replace(/[^\d+ ]/g,''),city:s(b.city,60),country:s(b.country,40),zone:s(b.zone,160),pl:s(b.pl,20).toUpperCase(),veh:['moto','velo','voiture','tricycle','trip','pied'].includes(b.veh)?b.veh:'moto',on:b.on!==false,pin:r?r.pin:{s:salt,h:L.pwHash(pin,salt)},t:(r&&r.t)||Date.now(),u:Date.now(),cids:(r&&r.cids)||[]};
        if(r.city.length<2)return L.err(res,400,'city');await L.kv1('HSET','bf:indep',h,JSON.stringify(r));await require('./_ride.js').changed(h,was,r)}
      const R=await rates(r.cids||[]),rt=Object.values(R).reduce((a,x)=>({n:a.n+x.n,s:a.s+x.a*x.n}),{n:0,s:0});return L.ok(res,{me:{name:r.name,tel:r.tel,city:r.city,country:r.country,zone:r.zone,pl:r.pl,veh:r.veh,on:r.on,shops:(r.cids||[]).length,rt:rt.n?{n:rt.n,a:Math.round(rt.s/rt.n*10)/10}:null}})}
    if(a==='ilist'){const S=await shopOfKey(b.k);if(!S)return L.err(res,403,'key');if(S.role!=='a')return L.err(res,403,'role');if(await L.limited('il:'+S.ns,120,3600))return L.err(res,429,'too_many');
      let T=null;try{T=JSON.parse(await L.kv1('HGET',S.ns+':d','team')||'null')}catch(e){}const h0=(T&&T.shop)||{},nm=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim(),city=nm(h0.city),ctry=nm(h0.country);
      const all=await L.kv1('HGETALL','bf:indep')||[],L0=[];for(let i=0;i<all.length;i+=2){try{const r=JSON.parse(all[i+1]);if(r&&r.on!==false&&(!ctry||!r.country||nm(r.country)===ctry))L0.push(r)}catch(e){}}
      const PR=await require('./_ride.js').presOf(L0.map(r=>r.h));
      const ids=[...new Set(L0.flatMap(r=>r.cids||[]))],R=await rates(ids),mine=new Set((await cList(S.ns)).map(x=>x.ind).filter(Boolean));
      const out=L0.map(r=>{const rt=(r.cids||[]).reduce((a,c)=>R[c]?{n:a.n+R[c].n,s:a.s+R[c].a*R[c].n}:a,{n:0,s:0});return{ind:r.h,name:r.name,tel:r.tel,city:r.city,zone:r.zone,pl:r.pl,veh:r.veh,shops:(r.cids||[]).length,rt:rt.n?{n:rt.n,a:Math.round(rt.s/rt.n*10)/10}:null,here:city&&nm(r.city)===city?1:0,mine:mine.has(r.h)?1:0,...(PR[r.h]||{})}})
        .sort((x,y)=>(y.on||0)-(x.on||0)||y.here-x.here||((y.rt&&y.rt.a)||0)-((x.rt&&x.rt.a)||0)||y.shops-x.shops).slice(0,100);return L.ok(res,{list:out})}
    /* livreur demandé par le client pour sa commande : la boutique le retrouve dans l'annuaire, ou parmi ses livreurs */
    /* la boutique ne trouve pas de livreur : elle demande de l'aide au Super admin (console « Courses A→B ») */
    if(a==='chelp'){const S=await shopOfKey(b.k);if(!S)return L.err(res,403,'key');if(L.isRO(S.r))return L.err(res,403,'ro');const oid=String(b.oid||'');if(!/^[\w-]{4,40}$/.test(oid))return L.err(res,400,'order');if(await L.limited('chp:'+S.ns,30,3600))return L.err(res,429,'too_many');
      const o=((await orders(S.ns,S.sid)).list||[]).find(x=>isO(x)&&x.id===oid);if(!o)return L.err(res,404,'order');const D=require('./_disp.js');if(!D.waits(o))return L.err(res,409,'state');await D.help(S.sid,o,(await shopName(S.ns,S.sid)).name,'ask');return L.ok(res,{ok:true})}
    if(a==='ipick'){const S=await shopOfKey(b.k);if(!S)return L.err(res,403,'key');const RD=require('./_ride.js'),h=await RD.indOf(b.pid);if(!h)return L.err(res,404,'cour');let r=null;try{r=JSON.parse(await L.kv1('HGET','bf:indep',h)||'null')}catch(e){}if(!r)return L.err(res,404,'cour');
      const m=(await cList(S.ns)).find(x=>x.ind===h);return L.ok(res,{ind:h,name:r.name,tel:r.tel,cid:m?m.cid:'',...((await RD.presOf([h]))[h]||{})})}
    if(a==='clist'||a==='cadd'||a==='cdel'||a==='cnew'){const S=await shopOfKey(b.k);if(!S)return L.err(res,403,'key');if(S.role!=='a')return L.err(res,403,'role');
      if(a==='clist'){const CL=await cList(S.ns),R=await rates(CL.map(x=>x.cid)),O=await orders(S.ns,S.sid);return L.ok(res,{list:CL.map(x=>({...pubCour(x),...(R[x.cid]?{rt:R[x.cid]}:{}),cash:cashOf(O,x.cid)}))})}
      if(await L.limited('cour:'+S.ns,60,86400))return L.err(res,429,'too_many');
      if(a==='cadd'){const name=s(b.name,60),tel=s(b.tel,30).replace(/[^\d+ ]/g,'');if(name.length<2)return L.err(res,400,'name');
        if((await cList(S.ns)).length>=50)return L.err(res,409,'max');
        const{x,code}=await CR.add(S,{name,tel,ind:b.ind},async()=>(await shopName(S.ns,S.sid)).name);return L.ok(res,{cour:pubCour(x),code})}
      const raw=await L.kv1('HGET',S.ns+':cour',String(b.cid||''));if(!raw)return L.err(res,404,'cour');const x=JSON.parse(raw);
      if(a==='cdel'){await L.pipe([['HDEL','bf:cour',x.kh],['HDEL',S.ns+':cour',x.cid],['HDEL','bf:cpush',x.cid],['HDEL','bf:cst',x.cid],['HDEL','bf:cpos',x.cid]]);return L.ok(res,{ok:true})}
      /* nouveau code : l'ancien ne marche plus */
      const code=newCode(),kh=cKey(code),old=x.kh;x.kh=kh;await L.pipe([['HDEL','bf:cour',old],['HSET','bf:cour',kh,JSON.stringify(x)],['HSET',S.ns+':cour',x.cid,JSON.stringify(x)]]);return L.ok(res,{cour:pubCour(x),code})}
    /* ---------- messagerie et appels (client, boutique, livreur) ---------- */
    if(a.startsWith('ms_'))return await require('./_msg.js').act(a,b,req,res);
    /* contacts entre toutes les personnes : numéro vérifié, demandes, blocage */
    if(a.startsWith('mp_'))return await require('./_pers.js').act(a,b,req,res);
    /* réunions vidéo à plusieurs (page /reunion) */
    if(a.startsWith('mt_')){try{return await require('./_meet.js').act(a,b,req,res)}catch(e){if(e&&(e.cf||['cf','kit'].includes(e.message)))return L.err(res,503,'cf');throw e}}
    /* ---------- livreur ---------- */
    if(a==='vapid'){const V=await PU.vapid();return L.ok(res,{key:V.pub})}
    if(['login','list','take','deliver','fail','ok','no','arrive','avail','pos','psub','orep','prof','vers','grp','cw','cwtop','cwpay','csig','linv'].includes(a)){
      if(await L.limited('cl:'+ip,120,900))return L.err(res,429,'too_many');
      const C=await courOf(b.c);if(!C){await L.limited('clbad:'+ip,30,900);return L.err(res,403,'code')}
      const r=await L.getShop(C.sid);if(!r||r.ns!==C.ns)return L.err(res,403,'code');const sh=await shopName(C.ns,C.sid);
      const me={id:C.cid,name:C.name,tel:C.tel||'',shop:sh.name,stel:sh.tel,sid:C.sid,cur:sh.cur,pl:C.pl||'',ph:phUrl(C),cmax:sh.cmax,rt:(await rates([C.cid]))[C.cid]||null,...(require('./_linv.js').on()?{linv:1}:{}),...(C.sgv?{sg:{v:C.sgv,auto:C.sga?1:0}}:{})},W=CW.widOf(C);
      /* portefeuille (seulement s'il est allumé par le super administrateur) */
      if(['login','list','cw','cwtop','cwpay','take','ok'].includes(a))try{me.cw=await CW.pub(W);if(me.cw&&(a==='login'||a==='list'))await CW.seen(W,C,sh.name)}catch(e){me.cw=null}
      if(a==='login'){const st=await cState([C.cid]);me.on=st[C.cid].on;return L.ok(res,{me})}
      if(a==='list'){try{await AL.tick()}catch(e){}const O=await orders(C.ns,C.sid),now=Date.now(),st=await cState([C.cid]);me.on=st[C.cid].on;
        /* courses en cours, et historique des 30 derniers jours */
        const list=(O.list||[]).filter(o=>isO(o)&&isO(o.cour)&&o.cour.id===C.cid&&o.mode==='livraison'&&(MINE_ST.includes(o.st)||(o.st==='livree'&&now-(o.done||o.t)<30*L.DAY))).map(courOrder).sort((x,y)=>x.t-y.t).slice(-200);
        await L.kv1('HSET','bf:cseen',C.cid,String(now));me.cash=cashOf(O,C.cid);return L.ok(res,{me,list,ro:L.isRO(r),now})}
      if(a==='cw'){if(!me.cw)return L.err(res,403,'off');const M=L.moneyNow();return L.ok(res,{me,hist:await CW.history(W),pend:await CW.pending(W),momo:M.momo&&M.momo.on&&M.momo.num?{name:M.momo.name,num:M.momo.num,holder:M.momo.holder}:null})}
      if(a==='cwtop'){if(!me.cw)return L.err(res,403,'off');if(await L.limited('cwt:'+W,10,86400))return L.err(res,429,'too_many');const x=await CW.topAsk(W,C,sh.name,b);if(x.err)return L.err(res,400,x.err);return L.ok(res,{ok:true,pend:await CW.pending(W)})}
      /* recharge en ligne : le montant est choisi par le livreur, le solde n'est crédité qu'après la confirmation de FedaPay (api/_fedapay.js) */
      if(a==='cwpay'){if(!me.cw)return L.err(res,403,'off');if(!CW.fpOK())return L.err(res,403,'fp_off');const amt=Math.round(+b.amt||0);if(!(amt>=100&&amt<=1000000))return L.err(res,400,'amt');
        if(await L.limited('cwp:'+W,20,86400))return L.err(res,429,'too_many');
        const host=String(req.headers['x-forwarded-host']||req.headers.host||'').split(',')[0].trim();if(!/^[\w.-]+(:\d+)?$/.test(host))return L.err(res,400,'host');const proto=/^localhost(:\d+)?$/.test(host)?'http':'https';
        try{const j=await require('./_fedapay.js').startCw({sid:C.sid,wid:W,cid:C.cid,name:C.name,tel:C.tel,shop:sh.name,amt},proto+'://'+host);return L.ok(res,{url:j.url,amt:j.amt})}catch(e){return L.err(res,e.code==='amount'?400:502,e.code==='amount'?'amt':'fedapay')}}
      if(a==='avail'){const on=!!b.on;await L.kv1('HSET','bf:cst',C.cid,JSON.stringify({on,t:Date.now()}));me.on=on;return L.ok(res,{me})}
      if(a==='psub'){if(await L.limited('cps:'+C.cid,20,86400))return L.err(res,429,'too_many');const okS=await PU.addSub(C.cid,b.sub);if(!okS)return L.err(res,400,'sub');
        if(b.test){try{await PU.pushTo(C.cid,{title:'🔔 Alertes activées',body:'Vous serez prévenu à chaque nouvelle course de '+sh.name+'.',url:'/livreur',tag:'test'})}catch(e){}}return L.ok(res,{ok:true})}
      if(a==='pos'){const la=+b.lat,ln=+b.lng;if(!isFinite(la)||!isFinite(ln)||Math.abs(la)>90||Math.abs(ln)>180)return L.err(res,400,'pos');
        if(await L.limited('cpo:'+C.cid,200,3600))return L.err(res,429,'too_many');
        await L.kv1('HSET','bf:cpos',C.cid,JSON.stringify({lat:Math.round(la*1e5)/1e5,lng:Math.round(ln*1e5)/1e5,acc:Math.min(5000,Math.round(+b.acc||0)),t:Date.now()}));return L.ok(res,{ok:true})}
      /* repère de livraison (note vocale, photo du portail) d'une course confiée à ce livreur */
      if(a==='grp'){const g=String(b.g||'');if(!/^[0-9a-f]{16}$/.test(g))return L.err(res,400,'g');const O=await orders(C.ns,C.sid);if(!(O.list||[]).some(o=>isO(o)&&o.grp===g&&isO(o.cour)&&o.cour.id===C.cid))return L.err(res,403,'not_mine');
        const all=await L.kv1('HGETALL','bf:grp:'+g)||[],out=[];for(let i=0;i<all.length;i+=2){try{const x=JSON.parse(all[i+1]);if(x&&x.sid!==C.sid)out.push({name:x.name,tel:x.tel,city:x.city,no:x.no,mode:x.mode})}catch(e){}}return L.ok(res,{list:out})}
      if(a==='orep'){const oid=String(b.oid||'');if(!/^[\w-]{4,40}$/.test(oid))return L.err(res,400,'order');const O=await orders(C.ns,C.sid),o=(O.list||[]).find(x=>isO(x)&&x.id===oid);
        if(!o||!isO(o.cour)||o.cour.id!==C.cid)return L.err(res,403,'not_mine');const rp=await require('./_plus.js').repGet(C.sid,oid);if(!rp)return L.err(res,404,'rep');return L.ok(res,{rep:rp})}
      /* profil du livreur : photo et plaque de la moto, montrées au client pour qu'il sache qui arrive */
      /* signature du livreur : enregistrée une fois dans l'application (pré-signature), ajoutée toute seule à ses factures si « auto » */
      if(a==='csig'){if(await L.limited('csg:'+C.cid,30,86400))return L.err(res,429,'too_many');const LV=require('./_linv.js'),x={...C};
        if(b.get){const v=JSON.parse(await L.kv1('GET','bf:csig:'+C.cid)||'[]');return L.ok(res,{sig:v})}
        if(b.sig!==undefined){const v=LV.sigOk(b.sig);if(v.length){await L.kv1('SET','bf:csig:'+C.cid,JSON.stringify(v));x.sgv=L.sha(JSON.stringify(v)).slice(0,10);x.sga=1}else{await L.kv1('DEL','bf:csig:'+C.cid);delete x.sgv;delete x.sga}}
        if(b.auto!==undefined&&x.sgv)x.sga=b.auto?1:0;
        await L.pipe([['HSET','bf:cour',x.kh,JSON.stringify(x)],['HSET',x.ns+':cour',x.cid,JSON.stringify(x)]]);return L.ok(res,{sg:x.sgv?{v:x.sgv,auto:x.sga?1:0}:null})}
      /* signatures de la facture faite à la remise (gardées avec la vente, pas dans la commande) */
      if(a==='linv'){const oid=String(b.oid||''),O=await orders(C.ns,C.sid),o=(O.list||[]).find(x=>isO(x)&&x.id===oid);if(!o||!isO(o.lsale)||!isO(o.rem)||o.rem.cid!==C.cid)return L.err(res,404,'order');
        let sig=null;try{const M=JSON.parse(await L.kv1('HGET',C.ns+':d',C.sid+'_m'+String(o.lsale.m||''))||'null'),x=M&&Array.isArray(M.sales)&&M.sales.find(z=>isO(z)&&z.no===o.lsale.no);if(x&&isO(x.sig))sig=x.sig}catch(e){}
        return L.ok(res,{sig})}
      if(a==='prof'){if(await L.limited('cpf:'+C.cid,30,86400))return L.err(res,429,'too_many');const x={...C};
        if(b.pl!==undefined)x.pl=s(b.pl,20).toUpperCase();
        if(b.photo!==undefined){const d=String(b.photo||'');if(d){if(!IMG_RE.test(d)||d.length>220000)return L.err(res,400,'photo');await L.kv1('SET','bf:cph:'+C.cid,d);x.phv=L.sha(d).slice(0,10)}else{await L.kv1('DEL','bf:cph:'+C.cid);delete x.phv}}
        await L.pipe([['HSET','bf:cour',x.kh,JSON.stringify(x)],['HSET',x.ns+':cour',x.cid,JSON.stringify(x)]]);return L.ok(res,{me:{...me,pl:x.pl||'',ph:phUrl(x)}})}
      /* le livreur rend l'argent par Mobile Money : il donne la référence, la boutique vérifie puis encaisse */
      if(a==='vers'){const ids=(Array.isArray(b.oids)?b.oids:[]).map(String).filter(x=>/^[\w-]{4,40}$/.test(x)).slice(0,50),ref=s(b.ref,40);if(!ids.length)return L.err(res,400,'order');if(ref.length<4)return L.err(res,400,'ref');
        if(await L.limited('cvs:'+C.cid,30,86400))return L.err(res,429,'too_many');let n=0,amt=0,nos=[];
        const ok=await L.update(C.ns+':d',C.ns+':r',C.sid+'_orders',raw=>{let O;try{O=JSON.parse(raw||'null')}catch(e){O=null}if(!O||!Array.isArray(O.list))return;n=0;amt=0;nos=[];
          for(const o of O.list){if(!isO(o)||!ids.includes(o.id)||o.st!=='remise'||!isO(o.rem)||o.rem.cid!==C.cid||o.rem.pay==='mobile'||isO(o.vers))continue;o.vers={t:Date.now(),ref,how:'mobile',by:C.name};step(o,'vers',C.name+' (livreur)','Mobile Money · réf. '+ref);n++;amt+=+o.rem.amt||+o.total||0;nos.push(o.no)}
          return n?JSON.stringify(O):undefined});if(!ok)return L.err(res,503,'busy');if(!n)return L.err(res,409,'state');
        try{await AL.toShop(C.sid,{title:'💸 '+C.name+' a versé '+AL.money(amt,sh.cur),body:'Mobile Money · réf. '+ref+' · commande'+(nos.length>1?'s ':' ')+nos.join(', ')+'\nVérifiez le paiement puis encaissez.',tag:'vers-'+C.cid})}catch(e){}
        return L.ok(res,{n,amt})}
      if(L.isRO(r))return L.err(res,403,'ro');
      const oid=String(b.oid||'');if(!/^[\w-]{4,40}$/.test(oid))return L.err(res,400,'order');
      if(a==='deliver'&&await L.limited('cdv:'+C.sid+':'+oid,6,600))return L.err(res,429,'too_many');
      /* portefeuille trop bas : ni accepter, ni partir, ni remettre la commande au client (même une course déjà en route : le livreur recharge d'abord) */
      if((a==='take'||a==='ok')&&await require('./_flotte.js').stop(W))return L.err(res,409,'cw_low');
      if((a==='take'||a==='ok'||a==='deliver')&&CW.cfg().on){const O0=await orders(C.ns,C.sid),o0=(O0.list||[]).find(x=>isO(x)&&x.id===oid);if(o0&&(['acceptee','prete'].includes(o0.st)||(a==='deliver'&&o0.st==='livraison'))&&!(await CW.canTake(W,o0)))return L.err(res,409,'cw_low')}
      let why='',out=null,cwx=null;
      const done=await L.update(C.ns+':d',C.ns+':r',C.sid+'_orders',raw=>{cwx=null;why='';let O;try{O=JSON.parse(raw||'null')}catch(e){O=null}if(!O||!Array.isArray(O.list)){why='order';return}
        const o=O.list.find(x=>isO(x)&&x.id===oid);if(!o){why='order';return}if(!isO(o.cour)||o.cour.id!==C.cid){why='not_mine';return}
        const by=C.name+' (livreur)';
        if(a==='ok'){if(!['acceptee','prete','livraison'].includes(o.st)){why='state';return}if(o.cour.ok){out=o;return}o.cour.ok=Date.now();delete o.cref;step(o,'cacc',by)}
        else if(a==='no'){if(!['acceptee','prete'].includes(o.st)){why='state';return}const w=s(b.why,160);if(w.length<3){why='why';return}
          delete o.cour;o.cref={t:Date.now(),name:s(C.name,60),cid:C.cid,why:w};step(o,'cref',by,w)}
        else if(a==='take'){if(o.st==='livraison'){out=o;return}if(!['acceptee','prete'].includes(o.st)){why='state';return}if(sh.cmax>0&&cashOf(O,C.cid)>=sh.cmax){why='cash_max';return}if(!o.cour.ok){o.cour.ok=Date.now();step(o,'cacc',by)}o.st='livraison';delete o.arr;step(o,'livraison',by)}
        else if(a==='arrive'){if(o.st!=='livraison'){why='state';return}if(o.arr){out=o;return}o.arr=Date.now();step(o,'arrive',by)}
        else if(a==='fail'){if(o.st!=='livraison'){why='state';return}const w=s(b.why,160);if(w.length<3){why='why';return}o.st='prete';delete o.arr;step(o,'echec',by,w)}
        else{if(!['prete','livraison'].includes(o.st)){why=o.st==='remise'||o.st==='livree'?'already':'state';return}
          let code=String(b.code||'').trim(),how='code saisi';const m=code.match(/^BF1:([\w-]+):([\w-]+):(\d{4,8})$/);
          if(m){if(m[1]!==C.sid||m[2]!==oid){why='other';return}code=m[3];how='QR code'}code=code.replace(/\D/g,'');
          if(!code||!L.same(code,String(o.code||''))){why='bad_code';return}
          /* paiement à la livraison : le livreur indique comment le client a payé */
          const pay=b.pay==='mobile'?'mobile':'especes';
          o.st='remise';delete o.arr;o.rem={t:Date.now(),by:C.name,cid:C.cid,how,pay,amt:Math.round(+o.total||0)};
          /* portefeuille : Cauriva retient ses frais ; si le livreur les avance pour la boutique, il les garde sur l'argent rendu (espèces),
             ou la boutique les lui rend (le client a payé la boutique par Mobile Money) */
          cwx=CW.cut(o);if(cwx){o.cw={...cwx,w:W,t:Date.now()};if(cwx.keep&&pay!=='mobile')o.rem.amt=Math.max(0,o.rem.amt-cwx.amt)}else delete o.cw;step(o,'remise',by,how+' · '+(pay==='mobile'?'payé par Mobile Money':'payé en espèces'))}
        out=o;return JSON.stringify(O)});
      if(why)return L.err(res,why==='order'?404:409,why);if(!done||!out)return L.err(res,503,'busy');
      if(a==='deliver'||a==='fail'||a==='no')await L.kv1('HDEL','bf:cpos',C.cid);
      if(a==='deliver'&&cwx){try{await CW.take(W,cwx,out.no,sh.name)}catch(e){}}
      /* facture faite par le livreur : la vente est enregistrée tout de suite, l'administrateur est prévenu */
      if(a==='deliver'){try{const LV=require('./_linv.js');let seller=LV.sigOk(b.sig);if(!seller.length&&C.sgv&&C.sga){try{seller=LV.sigOk(JSON.parse(await L.kv1('GET','bf:csig:'+C.cid)||'[]'))}catch(e){}}
        const x=await LV.make(C.ns,C.sid,out,C,{seller,client:b.csig});if(x){out.lsale={no:x.no,t:x.sale.t};
        await AL.toShop(C.sid,{title:'🧾 Facture '+x.no+' · '+out.no,body:C.name+' a remis la commande à '+s(out.client&&out.client.name,60)+' : '+AL.money(x.sale.total,sh.cur)+', '+(x.sale.pay==='Mobile Money'?'payé par Mobile Money':'en espèces, argent chez le livreur')+'.\nVente enregistrée et stock mis à jour.',tag:'f-'+out.id})}}catch(e){}}
      /* alertes : au client (livreur trouvé, en route, arrivé, remise) et à la boutique (course refusée) */
      try{const ev={ok:'cacc',take:'livraison',arrive:'arrive',deliver:'remise',fail:'echec'}[a];
        if(ev){const has=await L.kv1('HEXISTS','bf:opush',C.sid+'|'+out.id);if(+has)await AL.toClient(C.sid,out,ev,sh.name)}
        if(a==='no')await AL.toShop(C.sid,{title:'🚫 Course '+out.no+' refusée',body:C.name+' ne peut pas livrer : '+s(b.why,120)+'\nChoisissez un autre livreur.',tag:'r-'+out.id});
        if(a==='fail')await AL.toShop(C.sid,{title:'⚠️ Livraison '+out.no+' impossible',body:C.name+' : '+s(b.why,120),tag:'r-'+out.id})}catch(e){}
      return L.ok(res,{order:courOrder(out)})}
    /* ---------- client : signaler un problème sur sa commande ---------- */
    if(a==='disp'){if(await L.limited('dsp:'+ip,10,3600))return L.err(res,429,'too_many');
      const sid=String(b.id||''),oid=String(b.o||''),tk=String(b.tk||''),msg=s(b.msg,400);if(!/^[\w-]{4,40}$/.test(sid)||!/^[\w-]{4,40}$/.test(oid)||!/^[0-9a-f]{16,40}$/.test(tk))return L.err(res,400,'bad');
      if(msg.length<5)return L.err(res,400,'msg');const r=await L.getShop(sid);if(!r||!r.ns)return L.err(res,404,'shop');
      let why='',out=null;const done=await L.update(r.ns+':d',r.ns+':r',sid+'_orders',raw=>{let O;try{O=JSON.parse(raw||'null')}catch(e){O=null}const o=O&&Array.isArray(O.list)&&O.list.find(x=>isO(x)&&x.id===oid);
        if(!o||!L.same(o.tkh||'',L.sha(tk))){why='order';return}if(o.disp&&o.disp.st==='ouvert'){why='open';return}
        o.disp={t:Date.now(),msg,st:'ouvert'};step(o,'litige','client',msg);out=o;return JSON.stringify(O)});
      if(why)return L.err(res,why==='order'?404:409,why);if(!done||!out)return L.err(res,503,'busy');
      const sh=await shopName(r.ns,sid);
      await L.kv1('HSET','bf:disp',sid+'|'+oid,JSON.stringify({sid,oid,no:out.no,shop:sh.name||r.name||'',stel:sh.tel||r.tel||'',client:out.client||{},total:out.total,cur:sh.cur,t:out.disp.t,msg,st:'ouvert'}));try{await require('./_msg.js').keepOrder(sid+'|'+oid)}catch(e){}
      try{await AL.toShop(sid,{title:'⚠️ Problème signalé · '+out.no,body:s(out.client&&out.client.name,60)+' : '+msg.slice(0,140),tag:'d-'+oid})}catch(e){}
      return L.ok(res,{disp:out.disp})}
    return L.err(res,400,'action')
  }catch(e){return L.err(res,500,'server')}
};
module.exports.step=step;module.exports.cState=cState;
