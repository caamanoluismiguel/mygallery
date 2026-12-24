// Vidrio líquido en 3D que flota sobre las fotos, dobla lo que tiene detrás y crece para traer la siguiente.
const $=s=>document.querySelector(s), raiz=document.documentElement;
const FOTOS=JSON.parse($('#fotos').textContent), N=FOTOS.length;
const quieto=matchMedia('(prefers-reduced-motion:reduce)');
const lim=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)), suave=x=>{x=lim(x);return x*x*(3-2*x)};
const lienzo=$('#lienzo');
const gl=lienzo.getContext('webgl2',{antialias:false,alpha:false,powerPreference:'high-performance'});

/* ---------- diálogos: funcionan con o sin vidrio ---------- */
const todas=$('#todas'), entera=$('#entera'), marco=$('#marco'), aviso=$('#aviso');
let ir=()=>{};
$('#ver-todas').onclick=()=>todas.showModal();
document.querySelectorAll('.cerrar').forEach(b=>b.onclick=()=>b.closest('dialog').close());
todas.addEventListener('click',e=>{const a=e.target.closest('a');if(!a)return;e.preventDefault();todas.close();ir(+a.dataset.i);});
function abrir(i){
  const f=FOTOS[i];
  if(f.v){const v=document.createElement('video');Object.assign(v,{src:`videos/${f.id}-v.mp4`,poster:`fotos/${f.id}-v-s.jpg`,controls:true,loop:true,muted:true,playsInline:true,autoplay:!quieto.matches});v.setAttribute('aria-label',f.t);
    marco.className='video';marco.replaceChildren(v);aviso.hidden=true;entera.showModal();return;}
  const im=new Image(); im.alt=f.t; im.src=`fotos/${f.id}-x.avif`; im.width=f.w; im.height=f.h;
  im.style.background=`center/100% 100% url(fotos/${f.id}-t.avif)`; im.style.height='auto'; im.style.width='auto';
  im.onerror=()=>{im.onerror=null;im.src=`fotos/${f.id}-s.jpg`};
  marco.className=''; marco.replaceChildren(im); aviso.textContent='Toca la foto para verla de cerca'; aviso.hidden=false; entera.showModal();
}
entera.addEventListener('close',()=>marco.replaceChildren()); // corta el video al cerrar
let arr=null, movio=false;
marco.addEventListener('pointerdown',e=>{movio=false; if(e.pointerType==='mouse')arr=[e.clientX,e.clientY,marco.scrollLeft,marco.scrollTop];});
addEventListener('pointermove',e=>{if(!arr)return; const dx=e.clientX-arr[0],dy=e.clientY-arr[1]; if(Math.hypot(dx,dy)>5)movio=true; if(marco.classList.contains('cerca')){marco.scrollLeft=arr[2]-dx;marco.scrollTop=arr[3]-dy;}});
addEventListener('pointerup',()=>arr=null);
marco.addEventListener('dragstart',e=>e.preventDefault());
marco.addEventListener('click',e=>{
  if(movio||marco.className==='video')return; const im=marco.firstElementChild,b=im.getBoundingClientRect(), x=lim((e.clientX-b.left)/b.width), y=lim((e.clientY-b.top)/b.height);
  const cerca=marco.classList.toggle('cerca'); const d=Math.min(devicePixelRatio||1,2);
  im.style.width=cerca?Math.max(im.naturalWidth/d,b.width*1.8)+'px':'auto'; aviso.hidden=cerca;
  if(cerca){marco.scrollLeft=x*im.offsetWidth-innerWidth/2; marco.scrollTop=y*im.offsetHeight-innerHeight/2;}
});

if(gl) iniciar().catch(e=>{console.error(e); raiz.classList.remove('vidrio');});

