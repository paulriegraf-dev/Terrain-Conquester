// @ts-nocheck – aus den Canvas-Prototypen übernommen (Artifacts „Menüfluss“ und „Lexikon“); die Typen stehen an den Exporten.
/**
 * Pixelschrift und kleine Zeichenhelfer für die Canvas-Menüs (Titel, Fraktionswahl, Übersicht), Stand 10.12.
 * Schrift: Brakk Holo (PixelLab, aus dem Tower-Defense-Projekt) als Glyphentabelle – klein 16 px je Geviert (Text),
 * hoch 24 px (Titel); fehlende Zeichen (‹ › → × −) kommen aus einer eigenen Pixelschrift. Gezeichnet wird nur ganzzahlig.
 * Stile (STY): Elfenbein mit Kontur und Schatten, Gold für aktiv, Tinte für Pergament; weitere Stile hängen die Ansichten an.
 */
import BRAKK_SRC from '../../../assets/ui/fonts/brakk_pixel.json';
const still=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const ease=p=>p<.5?2*p*p:1-Math.pow(-2*p+2,2)/2;
const easeIn=p=>p*p*p;
const easeOut=p=>1-Math.pow(1-p,3);
const easeOutBack=p=>{const c1=1.6,c3=c1+1;return 1+c3*Math.pow(p-1,3)+c1*Math.pow(p-1,2);};
const BAYER=[[0,8,2,10],[12,4,14,6],[3,11,1,9],[15,7,13,5]];
const dith=(x,y,v)=>v>(BAYER[(y>>1)&3][(x>>1)&3]+.5)/16;
const hs=(x,y)=>{let n=(Math.imul(x|0,374761393)+Math.imul(y|0,668265263))|0;n=Math.imul(n^(n>>>13),1274126177);return((n^(n>>>16))>>>0)/4294967296;};
const HEX={};const hex=h=>HEX[h]||(HEX[h]=[parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)]);
const mk=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
function shade(h,k){const [r,g,b]=hex(h);const f=v=>clamp(Math.round(v*k),0,255).toString(16).padStart(2,'0');return '#'+f(r)+f(g)+f(b);}

/* ================= Eigene Pixelschrift =================
   Zeilen 0–1 Umlautpunkte, 2–9 Versalhöhe (Grundlinie 9), 5–9 x-Höhe, 10–11 Unterlänge.
   Striche 2 breit, 2 px Abstand, Keil-Serifen am Fuß (und bei Versalien am Kopf) werden automatisch gesetzt. */
