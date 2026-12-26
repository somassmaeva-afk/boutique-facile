/* Cauriva Go · gestion de flotte : parc, chauffeurs, contrats, versements et reçus · © 2026 MESMIN — Tous droits réservés
   Appelé par api/ops.js (actions « f_… ») et api/admin.js (actions « fl_… »). Éteint tant que le Super admin ne l'allume pas (bf:money → flotte.on).
   L'argent ne passe jamais par Cauriva : le chauffeur paie le propriétaire (espèces ou Mobile Money), l'application écrit seulement qui a payé quoi.
   Clés (préfixe bf:fl: en ligne, bf:xfl: sur la version d'essai, qui partage la même base) :
   - u (hash)          : empreinte du téléphone → une personne {name, tel, pin, sv, own:oid, mgr:[oid], drv:[oid]} ; un seul code secret pour tous ses rôles
   - o, or (hash)      : propriétaire oid → {name, tel, momo, veh, drv, mgr, asg} et sa version ; les données d'un propriétaire ne croisent jamais celles d'un autre
   - l, lr (hash)      : attribution aid → {o, pay:[versements], cta:[contestations]} et sa version
   - j:<oid> (liste)   : journal, ajouté en même temps que chaque changement, jamais modifié
   Le chauffeur a toujours son propre accès sur son téléphone : lui seul accepte son contrat, et il ne voit que ce qui le concerne.
   - inv:<empreinte>   : code d'invitation d'un chauffeur ou d'un gestionnaire, 7 jours · tok:<empreinte> : connexion, 90 jours
   - ph:<oid>, phd:…   : photos (dans le stockage de fichiers s'il est branché)
   Un versement validé ne se modifie pas : on l'annule par une écriture contraire, avec un motif. */
const L=require('./_lib.js'),C=require('./_flotte_calc.js'),PU=require('./_push.js'),MD=require('./_media.js');
const TRY=()=>process.env.VERCEL_ENV==='preview',P=()=>TRY()?'bf:xfl:':'bf:fl:',K=x=>P()+x;
const on=()=>TRY()||!!((L.moneyNow()||{}).flotte||{}).on;
const isO=x=>x!==null&&typeof x==='object'&&!Array.isArray(x),J=(v,d=null)=>{try{const o=JSON.parse(v||'null');return o==null?d:o}catch(e){return d}};
const s=(x,n)=>String(x==null?'':x).replace(/[\u0000-\u001f<>]/g,' ').trim().slice(0,n);
const digits=t=>String(t||'').replace(/\D/g,'').replace(/^00/,''),hOf=t=>L.sha('flotte:'+digits(t));
const isDay=d=>/^20\d\d-\d\d-\d\d$/.test(String(d||''))&&!isNaN(Date.parse(d))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
const amtOf=x=>{const n=typeof x==='number'?x:+String(x==null?'':x).replace(/[^\d.-]/g,'');return Number.isInteger(n)&&n>0&&n<=5e7?n:0};
const id=()=>L.rnd(8),IDRE=/^[0-9a-f]{16}$/,money=n=>String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g,' ')+' FCFA',dfr=d=>String(d).slice(0,10).split('-').reverse().join('/');
const CAT=['moto','tricycle','voiture','minibus','camion'],VST=['ok','entr','immo','vole','ret'],WHY=['panne','accident','maladie','autre'],ACC=['casque','cle','papiers','outils','roue','gilet'],RIGHTS=['enc','veh'],MAXV=300,MAXPH=3000;
class No extends Error{constructor(c,h=400){super(c);this.no=c;this.h=h}}
const no=(c,h)=>{throw new No(c,h)};
/* ---------- lecture et écriture sans perte ---------- */
const getU=async h=>J(await L.kv1('HGET',K('u'),h)),getO=async o=>IDRE.test(String(o||''))?J(await L.kv1('HGET',K('o'),o)):null;
async function edit(D,R,n,oid,fn){let bad=null,out=null,log=[];const ok=await L.update(K(D),K(R),n,raw=>{bad=null;out=null;log=[];const x=J(raw);if(!x){bad=new No('none',404);return}try{const r=fn(x,(a,o)=>log.push({t:Date.now(),a,...o}));if(r===false){out=x;return}}catch(e){if(!e.no)throw e;bad=e;return}out=x;return JSON.stringify(x)},{jk:K('j:'+oid),js:()=>log.map(e=>JSON.stringify(e))});
  if(bad)throw bad;if(!ok||!out)no('busy',409);return out}
const edO=(o,fn)=>edit('o','or',o,o,fn),edL=(a,o,fn)=>edit('l','lr',a,o,fn);
const edU=async(h,fn)=>{let r=null;await L.update(K('u'),K('ur'),h,raw=>{r=J(raw)||{};fn(r);return JSON.stringify(r)});return r};
/* ---------- connexion ---------- */
const newTok=async(h,sv)=>{const t=L.rnd(16);await L.kv1('SET',K('tok:'+L.sha(t)),JSON.stringify({h,v:sv||0}),'EX',String(90*86400));return t};
async function userOf(b){const t=String(b.tok||'');if(!/^[0-9a-f]{32}$/.test(t))no('session',401);const x=J(await L.kv1('GET',K('tok:'+L.sha(t))));if(!x)no('session',401);const u=await getU(x.h);if(!u||(u.sv||0)!==(x.v||0))no('session',401);return{h:x.h,u}}
const pinOk=(u,p)=>!!u&&!!u.pin&&L.same(L.pwHash(String(p||''),u.pin.s),u.pin.h);
const pinSet=(p,tel)=>{if(!/^\d{6}$/.test(String(p||'')))no('pin6');if(L.weakPw(p,tel))no('weak');const z=L.rnd(8);return{s:z,h:L.pwHash(p,z)}};
const telOk=t=>{const d=digits(t);if(d.length<8||d.length>15)no('tel');return s(t,20)};
/* propriétaire ou gestionnaire de ce parc : vérifié à chaque appel dans la fiche du propriétaire */
async function staff(b,right){const{h,u}=await userOf(b),o=String(b.o||u.own||(u.mgr||[])[0]||''),O=await getO(o);if(!O)no('none',404);
  if(O.h===h)return{h,u,O,own:1,by:{r:'own',n:O.name}};const m=Object.values(O.mgr||{}).find(x=>x.h===h&&!x.off);if(!m)no('right',403);
  if(right==='own'||(right&&!(m.r||[]).includes(right)))no('right',403);return{h,u,O,own:0,r:m.r||[],by:{r:'mgr',n:m.name}}}
