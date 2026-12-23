/* Boutique Facile · outils serveur partagés · © 2026 MESMIN — Tous droits réservés */
const crypto=require('crypto');
const envEnd=re=>{const k=Object.keys(process.env).find(x=>re.test(x));return k?process.env[k]:''};
const KV_URL=process.env.KV_REST_API_URL||process.env.UPSTASH_REDIS_REST_URL||envEnd(/(KV_REST_API_URL|REDIS_REST_URL)$/),KV_TOK=process.env.KV_REST_API_TOKEN||process.env.UPSTASH_REDIS_REST_TOKEN||envEnd(/(KV_REST_API_TOKEN|REDIS_REST_TOKEN)$/);
const DAY=864e5;
/* compteur d'opérations de la base (Upstash) pour le tableau de bord des coûts : relevé une fois sur 40, presque sans coût */
const KVS=40,kvDay=()=>new Date().toISOString().slice(0,10).replace(/-/g,'');
async function pipe(cmds){const n=cmds.length,smp=n&&Math.random()<1/KVS,all=smp?[...cmds,['INCRBY','bf:kvn:'+kvDay(),String(KVS*(n+2))],['EXPIRE','bf:kvn:'+kvDay(),'3456000']]:cmds;
  const r=await fetch(KV_URL.replace(/\/$/,'')+'/pipeline',{method:'POST',headers:{Authorization:'Bearer '+KV_TOK,'Content-Type':'application/json'},body:JSON.stringify(all)});
  if(!r.ok)throw new Error('kv '+r.status);const out=await r.json();return out.slice(0,n).map(x=>{if(x.error)throw new Error(x.error);return x.result})}
const kv1=async(...c)=>(await pipe([c]))[0];
const sha=s=>crypto.createHash('sha256').update(String(s)).digest('hex');
const rnd=(n=32)=>crypto.randomBytes(n).toString('hex');
const nsOf=k=>'bf:'+sha('boutique-facile:'+k).slice(0,40);
function body(req){let b=req.body;if(typeof b==='string'){try{b=JSON.parse(b)}catch(e){b={}}}return b&&typeof b==='object'?b:{}}
function same(a,b){a=Buffer.from(String(a));b=Buffer.from(String(b));return a.length===b.length&&crypto.timingSafeEqual(a,b)}
/* mots de passe */
const pwHash=(pw,salt)=>crypto.scryptSync(String(pw),salt,32,{N:16384,r:8,p:1}).toString('hex');
/* code trop facile à deviner : suites (1234, abcd), répétitions (0000, 1212), années de naissance, mots courants, ou contenu dans son propre numéro */
const WEAK=new Set('2580,0852,1379,1397,7913,1470,1590,3690,1221,1001,159753,147258,258369,147852,258456,741852,963852,852456,789456,456123,123321,1q2w3e,1q2w3e4r'.split(','));
const weakSeg=p=>/^(.{1,3})\1+$/.test(p)||p.length>2&&['0123456789012','9876543210987','abcdefghijklmnopqrstuvwxyz','zyxwvutsrqponmlkjihgfedcba','azertyuiopqsdfghjklmwxcvbn','qwertyuiopasdfghjklzxcvbnm'].some(x=>x.includes(p));
function weakPw(p,...ids){p=String(p==null?'':p).toLowerCase();if(WEAK.has(p)||weakSeg(p)||/^(\d)\1(\d)\2((\d)\4)?$/.test(p)||/^(19[3-9]\d|20[0-4]\d)$/.test(p))return true;
  const g=p.match(/[a-z]+|\d+|[^a-z\d]+/g)||[];if(g.length>1&&g.every(weakSeg))return true;
  if(/^(azerty|qwerty|password|motdepasse|passe|admin|boutique|boutiquefacile|cauriva|bonjour|secret|code|vendeur)[\W_]?\d{0,4}$/.test(p))return true;
  return/^\d{4,}$/.test(p)&&ids.some(x=>String(x||'').replace(/\D/g,'').includes(p))}
/* codes à 6 chiffres (TOTP, RFC 6238) : Google Authenticator, Microsoft Authenticator… */
const B32='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function b32enc(buf){let bits='';for(const b of buf)bits+=b.toString(2).padStart(8,'0');let s='';for(let i=0;i<bits.length;i+=5)s+=B32[parseInt(bits.slice(i,i+5).padEnd(5,'0'),2)];return s}
function b32dec(s){let bits='';for(const c of String(s).replace(/[=\s]/g,'').toUpperCase()){const i=B32.indexOf(c);if(i<0)continue;bits+=i.toString(2).padStart(5,'0')}const o=[];for(let i=0;i+8<=bits.length;i+=8)o.push(parseInt(bits.slice(i,i+8),2));return Buffer.from(o)}
function hotp(key,ctr){const b=Buffer.alloc(8);b.writeBigUInt64BE(BigInt(ctr));const h=crypto.createHmac('sha1',key).update(b).digest(),o=h[19]&15;return String(((h[o]&127)<<24|h[o+1]<<16|h[o+2]<<8|h[o+3])%1e6).padStart(6,'0')}
const newSecret=()=>b32enc(crypto.randomBytes(20));
function totpStep(secret,code,last){code=String(code||'').replace(/\D/g,'');if(code.length!==6)return 0;const st=Math.floor(Date.now()/30000),key=b32dec(secret);
  for(const d of[0,-1,1]){const s=st+d;if(s<=(last||0))continue;if(same(hotp(key,s),code))return s}return 0}
