/* Boutique Facile · espace super administrateur · © 2026 MESMIN — Tous droits réservés */
const L=require('./_lib.js'),SL=require('./_sadm.js');
const PLANS={essai:'Essai gratuit',gratuit:'Gratuit',starter:'Starter',pro:'Pro',business:'Business'};
/* SU.sv augmente quand on déconnecte tous les appareils : les sessions ouvertes avant ne valent plus rien */
const sv=SU=>SU&&SU.sv?'super:'+SU.sv:'super';
async function sess(tok,SU){if(!SU||!SU.on||!tok||!/^[0-9a-f]{64}$/.test(tok))return null;const v=await L.kv1('GET','bf:sess:'+L.sha(tok));return v===sv(SU)?v:null}
async function newSess(SU){const t=L.rnd(32);await L.kv1('SET','bf:sess:'+L.sha(t),sv(SU),'EX',43200);return t}
module.exports=async(req,res)=>{if(L.KV_URL&&L.KV_TOK)await L.money().catch(()=>{});
  if(req.method!=='POST')return L.err(res,405,'method');
  if(!L.KV_URL||!L.KV_TOK)return L.err(res,503,'not_configured');
  try{const b=L.body(req),a=b.a,ip=String(req.headers['x-forwarded-for']||'').split(',')[0].trim()||'ip';
    const raw=await L.kv1('GET','bf:super'),SU=raw?JSON.parse(raw):null;
    if(a==='state')return L.ok(res,{exists:!!(SU&&SU.on),setup:!!process.env.SUPER_SETUP_CODE});
    if(a==='setup'){if(SU&&SU.on)return L.err(res,409,'exists');if(await L.limited('setup:'+ip,8,900))return L.err(res,429,'too_many');
      const code=process.env.SUPER_SETUP_CODE||'';if(!code||!L.same(String(b.code||'').trim(),code))return L.err(res,403,'bad_code');
      const login=String(b.login||'').trim().toLowerCase(),pw=String(b.password||'');if(login.length<3||pw.length<10)return L.err(res,400,'weak');if(L.weakPw(pw))return L.err(res,400,'easy');
      const salt=L.rnd(16),sec=L.newSecret();await L.kv1('SET','bf:super',JSON.stringify({login,salt,hash:L.pwHash(pw,salt),totp:sec,on:false,t:Date.now()}));
      return L.ok(res,{uri:L.otpUri(login,sec),secret:sec})}
    if(a==='setup2'){if(!SU||SU.on)return L.err(res,409,'state');const st=L.totpStep(SU.totp,b.code,0);if(!st)return L.err(res,403,'bad_totp');
      const codes=[...Array(8)].map(()=>L.rnd(5).toUpperCase().replace(/(.{5})/,'$1-'));SU.on=true;SU.last=st;SU.rec=codes.map(c=>L.sha(c));await L.kv1('SET','bf:super',JSON.stringify(SU));
      await SL.note(req,'setup');return L.ok(res,{token:await newSess(SU),recovery:codes})}
    if(a==='login'){if(!SU||!SU.on)return L.err(res,404,'no_super');const login=String(b.login||'').trim().toLowerCase();
      if(await L.limited('login:'+ip,10,900)||await L.limited('slogin',30,900))return L.err(res,429,'too_many');
      if(login!==SU.login||!L.same(L.pwHash(b.password||'',SU.salt),SU.hash)){await SL.failed(req);return L.err(res,403,'bad_login')}
      const c=String(b.code||'').trim().toUpperCase();let st=L.totpStep(SU.totp,c,SU.last||0);
      if(st)SU.last=st;else{const h=L.sha(c),i=(SU.rec||[]).indexOf(h);if(i<0){await SL.note(req,'code');return L.err(res,403,'bad_totp')}SU.rec.splice(i,1)}
      await L.kv1('SET','bf:super',JSON.stringify(SU));await L.kv1('DEL','bf:rl:login:'+ip);await SL.note(req,st?'in':'rec');return L.ok(res,{token:await newSess(SU),left:(SU.rec||[]).length})}
    if(a==='recover'){if(!SU||!SU.on)return L.err(res,404,'no_super');if(await L.limited('rec:'+ip,6,900)||await L.limited('srec',20,900))return L.err(res,429,'too_many');
      const code=process.env.SUPER_SETUP_CODE||'';if(!code||!L.same(String(b.setup||'').trim().toUpperCase(),code.toUpperCase()))return L.err(res,403,'bad_code');
      const c=String(b.code||'').trim().toUpperCase();let st=L.totpStep(SU.totp,c,SU.last||0);
      if(st)SU.last=st;else{const h=L.sha(c),i=(SU.rec||[]).indexOf(h);if(i<0)return L.err(res,403,'bad_totp');SU.rec.splice(i,1)}
      const pw=String(b.password||'');if(pw.length<10)return L.err(res,400,'weak_pw');if(L.weakPw(pw))return L.err(res,400,'easy');
      SU.sv=(+SU.sv||0)+1;SU.salt=L.rnd(16);SU.hash=L.pwHash(pw,SU.salt);await L.kv1('SET','bf:super',JSON.stringify(SU));await L.kv1('DEL','bf:rl:login:'+ip);await SL.note(req,'pass');return L.ok(res,{login:SU.login})}
    if(!(await sess(b.token,SU)))return L.err(res,401,'session');
    /* connexions à cet espace : journal, essai de l'alerte, déconnexion de tous les autres appareils (api/_sadm.js) */
    if(a==='sl_get')return L.ok(res,await SL.state());
    if(a==='sl_test')return L.ok(res,{sent:await SL.test()});
    if(a==='sl_out'){SU.sv=(+SU.sv||0)+1;await L.kv1('SET','bf:super',JSON.stringify(SU));await SL.note(req,'out');return L.ok(res,{token:await newSess(SU),...await SL.state()})}
    /* onglet « Sécurité » : argent protégé des expéditions, comptes vérifiés (api/_esc.js) */
    if(['sf_tget','sf_tcfg','sf_bladd','sf_bldel','sf_lift'].includes(a))return await require('./_trust.js').admin(a,b,res);
    if(typeof a==='string'&&a.startsWith('sf_k'))return await require('./_kyc.js').admin(a,b,res);
    if(typeof a==='string'&&a.startsWith('sf_'))return await require('./_esc.js').admin(a,b,res);
    /* conducteurs et courses de A à B : dossiers, tarifs, urgences (api/_ride.js) */
    if(typeof a==='string'&&a.startsWith('sd_'))return await require('./_disp.js').admin(a,b,res);
    if(typeof a==='string'&&a.startsWith('sr_'))return await require('./_ride.js').admin(a,b,res);
    /* gestion de flotte : interrupteur et compteurs (api/_flotte.js) */
    if(typeof a==='string'&&a.startsWith('fl_'))return await require('./_flotte.js').admin(a,b,res);
    if(a==='logout'){await L.kv1('DEL','bf:sess:'+L.sha(b.token));return L.ok(res,{})}
    /* vidéos du Marché : mises en avant, modération, tarifs */
    if(typeof a==='string'&&a.startsWith('v_'))return await require('./video.js').admin(a,b,res);
    /* données et légal : identité de l'éditeur, demandes de suppression (api/_legal.js) */
    if(typeof a==='string'&&a.startsWith('sg_'))return await require('./_legal.js').admin(a,b,res);
    /* messagerie et appels : réglages, conversations signalées */
    if(typeof a==='string'&&a.startsWith('ms_'))return await require('./_msg.js').admin(a,b,res);
    /* réunions vidéo : réglages, consommation, salles ouvertes */
    if(typeof a==='string'&&a.startsWith('mt_'))return await require('./_meet.js').admin(a,b,res);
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
    /* ---------- formules payantes : réglages, revenus, paiements déclarés par les boutiques ---------- */
    if(typeof a==='string'&&a.startsWith('m_')){const M=await L.money(true),n=(x,lo,hi,d)=>{const v=Math.round(+x);return isFinite(v)?Math.max(lo,Math.min(hi,v)):d},t80=(x,k)=>String(x==null?'':x).replace(/[\u0000-\u001f<>]/g,' ').trim().slice(0,k);
      const shopsAll=async()=>{const all=await L.kv1('HGETALL','bf:shops')||[],o=[];for(let i=0;i<all.length;i+=2){try{const r=JSON.parse(all[i+1]);if(r&&r.id)o.push(r)}catch(e){}}return o};
      const markPaid=async(r,mons,m)=>{r.fp=[...new Set([...(r.fp||[]),...mons])].sort().slice(-36);r.log=[...(r.log||[]),{t:Date.now(),m}].slice(-30);await L.putShop(r)};
      if(a==='m_cfg'){const c=b.cfg&&typeof b.cfg==='object'?b.cfg:{},X=L.moneyFix(M);
        if(c.launch!=null)X.launch=!!c.launch;
        if(c.subs){if(c.subs.on!=null)X.subs.on=!!c.subs.on;for(const k of L.PLAN_IDS){const P=(c.subs.plans||{})[k];if(!P)continue;const q=X.subs.plans[k];if(P.p!=null)q.p=k==='gratuit'?0:n(P.p,0,1e7,q.p);if(P.prod!=null)q.prod=n(P.prod,0,1e6,q.prod);if(P.vend!=null)q.vend=n(P.vend,0,1000,q.vend)}}
        if(c.found){if(c.found.on!=null)X.found.on=!!c.found.on;if(c.found.pct!=null)X.found.pct=n(c.found.pct,1,100,50);if(c.found.until!=null)X.found.until=n(c.found.until,0,4102444800000,0)}
        for(const k of['com','dlv'])if(c[k]){if(c[k].on!=null)X[k].on=!!c[k].on;if(c[k].pct!=null)X[k].pct=Math.max(0,Math.min(50,Math.round((+c[k].pct||0)*10)/10))}
        if(c.momo){if(c.momo.on!=null)X.momo.on=!!c.momo.on;if(c.momo.name!=null)X.momo.name=t80(c.momo.name,40);if(c.momo.num!=null)X.momo.num=t80(c.momo.num,30);if(c.momo.holder!=null)X.momo.holder=t80(c.momo.holder,60)}
        if(c.fpay&&c.fpay.on!=null)X.fpay.on=!!c.fpay.on;
        if(c.ai){const A=X.ai;if(c.ai.on!=null)A.on=!!c.ai.on;if(['list','paid','all'].includes(c.ai.who))A.who=c.ai.who;
          if(Array.isArray(c.ai.list))A.list=[...new Set(c.ai.list.map(String).filter(x=>/^[\w-]{4,40}$/.test(x)))].slice(0,500);
          if(c.ai.day!=null)A.day=n(c.ai.day,1,1000,40);if(c.ai.max!=null)A.max=n(c.ai.max,1,100000,500);if(L.AI_MODELS.includes(c.ai.model))A.model=c.ai.model}
        if(c.linv&&c.linv.on!=null)X.linv.on=!!c.linv.on;
        if(c.cw){const W=X.cw;for(const k of['on','ca','da','keep'])if(c.cw[k]!=null)W[k]=!!c.cw[k];if(c.cw.min!=null)W.min=Math.max(-1e7,Math.min(1e7,Math.round(+c.cw.min||0)))}
        /* tarif de livraison pour toutes les boutiques (par monnaie) */
        if(c.lv&&typeof c.lv==='object'){const f=(v,lo,hi)=>Math.max(lo,Math.min(hi,Math.round((+String(v==null?'':v).replace(',','.')||0)*10)/10));
          if(c.lv.g&&typeof c.lv.g==='object'){if(c.lv.g.on!=null)X.lv.g.on=!!c.lv.g.on;if(c.lv.g.max!=null)X.lv.g.max=Math.round(f(c.lv.g.max,0,1e6))}
          if(c.lv.r!=null){const r=f(c.lv.r,0,2);X.lv.r=r>=1?r:1.3}
          if(c.lv.t&&typeof c.lv.t==='object'){const t={};for(const k of L.LV_CURS){const T=c.lv.t[k];if(!T||typeof T!=='object')continue;const o={b:Math.round(f(T.b,0,1e7)),i:f(T.i,0,100),k:Math.round(f(T.k,0,1e6)),x:f(T.x,0,500)};if(o.b>0||o.k>0)t[k]=o}
            if(!t.CFA)return L.err(res,400,'lv');X.lv.t=t}}
        if(X.momo.on&&!X.momo.num)return L.err(res,400,'momo');
        await L.kv1('SET','bf:money',JSON.stringify(X));await L.money(true);await L.kv1('DEL','bf:mk:feed4').catch(()=>{});return L.ok(res,{cfg:X})}
      if(a==='m_get'){const shops=await shopsAll(),now=Date.now(),plans={},fees={};let est=0;
        for(const r of shops){const ep=L.effPlan(r),pay=r.status==='active'&&!(r.exp&&now>r.exp)&&r.plan&&r.plan!=='gratuit'&&r.plan!=='essai';plans[ep]=(plans[ep]||0)+1;
          if(pay){const P=M.subs.plans[r.plan];if(P)est+=Math.round(P.p*(L.founder(r)?(100-M.found.pct)/100:1))}}
        const withNs=shops.filter(r=>r.ns);
        for(let i=0;i<withNs.length;i+=40){const part=withNs.slice(i,i+40),vals=await L.pipe(part.map(r=>['HGET',r.ns+':d',r.id+'_orders']));
          part.forEach((r,j)=>{let O;try{O=JSON.parse(vals[j]||'null')}catch(e){O=null}for(const o of(O&&Array.isArray(O.list)?O.list:[])){if(!o||!o.bf||typeof o.bf!=='object')continue;
            const mon=new Date(o.done||o.t||0).toISOString().slice(0,7),F=fees[r.id]=fees[r.id]||{sid:r.id,shop:r.name||'',tel:r.tel||'',fp:r.fp||[],m:{}},x=F.m[mon]=F.m[mon]||{n:0,ca:0,da:0,wait:0};
            if(o.st==='livree'){const w=o.cw&&typeof o.cw==='object'?o.cw:{};x.n++;x.ca+=(+o.bf.ca||0)-(+w.ca||0);x.da+=(+o.bf.da||0)-(+w.da||0);if(w.amt)x.cw=(x.cw||0)+(+w.amt||0)}else if(o.st!=='refusee')x.wait++}})}
        /* commissions des créateurs (affiliation) dues par les boutiques, ajoutées aux frais du mois */
        try{const CRE=require('./_crea.js');await CRE.settle().catch(()=>{});const n0=new Date(),mons=[0,1,2,3,4,5].map(i=>new Date(Date.UTC(n0.getUTCFullYear(),n0.getUTCMonth()-i,15)).toISOString().slice(0,7)),AD=await CRE.dues(mons);
          for(const sid in AD){const r=shops.find(x=>x.id===sid)||{};const F=fees[sid]=fees[sid]||{sid,shop:r.name||'',tel:r.tel||'',fp:r.fp||[],m:{}};for(const mon in AD[sid]){const x=F.m[mon]=F.m[mon]||{n:0,ca:0,da:0,wait:0};x.af=(x.af||0)+AD[sid][mon]}}}catch(e){}
        const ra=await L.kv1('HGETALL','bf:payreq')||[],reqs=[];for(let i=0;i<ra.length;i+=2){try{reqs.push(JSON.parse(ra[i+1]))}catch(e){}}reqs.sort((x,y)=>(x.st==='att'?0:1)-(y.st==='att'?0:1)||y.t-x.t);
        return L.ok(res,{cfg:M,plans,est,paying:shops.filter(r=>r.status==='active'&&!(r.exp&&now>r.exp)&&r.plan&&!['gratuit','essai'].includes(r.plan)).length,shops:shops.length,
          founders:M.found.on?shops.filter(L.founder).length:0,fees:Object.values(fees),reqs:reqs.slice(0,300),rt:{key:require('./_route.js').key()?1:0,used:await require('./_route.js').used()},fp:require('./_fedapay.js').status(),vcfg:await require('./video.js').vcfg(),cw:await require('./_cw.js').list().catch(()=>[]),ai:await require('./ai.js').usage(),now})}
      if(a==='m_fee'){const r=await L.getShop(String(b.sid||''));if(!r)return L.err(res,404,'shop');const mons=(Array.isArray(b.mons)?b.mons:[]).filter(x=>/^\d{4}-\d{2}$/.test(String(x))).slice(0,24);if(!mons.length)return L.err(res,400,'mons');
        await markPaid(r,mons,'Frais de service réglés : '+mons.join(', ')+(b.amt?' · '+n(b.amt,0,1e9,0):''));return L.ok(res,{ok:true,fp:r.fp})}
      /* correction à la main du portefeuille d'un livreur (motif obligatoire, gardé dans son historique) */
      if(a==='m_cwadj'){const CW=require('./_cw.js'),w=String(b.w||'');if(!CW.WID_RE.test(w))return L.err(res,400,'wid');const amt=Math.round(+b.amt||0);if(!amt||Math.abs(amt)>1e7)return L.err(res,400,'amt');
        const why=t80(b.why,120);if(why.length<3)return L.err(res,400,'why');await CW.credit(w,amt,'adj','Correction par Cauriva : '+why);return L.ok(res,{bal:await CW.bal(w)})}
      if(a==='m_req'){const id=String(b.id||''),raw=await L.kv1('HGET','bf:payreq',id);if(!raw)return L.err(res,404,'req');const q=JSON.parse(raw);if(q.st!=='att')return L.err(res,409,'done');
        /* recharge du portefeuille d'un livreur : validée, le solde est crédité ; refusée, rien ne bouge */
        if(q.kind==='cw'){const CW=require('./_cw.js');if(!CW.WID_RE.test(String(q.wid||'')))return L.err(res,400,'wid');
          if(b.op==='ok'){q.st='ok';await L.kv1('HSET','bf:payreq',id,JSON.stringify({...q,rt:Date.now()}));await CW.credit(q.wid,q.amt,'top','Recharge Mobile Money validée',q.ref)}
          else if(b.op==='no'){q.st='no';q.why=t80(b.why,160);await L.pipe([['RPUSH','bf:cwh:'+q.wid,JSON.stringify({t:Date.now(),k:'no',amt:0,note:'Recharge de '+q.amt+' refusée'+(q.why?' : '+q.why:''),ref:q.ref})],['LTRIM','bf:cwh:'+q.wid,'-300','-1']])}
          else return L.err(res,400,'op');
          q.rt=Date.now();await L.kv1('HSET','bf:payreq',id,JSON.stringify(q));
          try{await require('./_push.js').pushTo(q.cid,{title:q.st==='ok'?'💳 Portefeuille rechargé':'⚠️ Recharge refusée',body:q.st==='ok'?'+'+q.amt+' sur votre portefeuille Cauriva.':'Recharge de '+q.amt+' non retrouvée'+(q.why?' : '+q.why:'.'),url:'/livreur',tag:'cw'})}catch(e){}
          return L.ok(res,{req:q})}
        const r=await L.getShop(q.sid);if(!r)return L.err(res,404,'shop');const now=Date.now();
        if(b.op==='ok'){if(q.kind==='abo'){const m=n(b.months||q.months,1,36,1),plan=L.PLAN_IDS.includes(b.plan||q.plan)&&(b.plan||q.plan)!=='gratuit'?(b.plan||q.plan):'starter';
            r.plan=plan;r.status='active';r.exp=Math.max(now,r.exp||0)+m*30*L.DAY;r.log=[...(r.log||[]),{t:now,m:`Paiement reçu (${q.amt}${q.ref?' · réf. '+q.ref:''}) : abonnement ${PLANS[plan]} activé pour ${m} mois`}].slice(-30);await L.putShop(r)}
          else await markPaid(r,q.mons||[],'Paiement reçu ('+q.amt+(q.ref?' · réf. '+q.ref:'')+') : frais de service '+(q.mons||[]).join(', '));
          q.st='ok'}
        else if(b.op==='no'){q.st='no';q.why=t80(b.why,160);r.log=[...(r.log||[]),{t:now,m:'Paiement déclaré non retrouvé'+(q.why?' · '+q.why:'')}].slice(-30);await L.putShop(r)}else return L.err(res,400,'op');
        q.rt=now;await L.kv1('HSET','bf:payreq',id,JSON.stringify(q));return L.ok(res,{req:q})}
      return L.err(res,400,'action')}
    /* ---------- sauvegardes : copies de nuit, garde-fou, points de restauration d'une boutique (api/_backup.js) ---------- */
    if(a==='bk_status')return L.ok(res,await require('./_backup.js').status());
    if(a==='bk_now'){const st=await require('./_backup.js').nightly(true);if(st.skip)return L.err(res,409,st.skip);return L.ok(res,{st})}
    if(a==='bk_pts'||a==='bk_restore'){const BK=require('./_backup.js'),r=await L.getShop(String(b.id||''));if(!r)return L.err(res,404,'shop');if(!r.ns)return L.err(res,409,'no_sync');
      if(a==='bk_pts')return L.ok(res,{pts:await BK.points(r.ns)});
      const motif=String(b.why||'').replace(/\s+/g,' ').trim().slice(0,160);if(motif.length<5)return L.err(res,400,'why');
      const pt=String(b.pt||'');if(!/^(\d{4}-\d{2}-\d{2}|[ga]\d{13})$/.test(pt))return L.err(res,400,'point');
      const out=await BK.restore(r.ns,pt);if(out.error)return L.err(res,404,out.error);
      const now=Date.now(),lab=/^\d/.test(pt)?'début du '+pt.split('-').reverse().join('/'):new Date(+pt.slice(1)).toISOString().slice(0,16).replace('T',' ')+' UTC',m='Données remises comme au '+lab+' ('+out.n+' document(s))';
      r.log=[...(r.log||[]),{t:now,m:m+' · motif : '+motif}].slice(-30);r.sup=[...(r.sup||[]),{t:now,m,why:motif}].slice(-10);await L.putShop(r);return L.ok(res,out)}
    if(a==='list'){const all=await L.kv1('HGETALL','bf:shops')||[],S=await L.settings(),list=[];
      for(let i=0;i<all.length;i+=2){try{const r=JSON.parse(all[i+1]);r.hasSk=!!r.sk;r.ep=L.effPlan(r);r.fd=L.founder(r);delete r.sk;delete r.tokh;delete r.tfa;delete r.tfaP;delete r.tfaLast;list.push(r)}catch(e){}}
      list.sort((x,y)=>(y.seen||0)-(x.seen||0));return L.ok(res,{list,settings:S,g:L.grace()?1:0,now:Date.now()})}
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
    /* codes secrets oubliés (clients du Marché) à envoyer par WhatsApp quand l'API WhatsApp n'est pas configurée ; valables 15 minutes */
    if(a==='rstq'){const all=await L.kv1('HGETALL','bf:rstq')||[],list=[],now=Date.now(),old=[];for(let i=0;i<all.length;i+=2){try{const x=JSON.parse(all[i+1]);if(now-x.t>(x.v?1440:15)*6e4)old.push(all[i]);else list.push(x)}catch(e){}}
      if(old.length)await L.kv1('HDEL','bf:rstq',...old);list.sort((x,y)=>x.t-y.t);return L.ok(res,{list,wa:!!(process.env.WA_TOKEN&&process.env.WA_PHONE_ID)})}
    if(a==='rstdone'){await L.kv1('HDEL','bf:rstq',(String(b.dg||'')[0]==='v'?'v':'')+String(b.dg||'').replace(/\D/g,''));return L.ok(res,{ok:true})}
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
        o.disp={...(o.disp||{}),st:'resolu',res:res0,rt:D.rt};o.h=[...(Array.isArray(o.h)?o.h:[]),{st:'litige_ok',t:D.rt,by:'Assistance Cauriva',n:res0}].slice(-40);return JSON.stringify(O)});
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