const C8=r=>[,,...r],XH=(r,d)=>[,,,,,...r,...(d||[])];
const OWN={
A:C8([".####.","##..##","##..##","######","##..##","##..##","##..##","##..##"]),
B:C8(["#####.","##..##","##..##","#####.","##..##","##..##","##..##","#####."]),
C:C8([".#####","##....","##....","##....","##....","##....","##....",".#####"]),
D:C8(["####..","##.##.","##..##","##..##","##..##","##..##","##.##.","####.."]),
E:C8(["######","##....","##....","#####.","##....","##....","##....","######"]),
F:C8(["######","##....","##....","#####.","##....","##....","##....","##...."]),
G:C8([".#####","##....","##....","##.###","##..##","##..##","##..##",".#####"]),
H:C8(["##..##","##..##","##..##","######","##..##","##..##","##..##","##..##"]),
I:C8(["##","##","##","##","##","##","##","##"]),
J:C8(["...##","...##","...##","...##","...##","...##","##.##",".###."]),
K:C8(["##..##","##.##.","####..","###...","####..","##.##.","##..##","##..##"]),
L:C8(["##....","##....","##....","##....","##....","##....","##....","######"]),
M:C8(["##...##","###.###","##.#.##","##.#.##","##...##","##...##","##...##","##...##"]),
N:C8(["##..##","###.##","###.##","##.###","##.###","##..##","##..##","##..##"]),
O:C8([".####.","##..##","##..##","##..##","##..##","##..##","##..##",".####."]),
P:C8(["#####.","##..##","##..##","#####.","##....","##....","##....","##...."]),
Q:C8([".####.","##..##","##..##","##..##","##..##","##.###",".####.","....##"]),
R:C8(["#####.","##..##","##..##","#####.","##.##.","##..##","##..##","##..##"]),
S:C8([".#####","##....","##....",".####.","....##","....##","....##","#####."]),
T:C8(["######","######","..##..","..##..","..##..","..##..","..##..","..##.."]),
U:C8(["##..##","##..##","##..##","##..##","##..##","##..##","##..##",".####."]),
V:C8(["##..##","##..##","##..##","##..##","##..##","##..##",".####.","..##.."]),
W:C8(["##...##","##...##","##...##","##.#.##","##.#.##","##.#.##","###.###","##...##"]),
X:C8(["##..##","##..##",".####.","..##..","..##..",".####.","##..##","##..##"]),
Y:C8(["##..##","##..##","##..##",".####.","..##..","..##..","..##..","..##.."]),
Z:C8(["######","....##","...##.","..##..",".##...","##....","##....","######"]),
a:XH([".###.","...##",".####","##.##",".####"]),
b:C8(["##...","##...","##...","####.","##.##","##.##","##.##","####."]),
c:XH([".####","##...","##...","##...",".####"]),
d:C8(["...##","...##","...##",".####","##.##","##.##","##.##",".####"]),
e:XH([".###.","##.##","#####","##...",".####"]),
f:C8(["..###",".##..",".##..","####.",".##..",".##..",".##..",".##.."]),
g:XH([".####","##.##","##.##","##.##",".####"],["...##","####."]),
h:C8(["##...","##...","##...","####.","##.##","##.##","##.##","##.##"]),
i:[,,,"##",,"##","##","##","##","##"],
j:[,,,"..##",,"..##","..##","..##","..##","..##","..##","###."],
k:C8(["##...","##...","##...","##.##","####.","###..","####.","##.##"]),
l:C8(["##","##","##","##","##","##","##",".##"]),
m:XH(["######.","##.#.##","##.#.##","##.#.##","##.#.##"]),
n:XH(["####.","##.##","##.##","##.##","##.##"]),
o:XH([".###.","##.##","##.##","##.##",".###."]),
p:XH(["####.","##.##","##.##","##.##","####."],["##...","##..."]),
q:XH([".####","##.##","##.##","##.##",".####"],["...##","...##"]),
r:XH(["##.##","####.","##...","##...","##..."]),
s:XH([".####","##...",".###.","...##","####."]),
t:[,,,".##.",".##.","####",".##.",".##.",".##.","..##"],
u:XH(["##.##","##.##","##.##","##.##",".####"]),
v:XH(["##.##","##.##","##.##",".###.","..#.."]),
w:XH(["##.#.##","##.#.##","##.#.##","##.#.##",".##.##."]),
x:XH(["##.##",".###.","..#..",".###.","##.##"]),
y:XH(["##.##","##.##","##.##",".####","...##"],["...##","####."]),
z:XH(["#####","...##","..##.",".##..","#####"]),
"ß":C8([".###.","##.##","##.##","##.#.","##.##","##.##","##.##","##.#."]),
"0":C8([".###.","##.##","##.##","##.##","##.##","##.##","##.##",".###."]),
"1":C8([".##","###",".##",".##",".##",".##",".##",".##"]),
"2":C8([".###.","##.##","...##","..##.",".##..","##...","##...","#####"]),
"3":C8(["####.","...##","...##",".###.","...##","...##","...##","####."]),
"4":C8(["##.##","##.##","##.##","#####","...##","...##","...##","...##"]),
"5":C8(["#####","##...","##...","####.","...##","...##","...##","####."]),
"6":C8([".###.","##...","##...","####.","##.##","##.##","##.##",".###."]),
"7":C8(["#####","...##","...##","..##.","..##.",".##..",".##..",".##.."]),
"8":C8([".###.","##.##","##.##",".###.","##.##","##.##","##.##",".###."]),
"9":C8([".###.","##.##","##.##","##.##",".####","...##","...##",".###."]),
" ":[,,"..."],
"-":[,,,,,,,"####"],
".":[,,,,,,,,"##","##"],
",":[,,,,,,,,"##","##",".#"],
":":[,,,,,"##","##",,"##","##"],
"!":[,,"##","##","##","##","##",,"##","##"],
"?":[,,".###.","##.##","...##","..##.",".##..",,".##..",".##.."],
"‹":[,,,"...##","..##.",".##..","##...",".##..","..##.","...##"],
"›":[,,,"##...",".##..","..##.","...##","..##.",".##..","##..."],
"(":[,,"..##",".##.","##..","##..","##..","##..",".##.","..##"],
")":[,,"##..",".##.","..##","..##","..##","..##",".##.","##.."],
"/":[,,"....##","...##.","...##.","..##..",".##...",".##...","##....","##...."],
";":[,,,,,"##","##",,"##","##",".#"],
"–":[,,,,,,,"######"],
"·":[,,,,,,"##","##"],
"+":[,,,"..##..","..##..","######","..##..","..##.."],
"−":[,,,,,,,"#####"],
"×":[,,,,"##..##",".####.","..##..",".####.","##..##"],
"%":[,,"##...#","##..##","...##.","..##..",".##...","##..##","#...##"],
"→":[,,,,"...##.","....##","######","....##","...##."],
};
const UM=(dots,base,row)=>{const a=base.slice();a[row]=dots;return a;};
OWN['Ä']=UM(".#..#.",OWN.A,0);OWN['Ö']=UM(".#..#.",OWN.O,0);OWN['Ü']=UM(".#..#.",OWN.U,0);
OWN['ä']=UM("##.##",OWN.a,3);OWN['ö']=UM("##.##",OWN.o,3);OWN['ü']=UM("##.##",OWN.u,3);
/* Brakk Holo (eigene PixelLab-Schrift aus dem Tower-Defense-Projekt), als Pixeltabelle: s = 16 px je Geviert (Text),
   l = „Hoch“, 24 px je Geviert (Titel und Menü). Fehlende Zeichen (‹ › → × −) kommen aus der alten eigenen Schrift. */
