/* envoi d'un code par WhatsApp (API WhatsApp Cloud de Meta), si la plateforme est configurée :
   WA_TOKEN (jeton d'accès), WA_PHONE_ID (identifiant du numéro d'envoi), WA_TEMPLATE (modèle « authentification » approuvé, par défaut code_connexion), WA_LANG (par défaut fr) */
const on=()=>!!(process.env.WA_TOKEN&&process.env.WA_PHONE_ID);
async function code(to,c){const v=process.env.WA_VER||'v21.0',tpl=process.env.WA_TEMPLATE||'code_connexion',lang=process.env.WA_LANG||'fr';
  const r=await fetch('https://graph.facebook.com/'+v+'/'+encodeURIComponent(process.env.WA_PHONE_ID)+'/messages',{method:'POST',headers:{'Authorization':'Bearer '+process.env.WA_TOKEN,'Content-Type':'application/json'},
    body:JSON.stringify({messaging_product:'whatsapp',to:String(to).replace(/\D/g,''),type:'template',template:{name:tpl,language:{code:lang},components:[{type:'body',parameters:[{type:'text',text:c}]},{type:'button',sub_type:'url',index:'0',parameters:[{type:'text',text:c}]}]}})});
  if(!r.ok)throw new Error('wa '+r.status);return true}
module.exports={on,code};
