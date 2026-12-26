/* petite base en mémoire qui parle comme Upstash (REST, /pipeline) : seulement pour les essais, jamais en ligne
   Utilisation : const R=require('./redis.js'); await R.start(); process.env est réglé tout seul. */
const http=require('http');
const D=new Map(),X=new Map(),alive=k=>{if(X.has(k)&&X.get(k)<Date.now()){D.delete(k);X.delete(k)}return D.get(k)},H=k=>{let h=alive(k);if(!h)D.set(k,h=new Map());return h};
const C={GET:k=>alive(k)??null,MGET:(...k)=>k.map(x=>alive(x)??null),DEL:(...k)=>k.reduce((n,x)=>n+(D.delete(x)?1:0),0),EXPIRE:(k,s)=>{X.set(k,Date.now()+s*1e3);return 1},TTL:()=>-1,PTTL:()=>-1,
  SET(k,v,...o){const u=o.map(x=>String(x).toUpperCase());if(u.includes('NX')&&alive(k)!=null)return null;D.set(k,String(v));X.delete(k);const i=u.indexOf('EX');if(i>=0)X.set(k,Date.now()+(+o[i+1])*1e3);return'OK'},
  INCR:k=>C.INCRBY(k,1),INCRBY(k,n){const v=+(alive(k)||0)+ +n;D.set(k,String(v));return v},
  HGET:(k,f)=>(alive(k)||new Map()).get(f)??null,HMGET:(k,...f)=>f.map(x=>C.HGET(k,x)),HSET(k,...a){const h=H(k);let n=0;for(let i=0;i<a.length;i+=2){if(!h.has(a[i]))n++;h.set(a[i],String(a[i+1]))}return n},
  HSETNX(k,f,v){const h=H(k);if(h.has(f))return 0;h.set(f,String(v));return 1},HDEL:(k,...f)=>f.reduce((n,x)=>n+((alive(k)||new Map()).delete(x)?1:0),0),HVALS:k=>[...(alive(k)||new Map()).values()],HGETALL:k=>[...(alive(k)||new Map())].flat(),HLEN:k=>(alive(k)||new Map()).size,HEXISTS:(k,f)=>(alive(k)||new Map()).has(f)?1:0,HINCRBY(k,f,n){const v=+(C.HGET(k,f)||0)+ +n;C.HSET(k,f,v);return v},
  RPUSH(k,...v){let l=alive(k);if(!l)D.set(k,l=[]);l.push(...v.map(String));return l.length},LLEN:k=>(alive(k)||[]).length,LRANGE(k,a,b){const l=alive(k)||[],n=l.length;a=+a<0?n+ +a:+a;b=+b<0?n+ +b:+b;return l.slice(Math.max(0,a),b+1)},LTRIM:()=>'OK',
  HKEYS:k=>[...(alive(k)||new Map()).keys()],ZRANGEBYSCORE:()=>[],SMEMBERS:k=>[...(alive(k)||[])],SADD(k,...v){let l=alive(k);if(!l)D.set(k,l=new Set());v.forEach(x=>l.add(x));return 1},SREM:()=>0,ZRANGE:()=>[],SCAN:()=>['0',[...D.keys()]],
  /* seul script utilisé ici : l'écriture conditionnelle de api/_lib.js */
  HINCRBYFLOAT:(k,f,n)=>String(C.HINCRBY(k,f,n)),
  /* et les deux de api/_flotte_wal.js */
  EVAL(s,n,...a){const K=a.slice(0,+n),V=a.slice(+n);if(s.startsWith('--flotte-wal')){const d=C.HGET(K[2],V[0]);if(s.startsWith('--flotte-wal-pull')){if(d)return[2,d];const b=+(C.HGET(K[0],'b')||0);if(b<+V[1])return[-1,String(b)];C.HINCRBY(K[0],'b',-V[1]);C.HSET(K[2],V[0],V[1]);C.HINCRBY(K[3],V[2],V[1]);C.RPUSH(K[1],V[3]);return[1,V[1]]}if(!d)return[0,'0'];if(!C.HSETNX(K[2],'r:'+V[0],d))return[2,d];C.HINCRBY(K[0],'b',d);C.HINCRBY(K[3],V[2],-d);C.RPUSH(K[1],V[3]);return[1,d]}if(!s.includes('HINCRBY'))return 0;if((C.HGET(K[1],V[0])||'0')!==V[1])return-1;C.HSET(K[0],V[0],V[2]);const r=C.HINCRBY(K[1],V[0],1);if(V[3])C.SET(K[2],V[3],'EX',V[4]);if(V.length>5)C.RPUSH(K[3],...V.slice(5));return r}};
let S=null;
exports.D=D;exports.start=()=>new Promise(ok=>{S=http.createServer((q,r)=>{let b='';q.on('data',x=>b+=x);q.on('end',()=>{const o=JSON.parse(b||'[]').map(([c,...a])=>{const f=C[String(c).toUpperCase()];if(!f)return{error:'commande '+c};try{return{result:f(...a.map(String))}}catch(e){return{error:e.message}}});r.setHeader('content-type','application/json');r.end(JSON.stringify(o))})}).listen(0,'127.0.0.1',()=>{process.env.KV_REST_API_URL='http://127.0.0.1:'+S.address().port;process.env.KV_REST_API_TOKEN='essai';ok(S)})});
exports.stop=()=>S&&S.close();