const BRAKK=JSON.parse(JSON.stringify(BRAKK_SRC));BRAKK.s.fb={};BRAKK.l.fb={};
function ownFallback(ch,big){const gl=OWN[ch];if(!gl)return null;let r0=-1,r1=-1,w=0;gl.forEach((row,r)=>{if(row&&row.includes('#')){if(r0<0)r0=r;r1=r;w=Math.max(w,row.length);}});if(r0<0)return null;
  const rows=[];for(let r=r0;r<=r1;r++){const row=(gl[r]||'').padEnd(w,'.');if(!big)rows.push(row);else{const d=row.replace(/./g,c=>c+c);rows.push(d,d);}}
  return big?[2*w+3,1,2*(9-r0)+1,rows]:[w+2,1,9-r0,rows];}
function G(F,ch){return F.g[ch]||F.fb[ch]||(F.fb[ch]=ownFallback(ch,F===BRAKK.l))||F.g['?'];}
function fWidth(F,s){let w=0;for(const ch of s)w+=G(F,ch)[0];return w;}
function ownWidth(s){return fWidth(BRAKK.s,s);}
function txtW(s,k){k=k||1;return k>=2?fWidth(BRAKK.l,s)*(k-1):fWidth(BRAKK.s,s);}
function fDraw(g,F,s,x,base){let cx=x;for(const ch of s){const [adv,ox,oy,rows]=G(F,ch);rows.forEach((row,i)=>{for(let c=0;c<row.length;c++)if(row[c]==='#')g.fillRect(cx+ox+c,base-oy+i,1,1);});cx+=adv;}}
/* Stile: Elfenbein mit Kontur und Schatten (wie das Logo), Gold für aktiv, Tinte für Pergament */
const STY={
  ivory:{grad:['#ffffff','#f4ecd8','#d8cdb4','#a89c84'],ol:'#1a1410',sh:'#0a0608'},
  gold:{grad:['#fff6cc','#ffe08a','#f0c66a','#c8963e'],ol:'#1a1410',sh:'#0a0608'},
  flash:{grad:['#ffffff','#ffffff','#fff6cc','#ffe08a'],ol:'#1a1410',sh:'#0a0608'},
  soft:{c:'#d8cdb4',sh:'#0a0608'}, softHi:{c:'#ffe08a',sh:'#0a0608'}, muted:{c:'#9a8f78',sh:'#0a0608'},
  ink:{c:'#3a2614'}, faded:{c:'#8a6e4e'}, inkOl:{c:'#2a1c12',ol:'#efe4c8'}, fadedOl:{c:'#6a5238',ol:'#d8ccb0'}, pale:{c:'#e6dcc4',sh:'#1a1008'}, red:{c:'#9a2a1e'}, parchHi:{c:'#f7ead0'},
  inkTc:{c:'#1d5a80'}, inkMyr:{c:'#a04a14'}, inkTf:{c:'#3d6a1c'},
  facTc:{grad:['#e8fbff','#8fe4ff','#5fb8e0','#3a7fa8'],ol:'#0c0b10',sh:'#050408'},
  facMyr:{grad:['#fff0d8','#ffb060','#e88a3a','#a85a20'],ol:'#0c0b10',sh:'#050408'},
  facTf:{grad:['#f0ffd8','#b8e87a','#8ac04e','#5a8a30'],ol:'#0c0b10',sh:'#050408'},
};
const TXC={};
function textCanvas(s,st,big){const key=(big?'L':'S')+st+'|'+s;if(TXC[key])return TXC[key];const F=big?BRAKK.l:BRAKK.s;
  const tw0=fWidth(F,s),W0=tw0+8,H0=F.asc+F.desc+7,B0=F.asc+3,c=mk(W0,H0),g=c.getContext('2d');g.fillStyle='#fff';fDraw(g,F,s,3,B0);
  const a=g.getImageData(0,0,W0,H0).data,inM=(x,y)=>x>=0&&y>=0&&x<W0&&y<H0&&a[(y*W0+x)*4+3]>0;
  const out=g.createImageData(W0,H0),o=out.data,put=(x,y,h)=>{const k=(y*W0+x)*4,[r,gg,b]=hex(h);o[k]=r;o[k+1]=gg;o[k+2]=b;o[k+3]=255;};
  const S=STY[st]||STY.soft;let t0=H0,t1=0;
  for(let y=0;y<H0;y++)for(let x=0;x<W0;x++){if(inM(x,y)){t0=Math.min(t0,y);t1=Math.max(t1,y);continue;}
    if(S.ol){let n=false;for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++)if(inM(x+i,y+j))n=true;
      if(n)put(x,y,S.ol);else if(S.sh&&(inM(x-2,y-2)||inM(x-1,y-2)||inM(x-2,y-1)))put(x,y,S.sh);}
    else if(S.sh&&inM(x-1,y-1))put(x,y,S.sh);}
  for(let y=0;y<H0;y++)for(let x=0;x<W0;x++)if(inM(x,y)){
    if(S.grad){const f=(y-(B0-F.cap))/F.cap;put(x,y,!inM(x,y-1)?S.grad[0]:f<.5?S.grad[1]:f<.85?S.grad[2]:S.grad[3]);}else put(x,y,S.c);}
  g.clearRect(0,0,W0,H0);g.putImageData(out,0,0);
  return TXC[key]={c,w:tw0,t0,t1,B0};}
