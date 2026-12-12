/* Boutique Facile · Vidéos du Marché : fil « Découvrir », publication par les commerçants, mises en avant, statistiques · © 2026 MESMIN — Tous droits réservés */
const L=require('./_lib.js');
const isO=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const s=(x,n)=>String(x==null?'':x).replace(/[\u0000-\u001f]/g,' ').trim().slice(0,n);
const RW=process.env.BLOB_READ_WRITE_TOKEN||'',STORE=RW.split('_')[3]||'',BAPI=(process.env.VERCEL_BLOB_API_URL||'https://vercel.com/api/blob').replace(/\/$/,''),BVER='13';
const blobOk=()=>!!(RW&&STORE);
const MAXB=60*1024*1024,TYPES=['video/mp4','video/webm','video/quicktime'];
/* vidéos publiées chaque semaine selon l'abonnement de la boutique (l'essai donne le niveau Pro) */
const QUOTA={gratuit:1,starter:3,essai:10,pro:10,business:30},MAXON=40;
const IP=req=>String(req.headers['x-forwarded-for']||'').split(',')[0].trim()||'ip';
const VID_RE=/^v[0-9a-f]{12}$/,DID_RE=/^[0-9a-f]{16,40}$/;
/* réglages du super administrateur : prix de la mise en avant, lancement gratuit */
async function cfg(){let c=null;try{c=JSON.parse(await L.kv1('GET','bf:vcfg')||'null')}catch(e){}return Object.assign({price:1000,free:true,freeMax:3},isO(c)?c:{})}
async function allVids(){const a=await L.kv1('HGETALL','bf:vid')||[],out=[];for(let i=0;i<a.length;i+=2){try{const v=JSON.parse(a[i+1]);if(isO(v)&&v.id)out.push(v)}catch(e){}}return out}
async function getVid(id){if(!VID_RE.test(String(id||'')))return null;try{return JSON.parse(await L.kv1('HGET','bf:vid',id)||'null')}catch(e){return null}}
const putVid=v=>L.kv1('HSET','bf:vid',v.id,JSON.stringify(v));
async function spAll(){const a=await L.kv1('HGETALL','bf:vsp')||[],m={};for(let i=0;i<a.length;i+=2){try{m[a[i]]=JSON.parse(a[i+1])}catch(e){}}return m}
async function reqAll(){const a=await L.kv1('HGETALL','bf:vreq')||[],m={};for(let i=0;i<a.length;i+=2){try{m[a[i]]=JSON.parse(a[i+1])}catch(e){}}return m}
const spOn=sp=>!!sp&&+sp.until>Date.now();
/* statistiques : vues, clics « Voir l'article », ajouts au panier, commandes, montant commandé, partages, j'aime */
async function stats(ids){if(!ids.length)return{};const r=await L.pipe(ids.flatMap(id=>[['HGETALL','bf:vst:'+id],['SCARD','bf:vlk:'+id]])),m={};
  ids.forEach((id,j)=>{const a=r[2*j]||[],o={v:0,k:0,c:0,o:0,ca:0,s:0};for(let i=0;i<a.length;i+=2)o[a[i]]=+a[i+1]||0;o.l=+r[2*j+1]||0;m[id]=o});return m}
const posterUrl=v=>v.pv?'/api/video?a=poster&id='+v.id+'&v='+v.pv:'';
const IMG_RE=/^data:image\/(jpeg|webp|png);base64,([A-Za-z0-9+/=]+)$/;
/* ---------- Vercel Blob : jeton d'envoi direct depuis le téléphone, vérification, suppression ---------- */
function clientToken(pathname){const payload=Buffer.from(JSON.stringify({pathname,allowedContentTypes:TYPES,maximumSizeInBytes:MAXB,addRandomSuffix:false,allowOverwrite:false,validUntil:Date.now()+20*60000})).toString('base64');
  const key=L.crypto.createHmac('sha256',RW).update(payload).digest('hex');return'vercel_blob_client_'+STORE+'_'+Buffer.from(key+'.'+payload).toString('base64')}
