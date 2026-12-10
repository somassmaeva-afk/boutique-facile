/* Boutique Facile · synchronisation entre appareils (Upstash Redis) · © 2026 MESMIN — Tous droits réservés */
const L=require('./_lib.js'),{pipe}=L,KV_URL=L.KV_URL,KV_TOK=L.KV_TOK;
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
    const ns=L.nsOf(k),D=ns+':d',R=ns+':r';
    const sid=await L.kv1('HGET','bf:nsmap',ns),rec=sid?await L.getShop(sid):null,ro=L.isRO(rec);
    const push=body.push&&typeof body.push==='object'?body.push:{},revs=body.revs&&typeof body.revs==='object'?body.revs:{};
    const names=Object.keys(push).filter(n=>/^[\w:.-]{1,80}$/.test(n)).slice(0,80);
    if(body.join){const[n]=await pipe([['HEXISTS',D,'team']]);if(!n){res.status(404).json({error:'unknown'});return}}
    const fail=[],idOk=x=>typeof x==='string'&&/^[A-Za-z0-9]{8,40}$/.test(x),dev=idOk(body.dev)?body.dev:'';
    /* Envoi sans doublon : chaque envoi porte un numéro (id) et le numéro du dernier envoi dont l'appareil a reçu la réponse (ack).
       Le serveur garde, pour chaque appareil et document, le dernier envoi appliqué. Si l'appareil n'a pas reçu la réponse de cet envoi
       (coupure de connexion), on part de ce qu'il avait envoyé au lieu de son ancienne base : rien n'est compté deux fois. */
    if(!ro)for(const n of names){const p=push[n],c=p&&p.c;if(c===undefined)continue;const id=dev&&idOk(p.id)?p.id:'',ack=typeof p.ack==='string'?p.ack:'';
      const o=id?{LK:ns+':l:'+L.sha(n+'|'+dev).slice(0,32),rec:JSON.stringify({id,c}),ttl:120*86400}:{};
      const ok=await L.update(D,R,n,(cur,rec)=>{let base=p.b;if(id&&rec){try{const x=JSON.parse(rec);if(x&&x.id&&x.id!==ack)base=x.c}catch(e){}}
        return JSON.stringify(mrg(base,cur==null?undefined:JSON.parse(cur),c))},o);if(!ok)fail.push(n)}
    const[all]=await pipe([['HGETALL',R]]),RV={};for(let i=0;i<(all||[]).length;i+=2)RV[all[i]]=+all[i+1];
    const want=Object.keys(RV).filter(n=>(!ro&&names.includes(n))||fail.includes(n)||!(+revs[n]>=RV[n])),docs={};
    for(const n of want){const[v]=await pipe([['HGET',D,n]]);if(v!=null)docs[n]={v:JSON.parse(v),rev:RV[n]}}
    res.status(200).json({docs,revs:RV,t:Date.now(),ro,fail})
  }catch(e){res.status(500).json({error:'server',msg:String(e&&e.message||e).slice(0,120)})}
};