const otpUri=(label,secret)=>'otpauth://totp/'+encodeURIComponent('Cauriva:'+label)+'?secret='+secret+'&issuer=Cauriva&digits=6&period=30';
/* écriture conditionnelle : n'écrit que si la version n'a pas changé depuis la lecture (aucune modification écrasée) */
/* KEYS : données, versions, reçu de l'appareil · ARGV : nom, version lue, nouvelle valeur, reçu (ou vide), durée du reçu */
const CAS="local r=redis.call('HGET',KEYS[2],ARGV[1]) if not r then r='0' end if r~=ARGV[2] then return -1 end redis.call('HSET',KEYS[1],ARGV[1],ARGV[3]) local nr=redis.call('HINCRBY',KEYS[2],ARGV[1],1) if ARGV[4]~='' then redis.call('SET',KEYS[3],ARGV[4],'EX',ARGV[5]) end for i=6,#ARGV do redis.call('RPUSH',KEYS[4],ARGV[i]) end return nr";
async function readRev(D,R,n,LK){const c=[['HGET',R,n],['HGET',D,n]];if(LK)c.push(['GET',LK]);const[rv,v,rec]=await pipe(c);return{rev:String(rv==null?0:rv),v,rec:rec==null?null:rec}}
/* jk, js : journal de la boutique (api/_ctl.js) et lignes à y ajouter, écrites en même temps que la donnée ou pas du tout */
const casSet=async(D,R,n,rev,json,LK,rec,ttl,jk,js)=>+(await kv1('EVAL',CAS,'4',D,R,LK||D+':none',jk||D+':none',n,String(rev),json,rec||'',String(ttl||0),...(jk&&js||[])))>=0;
/* lire, modifier, écrire sans perte : on recommence si un autre appareil a écrit entre-temps */
/* o.LK : clé du reçu de l'appareil · o.rec : texte du reçu enregistré en même temps que la donnée · o.ttl : durée en secondes */
async function update(D,R,n,fn,o={},tries=12){for(let i=0;i<tries;i++){const{rev,v,rec}=await readRev(D,R,n,o.LK);const nv=fn(v,rec);if(nv===undefined)return true;if(await casSet(D,R,n,rev,nv,o.LK,o.rec,o.ttl,o.jk,o.jk&&o.js?o.js():null))return true;await new Promise(r=>setTimeout(r,20+Math.random()*80*(i+1)))}return false}
/* limite d'essais */
/* une seule opération dans le cas courant : la durée n'est posée qu'au premier essai (et à chaque essai refusé, comme avant) */
async function limited(key,max,sec){const K='bf:rl:'+key,[n]=await pipe([['INCR',K]]);if(n===1||n>max)await pipe([['EXPIRE',K,sec]]).catch(()=>{});return n>max}
/* boutiques et abonnements */
async function getShop(id){const v=await kv1('HGET','bf:shops',id);return v?JSON.parse(v):null}
const putShop=r=>kv1('HSET','bf:shops',r.id,JSON.stringify(r));
/* délais d'alerte (minutes) : une commande restée plus longtemps à la même étape est signalée en retard */
const AL={nouvelle:15,acceptee:60,prete:120,livraison:120,remise:1440};
async function settings(){const v=await kv1('GET','bf:settings');const S=Object.assign({trialDays:14,contact:''},v?JSON.parse(v):{});S.al={...AL,...(S.al||{})};return S}
/* ---------- formules payantes : tout est éteint par défaut, rien ne change tant qu'un interrupteur n'est pas allumé ----------
   launch : lancement gratuit, aucune boutique ne passe en lecture seule à la fin de son essai ou de son abonnement
   subs   : abonnements Pro (offres et prix) ; à l'échéance la boutique passe à l'offre Gratuite, limitée, au lieu de la lecture seule
   found  : prix « membres fondateurs » (remise en %) pour les boutiques inscrites avant une date
   com    : commission (%) sur les commandes en ligne du Marché, jamais sur les ventes en caisse
   dlv    : part (%) sur les frais de livraison des commandes du Marché
   momo   : numéro Mobile Money où les boutiques paient à la main (le super administrateur valide)
   fpay   : paiement en ligne des abonnements avec FedaPay (clé dans Vercel : FEDAPAY_SECRET_KEY), l'offre s'active seule
   linv   : facture faite par le livreur à la remise (api/_linv.js), série L-0001
   cw     : portefeuille des livreurs (api/_cw.js) : retenue automatique des frais de service quand le livreur encaisse le client
   ai     : assistant IA de la caisse (Claude) · who : 'list' (boutiques choisies), 'paid' (abonnement payant en cours), 'all' (toutes)
            day : demandes par boutique et par jour · max : demandes par jour pour toutes les boutiques réunies (plafond de dépense) */
