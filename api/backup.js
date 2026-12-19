/* Boutique Facile · copie de secours de nuit (appelée chaque nuit par Vercel Cron et par GitHub Actions) · © 2026 MESMIN — Tous droits réservés
   Sans danger si quelqu'un l'appelle : une copie au plus toutes les 20 heures, la réponse ne donne ni lien ni contenu. */
const L=require('./_lib.js'),BK=require('./_backup.js');
module.exports=async(req,res)=>{if(!L.KV_URL||!L.KV_TOK)return L.err(res,503,'not_configured');
  try{const st=await BK.nightly(false);return L.ok(res,st.skip?{skip:st.skip}:{ok:!!st.ok,keys:st.keys||0,size:st.size||0})}
  catch(e){return L.err(res,500,'server')}};