/* attribution d'un chauffeur : seulement si sa fiche est reliée à son téléphone */
async function mine(b){const{h,u}=await userOf(b),o=(u.drv||[]).find(x=>x===b.o);if(!o)no('right',403);const O=await getO(o),a=O&&(O.asg||{})[String(b.aid||'')],d=a&&O.drv[a.did];if(!d||d.h!==h)no('right',403);return{h,u,O,a,d,by:{r:'drv',n:d.name}}}
const asgOf=(O,aid)=>(O.asg||{})[String(aid||'')]||no('none',404);
/* ---------- alertes ---------- */
const PH=()=>K('push');
const toH=(h,m,role)=>h?PU.pushTo(h,{kind:'cour',url:'/livreur?flotte='+role,ttl:12*3600,...m},PH()).catch(()=>0):0;
const toOwn=(O,m)=>Promise.all([toH(O.h,m,'own'),...Object.values(O.mgr||{}).filter(x=>x.h&&!x.off&&(x.r||[]).includes('enc')).map(x=>toH(x.h,m,'own'))]);
const toDrv=(O,a,m)=>toH((O.drv[a.did]||{}).h,m,'drv');
/* ---------- photos ---------- */
async function phPut(oid,d){const m=/^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(String(d||''));if(!m||m[1].length>420000)no('photo');const buf=Buffer.from(m[1],'base64');if(buf[0]!==0xff||buf[1]!==0xd8)no('photo');if(+(await L.kv1('HLEN',K('ph:'+oid)))>=MAXPH)no('phmax');
  const i=id();if(MD.on()){const key='flotte/'+oid+'/'+L.rnd(16)+'.jpg';await MD.put(key,buf,'image/jpeg');await L.kv1('HSET',K('ph:'+oid),i,'r2:'+key)}else await L.pipe([['SET',K('phd:'+oid+':'+i),m[1]],['HSET',K('ph:'+oid),i,'kv']]);return i}
async function phGet(oid,i){if(!IDRE.test(String(i||'')))return'';const v=await L.kv1('HGET',K('ph:'+oid),i);if(!v)return'';if(v.startsWith('r2:')){const r=await fetch(MD.presignGet(v.slice(3),'photo.jpg',300));return r.ok?'data:image/jpeg;base64,'+Buffer.from(await r.arrayBuffer()).toString('base64'):''}const d=await L.kv1('GET',K('phd:'+oid+':'+i));return d?'data:image/jpeg;base64,'+d:''}
async function phList(oid,a){const l=(Array.isArray(a)?a:[]).filter(x=>IDRE.test(String(x))).slice(0,6);if(!l.length)return[];const v=await L.kv1('HMGET',K('ph:'+oid),...l)||[];return l.filter((x,i)=>v[i])}
async function phWipe(oid){const h=await L.kv1('HGETALL',K('ph:'+oid))||[],r2=[],kv=[];for(let i=0;i<h.length;i+=2)String(h[i+1]).startsWith('r2:')?r2.push(h[i+1].slice(3)):kv.push(K('phd:'+oid+':'+h[i]));if(r2.length&&MD.on())await MD.del(r2);for(let i=0;i<kv.length;i+=100)await L.kv1('DEL',...kv.slice(i,i+100));await L.kv1('DEL',K('ph:'+oid))}
/* ---------- contrat et état du véhicule ---------- */
function contract(x,v,from){x=isO(x)?x:{};const amt=amtOf(x.amt);if(!amt)no('amt');if(!['j','s','m'].includes(x.fr))no('fr');const rest=[...new Set((Array.isArray(x.rest)?x.rest:[]).map(Number))].filter(n=>n>=0&&n<=6&&Number.isInteger(n)).sort();if(rest.length>5)no('rest');
  return{v,from,amt,fr:x.fr,rest,lim:/^([01]\d|2[0-3]):[0-5]\d$/.test(x.lim)?x.lim:'20:00',pan:['non','moitie','oui'].includes(x.pan)?x.pan:'non',txt:s(x.txt,600),t:Date.now(),ok:null}}