const PLAN_IDS=['gratuit','starter','pro','business'];
const AI_MODELS=['claude-haiku-5-5','claude-sonnet-5-5','claude-opus-5-5'];
const MDEF=()=>({launch:false,subs:{on:false,plans:{gratuit:{p:0,prod:100,vend:1},starter:{p:2000,prod:0,vend:3},pro:{p:5000,prod:0,vend:10},business:{p:15000,prod:0,vend:0}}},
  found:{on:false,pct:50,until:0},com:{on:false,pct:3},dlv:{on:false,pct:10},momo:{on:false,name:'',num:'',holder:''},fpay:{on:false},
  ai:{on:false,who:'list',list:[],day:40,max:500,model:'claude-haiku-5-5'},esc:{on:false,days:15},kyc:{on:false},cw:{on:false,ca:true,da:true,keep:true,min:0},linv:{on:false},
  /* courses de A à B (api/_ride.js) : colis, et transport de personnes (éteint par défaut), tarifs par véhicule, part retenue com en % */
  ride:{colis:true,pers:false},
  /* tarif de livraison fixé par le Super admin pour toutes les boutiques : par monnaie, prix de base b jusqu'à i km, puis k par km entamé,
     distance maximale x (0 = sans limite) ; la ligne droite est multipliée par r pour approcher le trajet par la route */
  lv:{r:1.3,t:{CFA:{b:500,i:2,k:150,x:0}},g:{on:false,max:9000}}});
let MONEY=null,MONEY_T=0;
function moneyFix(o){const d=MDEF(),x=o&&typeof o==='object'?o:{};const M={...d,...x,subs:{...d.subs,...(x.subs||{}),plans:{}},found:{...d.found,...(x.found||{})},com:{...d.com,...(x.com||{})},dlv:{...d.dlv,...(x.dlv||{})},momo:{...d.momo,...(x.momo||{})},fpay:{...d.fpay,...(x.fpay||{})},ai:{...d.ai,...(x.ai||{})},esc:{...d.esc,...(x.esc||{})},kyc:{...d.kyc,...(x.kyc||{})},cw:{...d.cw,...(x.cw||{})},linv:{...d.linv,...(x.linv||{})},ride:{...d.ride,...(x.ride||{})},lv:{...d.lv,...(x.lv||{}),g:{...d.lv.g,...((x.lv||{}).g||{})},t:x.lv&&x.lv.t&&typeof x.lv.t==='object'?x.lv.t:d.lv.t}};
  if(!Array.isArray(M.ai.list))M.ai.list=[];if(!AI_MODELS.includes(M.ai.model))M.ai.model=d.ai.model;
  for(const k of PLAN_IDS)M.subs.plans[k]={...d.subs.plans[k],...(((x.subs||{}).plans||{})[k]||{})};return M}
async function money(fresh){if(!fresh&&MONEY&&Date.now()-MONEY_T<60000)return MONEY;let v=null;try{v=JSON.parse(await kv1('GET','bf:money')||'null')}catch(e){}MONEY=moneyFix(v);MONEY_T=Date.now();return MONEY}
const moneyNow=()=>MONEY||moneyFix(null);
/* sans lecture seule à l'échéance : lancement gratuit ou abonnements allumés (la boutique continue en offre Gratuite) */
const grace=()=>{const M=moneyNow();return!!(M.launch||M.subs.on)};
const expired=r=>!!(r&&r.exp&&Date.now()>r.exp);
const isRO=r=>!!r&&(r.status==='blocked'||(expired(r)&&!grace()));
/* offre réellement appliquée : à l'échéance, avec les abonnements allumés, c'est l'offre Gratuite */
const effPlan=r=>!r?'gratuit':expired(r)&&r.status!=='blocked'&&grace()?(moneyNow().subs.on?'gratuit':'essai'):(r.plan||'gratuit');
/* assistant IA : allumé pour cette boutique ? (jamais pour une boutique bloquée ou en lecture seule) */
const aiFor=r=>{const A=moneyNow().ai;if(!A.on||!r||isRO(r))return false;if(A.who==='all')return true;
  if(A.who==='paid')return r.status==='active'&&!expired(r)&&!!r.plan&&!['gratuit','essai'].includes(r.plan);return A.list.includes(r.id)};
