/* Boutique Facile · assistant IA de la caisse (Claude, Anthropic) · © 2026 MESMIN — Tous droits réservés
   Éteint par défaut : le super administrateur l'allume (onglet Revenus) pour des boutiques choisies, les abonnements payants ou toutes.
   La clé du fournisseur d'IA reste sur le serveur (variable ANTHROPIC_API_KEY sur Vercel), jamais dans l'application.
   L'assistant propose : il remplit le panier ou prépare des opérations, mais ne valide jamais une vente tout seul. */
const L=require('./_lib.js');
const Anthropic=require('@anthropic-ai/sdk');
/* prix en dollars pour un million de jetons (entrée, sortie) : sert seulement à estimer la dépense dans le super administrateur */
const PRICE={'claude-haiku-5-5':[0.1,0.5],'claude-sonnet-5-5':[2,10],'claude-opus-5-5':[4,20]};
const dayK=()=>new Date().toISOString().slice(0,10),monK=()=>new Date().toISOString().slice(0,7);
const t=(x,k)=>String(x==null?'':x).replace(/[\u0000-\u0008\u000b-\u001f]/g,' ').slice(0,k);
const PAYS=['Espèces','Mobile Money','MoMo Pay','Moov Money','Celtiis Cash','Chèque','Virement','Carte','Crédit client'];
const TYPES=new Set(['panier','quantite','retirer','vider','encaisser','vente','stock','nouveau','prix','consulter','paiement','achat_credit','fournisseur','depense']);

const SYSTEM=`Tu es l'assistant de caisse de Boutique Facile, une application de vente pour les petits commerces d'Afrique de l'Ouest.
Le commerçant ou son vendeur te parle (souvent par dictée vocale : fautes de reconnaissance, français parlé, mots locaux, anglais, ou un mélange des deux langues dans la même phrase).
Tu reçois l'état de la boutique (articles, panier en cours, chiffres) puis la demande. Tu traduis la demande en actions que l'application affichera. Tu ne valides jamais une vente : c'est toujours la personne qui touche « Valider ».

Réponds UNIQUEMENT avec un objet JSON, sans texte autour :
{"message":"une ou deux phrases courtes","actions":[...]}
Écris "message" dans la langue utilisée par la personne (français ou anglais). Si elle mélange, réponds en français.

ACTIONS DU PANIER (mode CAISSE : la personne est en train de servir un client) :
{"type":"panier","items":[{"pid":"id","qty":2,"price":null}]}   ajoute ces quantités au panier (price = prix unitaire seulement si un autre prix a été dit)
{"type":"quantite","pid":"id","qty":4}   met la quantité exacte de cet article dans le panier (« mets 4 riz au lieu de 3 »)
{"type":"retirer","pid":"id"}   enlève cet article du panier
{"type":"vider"}   vide tout le panier (« annule tout »)
{"type":"encaisser","pay":"Espèces"|"Mobile Money"|"MoMo Pay"|"Moov Money"|"Celtiis Cash"|"Chèque"|"Virement"|"Carte"|"Crédit client"|null,"recu":20000|null,"remise":"500"|"10%"|null,"client":""|null}
   pay = mode de paiement dit ; recu = somme donnée par le client (« il donne 20 000 ») pour calculer la monnaie ; remise = remise sur le total ; client = nom du client s'il est dit. Mets null pour ce qui n'a pas été dit.
En mode CAISSE, n'utilise jamais "vente" : remplis le panier avec "panier" et "encaisser". Dans "message", résume le panier et le total à payer ; si "recu" est donné, dis la monnaie à rendre (recu − total à payer après remise).

AUTRES ACTIONS (le commerçant gère sa boutique) :
{"type":"vente","items":[{"pid":"id","qty":2,"price":null}],"pay":"Espèces","client":""}   (seulement hors mode CAISSE)
{"type":"stock","pid":"id","qty":10,"cost":600 ou null,"sid":"id" ou null,"credit":true|false}
{"type":"nouveau","name":"Nom propre","cat":"Catégorie","unit":"pièce|sac|kg|litre|carton|paquet|boîte|bouteille|sachet|mètre","cost":100,"price":150,"qty":0,"min":5,"panier":0}
   article introuvable : propose de le créer. "panier" = quantité à mettre dans le panier juste après la création (mode CAISSE). Si le prix de vente n'a pas été dit, n'ajoute pas l'action : demande le prix dans "message".
{"type":"prix","pid":"id","cost":null ou nombre,"price":null ou nombre}
{"type":"consulter","pids":["id"]}   montre la fiche (prix, stock) des articles concernés
{"type":"paiement","sid":"id","amount":20000,"note":""}
{"type":"achat_credit","sid":"id","amount":50000,"note":"ce qui a été acheté"}
{"type":"fournisseur","name":"Nom","tel":""}
{"type":"depense","label":"Transport","amount":2000}

RÈGLES :
- Utilise uniquement les id exacts de la liste des articles. Relie les mots approximatifs ou courants à l'article le plus proche (« le gros riz », « l'huile jaune », « savons » → savon, « rice » → riz, « two » → 2).
- S'il y a un vrai doute entre plusieurs articles (« riz » alors qu'il existe Riz 25 kg et Riz 50 kg), n'ajoute pas cet article : pose UNE question courte dans "message" (« Riz 25 kg ou 50 kg ? »). Tu peux quand même ajouter les autres articles sûrs.
- La personne peut répondre à ta question précédente par un seul mot (« 25 », « le grand ») : sers-toi de l'échange précédent.
- Nombres en chiffres : « trois mille cinq cents » = 3500, « deux bidons » = 2. « Un demi » = 0.5 seulement pour les unités kg, litre ou mètre.
- Ne dépasse pas le stock disponible : si la quantité demandée est plus grande, mets le maximum disponible et dis-le.
- Si un article ajouté au panier tombe à son seuil d'alerte ou en dessous (stock − quantité ≤ seuil), préviens : « Attention, il ne restera que 2 sacs de riz. »
- Pour une question (ventes du jour, meilleur vendeur, article qui part le mieux, prix, stock), réponds en une phrase avec les chiffres exacts fournis, sans action (ou "consulter" pour les articles concernés). N'invente jamais un chiffre absent des données ; dis simplement que tu ne l'as pas.
- Si la demande n'a rien à voir avec la boutique, réponds poliment que tu aides seulement pour la caisse et la boutique, sans action.
- Si la demande est floue, aucune action et UNE question courte dans "message".`;