const bHead=async url=>{const r=await fetch(BAPI+'/?'+new URLSearchParams({url}),{headers:{authorization:'Bearer '+RW,'x-api-version':BVER}});return r.ok?r.json():null};
const bDel=async urls=>{try{await fetch(BAPI+'/delete',{method:'POST',headers:{authorization:'Bearer '+RW,'x-api-version':BVER,'content-type':'application/json'},body:JSON.stringify({urls})})}catch(e){}};
const urlOk=u=>{try{const x=new URL(u);return x.protocol==='https:'&&x.hostname===STORE.toLowerCase()+'.public.blob.vercel-storage.com'}catch(e){return false}};
/* ---------- boutique du commerçant (code administrateur de la synchronisation) ---------- */
async function merchant(q){const k=String(q.k||'');if(!/^[A-Z2-9]{20}$/.test(k))return null;const ko=await L.keyOf(k);if(!ko||ko.r!=='a')return null;
  const sid=await L.kv1('HGET','bf:nsmap',ko.ns),rec=sid&&await L.getShop(sid);if(!rec)return null;return{sid,rec}}
async function shIdx(sid){try{const o=JSON.parse(await L.kv1('GET','bf:vsh:'+sid)||'null');if(isO(o))return{ids:Array.isArray(o.ids)?o.ids:[],ts:Array.isArray(o.ts)?o.ts:[]}}catch(e){}return{ids:[],ts:[]}}
const putIdx=(sid,o)=>L.kv1('SET','bf:vsh:'+sid,JSON.stringify({ids:o.ids.slice(-200),ts:o.ts.filter(t=>Date.now()-t<8*L.DAY).slice(-60)}));
const quotaOf=rec=>QUOTA[L.effPlan(rec)]||QUOTA.gratuit;
async function mine(m){const I=await shIdx(m.sid),V=(await Promise.all(I.ids.map(getVid))).filter(Boolean),St=await stats(V.map(v=>v.id)),SP=await spAll(),RQ=await reqAll(),C=await cfg(),S=await L.settings();
  const wk=I.ts.filter(t=>Date.now()-t<7*L.DAY),qt=quotaOf(m.rec);
  return{blob:blobOk(),plan:m.rec.plan||'',quota:qt,used:wk.length,next:wk.length>=qt?Math.min(...wk)+7*L.DAY:0,ro:L.isRO(m.rec),price:C.price,free:!!C.free,freeMax:C.freeMax,contact:S.contact||'',payUrl:S.payUrl||'',...(L.moneyNow().momo.on&&L.moneyNow().momo.num?{momo:L.moneyNow().momo}:{}),
    list:V.sort((a,b)=>b.t-a.t).map(v=>({id:v.id,pid:v.pid,cap:v.cap,t:v.t,st:v.st,mod:v.mod||'',url:v.url,poster:posterUrl(v),dur:v.dur||0,st2:St[v.id],sp:spOn(SP[v.id])?SP[v.id]:null,rq:RQ[v.id]&&RQ[v.id].st==='att'?RQ[v.id]:null}))}}
