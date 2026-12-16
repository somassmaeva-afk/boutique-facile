/* Boutique Facile · vidéos (Marché et Pro) : montage léger, lecture du montage, musiques libres de droits, statistiques détaillées
   - montage : filtre, textes posés sur la vidéo, sous-titres, musique ; gardé comme réglages et appliqué pendant la lecture,
     sans réencoder la vidéo sur le téléphone (rapide, rien de plus à envoyer, marche sur les téléphones modestes) ;
   - musiques : composées par l'application elle-même, note par note (Web Audio). Aucune musique protégée, aucun fichier à télécharger ;
   - statistiques : vues par jour, abonnés gagnés, provenance des vues, temps regardé, vidéos regardées jusqu'au bout.
   Aucune bibliothèque extérieure. © 2026 MESMIN — Tous droits réservés */
(function(){
'use strict';
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const tm=s=>{s=Math.max(0,+s||0);const m=Math.floor(s/60),x=Math.floor(s%60);return m+':'+String(x).padStart(2,'0')};
const kf=n=>n>=1e6?(Math.round(n/1e5)/10+'M').replace('.',','):n>=1e3?(Math.round(n/100)/10+'k').replace('.',','):String(Math.round(n||0));
let T=x=>x;

/* ---------- filtres ---------- */
const FILTERS=[['','Aucun',''],['chaud','Chaud','sepia(.28) saturate(1.35) hue-rotate(-8deg)'],['froid','Froid','saturate(1.05) hue-rotate(14deg) brightness(1.04)'],['nb','Noir et blanc','grayscale(1) contrast(1.12)'],
  ['vif','Vif','saturate(1.65) contrast(1.1)'],['doux','Doux','brightness(1.08) contrast(.9) saturate(.92)'],['retro','Rétro','sepia(.6) contrast(1.06) saturate(.85)']];
const fcss=k=>(FILTERS.find(f=>f[0]===k)||FILTERS[0])[2];

/* ---------- musiques libres de droits, composées ici (Web Audio) ----------
   chaque style : tempo, suite d'accords (notes MIDI), batterie sur 16 pas (k grosse caisse, s caisse claire, c claquement, h charleston, r rimshot), basse, arpège */
const MUSIC=[['','Aucune'],['afro','🥁 Afro'],['calme','🌙 Calme'],['joyeux','☀️ Joyeux'],['energie','⚡ Énergie'],['romance','💕 Romance']];
const ST={
  afro:{bpm:104,ch:[[57,60,64],[53,57,60],[48,52,55],[55,59,62]],dr:{k:'x..x..x...x.x...',s:'....x.......x...',h:'x.xxx.xxx.xxx.xx',r:'..x..x....x..x..'},bass:'x..x..x.x..x.x..',arp:'',pad:.05},
  calme:{bpm:76,ch:[[48,52,55,59],[45,48,52,55],[41,45,48,52],[43,47,50,53]],dr:{k:'x...............',h:'',s:'',r:''},bass:'x.......x.......',arp:'x...x...x...x...',pad:.07},
  joyeux:{bpm:120,ch:[[60,64,67],[55,59,62],[57,60,64],[53,57,60]],dr:{k:'x...x...x...x...',c:'....x.......x...',h:'..x...x...x...x.'},bass:'x...x.x.x...x.x.',arp:'x.x.x.x.x.x.x.x.',pad:.035},
  energie:{bpm:128,ch:[[52,55,59],[48,52,55],[55,59,62],[50,54,57]],dr:{k:'x...x...x...x...',c:'....x.......x...',h:'..x...x...x...x.'},bass:'..x...x...x...x.',arp:'x.xx.xx.x.xx.xx.',pad:.03,saw:1},
  romance:{bpm:68,ch:[[53,57,60,64],[55,59,62,65],[52,55,59,62],[57,60,64,67]],dr:{r:'....x.......x...'},bass:'x.......x...x...',arp:'x..x..x.x..x..x.',pad:.06}};
let AC=null;const ac=()=>{if(!AC){const C=window.AudioContext||window.webkitAudioContext;if(!C)return null;AC=new C()}if(AC.state==='suspended')AC.resume().catch(()=>{});return AC};
const hz=n=>440*Math.pow(2,(n-69)/12);
let NOISE=null;function noise(c){if(NOISE)return NOISE;const b=c.createBuffer(1,c.sampleRate*.5,c.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;return NOISE=b}
function music(k){const S=ST[k];if(!S)return null;let c=null,out=null,timer=0,step=0,next=0,on=false,vol=.7;
  const env=(g,t,a,d,v)=>{g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(v,t+a);g.gain.exponentialRampToValueAtTime(0.0001,t+a+d)};
  const osc=(type,f,t,a,d,v,fl)=>{const o=c.createOscillator(),g=c.createGain();o.type=type;o.frequency.setValueAtTime(f,t);let n=o;if(fl){const F=c.createBiquadFilter();F.type='lowpass';F.frequency.value=fl;o.connect(F);n=F}n.connect(g);g.connect(out);env(g,t,a,d,v);o.start(t);o.stop(t+a+d+.05)};
  const drum=(w,t)=>{if(w==='k'){const o=c.createOscillator(),g=c.createGain();o.frequency.setValueAtTime(140,t);o.frequency.exponentialRampToValueAtTime(42,t+.18);o.connect(g);g.connect(out);env(g,t,.005,.3,.9);o.start(t);o.stop(t+.35);return}
    const n=c.createBufferSource(),F=c.createBiquadFilter(),g=c.createGain();n.buffer=noise(c);F.type=w==='h'?'highpass':'bandpass';F.frequency.value=w==='h'?7000:w==='r'?2500:w==='c'?1400:1800;n.connect(F);F.connect(g);g.connect(out);
    env(g,t,.002,w==='h'?.045:w==='r'?.05:.16,w==='h'?.18:w==='r'?.3:.45);n.start(t);n.stop(t+.25)};
  function tick(){const sp=60/S.bpm/4;while(next<c.currentTime+.15){const t=next,i=step%16,bar=Math.floor(step/16)%S.ch.length,ch=S.ch[bar];
      for(const w in S.dr)if((S.dr[w]||'')[i]==='x')drum(w,t);
      if(S.bass[i]==='x')osc(S.saw?'sawtooth':'triangle',hz(ch[0]-12),t,.01,sp*(S.saw?1.6:3),S.saw?.22:.4,S.saw?600:900);
      if(S.arp&&S.arp[i]==='x'){const n=ch[(step>>1)%ch.length]+12;osc('triangle',hz(n),t,.005,sp*2.2,.13,3000)}
      if(i===0)for(const n of ch)osc('sine',hz(n),t,.3,sp*15,S.pad,0);
      next+=sp;step++}}
  return{start(){c=ac();if(!c||on)return;out=c.createGain();out.gain.value=vol;out.connect(c.destination);on=true;next=c.currentTime+.05;tick();timer=setInterval(tick,40)},
    stop(){on=false;clearInterval(timer);if(out){const o=out;try{o.gain.setTargetAtTime(0,c.currentTime,.05);setTimeout(()=>o.disconnect(),400)}catch(e){}}out=null},
    vol(v){vol=Math.max(0,Math.min(1,v));if(out)out.gain.value=vol},get on(){return on}}}

/* ---------- lecture d'une vidéo montée : filtre, textes, sous-titres, musique ----------
   el : conteneur de la vidéo (position:relative) · muted() : le son est-il coupé ? */
function attach(el,vd,fx,muted){if(!fx||!vd||!el)return()=>{};css();if(getComputedStyle(el).position==='static')el.style.position='relative';vd.style.filter=fcss(fx.f);let lay=el.querySelector('.bfv-lay');if(!lay){lay=document.createElement('div');lay.className='bfv-lay';vd.after(lay)}
  const M=fx.mu?music(fx.mu.k):null,mv=fx.mu?fx.mu.vm/100:0;
  const paint=()=>{const t=vd.currentTime;let h='';for(const z of fx.tx||[])if(!(z.b>z.a)||(t>=z.a&&t<=z.b))h+=`<span class="bfv-tx p${z.p} s${z.st||''}">${esc(z.x)}</span>`;
    const sb=(fx.sb||[]).find(z=>t>=z.a&&t<=z.b);if(sb)h+=`<span class="bfv-sb">${esc(sb.x)}</span>`;if(lay._h!==h){lay._h=h;lay.innerHTML=h}};
  const snd=()=>{if(!M)return;if(!vd.paused&&!muted()){M.start();M.vol(mv)}else M.stop();vd.volume=Math.max(0,Math.min(1,fx.mu.vo/100))};
  const on=[['timeupdate',paint],['seeked',paint],['play',snd],['pause',snd],['volumechange',snd],['emptied',()=>M&&M.stop()]];on.forEach(([e,f])=>vd.addEventListener(e,f));paint();snd();
  const iv=setInterval(()=>{if(!vd.isConnected){off();return}if(M)snd()},700);
  function off(){clearInterval(iv);on.forEach(([e,f])=>vd.removeEventListener(e,f));if(M)M.stop()}return off}

/* ---------- montage : réglages modifiés sur la vidéo en aperçu ---------- */
function editor(host,o){css();const vd=o.video,D=()=>isFinite(vd.duration)?vd.duration:(o.dur||60);let fx=JSON.parse(JSON.stringify(o.fx||{}));fx.tx=fx.tx||[];fx.sb=fx.sb||[];
  let off=()=>{},prev=null;const rel=()=>{off();off=attach(vd.parentNode,vd,clean(),()=>vd.muted)};
  const P=[['h','En haut'],['m','Au milieu'],['b','En bas']],S=[['','Simple'],['b','Bandeau'],['n','Néon']];
  function draw(){const d=D();host.innerHTML=`<div class="bfv-ed">
    <b class="bfv-h">🎨 ${esc(T('Filtre'))}</b><div class="bfv-chips">${FILTERS.map(([k,n])=>`<button type="button" class="${(fx.f||'')===k?'on':''}" data-bfv="f" data-k="${k}">${esc(T(n))}</button>`).join('')}</div>
    <b class="bfv-h">🔤 ${esc(T('Texte sur la vidéo'))}</b>${fx.tx.map((z,i)=>`<div class="bfv-row"><input data-bfv="tx" data-i="${i}" maxlength="80" value="${esc(z.x)}" placeholder="${esc(T('Votre texte'))}">
      <select data-bfv="txp" data-i="${i}">${P.map(([k,n])=>`<option value="${k}" ${z.p===k?'selected':''}>${esc(T(n))}</option>`).join('')}</select><select data-bfv="txs" data-i="${i}">${S.map(([k,n])=>`<option value="${k}" ${(z.st||'')===k?'selected':''}>${esc(T(n))}</option>`).join('')}</select>
      <small>${esc(T(z.b>z.a?'De':'Toute la vidéo'))}${z.b>z.a?' '+tm(z.a)+' '+esc(T('à'))+' '+tm(z.b):''}</small><button type="button" class="bfv-sm" data-bfv="txt" data-i="${i}">⏱ ${esc(T(z.b>z.a?'Toute la vidéo':'De maintenant, 3 s'))}</button><button type="button" class="bfv-sm bfv-del" data-bfv="txd" data-i="${i}" aria-label="${esc(T('Retirer'))}">✕</button></div>`).join('')}
    ${fx.tx.length<5?`<button type="button" class="bfv-add" data-bfv="txa">＋ ${esc(T('Ajouter un texte'))}</button>`:''}
    <b class="bfv-h">💬 ${esc(T('Sous-titres'))}</b><small class="bfv-m">${esc(T('Mettez la vidéo au bon moment, puis touchez « Ajouter » et écrivez ce qui est dit. Chaque ligne reste 3 secondes (modifiable).'))}</small>
    ${fx.sb.map((z,i)=>`<div class="bfv-row"><button type="button" class="bfv-sm" data-bfv="sbg" data-i="${i}">▶ ${tm(z.a)}</button><input data-bfv="sb" data-i="${i}" maxlength="120" value="${esc(z.x)}" placeholder="${esc(T('Ce qui est dit'))}">
      <select data-bfv="sbl" data-i="${i}">${[2,3,4,5,6,8,10].map(n=>`<option value="${n}" ${Math.round(z.b-z.a)===n?'selected':''}>${n} s</option>`).join('')}</select><button type="button" class="bfv-sm bfv-del" data-bfv="sbd" data-i="${i}" aria-label="${esc(T('Retirer'))}">✕</button></div>`).join('')}
    <button type="button" class="bfv-add" data-bfv="sba">＋ ${esc(T('Ajouter un sous-titre à'))} <span class="bfv-now">${tm(vd.currentTime)}</span></button>
    <b class="bfv-h">🎵 ${esc(T('Musique libre de droits'))}</b><small class="bfv-m">${esc(T('Créées par Boutique Facile : vous pouvez les utiliser sans risque. Les musiques d’artistes connus sont interdites.'))}</small>
    <div class="bfv-chips">${MUSIC.map(([k,n])=>`<button type="button" class="${((fx.mu&&fx.mu.k)||'')===k?'on':''}" data-bfv="mu" data-k="${k}">${esc(T(n))}</button>`).join('')}</div>
    ${fx.mu?`<div class="bfv-row"><label>${esc(T('Musique'))}<input type="range" min="0" max="100" value="${fx.mu.vm}" data-bfv="mvm"></label><label>${esc(T('Son de la vidéo'))}<input type="range" min="0" max="100" value="${fx.mu.vo}" data-bfv="mvo"></label></div><button type="button" class="bfv-sm" data-bfv="mpl">${prev&&prev.on?'⏹ '+esc(T('Arrêter l’écoute')):'▶ '+esc(T('Écouter'))}</button>`:''}
    <small class="bfv-m">${d?'':''}</small></div>`}
  function clean(){const o2={};if(fx.f)o2.f=fx.f;const tx=fx.tx.filter(z=>String(z.x).trim());if(tx.length)o2.tx=tx;const sb=fx.sb.filter(z=>String(z.x).trim());if(sb.length)o2.sb=sb;if(fx.mu&&fx.mu.k)o2.mu=fx.mu;return Object.keys(o2).length?o2:null}
  const stopPrev=()=>{if(prev){prev.stop();prev=null}};
  host.addEventListener('click',e=>{const b=e.target.closest('[data-bfv]');if(!b||b.tagName==='INPUT'||b.tagName==='SELECT')return;e.preventDefault();e.stopPropagation();const w=b.dataset.bfv,i=+b.dataset.i||0,t=Math.round(vd.currentTime*10)/10;
    if(w==='f')fx.f=b.dataset.k;else if(w==='txa')fx.tx.push({x:'',p:'m',st:'b',a:0,b:0});else if(w==='txd')fx.tx.splice(i,1);
    else if(w==='txt'){const z=fx.tx[i];if(z.b>z.a){z.a=0;z.b=0}else{z.a=t;z.b=Math.min(D(),t+3)}}
    else if(w==='sba'){fx.sb.push({x:'',a:t,b:Math.min(D()||t+3,t+3)});fx.sb.sort((p,q)=>p.a-q.a)}else if(w==='sbd')fx.sb.splice(i,1);else if(w==='sbg'){try{vd.currentTime=fx.sb[i].a}catch(x){}return}
    else if(w==='mu'){stopPrev();const k=b.dataset.k;fx.mu=k?{k,vm:fx.mu?fx.mu.vm:70,vo:fx.mu?fx.mu.vo:20}:null;if(k){prev=music(k);prev.start();prev.vol(.7);setTimeout(()=>{if(prev&&prev.on&&vd.paused){}},0)}}
    else if(w==='mpl'){if(prev&&prev.on)stopPrev();else{stopPrev();prev=music(fx.mu.k);prev.start();prev.vol(fx.mu.vm/100)}}
    draw();rel();const f=w==='txa'?host.querySelector(`[data-bfv="tx"][data-i="${fx.tx.length-1}"]`):w==='sba'?host.querySelectorAll('[data-bfv="sb"]'):null;if(f){(f.length?f[[...f].findIndex(x=>!x.value)]||f[f.length-1]:f).focus()}});
  host.addEventListener('input',e=>{const b=e.target.closest('[data-bfv]');if(!b)return;const w=b.dataset.bfv,i=+b.dataset.i||0;
    if(w==='tx')fx.tx[i].x=b.value;else if(w==='sb')fx.sb[i].x=b.value;else if(w==='mvm'){fx.mu.vm=+b.value;if(prev)prev.vol(fx.mu.vm/100)}else if(w==='mvo')fx.mu.vo=+b.value;rel()});
  host.addEventListener('change',e=>{const b=e.target.closest('[data-bfv]');if(!b)return;const w=b.dataset.bfv,i=+b.dataset.i||0;
    if(w==='txp')fx.tx[i].p=b.value;else if(w==='txs')fx.tx[i].st=b.value;else if(w==='sbl')fx.sb[i].b=Math.round((fx.sb[i].a+ +b.value)*10)/10;rel()});
  const nowT=()=>{const n=host.querySelector('.bfv-now');if(n)n.textContent=tm(vd.currentTime)};vd.addEventListener('timeupdate',nowT);vd.addEventListener('play',stopPrev);
  draw();rel();
  return{get:clean,stop(){stopPrev();off()}}}

/* ---------- statistiques détaillées ---------- */
const SRCN={pour:'Fil « Pour vous »',abo:'Abonnements',tend:'Tendances',rech:'Recherche',chaine:'Page de la chaîne',accueil:'Accueil du Marché',lien:'Lien partagé',live:'Live',autre:'Autre'};
function bars(vals,labels,unit){const n=vals.length,W=320,H=110,mx=Math.max(1,...vals),bw=W/n;
  return`<svg class="bfv-ch" viewBox="0 0 ${W} ${H+18}" role="img" aria-label="${esc(T(unit))}">${[.5,1].map(f=>`<line x1="0" x2="${W}" y1="${H-H*f}" y2="${H-H*f}" class="bfv-gr"/>`).join('')}<line x1="0" x2="${W}" y1="${H}" y2="${H}" class="bfv-ax"/>
   ${vals.map((v,i)=>{const h=v?Math.max(2,v/mx*(H-8)):0;return`<g><rect x="${i*bw}" y="0" width="${bw}" height="${H}" fill="transparent"><title>${esc(labels[i])} : ${v} ${esc(T(unit))}</title></rect>${h?`<path d="M${i*bw+1} ${H}V${H-h+3}q0-3 3-3h${Math.max(0,bw-8)}q3 0 3 3V${H}z" class="bfv-bar"><title>${esc(labels[i])} : ${v} ${esc(T(unit))}</title></path>`:''}</g>`}).join('')}
   <text x="0" y="${H+14}" class="bfv-tl">${esc(labels[0])}</text><text x="${W}" y="${H+14}" text-anchor="end" class="bfv-tl">${esc(labels[n-1])}</text><text x="2" y="10" class="bfv-tl">max ${kf(mx)}</text></svg>`}
function stats(S,o={}){css();const dl=S.days.map(d=>new Date(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6)+'T12:00').toLocaleDateString(o.loc||'fr-FR',{day:'numeric',month:'short'})),t=S.tot,sum=a=>a.reduce((x,y)=>x+y,0);
  const v7=sum(S.dv.slice(-7)),v7b=sum(S.dv.slice(-14,-7)),ev=v7b?Math.round((v7-v7b)/v7b*100):0,src=Object.entries(S.src||{}).sort((a,b)=>b[1]-a[1]),ts=sum(src.map(x=>x[1]))||1,sd=sum(S.sd);
  const K=[['👁',kf(t.v),'vues'],['⏱',t.ws>=3600?(Math.round(t.ws/360)/10+' h').replace('.',','):Math.round(t.ws/60)+' min','regardées en tout'],['🎯',S.avg+' %','de chaque vidéo regardée, en moyenne'],['👥',kf(S.subs),'abonnés'],['❤️',kf(t.l),'j’aime'],['💬',kf(t.m),'commentaires'],['↗',kf(t.s),'partages']];
  if(t.c||t.o)K.push(['🛒',kf(t.c),'ajouts au panier'],['📦',kf(t.o),'commandes']);
  return`<div class="bfv-st"><div class="bfv-k">${K.map(([i,n,l])=>`<div><b>${i} ${esc(n)}</b><small>${esc(T(l))}</small></div>`).join('')}</div>
   <h3>${esc(T('Vues par jour'))} <small>· ${esc(T('28 derniers jours'))}</small></h3><p class="bfv-m">${v7} ${esc(T('vues ces 7 derniers jours'))}${v7b?` · ${ev>=0?'▲ +':'▼ '}${ev} % ${esc(T('par rapport à la semaine d’avant'))}`:''}</p>${bars(S.dv,dl,'vues')}
   <h3>${esc(T('Abonnés gagnés'))} <small>· ${sd>=0?'+':''}${sd} ${esc(T('en 28 jours'))}</small></h3>${bars(S.sd.map(x=>Math.max(0,x)),dl,'abonnés')}
   <h3>${esc(T('D’où viennent les vues'))}</h3>${src.length?`<div class="bfv-src">${src.map(([k,n])=>`<div><span>${esc(T(SRCN[k]||k))}</span><i style="--w:${Math.round(n/ts*100)}%"></i><b>${Math.round(n/ts*100)} %</b></div>`).join('')}</div>`:`<p class="bfv-m">${esc(T('Pas encore de vues mesurées.'))}</p>`}
   <h3>${esc(T('Vidéo par vidéo'))}</h3><div class="bfv-tb"><table><thead><tr><th>${esc(T('Vidéo'))}</th><th>👁</th><th title="${esc(T('Regardée jusqu’au bout'))}">🏁</th><th title="${esc(T('Temps moyen regardé'))}">⏱</th><th>❤️</th><th>💬</th><th>↗</th>${t.c||t.o?'<th>🛒</th><th>📦</th>':''}</tr></thead><tbody>
   ${S.list.map(x=>`<tr><td>${x.poster?`<img src="${esc(x.poster)}" alt="" loading="lazy">`:''}<span>${esc(x.ttl||T('Sans titre'))}<small>${esc(new Date(x.t).toLocaleDateString(o.loc||'fr-FR',{day:'numeric',month:'short'}))} · ${tm(x.dur)}</small></span></td><td>${kf(x.v)}</td><td>${x.fin} %</td><td>${tm(x.sec)}</td><td>${kf(x.l)}</td><td>${kf(x.m)}</td><td>${kf(x.s)}</td>${t.c||t.o?`<td>${kf(x.c)}</td><td>${kf(x.o)}</td>`:''}</tr>`).join('')}</tbody></table></div>
   <p class="bfv-m">${esc(T('🏁 regardée jusqu’au bout · ⏱ temps moyen regardé. Une vue compte une fois par téléphone toutes les 6 heures. L’âge des spectateurs n’est pas demandé : Boutique Facile ne le collecte pas.'))}</p></div>`}

let CSSD=false;function css(){if(CSSD)return;CSSD=true;const s=document.createElement('style');s.textContent=`
.bfv-lay{position:absolute;inset:0;pointer-events:none;z-index:2}
.bfv-tx{position:absolute;left:6%;right:6%;text-align:center;font-weight:800;font-size:clamp(18px,5.2vw,30px);line-height:1.2;color:#fff;text-shadow:0 2px 6px rgba(0,0,0,.7);overflow-wrap:anywhere}
.bfv-tx.ph{top:12%}.bfv-tx.pm{top:44%}.bfv-tx.pb{bottom:34%}
.bfv-tx.sb{background:rgba(0,0,0,.55);border-radius:10px;padding:6px 10px;text-shadow:none;left:50%;right:auto;transform:translateX(-50%);max-width:88%}
.bfv-tx.sn{color:#fff;text-shadow:0 0 6px #ff3df2,0 0 14px #ff3df2,0 0 26px #7a5cff}
.bfv-sb{position:absolute;left:50%;transform:translateX(-50%);bottom:30%;max-width:86%;background:rgba(0,0,0,.66);color:#fff;font-weight:700;font-size:16px;line-height:1.3;padding:5px 10px;border-radius:8px;text-align:center}
.bfv-ed{display:flex;flex-direction:column;gap:6px;margin:8px 0}.bfv-h{margin-top:8px}.bfv-m{opacity:.75;font-size:13px}
.bfv-chips{display:flex;gap:6px;overflow-x:auto;padding-bottom:4px}.bfv-chips button{flex:0 0 auto;border:1.5px solid #d5d8ea;background:#fff;color:#1b1d33;border-radius:999px;padding:7px 12px;font:inherit;font-size:14px;cursor:pointer}
.bfv-chips button.on{background:#4f5bd5;border-color:#4f5bd5;color:#fff}
.bfv-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:6px;border:1px solid #e3e5f0;border-radius:12px}.bfv-row input:not([type=range]){flex:1 1 160px;min-width:0}.bfv-row select{flex:0 0 auto;width:auto}.bfv-row label{flex:1 1 140px;font-size:13px}.bfv-row input[type=range]{width:100%}
.bfv-sm{border:1px solid #d5d8ea;background:#f4f5fb;color:#1b1d33;border-radius:10px;padding:6px 10px;font:inherit;font-size:13px;cursor:pointer}.bfv-del{color:#b3261e}
.bfv-add{border:1.5px dashed #9aa1d8;background:transparent;color:#4f5bd5;border-radius:12px;padding:9px;font:inherit;font-weight:700;cursor:pointer}
.bfv-st h3{margin:16px 0 4px;font-size:16px}.bfv-st h3 small{font-weight:400;opacity:.7}
.bfv-k{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px}.bfv-k>div{background:var(--card,#fff);border:1px solid var(--line,#e3e5f0);border-radius:14px;padding:10px}.bfv-k b{display:block;font-size:18px}.bfv-k small{opacity:.7;font-size:12px}
.bfv-ch{width:100%;height:auto;display:block}.bfv-bar{fill:#4f5bd5}.bfv-gr{stroke:currentColor;opacity:.08}.bfv-ax{stroke:currentColor;opacity:.25}.bfv-tl{font-size:9px;fill:currentColor;opacity:.6}
.bfv-ch g:hover .bfv-bar{fill:#2f3aa8}
.bfv-src>div{display:grid;grid-template-columns:minmax(110px,40%) 1fr 44px;gap:8px;align-items:center;font-size:13px;margin:4px 0}.bfv-src i{display:block;height:10px;border-radius:0 4px 4px 0;background:#4f5bd5;width:var(--w);min-width:2px}.bfv-src b{text-align:right}
.bfv-tb{overflow-x:auto}.bfv-tb table{border-collapse:collapse;width:100%;font-size:13px}.bfv-tb th,.bfv-tb td{padding:6px 5px;border-bottom:1px solid var(--line,#eceef5);text-align:right;white-space:nowrap}.bfv-tb th:first-child,.bfv-tb td:first-child{text-align:left;white-space:normal}
.bfv-tb td:first-child{display:flex;gap:8px;align-items:center;min-width:160px}.bfv-tb img{width:30px;height:44px;object-fit:cover;border-radius:6px}.bfv-tb small{display:block;opacity:.65}
@media(prefers-color-scheme:dark){.bfv-chips button{background:#24263d;color:#eef;border-color:#3a3d5c}.bfv-sm{background:#24263d;color:#eef;border-color:#3a3d5c}.bfv-bar,.bfv-src i{fill:#8f99ff;background:#8f99ff}}`;document.head.appendChild(s)}

window.BFV={FILTERS,MUSIC,fcss,music,attach,editor,stats,setL(f){if(typeof f==='function')T=x=>{try{return f(x)}catch(e){return x}}}};
})();
