/* Boutique Facile · affiche à partager (Statut WhatsApp, Facebook, Instagram) : photo, nom, prix, boutique, code QR
   et logo du Marché, dessinée sur le téléphone au format vertical 1080 × 1920 · © 2026 MESMIN — Tous droits réservés */
(function(){
const W=1080,H=1920,FONT='"Schibsted Grotesk",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';
const load=src=>new Promise(ok=>{if(!src)return ok(null);const i=new Image();i.decoding='async';i.onload=()=>ok(i.naturalWidth?i:null);i.onerror=()=>ok(null);i.src=src});
function rr(c,x,y,w,h,r){const R=typeof r==='number'?[r,r,r,r]:r;c.beginPath();c.moveTo(x+R[0],y);c.lineTo(x+w-R[1],y);c.quadraticCurveTo(x+w,y,x+w,y+R[1]);c.lineTo(x+w,y+h-R[2]);c.quadraticCurveTo(x+w,y+h,x+w-R[2],y+h);c.lineTo(x+R[3],y+h);c.quadraticCurveTo(x,y+h,x,y+h-R[3]);c.lineTo(x,y+R[0]);c.quadraticCurveTo(x,y,x+R[0],y);c.closePath()}
/* image recadrée pour remplir la zone, sans déformation */
function cover(c,img,x,y,w,h){const r=Math.max(w/img.naturalWidth,h/img.naturalHeight),sw=w/r,sh=h/r;c.drawImage(img,(img.naturalWidth-sw)/2,(img.naturalHeight-sh)/2,sw,sh,x,y,w,h)}
/* texte coupé en lignes, « … » si trop long */
function lines(c,t,w,max){const ws=String(t||'').replace(/\s+/g,' ').trim().split(' '),out=[];let cur='';
  for(const x of ws){const n=cur?cur+' '+x:x;if(c.measureText(n).width<=w)cur=n;else{if(cur)out.push(cur);cur=x;while(c.measureText(cur).width>w&&cur.length>1)cur=cur.slice(0,-1)}if(out.length===max)break}
  if(out.length<max&&cur)out.push(cur);if(out.length===max&&ws.join(' ')!==out.join(' ')){let l=out[max-1];while(l.length>1&&c.measureText(l+'…').width>w)l=l.slice(0,-1);out[max-1]=l.replace(/[\s,.;:]+$/,'')+'…'}return out}
function fit(c,t,w,size,weight,min){let s=size;do{c.font=`${weight} ${s}px ${FONT}`;if(c.measureText(t).width<=w)break;s-=2}while(s>min);return s}

/* o = {photos:[url], name, price, old, badge, shop, place, url, qr:(texte)=>matrice, logo, brand, cta, hint, play} */
async function poster(o){try{if(document.fonts&&document.fonts.ready)await Promise.race([document.fonts.ready,new Promise(r=>setTimeout(r,1500))])}catch(e){}
  const cv=document.createElement('canvas');cv.width=W;cv.height=H;const c=cv.getContext('2d');
  const g=c.createLinearGradient(0,0,W,H);g.addColorStop(0,'#4f5bd5');g.addColorStop(1,'#7a4fd5');c.fillStyle=g;c.fillRect(0,0,W,H);
  c.globalAlpha=.10;c.fillStyle='#fff';c.beginPath();c.arc(W-80,150,260,0,7);c.fill();c.beginPath();c.arc(70,H-140,220,0,7);c.fill();c.globalAlpha=1;
  /* en-tête : logo et nom du Marché */
  const logo=await load(o.logo||'/marche-192.png');if(logo){c.save();rr(c,60,64,104,104,26);c.clip();c.drawImage(logo,60,64,104,104);c.restore()}
  c.fillStyle='#fff';c.textBaseline='middle';fit(c,o.brand||'Marché Boutique Facile',W-260,50,800,34);c.fillText(o.brand||'Marché Boutique Facile',190,118);
  /* carte blanche */
  const X=60,Y=220,CW=W-120,CH=1600,PH=760;c.save();c.shadowColor='rgba(10,12,40,.35)';c.shadowBlur=60;c.shadowOffsetY=24;rr(c,X,Y,CW,CH,48);c.fillStyle='#fff';c.fill();c.restore();
  /* photos : une grande, ou une mosaïque de 4 pour une boutique */
  const imgs=(await Promise.all((o.photos||[]).slice(0,4).map(load))).filter(Boolean);c.save();rr(c,X,Y,CW,PH,[48,48,0,0]);c.clip();
  c.fillStyle='#eef0fb';c.fillRect(X,Y,CW,PH);
  if(imgs.length>=4){const hw=CW/2,hh=PH/2;imgs.slice(0,4).forEach((im,i)=>cover(c,im,X+(i%2)*hw,Y+Math.floor(i/2)*hh,hw,hh));c.fillStyle='#fff';c.fillRect(X+hw-3,Y,6,PH);c.fillRect(X,Y+hh-3,CW,6)}
  else if(imgs.length)cover(c,imgs[0],X,Y,CW,PH);
  else{c.fillStyle='#c9cdf0';c.font=`800 260px ${FONT}`;c.textAlign='center';c.fillText(String(o.shop||o.name||'?').trim().slice(0,1).toUpperCase(),X+CW/2,Y+PH/2);c.textAlign='left'}
  if(o.play){c.fillStyle='rgba(0,0,0,.45)';c.beginPath();c.arc(X+CW/2,Y+PH/2,96,0,7);c.fill();c.fillStyle='#fff';c.beginPath();c.moveTo(X+CW/2-30,Y+PH/2-50);c.lineTo(X+CW/2+52,Y+PH/2);c.lineTo(X+CW/2-30,Y+PH/2+50);c.closePath();c.fill()}
  c.restore();
  if(o.badge){c.font=`800 46px ${FONT}`;const bw=c.measureText(o.badge).width+56;rr(c,X+32,Y+32,bw,80,40);c.fillStyle='#ef5a36';c.fill();c.fillStyle='#fff';c.fillText(o.badge,X+60,Y+73)}
  /* nom, prix, boutique */
  let y=Y+PH+50;const tx=X+56,tw=CW-112;c.textBaseline='top';
  c.fillStyle='#171a2e';c.font=`800 62px ${FONT}`;for(const l of lines(c,o.name,tw,2)){c.fillText(l,tx,y);y+=74}
  if(o.price){y+=10;c.fillStyle='#ef5a36';const ps=fit(c,o.price,tw*.62,92,800,56);c.fillText(o.price,tx,y);
    if(o.old){const pw=c.measureText(o.price).width;c.font=`600 46px ${FONT}`;c.fillStyle='#8a8fa6';const ox=tx+pw+28,oy=y+ps-52;c.fillText(o.old,ox,oy);const ow=c.measureText(o.old).width;c.strokeStyle='#8a8fa6';c.lineWidth=4;c.beginPath();c.moveTo(ox-4,oy+26);c.lineTo(ox+ow+4,oy+26);c.stroke()}
    y+=ps+18}
  if(o.shop){c.fillStyle='#676c84';c.font=`600 40px ${FONT}`;for(const l of lines(c,o.shop+(o.place?' · '+o.place:''),tw,1)){c.fillText(l,tx,y);y+=52}}
  /* code QR et appel à commander */
  const QS=290,qy=Y+CH-QS-50,qx=tx;let M=null;try{M=o.qr&&o.url?o.qr(o.url):null}catch(e){M=null}
  c.strokeStyle='#e4e6f0';c.lineWidth=3;c.beginPath();c.moveTo(tx,qy-40);c.lineTo(tx+tw,qy-40);c.stroke();
  if(M&&M.length){const n=M.length,q=2,cell=QS/(n+2*q);c.fillStyle='#fff';c.fillRect(qx,qy,QS,QS);c.fillStyle='#171a2e';M.forEach((r,yy)=>r.forEach((v,xx)=>{if(v)c.fillRect(qx+(xx+q)*cell,qy+(yy+q)*cell,Math.ceil(cell),Math.ceil(cell))}))}
  const rx=qx+QS+44,rw=tx+tw-rx;c.fillStyle='#4f5bd5';c.font=`800 50px ${FONT}`;let ry=qy+18;for(const l of lines(c,o.cta||'Commandez en ligne',rw,2)){c.fillText(l,rx,ry);ry+=62}
  c.fillStyle='#676c84';c.font=`500 34px ${FONT}`;ry+=10;for(const l of lines(c,o.hint||'Scannez le code QR avec l’appareil photo, ou touchez le lien.',rw,4)){c.fillText(l,rx,ry);ry+=44}
  /* adresse courte sous la carte */
  if(o.url){c.fillStyle='rgba(255,255,255,.92)';c.textAlign='center';fit(c,o.url.replace(/^https?:\/\//,''),W-120,36,600,24);c.fillText(o.url.replace(/^https?:\/\//,''),W/2,Y+CH+46);c.textAlign='left'}
  return await new Promise(ok=>cv.toBlob(b=>ok(b),'image/jpeg',.9))}

/* partage de l'image (WhatsApp, Statut…) ; sinon (ordinateur) téléchargement */
async function share(blob,o){if(!blob)return'fail';const name=(String(o.file||'affiche').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^\w-]+/g,'-').replace(/^-|-$/g,'').slice(0,50)||'affiche')+'.jpg';
  const f=new File([blob],name,{type:'image/jpeg'});
  if(o.force!=='dl'&&navigator.canShare&&navigator.canShare({files:[f]})){try{await navigator.share({files:[f],text:o.text||''});return'shared'}catch(e){if(e&&e.name==='AbortError'||o.dlOff)return'cancel'}}
  const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000);return'dl'}
/* fenêtre d'aperçu : l'image, puis « Partager » (un vrai toucher, accepté par tous les téléphones) ou « Enregistrer » */
function show(blob,o){const old=document.getElementById('bfcard');if(old)old.remove();if(!document.getElementById('bfcard-css')){const st=document.createElement('style');st.id='bfcard-css';
  st.textContent='#bfcard{position:fixed;inset:0;z-index:90;background:rgba(15,17,40,.72);display:grid;place-items:center;padding:16px;animation:bfcIn .2s ease both}@keyframes bfcIn{from{opacity:0}}#bfcard .bx{background:#fff;border-radius:24px;max-width:420px;width:100%;max-height:100%;overflow:auto;padding:16px;box-shadow:0 24px 60px -20px rgba(0,0,0,.5);font-family:inherit}#bfcard img{display:block;width:100%;max-height:56vh;object-fit:contain;border-radius:14px;background:#eef0fb}#bfcard h3{margin:0 0 4px;font-size:18px}#bfcard p{margin:0 0 12px;color:#676c84;font-size:14px}#bfcard .ac{display:flex;flex-direction:column;gap:8px;margin-top:12px}#bfcard button{font:inherit;font-weight:700;border:0;border-radius:14px;padding:13px 16px;cursor:pointer;background:#eef0fb;color:#171a2e}#bfcard button.go{background:linear-gradient(135deg,#4f5bd5,#7a4fd5);color:#fff}';
  document.head.appendChild(st)}
  const u=URL.createObjectURL(blob),f=new File([blob],'x.jpg',{type:'image/jpeg'}),can=!!(navigator.canShare&&navigator.canShare({files:[f]})),E=t=>String(t||'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const d=document.createElement('div');d.id='bfcard';d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');
  d.innerHTML=`<div class="bx"><h3>${E(o.title||'Votre affiche est prête')}</h3><p>${E(o.tip||'')}</p><img src="${u}" alt=""><div class="ac">${can?`<button type="button" class="go" data-c="sh">${E(o.share||'Partager l’image')}</button>`:''}<button type="button" class="${can?'':'go'}" data-c="dl">${E(o.save||'Enregistrer l’image')}</button><button type="button" data-c="x">${E(o.close||'Fermer')}</button></div></div>`;
  const close=()=>{d.remove();setTimeout(()=>URL.revokeObjectURL(u),1000)};
  d.addEventListener('click',async e=>{const b=e.target.closest('button');if(e.target===d)return close();if(!b)return;
    if(b.dataset.c==='x')return close();
    if(b.dataset.c==='sh'){const r=await share(blob,{...o,dlOff:1});if(r==='shared')close();return}
    if(b.dataset.c==='dl'){await share(blob,{...o,force:'dl'});if(typeof o.onSaved==='function')o.onSaved()}});
  document.body.appendChild(d);const go=d.querySelector('button');if(go)go.focus()}
window.BFCard={poster,share,show};
})();
