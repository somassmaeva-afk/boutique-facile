/* Boutique Facile · outils serveur partagés · © 2026 MESMIN — Tous droits réservés */
const crypto=require('crypto');
const envEnd=re=>{const k=Object.keys(process.env).find(x=>re.test(x));return k?process.env[k]:''};
const KV_URL=process.env.KV_REST_API_URL||process.env.UPSTASH_REDIS_REST_URL||envEnd(/(KV_REST_API_URL|REDIS_REST_URL)$/),KV_TOK=process.env.KV_REST_API_TOKEN||process.env.UPSTASH_REDIS_REST_TOKEN||envEnd(/(KV_REST_API_TOKEN|REDIS_REST_TOKEN)$/);
const DAY=864e5;
async function pipe(cmds){const r=await fetch(KV_URL.replace(/\/$/,'')+'/pipeline',{method:'POST',headers:{Authorization:'Bearer '+KV_TOK,'Content-Type':'application/json'},body:JSON.stringify(cmds)});
  if(!r.ok)throw new Error('kv '+r.status);return(await r.json()).map(x=>{if(x.error)throw new Error(x.error);return x.result})}
const kv1=async(...c)=>(await pipe([c]))[0];
const sha=s=>crypto.createHash('sha256').update(String(s)).digest('hex');
const rnd=(n=32)=>crypto.randomBytes(n).toString('hex');
const nsOf=k=>'bf:'+sha('boutique-facile:'+k).slice(0,40);
function body(req){let b=req.body;if(typeof b==='string'){try{b=JSON.parse(b)}catch(e){b={}}}return b&&typeof b==='object'?b:{}}
function same(a,b){a=Buffer.from(String(a));b=Buffer.from(String(b));return a.length===b.length&&crypto.timingSafeEqual(a,b)}
/* mots de passe */
const pwHash=(pw,salt)=>crypto.scryptSync(String(pw),salt,32,{N:16384,r:8,p:1}).toString('hex');
/* codes à 6 chiffres (TOTP, RFC 6238) : Google Authenticator, Microsoft Authenticator… */
const B32='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function b32enc(buf){let bits='';for(const b of buf)bits+=b.toString(2).padStart(8,'0');let s='';for(let i=0;i<bits.length;i+=5)s+=B32[parseInt(bits.slice(i,i+5).padEnd(5,'0'),2)];return s}
function b32dec(s){let bits='';for(const c of String(s).replace(/[=\s]/g,'').toUpperCase()){const i=B32.indexOf(c);if(i<0)continue;bits+=i.toString(2).padStart(5,'0')}const o=[];for(let i=0;i+8<=bits.length;i+=8)o.push(parseInt(bits.slice(i,i+8),2));return Buffer.from(o)}
function hotp(key,ctr){const b=Buffer.alloc(8);b.writeBigUInt64BE(BigInt(ctr));const h=crypto.createHmac('sha1',key).update(b).digest(),o=h[19]&15;return String(((h[o]&127)<<24|h[o+1]<<16|h[o+2]<<8|h[o+3])%1e6).padStart(6,'0')}
const newSecret=()=>b32enc(crypto.randomBytes(20));
function totpStep(secret,code,last){code=String(code||'').replace(/\D/g,'');if(code.length!==6)return 0;const st=Math.floor(Date.now()/30000),key=b32dec(secret);
  for(const d of[0,-1,1]){const s=st+d;if(s<=(last||0))continue;if(same(hotp(key,s),code))return s}return 0}
const otpUri=(label,secret)=>'otpauth://totp/'+encodeURIComponent('Boutique Facile:'+label)+'?secret='+secret+'&issuer=Boutique%20Facile&digits=6&period=30';
/* limite d'essais */
async function limited(key,max,sec){const[n]=await pipe([['INCR','bf:rl:'+key],['EXPIRE','bf:rl:'+key,sec]]);return n>max}
/* boutiques et abonnements */
async function getShop(id){const v=await kv1('HGET','bf:shops',id);return v?JSON.parse(v):null}
const putShop=r=>kv1('HSET','bf:shops',r.id,JSON.stringify(r));
async function settings(){const v=await kv1('GET','bf:settings');return Object.assign({trialDays:14,contact:''},v?JSON.parse(v):{})}
const isRO=r=>!!r&&(r.status==='blocked'||(r.exp&&Date.now()>r.exp));
const pub=(r,S)=>({status:r.status,plan:r.plan,exp:r.exp,ro:isRO(r),tfa:!!r.tfaOn,contact:(S&&S.contact)||'',payUrl:(S&&S.payUrl)||'',now:Date.now()});
const ok=(res,o)=>{res.setHeader('Cache-Control','no-store');res.status(200).json(o)};
const err=(res,c,e)=>{res.setHeader('Cache-Control','no-store');res.status(c).json({error:e})};
module.exports={crypto,KV_URL,KV_TOK,DAY,pipe,kv1,sha,rnd,nsOf,body,same,pwHash,newSecret,totpStep,otpUri,limited,getShop,putShop,settings,isRO,pub,ok,err,hotp,b32dec};
