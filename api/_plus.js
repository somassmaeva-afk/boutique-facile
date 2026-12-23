/* Boutique Facile · Prix du jour du Marché, repère de livraison (note vocale et photo du portail), rapport du soir du patron · © 2026 MESMIN — Tous droits réservés */
const L=require('./_lib.js'),PU=require('./_push.js');
const isO=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const s=(x,n)=>String(x==null?'':x).replace(/[\u0000-\u001f]/g,' ').trim().slice(0,n);
const nrm=t=>String(t||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9.,]+/g,' ');

/* ---------- Prix du jour : produits de base, prix le plus bas vu aujourd'hui dans les boutiques du Marché ----------
   Le prix est ramené au kilo ou au litre quand le nom ou l'unité de l'article le permet (« Riz 25 kg », « Huile 5 L », article vendu au kg). */
const STAPLES=[
  ['riz','Riz','🍚',/\briz\b/],['huile','Huile','🫗',/\bhuile\b/],['sucre','Sucre','🧂',/\bsucre\b/],['mais','Maïs','🌽',/\bmais\b/],
  ['gari','Gari','🥣',/\bgari\b/],['farine','Farine','🌾',/\bfarine\b/],['tomate','Tomate','🍅',/\btomates?\b/],['oignon','Oignon','🧅',/\boignons?\b/],
  ['haricot','Haricot, niébé','🫘',/\b(haricots?|niebe|cornille)\b/],['lait','Lait','🥛',/\blait\b/],['pates','Pâtes','🍝',/\b(pates|spaghettis?|macaronis?)\b/],
  ['poisson','Poisson','🐟',/\b(poissons?|chinchards?|maquereaux?|tilapias?)\b/],['savon','Savon','🧼',/\bsavons?\b/],['ciment','Ciment','🧱',/\bciment\b/]];
/* quantité contenue dans l'article : { q: quantité en kg ou en litres, u: 'kg' | 'L' } */
function sizeOf(name,unit){const t=nrm(name),u=nrm(unit).trim();
  const m=t.match(/(\d+(?:[.,]\d+)?)\s*(kg|kgs|kilos?|g|gr|grammes?|l|litres?|cl|ml)\b/);
  if(m){const v=parseFloat(m[1].replace(',','.'));if(!(v>0))return null;const k=m[2];
    if(/^kg|^kilo/.test(k))return{q:v,u:'kg'};if(/^g/.test(k))return{q:v/1000,u:'kg'};if(k==='cl')return{q:v/100,u:'L'};if(k==='ml')return{q:v/1000,u:'L'};return{q:v,u:'L'}}
  if(u==='kg'||/^kilo/.test(u))return{q:1,u:'kg'};if(u==='l'||/^litre/.test(u))return{q:1,u:'L'};if(u==='g'||u==='gramme')return{q:.001,u:'kg'};
  return null}
