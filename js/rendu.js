// Rendu WebGL2 écrit à la main : ciel, corde, pinces et tissus. Aucune bibliothèque.
const V = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;\n';

const BRUIT = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float bruit(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;mat2 m=mat2(1.6,1.2,-1.2,1.6);for(int i=0;i<6;i++){s+=a*bruit(p);p=m*p;a*=.5;}return s;}
vec3 srgb(vec3 c){c=clamp(c,0.,1.);return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));}
`;

// Le lointain tourne d'un bloc quand on avance : le fond déjà dessiné peut donc être réutilisé, tourné, à l'image suivante.
// La direction du regard est une fonction linéaire de l'écran : elle se calcule aux trois coins, pas à chaque pixel.
const CIEL_V = V + `
uniform vec2 uTan;uniform float uPiqu,uCam;out vec2 q;out vec3 vR;const float LACET=.0040;
void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);q=p;gl_Position=vec4(p,0,1);
  vec3 r=vec3(p*uTan,-1.);float c=cos(uPiqu),s=sin(uPiqu);r=vec3(r.x,r.y*c-r.z*s,r.y*s+r.z*c);c=cos(uCam*LACET);s=sin(uCam*LACET);vR=vec3(r.x*c-r.z*s,r.y,r.x*s+r.z*c);}`;
const CIEL_F = V + BRUIT + `
in vec3 vR;out vec4 o;
uniform float uT,uNuit,uPhase,uJour;
uniform vec3 uSol,uLune,uZen,uHor,uHalo,uNua,uOmb;
void main(){
  vec3 r=normalize(vR);
  float h=max(r.y,0.);
  vec3 c=mix(uHor,uZen,pow(smoothstep(-.02,.62,h),.6));
  float m=max(dot(r,uSol),0.);
  c+=uHalo*(pow(m,10.)*.20+pow(m,90.)*.30)*(1.-uNuit*.8);
  // étoiles, fixes par rapport au ciel
  if(uNuit>.01){vec2 g=vec2(atan(r.x,-r.z),r.y)*78.;vec2 gi=floor(g),gf=fract(g)-.5;float e=h21(gi);
    vec2 dec=(vec2(h21(gi+3.),h21(gi+9.))-.5)*.7;float s=smoothstep(.09,.0,length(gf-dec))*step(.86,e);
    c+=s*uNuit*(.25+.75*fract(e*57.))*(.75+.25*sin(uT*1.7+e*90.))*smoothstep(.04,.3,r.y)*vec3(.85,.9,1.);
    // lune, avec sa vraie phase du jour
    vec3 ax=normalize(cross(vec3(0,1,0),uLune)),ay=cross(uLune,ax);vec2 l=vec2(dot(r,ax),dot(r,ay))/.030;float R=length(l);
    if(dot(r,uLune)>0.){float z=sqrt(max(0.,1.-R*R)),an=(uPhase-.5)*6.28318;float ecl=smoothstep(-.06,.10,dot(vec3(l.x,l.y,z),vec3(sin(an),0.,cos(an))));
      float mers=.78+.22*smoothstep(.35,.62,fbm(l*1.7+4.));c=mix(c,vec3(1.,.97,.9)*mers*(ecl*.98+.02)+c*.1,smoothstep(1.,.95,R)*uNuit);
      c+=vec3(.55,.66,.95)*exp(-max(R-1.,0.)*1.3)*.16*uNuit*step(1.,R);}}
  c+=vec3(1.,.93,.8)*smoothstep(.9975,1.,m)*smoothstep(.9975,1.,m)*.5*uJour;if(m>.9996)c=mix(c,vec3(1.,.99,.96),smoothstep(.9996,.99978,m)*uJour);
  // nuages : une nappe éclairée par le côté où se trouve l'astre
  vec2 p=r.xz/(h+.24)*1.45+vec2(uT*.010,uT*.003);
  float d=fbm(p*1.25)+.32*fbm(p*3.7+9.)-.10;
  vec3 L=uNuit>.5?uLune:uSol;float d2=fbm((p+L.xz*.22)*1.25)+.32*fbm((p+L.xz*.22)*3.7+9.)-.10;
  float cou=smoothstep(.50,.80,d)*smoothstep(.0,.14,r.y);
  float ecla=clamp(.52+(d-d2)*3.4,0.,1.);
  vec3 cn=mix(uOmb,uNua,ecla)+uHalo*pow(m,14.)*.35*(1.-uNuit);
  c=mix(c,cn,cou*(.94-.3*uNuit));
  o=vec4(srgb(c),1.);
}`;
// Ciel agrandi, puis Paris au loin en pleine définition : la tour et deux plans d'immeubles dans la brume.
const COPIE_F = V + BRUIT + `
in vec2 q;in vec3 vR;out vec4 o;uniform sampler2D uS;
uniform float uT,uNuit,uJour,uTour,uFete;uniform vec3 uZen,uHor,uHalo,uOmb;
vec3 lineaire(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));}
// La tour Eiffel, toute petite, dans la brume ; elle scintille cinq minutes au début de chaque heure de nuit.
vec3 tour(vec3 c,vec3 r){
  float x=abs(atan(r.x,-r.z)-uTour),y=(r.y+.012)/.118;if(y<0.||y>1.||x>.03)return c;
  float w=.0205*pow(1.-y,2.7)+.0007+.0012*step(abs(y-.185),.012)*step(y,.3)+.0011*step(abs(y-.375),.010);
  float arche=step(length(vec2(x/.0125,y/.135)),1.);float vide=step(x,w-.0052*(1.-y*1.35))*step(.215,y)*step(y,.355)*.9;
  float e=.0007,m=smoothstep(e,-e,x-w)*(1.-arche)*(1.-vide);
  vec3 f=mix(mix(uHor*.50+uOmb*.20,uHor,.35),vec3(.95,.55,.16)*.55,uNuit);
  c=mix(c,f,m*.92);
  vec2 g=vec2(x*1500.,y*150.);float s=step(.93,h21(floor(g)+floor(uT*9.)));
  c+=m*s*uFete*uNuit*vec3(1.,.95,.85)*.9;
  return c;
}
void main(){
  vec3 r=normalize(vR);
  vec3 c=texture(uS,q*.5+.5).rgb;
  if(r.y<.13&&r.y>-.02){c=srgb(tour(lineaire(c),r));}
  o=vec4(c+(h21(gl_FragCoord.xy)-.5)/200.,1.);
}`;

// Une rangée d'immeubles : toits de zinc, façades de pierre à contre-jour, fenêtres qui s'allument le soir.
// Un seul code pour les deux plans : le recopier doublait le temps de compilation au premier chargement.
const IMMEUBLE_F = V + BRUIT + `
in vec3 vR;out vec4 o;uniform float uNuit,uJour;uniform vec3 uZen,uHor,uHalo,uOmb;uniform vec4 uPlan;uniform vec2 uPlan2;
float bande(float x,float a,float b,float e){return smoothstep(a-e,a+e,x)*(1.-smoothstep(b-e,b+e,x));}
void main(){
  vec3 r=normalize(vR);float ech=uPlan.x,base=uPlan.y,amp=uPlan.z,g=uPlan.w,brume=uPlan2.x,fin=uPlan2.y;if(r.y>.06)discard;
  float a=atan(r.x,-r.z)*ech+g,i=floor(a),f=fract(a),k=h21(vec2(i,g)),k2=h21(vec2(i,g+5.));
  float top=base+amp*k,toit=.021+.010*k2,bas=top-toit;
  float pente=smoothstep(.0,.05+.05*k2,min(f,1.-f)),h=bas+toit*pente;             // brisis
  float cx=abs(f-(.22+.56*k2)),che=step(cx,.055)*step(.3,k);h+=che*(.010+.006*k);  // souche de cheminée
  float pot=step(.45,fract((f-(.22+.56*k2))*26.))*che;h+=pot*.004;                 // ses mitrons
  float e=max(fwidth(r.y),.0004),da=fwidth(a),d=smoothstep(e,-e,r.y-h);if(d<=0.)discard;
  vec3 am=mix(uHor*.30+uOmb*.42,uZen*.5+uHor*.1,uNuit);
  vec3 pierre=mix(vec3(1.12,.94,.74),vec3(1.02,.90,.78),k)*am,zinc=vec3(.60,.70,.82)*am*(.95+.25*k2);
  float fac=step(r.y,bas),pp=clamp(.0011/e-.55,0.,1.)*fin;                           // pp : place pour les détails fins, nulle quand ils seraient plus petits qu'un pixel
  // zinc : tasseaux verticaux, brisis plus sombre en bas ; pierre : assises, mur mitoyen dans l'ombre, bas de façade plus sombre
  float larg=1./ech,tx=abs(fract(f*22.)-.5),as=abs(fract((bas-r.y)/.00275)-.5);
  zinc*=(.86+.24*smoothstep(bas,bas+toit,r.y))*(1.-.20*pp*smoothstep(.40,.48,tx));
  float hautF=clamp((bas-r.y)/.07,0.,1.);pierre*=(1.07-.30*hautF)*(1.-.085*pp*smoothstep(.40,.47,as))*(1.-.28*smoothstep(.035,.0,1.-f)-.12*smoothstep(.012,.0,f));
  pierre*=1.+.05*(h21(floor(vec2(f*60.,(bas-r.y)/.00275))+i)-.5)*pp;
  vec3 m=mix(zinc,pierre,fac);
  m*=1.-.35*che*step(bas+toit,r.y);
  m+=uHalo*uJour*.34*smoothstep(-.0035,.0,r.y-h)*(1.-fac);                          // liseré de soleil sur les toits
  float dc=bas-r.y;m*=1.-.34*fac*smoothstep(.0040,.0009,dc)*step(.0009,dc);          // ombre portée de la corniche
  float nb=4.+floor(3.*k2),cor=smoothstep(.0012,.0,abs(r.y-bas))*.35;m=mix(m,pierre*1.35,cor);
  // fenêtres : hautes, à la française ; volets, petits bois, appui ; balcon filant au 2e et au 5e
  vec2 w=vec2(f*nb,dc/.0165);vec2 wi=floor(w),wf=fract(w),ew=vec2(da*nb,e/.0165)*.6;
  float hy=step(.22,wf.y)*step(wf.y,.86)*fac,ch=h21(wi*2.3+vec2(i,g));
  float cadre=bande(wf.x,.285,.715,ew.x)*bande(wf.y,.17,.88,ew.y)*fac;m=mix(m,pierre*1.16,cadre*.75*fin);
  float vol=(bande(wf.x,.155,.275,ew.x)+bande(wf.x,.725,.845,ew.x))*hy*step(.42,k);m=mix(m,mix(am*vec3(.80,.84,.86),am*vec3(.52,.62,.66),step(.7,k))*(1.-.22*pp*step(.5,fract(wf.y*17.))),vol*.8*fin);
  float v=bande(wf.x,.32,.68,ew.x)*bande(wf.y,.22,.86,ew.y)*fac;
  float lu=step(r.y,h-.004)*(1.-fac)*bande(wf.x,.38,.62,ew.x)*bande(r.y,bas+toit*.24,bas+toit*.72,e*.6);
  float bal=fac*bande(wf.y,.86,.99,ew.y)*step(abs(mod(wi.y,4.)-1.),.1)*.45;
  float vit=(v+lu)*fin,al=step(.60,h21(wi+vec2(i*13.,g)));
  vec3 eteint=mix(uZen*.30+uHor*.08,uZen*.22,uNuit);eteint+=uHor*uJour*.30*smoothstep(.35,-.15,wf.y-wf.x*.6)*step(.45,ch);   // reflet du ciel dans les vitres
  m=mix(m,eteint,vit*.8);
  float croi=max(smoothstep(.030,.012,abs(wf.x-.5)),smoothstep(.028,.012,abs(wf.y-.44)))*v*pp;
  m+=vit*al*uNuit*mix(vec3(1.,.55,.20),vec3(1.,.78,.46),h21(wi*1.7+i))*(.45+.5*h21(wi*3.1+i));
  m=mix(m,am*mix(vec3(.86,.88,.90),vec3(.35,.30,.25),uNuit),croi*.7);
  float gri=mix(1.,step(.42,fract(f*nb*13.)),pp);m*=1.-bal*fin*(.35+.65*gri);          // garde-corps en fer
  m=mix(m,mix(uHor,uOmb,.25),brume*(1.-.35*uNuit));
  o=vec4(srgb(m)+(h21(gl_FragCoord.xy)-.5)/200.,d);
}`;
// échelle, base, amplitude, graine, brume, finesse : le plan lointain puis le plan proche
const PLANS = [[24, -0.010, 0.026, 1.7, 0.62, 0.45], [13, -0.046, 0.040, 8.3, 0.16, 1]];

// Fond affiché : le décor gardé en mémoire, tourné du petit angle parcouru depuis qu'il a été dessiné.
const FOND_F = V + `
in vec3 vR;out vec4 o;uniform sampler2D uS;uniform vec2 uTanD;uniform mat3 uRetour;
void main(){vec3 v=uRetour*vR;o=vec4(texture(uS,v.xy/(-v.z*uTanD)*.5+.5).rgb,1.);}`;

// Grain du coton, dessiné une fois sur un carreau qui se répète : faux plis (rouge, vert) et usure (bleu).
const GRAIN_F = V + BRUIT + `
in vec2 q;out vec4 o;
float bt(vec2 p,float n){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec2 j=mod(i+1.,n);i=mod(i,n);return mix(mix(h21(i),h21(vec2(j.x,i.y)),f.x),mix(h21(vec2(i.x,j.y)),h21(j),f.x),f.y);}
float n2(vec2 g){return bt(g,16.)+.5*bt(g*2.6875+3.,43.);}
void main(){vec2 g=(q*.5+.5)*16.,e=vec2(.09,0.);float n=n2(g);o=vec4((n2(g+e)-n)*2.+.5,(n2(g+e.yx)-n)*2.+.5,n/1.5,1.);}`;

// --- tissu : la grille simulée est lissée par une surface B-spline calculée dans le nuanceur
const TISSU_V = V + `
layout(location=0) in vec2 a;
uniform sampler2D uPos;uniform ivec2 uN;uniform mat4 uVP;
out vec3 vP,vU,vW;out vec2 vuv;out float vC;
vec3 pt(ivec2 c){ivec2 k=clamp(c,ivec2(0),uN-1);vec3 p=texelFetch(uPos,k,0).xyz;ivec2 d=c-k;
  if(d.x!=0||d.y!=0){p=2.*p-texelFetch(uPos,clamp(k-d,ivec2(0),uN-1),0).xyz;}return p;}
