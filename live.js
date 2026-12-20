/* Boutique Facile · lives en direct (Marché et Pro) : filmer en direct depuis le navigateur (WHIP) et regarder (WHEP), avec Cloudflare Stream
   - celui qui filme : aperçu de la caméra, titre, genre, « Commencer le direct », spectateurs, cœurs, commentaires, article montré, replay gardé sur le téléphone
   - celui qui regarde : vidéo en direct, commentaires, cœurs, article montré avec « Ajouter au panier », signalement, « Prévenez-moi de ses lives »
   Aucune bibliothèque extérieure. © 2026 MESMIN — Tous droits réservés */
(function(){
'use strict';
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ini=n=>String(n||'?').trim().split(/\s+/).slice(0,2).map(w=>w[0]||'').join('').toUpperCase();
const tm=s=>{s=Math.max(0,Math.floor(+s||0));const h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=s%60;return(h?h+':'+String(m).padStart(2,'0'):m)+':'+String(x).padStart(2,'0')};
const kf=n=>n>=1e6?(Math.round(n/1e5)/10+'M').replace('.',','):n>=1e3?(Math.round(n/100)/10+'k').replace('.',','):String(n||0);
const CATS=[['info','📰 Actualité, information'],['comedie','😂 Comédie'],['anim','✨ Animation'],['pub','📣 Publicité'],['cuisine','🍲 Cuisine'],['mode','👗 Mode et beauté'],['musique','🎵 Musique'],['sport','⚽ Football et sport'],['astuce','💡 Astuces'],['educ','📚 Éducation'],['foi','🙏 Foi et religion']];
const REP=[['faux','📰 Fausse information'],['choc','⚠️ Violent ou choquant'],['haine','🚫 Haine ou harcèlement'],['sexe','🔞 Contenu pour adultes'],['arnaque','💸 Arnaque'],['autre','✋ Autre raison']];
const ICE=[{urls:'stun:stun.cloudflare.com:3478'}];
let TR=x=>x;const T=x=>{try{return TR(x)}catch(e){return x}};
function toast(m){document.querySelectorAll('.bfl-toast').forEach(x=>x.remove());const t=document.createElement('div');t.className='bfl-toast';t.textContent=m;document.body.appendChild(t);setTimeout(()=>t.remove(),3200)}
/* attend la fin de la collecte des chemins réseau (au plus 2,5 s) : WHIP et WHEP envoient l'offre complète en une fois */
const iceDone=pc=>new Promise(ok=>{if(pc.iceGatheringState==='complete')return ok();const t=setTimeout(ok,2500);pc.addEventListener('icegatheringstatechange',()=>{if(pc.iceGatheringState==='complete'){clearTimeout(t);ok()}})});
async function sdpPost(url,pc){const o=await pc.createOffer();await pc.setLocalDescription(o);await iceDone(pc);
  const r=await fetch(url,{method:'POST',headers:{'content-type':'application/sdp'},body:pc.localDescription.sdp});if(!r.ok)throw Object.assign(new Error('sdp '+r.status),{st:r.status});
  await pc.setRemoteDescription({type:'answer',sdp:await r.text()});return r.headers.get('location')||''}
/* ---------- feuille de style (une seule fois) ---------- */
function css(){if(document.getElementById('bfl-css'))return;const s=document.createElement('style');s.id='bfl-css';s.textContent=`
.bfl{position:fixed;inset:0;z-index:95;background:#000;color:#fff;font-family:inherit;overflow:hidden;-webkit-user-select:none;user-select:none}
.bfl video,.bfl canvas.l-pv{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:#000}
.bfl .l-gr{position:absolute;inset:0;pointer-events:none;background:linear-gradient(180deg,rgba(0,0,0,.55),transparent 22%,transparent 55%,rgba(0,0,0,.7))}
.bfl .l-top{position:absolute;left:0;right:0;top:0;display:flex;align-items:center;gap:10px;padding:calc(10px + env(safe-area-inset-top)) 12px 8px;z-index:3}
.bfl .l-av{width:40px;height:40px;border-radius:50%;display:grid;place-items:center;font-weight:800;background:linear-gradient(135deg,#e5384f,#f06a2b);flex:none}
.bfl .l-who{flex:1;min-width:0}.bfl .l-who b{display:block;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-shadow:0 1px 4px rgba(0,0,0,.6)}
.bfl .l-who small{font-size:12.5px;opacity:.9}
.bfl .l-pill{display:inline-flex;align-items:center;gap:5px;border-radius:999px;padding:4px 9px;font-weight:800;font-size:12px;background:rgba(0,0,0,.45)}
.bfl .l-pill.l-on{background:#e5384f}.bfl .l-pill.l-on i{width:7px;height:7px;border-radius:50%;background:#fff;animation:bflb 1s infinite}
@keyframes bflb{50%{opacity:.25}}
.bfl .l-x{width:40px;height:40px;border-radius:50%;border:0;background:rgba(0,0,0,.45);color:#fff;font-size:18px;cursor:pointer;flex:none}
.bfl .l-side{position:absolute;right:10px;bottom:calc(150px + env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:14px;z-index:3;align-items:center}
.bfl .l-side button{border:0;background:none;color:#fff;display:flex;flex-direction:column;align-items:center;gap:2px;font:inherit;font-size:11.5px;font-weight:800;cursor:pointer;text-shadow:0 1px 4px rgba(0,0,0,.6)}
.bfl .l-side button span{font-size:28px;line-height:1}
.bfl .l-cm{position:absolute;left:10px;right:78px;bottom:calc(118px + env(safe-area-inset-bottom));max-height:34vh;overflow:hidden;display:flex;flex-direction:column;justify-content:flex-end;gap:5px;z-index:2;-webkit-mask-image:linear-gradient(transparent,#000 30%);mask-image:linear-gradient(transparent,#000 30%)}
.bfl .l-cm p{margin:0;align-self:flex-start;max-width:100%;background:rgba(0,0,0,.38);border-radius:14px;padding:6px 10px;font-size:14px;line-height:1.3;animation:bflin .3s ease both;word-wrap:break-word}
.bfl .l-cm p b{margin-right:6px;color:#ffd5a8}.bfl .l-cm p.l-gf{background:linear-gradient(135deg,rgba(229,56,79,.85),rgba(240,106,43,.85));font-weight:700}.bfl .l-cm p.l-o b{color:#ff9bb0}
@keyframes bflin{from{transform:translateY(8px);opacity:0}}
.bfl .l-bot{position:absolute;left:0;right:0;bottom:0;padding:8px 10px calc(10px + env(safe-area-inset-bottom));z-index:3;display:flex;flex-direction:column;gap:8px}
.bfl .l-say{display:flex;gap:8px}.bfl .l-say input{flex:1;min-width:0;border:0;border-radius:999px;padding:12px 16px;font:inherit;font-size:15px;background:rgba(255,255,255,.18);color:#fff;outline:0}
.bfl .l-say input::placeholder{color:rgba(255,255,255,.75)}
.bfl .l-b{border:0;border-radius:999px;padding:11px 16px;font:inherit;font-weight:800;font-size:14px;cursor:pointer;background:rgba(255,255,255,.18);color:#fff;white-space:nowrap}
.bfl .l-b.l-main{background:linear-gradient(135deg,#e5384f,#f06a2b)}.bfl .l-b:disabled{opacity:.5}
.bfl .l-pin{display:flex;gap:10px;align-items:center;background:rgba(255,255,255,.96);color:#171a2e;border-radius:16px;padding:8px;animation:bflin .35s ease both}
.bfl .l-pin img,.bfl .l-pin .l-ph{width:50px;height:50px;border-radius:12px;object-fit:cover;background:#eef0fb;display:grid;place-items:center;font-weight:800;flex:none}
.bfl .l-pin .l-g{flex:1;min-width:0}.bfl .l-pin .l-g b{display:block;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.bfl .l-pin .l-g small{color:#e5384f;font-weight:800}
.bfl .l-pin .l-b{background:#eef0fb;color:#4f5bd5;padding:9px 12px}.bfl .l-pin .l-b.l-main{background:linear-gradient(135deg,#e5384f,#f06a2b);color:#fff}
.bfl [hidden]{display:none!important}
.bfl .l-hz{position:absolute;right:18px;bottom:calc(200px + env(safe-area-inset-bottom));width:40px;height:300px;pointer-events:none;z-index:2}
.bfl .l-hz i{position:absolute;bottom:0;left:8px;font-style:normal;font-size:26px;animation:bflh 1.6s ease-out forwards}
@keyframes bflh{0%{transform:translate(0,0) scale(.6);opacity:1}100%{transform:translate(var(--dx),-260px) scale(1.2);opacity:0}}
.bfl .l-snd{position:absolute;left:50%;top:44%;transform:translate(-50%,-50%);z-index:3;border:0;border-radius:999px;background:rgba(0,0,0,.55);color:#fff;font:inherit;font-weight:800;padding:12px 18px;cursor:pointer}
.bfl .l-msg{position:absolute;left:50%;top:42%;transform:translate(-50%,-50%);z-index:3;text-align:center;width:min(86vw,380px)}
.bfl .l-msg b{display:block;font-size:20px;margin-bottom:6px}.bfl .l-msg p{opacity:.85;margin:0 0 14px}
.bfl .l-sheet{position:absolute;left:0;right:0;bottom:0;z-index:6;background:rgba(20,21,42,.96);border-radius:22px 22px 0 0;padding:16px 14px calc(16px + env(safe-area-inset-bottom));max-height:72%;overflow:auto;animation:bflin .3s ease both}
.bfl .l-sheet h3{margin:0 0 8px;font-size:17px}.bfl .l-sheet label{display:block;font-size:13px;opacity:.85;margin:10px 0 4px}
.bfl .l-sheet input,.bfl .l-sheet select{width:100%;box-sizing:border-box;border:1px solid rgba(255,255,255,.2);border-radius:12px;padding:11px 12px;font:inherit;background:rgba(255,255,255,.08);color:#fff}
.bfl .l-sheet select option{color:#000}.bfl .l-sheet .l-ck{display:flex;gap:8px;align-items:flex-start;font-size:13.5px;opacity:1}.bfl .l-sheet .l-ck input{width:auto;margin-top:2px}
.bfl .l-sheet .l-row{display:flex;gap:8px;margin-top:14px}.bfl .l-sheet .l-row .l-b{flex:1}
.bfl .l-opt{display:block;width:100%;text-align:left;border:0;border-radius:14px;background:rgba(255,255,255,.1);color:#fff;font:inherit;font-weight:700;padding:12px 14px;margin:6px 0;cursor:pointer}
.bfl .l-opt.l-on{outline:2px solid #f06a2b}
.bfl .l-stats{display:flex;gap:8px;flex-wrap:wrap}
.bfl .l-ctl{display:flex;gap:8px;justify-content:center;flex-wrap:wrap}
.bfl-toast{position:fixed;left:50%;top:calc(70px + env(safe-area-inset-top));transform:translateX(-50%);z-index:99;background:rgba(20,21,42,.95);color:#fff;padding:10px 16px;border-radius:14px;font-size:14px;max-width:88vw;text-align:center}
`;document.head.appendChild(s)}
function shell(){css();const el=document.createElement('div');el.className='bfl';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');document.body.appendChild(el);document.documentElement.style.overflow='hidden';return el}
function unshell(el){if(el&&el.parentNode)el.remove();if(!document.querySelector('.bfl'))document.documentElement.style.overflow=''}
function hearts(el,n){const z=el.querySelector('.l-hz');if(!z)return;for(let i=0;i<Math.min(n,6);i++){const h=document.createElement('i');h.textContent=['❤️','🧡','💖','😍'][Math.floor(Math.random()*4)];h.style.setProperty('--dx',(Math.random()*60-30)+'px');h.style.animationDelay=(i*.12)+'s';z.appendChild(h);setTimeout(()=>h.remove(),2000)}}
function addC(el,list,me){const box=el.querySelector('.l-cm');if(!box||!list||!list.length)return;for(const c of list){const p=document.createElement('p');if(c.o)p.className=c.g?'l-o l-gf':'l-o';if(c.g&&el.querySelector('.l-hz'))hearts(el,4);p.setAttribute('data-notr','');p.setAttribute('translate','no');p.innerHTML=`<b>${esc(c.n)}${c.o?' ★':''}</b>${esc(c.x)}`;box.appendChild(p)}while(box.children.length>30)box.firstChild.remove()}

/* =================== celui qui filme =================== */
/* o.call(action, données) → promesse (Pro : code de la boutique ; Marché : session du créateur)
   o.items : articles à montrer (boutique) [{id,name,price (texte),img}] · o.maxVid : durée maximale d'une vidéo publiée (replay) · o.onReplay(blob, durée, image) */
async function studio(o){if(o.L)TR=o.L;
  if(!(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia&&window.RTCPeerConnection&&HTMLCanvasElement.prototype.captureStream))return toast(T('Le direct n’est pas possible sur ce navigateur. Essayez Chrome ou Safari à jour.'));
  const el=shell(),S={face:'user',on:false,t0:0,since:0,id:'',pc:null,cam:null,mic:null,raf:0,beat:0,rec:null,ch:[],keep:true,muted:false,n:0,h:0,pin:null,poster:''};
  const cv=document.createElement('canvas');cv.width=720;cv.height=1280;cv.className='l-pv';const x=cv.getContext('2d'),vd=document.createElement('video');vd.muted=true;vd.playsInline=true;vd.setAttribute('playsinline','');
  el.innerHTML=`<div class="l-gr"></div><div class="l-top"><span class="l-pill" id="bfl-st">${esc(T('Aperçu'))}</span><span class="l-pill" id="bfl-tm" hidden>0:00</span><span class="l-pill" id="bfl-n" hidden>👁 0</span><span class="l-pill" id="bfl-h" hidden>❤️ 0</span><span style="flex:1"></span><button type="button" class="l-x" data-k="flip" aria-label="${esc(T('Changer de caméra'))}">🔄</button><button type="button" class="l-x" data-k="close" aria-label="${esc(T('Fermer'))}">✕</button></div>
   <div class="l-cm"></div><div class="l-bot"></div>`;el.prepend(cv);
  const bot=el.querySelector('.l-bot'),$=s=>el.querySelector(s);
  async function camOn(){if(S.cam)S.cam.getTracks().forEach(t=>t.stop());S.cam=await navigator.mediaDevices.getUserMedia({video:{facingMode:S.face,width:{ideal:1280},height:{ideal:720}},audio:false});vd.srcObject=S.cam;await vd.play().catch(()=>{})}
  const draw=()=>{const vw=vd.videoWidth,vh=vd.videoHeight;if(vw&&vh){const k=Math.max(720/vw,1280/vh),dw=vw*k,dh=vh*k;x.save();if(S.face==='user'){x.translate(720,0);x.scale(-1,1)}x.drawImage(vd,(720-dw)/2,(1280-dh)/2,dw,dh);x.restore();
      if(S.on&&!S.poster&&Date.now()-S.t0>1500){try{const c=document.createElement('canvas');c.width=360;c.height=640;c.getContext('2d').drawImage(cv,0,0,360,640);S.poster=c.toDataURL('image/jpeg',.72)}catch(e){}}}S.raf=requestAnimationFrame(draw)};
  function stopAll(){cancelAnimationFrame(S.raf);clearInterval(S.beat);clearInterval(S.tick);[S.cam,S.mic].forEach(s=>s&&s.getTracks().forEach(t=>t.stop()));try{S.pc&&S.pc.close()}catch(e){}}
  function close(){stopAll();unshell(el);removeEventListener('beforeunload',warn)}
  const warn=e=>{if(S.on){e.preventDefault();e.returnValue=''}};
  try{S.mic=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});await camOn()}catch(e){close();return toast(T('Autorisez la caméra et le micro pour passer en direct.'))}
  draw();
  /* avant le direct : titre, genre, replay */
  bot.innerHTML=`<div class="l-sheet" style="position:static;border-radius:20px"><h3>🔴 ${esc(T('Passer en direct'))}</h3>
    <label for="bfl-ttl">${esc(T('Titre du live'))}</label><input id="bfl-ttl" maxlength="80" placeholder="${esc(T(o.items&&o.items.length?'Ex. : Arrivage du jour, prix spéciaux':'Ex. : Les nouvelles de Cotonou'))}">
    <label for="bfl-cat">${esc(T('Genre'))}</label><select id="bfl-cat">${(o.items&&o.items.length?[CATS[3],...CATS.slice(0,3)]:CATS).map(([k,n])=>`<option value="${k}">${esc(T(n))}</option>`).join('')}</select>
    <label class="l-ck"><input type="checkbox" id="bfl-keep" ${window.MediaRecorder?'checked':'disabled'}> <span>${esc(T('Garder le replay sur ce téléphone (vous pourrez l’enregistrer ou le publier à la fin)'))}</span></label>
    <p style="font-size:12.5px;opacity:.75;margin:8px 0 0">${esc(T('Restez poli et respectueux. Les spectateurs peuvent signaler un live ; l’équipe peut l’arrêter.'))}${o.max?' '+esc(T('Durée maximale'))+' : '+Math.round(o.max)+' min.':''}</p>
    <div class="l-row"><button type="button" class="l-b" data-k="close">${esc(T('Annuler'))}</button><button type="button" class="l-b l-main" data-k="go">🔴 ${esc(T('Commencer le direct'))}</button></div></div>`;
  function livePanel(){bot.innerHTML=`${S.pin?pinH():''}<div class="l-say"><input id="bfl-say" maxlength="200" placeholder="${esc(T('Répondre aux spectateurs…'))}" enterkeyhint="send"><button type="button" class="l-b" data-k="say">➤</button></div>
    <div class="l-ctl">${o.items&&o.items.length?`<button type="button" class="l-b" data-k="pins">🏷️ ${esc(T('Montrer un article'))}</button>`:''}<button type="button" class="l-b" data-k="mic">${S.muted?'🔇':'🎙️'} ${esc(T(S.muted?'Micro coupé':'Micro'))}</button><button type="button" class="l-b l-main" data-k="end">■ ${esc(T('Terminer'))}</button></div>`}
  const pinH=()=>`<div class="l-pin">${S.pin.img?`<img src="${esc(S.pin.img)}" alt="">`:`<span class="l-ph">${esc(ini(S.pin.name))}</span>`}<div class="l-g"><b>${esc(S.pin.name)}</b><small>${esc(S.pin.price||'')}</small></div><button type="button" class="l-b" data-k="unpin">✕</button></div>`;
  async function go(){const ttl=($('#bfl-ttl').value||'').trim(),cat=$('#bfl-cat').value;S.keep=!!($('#bfl-keep')||{}).checked;const btn=el.querySelector('[data-k=go]');btn.disabled=true;btn.textContent=T('Connexion…');
    try{const j=await o.call('lstart',{ttl,cat});S.id=j.id;S.max=+j.max||3600;
      const out=cv.captureStream(30),tracks=[...out.getVideoTracks(),...S.mic.getAudioTracks()];S.out=new MediaStream(tracks);
      S.pc=new RTCPeerConnection({iceServers:ICE,bundlePolicy:'max-bundle'});tracks.forEach(t=>S.pc.addTransceiver(t,{direction:'sendonly'}));
      await sdpPost(j.whip,S.pc);S.on=true;S.t0=Date.now();addEventListener('beforeunload',warn);
      if(S.keep&&window.MediaRecorder){const mt=['video/mp4;codecs=avc1,mp4a.40.2','video/mp4','video/webm;codecs=vp8,opus','video/webm'].find(m=>{try{return MediaRecorder.isTypeSupported(m)}catch(e){return false}});
        if(mt){try{S.rec=new MediaRecorder(S.out,{mimeType:mt,videoBitsPerSecond:1000000,audioBitsPerSecond:64000});S.mt=mt;S.rec.ondataavailable=e=>{if(e.data&&e.data.size)S.ch.push(e.data)};S.rec.start(2000)}catch(e){S.rec=null}}}
      $('#bfl-st').className='l-pill l-on';$('#bfl-st').innerHTML='<i></i>'+esc(T('EN DIRECT'));['#bfl-tm','#bfl-n','#bfl-h'].forEach(k=>$(k).hidden=false);
      el.insertAdjacentHTML('beforeend','<div class="l-hz"></div>');livePanel();
      S.tick=setInterval(()=>{const e=(Date.now()-S.t0)/1000;$('#bfl-tm').textContent=tm(e);if(S.max&&e>=S.max)end('temps')},1000);
      const beat=async()=>{try{const b=await o.call('lbeat',{id:S.id,since:S.since});if(b.end)return end(b.why||'fin',true);if(b.n!=null){S.n=b.n;$('#bfl-n').textContent='👁 '+kf(b.n)}if(b.h!=null){if(b.h>S.h)hearts(el,b.h-S.h);S.h=b.h;$('#bfl-h').textContent='❤️ '+kf(b.h)}
        if(b.c&&b.c.length){S.since=Math.max(S.since,...b.c.map(c=>+c.i||0));addC(el,b.c)}}catch(e){}};
      S.beat=setInterval(beat,5000);setTimeout(beat,1500);
      S.pc.addEventListener('connectionstatechange',()=>{if(S.on&&['failed'].includes(S.pc.connectionState))toast(T('Connexion instable : vérifiez internet.'))})}
    catch(e){btn.disabled=false;btn.textContent='🔴 '+T('Commencer le direct');
      toast(T(e.code==='live_off'?'Le direct n’est pas ouvert pour votre compte.':e.code==='busy'?'Trop de lives en ce moment : réessayez dans quelques minutes.':e.code==='too_many'?'Trop de lives aujourd’hui : réessayez demain.':e.code==='cf'?'Le service vidéo ne répond pas : réessayez.':'Impossible de démarrer le direct : vérifiez internet et réessayez.'));
      if(S.id){o.call('lend',{id:S.id}).catch(()=>{});S.id=''}try{S.pc&&S.pc.close()}catch(x){}S.pc=null}}
  async function end(why,already){if(!S.on)return;S.on=false;removeEventListener('beforeunload',warn);clearInterval(S.beat);clearInterval(S.tick);const dur=(Date.now()-S.t0)/1000;let sum={};
    if(!already){try{sum=await o.call('lend',{id:S.id})}catch(e){}}
    const blob=await new Promise(ok=>{if(!S.rec||S.rec.state==='inactive')return ok(null);S.rec.onstop=()=>ok(S.ch.length?new Blob(S.ch,{type:S.mt.split(';')[0]}):null);try{S.rec.stop()}catch(e){ok(null)}});
    stopAll();const url=blob?URL.createObjectURL(blob):'',ext=blob&&/webm/.test(blob.type)?'webm':'mp4',canPub=blob&&o.onReplay&&dur<=(+o.maxVid||0)+1;
    el.querySelectorAll('.l-hz,.l-cm').forEach(x=>x.remove());$('#bfl-st').className='l-pill';$('#bfl-st').textContent=T('Terminé');
    bot.innerHTML=`<div class="l-sheet" style="position:static;border-radius:20px"><h3>${esc(T(why==='temps'?'⏱ Durée maximale atteinte : live terminé':why==='signalements'||why==='assistance'?'Live arrêté par l’équipe':'Live terminé'))}</h3>
      <div class="l-stats"><span class="l-pill">⏱ ${tm(dur)}</span><span class="l-pill">👁 ${kf(Math.max(S.n,sum.peak||0))} ${esc(T('au plus'))}</span><span class="l-pill">❤️ ${kf(Math.max(S.h,sum.h||0))}</span></div>
      ${blob?`<p style="font-size:13.5px;opacity:.85">${esc(T('Le replay est sur ce téléphone. Enregistrez-le avant de fermer.'))}${!canPub&&o.onReplay?' '+esc(T('Trop long pour être publié tel quel en vidéo : coupez-le avec l’éditeur du téléphone puis importez-le.')):''}</p>`:''}
      <div class="l-row">${blob?`<a class="l-b" href="${url}" download="live-${new Date().toISOString().slice(0,10)}.${ext}" style="text-align:center;text-decoration:none">💾 ${esc(T('Enregistrer'))}</a>`:''}${canPub?`<button type="button" class="l-b l-main" data-k="pub">🎬 ${esc(T('Publier en vidéo'))}</button>`:''}<button type="button" class="l-b" data-k="close">${esc(T('Fermer'))}</button></div></div>`;
    S.blob=blob;S.dur=dur}
  async function pins(){el.insertAdjacentHTML('beforeend',`<div class="l-sheet" id="bfl-pk"><h3>🏷️ ${esc(T('Quel article montrez-vous ?'))}</h3>${o.items.slice(0,80).map(p=>`<button type="button" class="l-opt${S.pin&&S.pin.id===p.id?' l-on':''}" data-k="pin" data-id="${esc(p.id)}">${esc(p.name)} · ${esc(p.price||'')}</button>`).join('')}<div class="l-row"><button type="button" class="l-b" data-k="pkx">${esc(T('Fermer'))}</button></div></div>`)}
  el.addEventListener('click',async e=>{const b=e.target.closest('[data-k]');if(!b)return;const k=b.dataset.k;
    if(k==='close'){if(S.on){if(!b.dataset.c){b.dataset.c=1;toast(T('Touchez encore pour terminer le direct.'));setTimeout(()=>{delete b.dataset.c},3000);return}await end('fin')}return close()}
    if(k==='flip'){S.face=S.face==='user'?'environment':'user';camOn().catch(()=>toast(T('Impossible de changer de caméra.')));return}
    if(k==='go')return go();if(k==='end'){if(!b.dataset.c){b.dataset.c=1;b.textContent=T('Confirmer ?');setTimeout(()=>{if(b.isConnected){delete b.dataset.c;b.textContent='■ '+T('Terminer')}},3000);return}return end('fin')}
    if(k==='mic'){S.muted=!S.muted;S.mic.getAudioTracks().forEach(t=>t.enabled=!S.muted);return livePanel()}
    if(k==='say'){const i=$('#bfl-say'),t=(i.value||'').trim();if(!t)return;i.value='';try{const r=await o.call('lsay',{id:S.id,txt:t});if(r.c){S.since=Math.max(S.since,+r.c.i||0);addC(el,[r.c])}}catch(x){toast(T(x.code==='mot'?'Message refusé : mot interdit.':'Message non envoyé.'))}return}
    if(k==='pins')return pins();if(k==='pkx'){const p=$('#bfl-pk');if(p)p.remove();return}
    if(k==='pin'||k==='unpin'){const id=k==='pin'?b.dataset.id:'';try{await o.call('lpin',{id:S.id,p:id});S.pin=id?o.items.find(x=>x.id===id)||null:null;livePanel();toast(T(id?'Article montré aux spectateurs.':'Article retiré.'))}catch(x){toast(T('Article indisponible sur le Marché.'))}return}
    if(k==='pub'&&S.blob){const blob=S.blob,d=S.dur,pst=S.poster;close();o.onReplay(blob,d,pst)}});
  el.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.id==='bfl-say'){e.preventDefault();el.querySelector('[data-k=say]').click()}})}