async function merch(a,q,req,res){const m=await merchant(q);if(!m)return L.err(res,403,'key');
  if(a==='mine')return L.ok(res,await mine(m));
  if(L.isRO(m.rec))return L.err(res,403,'ro');
  if(a==='tok'){if(!blobOk())return L.err(res,503,'blob');const I=await shIdx(m.sid),wk=I.ts.filter(t=>Date.now()-t<7*L.DAY);
    if(wk.length>=quotaOf(m.rec))return L.err(res,429,'quota');if((await Promise.all(I.ids.map(getVid))).filter(v=>v&&v.st==='on').length>=MAXON)return L.err(res,429,'max');
    if(await L.limited('vtok:'+m.sid,30,86400))return L.err(res,429,'too_many');
    const type=TYPES.includes(String(q.type))?String(q.type):'video/mp4',ext=type==='video/webm'?'webm':type==='video/quicktime'?'mov':'mp4',pathname='v/'+m.sid+'/'+L.rnd(10)+'.'+ext;
    await L.kv1('SET','bf:vpend:'+L.sha(pathname),m.sid,'EX','7200');return L.ok(res,{token:clientToken(pathname),pathname,store:STORE,api:process.env.VIDEO_CLIENT_API||'https://vercel.com/api/blob',ver:BVER,type,max:MAXB})}
  if(a==='add'){if(req.method!=='POST')return L.err(res,405,'method');const url=String(q.url||''),pathname=String(q.pathname||'');
    if(!urlOk(url)||!/^v\/[\w-]{4,40}\/[0-9a-f]{20}\.(mp4|webm|mov)$/.test(pathname)||new URL(url).pathname!=='/'+pathname)return L.err(res,400,'url');
    if(await L.kv1('GET','bf:vpend:'+L.sha(pathname))!==m.sid)return L.err(res,403,'pending');
    const h=await bHead(url);if(!h||!(+h.size>0))return L.err(res,404,'blob');
    const pid=s(q.pid,40);if(!/^[\w-]{1,40}$/.test(pid))return L.err(res,400,'pid');
    const I=await shIdx(m.sid);if(I.ts.filter(t=>Date.now()-t<7*L.DAY).length>=quotaOf(m.rec)){await bDel([url]);return L.err(res,429,'quota')}
    const id='v'+L.rnd(6),pd=String(q.poster||''),v={id,sid:m.sid,pid,url,path:pathname,cap:s(q.cap,150),t:Date.now(),st:'on',dur:Math.max(0,Math.min(600,Math.round(+q.dur||0))),size:+h.size,type:String(h.contentType||'').slice(0,40)};
    if(IMG_RE.test(pd)&&pd.length<200000){v.pv=L.sha(pd).slice(0,10);await L.kv1('HSET','bf:vidp',id,pd)}
    await putVid(v);I.ids.push(id);I.ts.push(v.t);await putIdx(m.sid,I);await L.kv1('DEL','bf:vpend:'+L.sha(pathname));await L.kv1('DEL',FEED_C);return L.ok(res,await mine(m))}
  if(a==='vset'){if(req.method!=='POST')return L.err(res,405,'method');const v=await getVid(q.id);if(!v||v.sid!==m.sid)return L.err(res,404,'vid');const op=String(q.op||'');
    if(op==='hide')v.st='off';else if(op==='show'){if(v.mod)return L.err(res,403,'mod');v.st='on'}else if(op==='cap'){v.cap=s(q.cap,150)}else if(op==='pid'){const p=s(q.pid,40);if(!/^[\w-]{1,40}$/.test(p))return L.err(res,400,'pid');v.pid=p}
    else if(op==='del'){await delVid(v);await L.kv1('DEL',FEED_C);return L.ok(res,await mine(m))}else return L.err(res,400,'op');
    await putVid(v);await L.kv1('DEL',FEED_C);return L.ok(res,await mine(m))}
  /* mise en avant : gratuite pendant le lancement (une à la fois), sinon demande validée par le super administrateur après paiement */
  if(a==='boost'){if(req.method!=='POST')return L.err(res,405,'method');const v=await getVid(q.id);if(!v||v.sid!==m.sid||v.st!=='on'||v.mod)return L.err(res,404,'vid');const C=await cfg(),SP=await spAll();
    if(spOn(SP[v.id]))return L.err(res,409,'already');const days=Math.max(1,Math.min(30,Math.round(+q.days||1)));
    if(C.free){const I=await shIdx(m.sid);if(I.ids.some(x=>spOn(SP[x])))return L.err(res,409,'one');const d=Math.min(days,C.freeMax||3);
      await L.kv1('HSET','bf:vsp',v.id,JSON.stringify({until:Date.now()+d*L.DAY,days:d,t:Date.now(),free:1,by:'lancement'}));await L.kv1('HDEL','bf:vreq',v.id);await L.kv1('DEL',FEED_C);return L.ok(res,{...(await mine(m)),done:d})}
    await L.kv1('HSET','bf:vreq',v.id,JSON.stringify({sid:m.sid,shop:s(m.rec.name,80),tel:s(m.rec.tel,30),days,price:days*C.price,t:Date.now(),st:'att'}));return L.ok(res,{...(await mine(m)),asked:1})}
  if(a==='unboost'){if(req.method!=='POST')return L.err(res,405,'method');const v=await getVid(q.id);if(!v||v.sid!==m.sid)return L.err(res,404,'vid');await L.kv1('HDEL','bf:vreq',v.id);return L.ok(res,await mine(m))}
  return L.err(res,400,'action')}