async function iniciar(){
await document.fonts.load('200 100px Urbanist','Añ');
const VS=`#version 300 es
in vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`;
const FS=`#version 300 es
precision highp float; precision highp sampler2D;
uniform sampler2D A,B,TA,TB; uniform vec4 mA,mB,rA,rB,gotas[6]; uniform vec2 R; uniform float dpr,cre,cruce,vA,vB,t,fin,bri; 
out vec4 o;
vec3 foto(sampler2D s,vec4 m,vec2 p,float l){vec2 u=clamp((p-m.xy)/m.zw,vec2(.0005),vec2(.9995));
  return textureLod(s,u,l+log2(max(float(textureSize(s,0).x)/(m.z*dpr),1.))).rgb;}
float letra(sampler2D s,vec4 r,vec2 p,float v,float l){ // el título ondula un poco, como visto en agua, y llega desde una ola
  float am=1.4+(1.-v)*46.; p+=vec2(sin(p.y*.021+t*1.1),sin(p.x*.0085-t*1.3)*1.3)*am; vec2 u=(p-r.xy)/r.zw;
  if(any(lessThan(u,vec2(0.)))||any(greaterThan(u,vec2(1.))))return 0.; return textureLod(s,u,l+(1.-v)*4.).a*v;}
float sombraPie(vec2 p){float y=p.y/R.y;return 1.-.58*smoothstep(.42,.95,y)-.22*smoothstep(.16,0.,y);}
vec3 escA(vec2 p,float l){vec3 c=foto(A,mA,p,l)*sombraPie(p);c*=1.-.25*letra(TA,rA,p,vA,4.);return mix(c,vec3(1.),letra(TA,rA,p,vA,l));}
vec3 escB(vec2 p,float l){vec3 c=foto(B,mB,p,l)*sombraPie(p);c*=1.-.25*letra(TB,rB,p,vB,4.);return mix(c,vec3(1.),letra(TB,rB,p,vB,l));}
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*h*k*(1./6.);}
float K;
float mapa(vec3 q){float d=1e3;for(int i=0;i<6;i++)d=smin(d,length(q-vec3(gotas[i].xy,gotas[i].z))-gotas[i].w,K);return d-cre;}
float plano(vec2 q){float d=1e3;for(int i=0;i<6;i++)d=smin(d,length(q-gotas[i].xy)-gotas[i].w,K);return d-cre;}
void main(){
  float U=min(R.x,R.y); K=.26; vec2 p=vec2(gl_FragCoord.x,R.y*dpr-gl_FragCoord.y)/dpr, q=(p-R*.5)/U;
  vec3 c=mix(escA(p,0.),escB(p,0.),cruce);
  float d2=plano(q);
  float som=smoothstep(.16,-.06,plano(q-vec2(.02,.06)));
  c*=1.-.3*som*fin;
  if(d2<.03){
    float z=.55+cre, m=1.,d=0.; bool toca=false; float piso=-.05;
    for(int i=0;i<44;i++){d=mapa(vec3(q,z));m=min(m,d);if(d<.0009){toca=true;break;}z-=d;if(z<piso-.5)break;}
    float px=1.4/(U*dpr), al=toca?1.:smoothstep(px*1.6,0.,m);
    if(al>0.){
      vec2 e=vec2(.0016,0.); vec3 h=vec3(q,z);
      vec3 n=normalize(vec3(mapa(h+e.xyy)-mapa(h-e.xyy),mapa(h+e.yxy)-mapa(h-e.yxy),mapa(h+e.yyx)-mapa(h-e.yyx)));
      n.z=max(n.z,.02); n=normalize(n);
      float gr=min(max(z,0.)+.13,.62), bor=1.-n.z; vec3 v=vec3(0.),w=vec3(0.);
      for(int i=0;i<7;i++){float s=float(i)/6.; vec3 r=refract(vec3(0.,0.,-1.),n,1./(1.24+s*.085));
        vec2 b=p+r.xy/max(-r.z,.25)*gr*U*fin; vec3 k=max(vec3(1.-abs(s-.1)*2.2,1.-abs(s-.5)*2.4,1.-abs(s-.9)*2.2),0.);
        v+=escB(b,bor*2.2*fin)*k; w+=k;}
      v/=w;
      vec3 r=reflect(vec3(0.,0.,-1.),n); float fr=.03+.97*pow(bor,3.6);
      vec3 amb=foto(B,mB,p+r.xy*U*.55,5.5)*1.15+.05;
      float caja1=smoothstep(.10,.0,abs(r.x*.8+r.y*.45+.52)-.10)*smoothstep(.5,.36,abs(r.x*.45-r.y*.8-.28));
      float luz=pow(max(dot(n.xy,vec2(.62,.70)),0.),4.);
      vec3 g=mix(v,amb,fr*.72); g+=(caja1*.6+luz*.16)*bri; g+=pow(bor,7.)*.35;
      g=mix(v,g,fin); c=mix(c,g,al);
    }
  }
  o=vec4(c,1.);
}`;
const sh=(t,s)=>{const x=gl.createShader(t);gl.shaderSource(x,s);gl.compileShader(x);if(!gl.getShaderParameter(x,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(x));return x;};
const pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,VS));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,FS));gl.bindAttribLocation(pr,0,'p');gl.linkProgram(pr);
if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(pr));
gl.useProgram(pr);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
const U={};for(const u of 'A B TA TB mA mB rA rB gotas R dpr cre cruce vA vB t fin bri'.split(' '))U[u]=gl.getUniformLocation(pr,u);
['A','B','TA','TB'].forEach((n,i)=>gl.uniform1i(U[n],i));
const ligar=(u,t)=>{gl.activeTexture(gl.TEXTURE0+u);gl.bindTexture(gl.TEXTURE_2D,t);};
const subir=src=>{const t=gl.createTexture();ligar(5,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,src);gl.generateMipmap(gl.TEXTURE_2D);
  for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);return t;};