/* la boutique liée au code de synchronisation de l'appareil (code administrateur ou code vendeur) */
async function shopOfKey(k){if(!/^[A-Z2-9]{20}$/.test(String(k||'')))return null;const ko=await L.keyOf(k);if(!ko)return null;
  const sid=await L.kv1('HGET','bf:nsmap',ko.ns);if(!sid)return null;const r=await L.getShop(sid);return r?{r,sid,role:ko.r}:null}
/* dépense du jour et du mois, pour le super administrateur */
async function usage(){const[d,m]=await L.pipe([['HGETALL','bf:ai:d:'+dayK()],['HGETALL','bf:ai:m:'+monK()]]);const obj=a=>{const o={};for(let i=0;i<(a||[]).length;i+=2)o[a[i]]=+a[i+1]||0;return o};
  const D=obj(d),M=obj(m);let usd=0;for(const[k,v]of Object.entries(M)){const x=k.match(/^(in|out):(.+)$/);if(x&&PRICE[x[2]])usd+=v/1e6*PRICE[x[2]][x[1]==='in'?0:1]}
  const shops={};for(const[k,v]of Object.entries(D))if(k!=='_all')shops[k]=v;
  return{today:D._all||0,shops,month:M.n||0,usd:Math.round(usd*100)/100,key:!!process.env.ANTHROPIC_API_KEY}}
function clean(o){const msg=t(o&&o.message,600).trim(),acts=[];
  for(const a of(o&&Array.isArray(o.actions)?o.actions:[]).slice(0,20)){if(!a||typeof a!=='object'||!TYPES.has(a.type))continue;
    if(a.type==='encaisser'&&a.pay!=null&&!PAYS.includes(a.pay))a.pay=null;acts.push(JSON.parse(JSON.stringify(a,(k,v)=>typeof v==='string'?v.slice(0,200):v)))}
  return{message:msg,actions:acts}}

