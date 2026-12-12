/* Boutique Facile · annuaire des marchés physiques, pays par pays · © 2026 MESMIN — Tous droits réservés
   Premiers marchés : grands marchés connus (sources publiques : OpenStreetMap, mairies). Les positions sont approximatives :
   le super administrateur peut les corriger. Les commerçants proposent les marchés qui manquent ; le super administrateur les valide.
   Chaque ligne : [identifiant, pays, ville, nom, latitude, longitude, rayon en mètres] */
const SEED=[
  /* Bénin */
  ['bj-dantokpa','Bénin','Cotonou','Marché Dantokpa (Tokpa)',6.3685,2.4345,450],
  /* nouveaux marchés modernes (Agence nationale de gestion des marchés) : une partie des commerçants de Dantokpa y est relogée */
  ['bj-tokpa-yoyo','Bénin','Cotonou','Tokpa Yôyô (pôle Mathieu Kérékou, Kouhounou)',6.3835,2.3905,300],
  ['bj-midombo','Bénin','Cotonou','Marché Midombo (Akpakpa)',6.3700,2.4650,200],
  ['bj-missebo','Bénin','Cotonou','Marché Missèbo',6.3605,2.4285,200],
  ['bj-ganhi','Bénin','Cotonou','Marché Ganhi',6.3555,2.4290,200],
  ['bj-st-michel','Bénin','Cotonou','Marché Saint-Michel',6.3634,2.4196,250],
  ['bj-gbegamey','Bénin','Cotonou','Marché Gbégamey',6.3710,2.4010,200],
  ['bj-ste-rita','Bénin','Cotonou','Marché Sainte-Rita',6.3780,2.4100,200],
  ['bj-vedoko','Bénin','Cotonou','Marché Vèdoko',6.3800,2.3930,200],
  ['bj-fifadji','Bénin','Cotonou','Marché Fifadji',6.3880,2.3820,200],
  ['bj-cadjehoun','Bénin','Cotonou','Marché Cadjèhoun',6.3580,2.3870,150],
  ['bj-calavi','Bénin','Abomey-Calavi','Marché de Calavi (Kpota)',6.4485,2.3550,250],
  ['bj-godomey','Bénin','Abomey-Calavi','Marché de Godomey',6.4060,2.3320,250],
  ['bj-cococodji','Bénin','Abomey-Calavi','Marché moderne de Cococodji',6.3930,2.2730,300],
  ['bj-tokpa-daho','Bénin','Abomey-Calavi','Tokpa Daho (marché de gros d’Akassato)',6.5000,2.3650,400],
  ['bj-ouando','Bénin','Porto-Novo','Marché Ouando',6.4950,2.6280,300],
  ['bj-adjina','Bénin','Porto-Novo','Grand marché Adjina',6.4900,2.6120,250],
  ['bj-ouidah','Bénin','Ouidah','Marché central de Ouidah',6.3630,2.0850,200],
  ['bj-pahou','Bénin','Ouidah','Marché régional moderne de Pahou',6.3840,2.1700,300],
  ['bj-come','Bénin','Comè','Marché de Comè',6.4050,1.8820,200],
  ['bj-lokossa','Bénin','Lokossa','Marché de Lokossa',6.6400,1.7180,200],
  ['bj-bohicon','Bénin','Bohicon','Marché de Bohicon',7.1780,2.0660,300],
  ['bj-hounjro','Bénin','Abomey','Marché Hounjro',7.1840,1.9890,200],
  ['bj-dassa','Bénin','Dassa-Zoumè','Marché de Dassa-Zoumè',7.7500,2.1830,200],
  ['bj-glazoue','Bénin','Glazoué','Marché de Glazoué',7.9740,2.2380,250],
  ['bj-arzeke','Bénin','Parakou','Grand marché Arzèkè',9.3440,2.6190,350],
  ['bj-depot','Bénin','Parakou','Marché Dépôt',9.3530,2.6080,250],
  ['bj-djougou','Bénin','Djougou','Grand marché de Djougou',9.7080,1.6650,250],
  ['bj-natitingou','Bénin','Natitingou','Marché de Natitingou',10.3050,1.3790,200],
  ['bj-kandi','Bénin','Kandi','Marché de Kandi',11.1340,2.9380,200],
  ['bj-malanville','Bénin','Malanville','Marché de Malanville',11.8670,3.3850,300],
  /* Togo */
  ['tg-grand-marche','Togo','Lomé','Grand marché de Lomé (Adawlato)',6.1300,1.2230,350],
  ['tg-hedzranawoe','Togo','Lomé','Marché d’Hédzranawoé',6.1550,1.2450,300],
  ['tg-be','Togo','Lomé','Marché de Bè',6.1385,1.2410,250],
  ['tg-akodessewa','Togo','Lomé','Marché d’Akodésséwa',6.1510,1.2610,200],
  ['tg-agoe','Togo','Lomé','Marché d’Agoè-Assiyéyé',6.2330,1.2040,300],
  ['tg-adidogome','Togo','Lomé','Marché d’Adidogomé',6.1720,1.1700,250],
  ['tg-tsevie','Togo','Tsévié','Marché de Tsévié',6.4260,1.2130,200],
  ['tg-aneho','Togo','Aného','Marché d’Aného',6.2280,1.5940,200],
  ['tg-kpalime','Togo','Kpalimé','Marché de Kpalimé',6.9000,0.6300,200],
  ['tg-atakpame','Togo','Atakpamé','Marché d’Atakpamé',7.5300,1.1260,200],
  ['tg-sokode','Togo','Sokodé','Grand marché de Sokodé',8.9850,1.1360,250],
  ['tg-kara','Togo','Kara','Grand marché de Kara',9.5510,1.1870,250],
  ['tg-dapaong','Togo','Dapaong','Marché de Dapaong',10.8620,0.2070,200],
  /* Nigeria */
  ['ng-balogun','Nigeria','Lagos','Balogun Market',6.4530,3.3870,400],
  ['ng-idumota','Nigeria','Lagos','Idumota Market',6.4570,3.3850,300],
  ['ng-oshodi','Nigeria','Lagos','Oshodi Market',6.5550,3.3430,350],
  ['ng-computer-village','Nigeria','Lagos','Computer Village (Ikeja)',6.5950,3.3420,300],
  ['ng-alaba','Nigeria','Lagos','Alaba International Market',6.4650,3.1880,450],
  ['ng-trade-fair','Nigeria','Lagos','Trade Fair Complex',6.4660,3.2470,500],
  ['ng-mile12','Nigeria','Lagos','Mile 12 Market',6.6080,3.3940,350],
  ['ng-tejuosho','Nigeria','Lagos','Tejuosho Market',6.5070,3.3620,250],
  ['ng-wuse','Nigeria','Abuja','Wuse Market',9.0640,7.4720,300],
  ['ng-garki','Nigeria','Abuja','Garki Market',9.0300,7.4850,250],
  ['ng-kurmi','Nigeria','Kano','Kurmi Market',11.9960,8.5130,300],
  ['ng-kantin-kwari','Nigeria','Kano','Kantin Kwari Market',11.9920,8.5280,300],
  ['ng-sabon-gari-kano','Nigeria','Kano','Sabon Gari Market',12.0110,8.5300,300],
  ['ng-onitsha','Nigeria','Onitsha','Onitsha Main Market',6.1520,6.7780,500],
  ['ng-ariaria','Nigeria','Aba','Ariaria International Market',5.1180,7.3410,450],
  ['ng-dugbe','Nigeria','Ibadan','Dugbe Market',7.3880,3.8850,300],
  ['ng-bodija','Nigeria','Ibadan','Bodija Market',7.4330,3.9100,300],
  ['ng-mile-one','Nigeria','Port Harcourt','Mile One Market',4.7920,7.0050,300],
  /* Niger */
  ['ne-grand-marche','Niger','Niamey','Grand marché de Niamey',13.5170,2.1180,350],
  ['ne-petit-marche','Niger','Niamey','Petit marché de Niamey',13.5110,2.1120,200],
  ['ne-katako','Niger','Niamey','Marché Katako',13.5210,2.1020,250],
  ['ne-dosso','Niger','Dosso','Marché de Dosso',13.0490,3.1940,200],
  ['ne-maradi','Niger','Maradi','Grand marché de Maradi',13.5000,7.1000,300],
  ['ne-zinder','Niger','Zinder','Grand marché de Zinder',13.8050,8.9890,300],
  ['ne-tahoua','Niger','Tahoua','Marché de Tahoua',14.8900,5.2600,250],
  ['ne-agadez','Niger','Agadez','Marché d’Agadez',16.9730,7.9900,250],
  /* Burkina Faso */
  ['bf-rood-woko','Burkina Faso','Ouagadougou','Marché Rood Woko',12.3680,-1.5230,300],
  ['bf-sankaryare','Burkina Faso','Ouagadougou','Marché de Sankaryaré',12.3640,-1.5060,250],
  ['bf-bobo','Burkina Faso','Bobo-Dioulasso','Grand marché de Bobo-Dioulasso',11.1780,-4.2920,300],
  ['bf-koudougou','Burkina Faso','Koudougou','Marché de Koudougou',12.2530,-2.3630,250],
  ['bf-ouahigouya','Burkina Faso','Ouahigouya','Marché de Ouahigouya',13.5800,-2.4200,250],
  /* autres pays de l'application : les plus grands marchés, pour commencer */
  ['ci-adjame','Côte d’Ivoire','Abidjan','Marché d’Adjamé',5.3570,-4.0230,450],
  ['ci-treichville','Côte d’Ivoire','Abidjan','Marché de Treichville',5.3000,-4.0060,300],
  ['ci-abobo','Côte d’Ivoire','Abidjan','Grand marché d’Abobo',5.4200,-4.0200,300],
  ['ci-bouake','Côte d’Ivoire','Bouaké','Grand marché de Bouaké',7.6900,-5.0300,350],
  ['sn-sandaga','Sénégal','Dakar','Marché Sandaga',14.6720,-17.4360,250],
  ['sn-kermel','Sénégal','Dakar','Marché Kermel',14.6680,-17.4310,150],
  ['sn-hlm','Sénégal','Dakar','Marché HLM',14.7090,-17.4520,250],
  ['sn-colobane','Sénégal','Dakar','Marché de Colobane',14.6890,-17.4520,250],
  ['ml-grand-marche','Mali','Bamako','Grand marché de Bamako',12.6420,-7.9990,350],
  ['ml-medine','Mali','Bamako','Marché de Médine',12.6510,-8.0060,300],
  ['gh-makola','Ghana','Accra','Makola Market',5.5480,-0.2090,350],
  ['gh-kaneshie','Ghana','Accra','Kaneshie Market',5.5660,-0.2360,250],
  ['gh-kejetia','Ghana','Kumasi','Kejetia Market',6.6970,-1.6250,450],
  ['cm-central-douala','Cameroun','Douala','Marché central de Douala',4.0490,9.7070,300],
  ['cm-mboppi','Cameroun','Douala','Marché Mboppi',4.0570,9.7060,250],
  ['cm-mokolo','Cameroun','Yaoundé','Marché Mokolo',3.8730,11.4980,300]
];
const BASE=SEED.map(([id,c,city,name,lat,lng,r])=>({id,c,city,name,lat,lng,r,src:'base'}));
const s=(x,n)=>String(x==null?'':x).replace(/[\u0000-\u001f]/g,' ').replace(/\s+/g,' ').trim().slice(0,n);
const geo=(la,ln)=>{la=+la;ln=+ln;return isFinite(la)&&isFinite(ln)&&Math.abs(la)<=90&&Math.abs(ln)<=180&&(la||ln)?{lat:Math.round(la*1e4)/1e4,lng:Math.round(ln*1e4)/1e4}:null};
/* liste complète : marchés de départ, corrigés ou masqués par le super administrateur, plus les marchés validés */
async function all(L){const a=await L.kv1('HGETALL','bf:places')||[],X={};for(let i=0;i<a.length;i+=2){try{X[a[i]]=JSON.parse(a[i+1])}catch(e){}}
  const out=[];for(const b of BASE){const o=X[b.id];if(o&&o.x)continue;out.push(o?{...b,...o,id:b.id,src:'base'}:b)}
  for(const[id,o]of Object.entries(X))if(!BASE.some(b=>b.id===id)&&o&&!o.x&&o.name)out.push({...o,id,src:'add'});
  return out}
const pubList=list=>list.map(m=>({id:m.id,c:m.c,city:m.city,name:m.name,lat:m.lat,lng:m.lng,r:m.r||250}));
module.exports={SEED,BASE,all,pubList,s,geo};