const negro=subir(new ImageData(new Uint8ClampedArray([8,12,18,255]),1,1));

let W,H,dpr,tope=Math.min(devicePixelRatio||1,2);
/* ---------- fotos ---------- */
const tex=new Map(), lados={t:0,s:1000,m:1700,l:2400};
const base=i=>FOTOS[i].v?`${FOTOS[i].id}-${W<H?'v':'h'}`:FOTOS[i].id;
const escala=i=>Math.max(W/FOTOS[i].w,H/FOTOS[i].h);
function nivel(i){const f=FOTOS[i],need=Math.min(f.w,f.h)*escala(i)*dpr*.95;return need<=1000?'s':need<=1700?'m':'l';}
async function traer(i,n){
  let e=tex.get(i); if(!e)tex.set(i,e={t:null,lado:-1,pide:new Map()}); if(e.pide.has(n))return e.pide.get(n);
  const f=FOTOS[i], b0=base(i), lee=async u=>{const r=await fetch(u);if(!r.ok)throw Error(u);return createImageBitmap(await r.blob(),{colorSpaceConversion:'none',premultiplyAlpha:'none'});};
  const pr=(async()=>{try{let b;try{b=await lee(`fotos/${b0}-${n}.avif`);}catch{b=await lee(`fotos/${b0}-s.jpg`);}
    if(tex.get(i)!==e||(e.t&&e.lado>=lados[n])){b.close();return;} const t=subir(b);b.close(); if(e.t)gl.deleteTexture(e.t);e.t=t;e.lado=lados[n];}
    catch{console.warn('No cargó',f.id,n);e.pide.delete(n);}})(); e.pide.set(n,pr); return pr;
}
function cuidar(q){const i=f(q),c=[i,q<0?0:(q+1)%N,q<=0?(q<0?N-1:PORTADA):q-1];for(const [j,e] of tex)if(!c.includes(j)&&j!==f(ant)){if(e.t)gl.deleteTexture(e.t);tex.delete(j);}
  traer(i,nivel(i)).then(()=>c.slice(1).forEach(j=>traer(j,nivel(j))));}

