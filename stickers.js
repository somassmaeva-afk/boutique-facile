/* Boutique Facile · stickers animés et emojis de la messagerie · © 2026 MESMIN — Tous droits réservés
   Chargé seulement quand on en a besoin (messages.js). Dessins originaux : Sako, le sac de la boutique.
   window.BFS = { list:[[id,texte]…], svg(id,texte), emo:[[icône,nom,[emojis]]…] } */
(function(){
'use strict';
const C={v:['#8f7bff','#5b46e8'],r:['#ff86a8','#f0446c'],o:['#ffb35c','#ff7a2f'],g:['#4fe0a0','#0fa86b'],b:['#6cc4ff','#2f7df0'],j:['#ffe07a','#ffb51f'],n:['#6a78c9','#2c3478']};
const D='#2a2350',W='#fff';
/* visage */
const EY={
 n:'<g class="bs-bl"><circle cx="66" cy="92" r="5.6" fill="#2a2350"/><circle cx="94" cy="92" r="5.6" fill="#2a2350"/><circle cx="68" cy="90" r="1.9" fill="#fff"/><circle cx="96" cy="90" r="1.9" fill="#fff"/></g>',
 h:'<path d="M59 94q7-9 14 0M87 94q7-9 14 0" class="l"/>',
 z:'<path d="M59 91q7 7 14 0M87 91q7 7 14 0" class="l"/>',
 s:'<g class="bs-bt"><path d="M66 82l3 6.500 7 .8-5.200 4.700 1.500 7-6.300-3.600-6.300 3.600 1.500-7-5.200-4.700 7-.8zM94 82l3 6.500 7 .8-5.200 4.700 1.500 7-6.300-3.600-6.300 3.600 1.500-7-5.200-4.700 7-.8z" fill="#ffd23f" stroke="#fff" stroke-width="1.500"/></g>',
 c:'<g class="bs-bt"><path d="M66 101c-12-8-10-17-4.500-17 2.500 0 4 1.700 4.500 3.200.5-1.500 2-3.200 4.500-3.200 5.500 0 7.500 9-4.500 17zM94 101c-12-8-10-17-4.500-17 2.500 0 4 1.700 4.500 3.200.5-1.500 2-3.200 4.500-3.200 5.500 0 7.500 9-4.500 17z" fill="#ff2f5e"/></g>',
 t:'<path d="M59 88l12 4.500M101 88l-12 4.500" class="l"/><circle cx="67" cy="95" r="4.600" fill="#2a2350"/><circle cx="93" cy="95" r="4.600" fill="#2a2350"/>',
 o:'<circle cx="66" cy="91" r="8" fill="#fff"/><circle cx="94" cy="91" r="8" fill="#fff"/><circle cx="66" cy="91" r="4.200" fill="#2a2350"/><circle cx="94" cy="91" r="4.200" fill="#2a2350"/>',
 w:'<circle cx="66" cy="92" r="5.600" fill="#2a2350"/><circle cx="68" cy="90" r="1.900" fill="#fff"/><path d="M87 93q7-8 14 0" class="l"/>'};
const MO={
 s:'<path d="M72 103q8 8 16 0" class="l"/>',
 b:'<path d="M68 102h24c0 10-5.500 15-12 15s-12-5-12-15z" fill="#2a2350"/><path d="M73 112q7-5 14 0-3 5-7 5t-7-5z" fill="#ff6f8f"/>',
 o:'<ellipse cx="80" cy="108" rx="5.500" ry="7" fill="#2a2350"/>',
 d:'<path d="M72 110q8-8 16 0" class="l"/>',
 f:'<path d="M73 107h14" class="l"/>',
 k:'<path d="M74 106q6 5 13-2" class="l"/>'};
/* bras : g gauche, d droit */
const AR={
 g0:'<path d="M42 106q-12 6-11 17" class="m"/>',d0:'<path d="M118 106q12 6 11 17" class="m"/>',
 gu:'<path d="M42 102q-14-6-14-23" class="m"/>',du:'<g class="bs-wa"><path d="M118 102q15-7 16-25" class="m"/></g>',
 gi:'<path d="M43 108q4 10 18 9" class="m"/>',di:'<path d="M117 108q-4 10-18 9" class="m"/>',
 df:'<path d="M118 104q10 2 17-5" class="m"/>',gf:'<path d="M42 104q-10 2-17-5" class="m"/>'};
const HT=(x,y,s,c,d)=>`<g transform="translate(${x} ${y}) scale(${s})"><path class="bs-fl" style="animation-delay:${d}s" d="M0 6C-9-1-7-8-3-8-1.500-8-.4-7 0-6 .4-7 1.500-8 3-8 7-8 9-1 0 6z" fill="${c}" stroke="#fff" stroke-width="1.500"/></g>`;
const SP=(x,y,s,d,c='#ffd23f')=>`<g transform="translate(${x} ${y}) scale(${s})"><path class="bs-tw" style="animation-delay:${d}s" d="M0-9L2.200-2.200 9 0 2.200 2.200 0 9-2.200 2.200-9 0-2.200-2.200z" fill="${c}"/></g>`;
const CF=[[30,34,'#ff5f8f'],[48,20,'#ffd23f'],[76,14,'#4fe0a0'],[104,20,'#6cc4ff'],[126,32,'#ff8a3d'],[22,58,'#8f7bff'],[138,60,'#ff5f8f']].map(([x,y,c],i)=>`<rect class="bs-cf" style="animation-delay:${i*.13}s" x="${x}" y="${y}" width="7" height="10" rx="2" fill="${c}"/>`).join('');
/* le sac : anse, corps, pli, joues */
const bag=(c,o)=>`<g class="bs-b ${o.a||''}">${o.bk||''}<path d="M61 66V54a19 19 0 0 1 38 0v12" fill="none" stroke="#fff" stroke-width="13" stroke-linecap="round"/><path d="M61 66V54a19 19 0 0 1 38 0v12" fill="none" stroke="${C[c][1]}" stroke-width="6.500" stroke-linecap="round"/>
<path d="M44 62h72q4 0 4.600 4l6.200 60q.6 9-8.400 9H41.600q-9 0-8.400-9l6.200-60q.6-4 4.600-4z" fill="url(#G)" stroke="#fff" stroke-width="5"/><path d="M44 65h72l1 9H43z" fill="#fff" opacity=".28"/><path d="M47 80q-4 24-5 44" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none" opacity=".25"/>
<circle cx="56" cy="104" r="6" fill="#ff5f8f" opacity=".5"/><circle cx="104" cy="104" r="6" fill="#ff5f8f" opacity=".5"/>${EY[o.e||'n']}${MO[o.m||'s']}${o.x||''}${AR['g'+(o.g||'0')]}${AR['d'+(o.d||'0')]}${o.h||''}</g>`;
/* objets */
const COIN=(x,y,d)=>`<g class="bs-jp" style="animation-delay:${d}s"><circle cx="${x}" cy="${y}" r="11" fill="#ffc42e" stroke="#fff" stroke-width="3"/><circle cx="${x}" cy="${y}" r="6.500" fill="none" stroke="#d98a00" stroke-width="2"/><path d="M${x} ${y-3.500}v7" stroke="#d98a00" stroke-width="2.400" stroke-linecap="round"/></g>`;
const BOX='<g><path d="M55 108h50v30H55z" fill="#e3a35c" stroke="#fff" stroke-width="4" stroke-linejoin="round"/><path d="M74 108h12v30H74z" fill="#c67f35"/><path d="M55 108h50v7H55z" fill="#f0bb7c"/></g>';
const WHEEL=x=>`<g><circle cx="${x}" cy="132" r="13" fill="#2a2350" stroke="#fff" stroke-width="3"/><g class="bs-ro"><circle cx="${x}" cy="132" r="6" fill="#c9cdf0"/><path d="M${x-6} 132h12M${x} 126v12" stroke="#2a2350" stroke-width="2"/></g></g>`;
const S={
 bjr:['Bonjour !','v',{e:'h',m:'b',d:'u',a:'bs-bob'}],
 mrc:['Merci !','r',{e:'h',m:'s',g:'i',d:'i',a:'bs-bob',f:HT(28,52,1.5,'#ff5f8f',0)+HT(134,48,1.8,'#f0446c',.5)+HT(122,22,1.1,'#ff9db8',.9)}],
 oui:['D’accord !','g',{e:'w',m:'k',a:'bs-bob',d:'f',h:'<g class="bs-pop"><path d="M131 101v-14q0-2 2-3l7-14q6 0 6 6l-2 8h8q5 1 4 6l-3 13q-1 4-5 4h-11q-6 0-6-6z" fill="#ffd7a8" stroke="#fff" stroke-width="3.500" stroke-linejoin="round"/></g>'}],
 non:['Non merci','n',{e:'z',m:'f',g:'i',d:'i',a:'bs-no',f:'<g class="bs-pop"><circle cx="128" cy="42" r="15" fill="#ff3b5c" stroke="#fff" stroke-width="4"/><path d="M122 36l12 12M134 36l-12 12" stroke="#fff" stroke-width="4" stroke-linecap="round"/></g>'}],
 rou:['En route !','o',{raw:1,e:'n',m:'b'}],
 pre:['C’est prêt !','j',{e:'s',m:'b',g:'u',d:'u',a:'bs-jmp',f:SP(24,36,1.5,0,'#ff8a3d')+SP(136,30,1.2,.4,'#ff5f8f')+SP(80,20,1,.8,'#8f7bff')}],
 liv:['Bien reçu !','b',{e:'h',m:'s',g:'i',d:'i',a:'bs-bob',h:BOX,f:SP(132,44,1.2,.2)+SP(28,56,1,.7)}],
 pay:['C’est payé !','g',{e:'h',m:'b',g:'u',d:'u',a:'bs-bob',f:COIN(34,40,0)+COIN(80,20,.25)+COIN(126,38,.5)}],
 att:['Un instant…','b',{e:'n',m:'f',d:'f',a:'bs-bob',f:'<circle cx="129" cy="44" r="19" fill="#fff" stroke="#2f7df0" stroke-width="5"/><path d="M129 44V33" stroke="#2a2350" stroke-width="3.500" stroke-linecap="round"/><path class="bs-hr" d="M129 44h8" stroke="#f0446c" stroke-width="3.500" stroke-linecap="round" style="transform-origin:129px 44px"/>'}],
 pro:['Promo !','r',{e:'s',m:'b',g:'u',a:'bs-jmp',f:'<g class="bs-pop"><path d="M128 18l6 6 8-2 2 8 8 3-3 8 5 7-7 5 1 9-9 1-3 8-8-3-8 3-3-8-9-1 1-9-7-5 5-7-3-8 8-3 2-8 8 2z" fill="#ffd23f" stroke="#fff" stroke-width="3" stroke-linejoin="round"/><path d="M136 34l-16 18" stroke="#c21f3e" stroke-width="4" stroke-linecap="round"/><circle cx="121" cy="37" r="3.600" fill="none" stroke="#c21f3e" stroke-width="3"/><circle cx="135" cy="49" r="3.600" fill="none" stroke="#c21f3e" stroke-width="3"/></g>'}],
 com:['C’est combien ?','v',{e:'o',m:'o',d:'f',a:'bs-bob',f:'<g class="bs-pop"><path d="M112 40q0-14 15-14t15 13q0 8-9 12-5 2-5 8" fill="none" stroke="#fff" stroke-width="13" stroke-linecap="round"/><path d="M112 40q0-14 15-14t15 13q0 8-9 12-5 2-5 8" fill="none" stroke="#ff8a3d" stroke-width="7" stroke-linecap="round"/><circle cx="128" cy="71" r="5" fill="#ff8a3d" stroke="#fff" stroke-width="3"/></g>'}],
 pos:['Où êtes-vous ?','g',{e:'o',m:'s',d:'f',a:'bs-bob',f:'<g class="bs-jp"><path d="M130 70q-19-20-19-33a19 19 0 0 1 38 0q0 13-19 33z" fill="#ff3b5c" stroke="#fff" stroke-width="4"/><circle cx="130" cy="37" r="7" fill="#fff"/></g>'}],
 app:['Appelez-moi','b',{e:'w',m:'b',d:'f',a:'bs-bob',f:'<g class="bs-sh"><rect x="117" y="42" width="28" height="48" rx="7" fill="#2a2350" stroke="#fff" stroke-width="4"/><rect x="122" y="49" width="18" height="30" rx="2" fill="#4fe0a0"/><circle cx="131" cy="84.500" r="2" fill="#fff"/></g><path class="bs-tw" d="M108 38q-6 8-5 18M154 38q6 8 5 18" stroke="#2f7df0" stroke-width="4" stroke-linecap="round" fill="none"/>'}],
 bra:['Bravo !','v',{e:'s',m:'b',g:'u',d:'u',a:'bs-jmp',f:CF}],
 cou:['Courage !','o',{e:'t',m:'k',a:'bs-bob',h:'<path d="M118 104q22 4 20-14M42 104q-22 4-20-14" class="m"/><g class="bs-pop"><circle cx="131" cy="93" r="7" fill="#ffd7a8" stroke="#fff" stroke-width="3"/><circle cx="29" cy="93" r="7" fill="#ffd7a8" stroke="#fff" stroke-width="3"/></g>',f:SP(24,48,1.2,0,'#ff7a2f')+SP(136,48,1.2,.5,'#ff7a2f'),bk:'',x:'<path d="M43 76h74v9H42z" fill="#f0446c"/><path d="M42 80l-14 8M42 80l-12-3" stroke="#f0446c" stroke-width="5" stroke-linecap="round"/>'}],
 mdr:['Haha !','j',{e:'h',m:'b',g:'i',d:'i',a:'bs-lol',f:'<path class="bs-dr" d="M44 88q-8 10-1 14 7-1 1-14z" fill="#5cc3ff" stroke="#fff" stroke-width="2"/><path class="bs-dr" style="animation-delay:.3s" d="M116 88q8 10 1 14-7-1-1-14z" fill="#5cc3ff" stroke="#fff" stroke-width="2"/>'}],
 jad:['J’adore','r',{e:'c',m:'b',g:'i',d:'i',a:'bs-bob',f:HT(30,40,1.6,'#f0446c',0)+HT(80,18,1.3,'#ff86a8',.4)+HT(130,40,1.7,'#f0446c',.8)}],
 wow:['Waouh !','o',{e:'o',m:'o',g:'u',d:'u',a:'bs-jmp',f:SP(26,40,1.4,0)+SP(134,34,1.6,.3)+SP(80,18,1,.6,'#ff5f8f')}],
 dsl:['Désolé…','n',{e:'z',m:'d',g:'i',d:'i',a:'bs-no',f:'<path class="bs-dr" d="M62 98q-6 9 0 12 6-3 0-12z" fill="#8fd6ff"/>'}],
 jou:['Bonne journée','j',{e:'h',m:'s',d:'u',a:'bs-bob',f:'<g transform="translate(32 38)"><g class="bs-ro"><path d="M0-23V23M-23 0H23M-16-16L16 16M16-16L-16 16" stroke="#ff9d1f" stroke-width="5" stroke-linecap="round"/></g><circle r="13" fill="#ffd23f" stroke="#fff" stroke-width="3"/></g>'}],
 nui:['Bonne nuit','n',{e:'z',m:'s',a:'bs-bob',f:'<path d="M132 22a20 20 0 1 0 14 30 17 17 0 0 1-14-30z" fill="#ffd23f" stroke="#fff" stroke-width="3"/><g fill="#6a78c9" stroke="#fff" stroke-width="1" font-weight="900" font-family="system-ui,sans-serif"><text class="bs-fl" x="28" y="54" font-size="20">Z</text><text class="bs-fl" style="animation-delay:.5s" x="44" y="36" font-size="15">z</text></g>'}],
 ann:['Joyeux anniversaire','r',{e:'h',m:'b',g:'i',d:'i',a:'bs-bob',f:CF,h:'<g><rect x="76" y="93" width="8" height="15" rx="2" fill="#6cc4ff"/><path class="bs-bt" d="M80 80q6 7 0 12-6-5 0-12z" fill="#ff9d1f"/><path d="M54 120q0-12 12-12h28q12 0 12 12v18H54z" fill="#fff3e0" stroke="#fff" stroke-width="3"/><path d="M54 120q6 8 13 0 6 8 13 0 6 8 13 0 7 8 13 0v-2q-2-10-12-10H66q-12 0-12 12z" fill="#ff86a8"/></g>'}],
 fet:['Joyeuses fêtes','g',{e:'h',m:'b',g:'u',d:'u',a:'bs-jmp',f:CF,h:'<g transform="rotate(-8 80 52)"><path d="M52 62q6-38 40-40 16 2 20 18" fill="none"/><path d="M50 60q8-40 52-36-8 14 8 36z" fill="#e8304f" stroke="#fff" stroke-width="3"/><rect x="44" y="54" width="72" height="13" rx="6.500" fill="#fff"/><circle cx="104" cy="25" r="8" fill="#fff"/></g>'}],
 gou:['Bon appétit !','o',{e:'h',m:'b',g:'i',d:'i',a:'bs-bob',f:'<g stroke="#b9bfe6" stroke-width="4" stroke-linecap="round" fill="none"><path class="bs-fl" d="M66 40q-6-7 0-13t0-12"/><path class="bs-fl" style="animation-delay:.4s" d="M92 40q-6-7 0-13t0-12"/></g>',h:'<g><path d="M50 114h60q-2 24-30 24t-30-24z" fill="#2f7df0" stroke="#fff" stroke-width="4"/><path d="M52 114q6-13 16-9 6-9 16-3 9-5 14 3 9 0 10 9z" fill="#fff6d8" stroke="#fff" stroke-width="2"/><circle cx="70" cy="109" r="3.500" fill="#f0446c"/><circle cx="88" cy="108" r="3.500" fill="#4fbf6b"/></g>'}]
};
const moto=c=>`<g class="bs-b bs-mo"><path class="bs-sp" d="M4 92h22M0 108h16M8 122h18" stroke="#b9bfe6" stroke-width="5" stroke-linecap="round"/><g transform="translate(20 -4) scale(.74)">${bag(c,{e:'n',m:'b',d:'f',a:''})}<path d="M40 84q0-34 40-34t40 34z" transform="translate(0 -14)" fill="#2f7df0" stroke="#fff" stroke-width="5"/><path d="M60 68h58" stroke="#fff" stroke-width="4" opacity=".6"/></g><rect x="18" y="80" width="30" height="26" rx="5" fill="#e3a35c" stroke="#fff" stroke-width="3.500"/><path d="M30 80h6v26h-6z" fill="#c67f35"/><path d="M24 128q4-22 24-22h40l12-14 6-22h12" fill="none" stroke="#fff" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/><path d="M24 128q4-22 24-22h40l12-14 6-22h12" fill="none" stroke="#f0446c" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/><path d="M106 84l18 44" stroke="#2a2350" stroke-width="6" stroke-linecap="round"/><circle cx="117" cy="80" r="6" fill="#ffd23f" stroke="#fff" stroke-width="2.500"/>${WHEEL(34)}${WHEEL(126)}</g>`;
let n=0;
const X=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
/* un sticker : dessin et texte (traduit par l'appelant) ; les couleurs ont un nom unique, sinon deux stickers se mélangent */
function svg(id,txt){const s=Object.prototype.hasOwnProperty.call(S,id)?S[id]:null;if(!s)return'';const[t0,c,o]=s,t=txt||t0,g='bsg'+(++n),z=Math.min(23,Math.round(262/Math.max(7,t.length)));
  return`<svg class="bs" viewBox="0 0 160 176" role="img" aria-label="${X(t)}"><defs><linearGradient id="${g}" x1="0" y1="0" x2=".5" y2="1"><stop offset="0" stop-color="${C[c][0]}"/><stop offset="1" stop-color="${C[c][1]}"/></linearGradient></defs><ellipse cx="80" cy="146" rx="46" ry="5" fill="#1b1846" opacity=".12"/>${(o.raw?moto(c):bag(c,o)+(o.f||'')).replaceAll('url(#G)','url(#'+g+')')}<text x="80" y="168" text-anchor="middle" font-size="${z}" font-weight="900" font-family="system-ui,-apple-system,Roboto,sans-serif" fill="${c==='j'?'#c87800':C[c][1]}" stroke="#fff" stroke-width="6" stroke-linejoin="round" paint-order="stroke">${X(t)}</text></svg>`}
/* animations : trois passages puis repos (pas de batterie gaspillée) ; toucher le sticker pour le rejouer */
const st=document.createElement('style');st.textContent=`.bs{display:block;width:100%;height:auto;overflow:visible}.bs .l{fill:none;stroke:${D};stroke-width:4.500;stroke-linecap:round;stroke-linejoin:round}.bs .m{fill:none;stroke:${D};stroke-width:6;stroke-linecap:round}
.bs [class*=bs-]{transform-box:fill-box;transform-origin:50% 50%;animation-duration:1.4s;animation-iteration-count:3;animation-timing-function:ease-in-out}.bs .bs-b{transform-origin:50% 100%}
.bs-bob{animation-name:bsbob}.bs-jmp{animation-name:bsjmp}.bs-no{animation-name:bsno}.bs-lol{animation-name:bslol}.bs-mo{animation-name:bsmo}.bs-bl{animation-name:bsbl}.bs-bt{animation-name:bsbt}.bs-tw{animation-name:bstw}.bs-pop{animation-name:bspop}.bs-jp{animation-name:bsjp}.bs-fl{animation-name:bsfl}.bs-cf{animation-name:bscf}.bs-dr{animation-name:bsdr}.bs-sh{animation-name:bssh}.bs-sp{animation-name:bssp}
.bs .bs-wa{animation-name:bswa;transform-origin:0 100%;animation-duration:.7s;animation-iteration-count:6}.bs .bs-ro{animation-name:bsro;animation-timing-function:linear}.bs .bs-hr{animation-name:bsro;transform-box:view-box;animation-timing-function:linear}
.bs-still .bs [class*=bs-]{animation:none}
@keyframes bsbob{25%{transform:translateY(-4px) rotate(-3deg)}75%{transform:translateY(-4px) rotate(3deg)}}@keyframes bsjmp{0%,100%{transform:scale(1.04,.96)}45%{transform:translateY(-13px) scale(.97,1.04)}}@keyframes bsno{20%,60%{transform:rotate(-5deg)}40%,80%{transform:rotate(5deg)}}@keyframes bslol{10%,30%,50%,70%,90%{transform:rotate(-4deg) translateY(-2px)}20%,40%,60%,80%{transform:rotate(4deg)}}@keyframes bsmo{20%,60%{transform:translate(3px,-2px) rotate(-1.5deg)}40%,80%{transform:translate(-2px,0)}}
@keyframes bsbl{0%,44%,52%,100%{transform:none}48%{transform:scaleY(.1)}}@keyframes bsbt{50%{transform:scale(1.18)}}@keyframes bstw{50%{transform:scale(.3) rotate(60deg);opacity:.3}}@keyframes bspop{0%,100%{transform:none}30%{transform:scale(1.18) rotate(-6deg)}60%{transform:scale(.95) rotate(4deg)}}@keyframes bsjp{50%{transform:translateY(-10px)}}@keyframes bsfl{0%{transform:translateY(8px);opacity:0}40%{opacity:1}100%{transform:translateY(-6px);opacity:1}}@keyframes bscf{0%{transform:translateY(-16px) rotate(0);opacity:0}30%{opacity:1}100%{transform:translateY(12px) rotate(220deg);opacity:1}}@keyframes bsdr{0%{transform:scale(.2)}100%{transform:translateY(6px)}}@keyframes bssh{10%,30%,50%{transform:rotate(-11deg)}20%,40%,60%{transform:rotate(11deg)}70%,100%{transform:none}}@keyframes bssp{50%{transform:translateX(-12px);opacity:.3}}@keyframes bswa{50%{transform:rotate(20deg)}}@keyframes bsro{to{transform:rotate(360deg)}}
@media(prefers-reduced-motion:reduce){.bs [class*=bs-]{animation:none!important}}`;document.head.appendChild(st);
const E=s=>s.split(' ');
const emo=[
['😀','Visages',E('😀 😃 😄 😁 😆 😅 😂 🤣 🙂 😉 😊 😇 🥰 😍 🤩 😘 😗 😚 😋 😛 😜 🤪 😝 🤗 🤭 🤫 🤔 🤐 😐 😑 😶 😏 😒 🙄 😬 😌 😔 😪 😴 😷 🤒 🤕 🤢 🤧 🥵 🥶 🥴 😵 🤯 🤠 🥳 😎 🤓 🧐 😕 😟 🙁 😮 😯 😲 😳 🥺 😦 😨 😰 😢 😭 😱 😣 😞 😓 😩 😫 🥱 😤 😡 😠')],
['👍','Gestes',E('👍 👎 👌 ✌️ 🤞 🤟 🤙 👈 👉 👆 👇 ☝️ ✋ 🤚 🖐️ 👋 👏 🙌 👐 🤲 🤝 🙏 ✍️ 💪 👀 🧠 👶 👦 👧 👨 👩 👴 👵 🙋 🙆 🙅 🤷 🤦 🙇 💃 🕺 🚶 🏃 👨‍👩‍👧 👑 💍 👗 👠 👜 🎒 👓')],
['❤️','Cœurs',E('❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 💯 💥 💫 ⭐ 🌟 ✨ 🔥 💧 💤 🎉 🎊 🎁 🎈 🎂 🏆 🥇 🎵 🎶 ⚽ 🏀 🎮')],
['🛍️','Commerce',E('🛍️ 🛒 📦 🏪 🏬 💰 💵 💳 🧾 🏷️ 💎 📱 💻 🖥️ 🖨️ 📷 🎧 🔌 🔋 💡 📺 ⌚ 👕 👖 👟 🧴 💄 🪑 🛏️ 🔑 🔧 🔨 📞 ☎️ 📍 🗺️ 🛵 🚲 🚗 🚕 🚌 🚚 ✈️ 🚢 ⏰ ⌛ 📅 📌 📎 ✏️ 📄 📊 📈 📉 ✅ ❌ ❓ ❗ ⚠️ 🚫 🔒 🔔')],
['🍲','Cuisine',E('🍲 🍛 🍚 🍜 🍝 🍗 🍖 🐟 🍤 🥩 🥚 🍳 🥖 🍞 🥐 🧀 🌽 🍅 🥕 🧅 🥔 🍠 🌶️ 🥜 🥥 🍌 🍍 🥭 🍊 🍋 🍉 🍇 🍓 🍎 🥑 🍔 🍟 🍕 🌭 🥪 🥗 🍿 🍰 🍩 🍪 🍫 🍬 🍦 ☕ 🍵 🥤 🧃 💧 🍽️')],
['🌍','Nature',E('🌍 ☀️ 🌤️ ⛅ 🌧️ ⛈️ 🌈 🌙 🌴 🌳 🌱 🌿 🍀 🌸 🌹 🌻 🌺 🐶 🐱 🐐 🐑 🐄 🐓 🐔 🐣 🐟 🐘 🦁 🐒 🦋 🐝 🐢 🏠 🏡 🏫 🏥 🕌 ⛪ 🏖️ 🌊')],
['🇧🇯','Drapeaux',E('🇧🇯 🇹🇬 🇨🇮 🇸🇳 🇧🇫 🇲🇱 🇳🇪 🇬🇳 🇬🇼 🇳🇬 🇬🇭 🇨🇲 🇬🇦 🇨🇬 🇨🇩 🇹🇩 🇨🇫 🇬🇶 🇲🇦 🇩🇿 🇹🇳 🇪🇬 🇲🇷 🇲🇬 🇷🇼 🇰🇪 🇪🇹 🇿🇦 🇦🇴 🇨🇻 🇫🇷 🇧🇪 🇨🇭 🇨🇦 🇺🇸 🇬🇧 🇩🇪 🇮🇹 🇪🇸 🇵🇹 🇧🇷 🇨🇳 🇮🇳 🇱🇧 🇹🇷 🇦🇪 🇸🇦')]];
window.BFS={list:Object.keys(S).map(k=>[k,S[k][0]]),svg,emo};
})();
