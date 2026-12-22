/* Boutique Facile · connexions à l'espace super administrateur : journal et alertes sur les téléphones · © 2026 MESMIN — Tous droits réservés
   bf:salog (liste, 60 dernières) → {t, k, dev (appareil), city, cc (pays)}
   k : in (connexion) · rec (connexion avec un code de secours) · setup (compte créé) · pass (mot de passe changé) ·
       code (bon mot de passe, code à 6 chiffres faux) · try (plusieurs mots de passe faux) · out (tous les appareils déconnectés)
   Une alerte qui ne part pas n'empêche jamais la connexion. */
const L=require('./_lib.js'),PU=require('./_push.js');
const KEY='bf:salog',SUB='super',H='bf:spush';
const s=(x,n)=>String(x==null?'':x).replace(/[\u0000-\u001f<>]/g,' ').trim().slice(0,n);
const T={in:'🔐 Connexion à votre espace Super admin',rec:'🔐 Connexion avec un code de secours',setup:'🔐 Espace Super admin créé',pass:'🔑 Mot de passe Super admin changé',code:'⚠️ Tentative sur votre espace Super admin',try:'⚠️ Tentatives sur votre espace Super admin'};
const B={code:'Le mot de passe était bon, mais le code à 6 chiffres était faux.',try:'Plusieurs mots de passe faux de suite. Personne n’est entré.'};
function device(ua){ua=String(ua||'');const o=/iPhone/.test(ua)?'iPhone':/iPad/.test(ua)?'iPad':/Android/.test(ua)?'Android':/Windows/.test(ua)?'Windows':/Mac OS X/.test(ua)?'Mac':/Linux/.test(ua)?'Linux':'Appareil inconnu';
  const b=/Edg/.test(ua)?'Edge':/OPR|Opera/.test(ua)?'Opera':/SamsungBrowser/.test(ua)?'Samsung Internet':/Firefox|FxiOS/.test(ua)?'Firefox':/Chrome|CriOS/.test(ua)?'Chrome':/Safari/.test(ua)?'Safari':'';return o+(b?' · '+b:'')}
/* ville et pays approximatifs, donnés par Vercel d'après la connexion internet */
function place(req){const h=req.headers||{};let city='';try{city=s(decodeURIComponent(h['x-vercel-ip-city']||''),60)}catch(e){}const c=String(h['x-vercel-ip-country']||'').toUpperCase();let cc='';
  if(/^[A-Z]{2}$/.test(c)){try{cc=new Intl.DisplayNames(['fr'],{type:'region'}).of(c)||c}catch(e){cc=c}}return{city,cc}}
async function note(req,k){try{
  /* essais ratés : une seule alerte par quart d'heure, pour ne pas inonder le téléphone */
  if((k==='code'||k==='try')&&await L.limited('saal:'+k,1,900))return;
  const e={t:Date.now(),k,dev:device((req.headers||{})['user-agent']),...place(req)};await L.pipe([['LPUSH',KEY,JSON.stringify(e)],['LTRIM',KEY,'0','59']]);
  if(!T[k])return;const w=[e.dev,[e.city,e.cc].filter(Boolean).join(', ')].filter(Boolean).join(' · ');
  await PU.pushTo(SUB,{kind:'shop',title:T[k],body:(B[k]?B[k]+'\n':'')+w+'\nSi ce n’est pas vous, touchez ici puis ouvrez « Sécurité ».',url:'/pro#super',tag:'sa-'+e.t,ttl:86400},H)}catch(x){console.error('salog',x&&x.message)}}
async function failed(req){try{if(await L.limited('safl',4,900))await note(req,'try')}catch(e){}}
async function state(){const[l]=await L.pipe([['LRANGE',KEY,'0','59']]),list=(l||[]).map(x=>{try{return JSON.parse(x)}catch(e){return null}}).filter(Boolean);return{list,n:(await PU.subsOf(SUB,H)).length}}
const test=()=>PU.pushTo(SUB,{kind:'shop',title:'🔔 Alertes de sécurité activées',body:'Vous serez prévenu à chaque connexion à votre espace Super admin.',url:'/pro#super',tag:'sa-test',ttl:600},H).catch(()=>0);
module.exports={note,failed,state,test,device};