/* =================== celui qui regarde =================== */
/* o.live (de la liste des lives) · o.vapi(action, données, post) · o.d : identifiant du téléphone · o.ses() : session du compte client (ou '')
   o.login() · o.onItem(pin, live) · o.onCart(pin, live) · o.onOwner(live) · o.follow(live) → promesse · o.share(live) */
async function watch(o){if(o.L)TR=o.L;const lv=o.live;if(!lv||!lv.id)return;const el=shell(),S={since:0,h:0,hq:0,pin:lv.pin||null,end:false,pc:null,poll:0,tries:0};
  const own=lv.own||{};
  el.innerHTML=`<video playsinline autoplay muted></video><div class="l-gr"></div><div class="l-top"><span class="l-av">${esc(ini(own.name))}</span><div class="l-who"><b>${own.cr?'🎥 ':''}${esc(own.name||'')}</b><small>${esc(lv.ttl||'')}</small></div><span class="l-pill l-on"><i></i>${esc(T('EN DIRECT'))}</span><span class="l-pill" id="bfl-n">👁 0</span><button type="button" class="l-x" data-k="close" aria-label="${esc(T('Fermer'))}">✕</button></div>
   <button type="button" class="l-snd" data-k="snd" hidden>🔇 ${esc(T('Touchez pour le son'))}</button><div class="l-msg" id="bfl-msg"><p>${esc(T('Connexion au live…'))}</p></div>
   <div class="l-side">${o.gifts&&o.gifts.length&&own.cr?`<button type="button" data-k="gifts"><span>🎁</span>${esc(T('Cadeau'))}</button>`:''}<button type="button" data-k="heart"><span>❤️</span><em id="bfl-h">0</em></button><button type="button" data-k="share"><span>↗</span>${esc(T('Partager'))}</button><button type="button" data-k="fol"><span>🔔</span>${esc(T('Prévenez-moi'))}</button><button type="button" data-k="rep"><span>⚑</span>${esc(T('Signaler'))}</button></div>
   <div class="l-hz"></div><div class="l-cm"></div><div class="l-bot"></div>`;
  const $=s=>el.querySelector(s),video=$('video'),bot=$('.l-bot');
  function botH(){const p=S.pin;bot.innerHTML=`${p?`<div class="l-pin">${p.img?`<img src="${esc(p.img)}" alt="">`:`<span class="l-ph">${esc(ini(p.name))}</span>`}<div class="l-g"><b>${esc(p.name)}</b><small>${esc(o.price?o.price(p):String(p.price))}</small></div><button type="button" class="l-b" data-k="item">${esc(T('Voir'))}</button>${p.avail>0?`<button type="button" class="l-b l-main" data-k="cart">🛍️ ${esc(T('Ajouter'))}</button>`:''}</div>`:lv.wa?`<div><button type="button" class="l-b l-main" data-k="wa">💬 ${esc(T('Contacter'))}</button></div>`:''}
    <div class="l-say"><input id="bfl-say" maxlength="200" placeholder="${esc(T(o.ses()?'Écrire un commentaire…':'Connectez-vous pour commenter'))}" enterkeyhint="send" ${o.ses()?'':'readonly data-k="login"'}><button type="button" class="l-b" data-k="${o.ses()?'say':'login'}">➤</button></div>`}
  botH();
  function close(){clearInterval(S.poll);clearInterval(S.hq_t);try{S.pc&&S.pc.close()}catch(e){}unshell(el)}
  function ended(){if(S.end)return;S.end=true;clearInterval(S.poll);try{S.pc&&S.pc.close()}catch(e){}video.removeAttribute('src');video.srcObject=null;$('.l-snd').hidden=true;
    $('#bfl-msg').hidden=false;$('#bfl-msg').innerHTML=`<b>${esc(T('Le live est terminé'))}</b><p>${esc(T('Merci d’avoir regardé !'))}</p><div class="l-ctl">${o.onOwner?`<button type="button" class="l-b l-main" data-k="owner">${esc(T(own.cr?'Voir ses vidéos':'Voir la boutique'))}</button>`:''}<button type="button" class="l-b" data-k="close">${esc(T('Fermer'))}</button></div>`}
  async function play(){if(S.end||!lv.whep)return ended();try{S.pc=new RTCPeerConnection({iceServers:ICE,bundlePolicy:'max-bundle'});S.pc.addTransceiver('video',{direction:'recvonly'});S.pc.addTransceiver('audio',{direction:'recvonly'});
      const ms=new MediaStream();S.pc.ontrack=e=>{ms.addTrack(e.track);if(video.srcObject!==ms)video.srcObject=ms;video.play().catch(()=>{})};
      await sdpPost(lv.whep,S.pc);video.addEventListener('playing',()=>{$('#bfl-msg').hidden=true;if(video.muted)$('.l-snd').hidden=false},{once:true});
      S.pc.addEventListener('connectionstatechange',()=>{if(!S.end&&S.pc&&S.pc.connectionState==='failed'){try{S.pc.close()}catch(e){}S.pc=null;if(++S.tries<6)setTimeout(play,2500)}})}
    catch(e){try{S.pc&&S.pc.close()}catch(x){}S.pc=null;if(++S.tries<8&&!S.end)setTimeout(play,3000);else{$('#bfl-msg').innerHTML=`<p>${esc(T('Le live ne répond pas pour l’instant.'))}</p><button type="button" class="l-b" data-k="retry">${esc(T('Réessayer'))}</button>`}}}
  async function ping(){if(S.end)return;try{const j=await o.vapi('lping',{id:lv.id,d:o.d,since:S.since});if(j.end)return ended();if(j.n!=null)$('#bfl-n').textContent='👁 '+kf(j.n);if(j.h!=null){if(j.h>S.h+S.hq&&S.h)hearts(el,j.h-S.h);S.h=j.h;$('#bfl-h').textContent=kf(S.h+S.hq)}
      if(j.c&&j.c.length){S.since=Math.max(S.since,...j.c.map(c=>+c.i||0));addC(el,j.c)}const np=j.pin||null;if(JSON.stringify(np)!==JSON.stringify(S.pin)){S.pin=np;const v=$('#bfl-say')&&$('#bfl-say').value;botH();if(v)$('#bfl-say').value=v}}catch(e){}}
  S.poll=setInterval(ping,4000);ping();play();
  /* cœurs : affichés tout de suite, envoyés par paquets */
  S.hq_t=setInterval(()=>{if(S.hq>0&&!S.end){const n=Math.min(10,S.hq);S.hq-=n;o.vapi('lheart',{id:lv.id,d:o.d,n},true).then(j=>{if(j.h)S.h=j.h}).catch(()=>{})}},2000);
  el.addEventListener('click',async e=>{const b=e.target.closest('[data-k]');if(!b){if(e.target===video||e.target.classList.contains('l-gr')){S.hq++;hearts(el,1);$('#bfl-h').textContent=kf(S.h+S.hq)}return}const k=b.dataset.k;
    if(k==='close')return close();if(k==='snd'){video.muted=false;video.play().catch(()=>{});b.hidden=true;return}if(k==='retry'){S.tries=0;$('#bfl-msg').innerHTML=`<p>${esc(T('Connexion au live…'))}</p>`;return play()}
    if(k==='heart'){S.hq++;hearts(el,2);$('#bfl-h').textContent=kf(S.h+S.hq);if(navigator.vibrate)navigator.vibrate(10);return}
    if(k==='share')return o.share&&o.share(lv);
    if(k==='fol'){try{await o.follow(lv);toast(T('🔔 C’est noté : vous serez prévenu de ses prochains lives.'))}catch(x){toast(T(x&&x.code==='perm'?'Autorisez les notifications dans les réglages du téléphone.':'Notifications indisponibles sur ce téléphone.'))}return}
    if(k==='rep'){el.insertAdjacentHTML('beforeend',`<div class="l-sheet" id="bfl-rp"><h3>${esc(T('Signaler le live'))}</h3>${REP.map(([w,n])=>`<button type="button" class="l-opt" data-k="repgo" data-w="${w}">${esc(T(n))}</button>`).join('')}<div class="l-row"><button type="button" class="l-b" data-k="rpx">${esc(T('Fermer'))}</button></div></div>`);return}
    if(k==='rpx'||k==='gfx'){const r=$(k==='rpx'?'#bfl-rp':'#bfl-gf');if(r)r.remove();return}
    if(k==='gifts'){el.insertAdjacentHTML('beforeend',`<div class="l-sheet" id="bfl-gf"><h3>🎁 ${esc(T('Envoyer un cadeau à'))} ${esc(own.name)}</h3><p style="font-size:13px;opacity:.8;margin:0 0 6px">${esc(T('Paiement sécurisé avec FedaPay (Mobile Money ou carte). Une partie va au créateur.'))}</p>${o.gifts.map(g=>`<button type="button" class="l-opt" data-k="gift" data-g="${esc(g.k)}"><span style="font-size:22px">${esc(g.e)}</span> ${esc(T(g.n))} · <b>${esc(o.price?o.price({price:g.p,cur:'XOF'}):g.p)}</b></button>`).join('')}<div class="l-row"><button type="button" class="l-b" data-k="gfx">${esc(T('Fermer'))}</button></div></div>`);return}
    if(k==='gift'){b.disabled=true;try{await o.gift(lv,b.dataset.g)}catch(x){b.disabled=false;toast(T('Paiement indisponible pour l’instant.'))}return}
    if(k==='repgo'){const r=$('#bfl-rp');if(r)r.remove();o.vapi('lrep',{id:lv.id,d:o.d,why:b.dataset.w},true).then(()=>toast(T('Merci : le live est signalé à l’équipe.'))).catch(()=>toast(T('Signalement impossible.')));return}
    if(k==='login'){close();return o.login()}
    if(k==='say'){const i=$('#bfl-say'),t=(i.value||'').trim();if(!t)return;i.value='';try{const r=await o.vapi('lsay',{id:lv.id,ses:o.ses(),txt:t},true);if(r.c){S.since=Math.max(S.since,+r.c.i||0);addC(el,[r.c])}}catch(x){toast(T(x.code==='mot'?'Message refusé : restez poli.':x.code==='too_many'?'Doucement : attendez un peu avant d’écrire.':x.code==='session'?'Reconnectez-vous pour commenter.':'Message non envoyé.'))}return}
    if(k==='item'&&S.pin){close();return o.onItem(S.pin,lv)}if(k==='cart'&&S.pin)return o.onCart(S.pin,lv,b);
    if(k==='wa'&&lv.wa){const u='https://wa.me/'+lv.wa+'?text='+encodeURIComponent(T('Bonjour, je regarde votre live sur le Marché Boutique Facile')+(lv.ttl?' : '+lv.ttl:''));if(window.bfSafeWa)window.bfSafeWa(u,(lv.own&&lv.own.vf)||0,lv.own&&lv.own.name);else window.open(u,'_blank','noopener');return}
    if(k==='owner'){close();return o.onOwner(lv)}});
  el.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.id==='bfl-say'){e.preventDefault();const b=el.querySelector('[data-k=say]');if(b)b.click()}if(e.key==='Escape')close()});
  document.addEventListener('visibilitychange',function vis(){if(!el.isConnected)return document.removeEventListener('visibilitychange',vis);if(document.visibilityState==='visible'&&!S.end)ping()})}
window.BFLive={studio,watch};
})();
