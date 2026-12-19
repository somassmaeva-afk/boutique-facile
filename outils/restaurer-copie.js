/* Boutique Facile · remettre toute la base à partir d'une copie de secours de nuit (fichier .bfbk) · © 2026 MESMIN — Tous droits réservés
   À n'utiliser qu'en cas de perte de la base Upstash. Pour une seule boutique, utiliser « Restaurer les données » dans l'espace super administrateur.
   1. Télécharger la copie : espace super administrateur › Sauvegardes › Télécharger.
   2. Mettre dans l'environnement les mêmes réglages que sur Vercel :
        KV_REST_API_URL, KV_REST_API_TOKEN  (base où écrire, la nouvelle si l'ancienne est perdue)
        BACKUP_KEY  (ou, s'il n'existe pas, BLOB_READ_WRITE_TOKEN : la clé de chiffrement en est tirée)
   3. node outils/restaurer-copie.js copie.bfbk            → affiche le contenu, n'écrit rien
      node outils/restaurer-copie.js copie.bfbk --ecrire   → écrit toutes les clés dans la base */
const fs=require('fs'),zlib=require('zlib'),crypto=require('crypto');
const [file,flag]=process.argv.slice(2);if(!file){console.log('Usage : node outils/restaurer-copie.js copie.bfbk [--ecrire]');process.exit(1)}
const key=crypto.createHash('sha256').update('bf-backup:'+(process.env.BACKUP_KEY||process.env.BLOB_READ_WRITE_TOKEN||'')).digest();
const buf=fs.readFileSync(file);if(buf.slice(0,5).toString()!=='BFBK1')throw new Error('Ce fichier n’est pas une copie Boutique Facile.');
const d=crypto.createDecipheriv('aes-256-gcm',key,buf.slice(5,17));d.setAuthTag(buf.slice(17,33));
let raw;try{raw=Buffer.concat([d.update(buf.slice(33)),d.final()])}catch(e){console.error('Clé de chiffrement incorrecte (BACKUP_KEY ou BLOB_READ_WRITE_TOKEN).');process.exit(1)}
const B=JSON.parse(zlib.gunzipSync(raw));
const shops=B.keys['bf:shops']?B.keys['bf:shops'].v.length/2:0;
console.log('Copie du',new Date(B.at).toLocaleString('fr-FR'),'·',B.n,'clés ·',shops,'boutique(s)');
if(flag!=='--ecrire'){console.log('Rien n’a été écrit. Ajoutez --ecrire pour remettre ces données dans la base.');process.exit(0)}
const URL_=(process.env.KV_REST_API_URL||'').replace(/\/$/,''),TOK=process.env.KV_REST_API_TOKEN||'';if(!URL_||!TOK){console.error('KV_REST_API_URL et KV_REST_API_TOKEN manquent.');process.exit(1)}
const pipe=async c=>{const r=await fetch(URL_+'/pipeline',{method:'POST',headers:{Authorization:'Bearer '+TOK,'Content-Type':'application/json'},body:JSON.stringify(c)});if(!r.ok)throw new Error('kv '+r.status);return r.json()};
(async()=>{let n=0;const now=Date.now();for(const[k,o]of Object.entries(B.keys)){if(o.e&&o.e<=now)continue;const c=[['DEL',k]],v=o.v;
    if(o.t==='string')c.push(['SET',k,v]);else if(o.t==='hash'&&v.length)c.push(['HSET',k,...v]);else if(o.t==='list'&&v.length)c.push(['RPUSH',k,...v]);
    else if(o.t==='set'&&v.length)c.push(['SADD',k,...v]);else if(o.t==='zset'&&v.length){const a=[];for(let i=0;i<v.length;i+=2)a.push(v[i+1],v[i]);c.push(['ZADD',k,...a])}
    if(o.e)c.push(['PEXPIREAT',k,String(o.e)]);await pipe(c);n++}
  console.log(n,'clés remises dans la base.')})().catch(e=>{console.error(e.message);process.exit(1)});
