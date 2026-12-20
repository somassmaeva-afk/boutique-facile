/* Boutique Facile · vidéo HD légère avant l'envoi (Marché et Pro)
   La vidéo choisie ou filmée est convertie sur le téléphone en MP4 H.264 HD (1080p, 720p sur les petits téléphones),
   avec le « sommaire » au début du fichier : la lecture démarre tout de suite sur le Marché, même avec un réseau moyen.
   Plus rapide que la lecture de la vidéo (encodeur du téléphone, WebCodecs). Si le téléphone ne sait pas le faire,
   on garde l'ancienne méthode. Bibliothèque : mediabunny.js (MPL-2.0), chargée seulement ici.
   © 2026 MESMIN — Tous droits réservés */
(function(){'use strict';
let P=null;
const lib=()=>P||(P=new Promise((ok,ko)=>{if(window.MBX)return ok(window.MBX);const s=document.createElement('script');s.src='/mediabunny.js?v=1';s.async=true;
  s.onload=()=>window.MBX?ok(window.MBX):ko(new Error('lib'));s.onerror=()=>{P=null;ko(new Error('lib'))};document.head.appendChild(s)}));
const can=()=>typeof window.VideoEncoder==='function'&&typeof window.VideoDecoder==='function'&&typeof window.AudioEncoder==='function';
const small=()=>(navigator.deviceMemory&&navigator.deviceMemory<=2)||(navigator.hardwareConcurrency&&navigator.hardwareConcurrency<=4);
/* débit visé selon la taille : net en HD sans être lourd */
const rate=(w,h)=>{const p=w*h;return p>=1700000?4500000:p>=850000?2500000:1500000};
/* o : a, b (début et fin gardés, en secondes), onP(0 à 1), max (grand côté visé) → Blob MP4 */
async function hd(file,o={}){if(!can())throw Object.assign(new Error('nocodec'),{code:'nocodec'});const M=await lib();
  const input=new M.Input({source:new M.BlobSource(file),formats:M.ALL_FORMATS});
  const vt=await input.getPrimaryVideoTrack();if(!vt)throw Object.assign(new Error('novideo'),{code:'read'});
  const W=await vt.getDisplayWidth(),H=await vt.getDisplayHeight(),side=o.max||(small()?1280:1920),k=Math.min(1,side/Math.max(W,H,1));
  const w=Math.max(2,Math.round(W*k/2)*2),h=Math.max(2,Math.round(H*k/2)*2),bitrate=rate(w,h);
  if(!(await M.canEncodeVideo('avc',{width:w,height:h,bitrate})))throw Object.assign(new Error('noavc'),{code:'nocodec'});
  const output=new M.Output({format:new M.Mp4OutputFormat({fastStart:'in-memory'}),target:new M.BufferTarget()});
  const a=Math.max(0,+o.a||0),b=+o.b||0;
  const conv=await M.Conversion.init({input,output,tracks:'primary',
    video:{codec:'avc',bitrate,width:w,height:h,fit:'contain',frameRate:30,keyFrameInterval:2,forceTranscode:true},
    audio:t=>t.codec==='aac'?{}:{codec:'aac',bitrate:128000},
    ...(a||b?{trim:{start:a,...(b>a?{end:b}:{})}}:{})});
  if(!conv.isValid||conv.discardedTracks.some(d=>d.track&&d.track.type==='audio'&&d.reason!=='max_track_count_reached'))throw Object.assign(new Error('invalid'),{code:'nocodec'});/* le son ne doit jamais disparaître : sinon, l'ancienne méthode */
  if(o.onP)conv.onProgress=p=>{try{o.onP(Math.max(0,Math.min(1,p)))}catch(e){}};
  await conv.execute();const buf=output.target.buffer;if(!buf||buf.byteLength<1000)throw Object.assign(new Error('empty'),{code:'nocodec'});
  return new Blob([buf],{type:'video/mp4'})}
window.BFHD={can,hd,lib};
})();
