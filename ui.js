/* Boutique Facile · boutons et champs animés, communs au Marché, à Livreur et à Pro · © 2026 MESMIN — Tous droits réservés
   Rien ne bouge en boucle ici : un mouvement répond à un geste (toucher, écrire, se tromper), puis s'arrête.
   Aucun élément n'est ajouté dans les pages : les dessins des champs sont des images de fond posées par le CSS, sans parcourir la page. */
(()=>{
const S=(c,p)=>`url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36"><rect width="36" height="36" rx="11" fill="${c}" fill-opacity=".15"/><g transform="translate(7.5 7.5) scale(.875)" fill="none" stroke="${c}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${p}</g></svg>`)}")`;
const I={
 pen:S('#5b6ee0','<path d="M4 20l1.200-4.500L16.500 4.200a2 2 0 0 1 2.900 0l.4.4a2 2 0 0 1 0 2.900L8.500 18.800z"/><path d="M14.500 6.500l3 3"/>'),
 user:S('#7a5be0','<circle cx="12" cy="8" r="4"/><path d="M4 21c.6-4.400 3.800-6.500 8-6.500s7.400 2.100 8 6.500"/>'),
 tel:S('#12965a','<path d="M6 3h3.500l1.700 4.600-2.300 1.600a12 12 0 0 0 5.900 5.900l1.600-2.300L21 14.500V18a3 3 0 0 1-3.200 3A15.500 15.500 0 0 1 3 6.200 3 3 0 0 1 6 3z"/>'),
 mail:S('#2f7fd6','<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3.500 7.500 12 13.500l8.500-6"/>'),
 lock:S('#c9721a','<rect x="4.500" y="10.500" width="15" height="10" rx="2.500"/><path d="M8 10.500V7.500a4 4 0 0 1 8 0v3M12 14.500v2.500"/>'),
 cash:S('#12965a','<rect x="2.500" y="6" width="19" height="12" rx="2.500"/><circle cx="12" cy="12" r="2.800"/><path d="M6 10v4M18 10v4"/>'),
 num:S('#c9721a','<path d="M9 4 7 20M17 4l-2 16M4 9h16.500M3.500 15H20"/>'),
 day:S('#d6476b','<rect x="3.500" y="5" width="17" height="15.500" rx="3"/><path d="M3.500 10h17M8 3v4M16 3v4"/>'),
 pin:S('#d9502e','<path d="M12 21.500s7-6.300 7-11.700a7 7 0 1 0-14 0c0 5.400 7 11.700 7 11.700z"/><circle cx="12" cy="9.700" r="2.500"/>'),
 list:S('#2f7fd6','<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4.500 6h.1M4.500 12h.1M4.500 18h.1" stroke-width="3.400"/>'),
 msg:S('#7a5be0','<path d="M4 4.500h16v12H9.500L4 21z"/><path d="M8 9h8M8 12.500h5"/>')},