/* ---------- videos: se mueven detrás del vidrio ---------- */
const vids=new Map();
function video(i){ // prepara el video y arranca desde el principio; mientras carga se ve su primer cuadro
  if(i<0||!FOTOS[i].v||quieto.matches)return; let o=vids.get(i);
  if(!o){const v=document.createElement('video');Object.assign(v,{muted:true,loop:FOTOS[i].id!=='guayacan-video',playsInline:true,preload:'auto',src:`videos/${base(i)}.mp4`});vids.set(i,o={v,t:null,nuevo:false,w:0});
    if(v.requestVideoFrameCallback){const c=()=>{o.nuevo=true;v.requestVideoFrameCallback(c);};v.requestVideoFrameCallback(c);}else v.addEventListener('timeupdate',()=>o.nuevo=true);}
  return o;
}
function soltar(i){const o=vids.get(i);if(!o)return;o.v.pause();o.v.removeAttribute('src');o.v.load();if(o.t)gl.deleteTexture(o.t);vids.delete(i);}
function cuadro(i){ // la textura del momento: el cuadro del video si ya hay, o la foto
  const o=vids.get(i), v=o?.v; if(!v)return tex.get(f(i))?.t||negro;
  if(v.readyState>=2&&(o.nuevo||!o.t)){o.nuevo=false; if(!o.t){o.t=gl.createTexture();ligar(5,o.t);for(const [k,x] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,x);}
    ligar(5,o.t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,v);gl.generateMipmap(gl.TEXTURE_2D);}
  return o.t||tex.get(f(i))?.t||negro;
}
function animar(){for(const [i,o] of vids){const va=!pausa&&!document.hidden&&!document.querySelector('dialog[open]')&&(i===act||(pasa&&i===ant)); if(va&&o.v.paused&&!o.v.ended)o.v.play().catch(()=>{});else if(!va&&!o.v.paused)o.v.pause();}}

/* ---------- títulos ---------- */
const tit=new Map(), cv=document.createElement('canvas'), cx=cv.getContext('2d');
const abajo=$('.abajo');
function titulo(i){
  if(tit.has(i))return tit.get(i);
  const texto=i<0?'Luis Miguel Caamaño':FOTOS[i].t, m=Math.max(16,Math.min(W*.026,40)), alto=W<H, util=W-2*m, pal=texto.split(' ');
  const peso=W<700?300:200, mide=s=>{cx.font=`${peso} 100px Urbanist`;cx.letterSpacing='-3.5px';return cx.measureText(s).width/100;};
  // el alto del texto de abajo cambia con cada foto: se mide con el suyo
  const antes=[lee.textContent,datos.textContent];escribe(i,true);const pieH=abajo.offsetHeight;[lee.textContent,datos.textContent]=antes;
  let mejor=null; if(i<0){const ls=['Luis Miguel','Caamaño'];mejor={ls,f:Math.min(util*.97/Math.max(...ls.map(mide)),H*(alto?.17:.23),W*.19)};}
  else for(let n=1;n<=Math.min(alto?3:2,pal.length);n++){ // reparte en líneas y se queda con la letra más grande
    const prueba=(ls)=>{const f=Math.min(util*.97/Math.max(...ls.map(mide)),H*(alto?.17:.3),H*(alto?.36:.42)/ls.length/.95,W*(alto?.3:.19));if(!mejor||f>mejor.f*1.12)mejor={f,ls};};
    if(n===1)prueba([texto]);else if(n===2)for(let k=1;k<pal.length;k++)prueba([pal.slice(0,k).join(' '),pal.slice(k).join(' ')]);
    else for(let a=1;a<pal.length-1;a++)for(let b=a+1;b<pal.length;b++)prueba([pal.slice(0,a).join(' '),pal.slice(a,b).join(' '),pal.slice(b).join(' ')]);}
  const {f,ls}=mejor, aire=60, w=Math.ceil(util+aire*2), h=Math.ceil(f*(.95*ls.length+.35)+aire*2), y1=H-m-pieH-(alto?14:18);
  cv.width=w*dpr;cv.height=h*dpr;cx.scale(dpr,dpr);cx.font=`${peso} ${f}px Urbanist`;cx.letterSpacing=-.035*f+'px';cx.fillStyle='#fff';cx.textBaseline='alphabetic';
  ls.forEach((l,k)=>cx.fillText(l,aire-f*.05,h-aire-f*.27-(ls.length-1-k)*f*.95));
  const r={t:subir(cv),r:[m-aire,y1+aire-h+f*.02,w,h]};tit.set(i,r);
  if(tit.size>5){const k=[...tit.keys()].find(k=>k!==act&&k!==ant&&k!==i);if(k!==undefined){gl.deleteTexture(tit.get(k).t);tit.delete(k);}}
  return r;
}

