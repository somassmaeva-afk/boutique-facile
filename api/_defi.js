/* Boutique Facile · défis de la semaine du Marché : un mot-dièse, un thème, une date de fin, un prix (jours de mise en avant),
   une marque qui parraine (facultatif). Les vidéos qui portent le mot-dièse participent ; le super administrateur voit le classement
   et désigne le gagnant, qui reçoit sa mise en avant offerte. Aucun argent ne circule ici · © 2026 MESMIN — Tous droits réservés
   bf:vdefi : défi → {id, tag, ttl, txt, until, days, sp (marque), win, t} */
const L=require('./_lib.js');
const isO=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const s=(x,n)=>String(x==null?'':x).replace(/[\u0000-\u001f]/g,' ').trim().slice(0,n);
const tagOf=x=>String(x||'').replace(/^#/,'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9_]/g,'').slice(0,30);
async function all(){const a=await L.kv1('HGETALL','bf:vdefi')||[],out=[];for(let i=0;i<a.length;i+=2){try{const d=JSON.parse(a[i+1]);if(isO(d))out.push(d)}catch(e){}}return out.sort((x,y)=>y.t-x.t)}
const live=d=>!d.win&&+d.until>Date.now()&&+d.from<=Date.now();
const pub=d=>({id:d.id,tag:d.tag,ttl:d.ttl,txt:d.txt||'',until:d.until,days:d.days||0,...(d.sp?{sp:d.sp}:{}),...(d.win?{win:d.win}:{})});
/* classement : vidéos en ligne qui portent le mot-dièse, par vues et j'aime */
async function top(d,base){const B=await base();return B.list.filter(v=>(v.tags||[]).includes(d.tag)&&v.t>=(+d.from||0)-7*L.DAY).map(v=>({id:v.id,sid:v.shop.id,name:v.shop.name,ttl:v.ttl||v.cap||'',poster:v.poster||'',v:v.v||0,l:v.l||0,sc:(v.v||0)+(v.l||0)*5})).sort((a,b)=>b.sc-a.sc).slice(0,30)}
async function admin(a,b,res,X){
  if(a==='v_defis'){const D=await all();return L.ok(res,{list:D.slice(0,30)})}
  if(a==='v_defisave'){const tag=tagOf(b.tag),ttl=s(b.ttl,80);if(tag.length<3)return L.err(res,400,'tag');if(ttl.length<3)return L.err(res,400,'ttl');
    const id=/^d[0-9a-f]{8}$/.test(String(b.id||''))?String(b.id):'d'+L.rnd(4),old=b.id?JSON.parse(await L.kv1('HGET','bf:vdefi',id)||'null'):null,days=Math.max(1,Math.min(60,Math.round(+b.dur||7)));
    const d={...(isO(old)?old:{}),id,tag,ttl,txt:s(b.txt,300),sp:s(b.sp,60),days:Math.max(0,Math.min(30,Math.round(+b.days||0))),from:isO(old)?old.from:Date.now(),until:isO(old)&&!b.dur?old.until:Date.now()+days*L.DAY,t:isO(old)?old.t:Date.now()};
    await L.kv1('HSET','bf:vdefi',id,JSON.stringify(d));return L.ok(res,{list:(await all()).slice(0,30)})}
  if(a==='v_defidel'){await L.kv1('HDEL','bf:vdefi',String(b.id||''));return L.ok(res,{list:(await all()).slice(0,30)})}
  if(a==='v_defitop'){const d=JSON.parse(await L.kv1('HGET','bf:vdefi',String(b.id||''))||'null');if(!isO(d))return L.err(res,404,'defi');return L.ok(res,{defi:d,top:await top(d,X.base)})}
  /* gagnant : la vidéo choisie, sa chaîne reçoit les jours de mise en avant du prix (une seule fois) */
  if(a==='v_defiwin'){const d=JSON.parse(await L.kv1('HGET','bf:vdefi',String(b.id||''))||'null');if(!isO(d))return L.err(res,404,'defi');if(d.win)return L.err(res,409,'done');
    const T=await top(d,X.base),w=T.find(x=>x.id===String(b.vid||''));if(!w)return L.err(res,400,'vid');
    d.win={vid:w.id,sid:w.sid,name:w.name,t:Date.now()};await L.kv1('HSET','bf:vdefi',d.id,JSON.stringify(d));if(d.days>0)await L.kv1('INCRBY','bf:vfreeb:'+w.sid,String(d.days));
    return L.ok(res,{list:(await all()).slice(0,30)})}
  return L.err(res,400,'action')}
module.exports={all,live,pub,top,admin,tagOf};
