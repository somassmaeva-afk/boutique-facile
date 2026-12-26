/* Cauriva Go · gestion de flotte : calcul des échéances et du solde · © 2026 MESMIN — Tous droits réservés
   Aucune base de données ici : seulement des calculs, vérifiés par outils/tests/flotte.test.js.
   Une attribution a : {start, end?, k:[versions du contrat], sus:[suspensions], ex:{jour:{why}}}
   - version  : {v, from, amt, fr:'j'|'s'|'m', rest:[0..6 (0 = dimanche)], lim:'HH:MM', pan:'non'|'moitie'|'oui', ok:{t,by}|null} ; sans « ok », elle ne compte pas
   - suspension : {f, t|null, why:'panne'|'accident'|'maladie'|'autre'} ; sans date de fin, elle court toujours
   Les jours sont ceux du Bénin (UTC+1, sans heure d'été). Le solde se calcule toujours depuis les versements validés : il n'est jamais saisi. */
const DAY=864e5,TZ=36e5;
const day=t=>new Date(t+TZ).toISOString().slice(0,10);
const hm=t=>new Date(t+TZ).toISOString().slice(11,16);
const ms=d=>Date.parse(d+'T00:00:00Z');
const add=(d,n)=>new Date(ms(d)+n*DAY).toISOString().slice(0,10);
const wd=d=>new Date(ms(d)).getUTCDay();
/* même jour, n mois plus tard ; le 31 devient le dernier jour des mois courts */
const addM=(d,n)=>{const[y,m,j]=d.split('-').map(Number),x=new Date(Date.UTC(y,m-1+n,1)),last=new Date(Date.UTC(x.getUTCFullYear(),x.getUTCMonth()+1,0)).getUTCDate();x.setUTCDate(Math.min(j,last));return x.toISOString().slice(0,10)};
const PAN={non:0,moitie:.5,oui:1},NEVER='9999-12-31';
/* part due pour un jour : 1 en temps normal, 0 pendant une suspension, et la règle du contrat pour une panne */
const part=(a,k,d)=>{let p=1;for(const s of a.sus||[])if(d>=s.f&&d<=(s.t||NEVER))p=Math.min(p,s.why==='panne'?PAN[k.pan]||0:0);return p};
/* versions acceptées, dans l'ordre, chacune avec son dernier jour : une nouvelle version ne touche jamais les jours d'avant */
function spans(a){const K=(a.k||[]).filter(k=>k.ok).map(k=>({...k,from:k.from<a.start?a.start:k.from})).sort((x,y)=>x.from<y.from?-1:x.from>y.from?1:x.v-y.v),out=[];
  K.forEach((k,i)=>{const n=K[i+1];let to=n?add(n.from,-1):NEVER;if(a.end&&a.end<to)to=a.end;if(to>=k.from)out.push({k,from:k.from,to})});return out}
/* échéances dont le jour de paiement est au plus tard « until » : {d, f, amt, full, st0:''|'sus'|'ann', why, lim} */
function sched(a,until){const out=[];
  for(const{k,from,to}of spans(a)){const rest=(k.rest||[]).map(Number),end=to<until?to:until;
    for(let i=0;i<4000;i++){const f=k.fr==='j'?add(from,i):k.fr==='s'?add(from,7*i):addM(from,i);if(f>end)break;
      const last=k.fr==='j'?f:k.fr==='s'?add(f,6):add(addM(from,i+1),-1),d=last<to?last:to;if(d>until)break;
      let w=0,p=0;for(let x=f;x<=last;x=add(x,1)){if(rest.includes(wd(x)))continue;w++;if(x<=d)p+=part(a,k,x)}
      if(!w||(k.fr==='j'&&rest.includes(wd(f))))continue;
      const e=(a.ex||{})[d];out.push({d,f,full:k.amt,amt:e?0:p>=w?k.amt:Math.round(k.amt*p/w),st0:e?'ann':p?'':'sus',...(e?{why:e.why}:{}),lim:k.lim||'20:00',v:k.v})}}
  return out.sort((x,y)=>x.d<y.d?-1:x.d>y.d?1:0)}
/* solde : les versements validés paient d'abord la plus ancienne échéance ; le reste devient une avance */
function book(a,pay,now,ahead=14){const today=day(now),h=hm(now),D=sched(a,add(today,ahead)),P=pay||[];
  let c=P.filter(p=>p.st==='ok').reduce((s,p)=>s+p.amt,0);const paid=c;let due=0,owe=0,late=0,lateN=0,since='';
  for(const x of D){x.paid=Math.max(0,Math.min(x.amt,c));c-=x.paid;const left=x.amt-x.paid,over=x.d<today||(x.d===today&&h>=x.lim);if(x.d<=today){due+=x.amt;owe+=left}
    x.st=!x.amt?x.st0||'sus':!left?'paye':x.d>today?'avenir':x.paid?'part':over?'ret':'exig';if(left&&over){x.late=1;late+=left;lateN++;since=since||x.d}}
  const nx=D.find(x=>x.d>=today&&x.amt>x.paid);
  return{D,paid,due,owe,late,lateN,since,adv:Math.max(0,paid-due),pend:P.filter(p=>p.st==='dec').reduce((s,p)=>s+p.amt,0),next:nx?{d:nx.d,amt:nx.amt-nx.paid,lim:nx.lim}:null}}
/* suspension en cours aujourd'hui ? */
const susOn=(a,d)=>(a.sus||[]).find(s=>d>=s.f&&d<=(s.t||NEVER))||null;
module.exports={day,hm,add,addM,wd,sched,book,spans,susOn};
