/* Boutique Facile · console d'affectation du Super admin (Commandes et livraisons › Courses A→B) · © 2026 MESMIN — Tous droits réservés
   L'application affecte seule les colis et les passagers, la boutique choisit le livreur de ses commandes ;
   le Super admin aide quand personne ne répond. Le conducteur choisi doit toujours accepter.
   bf:rhelp : commandes de boutique sans livreur · bf:rasg : ce que le Super admin a affecté */
const L=require('./_lib.js'),PU=require('./_push.js'),RD=require('./_ride.js'),CW=require('./_cw.js');
const isO=x=>x!==null&&typeof x==='object'&&!Array.isArray(x),s=(x,n)=>String(x==null?'':x).replace(/\s+/g,' ').trim().slice(0,n),J=x=>{try{return JSON.parse(x)}catch(e){return null}};
const HRE=/^[0-9a-f]{64}$/,SRE=/^[\w-]{4,40}$/,BY='Boutique Facile';
const pt=g=>isO(g)&&isFinite(+g.lat)&&isFinite(+g.lng)&&(+g.lat||+g.lng)?{lat:+g.lat,lng:+g.lng}:null;
/* une commande attend un livreur : à livrer, acceptée par la boutique, et aucun livreur n'a encore dit oui */
const waits=o=>isO(o)&&o.mode==='livraison'&&['acceptee','prete'].includes(o.st)&&!(isO(o.cour)&&o.cour.ok);
/* demande d'aide d'une boutique (ask), ou livreur qui a refusé ou ne répond pas (auto) : une seule alerte par commande */
async function help(sid,o,shop,why){const k=sid+'|'+o.id;if(!+(await L.kv1('HSETNX','bf:rhelp',k,JSON.stringify({t:Date.now(),why}))))return 0;
  return await PU.pushTo('super',{kind:'shop',title:'🛵 '+s(shop,60)+' cherche un livreur',body:'Commande '+(o.no||'')+' · '+(why==='ask'?'la boutique demande votre aide.':isO(o.cref)&&!o.cour?s(o.cref.name,60)+' a refusé.':'le livreur ne répond pas.'),url:'/pro#super',tag:'h-'+o.id,ttl:3600},'bf:spush').catch(()=>0)}
const shopDocs=async L0=>{const r=L0.length?await L.kv1('HMGET','bf:shops',...L0.map(x=>x))||[]:[],S=r.map(J),ok=S.filter(x=>x&&x.ns),v=ok.length?await L.pipe(ok.flatMap(x=>[['HGET',x.ns+':d','team'],['HGET',x.ns+':d',x.id+'_orders']])):[],o={};
  ok.forEach((x,i)=>{const T=J(v[2*i]),h=T&&T.shop||{};o[x.id]={r:x,name:s(h.name||x.name,80),tel:h.tel?s(((h.telCode||'')+' '+h.tel).trim(),30):s(x.tel,30),geo:pt(isO(h.mk)?h.mk.geo:null),O:J(v[2*i+1])||{list:[]}}});return o};
async function helpList(){const a=await L.kv1('HGETALL','bf:rhelp')||[],H=[];for(let i=0;i<a.length;i+=2)H.push([a[i],J(a[i+1])||{}]);if(!H.length)return[];const D=await shopDocs([...new Set(H.map(x=>x[0].split('|')[0]))]),out=[],old=[];
  for(const[k,x]of H){const[sid,oid]=k.split('|'),d=D[sid],o=d&&(d.O.list||[]).find(z=>isO(z)&&z.id===oid);if(!waits(o)||Date.now()-(x.t||0)>2*L.DAY){old.push(k);continue}
    out.push({sid,oid,no:o.no,t:x.t,why:x.why,shop:d.name,stel:d.tel,geo:d.geo,to:pt(o.cpos),adr:s(o.client&&o.client.adr,160),cli:{name:s(o.client&&o.client.name,60),tel:s(o.client&&o.client.tel,30)},total:o.total,fee:o.fee||0,cour:isO(o.cour)?{name:o.cour.name,tel:o.cour.tel||''}:null,cref:isO(o.cref)?{name:s(o.cref.name,60),why:s(o.cref.why,160)}:null})}
  if(old.length)await L.kv1('HDEL','bf:rhelp',...old);return out.sort((x,y)=>x.t-y.t)}
const log=x=>L.pipe([['LPUSH','bf:rasg',JSON.stringify({t:Date.now(),...x})],['LTRIM','bf:rasg','0','299']]);
async function shopCours(){const a=await L.kv1('HGETALL','bf:cpos')||[],P={};for(let i=0;i<a.length;i+=2){const p=J(a[i+1]);if(p&&Date.now()-p.t<15*6e4&&pt(p))P[a[i]]=p}const ids=Object.keys(P);if(!ids.length)return[];
  const c=await L.kv1('HGETALL','bf:cour')||[],out=[];for(let i=0;i<c.length;i+=2){const x=J(c[i+1]);if(x&&!x.x&&P[x.cid])out.push({name:x.name,tel:x.tel||'',lat:+P[x.cid].lat,lng:+P[x.cid].lng,t:P[x.cid].t})}return out}
