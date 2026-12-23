/* Boutique Facile · pages /conditions, /confidentialite et /donnees · © 2026 MESMIN — Tous droits réservés */
(()=>{const $=s=>document.querySelector(s);
const api=(a,d={})=>fetch('/api/ops',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({a,...d})}).then(async r=>{const j=await r.json().catch(()=>({}));if(!r.ok)throw{code:j.error||r.status};return j});
/* retour vers l'application d'où l'on vient */
const q=new URLSearchParams(location.search).get('app'),app=['marche','pro','go'].includes(q)?q:'',home={marche:'/marche',pro:'/pro',go:'/livreur'}[app]||'/marche';
const bk=$('#back');if(bk)bk.href=home;if(app)document.querySelectorAll('a[data-keep]').forEach(a=>{const[p,h]=a.getAttribute('href').split('#');a.href=p+'?app='+app+(h?'#'+h:'')});
/* identité de l'éditeur : saisie dans l'espace super administrateur ; une ligne absente n'est pas affichée */
const box=$('#editor');
api('lg_info').then(({i})=>{if(!box)return;const L=[['Éditeur',i.name],['Forme juridique',i.form],['RCCM',i.rccm],['IFU',i.ifu],['Adresse',i.adr],['Téléphone',i.tel],['E-mail',i.mail],['Déclaration à l’APDP',i.apdp]].filter(x=>x[1]);if(!L.length)return;
  box.textContent='';const ul=document.createElement('ul');for(const[k,v]of L){const li=document.createElement('li'),b=document.createElement('b');b.textContent=k+' : ';li.append(b,v);ul.append(li)}box.append(ul)}).catch(()=>{});
/* formulaire de demande */
const f=$('#ask');if(!f)return;if(app)f.app.value=app;
const need=()=>{const del=f.k.value==='del';f.msg.required=!del;$('#msgl').textContent=del?'Précisions (facultatif)':'Votre demande';$('#send').textContent=del?'Demander la suppression':'Envoyer ma demande'};
f.k.addEventListener('change',need);need();
const E={tel:'Indiquez un numéro de téléphone valable ou une adresse e-mail.',name:'Indiquez votre nom.',msg:'Expliquez votre demande en quelques mots.',too_many:'Trop de demandes envoyées. Réessayez dans une heure.'};
f.addEventListener('submit',async e=>{e.preventDefault();const b=$('#send'),m=$('#msg');b.disabled=true;m.textContent='';m.className='msg';
  try{const j=await api('lg_ask',Object.fromEntries(new FormData(f)));m.className='msg ok';m.textContent='Demande enregistrée. Votre numéro de demande est '+j.id+'. Notez-le. Nous vous contactons pour vérifier votre identité, puis nous répondons sous '+j.days+' jours au plus.';f.tel.value=f.mail.value=f.name.value=f.msg.value=''}
  catch(x){m.className='msg ko';m.textContent=E[x.code]||'Envoi impossible : vérifiez votre connexion et réessayez.'}b.disabled=false})})();
