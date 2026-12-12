/* Boutique Facile · espace super administrateur · © 2026 MESMIN — Tous droits réservés */
const L=require('./_lib.js');
const PLANS={essai:'Essai gratuit',gratuit:'Gratuit',starter:'Starter',pro:'Pro',business:'Business'};
async function sess(tok){if(!tok||!/^[0-9a-f]{64}$/.test(tok))return null;const v=await L.kv1('GET','bf:sess:'+L.sha(tok));return v==='super'?v:null}
async function newSess(){const t=L.rnd(32);await L.kv1('SET','bf:sess:'+L.sha(t),'super','EX',43200);return t}
module.exports=async(req,res)=>{
  if(req.method!=='POST')return L.err(res,405,'method');
  if(!L.KV_URL||!L.KV_TOK)return L.err(res,503,'not_configured');
  try{const b=L.body(req),a=b.a,ip=String(req.headers['x-forwarded-for']||'').split(',')[0].trim()||'ip';
    const raw=await L.kv1('GET','bf:super'),SU=raw?JSON.parse(raw):null;
    if(a==='state')return L.ok(res,{exists:!!(SU&&SU.on),setup:!!process.env.SUPER_SETUP_CODE});
    if(a==='setup'){if(SU&&SU.on)return L.err(res,409,'exists');if(await L.limited('setup:'+ip,8,900))return L.err(res,429,'too_many');
      const code=process.env.SUPER_SETUP_CODE||'';if(!code||!L.same(String(b.code||'').trim(),code))return L.err(res,403,'bad_code');
      const login=String(b.login||'').trim().toLowerCase(),pw=String(b.password||'');if(login.length<3||pw.length<10)return L.err(res,400,'weak');
      const salt=L.rnd(16),sec=L.newSecret();await L.kv1('SET','bf:super',JSON.stringify({login,salt,hash:L.pwHash(pw,salt),totp:sec,on:false,t:Date.now()}));
      return L.ok(res,{uri:L.otpUri(login,sec),secret:sec})}
    if(a==='setup2'){if(!SU||SU.on)return L.err(res,409,'state');const st=L.totpStep(SU.totp,b.code,0);if(!st)return L.err(res,403,'bad_totp');
      const codes=[...Array(8)].map(()=>L.rnd(5).toUpperCase().replace(/(.{5})/,'$1-'));SU.on=true;SU.last=st;SU.rec=codes.map(c=>L.sha(c));await L.kv1('SET','bf:super',JSON.stringify(SU));
      return L.ok(res,{token:await newSess(),recovery:codes})}
    if(a==='login'){if(!SU||!SU.on)return L.err(res,404,'no_super');const login=String(b.login||'').trim().toLowerCase();
      if(await L.limited('login:'+ip,10,900)||await L.limited('slogin',30,900))return L.err(res,429,'too_many');
      if(login!==SU.login||!L.same(L.pwHash(b.password||'',SU.salt),SU.hash))return L.err(res,403,'bad_login');
      const c=String(b.code||'').trim().toUpperCase();let st=L.totpStep(SU.totp,c,SU.last||0);
      if(st)SU.last=st;else{const h=L.sha(c),i=(SU.rec||[]).indexOf(h);if(i<0)return L.err(res,403,'bad_totp');SU.rec.splice(i,1)}
      await L.kv1('SET','bf:super',JSON.stringify(SU));await L.kv1('DEL','bf:rl:login:'+ip);return L.ok(res,{token:await newSess(),left:(SU.rec||[]).length})}
    if(a==='recover'){if(!SU||!SU.on)return L.err(res,404,'no_super');if(await L.limited('rec:'+ip,6,900)||await L.limited('srec',20,900))return L.err(res,429,'too_many');
      const code=process.env.SUPER_SETUP_CODE||'';if(!code||!L.same(String(b.setup||'').trim().toUpperCase(),code.toUpperCase()))return L.err(res,403,'bad_code');
      const c=String(b.code||'').trim().toUpperCase();let st=L.totpStep(SU.totp,c,SU.last||0);
      if(st)SU.last=st;else{const h=L.sha(c),i=(SU.rec||[]).indexOf(h);if(i<0)return L.err(res,403,'bad_totp');SU.rec.splice(i,1)}
      const pw=String(b.password||'');if(pw.length<10)return L.err(res,400,'weak_pw');
      SU.salt=L.rnd(16);SU.hash=L.pwHash(pw,SU.salt);await L.kv1('SET','bf:super',JSON.stringify(SU));await L.kv1('DEL','bf:rl:login:'+ip);return L.ok(res,{login:SU.login})}
    if(!(await sess(b.token)))return L.err(res,401,'session');
    if(a==='logout'){await L.kv1('DEL','bf:sess:'+L.sha(b.token));return L.ok(res,{})}
    /* vidéos du Marché : mises en avant, modération, tarifs */
    if(typeof a==='string'&&a.startsWith('v_'))return await require('./video.js').admin(a,b,res);
    /* marchés : propositions des commerçants à valider, corrections, ajouts et retraits */
    if(typeof a==='string'&&a.startsWith('p_')){const PL=require('./_places.js'),drop=()=>L.kv1('DEL','bf:places:c');
      const rd=async(K,id)=>{try{return JSON.parse(await L.kv1('HGET',K,id)||'null')}catch(e){return null}};
      const fields=(o={})=>{const g=PL.geo(b.lat,b.lng),r=Math.round(+b.r||0);return{...o,...(b.name!=null?{name:PL.s(b.name,80)}:{}),...(b.city!=null?{city:PL.s(b.city,60)}:{}),...(b.c!=null?{c:PL.s(b.c,40)}:{}),...(g||{}),...(r>=50&&r<=3000?{r}:{})}};
      if(a==='p_list'){const sa=await L.kv1('HGETALL','bf:places:sug')||[],sug=[];for(let i=0;i<sa.length;i+=2){try{sug.push(JSON.parse(sa[i+1]))}catch(e){}}sug.sort((x,y)=>y.t-x.t);
        const P=await require('./market.js').placesData();return L.ok(res,{sug,list:(await PL.all(L)).map(m=>({...m,n:P.n[m.id]||0})),out:P.out})}
      const id=String(b.id||'');
      if(a==='p_ok'){const S0=await rd('bf:places:sug',id);if(!S0)return L.err(res,404,'sug');const m=fields({name:S0.name,city:S0.city,c:S0.c,lat:S0.lat,lng:S0.lng,r:250,t:Date.now(),by:S0.shop||''});
        if(!m.name||!m.city||!m.c)return L.err(res,400,'name');if(!(isFinite(m.lat)&&isFinite(m.lng)))return L.err(res,400,'geo');await L.pipe([['HSET','bf:places',id,JSON.stringify(m)],['HDEL','bf:places:sug',id]]);await drop();return L.ok(res,{ok:true})}
      if(a==='p_no'){await L.kv1('HDEL','bf:places:sug',id);return L.ok(res,{ok:true})}
      if(a==='p_add'){const m=fields({r:250,t:Date.now()});if(!m.name||!m.city||!m.c)return L.err(res,400,'name');if(!(isFinite(m.lat)&&isFinite(m.lng)))return L.err(res,400,'geo');await L.kv1('HSET','bf:places','p-'+L.rnd(5),JSON.stringify(m));await drop();return L.ok(res,{ok:true})}
      if(!/^[\w-]{2,40}$/.test(id))return L.err(res,400,'id');const base=PL.BASE.find(x=>x.id===id),cur=await rd('bf:places',id);if(!base&&!cur)return L.err(res,404,'mkt');
      if(a==='p_edit'){const m=fields(cur&&!cur.x?cur:{});await L.kv1('HSET','bf:places',id,JSON.stringify(m));await drop();return L.ok(res,{ok:true})}
      if(a==='p_del'){if(base)await L.kv1('HSET','bf:places',id,JSON.stringify({x:1}));else await L.kv1('HDEL','bf:places',id);await drop();return L.ok(res,{ok:true})}
      return L.err(res,400,'action')}
    if(a==='list'){const all=await L.kv1('HGETALL','bf:shops')||[],S=await L.settings(),list=[];
      for(let i=0;i<all.length;i+=2){try{const r=JSON.parse(all[i+1]);r.hasSk=!!r.sk;delete r.sk;delete r.tokh;delete r.tfa;delete r.tfaP;delete r.tfaLast;list.push(r)}catch(e){}}
      list.sort((x,y)=>(y.seen||0)-(x.seen||0));return L.ok(res,{list,settings:S,now:Date.now()})}
    if(a==='settings'){const S=await L.settings();if(b.contact!=null)S.contact=String(b.contact).slice(0,80);if(b.payUrl!=null){const u=String(b.payUrl).trim().slice(0,300);if(u&&!/^https:\/\/[^\s<>"']+$/i.test(u))return L.err(res,400,'bad_url');S.payUrl=u}if(b.trialDays!=null)S.trialDays=Math.max(1,Math.min(90,Math.round(+b.trialDays)||14));if(b.al&&typeof b.al==='object'){const al={};for(const k of['nouvelle','acceptee','prete','livraison','remise']){const v=Math.round(+b.al[k]);if(v>=1&&v<=10080)al[k]=v}S.al={...S.al,...al}}await L.kv1('SET','bf:settings',JSON.stringify(S));return L.ok(res,{settings:S})}
    if(a==='reveal'||a==='resetpin'){const r=await L.getShop(String(b.id||''));if(!r)return L.err(res,404,'shop');if(!r.sk||!r.ns)return L.err(res,409,'no_sync');const now=Date.now();
      /* chaque intervention a un motif, reste dans l'historique de la boutique et s'affiche chez son propriétaire */
      const motif=String(b.why||'').replace(/\s+/g,' ').trim().slice(0,160);if(motif.length<5)return L.err(res,400,'why');
      const note=m=>{r.log=[...(r.log||[]),{t:now,m:m+' · motif : '+motif}].slice(-30);r.sup=[...(r.sup||[]),{t:now,m,why:motif}].slice(-10)};
      if(a==='reveal'){note('Code de synchronisation consulté');await L.putShop(r);return L.ok(res,{sk:r.sk})}
      const pin=String(L.crypto.randomInt(100000,1000000));let u=null,why='';
      const done=await L.update(r.ns+':d',r.ns+':r','team',raw=>{if(!raw){why='no_team';return}const tm=JSON.parse(raw);u=(tm.users||[]).find(x=>x.id===(tm.shop&&tm.shop.uid));if(!u){why='no_owner';return}
        const salt=L.rnd(8);u.salt=salt;u.hash=L.sha(salt+':'+pin);u.pinReset=true;return JSON.stringify(tm)});
      if(why)return L.err(res,409,why);if(!done)return L.err(res,503,'busy');
      r.tfaOn=false;delete r.tfa;delete r.tfaP;note('Accès de l’administrateur réinitialisé (code provisoire, double authentification retirée)');await L.putShop(r);
      return L.ok(res,{sk:r.sk,pin,login:u.shown||u.login||'',name:u.name||''})}
    if(a==='set'){const r=await L.getShop(String(b.id||''));if(!r)return L.err(res,404,'shop');const now=Date.now(),base=Math.max(now,r.exp||0),op=b.op;let msg='';
      if(op==='activate'){const plan=PLANS[b.plan]&&b.plan!=='essai'?b.plan:'starter',m=Math.max(1,Math.min(36,Math.round(+b.months)||1));r.plan=plan;r.status='active';r.exp=base+m*30*L.DAY;msg=`Abonnement ${PLANS[plan]} activé pour ${m} mois`}
      else if(op==='extend'){const d=Math.max(1,Math.min(1095,Math.round(+b.days)||30));r.exp=base+d*L.DAY;if(r.status==='blocked')r.status=r.prev||'active';msg=`Prolongé de ${d} jours`}
      else if(op==='trial'){const d=Math.max(1,Math.min(90,Math.round(+b.days)||14));r.plan='essai';r.status='trial';r.exp=base+d*L.DAY;msg=`Essai gratuit de ${d} jours`}
      else if(op==='block'){if(r.status!=='blocked')r.prev=r.status;r.status='blocked';msg='Boutique bloquée (lecture seule)'}
      else if(op==='unblock'){r.status=r.prev&&r.prev!=='blocked'?r.prev:'active';msg='Boutique débloquée'}
      else if(op==='note'){r.note=String(b.note||'').slice(0,200);msg='Note enregistrée'}
      else return L.err(res,400,'op');
      r.log=[...(r.log||[]),{t:now,m:msg}].slice(-30);await L.putShop(r);const o={...r};o.hasSk=!!o.sk;delete o.sk;delete o.tokh;delete o.tfa;delete o.tfaP;delete o.tfaLast;return L.ok(res,{shop:o})}
    /* ---------- suivi de toutes les commandes en ligne, litiges, clients, équipes et livreurs ---------- */
    if(a==='orders'){const all=await L.kv1('HGETALL','bf:shops')||[],shops=[];for(let i=0;i<all.length;i+=2){try{const r=JSON.parse(all[i+1]);if(r&&r.ns)shops.push(r)}catch(e){}}
      const now=Date.now(),days=Math.max(1,Math.min(120,Math.round(+b.days)||30)),out=[],OPEN=['nouvelle','acceptee','prete','livraison','remise'];
      for(let i=0;i<shops.length;i+=40){const part=shops.slice(i,i+40),vals=await L.pipe(part.map(r=>['HGET',r.ns+':d',r.id+'_orders']));
        part.forEach((r,j)=>{let O;try{O=JSON.parse(vals[j]||'null')}catch(e){O=null}for(const o of(O&&Array.isArray(O.list)?O.list:[])){if(!o||typeof o!=='object')continue;
          if(!OPEN.includes(o.st)&&now-(o.done||o.t||0)>days*L.DAY)continue;
          out.push({sid:r.id,shop:r.name||'',stel:r.tel||'',id:o.id,no:o.no,t:o.t,st:o.st,mode:o.mode,client:o.client||{},total:o.total,why:o.why||'',done:o.done||0,
            h:(Array.isArray(o.h)?o.h:[]).slice(-20),cour:o.cour&&o.cour.name?{id:o.cour.id||'',name:o.cour.name,tel:o.cour.tel||'',ok:+o.cour.ok||0}:null,cref:o.cref||null,disp:o.disp||null,rem:o.rem||null,sale:o.sale||''})}})}
      out.sort((x,y)=>y.t-x.t);return L.ok(res,{list:out.slice(0,5000),now})}
    if(a==='disputes'){const all=await L.kv1('HGETALL','bf:disp')||[],list=[];for(let i=0;i<all.length;i+=2){try{list.push({key:all[i],...JSON.parse(all[i+1])})}catch(e){}}
      list.sort((x,y)=>(x.st==='ouvert'?0:1)-(y.st==='ouvert'?0:1)||y.t-x.t);return L.ok(res,{list:list.slice(0,500)})}
    if(a==='dispset'){const key=String(b.key||''),raw=await L.kv1('HGET','bf:disp',key);if(!raw)return L.err(res,404,'disp');const D=JSON.parse(raw),res0=String(b.res||'').replace(/\s+/g,' ').trim().slice(0,200);
      if(res0.length<3)return L.err(res,400,'res');D.st='resolu';D.res=res0;D.rt=Date.now();
      const r=await L.getShop(D.sid);if(r&&r.ns)await L.update(r.ns+':d',r.ns+':r',D.sid+'_orders',v=>{let O;try{O=JSON.parse(v||'null')}catch(e){O=null}const o=O&&Array.isArray(O.list)&&O.list.find(x=>x&&x.id===D.oid);if(!o)return;
        o.disp={...(o.disp||{}),st:'resolu',res:res0,rt:D.rt};o.h=[...(Array.isArray(o.h)?o.h:[]),{st:'litige_ok',t:D.rt,by:'Assistance Boutique Facile',n:res0}].slice(-40);return JSON.stringify(O)});
      await L.kv1('HSET','bf:disp',key,JSON.stringify(D));return L.ok(res,{disp:{key,...D}})}
    if(a==='team'){const r=await L.getShop(String(b.id||''));if(!r)return L.err(res,404,'shop');if(!r.ns)return L.ok(res,{users:[],cours:[]});
      const[tv,ca]=await L.pipe([['HGET',r.ns+':d','team'],['HGETALL',r.ns+':cour']]);let T=null;try{T=JSON.parse(tv||'null')}catch(e){}
      const users=((T&&Array.isArray(T.users))?T.users:[]).filter(u=>u&&typeof u==='object').map(u=>({name:String(u.name||'').slice(0,60),role:u.role==='vendeur'?'vendeur':'admin',login:String(u.shown||u.login||'').slice(0,60),owner:!!(T.shop&&T.shop.uid===u.id),off:!!u.off}));
      const cours=[];for(let i=0;i<(ca||[]).length;i+=2){try{const x=JSON.parse(ca[i+1]);cours.push({id:x.cid,name:x.name,tel:x.tel||'',t:x.t})}catch(e){}}
      return L.ok(res,{users,cours})}
    if(a==='cours'){const all=await L.kv1('HGETALL','bf:cour')||[],list=[],names={};for(let i=0;i<all.length;i+=2){try{const x=JSON.parse(all[i+1]);if(x&&!x.x)list.push({id:x.cid,sid:x.sid,name:x.name,tel:x.tel||'',t:x.t})}catch(e){}}
      for(const x of list){if(!(x.sid in names)){const r=await L.getShop(x.sid);names[x.sid]=r?r.name||'':''}x.shop=names[x.sid]}
      /* disponible ou en pause, dernière connexion, position pendant une livraison, alertes activées */
      const st=await require('./ops.js').cState(list.map(x=>x.id));list.forEach(x=>Object.assign(x,st[x.id]||{}));return L.ok(res,{list,now:Date.now()})}
    if(a==='courdel'){const r=await L.getShop(String(b.sid||''));if(!r||!r.ns)return L.err(res,404,'shop');const raw=await L.kv1('HGET',r.ns+':cour',String(b.cid||''));if(!raw)return L.err(res,404,'cour');const x=JSON.parse(raw);
      const motif=String(b.why||'').replace(/\s+/g,' ').trim().slice(0,160);if(motif.length<5)return L.err(res,400,'why');
      await L.pipe([['HDEL','bf:cour',x.kh],['HDEL',r.ns+':cour',x.cid],['HDEL','bf:cpush',x.cid],['HDEL','bf:cst',x.cid],['HDEL','bf:cpos',x.cid]]);const now=Date.now(),m='Livreur '+x.name+' retiré';
      r.log=[...(r.log||[]),{t:now,m:m+' · motif : '+motif}].slice(-30);r.sup=[...(r.sup||[]),{t:now,m,why:motif}].slice(-10);await L.putShop(r);return L.ok(res,{ok:true})}
    return L.err(res,400,'action')
  }catch(e){return L.err(res,500,'server')}
};