/* Text zeichnen: base = Grundlinie; k = 1 normale Schrift, k = 2 hohe Schrift, k = 3 hohe Schrift doppelt (immer ganzzahlig). */
function drawText(g,s,x,base,st,k,align){k=k||1;const big=k>=2,sc=big?k-1:1,T=textCanvas(String(s),st,big);let X=Math.round(x);const w=T.w*sc;
  if(align==='c')X=Math.round(x-w/2);else if(align==='r')X=Math.round(x-w);
  g.drawImage(T.c,X-3*sc,base-T.B0*sc,T.c.width*sc,T.c.height*sc);
  return{x:X,w,top:base-T.B0*sc+T.t0*sc,bot:base-T.B0*sc+(T.t1+1)*sc};}


/** Text in Zeilen umbrechen (Breite in Logikpixeln der kleinen Schrift). */
function wrapText(str,maxW){const words=String(str).split(' '),lines=[];let cur='';for(const w2 of words){const tr=cur?cur+' '+w2:w2;if(ownWidth(tr)>maxW&&cur){lines.push(cur);cur=w2;}else cur=tr;}if(cur)lines.push(cur);return lines;}

export { still, clamp, ease, easeIn, easeOut, easeOutBack, BAYER, dith, hs, hex, mk, shade, OWN, BRAKK, ownWidth, txtW, fWidth, fDraw, STY, textCanvas, drawText, wrapText };
