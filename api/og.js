/* Boutique Facile · liens partagés (/s/…) : aperçu riche dans WhatsApp, Facebook, Telegram (photo, nom, prix, boutique),
   puis ouverture immédiate du Marché ou de Pro pour la personne qui touche le lien · © 2026 MESMIN — Tous droits réservés */
const L=require('./_lib.js');
const CUR={XOF:['FCFA',0],XAF:['FCFA',0],NGN:['₦',1],GHS:['GH₵',1],GNF:['GNF',0],CDF:['FC',0],MAD:['DH',0],EUR:['€',0],USD:['$',1]};
const fmt=(n,cur)=>{const c=CUR[cur]||CUR.XOF,v=Math.round(+n||0).toString().replace(/\B(?=(\d{3})+(?!\d))/g,' ');return c[1]?c[0]+' '+v:v+' '+c[0]};
const esc=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cut=(x,n)=>{const t=String(x==null?'':x).replace(/\s+/g,' ').trim();return t.length>n?t.slice(0,n-1).trim()+'…':t};
const ID=/^[\w-]{1,40}$/,REF=/^[A-Z2-9]{6}$/;
const SITE='Marché Boutique Facile';

function page(o,res){const h=`<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(o.title)}</title><meta name="description" content="${esc(o.desc)}"><meta name="robots" content="noindex">
<meta property="og:type" content="website"><meta property="og:site_name" content="${esc(o.site||SITE)}"><meta property="og:locale" content="fr_FR">
<meta property="og:title" content="${esc(o.title)}"><meta property="og:description" content="${esc(o.desc)}"><meta property="og:url" content="${esc(o.url)}">
<meta property="og:image" content="${esc(o.img)}"><meta property="og:image:secure_url" content="${esc(o.img)}"><meta property="og:image:alt" content="${esc(o.title)}">
<meta name="twitter:card" content="${o.big?'summary_large_image':'summary'}"><meta name="twitter:title" content="${esc(o.title)}"><meta name="twitter:description" content="${esc(o.desc)}"><meta name="twitter:image" content="${esc(o.img)}">
<meta name="theme-color" content="#4f5bd5"><link rel="icon" href="${esc(o.icon||'/marche-192.png')}">
<meta http-equiv="refresh" content="0;url=${esc(o.go)}">
<style>body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#f4f5fb;color:#1b1d2b;display:grid;place-items:center;min-height:100vh;margin:0;text-align:center}a{color:#4f5bd5;font-weight:700}</style>
</head><body><p>Ouverture… <a href="${esc(o.go)}">Continuer</a></p><script>location.replace(${JSON.stringify(o.go).replace(/</g,'\\u003c')})</script></body></html>`;
  res.statusCode=200;res.setHeader('Content-Type','text/html; charset=utf-8');res.setHeader('X-Robots-Tag','noindex');
  res.setHeader('Cache-Control','public, max-age=0, s-maxage=300, stale-while-revalidate=600');res.end(h)}

/* liens d'application Android (Google Play) : /.well-known/assetlinks.json, rempli par les variables Vercel
   ANDROID_PACKAGE (ex. com.boutiquefacile.marche) et ANDROID_SHA256 (empreintes du certificat de Google Play, séparées par des virgules).
   Sans ces variables, la liste est vide : rien ne change pour le site. */
