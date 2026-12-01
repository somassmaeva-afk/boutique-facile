/* Boutique Facile · synchronisation entre appareils (Upstash Redis) · © 2026 MESMIN — Tous droits réservés */
const crypto=require('crypto');
const envEnd=re=>{const k=Object.keys(process.env).find(x=>re.test(x));return k?process.env[k]:''};
const KV_URL=process.env.KV_REST_API_URL||process.env.UPSTASH_REDIS_REST_URL||envEnd(/(KV_REST_API_URL|REDIS_REST_URL)$/),KV_TOK=process.env.KV_REST_API_TOKEN||process.env.UPSTASH_REDIS_REST_TOKEN||envEnd(/(KV_REST_API_TOKEN|REDIS_REST_TOKEN)$/);
async function pipe(cmds){const r=await fetch(KV_URL.replace(/\/$/,'')+'/pipeline',{method:'POST',headers:{Authorization:'Bearer '+KV_TOK,'Content-Type':'application/json'},body:JSON.stringify(cmds)});
  if(!r.ok)throw new Error('kv '+r.status);return(await r.json()).map(x=>{if(x.error)throw new Error(x.error);return x.result})}
const isO=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function mrg(b,s,c){
 if(s===undefined)return c;if(c===undefined)return s;
 if(typeof s==='number'&&typeof c==='number'&&typeof b==='number')return s+(c-b);
 if(eq(c,b))return s;if(eq(s,b))return c;
 if(Array.isArray(s)&&Array.isArray(c)){const B=Array.isArray(b)?b:[],idd=a=>a.every(x=>isO(x)&&x.id!=null);
  if(idd(s)&&idd(c)&&idd(B)){const mb=new Map(B.map(x=>[x.id,x])),ms=new Map(s.map(x=>[x.id,x])),mc=new Map(c.map(x=>[x.id,x])),out=[];
   for(const x of s){if(mc.has(x.id))out.push(mrg(mb.get(x.id),x,mc.get(x.id)));else if(mb.has(x.id)&&eq(mb.get(x.id),x)){}else out.push(x)}
   for(const x of c)if(!ms.has(x.id)&&!mb.has(x.id))out.push(x);return out}
  const k=x=>JSON.stringify(x),kb=new Set(B.map(k)),kc=new Set(c.map(k)),ks=new Set(s.map(k)),out=s.filter(x=>!(kb.has(k(x))&&!kc.has(k(x))));
  for(const x of c)if(!kb.has(k(x))&&!ks.has(k(x)))out.push(x);return out}
 if(isO(s)&&isO(c)){const B=isO(b)?b:{},o={};for(const key of new Set([...Object.keys(s),...Object.keys(c)])){const inB=key in B;
   if(!(key in c)&&inB&&eq(B[key],s[key]))continue;if(!(key in s)&&inB&&eq(B[key],c[key]))continue;
   const v=mrg(B[key],s[key],c[key]);if(v!==undefined)o[key]=v}return o}
 if(typeof s==='number'&&typeof c==='number'&&typeof b==='number')return s+(c-b);
 return c}
module.exports=async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  if(req.method==='GET'){res.status(200).json({ok:!!(KV_URL&&KV_TOK)});return}
  if(req.method!=='POST'){res.status(405).json({error:'method'});return}
  if(!KV_URL||!KV_TOK){res.status(503).json({error:'not_configured'});return}
  try{
    let body=req.body;if(typeof body==='string')body=JSON.parse(body);body=body||{};
    const k=String(body.k||'');if(!/^[A-Z2-9]{20}$/.test(k)){res.status(400).json({error:'bad_key'});return}
    const ns='bf:'+crypto.createHash('sha256').update('boutique-facile:'+k).digest('hex').slice(0,40),D=ns+':d',R=ns+':r';
    const push=body.push&&typeof body.push==='object'?body.push:{},revs=body.revs&&typeof body.revs==='object'?body.revs:{};
    const names=Object.keys(push).filter(n=>/^[\w:.-]{1,80}$/.test(n)).slice(0,80);
    if(body.join){const[n]=await pipe([['HEXISTS',D,'team']]);if(!n){res.status(404).json({error:'unknown'});return}}
    for(const n of names){const[cur]=await pipe([['HGET',D,n]]);const s=cur==null?undefined:JSON.parse(cur),c=push[n]&&push[n].c;if(c===undefined)continue;
      const m=mrg(push[n].b,s,c);await pipe([['HSET',D,n,JSON.stringify(m)],['HINCRBY',R,n,1]])}
    const[all]=await pipe([['HGETALL',R]]),RV={};for(let i=0;i<(all||[]).length;i+=2)RV[all[i]]=+all[i+1];
    const want=Object.keys(RV).filter(n=>names.includes(n)||!(+revs[n]>=RV[n])),docs={};
    for(const n of want){const[v]=await pipe([['HGET',D,n]]);if(v!=null)docs[n]={v:JSON.parse(v),rev:RV[n]}}
    res.status(200).json({docs,revs:RV,t:Date.now()})
  }catch(e){res.status(500).json({error:'server',msg:String(e&&e.message||e).slice(0,120)})}
};