/* ---------- estado ---------- */
const PORTADA=Math.max(0,FOTOS.findIndex(x=>x.id==='panama-bahia')); // la portada: esta foto con el nombre como título
let act=-1, ant=-1, t=8, u=performance.now(), desde=0, edadA=0, edadB=0, pasa=null, pausa=quieto.matches, cola=null;
const DURA=2.3, ESPERA=7.5, f=i=>i<0?PORTADA:i;
const pie=$('#pie'), lee=$('#texto'), datos=$('#datos');
function escribe(i,solo){const x=i<0?null:FOTOS[i];lee.textContent=x?x.d:'Fotografías y videos de cielos, animales y lugares, de 2007 a 2026.';datos.textContent=x?x.k:'';if(solo)return;$('#ver-foto').hidden=!x;$('#ver-foto').textContent=x?.v?'Ver video':'Ver completa';$('.firma').classList.toggle('va',!x);}
async function pasar(i){
  if(pasa){cola=i;return;} if(i===act)return; pasa={a:0,listo:false}; const mia=pasa;
  for(const j of [...vids.keys()])if(j!==act&&j!==i)soltar(j); const o=video(i); if(o)o.v.currentTime=0;
  await Promise.race([traer(f(i),'t').then(()=>traer(f(i),nivel(f(i)))),new Promise(r=>setTimeout(r,2500))]); await traer(f(i),'t');
  ant=act; act=i; edadA=edadB; edadB=0; mia.listo=true; pie.classList.add('va'); titulo(i); setTimeout(()=>{escribe(i);titulo(i);pie.classList.remove('va');},quieto.matches?300:1300);
}
const sig=()=>pasar(act<0?0:(act+1)%N), pre=()=>pasar(act<=0?(act<0?N-1:-1):act-1);
ir=pasar;
function medir(){const antes=W<H;W=innerWidth;H=$('#escena').clientHeight;
  FOTOS.forEach((x,i)=>{if(!x.v)return;x.wh??=[x.w,x.h];[x.w,x.h]=W<H?x.wv:x.wh;}); // el video usa el encuadre de la pantalla
  if(antes!==W<H)FOTOS.forEach((x,i)=>{if(!x.v)return;const e=tex.get(i);if(e?.t)gl.deleteTexture(e.t);tex.delete(i);if(vids.has(i)){soltar(i);if(i===act)video(i);}});
  dpr=tope;lienzo.width=Math.round(W*dpr);lienzo.height=Math.round(H*dpr);gl.viewport(0,0,lienzo.width,lienzo.height);for(const x of tit.values())gl.deleteTexture(x.t);tit.clear();}
