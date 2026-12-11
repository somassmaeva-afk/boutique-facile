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
    if(a==='list'){const all=await L.kv1('HGETALL','bf:shops')||[],S=await L.settings(),list=[];
      for(let i=0;i<all.length;i+=2){try{const r=JSON.parse(all[i+1]);r.hasSk=!!r.sk;delete r.sk;delete r.tokh;delete r.tfa;delete r.tfaP;delete r.tfaLast;list.push(r)}catch(e){}}
      list.sort((x,y)=>(y.seen||0)-(x.seen||0));return L.ok(res,{list,settings:S,now:Date.now()})}
    if(a==='settings'){const S=await L.settings();if(b.contact!=null)S.contact=String(b.contact).slice(0,80);if(b.payUrl!=null){const u=String(b.payUrl).trim().slice(0,300);if(u&&!/^https:\/\/[^\s<>"']+$/i.test(u))return L.err(res,400,'bad_url');S.payUrl=u}if(b.trialDays!=null)S.trialDays=Math.max(1,Math.min(90,Math.round(+b.trialDays)||14));await L.kv1('SET','bf:settings',JSON.stringify(S));return L.ok(res,{settings:S})}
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
    return L.err(res,400,'action')
  }catch(e){return L.err(res,500,'server')}
};