async function delVid(v){await L.pipe([['HDEL','bf:vid',v.id],['HDEL','bf:vidp',v.id],['HDEL','bf:vsp',v.id],['HDEL','bf:vreq',v.id],['DEL','bf:vst:'+v.id],['DEL','bf:vlk:'+v.id]]);
  const I=await shIdx(v.sid);I.ids=I.ids.filter(x=>x!==v.id);await putIdx(v.sid,I);if(v.url&&urlOk(v.url))await bDel([v.url])}
/* ---------- fil « Découvrir » : vidéos sponsorisées intercalées, puis les plus fraîches et les plus appréciées ---------- */
const FEED_C='bf:vfeed1';
async function base(){const raw=await L.kv1('GET',FEED_C);if(raw){try{return JSON.parse(raw)}catch(e){}}
  const F=await require('./market.js').buildAll(),SH={},IT={};F.shops.forEach(x=>SH[x.id]=x);F.items.forEach(i=>IT[i.s+'|'+i.id]=i);
  const V=(await allVids()).filter(v=>v.st==='on'&&!v.mod&&SH[v.sid]&&IT[v.sid+'|'+v.pid]).sort((a,b)=>b.t-a.t).slice(0,300),St=await stats(V.map(v=>v.id)),SP=await spAll();
  const list=V.map(v=>{const sh=SH[v.sid],i=IT[v.sid+'|'+v.pid],st=St[v.id];return{id:v.id,url:v.url,poster:posterUrl(v),cap:v.cap,t:v.t,dur:v.dur||0,sp:spOn(SP[v.id])?1:0,
    shop:{id:sh.id,name:sh.name,logo:sh.logo,cur:sh.cur,city:sh.city},item:{id:i.id,name:i.name,price:i.price,old:i.old||0,img:i.img,avail:i.avail,unit:i.unit},l:st.l,v:st.v,
    sc:(st.l*3+st.c*5+st.o*12+st.s*4+st.k*2)/(st.v+25)}});
  const B={t:Date.now(),list};try{await L.kv1('SET',FEED_C,JSON.stringify(B),'EX','60')}catch(e){}return B}