const kmOf=x=>{const n=Math.round(+String(x==null?'':x).replace(/[^\d]/g,''));return n>=0&&n<=3e6?n:0};
const state=(x,ph,by)=>{x=isO(x)?x:{};return{t:Date.now(),by,km:kmOf(x.km),acc:(Array.isArray(x.acc)?x.acc:[]).filter(z=>ACC.includes(z)),def:s(x.def,600),ph}};
const live=a=>!a.end,ofVeh=(O,v)=>Object.values(O.asg||{}).find(a=>a.vid===v&&live(a)),ofDrv=(O,d)=>Object.values(O.asg||{}).find(a=>a.did===d&&live(a));
const vnm=v=>v?[v.br,v.mo].filter(Boolean).join(' ')+' · '+v.pl:'';
/* ---------- versements ---------- */
const refKey=(how,ref)=>how+':'+String(ref).toUpperCase().replace(/[^A-Z0-9]/g,'');
const receipt=async(oid,t)=>{const y=C.day(t).slice(0,4);return'R-'+y+'-'+String(await L.kv1('HINCRBY',K('rc:'+oid),y,'1')).padStart(5,'0')};
/* une même référence Mobile Money ne sert qu'une fois dans tout le parc */
async function refHold(oid,how,ref,pid){if(how!=='momo')return;const k=refKey(how,ref);if(+(await L.kv1('HSETNX',K('ref:'+oid),k,pid)))return;if(await L.kv1('HGET',K('ref:'+oid),k)!==pid)no('refdup',409)}
const refFree=(oid,p)=>p.how==='momo'&&p.ref?L.kv1('HDEL',K('ref:'+oid),refKey(p.how,p.ref)).catch(()=>{}):0;
function payIn(b){const amt=amtOf(b.amt),how=b.how==='momo'?'momo':b.how==='cash'?'cash':no('how'),ref=s(b.ref,40);if(!amt)no('amt');if(!IDRE.test(String(b.id||'')))no('id');if(how==='momo'&&ref.replace(/[^A-Za-z0-9]/g,'').length<4)no('ref');return{id:b.id,amt,how,ref:how==='momo'?ref:''}}
const pubPay=p=>({...p}),led=async aid=>J(await L.kv1('HGET',K('l'),aid),{pay:[],cta:[]});
/* ce que voient le propriétaire et le gestionnaire : fiches et soldes calculés, sans empreinte ni code */
async function full(X){const{O,own}=X,now=Date.now(),today=C.day(now),A=Object.values(O.asg||{}),led=A.length?await L.kv1('HMGET',K('l'),...A.map(a=>a.id))||[]:[],wk={},conf=[],cta=[];for(let i=6;i>=0;i--)wk[C.add(today,-i)]=0;let exp=0,late=0,lateN=0;
  const asg=A.map((a,i)=>{const l=J(led[i],{pay:[],cta:[]}),B=C.book(a,l.pay,now,14);for(const p of l.pay){if(p.st==='ok'){const d=C.day(p.ok.t);if(d in wk)wk[d]+=p.amt}else if(p.st==='dec')conf.push({...p,aid:a.id})}for(const c of l.cta||[])if(c.st==='ouv')cta.push({...c,aid:a.id});
    const t=B.D.find(x=>x.d===today);if(t)exp+=t.amt;late+=B.late;if(B.late)lateN++;const S=C.susOn(a,today);
    return{id:a.id,vid:a.vid,did:a.did,start:a.start,end:a.end||null,k:cur(a,today),wait:a.k.some(k=>!k.ok),sus:S,paid:B.paid,owe:B.owe,late:B.late,lateN:B.lateN,since:B.since,adv:B.adv,pend:B.pend,next:B.next,td:t?{amt:t.amt,paid:t.paid,st:t.st}:null}});
  const V=Object.values(O.veh||{}).map(v=>({...v,a:(ofVeh(O,v.id)||{}).id||null})),D=Object.values(O.drv||{}).map(({h,...d})=>({...d,app:h?1:0,a:(ofDrv(O,d.id)||{}).id||null}));
  return{me:{o:O.id,name:O.name,tel:O.tel,city:O.city,own,r:own?RIGHTS:X.r,who:X.by.n},momo:O.momo||null,veh:V,drv:D,asg,conf:conf.sort((a,b)=>a.t-b.t),cta,...(own?{mgr:Object.values(O.mgr||{}).filter(m=>!m.off).map(({h,...m})=>({...m,app:h?1:0}))}:{}),day:{got:wk[today],exp,late,lateN},wk:Object.entries(wk),today,now}}
/* version du contrat en vigueur un jour donné (ou la première, encore à accepter) */
function cur(a,d){const S=C.spans(a);return(S.find(x=>d>=x.from&&d<=x.to)||S.filter(x=>x.from<=d).pop()||S[0]||{k:a.k[a.k.length-1]}).k}
/* une attribution en détail, pour le propriétaire comme pour son chauffeur */
async function detail(O,a,drv){const l=await led(a.id),now=Date.now(),today=C.day(now),B=C.book(a,l.pay,now,14),v=O.veh[a.vid]||{},d=O.drv[a.did]||{};
  return{id:a.id,o:O.id,own:{name:O.name,tel:O.tel,momo:O.momo||null},veh:{id:v.id,cat:v.cat,br:v.br,mo:v.mo,pl:v.pl,col:v.col,ph:v.ph||[],doc:v.doc||{}},drv:{id:d.id,name:d.name,tel:d.tel,app:d.h?1:0},start:a.start,end:a.end||null,k:cur(a,today),kn:a.k.filter(k=>!k.ok).pop()||null,ks:a.k,out:a.out,back:a.back||null,sus:a.sus||[],on:C.susOn(a,today),
    dues:B.D.slice(-75),paid:B.paid,due:B.due,owe:B.owe,late:B.late,lateN:B.lateN,since:B.since,adv:B.adv,pend:B.pend,next:B.next,pay:l.pay.slice(-200).reverse(),cta:(l.cta||[]).slice(-40).reverse(),today,...(drv?{}:{pl:1})}}