OK=`url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="#12854d"/><path d="m7 12.400 3.500 3.500L17 9" fill="none" stroke="#fff" stroke-width="2.800" stroke-linecap="round" stroke-linejoin="round"/></svg>')}")`;
/* un champ simple suit son étiquette, ou se trouve dans .fld (Pro). Les champs spéciaux (quantités, recherche, caisse, codes centrés) gardent leur forme. */
const NOT=':not([type=checkbox],[type=radio],[type=range],[type=color],[type=file],[type=hidden],[type=search],.qs-in,.code,[style*="text-align:center"])',
 A=k=>`:is(label+:is(input,select,textarea)${NOT},.fld>:is(input,select,textarea)${NOT})${k||''}`,
 N=(...L)=>':is('+L.map(n=>/[[]/.test(n)?n:`[name="${n}"]`).join(',')+')';
const css=`
${A()}{--ic:${I.pen};background-image:var(--ic)!important;background-repeat:no-repeat!important;background-position:9px 50%!important;background-size:32px 32px!important;padding-left:50px!important}
${A(':is(input)')}{background-image:var(--ic),${OK}!important;background-position:9px 50%,right 11px top 50%!important;background-size:32px 32px,0 0!important;transition:border-color .2s,box-shadow .25s,transform .2s,background-size .32s cubic-bezier(.3,1.8,.5,1)!important}
${A(':is(textarea)')}{background-position:9px 9px!important}
${A(':is(select)')}{--ic:${I.list}}${A(':is(textarea)')}{--ic:${I.msg}}
${A(N('[autocomplete=name]','login','salogin','vlogin','vname','who','[id=x3n]'))}{--ic:${I.user}}${A(N('[type=tel]','tel','tel1','tel2','stel1','stel2'))}{--ic:${I.tel}}${A(N('[type=email]','mail','email'))}{--ic:${I.mail}}
${A(N('[type=password]','pin','pin2','pinchk','tfc','[id=dc]','[id=lc]','sacode','sarcode','sk'))}{--ic:${I.lock}}
${A(N('amount','amt','cost','price','gprice','mpro','pmin','fond','cnt','lim','lp','xp','xc','xmax','ra','paid','fee','sal','[id=x4a]','[id=x4f]','[id=d_ta]'))}{--ic:${I.cash}}
${A(N('qty','code','min','gmin','n','obuy','ofree','years','xq','r','months'))}{--ic:${I.num}}${A(N('[type=date]','[type=time]','[type=month]','[type=datetime-local]'))}{--ic:${I.day}}
${A(N('adr','city','quart','commune','zone','lat','lng','[id=f_c]','country','[id=d_c]','[id=d_z]'))}{--ic:${I.pin}}${A(N('note','why','rw','rn','rnote','subj','[id=ca2]'))}{--ic:${I.msg}}
${A(':is(input):focus')}{background-size:36px 36px,0 0!important;transition:border-color .2s,box-shadow .25s,transform .2s,background-size .32s cubic-bezier(.3,1.8,.5,1)!important}
${A(':is(input):is([required],[placeholder]:not(:placeholder-shown)):not([type=date],[type=time],[type=month],[type=datetime-local]):user-valid')}{background-size:32px 32px,21px 21px!important;padding-right:38px!important}
${A(':user-invalid')}{border-color:var(--bad,#c4361d)!important;animation:uiShk .38s ease}
label:has(+:is(input,select,textarea):focus),label:has(+.fld>:is(input,select,textarea):focus){color:var(--brandInk,var(--brand))}
@media(max-width:480px){.two .fld>:is([type=date],[type=time]){background-image:none!important;padding-left:12px!important}}
@keyframes uiShk{25%{transform:translateX(-7px)}50%{transform:translateX(6px)}75%{transform:translateX(-3px)}}
#uiR{position:fixed;z-index:2147483000;overflow:hidden;pointer-events:none;contain:strict}#uiR i{position:absolute;border-radius:50%;background:currentColor;opacity:.2;animation:uiR .5s ease-out forwards}@keyframes uiR{from{transform:scale(0)}to{transform:scale(1);opacity:0}}
@media(prefers-reduced-motion:reduce){${A()}{transition:none!important;animation:none!important}}`;
const s=document.createElement('style');s.id='uis';s.textContent=css;document.head.appendChild(s);
/* onde qui part du doigt. Pas dans la caisse, où l'on touche vite et souvent ; pas sur un téléphone très lent. */
const c=navigator.connection;if((navigator.deviceMemory||8)<=1||(c&&c.saveData)||matchMedia('(prefers-reduced-motion:reduce)').matches)return;
document.addEventListener('pointerdown',e=>{const b=e.target.closest&&e.target.closest('button,a.btn,a.cb-btn,summary,[role=button]');if(!b||b.disabled||b.closest('[data-noui],.sale,.pgrid,.pk-m,.qstep,.pos-tiles,.cb-z,.bm,.bm-c'))return;if(document.querySelector('.rip')&&b.matches('.btn,.chip'))return;
  const r=b.getBoundingClientRect(),g=getComputedStyle(b);if(!r.width||r.height>260)return;const o=document.getElementById('uiR');if(o)o.remove();const d=2*Math.hypot(Math.max(e.clientX-r.left,r.right-e.clientX),Math.max(e.clientY-r.top,r.bottom-e.clientY)),w=document.createElement('div'),i=document.createElement('i');w.id='uiR';w.setAttribute('aria-hidden','true');
  w.style.cssText=`left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;border-radius:${g.borderRadius};color:${g.color}`;i.style.cssText=`width:${d}px;height:${d}px;left:${e.clientX-r.left-d/2}px;top:${e.clientY-r.top-d/2}px`;w.appendChild(i);document.body.appendChild(w);setTimeout(()=>w.remove(),520)},{passive:true});
document.addEventListener('scroll',()=>{const o=document.getElementById('uiR');if(o)o.remove()},{passive:true,capture:true});
})();
