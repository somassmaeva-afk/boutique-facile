/* Calculs lourds du décor de réunion (rtk-fond.js, bfKw). Mêmes résultats que les versions JavaScript, plus vite.
   Compiler : zig cc -target wasm32-freestanding -mcpu=generic+simd128 -O3 -ffast-math -nostdlib -Wl,--no-entry -Wl,--export=moy,--export=suit,--export=pose,--export=ecart,--export=mele,--export=guide,--export=__heap_base \
     -Wl,-s -Wl,-z,stack-size=16384 -Wl,--import-memory -Wl,--initial-memory=1048576 -Wl,--max-memory=67108864 -o noyau.wasm noyau.c
   puis mettre le résultat en base64 dans bfKw */
typedef float f;typedef unsigned char u8;
#define X __attribute__((visibility("default")))
static inline f ab(f a){return __builtin_fabsf(a);}
static inline f mn(f a,f b){return a<b?a:b;}static inline f mx(f a,f b){return a>b?a:b;}
static f C[2048];
X void moy(const f*restrict A,f*B,f*restrict Z,int w,int h,int r){f k=1.f/(2*r+1);
 for(int y=0;y<h;y++){const f*a=A+y*w;f*z=Z+y*w;f s=a[0]*(r+1);for(int x=0;x<r;x++)s+=a[x+1];
  int x=0;for(;x<=r;x++){z[x]=s*k;s+=a[x+r+1]-a[0];}for(;x<w-r-1;x++){z[x]=s*k;s+=a[x+r+1]-a[x-r];}for(;x<w;x++){z[x]=s*k;s+=a[w-1]-a[x-r];}}
 for(int x=0;x<w;x++)C[x]=Z[x]*(r+1);for(int y=1;y<=r;y++)for(int x=0;x<w;x++)C[x]+=Z[y*w+x];
 for(int y=0;y<h;y++){const f*a=Z+(y+r+1<h?y+r+1:h-1)*w,*b=Z+(y>r?y-r:0)*w;f*restrict o=B+y*w;for(int x=0;x<w;x++){o[x]=C[x]*k;C[x]+=a[x]-b[x];}}}
static inline f lire(const f*A,int w,int h,f x,f y){f W=w-1.001f,H=h-1.001f;x=x<0?0:x>W?W:x;y=y<0?0:y>H?H:y;int a=(int)x,b=(int)y;f u=x-a,v=y-b;const f*p=A+b*w+a;return(p[0]*(1-u)+p[1]*u)*(1-v)+(p[w]*(1-u)+p[w+1]*u)*v;}
/* B(x) = A(x + U, y + V) */
X void suit(const f*A,f*B,const f*U,const f*V,int w,int h){for(int y=0;y<h;y++)for(int x=0;x<w;x++){int i=y*w+x;B[i]=lire(A,w,h,x+U[i],y+V[i]);}}
/* pareil, mouvement mesuré sur une image deux fois plus petite */
X void pose(const f*A,f*B,const f*U,const f*V,int w,int h,f k){int w1=w>>1;for(int y=0;y<h;y++)for(int x=0;x<w;x++){int j=(y>>1)*w1+(x>>1);B[y*w+x]=lire(A,w,h,x+2*U[j],y+2*V[j])*k;}}
/* écart entre deux images une fois le mouvement retiré */
X void ecart(const f*C1,const f*P1,f*R,const f*U,const f*V,int w,int h){for(int y=0;y<h;y++)for(int x=0;x<w;x++){int i=y*w+x;R[i]=ab(C1[i]-lire(P1,w,h,x+U[i],y+V[i]));}}
/* mélange du contour d'avant, déplacé, et du nouveau. J : second avis (0 si absent) */
X void mele(const f*M,const f*A,f*B,const f*U1,const f*V1,const f*R1,const f*M2,const f*J,int w,int h,f s0,f s1,f k0){int w1=w>>1,h1=h>>1,w2=w>>2,h2=h>>2;
 for(int y=0;y<h;y++)for(int x=0;x<w;x++){int i=y*w+x;f N=M[i],a0=A[i];if((N<.02f&&a0<.02f)||(N>.98f&&a0>.98f)){B[i]=N;continue;}
  f X_=(x-.5f)/2,Y=(y-.5f)/2,u=2*lire(U1,w1,h1,X_,Y),v=2*lire(V1,w1,h1,X_,Y),av=lire(A,w,h,x+u,y+v),q=R1[(y>>1)*w1+(x>>1)],r=q<=s0?0:q>=s1?1:(q-s0)/(s1-s0),d=N-av,e=ab(d),
  kz=!(J&&J[i]>.75f)&&d>.05f&&av<.3f&&r<.5f&&lire(M2,w2,h2,(x+u-1.5f)/4,(y+v-1.5f)/4)<.12f?.06f:k0,
  m=(av>.02f&&av<.98f)||e>.02f?kz+(kz<k0?0:1)*(mn(.5f,__builtin_sqrtf(u*u+v*v)*.08f)+.5f*r*e+(e>.5f?(e-.5f)*.6f:0)):.5f;B[i]=av+d*(m>1?1:m);}}
/* filtre guidé : le bord vient se coller sur le vrai bord de l'image */
X void guide(const f*restrict g,const f*restrict A,f*restrict a,f*restrict b,f*restrict c,f*restrict e,f*restrict Z,f*restrict M,int w,int h,int R,f eps){int n=w*h;moy(g,a,Z,w,h,R);moy(A,b,Z,w,h,R);
 for(int i=0;i<n;i++){c[i]=g[i]*A[i];e[i]=g[i]*g[i];}moy(c,c,Z,w,h,R);moy(e,e,Z,w,h,R);
 for(int i=0;i<n;i++){f k=(c[i]-a[i]*b[i])/(e[i]-a[i]*a[i]+eps);c[i]=k;e[i]=b[i]-k*a[i];}moy(c,c,Z,w,h,R);moy(e,e,Z,w,h,R);
 for(int i=0;i<n;i++){f v=c[i]*g[i]+e[i];b[i]=mx(0,mn(1,v));}
 moy(b,a,Z,w,h,4);for(int i=0;i<n;i++){f v=(a[i]-.52f)/.2f,q=mn(v,1);M[i]=v>0&&b[i]>.4f&&q>b[i]?q:b[i];}}