async function invite(O,r,i,tel){const h=hOf(tel);for(let n=0;n<5;n++){const c=String(L.crypto.randomInt(0,1e6)).padStart(6,'0');if(L.weakPw(c))continue;await L.kv1('SET',K('inv:'+L.sha(h+':'+c)),JSON.stringify({r,o:O.id,i}),'EX',String(7*86400));return c}no('busy',409)}
/* ---------- actions ---------- */
const A={
  async f_reg(b,ip){const tel=telOk(b.tel),h=hOf(tel),name=s(b.name,60),city=s(b.city,40);if(name.length<2)no('name');if(city.length<2)no('city');if(await L.limited('fl:reg:'+ip,8,3600)||await L.limited('fl:pin:'+h,12,3600))no('too_many',429);
    let u=await getU(h);const pin=u?null:pinSet(b.pin,tel);if(u&&!pinOk(u,b.pin))no('exists',409);if(u&&u.own)no('exists',409);
    const o=id();await L.kv1('HSET',K('o'),o,JSON.stringify({id:o,h,name,tel,city,t:Date.now(),veh:{},drv:{},mgr:{},asg:{}}));let mineOk=false;u=await edU(h,x=>{mineOk=!x.own;if(!x.own)x.own=o;if(!x.pin){x.pin=pin;x.t=Date.now()}x.name=x.name||name;x.tel=x.tel||tel});if(!mineOk){await L.kv1('HDEL',K('o'),o);no('exists',409)}
    await L.kv1('RPUSH',K('j:'+o),JSON.stringify({t:Date.now(),a:'new',by:{r:'own',n:name}}));return{tok:await newTok(h,u.sv),role:'own'}},
  async f_login(b,ip){const h=hOf(telOk(b.tel));if(await L.limited('fl:ip:'+ip,40,3600)||await L.limited('fl:pin:'+h,12,3600))no('too_many',429);const u=await getU(h);if(!pinOk(u,b.pin))no('login',403);await L.kv1('DEL','bf:rl:fl:pin:'+h);return{tok:await newTok(h,u.sv),role:u.own||(u.mgr||[]).length?'own':'drv'}},
  /* chauffeur ou gestionnaire : le code donné par le propriétaire prouve l'invitation, puis chacun choisit son code secret */
  async f_join(b,ip){const tel=telOk(b.tel),h=hOf(tel);if(await L.limited('fl:ip:'+ip,40,3600)||await L.limited('fl:inv:'+h,6,3600))no('too_many',429);const k=K('inv:'+L.sha(h+':'+digits(b.code))),v=J(await L.kv1('GET',k));if(!v)no('inv',403);
    const u0=await getU(h);if(u0&&u0.pin&&!pinOk(u0,b.pin))no('pinold',403);const pin=u0&&u0.pin?null:pinSet(b.pin,tel);let name='';
    await edO(v.o,(O,log)=>{const x=(v.r==='d'?O.drv:O.mgr)[v.i];if(!x||x.off||hOf(x.tel)!==h)no('inv',403);x.h=h;name=x.name;log('join',{by:{r:v.r==='d'?'drv':'mgr',n:x.name}})});
    const u=await edU(h,x=>{const l=v.r==='d'?'drv':'mgr';x[l]=[...new Set([...(x[l]||[]),v.o])];if(!x.pin){x.pin=pin;x.t=Date.now()}x.name=x.name||name;x.tel=x.tel||tel});await L.kv1('DEL',k,'bf:rl:fl:inv:'+h);return{tok:await newTok(h,u.sv),role:v.r==='d'?'drv':'own'}},
  async f_out(b){if(/^[0-9a-f]{32}$/.test(String(b.tok||'')))await L.kv1('DEL',K('tok:'+L.sha(b.tok)));return{}},
  async f_me(b){const{u}=await userOf(b);return{name:u.name,own:u.own?1:0,mgr:(u.mgr||[]).length,drv:(u.drv||[]).length}},
  async f_state(b){const X=await staff(b),r=await full(X),L0=[X.u.own,...(X.u.mgr||[])].filter(Boolean);if(L0.length>1){const v=await L.kv1('HMGET',K('o'),...L0)||[];r.parks=v.map(x=>J(x)).filter(Boolean).filter(O=>O.h===X.h||Object.values(O.mgr||{}).some(m=>m.h===X.h&&!m.off)).map(O=>({o:O.id,name:O.name}))}r.drvToo=(X.u.drv||[]).length?1:0;return r},
  async f_sub(b){const{h}=await userOf(b);if(!(await PU.addSub(h,b.sub,PH())))no('sub');return{}},
  /* --- parc --- */
  async f_phup(b){const X=await staff(b,'veh');if(await L.limited('fl:ph:'+X.O.id,120,3600))no('too_many',429);return{id:await phPut(X.O.id,b.data)}},
  async f_ph(b){let o;if(b.aid){const X=await mine(b);const ok=[...(X.O.veh[X.a.vid].ph||[]),...((X.a.out||{}).ph||[]),...((X.a.back||{}).ph||[])];if(!ok.includes(b.id))no('right',403);o=X.O.id}else o=(await staff(b)).O.id;const d=await phGet(o,b.id);if(!d)no('none',404);return{data:d}},
  async f_vset(b){const X=await staff(b,'veh'),x=isO(b.v)?b.v:{},pl=s(x.pl,16).toUpperCase().replace(/\s+/g,' ');if(!CAT.includes(x.cat))no('cat');if(s(x.br,30).length<2)no('br');if(pl.replace(/[^A-Z0-9]/g,'').length<3)no('pl');const doc={};for(const k of['assur','visite','carte'])if(isDay((x.doc||{})[k]))doc[k]=x.doc[k];
    const ph=await phList(X.O.id,x.ph),i=x.id?String(x.id):id();const O=await edO(X.O.id,(O,log)=>{const V=O.veh,o=V[i];if(x.id&&!o)no('none',404);if(!o&&Object.keys(V).length>=MAXV)no('max');const n=pl.replace(/[^A-Z0-9]/g,'');if(Object.values(V).some(v=>v.id!==i&&v.st!=='ret'&&v.pl.replace(/[^A-Z0-9]/g,'')===n))no('pldup',409);
      V[i]={...(o||{id:i,st:'ok',t:Date.now(),hist:[]}),cat:x.cat,br:s(x.br,30),mo:s(x.mo,30),pl,ch:s(x.ch,30),col:s(x.col,20),km:Math.max(o?o.km||0:0,kmOf(x.km)),doc,ph};log(o?'vset':'vnew',{by:X.by,v:i,x:vnm(V[i])})});return{id:i,...await full({...X,O})}},
  /* un véhicule en panne ou immobilisé suspend le versement ; remis en service, le versement reprend */
  async f_vst(b){const X=await staff(b,'veh'),st=String(b.st),why=s(b.why,200),td=C.day(Date.now());if(!VST.includes(st))no('st');if(st!=='ok'&&why.length<3)no('why');let a=null;const O=await edO(X.O.id,(O,log)=>{const v=O.veh[b.id];if(!v)no('none',404);if(v.st===st)return false;a=ofVeh(O,v.id)||null;if(st==='ret'&&a)no('vbusy',409);v.st=st;v.hist=[...(v.hist||[]),{t:Date.now(),st,why,by:X.by.n}].slice(-60);log('vst',{by:X.by,v:v.id,x:vnm(v),st,why});
      if(a){a.sus=a.sus||[];const q=a.sus.find(z=>!z.t);if(st==='ok'){if(q)close1(a,q,td)}else if(!q)a.sus.push({id:id(),f:td,t:null,why:st==='entr'||st==='immo'?'panne':'autre',txt:why,by:X.by.n,at:Date.now(),auto:1})}});
    if(a)await toDrv(O,a,st==='ok'?{title:'✅ Véhicule remis en service',body:'Votre versement reprend.',tag:'fv'}:{title:'🔧 Véhicule arrêté',body:why,tag:'fv'});return full({...X,O})},
  async f_dset(b){const X=await staff(b,'veh'),x=isO(b.d)?b.d:{},name=s(x.name,60),tel=telOk(x.tel);if(name.length<2)no('name');const i=x.id?String(x.id):id(),ph=(await phList(X.O.id,[x.ph]))[0]||'';let ask=false;const O=await edO(X.O.id,(O,log)=>{const o=O.drv[i];if(x.id&&!o)no('none',404);if(!o&&Object.keys(O.drv).length>=MAXV*2)no('max');const h=hOf(tel);if(Object.values(O.drv).some(d=>d.id!==i&&!d.off&&hOf(d.tel)===h))no('teldup',409);
      const same=o&&hOf(o.tel)===h;O.drv[i]={id:i,t:Date.now(),...(o||{}),name,tel,city:s(x.city,40),perm:s(x.perm,30),permx:isDay(x.permx)?x.permx:'',urg:s(x.urg,60),ph};if(!same)delete O.drv[i].h;ask=!O.drv[i].h;log(o?'dset':'dnew',{by:X.by,d:i,x:name})});
    return{id:i,...(ask?{code:await invite(O,'d',i,tel)}:{}),...await full({...X,O})}},
  async f_dinv(b){const X=await staff(b,'veh'),d=X.O.drv[b.id];if(!d||d.off)no('none',404);return{code:await invite(X.O,'d',d.id,d.tel),tel:d.tel,name:d.name}},
  async f_doff(b){const X=await staff(b,'veh');const O=await edO(X.O.id,(O,log)=>{const d=O.drv[b.id];if(!d)no('none',404);if(ofDrv(O,d.id))no('dbusy',409);d.off=!b.back;log(b.back?'dback':'doff',{by:X.by,d:d.id,x:d.name})});return full({...X,O})},
  /* --- attribution et contrat --- */
  async f_asg(b){const X=await staff(b,'veh'),td=C.day(Date.now()),start=isDay(b.start)?b.start:td;if(start<C.add(td,-31)||start>C.add(td,60))no('start');const k=contract(b.k,1,start),ph=await phList(X.O.id,(b.out||{}).ph),a={id:id(),vid:String(b.vid),did:String(b.did),start,k:[k],sus:[],ex:{},out:state(b.out,ph,X.by.n),t:Date.now()};
    await L.kv1('HSET',K('l'),a.id,JSON.stringify({o:X.O.id,pay:[],cta:[]}));let O;try{O=await edO(X.O.id,(O,log)=>{const v=O.veh[a.vid],d=O.drv[a.did];if(!v||!d||d.off)no('none',404);if(v.st!=='ok')no('vst',409);if(ofVeh(O,v.id))no('vbusy',409);if(ofDrv(O,d.id))no('dbusy',409);v.km=Math.max(v.km||0,a.out.km);O.asg[a.id]=a;log('asg',{by:X.by,v:v.id,d:d.id,g:a.id,x:vnm(v)+' → '+d.name,amt:k.amt,fr:k.fr})})}catch(e){await L.kv1('HDEL',K('l'),a.id);throw e}
    await toDrv(O,a,{title:'🔑 Un véhicule vous est confié',body:vnm(O.veh[a.vid])+'. Lisez et acceptez le contrat.',tag:'fa'});return{id:a.id,...await full({...X,O})}},
  /* nouvelle version : elle attend l'accord du chauffeur et ne change jamais les jours déjà passés */
  async f_ver(b){const X=await staff(b,'own'),td=C.day(Date.now());let g=null;const O=await edO(X.O.id,(O,log)=>{const a=g=asgOf(O,b.aid);if(a.end)no('ended',409);const from=isDay(b.from)&&b.from>td?b.from:C.add(td,1);if(from>C.add(td,90))no('start');a.k=a.k.filter(k=>k.ok);const k=contract(b.k,(a.k.length?Math.max(...a.k.map(z=>z.v)):0)+1,a.k.length?from:a.start);a.k.push(k);log('ver',{by:X.by,g:a.id,x:O.drv[a.did].name,amt:k.amt,fr:k.fr})});
    await toDrv(O,g,{title:'📄 Contrat modifié',body:'Le propriétaire propose un nouveau contrat. Lisez-le puis acceptez ou parlez-lui.',tag:'fk'});return detail(O,O.asg[b.aid])},
  async f_sus(b){const X=await staff(b,'veh'),td=C.day(Date.now()),f=isDay(b.f)?b.f:td,t=isDay(b.t)?b.t:null,txt=s(b.txt,200);if(!WHY.includes(b.why))no('why');if(txt.length<3)no('why');if(f<C.add(td,-31)||(t&&t<f))no('start');let g;const O=await edO(X.O.id,(O,log)=>{const a=g=asgOf(O,b.aid);if(a.end)no('ended',409);a.sus=a.sus||[];if(a.sus.some(z=>f<=(z.t||'9999')&&(t||'9999')>=z.f))no('susdup',409);a.sus.push({id:id(),f,t,why:b.why,txt,by:X.by.n,at:Date.now()});log('sus',{by:X.by,g:a.id,x:O.drv[a.did].name,why:txt,f,to:t})});
    await toDrv(O,g,{title:'⏸️ Versement suspendu',body:txt,tag:'fs'});return detail(O,g)},
  async f_res(b){const X=await staff(b,'veh'),td=C.day(Date.now());let g;const O=await edO(X.O.id,(O,log)=>{const a=g=asgOf(O,b.aid),q=(a.sus||[]).find(z=>td>=z.f&&td<=(z.t||'9999'));if(!q)no('none',404);close1(a,q,td);const v=O.veh[a.vid];if(['entr','immo'].includes(v.st)){v.st='ok';v.hist=[...(v.hist||[]),{t:Date.now(),st:'ok',why:'',by:X.by.n}].slice(-60)}log('res',{by:X.by,g:a.id,x:O.drv[a.did].name})});
    await toDrv(O,g,{title:'▶️ Le versement reprend',body:vnm(O.veh[g.vid]),tag:'fs'});return detail(O,g)},
  async f_end(b){const X=await staff(b,'veh'),ph=await phList(X.O.id,(b.back||{}).ph),why=s(b.why,200),td=C.day(Date.now());if(why.length<3)no('why');let g;const O=await edO(X.O.id,(O,log)=>{const a=g=asgOf(O,b.aid),v=O.veh[a.vid];if(a.end)no('ended',409);a.back=state(b.back,ph,X.by.n);if(a.back.km&&a.back.km<(a.out.km||0))no('km');a.end=td<a.start?a.start:td;a.why=why;for(const q of a.sus||[])if(!q.t)q.t=a.end;a.k=a.k.filter((k,i)=>k.ok||!i);v.km=Math.max(v.km||0,a.back.km);log('end',{by:X.by,v:v.id,d:a.did,g:a.id,x:vnm(v)+' ← '+O.drv[a.did].name,why})});
    await toDrv(O,g,{title:'🔑 Véhicule rendu',body:vnm(O.veh[g.vid]),tag:'fa'});return{...await full({...X,O})}},
  async f_led(b){const X=await staff(b);return detail(X.O,asgOf(X.O,b.aid))},
  /* --- versements --- */
  async f_pay(b){const X=await staff(b,'enc'),a=asgOf(X.O,b.aid),p=payIn(b),t=Date.now(),old=(await led(a.id)).pay.find(z=>z.id===p.id);if(old)return{rec:old,...await detail(X.O,a)};await refHold(X.O.id,p.how,p.ref,p.id);const no0=await receipt(X.O.id,t);let r;
    try{await edL(a.id,X.O.id,(l,log)=>{r=l.pay.find(z=>z.id===p.id);if(r)return false;r={...p,st:'ok',t,by:X.by,ok:{t,by:X.by.n},no:no0};l.pay.push(r);log('pay',{by:X.by,g:a.id,x:X.O.drv[a.did].name,amt:p.amt,no:no0})})}catch(e){await refFree(X.O.id,p);throw e}
    await toDrv(X.O,a,{title:'✅ Versement reçu : '+money(p.amt),body:'Reçu '+r.no+'. Merci.',tag:'fp'});return{rec:r,...await detail(X.O,a)}},
  async f_conf(b){const X=await staff(b,'enc'),a=asgOf(X.O,b.aid),t=Date.now();let r=(await led(a.id)).pay.find(z=>z.id===b.id);if(!r)no('none',404);if(r.st==='ok')return{rec:r,...await detail(X.O,a)};const no0=await receipt(X.O.id,t);await edL(a.id,X.O.id,(l,log)=>{r=l.pay.find(z=>z.id===b.id);if(r.st==='ok')return false;if(r.st!=='dec')no('state',409);r.st='ok';r.ok={t,by:X.by.n};r.no=no0;log('conf',{by:X.by,g:a.id,x:X.O.drv[a.did].name,amt:r.amt,no:no0})});
    await toDrv(X.O,a,{title:'✅ Versement confirmé : '+money(r.amt),body:'Votre reçu '+r.no+' est prêt.',tag:'fp'});return{rec:r,...await detail(X.O,a)}},
  async f_ref(b){const X=await staff(b,'enc'),a=asgOf(X.O,b.aid),why=s(b.why,200);if(why.length<3)no('why');let r;await edL(a.id,X.O.id,(l,log)=>{r=l.pay.find(z=>z.id===b.id);if(!r)no('none',404);if(r.st!=='dec')no('state',409);r.st='ref';r.why=why;r.ok={t:Date.now(),by:X.by.n};log('ref',{by:X.by,g:a.id,x:X.O.drv[a.did].name,amt:r.amt,why})});await refFree(X.O.id,r);
    await toDrv(X.O,a,{title:'❌ Versement non trouvé : '+money(r.amt),body:why,tag:'fp'});return detail(X.O,a)},
  /* annulation d'un versement validé : une écriture contraire, le versement d'origine reste visible */
  async f_can(b){const X=await staff(b,'own'),a=asgOf(X.O,b.aid),why=s(b.why,200),i=id();if(why.length<3)no('why');let r;await edL(a.id,X.O.id,(l,log)=>{r=l.pay.find(z=>z.id===b.id);if(!r)no('none',404);if(r.st!=='ok'||r.of||r.cor)no('state',409);const t=Date.now();r.cor=i;l.pay.push({id:i,amt:-r.amt,how:r.how,ref:'',st:'ok',of:r.id,why,t,by:X.by,ok:{t,by:X.by.n},no:r.no+'-A'});log('can',{by:X.by,g:a.id,x:X.O.drv[a.did].name,amt:-r.amt,no:r.no,why})});await refFree(X.O.id,r);
    await toDrv(X.O,a,{title:'↩️ Versement annulé : '+money(r.amt),body:why,tag:'fp'});return detail(X.O,a)},
  async f_ex(b){const X=await staff(b,'own'),why=s(b.why,200);if(why.length<3)no('why');if(!isDay(b.d))no('start');const l=await led(b.aid);let g;const O=await edO(X.O.id,(O,log)=>{const a=g=asgOf(O,b.aid),q=C.book(a,l.pay,Date.now(),40).D.find(z=>z.d===b.d);if(!q||q.st==='paye'||!q.amt)no('state',409);a.ex=a.ex||{};a.ex[b.d]={why,t:Date.now(),by:X.by.n};log('ex',{by:X.by,g:a.id,x:O.drv[a.did].name,f:b.d,amt:q.amt,why})});
    await toDrv(O,g,{title:'🎁 Échéance annulée',body:dfr(b.d)+' : '+why,tag:'fs'});return detail(O,g)},
  async f_rep(b){const X=await staff(b,'enc'),a=asgOf(X.O,b.aid),rep=s(b.rep,400);if(rep.length<2)no('msg');await edL(a.id,X.O.id,(l,log)=>{const c=(l.cta||[]).find(z=>z.id===b.id);if(!c)no('none',404);if(c.st!=='ouv')no('state',409);c.st='clos';c.rep=rep;c.rt=Date.now();c.rb=X.by.n;log('rep',{by:X.by,g:a.id,x:X.O.drv[a.did].name,why:rep})});await toDrv(X.O,a,{title:'💬 Réponse du propriétaire',body:rep,tag:'fc'});return detail(X.O,a)},
  async f_rel(b){const X=await staff(b,'enc'),a=asgOf(X.O,b.aid),B=C.book(a,(await led(a.id)).pay,Date.now(),0);if(!B.owe)no('state',409);if(await L.limited('fl:rel:'+a.id,3,86400))no('too_many',429);const n=await toDrv(X.O,a,{title:'⏰ Rappel de versement : '+money(B.owe),body:'De la part de '+X.O.name+'. Déjà payé ? Déclarez-le dans l’application.',tag:'fr'});return{sent:n||0}},
  /* --- propriétaire seulement --- */
  async f_mset(b){const X=await staff(b,'own'),x=isO(b.m)?b.m:{},name=s(x.name,60),tel=telOk(x.tel),r=(Array.isArray(x.r)?x.r:[]).filter(z=>RIGHTS.includes(z)),i=x.id?String(x.id):id();if(name.length<2)no('name');if(hOf(tel)===X.O.h)no('teldup',409);let ask=false;const O=await edO(X.O.id,(O,log)=>{const o=O.mgr[i];if(x.id&&!o)no('none',404);if(!o&&Object.values(O.mgr).filter(m=>!m.off).length>=10)no('max');if(Object.values(O.mgr).some(m=>m.id!==i&&!m.off&&hOf(m.tel)===hOf(tel)))no('teldup',409);const same=o&&hOf(o.tel)===hOf(tel);O.mgr[i]={id:i,t:Date.now(),...(o||{}),name,tel,r};if(!same)delete O.mgr[i].h;ask=!O.mgr[i].h;log(o?'mset':'mnew',{by:X.by,x:name})});return{id:i,...(ask?{code:await invite(O,'m',i,tel)}:{}),...await full({...X,O})}},
  async f_mdel(b){const X=await staff(b,'own');const O=await edO(X.O.id,(O,log)=>{const m=O.mgr[b.id];if(!m)no('none',404);m.off=1;log('mdel',{by:X.by,x:m.name})});return full({...X,O})},
  /* le numéro où l'argent arrive ne change qu'avec le code secret */
  async f_momo(b){const X=await staff(b,'own');if(await L.limited('fl:pin:'+X.h,12,3600))no('too_many',429);if(!pinOk(X.u,b.pin))no('pin',403);const op=['mtn','moov','celtiis'].includes(b.op)?b.op:no('how'),num=telOk(b.num),nm=s(b.nm,60);if(nm.length<2)no('name');const O=await edO(X.O.id,(O,log)=>{O.momo={op,num,nm};log('momo',{by:X.by,x:op+' '+num})});return full({...X,O})},
  async f_log(b){const X=await staff(b,'own'),n=+(await L.kv1('LLEN',K('j:'+X.O.id)))||0,hi=b.before==null?n:Math.max(0,Math.min(n,Math.floor(+b.before)||0)),lo=Math.max(0,hi-60);return{list:hi>lo?(await L.kv1('LRANGE',K('j:'+X.O.id),String(lo),String(hi-1))||[]).map(x=>J(x)).filter(Boolean).reverse():[],next:lo||null}},
  async f_del(b){const X=await staff(b,'own');if(await L.limited('fl:pin:'+X.h,12,3600))no('too_many',429);if(!pinOk(X.u,b.pin))no('pin',403);const O=X.O;if(Object.values(O.asg||{}).some(live))no('delbusy',409);await phWipe(O.id);const G=Object.keys(O.asg||{});if(G.length)await L.pipe([['HDEL',K('l'),...G],['HDEL',K('lr'),...G]]);
    for(const[l,X1]of[['drv',O.drv],['mgr',O.mgr]])for(const x of Object.values(X1||{}))if(x.h)await edU(x.h,u=>{u[l]=(u[l]||[]).filter(z=>z!==O.id)});
    await L.pipe([['HDEL',K('o'),O.id],['HDEL',K('or'),O.id],['DEL',K('j:'+O.id),K('rc:'+O.id),K('ref:'+O.id)]]);const u=await edU(X.h,u=>{delete u.own;u.sv=(u.sv||0)+1});if(!(u.mgr||[]).length&&!(u.drv||[]).length)await L.pipe([['HDEL',K('u'),X.h],['HDEL',PH(),X.h]]);return{}},
  /* --- chauffeur --- */
  async f_mine(b){const{h,u}=await userOf(b),ids=u.drv||[],v=ids.length?await L.kv1('HMGET',K('o'),...ids)||[]:[],out=[];for(const O of v.map(x=>J(x)).filter(Boolean))for(const a of Object.values(O.asg||{}))if((O.drv[a.did]||{}).h===h)out.push(await detail(O,a,1));out.sort((x,y)=>(x.end?1:0)-(y.end?1:0)||(x.start<y.start?1:-1));return{name:u.name,list:out.slice(0,12),own:u.own||(u.mgr||[]).length?1:0}},
  async f_acc(b){const X=await mine(b);const O=await edO(X.O.id,(O,log)=>{const a=asgOf(O,b.aid);if(a.end)no('ended',409);const k=a.k.filter(z=>!z.ok).pop();if(!k||k.v!==+b.v)no('state',409);accept(a,{t:Date.now(),by:'chauffeur',n:X.by.n},()=>log('acc',{by:X.by,g:a.id,x:X.by.n}))});await toOwn(O,{title:'✍️ Contrat accepté',body:X.by.n+' · '+vnm(O.veh[X.a.vid]),tag:'fk'});return detail(O,O.asg[X.a.id],1)},
  async f_dec(b){const X=await mine(b),p=payIn(b);if(await L.limited('fl:dec:'+X.a.id,12,86400))no('too_many',429);const old=(await led(X.a.id)).pay.find(z=>z.id===p.id);if(old)return{rec:old,...await detail(X.O,X.a,1)};await refHold(X.O.id,p.how,p.ref,p.id);let r;try{await edL(X.a.id,X.O.id,(l,log)=>{r=l.pay.find(z=>z.id===p.id);if(r)return false;r={...p,st:'dec',t:Date.now(),by:X.by};l.pay.push(r);log('dec',{by:X.by,g:X.a.id,x:X.by.n,amt:p.amt})})}catch(e){await refFree(X.O.id,p);throw e}
    await toOwn(X.O,{title:'💰 '+X.by.n+' dit avoir payé '+money(p.amt),body:(p.how==='momo'?'Mobile Money, référence '+p.ref:'En espèces')+'. Vérifiez puis confirmez.',tag:'fd-'+p.id.slice(0,6)});return{rec:r,...await detail(X.O,X.a,1)}},
  async f_cta(b){const X=await mine(b),msg=s(b.msg,400),i=id();if(msg.length<5)no('msg');if(await L.limited('fl:cta:'+X.a.id,5,86400))no('too_many',429);await edL(X.a.id,X.O.id,(l,log)=>{l.cta=l.cta||[];l.cta.push({id:i,t:Date.now(),msg,st:'ouv',...(isDay(b.d)?{d:b.d}:{}),...(IDRE.test(String(b.pid||''))?{pid:b.pid}:{})});log('cta',{by:X.by,g:X.a.id,x:X.by.n,why:msg})});await toOwn(X.O,{title:'💬 '+X.by.n+' n’est pas d’accord',body:msg,tag:'fc'});return detail(X.O,X.a,1)}
};
/* la suspension s'arrête hier ; commencée aujourd'hui, elle garde la journée */
function close1(a,q,td){q.t=q.f>=td?q.f:C.add(td,-1)}
/* accord du chauffeur : le contrat ne crée aucune dette avant le jour de l'accord */
function accept(a,ok,log){const td=C.day(ok.t),k=a.k.filter(z=>!z.ok).pop();if(!k)no('state',409);const first=!a.k.some(z=>z.ok);if(first){if(a.start<td)a.start=td;if(k.from<a.start)k.from=a.start}else if(k.from<=td)k.from=C.add(td,1);k.ok=ok;log()}
async function api(a,b,req,res){if(a==='f_cfg')return L.ok(res,{on:(await L.money(),on())?1:0,...(TRY()?{t:1}:{})});await L.money();if(!on())return L.err(res,403,'off');const fn=Object.prototype.hasOwnProperty.call(A,a)&&A[a];if(!fn)return L.err(res,400,'action');
  const ip=String((req.headers||{})['x-forwarded-for']||'').split(',')[0].trim().slice(0,60)||'x';
  try{return L.ok(res,await fn(b,ip))}catch(e){if(e&&e.no)return L.err(res,e.h,e.no);throw e}}
