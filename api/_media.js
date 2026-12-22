/* Boutique Facile · Media Engine : stockage des vidéos, photos et miniatures chez Cloudflare R2
   Lecture gratuite (pas de frais de sortie), 10 Go gratuits puis environ 0,02 $ par Go et par mois.
   Réglages Vercel (Settings › Environment Variables) :
     R2_ACCOUNT_ID         identifiant du compte Cloudflare
     R2_ACCESS_KEY_ID      clé d'accès du jeton R2 (droit « Object Read & Write » ou « Admin Read & Write »)
     R2_SECRET_ACCESS_KEY  clé secrète du jeton R2
     R2_BUCKET             nom du compartiment (bucket)
     R2_PUBLIC_URL         adresse publique du compartiment (https://pub-….r2.dev ou un domaine relié), sans « / » à la fin
   Tant qu'un réglage manque, rien ne change : les vidéos restent chez Vercel Blob et les photos dans la base.
   Signature AWS v4 (API S3 de R2), sans bibliothèque.
   © 2026 MESMIN — Tous droits réservés */
const crypto=require('crypto');
const E=k=>String(process.env[k]||'').trim();
const ACC=()=>E('R2_ACCOUNT_ID'),AK=()=>E('R2_ACCESS_KEY_ID'),SK=()=>E('R2_SECRET_ACCESS_KEY'),BK=()=>E('R2_BUCKET'),PUB=()=>E('R2_PUBLIC_URL').replace(/\/+$/,'');
const on=()=>!!(ACC()&&AK()&&SK()&&BK()&&/^https:\/\/[\w.-]+$/.test(PUB()));
const HOST=()=>ACC()+'.r2.cloudflarestorage.com';
const hmac=(k,s)=>crypto.createHmac('sha256',k).update(s).digest();
const hex=s=>crypto.createHash('sha256').update(s).digest('hex');
const enc=s=>encodeURIComponent(s).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
const pathOf=key=>'/'+enc(BK())+'/'+String(key).split('/').map(enc).join('/');
const stamp=()=>{const d=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+/,'');return{amz:d,day:d.slice(0,8)}};
const keyFor=day=>hmac(hmac(hmac(hmac('AWS4'+SK(),day),'auto'),'s3'),'aws4_request');
/* signature d'une requête : en-têtes (minuscules) et paramètres d'adresse */
function sign(method,path,query,headers,day,amz){const hk=Object.keys(headers).sort(),sh=hk.join(';');
  const cq=Object.keys(query).sort().map(k=>enc(k)+'='+enc(query[k])).join('&');
  const cr=[method,path,cq,hk.map(k=>k+':'+String(headers[k]).trim()+'\n').join(''),sh,'UNSIGNED-PAYLOAD'].join('\n');
  const scope=day+'/auto/s3/aws4_request',sts=['AWS4-HMAC-SHA256',amz,scope,hex(cr)].join('\n');
  return{sig:crypto.createHmac('sha256',keyFor(day)).update(sts).digest('hex'),sh,scope,cq}}
/* adresse d'envoi direct depuis le téléphone (PUT), valable « sec » secondes, type de fichier imposé */
function presignPut(key,type,sec=1200){const{amz,day}=stamp(),path=pathOf(key),H={host:HOST(),'content-type':type};
  const q={'X-Amz-Algorithm':'AWS4-HMAC-SHA256','X-Amz-Credential':AK()+'/'+day+'/auto/s3/aws4_request','X-Amz-Date':amz,'X-Amz-Expires':String(sec),'X-Amz-SignedHeaders':'content-type;host'};
  const{sig,cq}=sign('PUT',path,q,H,day,amz);return'https://'+HOST()+path+'?'+cq+'&X-Amz-Signature='+sig}
/* adresse de lecture temporaire : le fichier est téléchargé sous son nom, jamais exécuté dans l'application */
function presignGet(key,name,sec=43200){const{amz,day}=stamp(),path=pathOf(key),q={'X-Amz-Algorithm':'AWS4-HMAC-SHA256','X-Amz-Credential':AK()+'/'+day+'/auto/s3/aws4_request','X-Amz-Date':amz,'X-Amz-Expires':String(sec),'X-Amz-SignedHeaders':'host','response-content-disposition':"attachment; filename*=UTF-8''"+enc(name)};
  const{sig,cq}=sign('GET',path,q,{host:HOST()},day,amz);return'https://'+HOST()+path+'?'+cq+'&X-Amz-Signature='+sig}
/* premiers octets d'un fichier : pour vérifier que son contenu correspond à son type */
async function peek(key,n=4096){const r=await req('GET',key,{extra:{range:'bytes=0-'+(n-1)}});if(!r.ok)return null;return Buffer.from(await r.arrayBuffer()).subarray(0,n)}
/* requête signée depuis le serveur */
async function req(method,key,{body,type,query,extra}={}){const{amz,day}=stamp(),path=key==null?'/'+enc(BK()):pathOf(key);
  const H={host:HOST(),'x-amz-date':amz,'x-amz-content-sha256':'UNSIGNED-PAYLOAD',...(type?{'content-type':type}:{}),...(extra||{})};
  const{sig,sh,scope,cq}=sign(method,path,query||{},H,day,amz);const{host,...send}=H;
  send.authorization='AWS4-HMAC-SHA256 Credential='+AK()+'/'+scope+', SignedHeaders='+sh+', Signature='+sig;
  return fetch('https://'+HOST()+path+(cq?'?'+cq:''),{method,headers:send,body})}