const dayOf=(t,tz)=>{try{return new Intl.DateTimeFormat('en-CA',{timeZone:tz||'Africa/Porto-Novo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(t))}catch(e){return new Date(t).toISOString().slice(0,10)}};
/* F : catalogue du Marché (boutiques et articles, déjà construit pour l'accueil) · par pays */
async function prices(F){const K='bf:pj:cache';try{const c=await L.kv1('GET',K);if(c)return JSON.parse(c)}catch(e){}
  const SH={};(F.shops||[]).forEach(x=>{SH[x.id]=x});const by={};
  for(const i of F.items||[]){if(!(i.avail>0)||!(i.price>0))continue;const sh=SH[i.s];if(!sh)continue;const t=nrm(i.name);
    const st=STAPLES.find(x=>x[3].test(t));if(!st)continue;const c=sh.country||'',z=sizeOf(i.name,i.unit),per=z?Math.round(i.price/z.q):0;
    const g=(by[c]=by[c]||{});(g[st[0]]=g[st[0]]||[]).push({s:i.s,id:i.id,name:i.name,unit:i.unit,price:i.price,per,pu:z?z.u:'',shop:sh.name,mkt:sh.mkt||'',cur:sh.cur})}
  const today=dayOf(Date.now()),ago=dayOf(Date.now()-7*L.DAY),out={};
  for(const[c,g]of Object.entries(by)){const rows=[];
    for(const st of STAPLES){const L0=g[st[0]];if(!L0||!L0.length)continue;
      const w=L0.filter(x=>x.per>0),base=w.length?w.sort((a,b)=>a.per-b.per):L0.sort((a,b)=>a.price-b.price),pu=w.length?(w.filter(x=>x.pu==='kg').length>=w.filter(x=>x.pu==='L').length?'kg':'L'):'';
      const best=(pu?base.filter(x=>x.pu===pu):base).slice(0,5);if(!best.length)continue;
      rows.push({k:st[0],l:st[1],e:st[2],n:L0.length,pu,min:pu?best[0].per:best[0].price,cur:best[0].cur,best})}
    out[c]=rows}
  /* tendance : prix le plus bas du jour gardé 20 jours, comparé à celui d'il y a 7 jours */
  try{const cmds=[];for(const[c,rows]of Object.entries(out))for(const r of rows)if(r.pu)cmds.push(['HSET','bf:pj:'+today,c+'|'+r.k,String(r.min)]);
    if(cmds.length){cmds.push(['EXPIRE','bf:pj:'+today,String(20*86400)]);await L.pipe(cmds)}
    const old=await L.kv1('HGETALL','bf:pj:'+ago)||[],O={};for(let i=0;i<old.length;i+=2)O[old[i]]=+old[i+1];
    for(const[c,rows]of Object.entries(out))for(const r of rows){const v=O[c+'|'+r.k];if(r.pu&&v>0)r.tr=Math.round((r.min-v)/v*100)}}catch(e){}
  const res={t:Date.now(),c:out};try{await L.kv1('SET',K,JSON.stringify(res),'EX','300')}catch(e){}return res}

/* ---------- repère de livraison : note vocale du client et photo de son portail, gardées 30 jours avec la commande ---------- */
const AUD_RE=/^data:audio\/(webm|ogg|mp4|mpeg|aac|x-m4a|wav)(;codecs=[\w.,-]+)?;base64,[A-Za-z0-9+/=]+$/,IMG_RE=/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
function repClean(r){if(!isO(r))return null;const a=typeof r.a==='string'&&r.a.length<=560000&&AUD_RE.test(r.a)?r.a:'',p=typeof r.p==='string'&&r.p.length<=420000&&IMG_RE.test(r.p)?r.p:'';
  const d=Math.max(0,Math.min(120,Math.round(+r.d||0)));return a||p?{a,p,d}:null}
async function repPut(sid,oid,r){const c=repClean(r);if(!c)return null;await L.kv1('SET','bf:orep:'+sid+':'+oid,JSON.stringify(c),'EX',String(30*86400));return{a:c.a?1:0,p:c.p?1:0,d:c.d}}
async function repGet(sid,oid){try{return JSON.parse(await L.kv1('GET','bf:orep:'+sid+':'+oid)||'null')}catch(e){return null}}

/* ---------- rapport du soir : envoyé au patron (téléphones administrateur de la boutique) à l'heure choisie ----------
   La boutique allume le rapport dans Pro (shop.rep : on, h « HH:MM », tz). L'index bf:rep est tenu à jour par la synchronisation. */
const hm=x=>/^([01]\d|2[0-3]):[0-5]\d$/.test(String(x||''))?String(x):'';
const tzOk=z=>/^[A-Za-z_]+(\/[A-Za-z_+-]+){0,2}$/.test(String(z||''))?String(z).slice(0,40):'';
const repOf=T=>{const r=isO(T)&&isO(T.shop)&&isO(T.shop.rep)?T.shop.rep:null;return r&&r.on&&hm(r.h)?{h:hm(r.h),tz:tzOk(r.tz)||'Africa/Porto-Novo'}:null};
async function repIdx(sid,ns,T){const r=repOf(T);if(r)await L.kv1('HSET','bf:rep',sid,JSON.stringify({ns,...r}));else await L.kv1('HDEL','bf:rep',sid)}
const CUR={XOF:'FCFA',XAF:'FCFA'};
const money=(n,c)=>(Math.round(+n||0)<0?'−':'')+Math.abs(Math.round(+n||0)).toLocaleString('fr-FR').replace(/[  ]/g,' ')+' '+(CUR[c]||c||'FCFA');
const hmOf=(t,tz)=>{try{return new Intl.DateTimeFormat('en-GB',{timeZone:tz,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(t))}catch(e){return new Date(t).toISOString().slice(11,16)}};
/* chiffres du jour (date locale de la boutique) à partir des données synchronisées */
function dayReport(T,M,P,O,day,tz){const cur=s(T&&T.shop&&T.shop.cur||'XOF',4),inDay=t=>dayOf(t,tz)===day;
  const S=((M&&M.sales)||[]).filter(x=>isO(x)&&!x.void&&inDay(x.t)),ref=x=>(x.refunds||[]).reduce((a,r)=>a+(+r.amount||0),0);
  const ca=S.reduce((a,x)=>a+(+x.total||0)-ref(x),0),co=S.reduce((a,x)=>a+(+x.cost||0),0),cred=S.filter(x=>x.pay==='Crédit client').reduce((a,x)=>a+Math.max(0,(+x.total||0)-(+x.recu||0)),0);
  const ex=((M&&M.exp)||[]).filter(e=>isO(e)&&inDay(e.t)&&e.kind!=='transfert').reduce((a,e)=>a+(+e.amount||0),0);
  let back=0;((M&&M.sales)||[]).forEach(x=>{if(isO(x))(x.pays||[]).forEach(p=>{if(isO(p)&&inDay(p.t))back+=+p.amount||0})});
  const regs=((M&&M.reg)||[]).filter(r=>isO(r)&&r.close&&inDay(r.close)),ecart=regs.reduce((a,r)=>a+(+r.ecart||0),0);
  const out=((P&&P.list)||[]).filter(p=>isO(p)&&!p.x&&(+p.qty||0)<=0).map(p=>s(p.name,40));
  const OL=((O&&O.list)||[]).filter(isO),wait=OL.filter(o=>o.st==='nouvelle'&&!isO(o.prop)).length,web=OL.filter(o=>(o.st==='remise'||o.st==='livree')&&inDay(o.done||o.t)).length,lost=OL.filter(o=>o.st==='refusee'&&inDay(o.done||o.t)).length;
  return{cur,n:S.length,ca,marge:ca-co,ex,cred,back,ecart,regs:regs.length,out,wait,web,lost}}
function repText(name,R){const m=v=>money(v,R.cur),l=[];
  l.push(R.n?R.n+' vente'+(R.n>1?'s':'')+' · '+m(R.ca)+' · bénéfice '+m(R.marge):'Aucune vente enregistrée aujourd’hui');
  if(R.ex)l.push('Dépenses '+m(R.ex));if(R.cred||R.back)l.push('Crédits accordés '+m(R.cred)+' · versements reçus '+m(R.back));
  if(R.regs)l.push(R.ecart?'Écart de caisse '+m(R.ecart):'Caisse juste à la clôture');
  if(R.web||R.wait||R.lost)l.push('Marché : '+R.web+' remise'+(R.web>1?'s':'')+(R.wait?' · '+R.wait+' sans réponse':'')+(R.lost?' · '+R.lost+' refusée'+(R.lost>1?'s':''):''));
  if(R.out.length)l.push(R.out.length+' article'+(R.out.length>1?'s':'')+' épuisé'+(R.out.length>1?'s':'')+' : '+R.out.slice(0,3).join(', ')+(R.out.length>3?'…':''));
  return{title:'📊 Rapport du jour · '+(name||'Ma boutique'),body:l.join('\n')}}
/* envoi aux seuls téléphones administrateur de la boutique (les vendeurs ne le reçoivent pas) */
async function toOwner(sid,msg){const a=await PU.subsOf(sid,'bf:spush'),adm=a.filter(x=>x.r!=='v');if(!adm.length)return 0;let n=0;
  await Promise.all(adm.map(async x=>{try{const{r,who,...sub}=x;const st=await PU.send1(sub,msg);if(st>=200&&st<300)n++}catch(e){}}));return n}
async function reports(now=Date.now()){const all=await L.kv1('HGETALL','bf:rep')||[];let sent=0;
  for(let i=0;i<all.length&&i<2000;i+=2){const sid=all[i];let c=null;try{c=JSON.parse(all[i+1])}catch(e){}if(!c||!c.ns||!hm(c.h))continue;
    const tz=tzOk(c.tz)||'Africa/Porto-Novo',day=dayOf(now,tz),at=hmOf(now,tz);if(at<c.h)continue;
    if(!(await L.kv1('SET','bf:repsent:'+sid+':'+day,'1','NX','EX',String(2*86400))))continue;
    try{const D=c.ns+':d',mk=day.slice(0,7),[tv,mv,pv,ov]=await L.pipe([['HGET',D,'team'],['HGET',D,sid+'_m'+mk],['HGET',D,sid+'_products'],['HGET',D,sid+'_orders']]);
      const J=v=>{try{return JSON.parse(v||'null')}catch(e){return null}},T=J(tv);if(!repOf(T))continue;
      const R=dayReport(T,J(mv),J(pv),J(ov),day,tz),m=repText(s(T.shop.name,60),R);
      sent+=await toOwner(sid,{kind:'shop',url:'/pro#rapport',ttl:12*3600,tag:'rep-'+day,...m})}catch(e){}}
  return sent}
module.exports={toOwner,STAPLES,sizeOf,prices,repClean,repPut,repGet,repOf,repIdx,dayReport,repText,reports,dayOf};