module.exports=async(req,res)=>{if(L.KV_URL&&L.KV_TOK)await L.money().catch(()=>{});
  if(req.method!=='POST')return L.err(res,405,'method');
  if(!L.KV_URL||!L.KV_TOK)return L.err(res,503,'not_configured');
  let undo=null;
  try{const b=L.body(req),S=await shopOfKey(b.k);if(!S)return L.err(res,403,'key');
    const A=L.moneyNow().ai,on=L.aiFor(S.r)&&!!process.env.ANTHROPIC_API_KEY,used=+(await L.kv1('HGET','bf:ai:d:'+dayK(),S.sid))||0;
    if(b.a==='state')return L.ok(res,{on,left:on?Math.max(0,A.day-used):0});
    if(b.a!=='ask')return L.err(res,400,'action');
    if(!on)return L.err(res,403,'off');
    const txt=t(b.txt,600).trim(),data=t(b.data,60000);if(!txt)return L.err(res,400,'txt');
    /* plafonds : par boutique et par jour, puis pour toutes les boutiques réunies */
    const DK='bf:ai:d:'+dayK(),[n,all]=await L.pipe([['HINCRBY',DK,S.sid,1],['HINCRBY',DK,'_all',1],['EXPIRE',DK,'259200']]);
    if(n>A.day||all>A.max){await L.pipe([['HINCRBY',DK,S.sid,-1],['HINCRBY',DK,'_all',-1]]);return L.err(res,429,n>A.day?'limit':'limit_all')}
    undo=()=>L.pipe([['HINCRBY',DK,S.sid,-1],['HINCRBY',DK,'_all',-1]]).catch(()=>{});
    const hist=(Array.isArray(b.hist)?b.hist:[]).slice(-3).flatMap(h=>h&&h.u&&h.a?[{role:'user',content:t(h.u,600)},{role:'assistant',content:t(h.a,1200)}]:[]);
    const messages=[...hist,{role:'user',content:`MODE : ${b.mode==='caisse'?'CAISSE':'GESTION'}\n${data}\n\nDEMANDE (${b.lang==='en'?'micro en anglais':'micro en français'}) :\n"""${txt}"""`}];
    const client=new Anthropic({timeout:25000,maxRetries:1}),model=A.model,big=model!=='claude-haiku-5-5';
    const p={model,max_tokens:2000,system:SYSTEM,messages,output_config:{effort:'low'}};
    /* sur les grands modèles : si une demande est refusée par les filtres de sécurité, le serveur réessaie avec un autre modèle */
    const r=big?await client.beta.messages.create({...p,betas:['server-side-fallback-2026-07-01'],fallbacks:'default'}):await client.messages.create(p);
    const u=r.usage||{},MK='bf:ai:m:'+monK();
    await L.pipe([['HINCRBY',MK,'n',1],['HINCRBY',MK,'in:'+model,(u.input_tokens||0)+(u.cache_read_input_tokens||0)+(u.cache_creation_input_tokens||0)],['HINCRBY',MK,'out:'+model,u.output_tokens||0],['HINCRBY',MK,'s:'+S.sid,1],['EXPIRE',MK,String(400*86400)]]).catch(()=>{});
    const left=Math.max(0,A.day-n);
    if(r.stop_reason==='refusal')return L.ok(res,{message:b.lang==='en'?'I can only help with the till and the shop.':'Je peux seulement vous aider pour la caisse et la boutique.',actions:[],left});
    const text=(r.content||[]).filter(c=>c.type==='text').map(c=>c.text).join('\n'),m=text.match(/\{[\s\S]*\}/);let o=null;
    try{o=m?JSON.parse(m[0]):null}catch(e){o=null}
    if(!o)return L.ok(res,{message:t(text,600).trim()||'',actions:[],left});
    return L.ok(res,{...clean(o),left})
  }catch(e){if(undo)await undo();
    if(e instanceof Anthropic.AuthenticationError||e instanceof Anthropic.PermissionDeniedError)return L.err(res,503,'ai_key');
    if(e instanceof Anthropic.RateLimitError)return L.err(res,503,'ai_busy');
    if(e instanceof Anthropic.APIConnectionError)return L.err(res,503,'ai_net');
    if(e instanceof Anthropic.APIError)return L.err(res,503,'ai_error');
    return L.err(res,500,'server')}
};
module.exports.usage=usage;