/* ---------- rappels, appelés par le « tick » : au plus une fois par quart d'heure, un message par échéance ---------- */
async function sweep(now=Date.now()){await L.money();if(!on())return 0;if(!(await L.kv1('SET',K('swp'),'1','NX','EX','840')))return 0;const h=C.hm(now),td=C.day(now);if(h<'06:30'||h>'22:30')return 0;const v=await L.kv1('HVALS',K('o'))||[];let n=0;const once=k=>L.kv1('SET',K('nt:'+k),'1','NX','EX','172800');
  for(const O of v.map(x=>J(x)).filter(Boolean)){const G=Object.values(O.asg||{}).filter(a=>a.start<=td&&a.k.some(k=>k.ok));if(!G.length)continue;const l=await L.kv1('HMGET',K('l'),...G.map(a=>a.id))||[],late=[];
    for(let i=0;i<G.length;i++){const a=G[i],B=C.book(a,(J(l[i],{pay:[]})).pay,now,0),t=B.D.find(x=>x.d===td);if(t&&!t.late&&t.amt>t.paid&&!B.pend&&h>=C.hm(Date.parse(td+'T'+t.lim+':00Z')-36e5-3*36e5)&&await once(a.id+':'+td+':r'))n+=await toDrv(O,a,{title:'⏰ Versement du jour : '+money(t.amt-t.paid),body:'À payer avant '+t.lim.replace(':','h')+'.',tag:'fr'})||0;
      if(t&&t.late&&!B.pend&&await once(a.id+':'+td+':l')){late.push((O.drv[a.did]||{}).name+' ('+money(B.late)+')');n+=await toDrv(O,a,{title:'Versement en retard : '+money(B.late),body:'Payez ou parlez au propriétaire. Déjà payé ? Déclarez-le.',tag:'fr'})||0}}
    if(late.length)await toOwn(O,{title:'🔔 '+late.length+' versement(s) en retard',body:late.slice(0,4).join(', '),tag:'fl'})}
  return n}
/* ---------- Super admin : interrupteur et compteurs, sans entrer dans les comptes des propriétaires ---------- */
async function admin(a,b,res){if(a==='fl_cfg'){const M=J(await L.kv1('GET','bf:money'),{});M.flotte={...(M.flotte||{}),on:b.on===true};await L.kv1('SET','bf:money',JSON.stringify(M));await L.money(true)}else if(a!=='fl_get')return L.err(res,400,'action');
  await L.money(true);const v=(await L.kv1('HVALS',K('o'))||[]).map(x=>J(x)).filter(Boolean),n=f=>v.reduce((z,O)=>z+f(O),0);return L.ok(res,{on:!!((L.moneyNow()||{}).flotte||{}).on,own:v.length,veh:n(O=>Object.values(O.veh||{}).filter(x=>x.st!=='ret').length),drv:n(O=>Object.values(O.drv||{}).filter(x=>!x.off).length),asg:n(O=>Object.values(O.asg||{}).filter(live).length)})}
module.exports={api,admin,sweep,on};