async function admin(a,b,res){
  if(a==='sd_live'){const[x,help,sc]=await Promise.all([RD.liveAll(),helpList(),shopCours()]);return L.ok(res,{...x,help,sc,now:Date.now()})}
  /* conducteurs possibles, du plus proche au plus loin */
  if(a==='sd_cand'){let from=null,ride=null;if(b.id){ride=await RD.get(b.id);if(!ride)return L.err(res,404,'ride');from=ride.from}else{const d=(await shopDocs([String(b.sid||'')]))[String(b.sid||'')];if(!d)return L.err(res,404,'shop');from=d.geo}
    return L.ok(res,{list:await RD.cands(from,ride),geo:from?1:0})}
  if(a==='sd_asg'){const h=String(b.h||'');if(!HRE.test(h))return L.err(res,400,'h');const x=await RD.assign(String(b.id||''),h);if(x.why)return L.err(res,x.why==='ride'?404:409,x.why);await log({t:x.t,k:'ride',id:x.r.id,to:x.name,from:x.old||''});return L.ok(res,{name:x.name})}
  if(a==='sd_oasg'){const h=String(b.h||''),sid=String(b.sid||''),oid=String(b.oid||'');if(!HRE.test(h)||!SRE.test(sid)||!SRE.test(oid))return L.err(res,400,'h');
    const r=await L.getShop(sid);if(!r||!r.ns)return L.err(res,404,'shop');if(L.isRO(r))return L.err(res,409,'ro');const d=(await shopDocs([sid]))[sid],o0=(d.O.list||[]).find(z=>isO(z)&&z.id===oid);if(!waits(o0))return L.err(res,409,'state');
    const c=(await RD.cands(null,null)).find(z=>z.h===h);if(!c||c.no)return L.err(res,409,c?c.no:'off');if(!(await CW.canTake(CW.widOf({ind:h}),o0)))return L.err(res,409,'cw_low');
    const all=await L.kv1('HGETALL',r.ns+':cour')||[];let x=null;for(let i=0;i<all.length;i+=2){const z=J(all[i+1]);if(z&&!z.x&&z.ind===h)x=z}
    const had=!!x;if(!x)x=(await require('./_cour.js').add({ns:r.ns,sid},{name:c.name,tel:c.tel,ind:h},async()=>d.name)).x;
    /* le livreur entre dans la liste de la boutique, comme si elle l'avait choisi dans l'annuaire */
    const ok0=await L.update(r.ns+':d',r.ns+':r','team',raw=>{const T=J(raw);if(!T||!isO(T.shop)||!isO(T.shop.mk))return;const C=Array.isArray(T.shop.mk.cours)?T.shop.mk.cours:[];if(C.some(z=>isO(z)&&z.id===x.cid))return raw;T.shop.mk.cours=[...C,{id:x.cid,name:x.name,tel:x.tel}];return JSON.stringify(T)});if(!ok0)return L.err(res,503,'busy');
    let out=null,old='';const ok=await L.update(r.ns+':d',r.ns+':r',sid+'_orders',raw=>{out=null;const O=J(raw),o=O&&Array.isArray(O.list)&&O.list.find(z=>isO(z)&&z.id===oid);if(!waits(o))return;old=isO(o.cour)&&o.cour.id!==x.cid?s(o.cour.name,60):'';o.cour={id:x.cid,name:x.name,tel:x.tel||''};delete o.cref;o.h=[...(Array.isArray(o.h)?o.h:[]),{st:'cour',t:Date.now(),by:BY,n:x.name}].slice(-40);out=o;return JSON.stringify(O)});
    if(!ok)return L.err(res,503,'busy');if(!out)return L.err(res,409,'state');await L.kv1('HDEL','bf:rhelp',sid+'|'+oid);await log({k:'cmd',sid,oid,no:out.no,shop:d.name,to:x.name,from:old});
    const AL=require('./_alerts.js');await L.kv1('DEL','bf:cnew:'+sid+'|'+oid+'|'+x.cid);const np=await AL.courNew(r.ns,sid,out).catch(()=>0);
    /* ses alertes sont peut-être réglées dans l'espace conducteur, pas pour cette boutique */
    if(had&&!(np>0))await PU.pushTo(c.pid,{kind:'cour',title:'🛵 Nouvelle course '+(out.no||''),body:d.name+' · '+s(out.client&&out.client.adr,120),url:'/livreur',tag:'c-'+oid,ttl:3600}).catch(()=>0);await AL.toShop(sid,{title:'🛵 Un livreur pour la commande '+out.no,body:BY+' l’a proposée à '+x.name+'. Il doit encore accepter.',tag:'c-'+oid}).catch(()=>0);return L.ok(res,{name:x.name})}
  if(a==='sd_hist'){const v=(await L.kv1('LRANGE','bf:rasg','0','79')||[]).map(J).filter(Boolean),R=await RD.many([...new Set(v.filter(x=>x.k==='ride').map(x=>x.id))]),D=await shopDocs([...new Set(v.filter(x=>x.k==='cmd').map(x=>x.sid))]);
    return L.ok(res,{list:v.map(x=>{if(x.k==='ride'){const r=R[x.id],q=r&&(r.asg||[]).find(z=>z.t===x.t);return{...x,svc:r?r.svc:'',txt:r?[r.from.txt,r.to.txt].map(z=>z||'?').join(' → '):'',res:q&&q.res||''}}
      const d=D[x.sid],o=d&&(d.O.list||[]).find(z=>isO(z)&&z.id===x.oid),st=o&&(o.h||[]).find(z=>z.t>=x.t&&(z.st==='cacc'||z.st==='cref')&&String(z.by||'').startsWith(x.to));return{...x,res:st?(st.st==='cacc'?'acc':'ref'):''}})})}
  return L.err(res,400,'action')}
module.exports={admin,help,waits};