function assetLinks(res){const pk=String(process.env.ANDROID_PACKAGE||'').trim(),fp=String(process.env.ANDROID_SHA256||'').split(/[\s,]+/).map(x=>x.trim().toUpperCase()).filter(x=>/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(x));
  const out=pk&&/^[a-z][\w]*(\.[a-z][\w]*)+$/i.test(pk)&&fp.length?[{relation:['delegate_permission/common.handle_all_urls'],target:{namespace:'android_app',package_name:pk,sha256_cert_fingerprints:fp}}]:[];
  res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Cache-Control','public, max-age=3600');res.statusCode=200;res.end(JSON.stringify(out))}
module.exports=async(req,res)=>{const q=req.query||{},k=String(q.k||''),sid=String(q.s||''),pid=String(q.p||''),ref=REF.test(String(q.r||''))?String(q.r):'';if(k==='al')return assetLinks(res);
  const host=String(req.headers['x-forwarded-host']||req.headers.host||'').split(',')[0].trim(),O='https://'+(/^[\w.-]+(:\d+)?$/.test(host)?host:'localhost');
  const abs=u=>!u?'':/^https?:\/\//.test(u)?u:O+u,R=ref?'&r='+ref:'',R1=ref?'?r='+ref:'';
  const base={site:SITE,img:O+'/marche-512.png',big:false};
  /* invitation d'un ami sur le Marché (parrainage client) */
  if(k==='i')return page({...base,title:'Votre ami vous invite sur le Marché Boutique Facile',desc:'Les boutiques près de chez vous, leurs prix et leurs promos. Commandez en retrait ou en livraison. Vous et votre ami gagnez 50 points de fidélité à votre première commande remise.',url:O+'/s/i'+R1,go:'/marche'+R1},res);
  /* invitation d'un commerçant sur Pro (parrainage commerçant) */
  if(k==='pro')return page({...base,site:'Boutique Facile',img:O+'/icon-512.png',icon:'/icon-192.png',title:'Gérez votre boutique avec Boutique Facile',desc:'Caisse, stock, factures et bénéfices sur votre téléphone, même sans internet. Ouvrez votre boutique en ligne sur le Marché et recevez des commandes.',url:O+'/s/pro'+R1,go:'/pro'+R1},res);
  const gen={...base,title:SITE,desc:'Les boutiques près de chez vous : articles, prix, promos. Commandez en retrait ou en livraison.',url:O+'/marche',go:'/marche'+R1};
  if(!L.KV_URL||!L.KV_TOK)return page(gen,res);
  try{const M=require('./market.js'),F=await M.buildAll(),shopOf=id=>F.shops.find(x=>x.id===id),itemOf=(s,id)=>F.items.find(x=>x.s===s&&x.id===id);
    const where=sh=>[...new Set([sh.city,sh.country].join(', ').split(/\s*,\s*/).filter(Boolean))].join(', '),chez=n=>/^chez\b/i.test(n)?n:'Chez '+n;
    if(k==='a'&&ID.test(sid)&&ID.test(pid)){const sh=shopOf(sid),it=itemOf(sid,pid),go='/marche?b='+encodeURIComponent(sid)+'&p='+encodeURIComponent(pid)+R;
      if(!sh||!it)return page({...gen,go},res);
      const price=fmt(it.price,sh.cur)+(it.old>it.price?' (au lieu de '+fmt(it.old,sh.cur)+')':'');
      return page({...base,title:cut(it.name,70)+' · '+price,desc:cut(chez(sh.name)+(where(sh)?', '+where(sh):'')+'. '+(it.avail>0?'Disponible':'Bientôt de retour')+' : commandez sur le Marché Boutique Facile, retrait ou livraison.',200),
        img:it.img?abs(it.img):sh.cover?abs(sh.cover):sh.logo?abs(sh.logo):base.img,big:!!(it.img||sh.cover),url:O+'/s/a/'+encodeURIComponent(sid)+'/'+encodeURIComponent(pid),go},res)}
    if(k==='b'&&ID.test(sid)){const sh=shopOf(sid),go='/marche?b='+encodeURIComponent(sid)+R;if(!sh)return page({...gen,go},res);
      const n=F.items.filter(x=>x.s===sid).length;
      return page({...base,title:cut(sh.name,80)+(where(sh)?' · '+cut(where(sh),60):''),desc:cut((sh.desc?sh.desc+' · ':'')+n+' article'+(n>1?'s':'')+' en ligne'+(sh.rt&&sh.rt.n?' · ★ '+sh.rt.a+' ('+sh.rt.n+' avis)':'')+'. Commandez sur le Marché Boutique Facile.',200),
        img:sh.cover?abs(sh.cover):sh.logo?abs(sh.logo):base.img,big:!!sh.cover,url:O+'/s/b/'+encodeURIComponent(sid),go},res)}
    if(k==='v'&&/^v[0-9a-f]{12}$/.test(sid)){const go='/marche?v=vid&id='+sid+R,V=await require('./video.js').meta(sid);if(!V)return page({...gen,go},res);
      const sh=shopOf(V.sid)||(V.cr?{name:V.cr,cur:'XOF'}:null),it=V.pids.map(x=>itemOf(V.sid,x.p)).find(Boolean);if(!sh)return page({...gen,go},res);
      return page({...base,title:'▶ '+(it?cut(it.name,60)+' · '+fmt(it.price,sh.cur):cut(V.ttl||V.cap||sh.name,70)),desc:cut((V.cap?V.cap+' · ':'')+'Vidéo de '+sh.name+'. Regardez et commandez sur le Marché Boutique Facile.',200),
        img:V.poster?abs(V.poster):it&&it.img?abs(it.img):base.img,big:!!(V.poster||(it&&it.img)),url:O+'/s/v/'+sid,go},res)}
  }catch(e){}
  return page(gen,res)};