const urlOf=key=>PUB()+'/'+String(key).split('/').map(enc).join('/');
/* clé R2 d'une adresse publique, ou '' si l'adresse n'est pas chez nous */
function keyOfUrl(u){try{const p=PUB();if(!p||typeof u!=='string'||!u.startsWith(p+'/'))return'';const k=decodeURIComponent(new URL(u).pathname.slice(new URL(p).pathname.replace(/\/$/,'').length+1));return/^[\w./-]{1,200}$/.test(k)&&!k.includes('..')?k:''}catch(e){return''}}
async function head(key){try{const r=await req('HEAD',key);if(!r.ok)return null;return{size:+r.headers.get('content-length')||0,type:String(r.headers.get('content-type')||'')}}catch(e){return null}}
async function put(key,buf,type){const r=await req('PUT',key,{body:buf,type,extra:{'cache-control':'public, max-age=31536000, immutable'}});if(!r.ok)throw new Error('r2 put '+r.status);return urlOf(key)}
async function del(keys){for(const k of(Array.isArray(keys)?keys:[keys]).filter(Boolean)){try{await req('DELETE',k)}catch(e){}}}
/* autorisation des envois depuis le navigateur (CORS) : posée une fois, refaite si les réglages changent */
/* autorisation des envois depuis le navigateur (CORS) : on vérifie d'abord si une règle existe (posée ici ou à la main dans Cloudflare),
   sinon on la pose ; si Cloudflare refuse (jeton sans le droit « Admin »), on réessaie au plus toutes les 10 minutes */
async function preflight(){try{const r=await fetch('https://'+HOST()+pathOf('v/essai.mp4'),{method:'OPTIONS',headers:{origin:'https://boutique-facile.vercel.app','access-control-request-method':'PUT','access-control-request-headers':'content-type'}});
  return r.ok&&!!r.headers.get('access-control-allow-origin')}catch(e){return false}}
async function cors(L){if(!on())return false;const tag=L.sha(ACC()+'|'+BK()).slice(0,12),[cur,ko]=await L.pipe([['GET','bf:r2cors'],['GET','bf:r2corsko']]);if(cur===tag)return true;
  const done=async()=>{await L.pipe([['SET','bf:r2cors',tag,'EX','86400'],['DEL','bf:r2corsko']]);return true};if(await preflight())return done();if(ko)return false;
  const xml='<?xml version="1.0" encoding="UTF-8"?><CORSConfiguration><CORSRule><AllowedOrigin>*</AllowedOrigin><AllowedMethod>PUT</AllowedMethod><AllowedMethod>GET</AllowedMethod><AllowedMethod>HEAD</AllowedMethod><AllowedHeader>*</AllowedHeader><ExposeHeader>ETag</ExposeHeader><MaxAgeSeconds>86400</MaxAgeSeconds></CORSRule></CORSConfiguration>';
  try{const r=await req('PUT',null,{body:xml,type:'application/xml',query:{cors:''},extra:{'content-md5':crypto.createHash('md5').update(xml).digest('base64')}});
    if(r.ok)return done();console.error('r2 cors',r.status,(await r.text()).slice(0,200))}catch(e){console.error('r2 cors',e&&e.message)}await L.kv1('SET','bf:r2corsko','1','EX','600').catch(()=>{});return false}
/* état pour le tableau de bord : 'ok' ou 'ko' (les téléphones ne peuvent pas encore envoyer chez R2) */
const corsState=async L=>(await cors(L))?'ok':'ko';
/* image en base64 (data:image/…) → fichier R2, renvoie l'adresse publique */
const DATA_RE=/^data:image\/(jpeg|png|webp|gif);base64,([A-Za-z0-9+/=]+)$/;
async function putData(key,data){const m=String(data||'').match(DATA_RE);if(!m)return'';const ext=m[1]==='jpeg'?'jpg':m[1];return put(key+'.'+ext,Buffer.from(m[2],'base64'),'image/'+m[1])}
const R2_REF=/^r2:/;
/* ---------- comptes : espace vidéo pris par boutique ou créateur (vidéos et miniatures), total des photos chez R2 ---------- */
async function used(L,sid){return Math.max(0,+(await L.kv1('HGET','bf:mused',sid))||0)}
async function addUsed(L,sid,bytes,where){const n=Math.round(+bytes||0);if(!n)return;const P=[['HINCRBY','bf:mtot',where||'r2',String(n)]];if(sid)P.push(['HINCRBY','bf:mused',sid,String(n)]);await L.pipe(P).catch(()=>{})}
module.exports={on,presignPut,presignGet,peek,urlOf,keyOfUrl,head,put,putData,del,cors,corsState,used,addUsed,R2_REF,DATA_RE,pub:PUB};
