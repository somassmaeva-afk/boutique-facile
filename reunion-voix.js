/* Cauriva Réunion : mise à niveau de la voix avant l'envoi, dans le processeur audio.
   Une voix faible ou loin du micro est montée doucement au niveau d'une voix normale (−20 dB) ; les pauses et le bruit de fond ne sont pas montés ;
   quand c'est l'autre qui parle, on ne monte rien, et ce qui revient de son haut-parleur est baissé : pas d'écho grossi ;
   un limiteur empêche toute saturation. Rien n'est coupé et le retard ajouté est de 3 millièmes de seconde. */
const CIBLE=-20,MAXI=21,MINI=-9,PLAFOND=.89;
registerProcessor('bf-voix',class extends AudioWorkletProcessor{
  constructor(){super();const n=this.n=Math.round(sampleRate*.003);this.r=new Float32Array(n);this.i=0;this.g=1;this.db=0;this.lim=1;this.e=0;this.c=0;this.fond=-60;this.v=0;this.t=0;this.h1=this.x1=0;this.vue=0;this.k=0;this.pic=0;this.autre=0;this.bas=0;
    this.port.onmessage=e=>{if(e.data==='fin')this.fin=1;else if(e.data&&'autre'in e.data)this.autre=e.data.autre;else if(typeof e.data==='number')this.db=Math.max(0,Math.min(MAXI,e.data))}}
  process(I,O){if(this.fin)return false;const a=I[0]&&I[0][0],o=O[0]&&O[0][0];if(!o)return true;const N=o.length,fs=sampleRate,A=Math.exp(-6.2832*80/fs);
    /* niveau mesuré par tranches de 50 ms ; le grave sous 80 Hz (ronflement, vent) est retiré */
    let g1=Math.pow(10,(this.db-this.bas)/20),dg=(g1-this.g)/N;
    for(let k=0;k<N;k++){const x=a?a[k]:0,y=A*(this.h1+x-this.x1);this.x1=x;this.h1=y;this.e+=y*y;
      this.g+=dg;const z=y*this.g,m=z<0?-z:z,s=this.r[this.i];this.r[this.i]=z;if(++this.i===this.n)this.i=0;
      /* limiteur : la baisse commence 3 ms avant le pic, la remontée prend environ 80 ms */
      const w=m>PLAFOND?PLAFOND/m:1;if(w<this.pic||!this.pic||this.vue<=0){this.pic=w;this.vue=this.n+1}else this.vue--;
      this.lim+=(this.pic-this.lim)*(this.pic<this.lim?.045:.0003);const u=s*this.lim;o[k]=u>.98?.98:u<-.98?-.98:u}
    for(let c=1;c<O[0].length;c++)O[0][c].set(o);
    this.c+=N;if(this.c>=fs*.05){const d=10*Math.log10(this.e/this.c+1e-10);this.e=this.c=0;
      /* bruit de fond : le plus bas des derniers instants. On ne règle que sur la voix, nettement au-dessus */
      this.fond=d<this.fond?this.fond+(d-this.fond)*.3:Math.min(-38,this.fond+.12);
      const faible=this.autre&&d<(this.v||-30)-8;this.bas+=((faible?16:0)-this.bas)*(faible?.35:.6);
      if(d>Math.max(-58,this.fond+9)&&!(this.autre&&d<(this.v||-30)-4)){this.v=this.v?this.v+(d-this.v)*(d>this.v?.12:.03):d;this.t++;
        const but=Math.max(MINI,Math.min(MAXI,CIBLE-this.v,-40-this.fond)),p=but-this.db;this.db+=p<0?Math.max(p*.2,-1):Math.min(p*.1,this.t<60?.5:.12)}
      if(++this.k>=20){this.k=0;this.port.postMessage({g:Math.round(this.db),v:Math.round(this.v),f:Math.round(this.fond)})}}
    return true}});