function encuadre(i,edad){const x=FOTOS[f(i)],q=quieto.matches?.5:.5-.5*Math.cos(Math.PI*Math.min(edad,1e5)/13),z=1.03+.07*q,s=escala(f(i))*z,ox=x.w*s-W,oy=x.h*s-H;
  const lugar=(o,L,c)=>o/L>.3?.04+.92*q:c; return [-ox*lugar(ox,W,x.x),-oy*lugar(oy,H,x.y),x.w*s,x.h*s];}
const raton={x:0,y:0,vx:0,vy:0,r:0,meta:0,mx:0,my:0};
let lento=0,cuadros=0;
function pintar(ahora){
  requestAnimationFrame(pintar); animar(); let dt=Math.min((ahora-u)/1000,.05); const real=(ahora-u); u=ahora;
  if(document.querySelector('dialog[open]')||document.hidden)return;
  // si el equipo no alcanza, baja la resolución del vidrio antes que la fluidez
  cuadros++; lento+=real>24&&real<200?1:0; if(cuadros>=90){if(lento>40&&tope>1){tope=Math.max(1,tope*.8);medir();}cuadros=lento=0;}
  const corre=pausa?0:dt; t+=corre; edadB+=corre; edadA+=corre; if(!pausa&&!pasa)desde+=dt;
  if(desde>(act>=0&&FOTOS[act].v?ESPERA+1:ESPERA)&&!pasa){desde=0;sig();}
  let k=0,cre=0,fin=1,bri=1,cruce=0,nace=suave(edadB/1.6), vB=1, enPaso=false;
  if(pasa?.listo){enPaso=true;pasa.a+=dt;k=lim(pasa.a/(quieto.matches?.5:DURA)); if(k>=1){pasa=null;desde=0;edadN=0;enPaso=false;cuidar(act);if(cola!==null){const c=cola;cola=null;pasar(c);}}}
  edadN+=pausa&&!quieto.matches?dt:dt;
  const L=Math.min(W,H), ax=W/L, ay=H/L, pun=(a,b)=>[a*ax*.5,b*ay*.5], T=t;
  if(enPaso){ if(quieto.matches)cruce=suave(k); else{const e=k*k*(3-2*k)*.35+k*k*k*.65; cre=e*(Math.hypot(ax,ay)*.5+.55); fin=1-suave((k-.72)/.28);bri=1-suave(k/.42); vB=suave((k-.3)/.6);} }
  const naceG=enPaso?1:suave(edadN/2.2), tam=(W<H?1.12:1)*(ant===act?1:naceG);
  // cinco gotas en órbitas lentas que se juntan y se separan, más una que sigue el cursor
  const G=[[.62*Math.sin(T*.23+.4),.50*Math.sin(T*.31+1.1),.205],[.62*Math.sin(T*.23-.25),.50*Math.sin(T*.31+.45),.15],[.80*Math.sin(T*.17+2.2),.62*Math.cos(T*.27+.7),.115],[.46*Math.cos(T*.29+.9),.70*Math.sin(T*.21+2.9),.09],[.88*Math.cos(T*.13+4.),.55*Math.sin(T*.37),.065]];
  const v=[]; G.forEach(([a,b,r],i)=>{const [x,y]=pun(a,b);v.push(x,y,.05*Math.sin(T*.6+i*2),Math.max(r*tam*(1+.07*Math.sin(T*.9+i*1.7)),-.3+.3*tam));});
  raton.vx+=((raton.mx-raton.x)*60-raton.vx*11)*dt;raton.vy+=((raton.my-raton.y)*60-raton.vy*11)*dt;raton.x+=raton.vx*dt;raton.y+=raton.vy*dt;raton.r+=(raton.meta*.115-raton.r)*Math.min(1,dt*5);
  v.push((raton.x-W/2)/L,(raton.y-H/2)/L,.04,raton.r*tam-(1-raton.meta)*.02*(1-raton.r/.115)); if(raton.r<.004){v[20]=9;v[21]=9;v[23]=.001;}
  gl.uniform4fv(U.gotas,v);
  const a=enPaso?ant:act,b=act, eA=enPaso?edadA:edadB;
  const cA=cuadro(a),cB=cuadro(b); ligar(0,cA);ligar(1,cB);
  const ta=titulo(a),tb=titulo(b); ligar(2,ta.t);ligar(3,tb.t);
  gl.uniform4fv(U.mA,encuadre(a,eA));gl.uniform4fv(U.mB,encuadre(b,edadB));gl.uniform4fv(U.rA,ta.r);gl.uniform4fv(U.rB,tb.r);gl.uniform2f(U.R,W,H);
  const pon=(n,x)=>gl.uniform1f(U[n],x); pon('dpr',dpr);pon('cre',cre);pon('cruce',cruce);pon('t',quieto.matches?0:t);pon('fin',fin);pon('bri',bri);
  const entra=enPaso?1:suave(entrada+=dt*.6); pon('vA',entra);pon('vB',enPaso?vB:entra);
  gl.drawArrays(gl.TRIANGLES,0,3);
}
let edadN=0, entrada=0;