async function feed(q,res){const B=await base(),fol=new Set(String(q.fol||'').split(',').filter(x=>/^[\w-]{4,40}$/.test(x))),seen=new Set(String(q.seen||'').split(',').filter(x=>VID_RE.test(x)));
  const one=String(q.id||''),now=Date.now(),rk=v=>v.sc*2+Math.exp(-(now-v.t)/(4*L.DAY))*1.5+(fol.has(v.shop.id)?.8:0)+(seen.has(v.id)?-2:0)+(v.item.avail>0?0:-3)+Math.random()*.6;
  const sp=B.list.filter(v=>v.sp).map(v=>[rk(v)+Math.random()*2,v]).sort((a,b)=>b[0]-a[0]).map(x=>x[1]),rest=B.list.filter(v=>!v.sp).map(v=>[rk(v),v]).sort((a,b)=>b[0]-a[0]).map(x=>x[1]),out=[];
  /* une vidéo sponsorisée en premier, puis une toutes les 4 vidéos ; une même boutique n'apparaît pas deux fois de suite */
  let a=0,b=0;while(out.length<60&&(a<sp.length||b<rest.length)){const wantSp=out.length%4===0&&a<sp.length;let pick=null;
    if(wantSp)pick=sp[a++];else if(b<rest.length){let j=b;const last=out[out.length-1];while(j<rest.length&&last&&rest[j].shop.id===last.shop.id&&j<b+4)j++;if(j>=rest.length)j=b;pick=rest.splice(j,1)[0]}else pick=sp[a++];if(pick)out.push(pick)}
  if(one&&VID_RE.test(one)){const i=out.findIndex(v=>v.id===one);let v=i>=0?out.splice(i,1)[0]:B.list.find(x=>x.id===one);if(v)out.unshift(v)}
  return L.ok(res,{t:B.t,list:out.map(({sc,...v})=>v)})}
async function ev(q,req,res){if(req.method!=='POST')return L.err(res,405,'method');const ip=IP(req);if(await L.limited('vev:'+ip,900,3600))return L.err(res,429,'too_many');
  const v=await getVid(q.id),e=String(q.e||''),d=DID_RE.test(String(q.d||''))?String(q.d):L.sha(ip).slice(0,20);if(!v)return L.err(res,404,'vid');
  if(!['v','k','c','s'].includes(e))return L.err(res,400,'e');
  /* une vue, un clic, un ajout ou un partage comptés une fois par téléphone toutes les 6 heures */
  const fresh=await L.kv1('SET','bf:vsee:'+L.sha(e+'|'+v.id+'|'+d),'1','NX','EX','21600');if(fresh)await L.kv1('HINCRBY','bf:vst:'+v.id,e,1);return L.ok(res,{ok:1})}
async function like(q,req,res){if(req.method!=='POST')return L.err(res,405,'method');const ip=IP(req);if(await L.limited('vlk:'+ip,300,3600))return L.err(res,429,'too_many');
  const v=await getVid(q.id),d=String(q.d||'');if(!v||!DID_RE.test(d))return L.err(res,400,'like');const K='bf:vlk:'+v.id;
  const[,n]=await L.pipe([[q.on?'SADD':'SREM',K,d],['SCARD',K]]);return L.ok(res,{l:+n||0})}
async function poster(q,res){const id=String(q.id||'');if(!VID_RE.test(id))return L.err(res,400,'id');const d=await L.kv1('HGET','bf:vidp',id)||'',m=String(d).match(IMG_RE);if(!m)return L.err(res,404,'img');
  const buf=Buffer.from(m[2],'base64');res.statusCode=200;res.setHeader('Content-Type','image/'+m[1]);res.setHeader('Cache-Control','public, max-age=31536000, s-maxage=31536000, immutable');res.setHeader('Content-Length',buf.length);res.end(buf)}
/* commande passée après une vidéo : le commerçant voit ce que sa vidéo a fait vendre */
async function attrib(sid,order,vat){if(!isO(vat)||!order)return;const per={};for(const l of order.items||[]){const vid=String(vat[l.pid]||'');if(VID_RE.test(vid))per[vid]=(per[vid]||0)+Math.round(l.qty*l.price)}
  for(const[vid,amt]of Object.entries(per).slice(0,10)){const v=await getVid(vid);if(!v||v.sid!==sid)continue;await L.pipe([['HINCRBY','bf:vst:'+vid,'o',1],['HINCRBY','bf:vst:'+vid,'ca',amt]])}}