const founder=r=>{const F=moneyNow().found;return!!(F.on&&r&&r.created&&(!F.until||r.created<F.until))};
/* ce que l'application Pro reçoit des réglages : seulement ce qui est allumé */
/* essai FedaPay sur la version d'essai Vercel (Preview) avec une clé de test : les offres et le paiement en ligne s'affichent là seulement,
   sans rien allumer dans les réglages partagés avec l'application en ligne */
const fpTry=()=>process.env.VERCEL_ENV==='preview'&&/^sk_sandbox_/.test(String(process.env.FEDAPAY_SECRET_KEY||'').trim());
const fpOn=()=>{const M=moneyNow();return!!String(process.env.FEDAPAY_SECRET_KEY||'').trim()&&((M.subs.on&&M.fpay.on)||fpTry())};
const LV_CURS=['CFA','NGN','GHS','GNF','CDF','MAD','EUR','USD'];
const lvKey=c=>{c=String(c||'XOF').toUpperCase();return c==='XOF'||c==='XAF'?'CFA':c};
/* tarif de livraison d'une monnaie, ou null s'il n'est pas encore fixé (la boutique garde alors ses anciens frais) */
function lvFor(cur){const M=moneyNow(),T=(M.lv.t||{})[lvKey(cur)];if(!T||!(+T.b>0||+T.k>0))return null;const n=(v,a,b)=>Math.min(b,Math.max(a,+v||0)),r=+M.lv.r;
  const g=M.lv.g&&M.lv.g.on&&String(process.env.GOOGLE_MAPS_API_KEY||'').trim()?1:0;
  return{m:'km',b:Math.round(n(T.b,0,1e7)),i:Math.round(n(T.i,0,100)*10)/10,k:Math.round(n(T.k,0,1e6)),x:Math.round(n(T.x,0,500)*10)/10,f:0,r:r>=1&&r<=2?Math.round(r*100)/100:1.3,sa:1,...(g?{g:1}:{})}}
function mPub(r){const M=moneyNow(),o={};if(M.subs.on||fpTry())o.subs={plans:M.subs.plans,...(founder(r)?{fd:M.found.pct}:{})};if(M.com.on)o.com=M.com.pct;if(M.dlv.on)o.dlv=M.dlv.pct;
  if(M.momo.on&&M.momo.num)o.momo={name:M.momo.name,num:M.momo.num,holder:M.momo.holder};if(fpOn())o.fpay=1;if(aiFor(r))o.ai=1;o.lv={r:M.lv.r,t:M.lv.t};return o}
const pub=(r,S)=>({status:r.status,plan:r.plan,exp:r.exp,ro:isRO(r),g:grace()?1:0,ep:effPlan(r),m:mPub(r),fp:(r.fp||[]).slice(-24),tfa:!!r.tfaOn,contact:(S&&S.contact)||'',payUrl:(S&&S.payUrl)||'',al:(S&&S.al)||AL,sup:(r.sup||[]).filter(x=>x&&Date.now()-x.t<60*DAY).slice(-5),now:Date.now()});
const ok=(res,o)=>{res.setHeader('Cache-Control','no-store');res.status(200).json(o)};
const err=(res,c,e)=>{res.setHeader('Cache-Control','no-store');res.status(c).json({error:e})};
/* codes de synchronisation : code administrateur (accès complet) ou code vendeur (sans finances ni prix d'achat).
   bf:keys garde, pour chaque code créé ou changé, {ns, r:'a'|'v'} (code personnel d'un gestionnaire de stock : r:'v' avec g:1, uid et n, son identifiant et son nom) ; {x:1} = code retiré. Un code absent de bf:keys est un ancien code administrateur. */
async function keyOf(k){const v=await kv1('HGET','bf:keys',sha('key:'+k));if(!v)return{ns:nsOf(k),r:'a'};let o=null;try{o=JSON.parse(v)}catch(e){}if(!o||o.x||!o.ns)return null;return{ns:o.ns,r:o.r==='v'?'v':'a',...(o.r==='v'&&o.g&&o.uid?{g:1,uid:String(o.uid),n:String(o.n||'')}:{})}}
module.exports={weakPw,keyOf,update,casSet,readRev,crypto,KV_URL,KV_TOK,DAY,pipe,kv1,sha,rnd,nsOf,body,same,pwHash,newSecret,totpStep,otpUri,limited,getShop,putShop,settings,isRO,pub,money,moneyFix,moneyNow,effPlan,founder,grace,PLAN_IDS,AI_MODELS,aiFor,fpOn,fpTry,lvFor,lvKey,LV_CURS,ok,err,hotp,b32dec};
