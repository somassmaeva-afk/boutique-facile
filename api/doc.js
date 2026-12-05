/* Boutique Facile · lien de téléchargement des factures PDF envoyées par WhatsApp · © 2026 MESMIN — Tous droits réservés */
const L=require('./_lib.js');
module.exports=async(req,res)=>{
  const id=String((req.query&&req.query.id)||'');
  if(req.method!=='GET'||!/^[0-9a-f]{24}$/.test(id)){res.status(404).send('Document introuvable.');return}
  if(!L.KV_URL||!L.KV_TOK){res.status(503).send('Service indisponible.');return}
  try{const v=await L.kv1('GET','bf:doc:'+id);if(!v){res.status(404).setHeader('Content-Type','text/plain; charset=utf-8');res.send('Ce document n’existe plus ou le lien a expiré.');return}
    const o=JSON.parse(v),buf=Buffer.from(o.b,'base64'),name=String(o.n||'facture.pdf').replace(/[^\w.\-]/g,'_');
    res.setHeader('Content-Type','application/pdf');res.setHeader('Content-Disposition','inline; filename="'+name+'"');res.setHeader('Cache-Control','private, max-age=3600');res.setHeader('X-Robots-Tag','noindex');
    res.status(200).send(buf)}catch(e){res.status(500).send('Erreur.')}
};
