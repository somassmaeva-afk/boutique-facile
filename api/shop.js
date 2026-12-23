/* Boutique Facile · inscription des boutiques, abonnement, double authentification · © 2026 MESMIN — Tous droits réservés */
const L=require('./_lib.js'),FP=require('./_fedapay.js'),RF=require('./_ref.js');
const s80=x=>String(x||'').slice(0,80);
module.exports=async(req,res)=>{if(L.KV_URL&&L.KV_TOK)await L.money().catch(()=>{});
  if(req.method!=='POST')return L.err(res,405,'method');
  if(!L.KV_URL||!L.KV_TOK)return L.err(res,503,'not_configured');
  try{const b=L.body(req),a=b.a,id=String(b.id||''),tok=String(b.tok||'');
    if(!/^[\w-]{4,40}$/.test(id)||!/^[0-9a-f]{40,64}$/.test(tok))return L.err(res,400,'bad_id');
    const S=await L.settings();let r=await L.getShop(id);
    if(r&&!L.same(r.tokh,L.sha(tok)))return L.err(res,403,'bad_tok');
    if(!r&&await require('./_legal.js').gone(id))return L.err(res,410,'gone');/* boutique supprimée : un ancien téléphone ne la recrée pas */
    if(a==='hello'){const now=Date.now();
      if(!r){if(await L.limited('reg:'+(String(req.headers['x-forwarded-for']||'').split(',')[0]||'ip'),20,3600))return L.err(res,429,'too_many');
        r={id,tokh:L.sha(tok),created:now,status:'trial',plan:'essai',exp:now+S.trialDays*L.DAY,log:[{t:now,m:`Inscription · essai gratuit de ${S.trialDays} jours`}]};
        /* inscrite par le lien d'une autre boutique (parrainage commerçant) */
        try{if(await RF.onShop(String(b.ref||''),id)){r.refby=String(b.ref);r.log.push({t:now,m:'Invitée par une autre boutique (code '+b.ref+')'})}}catch(e){}}
      Object.assign(r,{name:s80(b.name),owner:s80(b.owner),login:s80(b.login),tel:s80(b.tel),country:s80(b.country),city:s80(b.city),users:Math.min(999,+b.users||0),sales:Math.min(1e7,+b.sales||0),seen:now,ver:s80(b.ver)});
      if(b.sk&&/^[A-Z2-9]{20}$/.test(b.sk)){const ko=await L.keyOf(b.sk);if(ko&&ko.r==='a'){const ns=ko.ns;r.sk=b.sk;if(r.ns!==ns){r.ns=ns;await L.kv1('HSET','bf:nsmap',ns,id)}}}
      await L.putShop(r);return L.ok(res,L.pub(r,S))}
    if(!r)return L.err(res,404,'unknown');
    /* paiement déclaré par la boutique (abonnement ou frais de service) : le super administrateur le vérifie puis le valide.
       Plus tard, un prestataire Mobile Money pourra valider seul la même demande. */
    if(a==='payreq'){const M=await L.money(true),kind=b.kind==='frais'?'frais':'abo';if(kind==='abo'&&!M.subs.on)return L.err(res,403,'off');if(kind==='frais'&&!(M.com.on||M.dlv.on))return L.err(res,403,'off');
      if(await L.limited('payreq:'+id,12,86400))return L.err(res,429,'too_many');
      const plan=L.PLAN_IDS.includes(b.plan)&&b.plan!=='gratuit'?b.plan:'',months=Math.max(1,Math.min(12,Math.round(+b.months)||1));if(kind==='abo'&&!plan)return L.err(res,400,'plan');
      const mons=(Array.isArray(b.mons)?b.mons:[]).filter(x=>/^\d{4}-\d{2}$/.test(String(x))).slice(0,24);if(kind==='frais'&&!mons.length)return L.err(res,400,'mons');
      const q={id:'q'+L.rnd(6),sid:id,shop:s80(r.name),tel:s80(r.tel),kind,plan,months,mons,amt:Math.max(0,Math.min(1e9,Math.round(+b.amt)||0)),ref:String(b.ref||'').replace(/\s+/g,' ').trim().slice(0,80),how:String(b.how||'').slice(0,40),t:Date.now(),st:'att'};
      await L.kv1('HSET','bf:payreq',q.id,JSON.stringify(q));r.log=[...(r.log||[]),{t:q.t,m:'Paiement déclaré : '+(kind==='abo'?'abonnement '+plan+' '+months+' mois':'frais de service '+mons.join(', '))+' · '+q.amt+(q.ref?' · réf. '+q.ref:'')}].slice(-30);await L.putShop(r);
      return L.ok(res,{ok:true,id:q.id})}
    /* paiement en ligne FedaPay : le montant est calculé ici, l'offre s'active seule quand FedaPay confirme le paiement */
    if(a==='fpay'){await L.money(true);if(!L.fpOn())return L.err(res,403,'off');
      const plan=['starter','pro','business'].includes(b.plan)?b.plan:'',months=[1,3,6,12].includes(+b.months)?+b.months:0;if(!plan||!months)return L.err(res,400,'plan');
      if(await L.limited('fpay:'+id,20,86400))return L.err(res,429,'too_many');
      const host=String(req.headers['x-forwarded-host']||req.headers.host||'').split(',')[0].trim();if(!/^[\w.-]+(:\d+)?$/.test(host))return L.err(res,400,'host');
      const proto=/^localhost(:\d+)?$/.test(host)?'http':'https';
      try{const j=await FP.start(r,plan,months,proto+'://'+host);return L.ok(res,{url:j.url,amt:j.amt})}catch(e){return L.err(res,e.code==='amount'?400:502,e.code==='amount'?'amount':'fedapay')}}
    if(a==='fpcheck'){const last=(r.fpq||[]).slice(-1)[0],st=last?await FP.settle(last).catch(()=>'wait'):'none';
      return L.ok(res,{st,...L.pub(await L.getShop(id)||r,S)})}
    /* parrainage commerçant : code d'invitation de la boutique, boutiques invitées et mises en avant offertes */
    if(a==='refcode'){if(!RF.RE.test(r.refc||'')){const c=await RF.create({k:'s',sid:id});if(!c)return L.err(res,503,'busy');r.refc=c;await L.putShop(r)}return L.ok(res,await RF.shopState(r))}
    if(a==='refst')return L.ok(res,await RF.shopState(r));
    if(a==='tfa-init'){r.tfaP=L.newSecret();await L.putShop(r);return L.ok(res,{uri:L.otpUri(s80(b.label||r.name),r.tfaP),secret:r.tfaP})}
    if(a==='tfa-on'){if(!r.tfaP)return L.err(res,400,'state');const st=L.totpStep(r.tfaP,b.code,0);if(!st)return L.err(res,403,'bad_totp');r.tfa=r.tfaP;delete r.tfaP;r.tfaOn=true;r.tfaLast=st;await L.putShop(r);return L.ok(res,L.pub(r,S))}
    if(a==='doc-put'){if(L.isRO(r))return L.err(res,403,'ro');const b64=String(b.pdf||'');if(!b64||b64.length>1400000||!/^[A-Za-z0-9+/=]+$/.test(b64))return L.err(res,400,'bad_pdf');
      if(!Buffer.from(b64.slice(0,12),'base64').toString('latin1').startsWith('%PDF'))return L.err(res,400,'bad_pdf');if(await L.limited('doc:'+id,300,86400))return L.err(res,429,'too_many');
      const did=L.rnd(12);await L.kv1('SET','bf:doc:'+did,JSON.stringify({n:String(b.name||'facture.pdf').slice(0,80),b:b64,s:id,t:Date.now()}),'EX',String(90*86400));return L.ok(res,{id:did})}
    if(a==='tfa-check'||a==='tfa-off'){if(!r.tfaOn)return L.ok(res,{ok:true,...L.pub(r,S)});if(await L.limited('tfa:'+id,10,900))return L.err(res,429,'too_many');
      const st=L.totpStep(r.tfa,b.code,r.tfaLast||0);if(!st)return L.err(res,403,'bad_totp');r.tfaLast=st;if(a==='tfa-off'){r.tfaOn=false;delete r.tfa}
      await L.putShop(r);return L.ok(res,{ok:true,...L.pub(r,S)})}
    return L.err(res,400,'action')
  }catch(e){return L.err(res,500,'server')}
};