/* ---------- super administrateur (session vérifiée par admin.js) ---------- */
async function admin(a,b,res){
  if(a==='v_list'){const V=await allVids(),St=await stats(V.map(v=>v.id)),SP=await spAll(),RQ=await reqAll(),C=await cfg(),names={};
    for(const v of V)if(!(v.sid in names)){const r=await L.getShop(v.sid);names[v.sid]=r?{name:r.name||'',tel:r.tel||'',plan:r.plan||''}:{name:'',tel:'',plan:''}}
    const list=V.sort((x,y)=>y.t-x.t).map(v=>({...v,shop:names[v.sid].name,stel:names[v.sid].tel,plan:names[v.sid].plan,poster:posterUrl(v),st2:St[v.id],sp:SP[v.id]||null,rq:RQ[v.id]||null}));
    return L.ok(res,{list,cfg:C,blob:blobOk(),now:Date.now()})}
  if(a==='v_cfg'){const C=await cfg();if(b.price!=null)C.price=Math.max(0,Math.min(1e7,Math.round(+b.price)||0));if(b.free!=null)C.free=!!b.free;if(b.freeMax!=null)C.freeMax=Math.max(1,Math.min(30,Math.round(+b.freeMax)||3));
    await L.kv1('SET','bf:vcfg',JSON.stringify(C));return L.ok(res,{cfg:C})}
  if(a==='v_set'){const v=await getVid(b.id);if(!v)return L.err(res,404,'vid');const op=String(b.op||''),why=String(b.why||'').replace(/\s+/g,' ').trim().slice(0,160);
    if(op==='sponsor'){const d=Math.max(1,Math.min(90,Math.round(+b.days)||1)),SP=await spAll(),cur=SP[v.id],from=spOn(cur)?+cur.until:Date.now();
      await L.kv1('HSET','bf:vsp',v.id,JSON.stringify({until:from+d*L.DAY,days:d+(spOn(cur)?+cur.days||0:0),t:Date.now(),by:'admin',paid:Math.max(0,Math.round(+b.paid||0))}));
      const r=await reqAll();if(r[v.id]){r[v.id].st='ok';r[v.id].done=Date.now();await L.kv1('HSET','bf:vreq',v.id,JSON.stringify(r[v.id]))}}
    else if(op==='unsponsor')await L.kv1('HDEL','bf:vsp',v.id);
    else if(op==='refuse'){const r=await reqAll();if(r[v.id]){r[v.id].st='non';r[v.id].why=why;await L.kv1('HSET','bf:vreq',v.id,JSON.stringify(r[v.id]))}}
    else if(op==='hide'){if(why.length<5)return L.err(res,400,'why');v.mod=why;v.st='off';await putVid(v);await L.kv1('HDEL','bf:vsp',v.id)}
    else if(op==='unhide'){delete v.mod;v.st='on';await putVid(v)}
    else if(op==='del'){if(why.length<5)return L.err(res,400,'why');await delVid(v)}
    else return L.err(res,400,'op');
    await L.kv1('DEL',FEED_C);return L.ok(res,{ok:1})}
  return L.err(res,400,'action')}
const MER=['mine','tok','add','vset','boost','unboost'];
module.exports=async(req,res)=>{if(L.KV_URL&&L.KV_TOK)await L.money().catch(()=>{});res.setHeader('Cache-Control','no-store');if(!L.KV_URL||!L.KV_TOK)return L.err(res,503,'not_configured');
  try{const q=req.method==='GET'?(req.query||{}):L.body(req),a=String(q.a||'');
    if(a==='feed')return await feed(q,res);
    if(a==='poster')return await poster(q,res);
    if(a==='ev')return await ev(q,req,res);
    if(a==='like')return await like(q,req,res);
    if(MER.includes(a))return await merch(a,q,req,res);
    return L.err(res,400,'action')}catch(e){console.error('video',e&&e.message);return L.err(res,500,'server')}};
module.exports.attrib=attrib;module.exports.admin=admin;module.exports.vcfg=cfg;
