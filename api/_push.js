/* Boutique Facile · alertes sur les téléphones : livreurs, boutiques et clients (Web Push, sans service extérieur) · © 2026 MESMIN — Tous droits réservés
   - clés VAPID créées une seule fois et gardées dans la base ;
   - chaque message est chiffré pour le téléphone qui l'a demandé (RFC 8291, aes128gcm) ;
   - un abonnement refusé par le service du téléphone (404 ou 410) est oublié. */
const L=require('./_lib.js'),crypto=L.crypto;
const b64u=b=>Buffer.from(b).toString('base64').replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const ub64=s=>Buffer.from(String(s||'').replace(/-/g,'+').replace(/_/g,'/'),'base64');
let VK=null;
async function vapid(){if(VK)return VK;let v=null;try{v=JSON.parse(await L.kv1('GET','bf:vapid')||'null')}catch(e){}
  if(!v||!v.d){const{privateKey}=crypto.generateKeyPairSync('ec',{namedCurve:'P-256'});const j=privateKey.export({format:'jwk'});v={kty:'EC',crv:'P-256',x:j.x,y:j.y,d:j.d};
    /* première création : si un autre appel a écrit entre-temps, on garde la sienne */
    await L.kv1('SET','bf:vapid',JSON.stringify(v),'NX');try{v=JSON.parse(await L.kv1('GET','bf:vapid'))}catch(e){}}
  VK={jwk:v,pub:b64u(Buffer.concat([Buffer.from([4]),ub64(v.x),ub64(v.y)])),key:crypto.createPrivateKey({key:v,format:'jwk'})};return VK}
const hmac=(k,d)=>crypto.createHmac('sha256',k).update(d).digest();
/* chiffrement du message pour un abonnement (p256dh, auth) */
function encrypt(sub,text){const uaPub=ub64(sub.keys.p256dh),auth=ub64(sub.keys.auth);if(uaPub.length!==65||auth.length<16)throw new Error('keys');
  const ec=crypto.createECDH('prime256v1');ec.generateKeys();const asPub=ec.getPublicKey(),shared=ec.computeSecret(uaPub),salt=crypto.randomBytes(16);
  const ikm=hmac(hmac(auth,shared),Buffer.concat([Buffer.from('WebPush: info\0'),uaPub,asPub,Buffer.from([1])]));
  const prk=hmac(salt,ikm),cek=hmac(prk,Buffer.from('Content-Encoding: aes128gcm\0\x01')).subarray(0,16),nonce=hmac(prk,Buffer.from('Content-Encoding: nonce\0\x01')).subarray(0,12);
  const c=crypto.createCipheriv('aes-128-gcm',cek,nonce),body=Buffer.concat([c.update(Buffer.concat([Buffer.from(text),Buffer.from([2])])),c.final(),c.getAuthTag()]);
  const head=Buffer.alloc(21);salt.copy(head,0);head.writeUInt32BE(4096,16);head[20]=asPub.length;return Buffer.concat([head,asPub,body])}
function jwt(aud,key){const h=b64u(JSON.stringify({typ:'JWT',alg:'ES256'})),p=b64u(JSON.stringify({aud,exp:Math.floor(Date.now()/1000)+12*3600,sub:'https://boutique-facile.vercel.app'}));
  const sig=crypto.sign('sha256',Buffer.from(h+'.'+p),{key,dsaEncoding:'ieee-p1363'});return h+'.'+p+'.'+b64u(sig)}
/* un abonnement accepté : adresse https d'un service de notifications connu */
const PUSH_HOST=/^(fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com|[\w.-]+\.push\.apple\.com|[\w.-]+\.notify\.windows\.com|[\w.-]+\.push\.services\.mozilla\.com)$/;
function cleanSub(s){if(!s||typeof s!=='object'||!s.keys)return null;let u;try{u=new URL(String(s.endpoint||''))}catch(e){return null}
  if(u.protocol!=='https:'||!PUSH_HOST.test(u.hostname)||String(s.endpoint).length>800)return null;const p=String(s.keys.p256dh||''),a=String(s.keys.auth||'');
  if(!/^[\w-]{80,100}$/.test(p)||!/^[\w-]{16,32}$/.test(a))return null;return{endpoint:String(s.endpoint),keys:{p256dh:p,auth:a}}}
async function send1(sub,msg){const V=await vapid(),u=new URL(sub.endpoint);
  const r=await fetch(sub.endpoint,{method:'POST',signal:AbortSignal.timeout(7000),headers:{'Content-Type':'application/octet-stream','Content-Encoding':'aes128gcm',TTL:String(msg.ttl||3600),Urgency:'high',Topic:String(msg.tag||'bf').replace(/[^\w-]/g,'').slice(0,32)||'bf',Authorization:'vapid t='+jwt(u.origin,V.key)+', k='+V.pub},body:encrypt(sub,JSON.stringify(msg))});
  return r.status}
/* abonnements (téléphones qui reçoivent les alertes), rangés par liste :
   bf:cpush (un livreur, 5 téléphones), bf:spush (une boutique : propriétaire et vendeurs, 20 téléphones), bf:opush (une commande d'un client, 3 téléphones) */
const MAX={'bf:cpush':5,'bf:spush':20,'bf:opush':3};
async function subsOf(cid,H='bf:cpush'){try{const a=JSON.parse(await L.kv1('HGET',H,cid)||'[]');return Array.isArray(a)?a:[]}catch(e){return[]}}
async function addSub(cid,s,H='bf:cpush',extra){const sub=cleanSub(s);if(!sub)return false;const a=(await subsOf(cid,H)).filter(x=>x.endpoint!==sub.endpoint);a.push(extra?{...sub,...extra}:sub);await L.kv1('HSET',H,cid,JSON.stringify(a.slice(-(MAX[H]||5))));return true}
async function delSub(cid,endpoint,H){const a=await subsOf(cid,H),b=a.filter(x=>x.endpoint!==endpoint);if(b.length!==a.length)await L.kv1('HSET',H,cid,JSON.stringify(b));return a.length-b.length}
async function pushTo(cid,msg,H='bf:cpush'){const a=await subsOf(cid,H);if(!a.length)return 0;let n=0;const keep=[];
  await Promise.all(a.map(async s=>{let st=0;try{st=await send1(s,msg.urls?{...msg,urls:undefined,url:msg.urls[s.ap]||msg.url}:msg)}catch(e){st=0}if(st>=200&&st<300)n++;if(st!==404&&st!==410)keep.push(s)}));
  if(keep.length!==a.length)await L.kv1('HSET',H,cid,JSON.stringify(keep));return n}
module.exports={vapid,encrypt,jwt,cleanSub,addSub,delSub,pushTo,subsOf,send1,b64u,ub64};