void main(){
  vec2 g=a*vec2(uN-1);ivec2 i=min(ivec2(floor(g)),uN-2);vec2 f=g-vec2(i);
  vec4 X=vec4(1.-f.x,f.x,0,0),Y=vec4(1.-f.y,f.y,0,0);float x=f.x,y=f.y;
  X=vec4((1.-x)*(1.-x)*(1.-x),3.*x*x*x-6.*x*x+4.,-3.*x*x*x+3.*x*x+3.*x+1.,x*x*x)/6.;
  Y=vec4((1.-y)*(1.-y)*(1.-y),3.*y*y*y-6.*y*y+4.,-3.*y*y*y+3.*y*y+3.*y+1.,y*y*y)/6.;
  vec4 DX=vec4(-(1.-x)*(1.-x),3.*x*x-4.*x,-3.*x*x+2.*x+1.,x*x)*.5,DY=vec4(-(1.-y)*(1.-y),3.*y*y-4.*y,-3.*y*y+2.*y+1.,y*y)*.5;
  vec4 SX=vec4(1.-x,3.*x-2.,1.-3.*x,x),SY=vec4(1.-y,3.*y-2.,1.-3.*y,y);
  vec3 P=vec3(0),U=P,W=P,C=P;
  for(int n=0;n<4;n++)for(int m=0;m<4;m++){vec3 p=pt(i+ivec2(m-1,n-1));P+=p*X[m]*Y[n];U+=p*DX[m]*Y[n];W+=p*X[m]*DY[n];C+=p*(SX[m]*Y[n]+X[m]*SY[n]);}
  vec3 N=normalize(cross(W,U)+1e-9);
  vP=P;vU=U;vW=W;vuv=a;vC=dot(C,N)/max(.5*(dot(U,U)+dot(W,W)),1e-6);
  gl_Position=uVP*vec4(P,1);
}`;
// Deux nuanceurs tirés du même texte : le coton, et le filet de fils des coulisses. Un seul « si » coûterait les deux à chaque pixel.
const tissuF = filet => V + (filet ? '#define FILET\n' : '') + BRUIT + `
in vec3 vP,vU,vW;in vec2 vuv;in float vC;out vec4 o;
uniform sampler2D uImg,uMasque,uGrain;uniform vec2 uTaille;uniform vec4 uZone;uniform vec3 uFond,uEnvers,uCam;
uniform vec3 uSol,uDirS,uLuneC,uDirL,uLampe,uPosLampe,uHaut,uBas;uniform float uOpaque,uLueur,uBrut;uniform ivec2 uN;
vec3 lineaire(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));}
vec3 film(vec3 x){x*=.92;return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){
  float A=texture(uMasque,vuv).r;
  vec2 m=vuv*uTaille,bord=min(m,uTaille-m);float px=max(fwidth(m.x),fwidth(m.y));
  vec3 T=normalize(vU),N=normalize(cross(vW,vU)),B=cross(N,T),V=normalize(uCam-vP);
  float dos=0.;if(dot(N,V)<0.){N=-N;dos=1.;}
  // faux plis du coton, puis armure du tissage (effacée quand le fil devient plus fin qu'un pixel)
  vec2 pl=(texture(uGrain,m*vec2(6.5,4.2)/16.).rg-.5)*.5;
  vec2 q4=fract(vuv*vec2(4.,3.)+.5)-.5,dq=q4*uTaille/vec2(4.,3.);       // plié en quatre dans la largeur, en trois dans la hauteur
  vec2 pli=max(1.-abs(dq)*62.,0.);vec2 marque=sign(dq)*pli*pli*step(.04,vuv)*step(vuv,vec2(.96))*(.55+.45*texture(uGrain,m*.57).b);
  N=normalize(N-(T*pl.x+B*pl.y)*.42-(T*marque.x+B*marque.y)*.26);
  vec2 fi=m*230.;float net=clamp(1.-px*230.*1.5,0.,1.);vec2 on=abs(fract(fi)-.5)*4.-1.;float ar=on.x*on.y;
  float trame=1.-net*.13*(.5+.5*ar)-.035*(h21(floor(fi*vec2(.11,1.)))-.5)*2.*clamp(1.-px*60.,0.,1.);
  // imprimé
  vec2 uv=(vuv-uZone.xy)/uZone.zw;vec2 dz=min(uv,1.-uv)/max(fwidth(uv),vec2(1e-5));float dans=clamp(min(dz.x,dz.y)+.5,0.,1.);   // bord fondu sur un pixel
  vec3 im=texture(uImg,clamp(uv,0.,1.)).rgb;if(uBrut>.5)im=lineaire(im);im=mix(uFond,im,dans);
  vec3 al=mix(im,mix(uEnvers,im,.22),dos)*trame;
  // ourlet : deux épaisseurs et une piqûre
  float bo=min(bord.x,bord.y),our=smoothstep(.026+px,.026-px,bo)*step(.5,A);
  float piq=smoothstep(px*1.1+.0012,.0,abs(bo-.022))*step(.42,fract((bord.x<bord.y?m.y:m.x)*95.))*clamp(1.4-px*260.,0.,1.);
  al*=1.-piq*.22;
  float creux=clamp(1.-max(vC,0.)*.030,.42,1.)*(1.+clamp(-vC*.006,0.,.14));   // vC : courbure en 1/m
  // lumière : ciel, astre devant, astre derrière qui traverse le tissu, réverbère
  float cle=dot(N,vec3(-.62,.30,.725));float cl=max(cle,0.);vec3 am=mix(uBas,uHaut,N.y*.5+.5)*creux*(.22+1.02*cl*cl*sqrt(cl));
  float ls=dot(N,uDirS),ll=dot(N,uDirL),lt=max(-ls,0.);float ep=mix(1.,.42,our)*(1.-uOpaque);
  vec3 tr=al*sqrt(max(al,vec3(1e-4)))*ep;
  vec3 dl=uPosLampe-vP;float r2=dot(dl,dl);float la=max(dot(N,dl)/sqrt(r2),0.)/(1.+r2*.085);
  vec3 c=al*(am+uSol*max(ls,0.)*.55*creux+uLuneC*max(ll,0.)*.5+uLampe*la*creux)
        +tr*(uSol*(.030+.155*lt*sqrt(lt))+uLuneC*max(-ll,0.)*.45);
  float fr=1.-max(dot(N,V),0.);
  c+=(am*.10+uLampe*la*.05)*fr*fr*fr;
  c+=im*uLueur*dans*(1.-dos*.35);
#ifdef FILET // coulisses : on ne montre que les fils et les nœuds de la simulation
  {
    vec2 gr=vuv*vec2(uN-1),w=fwidth(gr)*1.15;vec2 k=abs(fract(gr-.5)-.5);
    float li=max(smoothstep(w.x*1.25,w.x*.25,k.x),smoothstep(w.y*1.25,w.y*.25,k.y));
    vec2 dg=vec2(fract(gr.x-gr.y+.5)-.5,fract(gr.x+gr.y+.5)-.5);float wd=(w.x+w.y);float di=max(smoothstep(wd*.9,wd*.2,abs(dg.x)),smoothstep(wd*.9,wd*.2,abs(dg.y)))*.45;
    float no=smoothstep(.17,.11,length(k*vec2(uTaille.x/float(uN.x-1),uTaille.y/float(uN.y-1))/(uTaille.x/float(uN.x-1))));
    float t=max(max(li,di),no);float te=clamp(length(vU)/(uTaille.x/float(uN.x-1))-1.,-.05,.12)*6.;
    o=vec4(srgb(mix(uFond,uEnvers,clamp(no+te,0.,1.))),t*A);return;}
#endif
  o=vec4(srgb(film(c)),A);
}`;

const OBJET_V = V + `layout(location=0) in vec3 a;layout(location=1) in vec3 n;layout(location=2) in vec4 i;layout(location=3) in vec4 k;
uniform mat4 uVP;out vec3 vN,vC,vP;void main(){float c=cos(i.w),s=sin(i.w);mat2 r=mat2(c,s,-s,c);vec3 p=a;p.xy=r*p.xy;vec3 m=n;m.xy=r*m.xy;
  vN=m;vC=k.rgb;vP=p+i.xyz;gl_Position=uVP*vec4(vP,1);}`;
const OBJET_F = V + BRUIT + `in vec3 vN,vC,vP;out vec4 o;uniform vec3 uSol,uDirS,uHaut,uBas,uLampe,uPosLampe;
void main(){vec3 N=normalize(vN),d=uPosLampe-vP;float la=max(dot(N,d)/length(d),0.)/(1.+dot(d,d)*.085);
  vec3 c=vC*(mix(uBas,uHaut,N.y*.5+.5)+uSol*max(dot(N,uDirS),0.)*.5+uLampe*la);c=c/(1.+c*.35);o=vec4(srgb(c),1.);}`;
const CORDE_V = V + `layout(location=0) in vec4 a;uniform mat4 uVP;out vec2 q;out vec3 vP;void main(){q=a.zw;vP=vec3(a.xy,0.);gl_Position=uVP*vec4(a.xy,0.,1);}`;
const CORDE_F = V + BRUIT + `in vec2 q;in vec3 vP;out vec4 o;uniform vec3 uSol,uDirS,uHaut,uBas,uLampe,uPosLampe;
void main(){vec3 N=normalize(vec3(0.,q.y,sqrt(max(0.,1.-q.y*q.y))));float t=.72+.28*sin((q.x*150.+q.y*2.2)*3.1416);vec3 d=uPosLampe-vP;
  vec3 c=vec3(.62,.56,.46)*t*(mix(uBas,uHaut,N.y*.5+.5)+uSol*(.12+max(dot(N,uDirS),0.)*.5)+uLampe*max(dot(N,normalize(d)),0.)/(1.+dot(d,d)*.085));
  c=c/(1.+c*.35);o=vec4(srgb(c),1.);}`;

/** Prisme effilé : une branche de pince à linge. */
function branche(z0, z1, ouverture) {
  const P = [], N = [], h = 0.062, l = 0.0105, coins = [
    [-l, h, z0], [l, h, z0], [l, h, z1], [-l, h, z1], [-l * 0.8, -h, z0 + ouverture], [l * 0.8, -h, z0 + ouverture], [l * 0.8, -h, z1 + ouverture * 0.3], [-l * 0.8, -h, z1 + ouverture * 0.3]];
  for (const [a, b, c, d] of [[3, 2, 1, 0], [4, 5, 6, 7], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [3, 0, 4, 7]]) {
    const [A, B, C, D] = [a, b, c, d].map(i => coins[i]);
    const u = B.map((x, i) => x - A[i]), v = C.map((x, i) => x - A[i]);
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const m = A.map((x, i) => (x + C[i]) / 2), k = Math.hypot(...n), s = n[0] * m[0] + n[1] * m[1] + n[2] * (m[2] - (z0 + z1) / 2) < 0 ? -1 : 1;
    n = n.map(x => (x * s) / k);
    for (const S of [A, B, C, A, C, D]) { P.push(...S); N.push(...n); }
  }
  return { P, N };
}

const DEBORD = 1.08, BANDES_CIEL = 9, BANDES_VILLE = 6;

export class Rendu {
  constructor(toile) {
    const gl = (this.gl = toile.getContext('webgl2'));   // créé par index.html, avec ses réglages : ici on le retrouve
    if (!gl) throw new Error('WebGL2 absent');
    this.toile = toile; this.echelle = 1;
    this.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    this.prog = { ciel: this.#prog(CIEL_V, CIEL_F), copie: this.#prog(CIEL_V, COPIE_F), immeuble: this.#prog(CIEL_V, IMMEUBLE_F), fond: this.#prog(CIEL_V, FOND_F), grain: this.#prog(CIEL_V, GRAIN_F), tissu: this.#prog(TISSU_V, tissuF(false)), filet: this.#prog(TISSU_V, tissuF(true)), objet: this.#prog(OBJET_V, OBJET_F), corde: this.#prog(CORDE_V, CORDE_F) };
    this.vide = gl.createVertexArray();
    this.grilles = new Map();
    this.#pinces(); this.#corde();
    this.blanc = this.texture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    this.ciel = this.#cible(); this.decors = [this.#cible(), this.#cible()];   // le décor affiché et celui qu'on prépare
    this.decor = { devant: 0, bande: 0, pret: false };
    gl.enable(gl.DEPTH_TEST);
  }

  #prog(v, f) {
    const gl = this.gl, p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) {
      const n = gl.createShader(t); gl.shaderSource(n, s); gl.compileShader(n); gl.attachShader(p, n);
    }
    gl.linkProgram(p);
    return { p, u: {} };
  }

  /** La carte graphique compile en parallèle ; on ne lui demande le résultat qu'une fois qu'elle a fini, sans figer la page. */
  async pret() {
    const gl = this.gl, ext = gl.getExtension('KHR_parallel_shader_compile'), L = Object.values(this.prog);
    if (ext) for (let i = 0; i < 400 && L.some(({ p }) => !gl.getProgramParameter(p, ext.COMPLETION_STATUS_KHR)); i++) await new Promise(r => setTimeout(r, 12));
    for (const { p, u } of L) {
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('programme : ' + gl.getProgramInfoLog(p) + gl.getAttachedShaders(p).map(s => gl.getShaderInfoLog(s)).join(' '));
      const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); }
    }
    this.#tisserGrain();
  }

  /** Une texture dans laquelle on peut dessiner. */
  #cible() { const gl = this.gl; return { t: gl.createTexture(), f: gl.createFramebuffer(), l: 0, h: 0 }; }
  #tailler(c, l, h) {
    const gl = this.gl; c.l = l; c.h = h; gl.bindTexture(gl.TEXTURE_2D, c.t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, l, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, c.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, c.t, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /** Carreau de coton : dessiné une seule fois, avec toutes ses réductions. */
  #tisserGrain() {
    const gl = this.gl, c = (this.grain = this.#cible()); this.#tailler(c, 512, 512);
    gl.bindFramebuffer(gl.FRAMEBUFFER, c.f); gl.viewport(0, 0, 512, 512); gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(this.vide); gl.useProgram(this.prog.grain.p); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.enable(gl.DEPTH_TEST); gl.bindTexture(gl.TEXTURE_2D, c.t); gl.generateMipmap(gl.TEXTURE_2D);
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT], [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  }

  texture(src, l, h) {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    if (l) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, l, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, src);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, src);
    for (const c of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, c, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (l) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    else { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      if (this.aniso) gl.texParameterf(gl.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8); }
    return t;
  }

  /** Remplace le contenu d'une texture d'imprimé (même taille). */
  rafraichir(t, src) {
    const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.generateMipmap(gl.TEXTURE_2D);
  }

  /** Texture sans réductions successives, rafraîchie à chaque image de la vidéo. */
  textureVideo(video, t) {
    const gl = this.gl;
    if (!t) { t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      for (const [c, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, c, v); }
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
    return t;
  }

  /** Vrai si une texture est entièrement noire : certains navigateurs lisent la vidéo mais ne donnent rien à la 3D. */
  noire(t, l, h) {
    const gl = this.gl, f = (this.sonde ??= gl.createFramebuffer()), px = new Uint8Array(4); let max = 0;
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) for (let i = 1; i < 10; i++) { gl.readPixels((l * i) / 10, (h * ((i * 3) % 10)) / 10, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); max = Math.max(max, px[0], px[1], px[2]); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); return max < 10;
  }

  #grille(nx, ny) {
    const cle = nx + 'x' + ny, gl = this.gl;
    if (this.grilles.has(cle)) return this.grilles.get(cle);
    const uv = new Float32Array(nx * ny * 2), ix = new Uint32Array((nx - 1) * (ny - 1) * 6);
    for (let j = 0, k = 0; j < ny; j++) for (let i = 0; i < nx; i++) { uv[k++] = i / (nx - 1); uv[k++] = j / (ny - 1); }
    for (let j = 0, k = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i; ix.set([a, a + nx, a + 1, a + 1, a + nx, a + nx + 1], k); k += 6; }
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, uv, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    const g = { vao, n: ix.length }; this.grilles.set(cle, g); return g;
  }

  #pinces() {
    const gl = this.gl, a = branche(0.003, 0.016, 0.004), b = branche(-0.003, -0.016, -0.004), v = [];
    for (const { P, N } of [a, b]) for (let i = 0; i < P.length; i += 3) v.push(P[i], P[i + 1], P[i + 2], N[i], N[i + 1], N[i + 2]);
    this.nPince = v.length / 6; this.maxPinces = 48;
    this.vaoPince = gl.createVertexArray(); gl.bindVertexArray(this.vaoPince);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    this.bufPince = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.bufPince); gl.bufferData(gl.ARRAY_BUFFER, this.maxPinces * 32, gl.DYNAMIC_DRAW);
    for (const [i, d] of [[2, 0], [3, 16]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, d); gl.vertexAttribDivisor(i, 1); }
    gl.bindVertexArray(null); this.donneesPinces = new Float32Array(this.maxPinces * 8);
  }

  #corde() {
    const gl = this.gl; this.nCorde = 160; this.donneesCorde = new Float32Array(this.nCorde * 2 * 4);
    this.vaoCorde = gl.createVertexArray(); gl.bindVertexArray(this.vaoCorde); this.bufCorde = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.bufCorde); gl.bufferData(gl.ARRAY_BUFFER, this.donneesCorde.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
  }

  /** Prépare un tissu pour l'affichage : texture des positions + maillage fin. */
  preparer(t, finesse) {
    const gl = this.gl, tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGB32F, t.nx, t.ny);
    for (const c of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, c, gl.NEAREST);
    for (const c of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, c, gl.CLAMP_TO_EDGE);
    return { tex, grille: this.#grille((t.nx - 1) * finesse + 1, (t.ny - 1) * finesse + 1) };
  }

  /** Cadrage : la corde est dans le plan z = 0, qui occupe exactement la hauteur `haut` en mètres. */
  cadrer(largeur, hauteur, dpr, haut, corde) {
    const L = Math.round(largeur * dpr * this.echelle), H = Math.round(hauteur * dpr * this.echelle), gl = this.gl;
    if (this.toile.width !== L || this.toile.height !== H) {
      this.toile.width = L; this.toile.height = H;
      // le décor déborde de 4 % de chaque côté, pour pouvoir tourner ; au-delà de 2,6 millions de pixels, l'œil ne voit plus la différence
      const k = Math.min(1, Math.sqrt(2.6e6 / (L * H))), l = Math.round(L * k * DEBORD), h = Math.round(H * k);
      for (const c of this.decors) this.#tailler(c, l, h);
      this.#tailler(this.ciel, Math.round(l * 0.75), Math.round(h * 0.75)); this.decor.pret = false; this.decor.bande = 0;
    }
    this.tan = Math.tan((15 * Math.PI) / 180); this.dist = haut / 2 / this.tan; this.aspect = largeur / hauteur;
    this.cy = corde - haut / 2;               // la corde (y = 0) se trouve `corde` mètres sous le haut de l'écran
    this.css = [largeur, hauteur]; this.haut = haut; this.piqu = largeur >= hauteur ? 0.158 : 0.045;
  }

  camera(x) {
    this.cx = x;
    const f = 1 / this.tan, a = this.aspect, n = 0.5, l = 60, A = (l + n) / (n - l), B = (2 * l * n) / (n - l), d = this.dist, cy = this.cy;
    this.vp = new Float32Array([f / a, 0, 0, 0, 0, f, 0, 0, 0, 0, A, -1, (-x * f) / a, -cy * f, -d * A + B, d]);
    return this;
  }
  /** Mètres -> pixels d'écran. */
  projeter = (x, y, z) => {
    const w = this.dist - z, k = 1 / (this.tan * w);
    return [((((x - this.cx) * k) / this.aspect) * 0.5 + 0.5) * this.css[0], (0.5 - (y - this.cy) * k * 0.5) * this.css[1]];
  };
  /** Pixels d'écran -> mètres, à la profondeur z. */
  deprojeter(px, py, z) {
    const w = (this.dist - z) * this.tan;
    return [this.cx + (px / this.css[0] - 0.5) * 2 * w * this.aspect, this.cy + (0.5 - py / this.css[1]) * 2 * w];
  }

  #ciel(u, { L, t, cam }) {
    const gl = this.gl;
    gl.uniform2f(u.uTan, this.tan * this.aspect * DEBORD, this.tan); gl.uniform1f(u.uPiqu, this.piqu); gl.uniform1f(u.uCam, cam); gl.uniform1f(u.uT, t);
    gl.uniform1f(u.uNuit, L.nuit); gl.uniform1f(u.uJour, L.jour); gl.uniform1f(u.uPhase, L.phase ?? 0); gl.uniform1f(u.uTour, this.tour ?? -0.075); gl.uniform1f(u.uFete, L.fete ? 1 : 0);
    for (const [n, v] of [['uSol', L.dirSoleil], ['uLune', L.dirLune], ['uZen', L.zenith], ['uHor', L.horizon], ['uHalo', L.halo], ['uNua', L.nuage], ['uOmb', L.ombre]]) if (u[n]) gl.uniform3fv(u[n], v);
  }

  /** Dessine une bande du prochain décor. Le ciel et la ville coûtent cher et bougent lentement : un quart de seconde pour les refaire suffit. */
  #avancerDecor(L, t) {
    const gl = this.gl, d = this.decor, { prog } = this, ville = d.bande >= BANDES_CIEL, k = ville ? d.bande - BANDES_CIEL : d.bande, nb = ville ? BANDES_VILLE : BANDES_CIEL;
    if (d.bande === 0) d.vue = { L, t, cam: this.cx };        // tout le décor est dessiné pour le même instant
    const c = ville ? this.decors[1 - d.devant] : this.ciel, a = Math.floor((k * c.l) / nb), b = Math.floor(((k + 1) * c.l) / nb), P = ville ? prog.copie : prog.ciel;
    gl.bindFramebuffer(gl.FRAMEBUFFER, c.f); gl.viewport(0, 0, c.l, c.h); gl.enable(gl.SCISSOR_TEST); gl.scissor(a, 0, b - a, c.h);
    gl.useProgram(P.p); this.#ciel(P.u, d.vue);
    if (ville) { gl.bindTexture(gl.TEXTURE_2D, this.ciel.t); gl.uniform1i(P.u.uS, 0); }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (ville) { // les deux rangées d'immeubles, par-dessus le ciel et la tour
      const I = prog.immeuble; gl.useProgram(I.p); this.#ciel(I.u, d.vue); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      for (const f of PLANS) { gl.uniform4f(I.u.uPlan, f[0], f[1], f[2], f[3]); gl.uniform2f(I.u.uPlan2, f[4], f[5]); gl.drawArrays(gl.TRIANGLES, 0, 3); }
      gl.disable(gl.BLEND);
    }
    gl.disable(gl.SCISSOR_TEST);
    if (++d.bande === BANDES_CIEL + BANDES_VILLE) { d.bande = 0; d.devant = 1 - d.devant; d.cam = d.vue.cam; d.pret = true; }
  }

  #lumieres(u, L) {
    const gl = this.gl;
    gl.uniform3fv(u.uSol, L.soleil); gl.uniform3fv(u.uDirS, L.dirSoleil); gl.uniform3fv(u.uHaut, L.ambiantHaut); gl.uniform3fv(u.uBas, L.ambiantBas);
    gl.uniform3fv(u.uLampe, L.lampe); gl.uniform3f(u.uPosLampe, this.cx + 1.5 * Math.min(1, this.aspect), this.cy - 0.7, 3.1);
    if (u.uDirL) { gl.uniform3fv(u.uLuneC, L.clairLune); gl.uniform3fv(u.uDirL, L.dirLune); }
  }

  image(t, L, etoffes, corde, pinces) {
    const gl = this.gl, { prog } = this;
    // 1. décor : une bande de plus en coulisses, puis le dernier décor complet à l'écran
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.bindVertexArray(this.vide); gl.activeTexture(gl.TEXTURE0);
    // grand saut le long de la corde : on dépasse la marge du décor. Il se prolonge en miroir, et on le refait trois fois plus vite.
    for (let k = this.decor.pret && Math.abs(this.cx - this.decor.cam) > 4 ? 3 : 1; k > 0 || !this.decor.pret; k--) this.#avancerDecor(L, t);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.toile.width, this.toile.height); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(prog.fond.p); let u = prog.fond.u; gl.bindTexture(gl.TEXTURE_2D, this.decors[this.decor.devant].t); gl.uniform1i(u.uS, 0);
    gl.uniform2f(u.uTan, this.tan * this.aspect, this.tan); gl.uniform2f(u.uTanD, this.tan * this.aspect * DEBORD, this.tan); gl.uniform1f(u.uPiqu, this.piqu); gl.uniform1f(u.uCam, this.cx - this.decor.cam);
    const c = Math.cos(this.piqu), s = Math.sin(this.piqu); gl.uniformMatrix3fv(u.uRetour, false, [1, 0, 0, 0, c, -s, 0, s, c]);
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.DEPTH_TEST);

    // 2. corde
    const D = this.donneesCorde, n = this.nCorde, demi = this.tan * this.dist * this.aspect * 1.05;
    for (let i = 0; i < n; i++) { const x = this.cx - demi + (2 * demi * i) / (n - 1), y = corde(x);
      D.set([x, y + 0.0062, x, 1, x, y - 0.0062, x, -1], i * 8); }
    gl.useProgram(prog.corde.p); u = prog.corde.u; gl.uniformMatrix4fv(u.uVP, false, this.vp); this.#lumieres(u, L);
    gl.bindVertexArray(this.vaoCorde); gl.bindBuffer(gl.ARRAY_BUFFER, this.bufCorde); gl.bufferSubData(gl.ARRAY_BUFFER, 0, D); gl.drawArrays(gl.TRIANGLE_STRIP, 0, n * 2);

    // 3. tissus
    gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.grain.t); let actuel = null;
    for (const e of etoffes) {
      const s = e.sim, P = e.fil ? prog.filet : prog.tissu;
      if (P !== actuel) {
        actuel = P; u = P.u; gl.useProgram(P.p); gl.uniformMatrix4fv(u.uVP, false, this.vp); this.#lumieres(u, L); gl.uniform3f(u.uCam, this.cx, this.cy, this.dist);
        gl.uniform1i(u.uPos, 0); gl.uniform1i(u.uImg, 1); gl.uniform1i(u.uMasque, 2); gl.uniform1i(u.uGrain, 3);
      }
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, e.gpu.tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, s.nx, s.ny, gl.RGB, gl.FLOAT, s.p);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, e.image ?? this.blanc);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, e.masque ?? this.blanc);
      gl.uniform2i(u.uN, s.nx, s.ny); gl.uniform2f(u.uTaille, s.l, s.h); gl.uniform4fv(u.uZone, e.zone); gl.uniform3fv(u.uFond, e.fond); gl.uniform3fv(u.uEnvers, e.envers);
      gl.uniform1f(u.uBrut, e.brut ? 1 : 0); gl.uniform1f(u.uOpaque, e.opaque); gl.uniform1f(u.uLueur, e.lueur * (1 - 0.72 * L.jour));
      gl.bindVertexArray(e.gpu.grille.vao); gl.drawElements(gl.TRIANGLES, e.gpu.grille.n, gl.UNSIGNED_INT, 0);
    }
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);

    // 4. pinces
    const nb = Math.min(pinces.length, this.maxPinces);
    if (nb) {
      pinces.slice(0, nb).forEach((p, i) => this.donneesPinces.set([p.x, p.y, p.z, p.angle, ...p.teinte, 1], i * 8));
      gl.useProgram(prog.objet.p); u = prog.objet.u; gl.uniformMatrix4fv(u.uVP, false, this.vp); this.#lumieres(u, L);
      gl.bindVertexArray(this.vaoPince); gl.bindBuffer(gl.ARRAY_BUFFER, this.bufPince); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.donneesPinces.subarray(0, nb * 8));
      gl.drawArraysInstanced(gl.TRIANGLES, 0, this.nPince, nb);
    }
    gl.bindVertexArray(null);
  }
}
