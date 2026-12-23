/* Boutique Facile · retour de FedaPay · © 2026 MESMIN — Tous droits réservés
   GET  /api/pay?id=…&status=…  : la boutique revient de la page de paiement → on vérifie auprès de FedaPay puis on la renvoie dans l'application
   POST /api/pay                : webhook FedaPay (transaction.approved, …) → même vérification, l'offre est activée même si la boutique a fermé la page */
const L=require('./_lib.js'),F=require('./_fedapay.js');
/* corps brut, pour vérifier la signature ; si la plateforme l'a déjà lu et transformé, on ne peut pas la vérifier :
   ce n'est pas grave, car l'offre n'est activée qu'après avoir redemandé la transaction à FedaPay avec notre clé secrète */
async function rawOf(req){try{const c=[];for await(const x of req)c.push(Buffer.from(x));if(c.length)return{raw:Buffer.concat(c).toString('utf8'),exact:true}}catch(e){}
  const b=req.body;if(typeof b==='string')return{raw:b,exact:true};if(Buffer.isBuffer(b))return{raw:b.toString('utf8'),exact:true};
  return{raw:b&&typeof b==='object'?JSON.stringify(b):'',exact:false}}
module.exports=async(req,res)=>{
  if(!L.KV_URL||!L.KV_TOK||!F.ready())return L.err(res,503,'not_configured');
  try{await L.money().catch(()=>{});
    if(req.method==='GET'){const id=String((req.query&&req.query.id)||'');let r='wait';try{r=await F.settle(id)}catch(e){}
      res.setHeader('Cache-Control','no-store');res.statusCode=302;const k=await F.kindOf(id).catch(()=>'abo');if(k==='gift'){const g=await F.recOf(id);res.setHeader('Cache-Control','no-store');res.statusCode=302;res.setHeader('Location','/marche?v=live&id='+(g&&/^l[0-9a-f]{12}$/.test(g.lid)?g.lid:'')+'&bfgift='+r);return res.end()}if(k==='ord'){res.setHeader('Location','/marche?v=mine&bfopay='+r);return res.end()}if(k==='mt'){const g=await F.recOf(id);res.setHeader('Location','/reunion?'+(g&&String(g.by||'')[0]==='p'?'app=1&':'')+'bfmin='+r);return res.end()}if(k==='cw'){res.setHeader('Location','/livreur?bfcw='+r);return res.end()}if(k==='memb'){const g=await F.recOf(id);res.setHeader('Location','/marche?v=vid&o='+(g&&/^c_[0-9a-f]{16}$/.test(g.cr)?g.cr:'')+'&bfmpay='+r);return res.end()}res.setHeader('Location',k==='vbc'?'/marche?v=crea&bfvpay='+r:k==='vb'?'/pro?bfvpay='+r:'/pro?bfpay='+r);return res.end()}
    if(req.method!=='POST')return L.err(res,405,'method');
    const{raw,exact}=await rawOf(req);if(exact&&!F.sigOk(raw,req.headers['x-fedapay-signature']))return L.err(res,400,'signature');
    let ev={};try{ev=JSON.parse(raw||'{}')}catch(e){}
    const name=String(ev.name||ev.type||''),ent=ev.entity||ev.object||ev.data||{},id=ent&&(ent.id||ent.transaction_id);
    if(/^transaction\./.test(name)&&id)await F.settle(id);
    return L.ok(res,{ok:true})
  }catch(e){return L.err(res,500,'server')}
};