/* ---------- mandos: rueda, dedo, teclas y botones ---------- */
const esc=$('#escena'); let rueda=0,libre=0;
esc.addEventListener('wheel',e=>{e.preventDefault();if(e.ctrlKey)return;const n=performance.now();if(n<libre){return;}rueda+=Math.abs(e.deltaY)>Math.abs(e.deltaX)?e.deltaY:e.deltaX;if(Math.abs(rueda)>40){rueda>0?sig():pre();rueda=0;libre=n+1500;}},{passive:false});
let dedo=null; esc.addEventListener('pointerdown',e=>{if(!e.target.closest('button'))dedo=[e.clientX,e.clientY];});
esc.addEventListener('pointerup',e=>{if(!dedo)return;const x=e.clientX-dedo[0],y=e.clientY-dedo[1],m=Math.abs(x)>Math.abs(y)?x:y;dedo=null;if(Math.abs(m)>45)m<0?sig():pre();if(e.pointerType!=='mouse')raton.meta=0;});
esc.addEventListener('pointercancel',()=>{dedo=null;raton.meta=0;});
const sigue=e=>{const r=esc.getBoundingClientRect();raton.mx=e.clientX-r.left;raton.my=e.clientY-r.top;if(!raton.meta&&raton.r<.01){raton.x=raton.mx;raton.y=raton.my;}raton.meta=quieto.matches?0:1;};
esc.addEventListener('pointermove',sigue);document.addEventListener('mouseleave',()=>raton.meta=0);
addEventListener('keydown',e=>{if(document.querySelector('dialog[open]'))return;const k=e.key;if(['ArrowRight','ArrowDown','PageDown'].includes(k))sig();else if(['ArrowLeft','ArrowUp','PageUp'].includes(k))pre();else return;e.preventDefault();});
$('#siguiente').onclick=sig;$('#anterior').onclick=pre;$('#ver-foto').onclick=()=>abrir(act);
const bp=$('#pausa'), rot=()=>{bp.setAttribute('aria-label',pausa?'Reanudar el movimiento':'Pausar el movimiento');bp.innerHTML=pausa?'<svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z"/></svg>':'<svg viewBox="0 0 24 24"><path d="M9 5v14M15 5v14"/></svg>';};
bp.onclick=()=>{pausa=!pausa;rot();}; rot(); bp.hidden=quieto.matches;
let rz;addEventListener('resize',()=>{clearTimeout(rz);rz=setTimeout(()=>{medir();cuidar(act);},120);});
lienzo.addEventListener('webglcontextlost',e=>{e.preventDefault();location.reload();});
raiz.classList.add('vidrio');
const h=FOTOS.findIndex(x=>'#'+x.id===location.hash);if(h>=0)act=ant=h;
escribe(act);medir();video(act);await traer(f(act),'t');cuidar(act);u=performance.now();requestAnimationFrame(pintar);
}
