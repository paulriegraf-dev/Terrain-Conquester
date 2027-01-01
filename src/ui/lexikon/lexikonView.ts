// @ts-nocheck – aus dem Canvas-Prototyp übernommen (Artifact „Lexikon“, Version 16); die Schnittstelle unten ist typisiert.
/**
 * Übersicht (F1), Fassung 10.12.: eine Pixel-Leinwand mit 960×540 Logikpixeln, nur ganzzahlig skaliert; der Rahmen füllt
 * das Fenster, das Layout steht mittig. Reiter: Einheiten, Konter (Ratgeber + Tafel), Grundlagen, Ausbau (Liste),
 * Gelände (Strecke), Eigenheiten (Liste). Bedienung über unsichtbare Knöpfe über der Leinwand (Maus, Tastatur, Fokus,
 * Screenreader-Text). Alle Zahlen kommen aus lexikonData.ts, alle Bilder aus dem Spiel (Sheets, Porträts, Atlanten)
 * und assets/ui/lexikon. Leitfaden: Projekt-Doku „menue-ui-leitfaden.md“.
 */
import { UNIT_SHEETS } from '../../render/hd2d/assets';
import { BAYER, OWN, STY, clamp, dith, drawText, ease, easeIn, easeOut, easeOutBack, fDraw, fWidth, hex, hs, mk, ownWidth, shade, still, textCanvas, txtW, wrapText } from '../pixel/pixelText';
import { PORTRAIT_FILES, sheetImage } from '../unitPortrait';
import { LEX_ASSETS, LEX_EMBLEMS } from './lexikonAssets';

void BAYER; void OWN; void ease; void easeIn; void easeOut; void easeOutBack; void fDraw; void fWidth; void hs; void shade; void still; void textCanvas;

export function createLexikon(root, hooks, data) {
const frame = document.createElement('div');
frame.className = 'lx-frame';
frame.tabIndex = -1;
const cv = document.createElement('canvas');
cv.className = 'lx-canvas';
cv.width = 960;
cv.height = 540;
const box = document.createElement('div');
box.className = 'lx-hits';
frame.append(cv, box);
root.append(frame);
let DATA = data.sheets;
const KON = data.kon, UPS = data.ups, LAND = data.land, TREE = data.tree;
void TREE;
const EMI0 = null; void EMI0;
/* ================= Lexikon: Reiter „Einheiten“ =================
   Bühne 960×540 in logischen Pixeln, ganzzahlig skaliert; der Rahmen füllt das Fenster, der Hintergrund läuft bis zum Rand.
   Aufbau wie im Menü: Holzbalken, an Ketten hängende Tafeln in Nachtblau und Silber, eigene Pixelschrift. */
const FK=['technoclan','myriaden','terraformer'],FSHORT=['tc','myr','tf'],FCOL=['#5fd0ff','#ff9a3c','#9bd65a'],FSTY=['facTc','facMyr','facTf'];
STY.fcTc={c:'#7fdcff',sh:'#050408'};STY.fcMyr={c:'#ffb060',sh:'#050408'};STY.fcTf={c:'#b8e87a',sh:'#050408'};
STY.good={c:'#9be37b',sh:'#050408'};STY.upg={c:'#ffd36a',sh:'#050408'};STY.bad={c:'#ff8a78',sh:'#050408'};STY.chip={c:'#d8d4e8',sh:'#050408'};
const FCS=['fcTc','fcMyr','fcTf'];
let g=cv.getContext('2d');
let LW=960,LH=540,OX=0,OY=0,S=1,t=0,fac=0,sel=null,selT=0,hot='',sub='units',toastT=-9,toastMsg='',ready=false;
const X=v=>OX+v,Y=v=>OY+v;
const UF={},UFE={},WALK={},ATK={},UFEW={},UFEA={},EMI={},AS={},TINT={};
function loadImg(src){return new Promise(r=>{const im=new Image();im.onload=()=>r(im);im.onerror=()=>r(null);im.src=src;});}
/* Stand-Animation je Einheit: Einzelbilder, gemeinsamer Umriss über alle Bilder (damit nichts abgeschnitten wird) */
function prepUnit(u,im,into,row,count){into=into||UF;row=row||0;const c=u.sprite.cell,n=count||u.sprite.idle,flip=!!u.sprite.flip,fr=[];let x0=c,y0=c,x1=0,y1=0;
  for(let i=0;i<n;i++){const f=mk(c,c),q=f.getContext('2d');if(flip){q.translate(c,0);q.scale(-1,1);}q.drawImage(im,i*c,row*c,c,c,0,0,c,c);q.setTransform(1,0,0,1,0,0);const d=q.getImageData(0,0,c,c).data;
    let any=false;for(let y=0;y<c;y++)for(let x=0;x<c;x++)if(d[(y*c+x)*4+3]>0){any=true;x0=Math.min(x0,x);x1=Math.max(x1,x+1);y0=Math.min(y0,y);y1=Math.max(y1,y+1);}if(any)fr.push(f);}if(!fr.length)return;
  const m=Math.max(x1-x0,y1-y0);into[u.unit]={fr,bb:[x0,y0,x1,y1],tile:m<=44?48:m<=60?64:84};}
const all=[];FK.forEach(f=>DATA[f].groups.forEach(gr=>gr.units.forEach(u=>all.push(u))));let loading=null;
function loadAll(){if(loading)return loading;
  const sheet=u=>{const im=sheetImage(u.unit);return im?loadImg(im.src):Promise.resolve(null);};
  loading=Promise.all([
    ...all.map(u=>u.sprite?sheet(u).then(im=>{if(!im)return;prepUnit(u,im,UF,0,u.sprite.idle);prepUnit(u,im,WALK,1,u.sprite.walk);prepUnit(u,im,ATK,2,u.sprite.attack);}):null),
    ...all.filter(u=>u.sprite&&UNIT_SHEETS['units/elite_'+u.unit+'.png']).map(u=>loadImg(UNIT_SHEETS['units/elite_'+u.unit+'.png']).then(im=>{if(!im)return;const c=Math.floor(im.height/3),n=Math.floor(im.width/c),q={unit:u.unit,sprite:{...u.sprite,cell:c}};prepUnit(q,im,UFE,0,n);prepUnit(q,im,UFEW,1,n);prepUnit(q,im,UFEA,2,n);})),
    ...FSHORT.map(k=>loadImg(LEX_EMBLEMS[k]).then(im=>{EMI[k]=im;})),
    ...Object.keys(LEX_ASSETS).map(k=>loadImg(LEX_ASSETS[k]).then(im=>{AS[k]=im;})),
    ...Object.keys(PORTRAIT_FILES).map(k=>loadImg(PORTRAIT_FILES[k]).then(im=>{if(im){POR['p64_'+k]=im;POR['p32_'+k]=half(im);}}))])
  .then(()=>{ready=true;if(!sel)pick(DATA[FK[fac]].groups[0].units[0]);});return loading;}
/* Porträt 2:1 verkleinert (Mittel aus 2×2 Pixeln, Deckkraft gewichtet) – wie im Prototyp */
function half(im){const w=im.width,h=im.height,s=mk(w,h).getContext('2d');s.drawImage(im,0,0);const a=s.getImageData(0,0,w,h).data,c=mk(w>>1,h>>1),q=c.getContext('2d'),o=q.createImageData(w>>1,h>>1),d=o.data;
  for(let y=0;y<h>>1;y++)for(let x=0;x<w>>1;x++){let r=0,gg=0,b=0,al=0;for(const [i,j] of [[0,0],[1,0],[0,1],[1,1]]){const k=((y*2+j)*w+x*2+i)*4,aa=a[k+3];r+=a[k]*aa;gg+=a[k+1]*aa;b+=a[k+2]*aa;al+=aa;}
    const k=(y*(w>>1)+x)*4;if(al>0){d[k]=r/al;d[k+1]=gg/al;d[k+2]=b/al;d[k+3]=al/4;}}
  q.putImageData(o,0,0);return c;}
function pick(u){if(sel===u)return;sel=u;selT=t;}
/* Hellblaue Teile (Licht) in die Fraktionsfarbe umfärben, Metall bleibt grau */
function tinted(key,onlyLight){const k2=key+'|'+fac+'|'+onlyLight;if(TINT[k2])return TINT[k2];const im=AS[key];if(!im)return null;const c=mk(im.width,im.height),q=c.getContext('2d');q.drawImage(im,0,0);
  const d=q.getImageData(0,0,c.width,c.height),a=d.data,[fr,fg,fb]=hex(FCOL[fac]);
  for(let i=0;i<a.length;i+=4){if(!a[i+3])continue;const r=a[i],g2=a[i+1],b=a[i+2],l=(r*.3+g2*.59+b*.11)/255,light=b>r+25&&g2>r+15;
    if(onlyLight&&!light)continue;const m=l<.55?l/.55:1,w=l<.55?0:(l-.55)/.45;a[i]=fr*m*(1-w)+255*w*.9+fr*w*.1;a[i+1]=fg*m*(1-w)+255*w*.9+fg*w*.1;a[i+2]=fb*m*(1-w)+255*w*.9+fb*w*.1;}
  q.putImageData(d,0,0);return TINT[k2]=c;}

/* ---------- Rahmen-Richtungen (zum Vergleich umschaltbar) ----------
   kriegsrat: wie das Menü – Holzbalken, Ketten, Tafeln in Nachtblau mit Silberkante.
   holo:      Hologramm-Tisch – dunkler Grund mit Punktraster, Tafeln als Projektion in der Fraktionsfarbe, Eckwinkel, Abtastlinien.
   schlicht:  ruhig und edel – dunkle Tafeln, feine Goldlinie mit Rauten an den Ecken, viel Luft, keine Aufhängung. */
let THEME='holo';
STY.holoHi={grad:['#ffffff','#dff8ff','#a8e8ff','#6ac8e8'],ol:'#031018',sh:'#020a10'};STY.holo={c:'#bfeaff',sh:'#031018'};STY.holoDim={c:'#5f98b0',sh:'#031018'};
STY.wMuted={c:'#a08a6a',sh:'#050408'};STY.wSoft={c:'#e2d6bc',sh:'#050408'};
const fc=()=>FCOL[fac],rgba=(h,a)=>{const [r,g2,b]=hex(h);return `rgba(${r},${g2},${b},${a})`;};
function mapSt(st){if(THEME==='holo'){if(st==='ivory')return'holoHi';if(st==='soft'||st==='chip')return'holo';if(st==='muted')return'holoDim';}
  if(THEME==='schlicht'){if(st==='muted')return'wMuted';if(st==='soft'||st==='chip')return'wSoft';}return st;}
/* Schrift: fett (wie bisher), schmal (dünne Striche, gleiche Laufweite), gemischt (Titel fett, Text schmal) */
function DT(q,s2,x,b,st,k,al){return drawText(q,s2,x,b,mapSt(st),k,al);}
function beam(){if(THEME!=='kriegsrat')return;const y=Y(90),C=['#120d0a','#4a3020','#6e4a2e','#5a3a24','#4a2e1c','#3a2416','#2a1a10','#120d0a'];C.forEach((c,i)=>{g.fillStyle=c;g.fillRect(0,y+i,LW,1);});
  g.fillStyle='#2e1c10';for(let x=7;x<LW;x+=11+((x*7)%5))g.fillRect(x,y+3+(x%2),2,1);}
function chain(ax,top,end){for(let yy=top,k=0;yy<end;yy+=4,k++){const h=Math.min(5,end-yy);if(k%2===0){g.fillStyle='#1e1b24';g.fillRect(ax-2,yy,5,h);g.fillStyle='#a8a2b0';g.fillRect(ax-1,yy,1,h);g.fillRect(ax+1,yy,1,h);}else{g.fillStyle='#1e1b24';g.fillRect(ax-1,yy,3,h);g.fillStyle='#7a7484';g.fillRect(ax,yy,1,h);}}}
function panel(p,title,ctop){const x=X(p.x),y=Y(p.y),w=p.w,h=p.h;
  if(THEME==='kriegsrat'){const ct=ctop!=null?Y(ctop):Y(98);chain(x+22,ct,y);chain(x+w-22,ct,y);
    g.fillStyle='#07080e';g.fillRect(x-1,y-1,w+2,h+2);g.fillStyle='#151b30';g.fillRect(x,y,w,h);
    g.fillStyle='#c8c4d8';g.fillRect(x,y,w,1);g.fillRect(x,y,1,h);g.fillStyle='#5a5a7a';g.fillRect(x,y+h-1,w,1);g.fillRect(x+w-1,y,1,h);
    g.fillStyle='#3a3f5e';g.fillRect(x+3,y+3,w-6,1);g.fillRect(x+3,y+h-4,w-6,1);
    for(const [cx2,cy2] of [[x+4,y+6],[x+w-6,y+6],[x+4,y+h-6],[x+w-6,y+h-6]]){g.fillStyle='#e4e2f0';g.fillRect(cx2,cy2,2,2);g.fillStyle='#5a5a7a';g.fillRect(cx2+1,cy2+1,1,1);}}
  else if(THEME==='holo'){g.fillStyle=rgba(fc(),.05);g.fillRect(x,y,w,h);g.fillStyle=rgba(fc(),.05);for(let yy=y;yy<y+h;yy+=2)g.fillRect(x,yy,w,1);
    g.fillStyle=rgba(fc(),.28);g.fillRect(x,y,w,1);g.fillRect(x,y+h-1,w,1);g.fillRect(x,y,1,h);g.fillRect(x+w-1,y,1,h);
    g.fillStyle=fc();const L2=12;for(const [cx2,cy2,dx,dy] of [[x,y,1,1],[x+w-1,y,-1,1],[x,y+h-1,1,-1],[x+w-1,y+h-1,-1,-1]]){g.fillRect(dx>0?cx2:cx2-L2+1,cy2,L2,1);g.fillRect(dx>0?cx2:cx2-L2+1,cy2+dy,L2,1);g.fillRect(cx2,dy>0?cy2:cy2-L2+1,1,L2);g.fillRect(cx2+dx,dy>0?cy2:cy2-L2+1,1,L2);}}
  else{g.fillStyle='#07060a';g.fillRect(x-1,y-1,w+2,h+2);g.fillStyle='#131017';g.fillRect(x,y,w,h);g.fillStyle='#2a2430';g.fillRect(x,y,w,1);g.fillRect(x,y+h-1,w,1);g.fillRect(x,y,1,h);g.fillRect(x+w-1,y,1,h);
    g.fillStyle='rgba(200,150,62,.45)';g.fillRect(x+4,y+4,w-8,1);g.fillRect(x+4,y+h-5,w-8,1);g.fillRect(x+4,y+4,1,h-8);g.fillRect(x+w-5,y+4,1,h-8);
    g.fillStyle='#e8c070';for(const [cx2,cy2] of [[x+4,y+4],[x+w-5,y+4],[x+4,y+h-5],[x+w-5,y+h-5]]){g.fillRect(cx2-1,cy2,3,1);g.fillRect(cx2,cy2-1,1,3);}}
  if(title)DT(g,title,x+12,y+(THEME==='schlicht'?20:18),'muted',1);}
function cord(x0,x1,y){if(THEME==='holo'){g.fillStyle=fc();g.fillRect(x0,y,x1-x0,2);g.fillStyle='#ffffff';g.fillRect(x0,y,2,2);g.fillRect(x1-2,y,2,2);return;}
  if(THEME==='schlicht'){g.fillStyle='#c8963e';g.fillRect(x0,y+1,x1-x0,1);const m=Math.round((x0+x1)/2);g.fillStyle='#e8c070';g.fillRect(m-1,y,3,1);g.fillRect(m-1,y+2,3,1);g.fillRect(m-2,y+1,5,1);return;}
  for(let x=x0;x<x1;x++){g.fillStyle=(x>>1)%2?'#e8c070':'#8a5a26';g.fillRect(x,y,1,2);}}
function frameBox(x,y,w,h,mode){
  if(THEME==='holo'){g.fillStyle=rgba(fc(),mode==='sel'?.16:.04);g.fillRect(x,y,w,h);g.fillStyle=mode==='sel'?fc():mode==='hot'?rgba(fc(),.8):rgba(fc(),.3);
    g.fillRect(x,y,w,1);g.fillRect(x,y+h-1,w,1);g.fillRect(x,y,1,h);g.fillRect(x+w-1,y,1,h);if(mode==='sel'){g.fillStyle='#ffffff';g.fillRect(x,y,3,1);g.fillRect(x,y,1,3);g.fillRect(x+w-3,y+h-1,3,1);g.fillRect(x+w-1,y+h-3,1,3);}return;}
  if(THEME==='schlicht'){g.fillStyle='#07060a';g.fillRect(x-1,y-1,w+2,h+2);g.fillStyle=mode==='sel'?'#1e1a16':'#0e0c12';g.fillRect(x,y,w,h);
    g.fillStyle=mode==='sel'?'#e8c070':mode==='hot'?'#8a7a5a':'#2e2834';g.fillRect(x,y,w,1);g.fillRect(x,y+h-1,w,1);g.fillRect(x,y,1,h);g.fillRect(x+w-1,y,1,h);return;}
  g.fillStyle='#07080e';g.fillRect(x-1,y-1,w+2,h+2);g.fillStyle=mode==='sel'?'#2a2a1c':'#0e1220';g.fillRect(x,y,w,h);
  const hi=mode==='sel'?'#ffe08a':mode==='hot'?'#e4e2f0':'#8a8aa8',lo=mode==='sel'?'#c8963e':'#3a3a55';
  g.fillStyle=hi;g.fillRect(x,y,w,1);g.fillRect(x,y,1,h);g.fillStyle=lo;g.fillRect(x,y+h-1,w,1);g.fillRect(x+w-1,y,1,h);}
function chip(x,base,text,st,border){const w=ownWidth(text)+10;
  if(THEME==='holo'){g.fillStyle=rgba(fc(),.08);g.fillRect(x,base-10,w,13);g.fillStyle=border?fc():rgba(fc(),.45);g.fillRect(x,base-10,w,1);g.fillRect(x,base+2,w,1);g.fillRect(x,base-10,1,13);g.fillRect(x+w-1,base-10,1,13);}
  else if(THEME==='schlicht'){g.fillStyle='#1a161e';g.fillRect(x,base-10,w,13);g.fillStyle=border||'#4a3e30';g.fillRect(x,base+2,w,1);g.fillRect(x,base-10,w,1);}
  else{g.fillStyle='#07080e';g.fillRect(x-1,base-11,w+2,15);g.fillStyle='#1d2542';g.fillRect(x,base-10,w,13);g.fillStyle=border||'#6a6a88';g.fillRect(x,base-10,w,1);g.fillRect(x,base-10,1,13);g.fillRect(x+w-1,base-10,1,13);g.fillRect(x,base+2,w,1);}
  DT(g,text,x+5,base,st,1);return w;}
/* Chip mit Waffensymbol (16 px) davor; Überfahren erklärt die Waffenart */
function wChip(hits,id,x,base,text,st,border){if(!WKEY[text]||!AS['w16_'+WKEY[text]])return chip(x,base,text,st,border);const im=AS['w16_'+WKEY[text]],hv=hot===id;
  if(hv){g.fillStyle=rgba(fc(),.25);g.fillRect(x-1,base-13,18,18);}g.drawImage(im,x,base-12);const w=chip(x+18,base,text,hv?'softHi':st,border);
  hits.push({id,x,y:base-13,w:w+18,h:18,label:WTIP[text]||text,click:()=>{},enter:()=>{hot=id;BD.detail=WTIP[text]||text;},leave:()=>{if(hot===id){hot='';BD.detail=null;}}});return w+18;}
function bolt(x,y,col){g.fillStyle=col;[[2,0],[1,1],[2,1],[0,2],[1,2],[2,2],[3,2],[1,3],[2,3],[1,4],[0,5]].forEach(([a,b])=>g.fillRect(x+a,y+b,1,1));}

/* ---------- Kopfzeile: Titel, Fraktionen (Wappen aus den Bannern), Reiter ---------- */
const SUBS=[['units','Einheiten'],['counter','Konter'],['basics','Grundlagen'],['build','Ausbau'],['terrain','Gelände'],['traits','Eigenheiten']];
function header(hits){DT(g,'Übersicht',X(16),Y(42),'ivory',2);
  const names=FK.map(f=>DATA[f].name),ws=names.map(n=>64+10+txtW(n,2)),gap=18,tw=ws.reduce((a,b)=>a+b,0)+gap*2;let x=Math.round(LW/2-tw/2);
  FK.forEach((f,i)=>{const on=fac===i,hv=hot==='fac'+i,ex=x,ey=Y(4);frameBox(ex-1,ey-1,66,66,on?'sel':hv?'hot':'');const em=EMI[FSHORT[i]];
    if(em){g.drawImage(em,ex,ey);if(!on){g.globalAlpha=hv?.25:.55;g.fillStyle='#05070b';g.fillRect(ex,ey,64,64);g.globalAlpha=1;}}
    DT(g,names[i],ex+74,Y(44),on?FSTY[i]:hv?'soft':'muted',2);if(on)cord(ex+74,ex+74+txtW(names[i],2),Y(49));
    hits.push({id:'fac'+i,x:ex,y:ey,w:ws[i],h:64,label:'Fraktion '+names[i],click:()=>{if(fac!==i){fac=i;pick(DATA[f].groups[0].units[0]);}}});x+=ws[i]+gap;});
  const hc=hot==='close',bc=DT(g,'Schließen',X(944)-34,Y(40),hc?'gold':'muted',1,'r');frameBox(X(944)-28,Y(29),28,14,hc?'hot':'');DT(g,'Esc',X(944)-14,Y(40),hc?'gold':'muted',1,'c');
  hits.push({id:'close',x:bc.x-4,y:Y(26),w:X(944)-bc.x+4,h:20,label:'Übersicht schließen',click:()=>hooks.close()});
  let sx=X(16);SUBS.forEach(([id,lab])=>{const on=sub===id,hv=hot==='sub'+id,b=DT(g,lab,sx,Y(88),on?'gold':hv?'soft':'muted',1);if(on)cord(b.x,b.x+b.w,Y(92));
    hits.push({id:'sub'+id,x:b.x-4,y:Y(77),w:b.w+8,h:16,label:'Reiter '+lab,click:()=>{if(id==='units'||id==='counter'||id==='basics'||id==='build'||id==='terrain'||id==='traits'){sub=id;hot='';BD.detail=null;hcell=null;}else toast('Reiter „'+lab+'“ wird als Nächstes neu gestaltet');}});sx+=b.w+22;});
  const VSW=(cur,set,opts)=>{let bx=X(840)-opts.reduce((a,[k,l])=>a+ownWidth(l)+18,0);opts.forEach(([k,lab])=>{const on=cur===k,id='vs'+k+lab,hv=hot===id,w=ownWidth(lab)+14;frameBox(bx,Y(77),w,16,on?'sel':hv?'hot':'');DT(g,lab,bx+7,Y(89),on?'gold':hv?'soft':'muted',1);
    hits.push({id,x:bx,y:Y(77),w,h:16,label:'Darstellung '+lab,click:()=>{set(k);hot='';BD.detail=null;}});bx+=w+4;});};
  if(sub==='counter'){let bx=X(700);[['rat','Ratgeber'],['tab','Tafel']].forEach(([k,lab])=>{const on=ksub===k,id='ks'+k,hv=hot===id,w=ownWidth(lab)+14;frameBox(bx,Y(77),w,16,on?'sel':hv?'hot':'');DT(g,lab,bx+7,Y(89),on?'gold':hv?'soft':'muted',1);
    hits.push({id,x:bx,y:Y(77),w,h:16,label:'Ansicht '+lab,click:()=>{ksub=k;hot='';BD.detail=null;hcell=null;}});bx+=w+4;});}
  {const hf=hot==='full',fb=DT(g,document.fullscreenElement?'Fenster':'Vollbild (F)',X(944),Y(88),hf?'gold':'muted',1,'r'),ix=fb.x-16;frameBox(ix,Y(78),11,11,hf?'hot':'');g.fillStyle=hf?'#ffe08a':rgba(fc(),.9);
    g.fillRect(ix+2,Y(80),3,1);g.fillRect(ix+2,Y(80),1,3);g.fillRect(ix+6,Y(86),3,1);g.fillRect(ix+8,Y(84),1,3);hits.push({id:'full',x:ix-2,y:Y(74),w:fb.x+fb.w-ix+4,h:20,label:'Vollbild umschalten',click:toggleFull});}
  if(t-toastT<2.4){g.globalAlpha=clamp((2.4-(t-toastT))*2,0,1);DT(g,toastMsg,X(780),Y(88),'softHi',1,'r');g.globalAlpha=1;}}
function toast(m){toastMsg=m;toastT=t;}

/* ---------- Links: Einheiten nach Fabrik, jede Figur ganz zu sehen (Tafelgröße nach Umriss: 48, 64 oder 84) ---------- */
let LEFT={x:12,y:106,w:372,h:426},MID={x:396,y:106,w:268,h:248},RIGHT={x:676,y:106,w:272,h:248},BOT={x:396,y:362,w:552,h:170},TZ=1;
/* Aufteilung aus der Fenstergröße (logische Pixel): links die Liste, rechts oben Vorschau und Werte, darunter der Ausbau.
   Ist genug Platz, werden Kacheln und Figuren ganzzahlig größer (TZ = 2). */
function doLayout(){const M=12,top=106,H=LH-top-8;
  const fitsZ2=f=>{const L0=LEFT;LEFT={x:M,y:top,w:Math.round(clamp(LW*.36,372,760)),h:H};TZ=2;const L2=listLayout(f);const hh=Math.max(...L2.map(gr=>gr.y+12+Math.max(...gr.tiles.map(q=>q.T))));LEFT=L0;return hh<=H-24;};
  const lw=Math.round(clamp(LW*.36,372,760));TZ=1;LEFT={x:M,y:top,w:lw,h:H};
  if(LW>=1300&&LH>=760&&FK.every(fitsZ2)){TZ=2;}else{TZ=1;LEFT.w=Math.round(clamp(LW*.3,372,560));}
  LEFT={x:M,y:top,w:TZ===2?lw:LEFT.w,h:H};
  const x0=LEFT.x+LEFT.w+12,RW=LW-x0-M,bh=Math.max(170,Math.round(H*.34)),th=H-bh-8;
  MID={x:x0,y:top,w:Math.round(Math.max(268,RW*.5)),h:th};RIGHT={x:x0+MID.w+12,y:top,w:RW-MID.w-12,h:th};BOT={x:x0,y:top+th+8,w:RW,h:bh};}
function listLayout(f){const groups=DATA[f].groups,out=[],W=LEFT.w-24;let x=0,y=0,rowH=0;
  for(const gr of groups){const tiles=gr.units.map(u=>({u,T:82*TZ-(TZ-1)*2})),gw=Math.max(ownWidth(gr.name)+8,tiles.reduce((a,b)=>a+b.T+4,0)-4),gh=12+Math.max(...tiles.map(q=>q.T));
    if(x>0&&x+gw>W){x=0;y+=rowH+4;rowH=0;}
    out.push({name:gr.name,x,y,w:gw,tiles});let tx=x;tiles.forEach(q=>{q.x=tx;q.y=y+12;tx+=q.T+4;});x+=gw+6;rowH=Math.max(rowH,gh);}
  return out;}
function leftList(hits){panel(LEFT,'');const L2=listLayout(FK[fac]),ox=X(LEFT.x+12),oy=Y(LEFT.y+12);let hovU=null;
  for(const gr of L2){DT(g,gr.name,ox+gr.x,oy+gr.y+9,'muted',1);g.fillStyle='#3a3a55';g.fillRect(ox+gr.x+ownWidth(gr.name)+4,oy+gr.y+5,Math.max(0,gr.w-ownWidth(gr.name)-4),1);
    for(const q of gr.tiles){const u=q.u,R=UF[u.unit],id='u_'+u.unit,on=sel===u,hv=hot===id,x=ox+q.x,y=oy+q.y;
      frameBox(x,y,q.T,q.T,on?'sel':hv?'hot':'');
      if(on){g.globalAlpha=.18+.06*Math.sin(t*4);g.fillStyle=FCOL[fac];g.fillRect(x+1,y+1,q.T-2,q.T-2);g.globalAlpha=1;}
      if(R){const [bx0,by0,bx1,by1]=R.bb,fr=R.fr[((t*8)|0)%R.fr.length];g.fillStyle='rgba(0,0,0,.35)';g.fillRect(x+Math.round(q.T*.2),y+q.T-4,Math.round(q.T*.6),2);
        const z=TZ,cw=fr.width;g.drawImage(fr,0,0,cw,cw,x+Math.round((q.T-(bx1-bx0)*z)/2)-bx0*z,y+q.T-3-by1*z,cw*z,cw*z);}
      if(hv)hovU=u;hits.push({id,x,y,w:q.T,h:q.T,label:u.name,click:()=>pick(u)});}}
}

/* ---------- Mitte: Vorschau mit Stand-Animation (ganzzahlig vergrößert), Name, Herkunft, Merkmale, Rolle ---------- */
function fitLines(str,w,max){const L=wrapText(str,w).map(l=>{if(ownWidth(l)<=w)return l;let c=l;while(c.length>1&&ownWidth(c+'.')>w)c=c.slice(0,-1);return c+'.';});if(L.length<=max)return{lines:L,cut:false};const out=L.slice(0,max);let l=out[max-1];while(l&&ownWidth(l+' ...')>w)l=l.slice(0,l.lastIndexOf(' ')>0?l.lastIndexOf(' '):l.length-1);out[max-1]=(l||'')+' ...';return{lines:out,cut:true};}
function splitName(n,maxW,k){if(txtW(n,k)<=maxW)return[n];let best=null;for(let i=1;i<n.length;i++){const c=n[i-1];if(c==='-'||c===' '){const a=n.slice(0,i).trim(),b=n.slice(i).trim();
  const m=Math.max(txtW(a,k),txtW(b,k));if(!best||m<best.m)best={a,b,m};}}return best?[best.a,best.b]:[n];}
/* Bewegung der Vorschau: Stand, Laufen, Angriff (rechts oben über der Figur) */
let ANIM='idle';
const ANIMS=[['idle','Stand'],['walk','Laufen'],['attack','Angriff']];
function animSwitch(hits,xr,base){let x=xr;for(let i=ANIMS.length-1;i>=0;i--){const [k,lab]=ANIMS[i],id='an_'+k,on=ANIM===k,hv=hot===id,b=DT(g,lab,x,base,on?'gold':hv?'soft':'muted',1,'r');if(on)cord(b.x,b.x+b.w,base+3);
  hits.push({id,x:b.x-3,y:base-11,w:b.w+6,h:16,label:'Bewegung '+lab,click:()=>{ANIM=k;}});x=b.x-10;}}
function mid(hits){panel(MID,'');const u=sel;if(!u)return;const x=X(MID.x+12),w=MID.w-24;let y=Y(MID.y+14);
  const k2=txtW(u.name,2)<=w||splitName(u.name,w,2).every(s=>txtW(s,2)<=w)?2:1,lines=splitName(u.name,w,k2);
  lines.forEach(l=>{y+=k2===2?18:12;DT(g,l,x,y,'ivory',k2);});
  y+=14;DT(g,u.source,x,y,FCS[fac],1);
  y+=18;const hdTop=Y(MID.y+14);let cx=x;for(const tg of u.tags.filter(q=>!/Modelle?$/.test(q.text))){const isW=!!WKEY[tg.text],tw=ownWidth(tg.text)+10+(isW?18:0);if(cx+tw>x+w){cx=x;y+=19;}cx+=wChip(hits,'tg_'+tg.text,cx,y,tg.text,tg.armor?'softHi':'chip',tg.armor?'#c8963e':null)+4;}
  const RF=fitLines(u.role,w,3),roleL=RF.lines,roleTop=Y(MID.y+MID.h-10)-roleL.length*12;roleL.forEach((l,i)=>DT(g,l,x,roleTop+10+i*12,hot==='role'?'softHi':'soft',1));
  if(RF.cut)hits.push({id:'role',x,y:roleTop,w,h:roleL.length*12+2,label:u.role,click:()=>{},enter:()=>{hot='role';BD.detail=u.role;},leave:()=>{if(hot==='role'){hot='';BD.detail=null;}}});
  // Bühne zwischen Merkmalen und Rolle, Figur ganzzahlig vergrößert (2× oder 3×)
  const el=upg(u).elite,R=(ANIM==='walk'?(el&&UFEW[u.unit])||WALK[u.unit]:ANIM==='attack'?(el&&UFEA[u.unit])||ATK[u.unit]:null)||(el&&UFE[u.unit])||UF[u.unit];if(!R)return;const top=Math.max(y+8,hdTop+86),bot=Y(MID.y+MID.h-10)-36-4,sh=bot-top,[bx0,by0,bx1,by1]=R.bb,bw=bx1-bx0,bh=by1-by0;
  const PD=holoPad(Math.round(bw/2)+5),cxs=X(MID.x+MID.w/2);let k=1;
  // ein Maßstab für alle Einheiten (nach der größten Figur), damit die Größen untereinander stimmen
  const BB=Object.values(UF).reduce((m,q)=>[Math.max(m[0],q.bb[2]-q.bb[0]),Math.max(m[1],q.bb[3]-q.bb[1])],[0,0]);
  for(let kk=4;kk>=1;kk--){const need=BB[1]*kk+12*kk,wide=(BB[0]+12)*kk;if(need<=sh-2&&wide<=w-8){k=kk;break;}}
  animSwitch(hits,x+w,top+10);
  const gy=bot-PD.ry*k-1,p=clamp((t-selT)/.25,0,1),fr=R.fr[((t*(ANIM==='idle'?8:10))|0)%R.fr.length];
  const glow=g.createRadialGradient(cxs,gy-bh*k/2,4,cxs,gy-bh*k/2,Math.max(bw,bh)*k*.8);const [r,gg,b]=hex(FCOL[fac]);glow.addColorStop(0,`rgba(${r},${gg},${b},.22)`);glow.addColorStop(1,`rgba(${r},${gg},${b},0)`);
  g.fillStyle=glow;g.fillRect(X(MID.x+2),top,MID.w-4,sh);
  if(THEME==='holo'){g.drawImage(PD.c,0,0,PD.c.width,PD.c.height,Math.round(cxs-PD.rx*k-k/2),gy-PD.ry*k,PD.c.width*k,PD.c.height*k);
    }
  else for(let i=-1;i<=1;i++){const ew=Math.round(bw*k*.5)+8-Math.abs(i)*6;g.fillStyle=i?'#0a0c16':'#05060c';g.fillRect(cxs-ew,gy+i,ew*2,1);}
  g.globalAlpha=p*(THEME==='holo'?(.86+.1*Math.sin(t*23)*Math.sin(t*7)):1);const dx=Math.round(cxs-(bx0+bw/2)*k),dy=gy-by1*k+Math.round((1-p)*6);g.drawImage(fr,0,0,u.sprite.cell,u.sprite.cell,dx,dy,u.sprite.cell*k,u.sprite.cell*k);
  if(THEME==='holo'){const cs=u.sprite.cell*k,tmp=SCAN.c.width===cs?SCAN.c:(SCAN.c=mk(cs,cs)),q=tmp.getContext('2d');q.imageSmoothingEnabled=false;q.clearRect(0,0,cs,cs);q.drawImage(fr,0,0,cs,cs);
    q.globalCompositeOperation='source-atop';q.fillStyle=fc();for(let yy=0;yy<cs;yy+=2)q.fillRect(0,yy,cs,1);q.globalCompositeOperation='source-over';g.globalAlpha=.14;g.drawImage(tmp,dx,dy);}g.globalAlpha=1;}
/* Holo-Plattform passend zur Figur: Ellipse, Breite nach dem Umriss der Einheit (statt fester Projektor-Grafik) */
const PAD={};
function holoPad(rx){rx=Math.max(10,rx);const key=rx+'|'+fac;if(PAD[key])return PAD[key];const ry=Math.max(3,Math.round(rx*.3)),W=rx*2+1,H=ry*2+1,c=mk(W,H),q=c.getContext('2d'),id=q.createImageData(W,H),d=id.data,[r,gg,b]=hex(fc());
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const nx=(x-rx)/(rx+.5),ny=(y-ry)/(ry+.5),e=nx*nx+ny*ny;if(e>1)continue;let a,wm=0;
    if(e>.74){a=y>=ry?235:170;wm=.45;}else if(e>.3&&e<.42){a=140;wm=.2;}else if(e<.06){a=150;wm=.6;}else a=dith(x,y,.5)?70:42;
    const k=(y*W+x)*4;d[k]=r+(255-r)*wm;d[k+1]=gg+(255-gg)*wm;d[k+2]=b+(255-b)*wm;d[k+3]=a;}
  q.putImageData(id,0,0);return PAD[key]={c,rx,ry};}
const SCAN={c:mk(1,1)};const PLATE=new Map();
function plate(c){let p=PLATE.get(c);if(p)return p;const h=30;p=mk(c.width,h);const q=p.getContext('2d');q.drawImage(c,0,0);q.globalCompositeOperation='destination-in';const gr=q.createLinearGradient(0,h-8,0,h);gr.addColorStop(0,'rgba(0,0,0,1)');gr.addColorStop(1,'rgba(0,0,0,0)');q.fillStyle=gr;q.fillRect(0,0,c.width,h);PLATE.set(c,p);return p;}

/* ---------- Rechts: Werte als Netzdiagramm (Einheit gefüllt, Schnitt der Fraktion gestrichelt), darunter Wirkung ---------- */
const POLY={};
function radarFill(key,pts,col,w,h,ox,oy){if(POLY[key])return POLY[key];const c=mk(w,h),q=c.getContext('2d'),[r,gg,b]=hex(col),id=q.createImageData(w,h),d=id.data;
  const inside=(x,y)=>{let s2=false;for(let i=0,j=pts.length-1;i<pts.length;j=i++){const [xi,yi]=pts[i],[xj,yj]=pts[j];if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)s2=!s2;}return s2;};
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(inside(x+ox+.5,y+oy+.5)){const k=(y*w+x)*4;d[k]=r;d[k+1]=gg;d[k+2]=b;d[k+3]=dith(x,y,.5)?120:70;}
  q.putImageData(id,0,0);return POLY[key]=c;}
function line(x0,y0,x1,y1,col,dash){x0=Math.round(x0);y0=Math.round(y0);x1=Math.round(x1);y1=Math.round(y1);const dx=Math.abs(x1-x0),dy=-Math.abs(y1-y0),sx=x0<x1?1:-1,sy=y0<y1?1:-1;let e=dx+dy,n=0;g.fillStyle=col;
  for(;;){if(!dash||(n>>1)%2===0)g.fillRect(x0,y0,1,1);n++;if(x0===x1&&y0===y1)break;const e2=2*e;if(e2>=dy){e+=dy;x0+=sx;}if(e2<=dx){e+=dx;y0+=sy;}}}
function right(){panel(RIGHT,'Werte');const u=sel;if(!u)return;const R=Math.max(46,Math.min(Math.round((RIGHT.w-176)/2),Math.round((RIGHT.h-118-WROWS*16)/2))),cx=X(RIGHT.x+Math.round(RIGHT.w/2)),cy=Y(RIGHT.y+30+R+12),N=u.bars.length,ang=i=>-Math.PI/2+i*2*Math.PI/N;
  const P=(i,v)=>[cx+Math.cos(ang(i))*R*v,cy+Math.sin(ang(i))*R*v];
  for(const ring of [.25,.5,.75,1]){for(let i=0;i<N;i++){const a=P(i,ring),b=P((i+1)%N,ring);line(a[0],a[1],b[0],b[1],THEME==='holo'?rgba(fc(),ring===1?.6:.25):THEME==='schlicht'?(ring===1?'#6a5a40':'#2e2834'):(ring===1?'#6a6a88':'#33334d'),ring!==1);}}
  for(let i=0;i<N;i++){const a=P(i,1);line(cx,cy,a[0],a[1],'#33334d',true);}
  // Schnitt der Fraktion
  const fu=DATA[FK[fac]].groups.flatMap(gr=>gr.units),avg=u.bars.map((_,i)=>fu.reduce((s2,x)=>s2+x.bars[i].filled,0)/fu.length/12);
  for(let i=0;i<N;i++){const a=P(i,avg[i]),b=P((i+1)%N,avg[(i+1)%N]);line(a[0],a[1],b[0],b[1],'#8a8aa8',true);}
  // Einheit, wächst beim Wechsel auf
  const p=easeOut(clamp((t-selT)/.35,0,1)),vals=u.bars.map(b=>Math.max(.06,b.filled/12)*p),pts=vals.map((v,i)=>P(i,v));
  const key=u.unit+'|'+Math.round(p*12)+'|'+fac;const ox=cx-R-2,oy=cy-R-2;g.drawImage(radarFill(key,pts,FCOL[fac],2*R+5,2*R+5,ox,oy),ox,oy);
  for(let i=0;i<N;i++){const a=pts[i],b=pts[(i+1)%N];line(a[0],a[1],b[0],b[1],FCOL[fac]);}
  const UP=upActive(u)?upStat(u):null;
  if(UP){const mr=Math.max(...all.map(q=>(UPS[q.unit]||{base:{range:0}}).base.range))||1,v2=vals.map((v,i)=>i===0?Math.min(1.2,v*UP.life):i===1?Math.min(1.2,v*UP.fire):i===2?Math.min(1.2,v+UP.range/mr):v),p2=v2.map((v,i)=>P(i,v));
    const key2=u.unit+'|up|'+v2.map(v=>Math.round(v*50)).join(',');g.drawImage(radarFill(key2,p2,'#ffd36a',2*R+5+Math.round(R*.4),2*R+5+Math.round(R*.4),ox-Math.round(R*.2),oy-Math.round(R*.2)),ox-Math.round(R*.2),oy-Math.round(R*.2));
    for(let i=0;i<N;i++){const a=p2[i],b=p2[(i+1)%N];line(a[0],a[1],b[0],b[1],'#ffd36a');}}
  pts.forEach(([x,y])=>{g.fillStyle='#07080e';g.fillRect(Math.round(x)-2,Math.round(y)-2,5,5);g.fillStyle='#ffffff';g.fillRect(Math.round(x)-1,Math.round(y)-1,3,3);});
  // Beschriftung außen: Wert groß, Name klein
  u.bars.forEach((b,i)=>{const a=ang(i),lx=cx+Math.cos(a)*(R+16),ly=cy+Math.sin(a)*(R+14),al=Math.abs(Math.cos(a))<.3?'c':Math.cos(a)>0?'l':'r';
    const ax=al==='l'?lx-4:al==='r'?lx+4:lx,top=Math.sin(a)<-.5;DT(g,b.label,ax,Math.round(ly+(top?-6:4)),'muted',1,al);const tb=DT(g,b.text,ax,Math.round(ly+(top?6:16)),'gold',1,al);
    if(UP){const r=i===0?UP.life:i===1?UP.fire:1,rg=i===2?UP.range:0;if(r>1.005||rg>0){const s2=rg>0?'+'+String(rg).replace('.',','):pct(r);DT(g,s2,ax,Math.round(ly+(top?18:28)),'upg',1,al);}}});
  // Legende
  const ly2=Y(RIGHT.y+RIGHT.h-12)-(WROWS-1)*16-18;g.fillStyle=FCOL[fac];g.fillRect(X(RIGHT.x+12),ly2-5,8,3);const lg1=DT(g,'Einheit',X(RIGHT.x+24),ly2,'soft',1),lgx=lg1.x+lg1.w+14;
  for(let x=0;x<8;x+=2){g.fillStyle='#8a8aa8';g.fillRect(lgx+x,ly2-4,1,1);}const lg2=DT(g,UP?'Schnitt':'Fraktionsschnitt',lgx+12,ly2,'soft',1);
  if(UP){const ux=lg2.x+lg2.w+12;g.fillStyle='#ffd36a';g.fillRect(ux,ly2-5,8,3);DT(g,'Ausbau',ux+12,ly2,'upg',1);}
  // Wirkung
  const WL=wirkLayout(u);let y=Y(RIGHT.y+RIGHT.h-12)-(WROWS-1)*16,x=X(RIGHT.x+12);
  WL.forEach(r=>{DT(g,r.label,x,y+r.row*16,r.st,1);r.chips.forEach(c=>chip(x+c.x,y+c.row*16,c.t,'chip'));});}
/* stark/schwach gegen: Beschriftung links, Chips umbrechen innerhalb der Tafel */
const WLAB=()=>Math.max(ownWidth('stark gegen'),ownWidth('schwach gegen'))+8;
function wirkLayout(u){const out=[],lw=WLAB(),av=RIGHT.w-24;let row=0;
  [['stark gegen','good',u.strong],['schwach gegen','bad',u.weak]].forEach(([label,st,list])=>{if(!list.length)return;const r={label,st,row,chips:[]};let cx=lw;
    list.forEach(t2=>{const cw=ownWidth(t2)+10;if(cx>lw&&cx+cw>av){cx=lw;row++;}r.chips.push({t:t2,x:cx,row});cx+=cw+4;});out.push(r);row++;});
  out.rows=row;return out;}
let WROWS=2;

/* ---------- Unten: Ausbau als Weg – Fabrik-Ausbau (Kette I → II → III), Spezialisierung der Einheit, Schlussstein ab dem Zeit-Tor ---------- */
/* ---------- Unten: Ausbau zum Ausprobieren (Nutzer 10.12.) – egal ob Fabrik oder fraktionsweit: alles, was diese Einheit
   stärker macht, als Schalter. Kampfwerte I–III mit den genauen Schritten; das Netzdiagramm zeigt den Zuwachs in Gold,
   das Eliteprogramm auch die Elite-Figur. ---------- */
let UPG={unit:null,lvl:0,elite:false,trick:false,key:false};
function upg(u){if(UPG.unit!==u.unit)UPG={unit:u.unit,lvl:0,elite:false,trick:false,key:false};return UPG;}
function upActive(u){const s=upg(u);return s.lvl>0||s.elite;}
function upStat(u){const d=UPS[u.unit],s=upg(u);let fire=1,life=1,range=0;
  if(d&&d.chain&&s.lvl>0){const st=d.chain.steps[s.lvl-1].stat;fire=d.base.effFire?st.effFire/d.base.effFire:1;life=st.effHp/d.base.effHp;range=st.range-d.base.range;}
  if(d&&s.elite&&d.elite)life*=d.elite.hp;return{fire,life,range};}
const pct=r=>'+'+Math.round((r-1)*100)+' %';
function fxText(fx){const o=[],P=v=>Math.round((v-1)*100)+' %';if(fx.strength)o.push('Stärke +'+fx.strength);if(fx.ap)o.push('Durchschlag +'+fx.ap);if(fx.hit)o.push('Treffen +'+fx.hit);if(fx.damage&&fx.damage!==1)o.push('Schaden +'+P(fx.damage));
  if(fx.heal&&fx.heal!==1)o.push('Heilung +'+P(fx.heal));if(fx.toughness)o.push('Widerstand +'+fx.toughness);if(fx.save)o.push('Rüstung +'+fx.save);if(fx.hp&&fx.hp!==1)o.push('Leben +'+P(fx.hp));return o.join(', ');}
const SHORT={"T": {"sniper": "Im Stand Reichweite +1", "plasma": "Getroffene 1 s langsamer", "nanomedic": "Springt zu Verletzten", "hoverscout": "Markiert Ziel: alle treffen besser", "battery": "Treffer springen weiter", "gunner": "Dauerfeuer wird schneller", "colossus": "Bricht Wälle doppelt so schnell", "drone": "Letzter Biss mit doppeltem Schaden", "bomber": "Kurz vor dem Ziel +60 % Tempo", "hound": "Hält Gegner 5 s sichtbar", "myrcannon": "Säure: Gegner −1 Rüstung", "catapult": "Verspotter fliegen weiter", "sphere": "In Bewegung −20 % Schaden", "wardMeadow": "Auf Wiese +20 % Tempo", "wardForest": "Im Wald −25 % Schaden", "wardMud": "Zieht heran, bremst länger", "wardSnow": "Angreifer werden langsamer", "wardRubble": "Im Stand Rüstung +1 (bis +2)"}, "K": {"sniper": "Schuss durch alles auf einer Linie", "plasma": "Getroffene brennen weiter", "nanomedic": "Baut Gefallene wieder auf", "hoverscout": "Orbitalschlag auf die dichteste Gruppe", "battery": "Schießt doppelt so weit", "gunner": "Beschuss von vorn prallt ab", "colossus": "Fährt durch Infanterie und Wälle", "drone": "Drohnen verschmelzen zum Rammbock", "bomber": "Volle Explosion oder Mine", "hound": "Alle Myriaden der Lane in Todeswut", "myrcannon": "Drohnen-Paket hinter die Front", "catapult": "Wirft zwei Verspotter", "sphere": "Zerfällt in zwei kleinere Sphären", "wardMeadow": "Verletzte heilen hinter der Front", "specialMeadow": "Verletzte heilen hinter der Front", "wardForest": "Wurzeln halten Getroffene fest", "specialForest": "Wurzeln halten Getroffene fest", "wardMud": "Voll Verschlammte versinken", "specialMud": "Voll Verschlammte versinken", "wardSnow": "Vereiste nehmen mehr Schaden", "specialSnow": "Vereiste nehmen mehr Schaden", "wardRubble": "Treffer erschüttern die Umgebung", "specialRubble": "Treffer erschüttern die Umgebung"}, "B": {"Gelege": "Brut fasst 8 statt 6 Verbände", "Recycling": "Fällt ein Verband: 4 Drohnen", "Brutofen": "Battlesphären 20 % schneller", "Erntezeit": "Wächter kommen 25 % schneller", "Wurzelwerk": "Mehr Naturspeicher"}};
const shortTxt=t=>{const c=String(t).split(/[,;(]| – | — /)[0].trim();return c.charAt(0).toUpperCase()+c.slice(1);};
function rowText(u,r,s,full){const d=UPS[u.unit];if(r.k==='kampf'){if(!s.lvl)return 'Stärker und zäher je Stufe';const st=d.chain.steps[s.lvl-1].stat,o=[];if(d.base.effFire>0&&st.effFire/d.base.effFire>1.005)o.push('Feuerkraft '+pct(st.effFire/d.base.effFire));if(st.effHp/d.base.effHp>1.005)o.push('hält '+pct(st.effHp/d.base.effHp)+' aus');return o.join(', ')||'Heilt besser';}
  if(r.k==='elite')return 'Leben ×'+d.elite.hp+' und Elite-Fähigkeit';if(r.k==='verh')return SHORT.B[r.b.name]||shortTxt(r.b.text);if(r.k==='spez')return SHORT.T[u.unit]||shortTxt(d.trick.text);if(r.k==='ks')return (u.keystone&&u.keystone.boughtAt?'gekauft (Tor '+u.keystone.boughtAt+') – ':'')+(SHORT.K[u.unit]||shortTxt(d.keystone.text));return '';}
function upChip(hits,id,x,y,text,on,detail,click,icon){const w=ownWidth(text)+12+(icon?18:0),hv=hot===id;
  g.fillStyle=on?'rgba(255,211,106,.16)':rgba(fc(),.05);g.fillRect(x,y,w,18);const c=on?'#ffd36a':hv?rgba(fc(),.9):rgba(fc(),.4);g.fillStyle=c;g.fillRect(x,y,w,1);g.fillRect(x,y+17,w,1);g.fillRect(x,y,1,18);g.fillRect(x+w-1,y,1,18);
  if(icon){const im=AS['u16_'+icon];if(im)g.drawImage(im,x+2,y+1);}DT(g,text,x+6+(icon?18:0),y+13,on?'gold':hv?'softHi':'soft',1);
  hits.push({id,x,y,w,h:18,label:text,click,enter:()=>{hot=id;BD.detail=detail;},leave:()=>{if(hot===id){hot='';BD.detail=null;}}});return w;}
function upRows(u){const d=UPS[u.unit];if(!d)return[];const rows=[];
  if(d.chain)rows.push({k:'kampf',lab:'Kampfwerte'});if(d.elite)rows.push({k:'elite',lab:'Elite'});
  d.behaviours.filter(b=>b.kind!=='elite').forEach(b=>rows.push({k:'verh',lab:'Verhalten',b}));
  if(d.trick)rows.push({k:'spez',lab:'Spezialisierung'});if(d.keystone)rows.push({k:'ks',lab:'Schlussstein'});return rows;}
function bottom(hits){panel(BOT,'',MID.y+MID.h+1);const u=sel;if(!u)return;const d=UPS[u.unit],s=upg(u),lx=X(BOT.x+12),xr=X(BOT.x+BOT.w-12);let y=Y(BOT.y+10);
  DT(g,'Ausbau',lx,y+10,'muted',1);{const hv=hot==='up_link',lb=DT(g,'alle Details im Reiter Ausbau ›',xr,y+10,hv?'gold':'holo',1,'r');g.fillStyle=hv?'#ffd36a':rgba(fc(),.6);g.fillRect(lb.x,y+13,lb.w,1);
    hits.push({id:'up_link',x:lb.x-2,y:y,w:lb.w+4,h:14,label:'Ausbau von '+u.name+' im Reiter Ausbau öffnen',click:()=>{sub='build';aSel=u.unit;hot='';BD.detail=null;}});}y+=18;
  const rows=upRows(u);if(!rows.length){DT(g,'Für diese Einheit gibt es keinen Ausbau.',lx,y+12,'muted',1);return;}
  const LW=ownWidth('Spezialisierung')+26,cx0=lx+LW;
  rows.forEach((r,ri)=>{const ic=r.k==='elite'?'verh':r.k;const im=AS['u16_'+ic];if(im)g.drawImage(im,lx,y+1);DT(g,r.lab,lx+20,y+13,'soft',1);let x=cx0,txt='';
    if(r.k==='kampf'){d.chain.steps.forEach((st,si)=>{const on=s.lvl>si;x+=upChip(hits,'up_c'+si,x,y,['I','II','III'][si],on,st.name+': '+st.text+'.',()=>{s.lvl=s.lvl===si+1?si:si+1;})+3;});
}
    else if(r.k==='elite'){x+=upChip(hits,'up_e',x,y,'Eliteprogramm',s.elite,'Jeder 4. Verband kommt gleich als Elite.',()=>{s.elite=!s.elite;selT=t;})+3;}
    else if(r.k==='verh'){x+=upChip(hits,'up_b'+ri,x,y,r.b.name,false,r.b.name+': '+r.b.text,()=>{})+3;}
    else if(r.k==='spez'){x+=upChip(hits,'up_t',x,y,d.trick.name,s.trick,d.trick.name+': '+d.trick.text,()=>{s.trick=!s.trick;})+3;}
    else if(r.k==='ks'){x+=upChip(hits,'up_k',x,y,d.keystone.name,s.key,d.keystone.name+': '+d.keystone.rule,()=>{s.key=!s.key;})+3;}
    txt=rowText(u,r,s,false);const act=r.k==='kampf'&&s.lvl||r.k==='elite'&&s.elite||r.k==='spez'&&s.trick||r.k==='ks'&&s.key;
    DT(g,fitLines(txt,xr-(x+8),1).lines[0],x+8,y+13,act?(r.k==='kampf'||r.k==='elite'?'upg':'softHi'):'muted',1);y+=22;});}

const BD={detail:null};
function arrow(x0,x1,y){g.fillStyle='#8a8aa8';g.fillRect(x0,y,x1-x0-2,1);g.fillRect(x1-4,y-2,1,5);g.fillRect(x1-3,y-1,1,3);g.fillRect(x1-2,y,1,1);}
function drawTip(){const hn=HIT[hot];if(!BD.detail||!hn)return;const lines=wrapText(BD.detail,280).slice(0,9),tw=Math.max(...lines.map(l=>ownWidth(l)))+18,th=lines.length*12+12;
  const tx=clamp(Math.round(hn.x),X(12),X(948)-tw);let ty=Math.round(hn.y)-th-6;if(sub==='basics'){ty=Math.round(hn.y+hn.h)+4;if(ty+th>Y(536))ty=Math.round(hn.y)-th-4;}if(ty<Y(100))ty=Math.round(hn.y+hn.h)+6;
  g.fillStyle='#04060a';g.fillRect(tx-2,ty-2,tw+4,th+4);g.fillStyle=rgba(fc(),.12);g.fillRect(tx,ty,tw,th);frameBox(tx,ty,tw,th,'sel');lines.forEach((l,i)=>DT(g,l,tx+9,ty+15+i*12,'softHi',1));}


/* ================= Reiter „Konter“ =================
   Grundsatz (Nutzer, 10.12.): einfach halten, kein Zahlen-Overload – keine Sekunden, keine Prozente.
   Ratgeber: links die Einheiten des Gegners, Mitte „Was knackt welche Panzerung“ mit deinen Einheiten dazu,
   rechts die gewählte Gegner-Einheit: wogegen sie stark bzw. schwach ist (deine Einheiten, immer gefüllt).
   Tafel: deine Einheiten (Zeilen) gegen seine (Spalten): ● stark · ○ ausgeglichen · ✕ schwach.
   Bewertung aus dem Spiel (counterLevel beider Richtungen, voller Verband ohne Ausbau und Gelände). */
const ARM={infantry:'Infanterie',light:'Leicht',heavy:'Schwer',structure:'Gebäude'};
const KU={};KON.units.forEach(u=>{KU[u.id]=u;});
const VCOL={1:'#9be37b',0:'#8a93a6','-1':'#ff8a78'};
let efac=1,esel=null,ksub='rat',hcell=null;
const KL={x:12,y:106,w:372,h:426},KM={x:396,y:106,w:268,h:426},KR={x:676,y:106,w:272,h:426},TB={x:12,y:106,w:640,h:426},TR={x:664,y:106,w:284,h:426};
const facUnits=f=>DATA[FK[f]].groups.flatMap(gr=>gr.units);
function ensureE(){const L=facUnits(efac);if(!esel||!L.includes(esel))esel=L[0];}
function duel(a,b){const l=(KON.M[a]||{})[b];if(l==null)return null;const r=(KON.M[b]||{})[a]||0,d=l-r;return{l,r,d,v:d>=1?1:d<=-1?-1:0};}
const POR={};
function figTile(u,x,y,T){const R=UF[u.unit];if(!R)return;const [bx0,,bx1,by1]=R.bb,fr=R.fr[((t*8)|0)%R.fr.length];
  g.save();g.beginPath();g.rect(x+1,y+1,T-2,T-2);g.clip();g.fillStyle='rgba(0,0,0,.35)';g.fillRect(x+Math.round(T*.2),y+T-4,Math.round(T*.6),2);
  g.drawImage(fr,x+Math.round((T-(bx1-bx0))/2)-bx0,y+T-3-by1);g.restore();}
function por(u,x,y,size){const im=POR[(size>32?'p64_':'p32_')+u.unit];if(im)g.drawImage(im,x,y);}
function vMark(v,x,y){g.fillStyle=VCOL[v];if(v>0){[[2,0,3],[1,1,5],[0,2,7],[0,3,7],[0,4,7],[1,5,5],[2,6,3]].forEach(([a,b,w])=>g.fillRect(x+a,y+b,w,1));}
  else if(v<0){for(let i=0;i<7;i++){g.fillRect(x+i,y+i,1,1);g.fillRect(x+6-i,y+i,1,1);if(i<6){g.fillRect(x+i+1,y+i,1,1);g.fillRect(x+5-i,y+i,1,1);}}}
  else{[[2,0,3],[2,6,3]].forEach(([a,b,w])=>g.fillRect(x+a,y+b,w,1));[[1,1],[5,1],[1,5],[5,5],[0,2],[0,3],[0,4],[6,2],[6,3],[6,4]].forEach(([a,b])=>g.fillRect(x+a,y+b,1,1));}}
function facChip(hits,i,x,y,w){const on=efac===i,id='ef'+i,hv=hot===id,n=DATA[FK[i]].name;w=w||ownWidth(n)+12;frameBox(x,y,w,17,on?'sel':hv?'hot':'');DT(g,n,x+6,y+12,on?FCS[i]:hv?'soft':'muted',1);
  hits.push({id,x,y,w,h:17,label:'Gegner '+n,click:()=>{if(efac!==i){efac=i;esel=null;ensureE();selT=t;hcell=null;}}});return w;}
function enemyChips(hits,x,y){DT(g,'Gegner',x,y+12,'muted',1);let cx=x+ownWidth('Gegner')+8;FK.forEach((f,i)=>{cx+=facChip(hits,i,cx,y)+4;});}

/* Links: Einheiten des Gegners */
function enemyList(hits){panel(KL,'');ensureE();const ox=X(KL.x+12),cy0=Y(KL.y+8);enemyChips(hits,ox,cy0);const oy=cy0+26,L2=listLayout(FK[efac]);
  for(const gr of L2){DT(g,gr.name,ox+gr.x,oy+gr.y+9,'muted',1);g.fillStyle='#3a3a55';g.fillRect(ox+gr.x+ownWidth(gr.name)+4,oy+gr.y+5,Math.max(0,gr.w-ownWidth(gr.name)-4),1);
    for(const q of gr.tiles){const u=q.u,id='e_'+u.unit,on=esel===u,hv=hot===id,x=ox+q.x,y=oy+q.y;frameBox(x,y,q.T,q.T,on?'sel':hv?'hot':'');
      if(on){g.globalAlpha=.18+.06*Math.sin(t*4);g.fillStyle=fc();g.fillRect(x+1,y+1,q.T-2,q.T-2);g.globalAlpha=1;}
      figTile(u,x,y,q.T);hits.push({id,x,y,w:q.T,h:q.T,label:u.name,click:()=>{esel=u;selT=t;}});}}}

/* Mitte: das Prinzip als Kreis. Innen die vier Panzerungen, in den Ecken die Waffenart mit Symbol und grünem Pfeil in die
   Panzerung, gegen die sie stark ist. Die Hülle außen zeigt die Schwäche: rot gerahmte Waffensymbole an der Panzerung, an der
   diese Waffe abprallt. Keine ausgeschriebene Empfehlung (Nutzer 10.12.). Darunter nur die besonderen Waffen. */
const WKEY={Splitter:'splitter',Gewehr:'gewehr',Zersetzung:'zersetzung',Kanone:'kanone',Sprengkopf:'sprengkopf',Durchschlag:'durchschlag',Belagerung:'belagerung'};
const WTIP={Splitter:'Splitter: stark gegen Infanterie, schwach gegen Schwer.',Kanone:'Kanone: stark gegen Leicht, schwach gegen Infanterie.',Durchschlag:'Durchschlag: stark gegen Schwer, schwach gegen Infanterie.',
  Belagerung:'Belagerung: stark gegen Gebäude, schwach gegen Schwer.',Gewehr:'Gewehr: Allrounder, trifft alles ein wenig, Infanterie am besten.',Zersetzung:'Zersetzung: macht schwere Ziele für alle deine Einheiten weicher.',
  Sprengkopf:'Sprengkopf: explodiert einmal am Ziel, stark gegen Leicht und Schwer.'};
const wIcon=(n,s)=>AS['w'+(s||32)+'_'+WKEY[n]];
const QUAD=[{a:'infantry',w:'Splitter',sx:-1,sy:-1},{a:'light',w:'Kanone',sx:1,sy:-1},{a:'heavy',w:'Durchschlag',sx:1,sy:1},{a:'structure',w:'Belagerung',sx:-1,sy:1}];
const WEAK={infantry:['Kanone','Durchschlag'],heavy:['Splitter','Belagerung']};
const SPECIAL=[['Gewehr','Allrounder, v. a. Infanterie'],['Zersetzung','Weicht Schwere für alle auf'],
  ['Sprengkopf','Explodiert einmal am Ziel'],['Schlamm','Bremst, frisst jede Rüstung']];
const RING={};
function ringImg(R0,R1,on){const key=R0+'|'+R1+'|'+on+'|'+fac;if(RING[key])return RING[key];const S2=R1*2+2,c=mk(S2,S2),q=c.getContext('2d'),id=q.createImageData(S2,S2),d=id.data,[r,gg,b]=hex(fc());
  for(let y=0;y<S2;y++)for(let x=0;x<S2;x++){const dx=x-R1-.5,dy=y-R1-.5,rr=Math.hypot(dx,dy);if(rr<R0||rr>R1)continue;
    if(Math.abs(dx)<1.5||Math.abs(dy)<1.5)continue;const seg=dy<0?(dx<0?0:1):(dx>0?2:3),rim=rr>R1-1.2||rr<R0+1.2,lit=on===seg,k=(y*S2+x)*4;
    d[k]=r;d[k+1]=gg;d[k+2]=b;d[k+3]=rim?(lit?255:140):lit?(dith(x,y,.5)?120:90):(dith(x,y,.5)?34:20);}
  q.putImageData(id,0,0);return RING[key]=c;}
/* Pfeil genau diagonal (45°): saubere Pixeltreppe, 2 px breit, Spitze als rechter Winkel */
function diagArrow(x0,y0,len,sx,sy,col){g.fillStyle=col;for(let i=0;i<len;i++){g.fillRect(x0+i*sx,y0+i*sy,1,1);g.fillRect(x0+i*sx+sx,y0+i*sy,1,1);}
  const tx=x0+(len-1)*sx,ty=y0+(len-1)*sy;for(let j=0;j<6;j++){g.fillRect(tx-j*sx,ty,1,1);g.fillRect(tx,ty-j*sy,1,1);g.fillRect(tx-j*sx,ty-sy,1,1);g.fillRect(tx-sx,ty-j*sy,1,1);}}
function hArrow(x0,y0,len,col){g.fillStyle=col;g.fillRect(x0,y0,len,2);for(let j=0;j<4;j++){g.fillRect(x0+len-1-j,y0-j,1,2+j*2);}}
function wHit(hits,id,n,x,y,w,h){hits.push({id,x,y,w,h,label:WTIP[n],click:()=>{},enter:()=>{hot=id;BD.detail=WTIP[n];},leave:()=>{if(hot===id){hot='';BD.detail=null;}}});}
function rules(hits){panel(KM,'');const eu=esel&&KU[esel.unit],x=X(KM.x+12),w=KM.w-24,cx=X(KM.x+KM.w/2),cy=Y(KM.y+124),R1=60,R0=18,HR=R1+20;
  const on=eu?QUAD.findIndex(q=>q.a===eu.armor):-1;
  // Hülle (Schwäche): gestrichelter Ring
  for(let i=0;i<360;i+=3){const a=i*Math.PI/180;g.fillStyle='rgba(255,138,120,.45)';g.fillRect(Math.round(cx+Math.cos(a)*HR),Math.round(cy+Math.sin(a)*HR),1,1);}
  g.drawImage(ringImg(R0,R1,on),cx-R1-1,cy-R1-1);
  QUAD.forEach((q,i)=>{const lit=on===i;DT(g,ARM[q.a],cx+q.sx*38,cy+q.sy*16+4,lit?'softHi':'soft',1,'c');
    // Waffe in der Ecke: Symbol und Name, Pfeil diagonal ins Feld
    const ix=cx+q.sx*90-16,iy=cy+q.sy*88-16,id='wq'+i,hv=hot===id;frameBox(ix-2,iy-2,36,36,lit||hv?'sel':'hot');const im=wIcon(q.w);if(im)g.drawImage(im,ix,iy);
    DT(g,q.w,q.sx<0?x:x+w,q.sy<0?iy-6:iy+46,'gold',1,q.sx<0?'l':'r');wHit(hits,id,q.w,ix-2,iy-2,36,36);
    const ax=cx+q.sx*72,ay=cy+q.sy*72;diagArrow(ax,ay,24,-q.sx,-q.sy,lit||hv?'#e4ffd0':'#8fdc6a');
    // Hülle: Waffen, die an dieser Panzerung abprallen
    (WEAK[q.a]||[]).forEach((wn,j)=>{const base=Math.atan2(q.sy,q.sx),ang=base+(j?.42:-.42),mx=Math.round(cx+Math.cos(ang)*HR)-9,my=Math.round(cy+Math.sin(ang)*HR)-9,id2='wk'+i+'_'+j,hv2=hot===id2;
      g.fillStyle='#04060a';g.fillRect(mx,my,18,18);g.fillStyle=hv2?'#ffd0c8':'#ff8a78';g.fillRect(mx,my,18,1);g.fillRect(mx,my+17,18,1);g.fillRect(mx,my,1,18);g.fillRect(mx+17,my,1,18);
      const sm=wIcon(wn,16);if(sm)g.drawImage(sm,mx+1,my+1);
      hits.push({id:id2,x:mx,y:my,w:18,h:18,label:wn+' ist schwach gegen '+ARM[q.a],click:()=>{},enter:()=>{hot=id2;BD.detail=wn+' ist schwach gegen '+ARM[q.a]+'.';},leave:()=>{if(hot===id2){hot='';BD.detail=null;}}});});});
  // Legende
  let y=Y(KM.y+268);const lx=x+2;hArrow(lx,y-5,18,'#8fdc6a');DT(g,'stark gegen',lx+24,y,'good',1);
  const rx=lx+118;g.fillStyle='#ff8a78';g.fillRect(rx,y-10,12,1);g.fillRect(rx,y+1,12,1);g.fillRect(rx,y-10,1,12);g.fillRect(rx+11,y-10,1,12);DT(g,'schwach gegen',rx+18,y,'bad',1);
  y+=10;g.fillStyle=rgba(fc(),.3);g.fillRect(x,y,w,1);y+=8;
  // besondere Waffen mit Symbol
  SPECIAL.forEach(([n,txt],si)=>{const im=WKEY[n]?wIcon(n,16):null;if(im)g.drawImage(im,x,y);DT(g,n,x+20,y+12,'gold',1);const L=fitLines(txt,w-20,2).lines;L.forEach((l,j)=>DT(g,l,x+20,y+24+j*12,'soft',1));
    if(WKEY[n])wHit(hits,'ws'+si,n,x,y,w,14);y+=14+L.length*12+4;});}

/* Rechts: gewählte Gegner-Einheit – wogegen sie stark und schwach ist (deine Einheiten, immer drei, wenn möglich) */
function advisor(hits){panel(KR,'');const u=esel;if(!u)return;const ku=KU[u.unit],x=X(KR.x+12),w=KR.w-24;let y=Y(KR.y+14);
  const k2=txtW(u.name,2)<=w||splitName(u.name,w,2).every(s=>txtW(s,2)<=w)?2:1;splitName(u.name,w,k2).forEach(l=>{y+=k2===2?18:12;DT(g,l,x,y,'ivory',k2);});
  y+=18;let cx=x;cx+=chip(cx,y,ARM[ku.armor],'softHi',true)+4;wChip(hits,'tgr',cx,y,ku.role,'chip');
  const R=UF[u.unit],sy=y+8,sh=84;if(R){const [bx0,,bx1,by1]=R.bb,PD=holoPad(Math.round((bx1-bx0)/2)+5),mx=X(KR.x+KR.w/2),gy=sy+sh-PD.ry-2,fr=R.fr[((t*8)|0)%R.fr.length],p=clamp((t-selT)/.25,0,1);
    g.drawImage(PD.c,Math.round(mx-PD.rx),gy-PD.ry);g.save();g.beginPath();g.rect(X(KR.x+2),sy,KR.w-4,sh);g.clip();g.globalAlpha=p*(.86+.1*Math.sin(t*23)*Math.sin(t*7));g.drawImage(fr,Math.round(mx-(bx0+bx1)/2),gy-by1+Math.round((1-p)*6));g.globalAlpha=1;g.restore();}
  y=sy+sh+20;
  const own=facUnits(fac).filter(o=>KU[o.unit].armed&&!KU[o.unit].hero),rated=own.map(o=>({o,d:duel(o.unit,u.unit)})).filter(r=>r.d);
  // stark gegen = er gewinnt das Duell; schwach gegen = du gewinnst. Fehlt ein klarer Fall, die nächstbesten (ausgeglichen markiert).
  const pickList=(sign,skip)=>{const sorted=rated.filter(r=>!skip.has(r.o)).sort((a,b)=>sign*(b.d.d-a.d.d)||(sign>0?b.d.l-a.d.l:b.d.r-a.d.r)),clear=sorted.filter(r=>sign*r.d.d>=1);
    if(clear.length)return clear.slice(0,3);const even=sorted.filter(r=>sign*r.d.d>=0);if(even.length)return even.slice(0,2);const l=sorted.slice(0,2);l.closest=true;return l;};
  const weak=pickList(1,new Set()),strong=pickList(-1,new Set(weak.map(r=>r.o)));
  const T=72;[['stark gegen','bad',ku.armed?strong:null],['schwach gegen','good',weak]].forEach(([lab,st,list])=>{DT(g,'ist '+lab,x,y,st,1);if(list&&list.closest)DT(g,'am ehesten',x+w,y,'muted',1,'r');y+=6;
    if(!list){DT(g,'greift nicht an',x,y+14,'muted',1);y+=34;return;}
    if(!list.length){DT(g,'keine deiner Einheiten',x,y+14,'muted',1);y+=34;return;}
    list.forEach((r,i)=>{const tx=x+i*(T+8),id='a_'+lab+'_'+r.o.unit,hv=hot===id;frameBox(tx,y,T,T,hv?'hot':'');figTile(r.o,tx,y,T);if(r.d.v===0)vMark(0,tx+T-11,y+4);
      hits.push({id,x:tx,y,w:T,h:T,label:r.o.name,click:()=>{},enter:()=>{hot=id;BD.detail=r.o.name;},leave:()=>{if(hot===id){hot='';BD.detail=null;}}});});
    y+=T+20;});}

/* Tafel: deine Einheiten (Zeilen) gegen seine (Spalten) */
function table(hits){panel(TB,'');const ox=X(TB.x+12),oy=Y(TB.y+10);
  const rows=facUnits(fac).filter(o=>KU[o.unit].armed),cols=facUnits(efac),labW=36+Math.max(...rows.map(o=>ownWidth(o.name)))+8,CW=Math.min(36,Math.floor((TB.w-24-labW)/cols.length)),RH=Math.min(34,Math.floor((TB.h-20-36)/rows.length)),x0=ox+labW,y0=oy+36;
  DT(g,'du  gegen  →',ox,oy+20,'muted',1);
  cols.forEach((e,j)=>{const x=x0+j*CW+Math.floor((CW-32)/2),id='ch_'+e.unit,hv=hot===id||(hcell&&hcell.e===e);por(e,x,oy,32);frameBox(x,oy,32,32,hv?'sel':'');
    hits.push({id,x,y:oy,w:32,h:32,label:e.name,click:()=>{},enter:()=>{hot=id;BD.detail=e.name;},leave:()=>{if(hot===id){hot='';BD.detail=null;}}});});
  rows.forEach((o,i)=>{const y=y0+i*RH,rh=hcell&&hcell.o===o;if(rh){g.fillStyle=rgba(fc(),.1);g.fillRect(ox-4,y,labW+cols.length*CW+4,RH-1);}
    const ps=Math.min(32,RH-2);g.save();g.beginPath();g.rect(ox,y,ps,ps);g.clip();por(o,ox-Math.floor((32-ps)/2),y-Math.floor((32-ps)/2),32);g.restore();frameBox(ox,y,ps,ps,rh?'sel':'');
    DT(g,o.name,ox+36,y+Math.round(RH/2)+4,rh?'softHi':'soft',1);
    cols.forEach((e,j)=>{const d=duel(o.unit,e.unit),x=x0+j*CW,id='c_'+i+'_'+j,hv=hcell&&hcell.o===o&&hcell.e===e;if(!d)return;
      if(hcell&&hcell.e===e&&!hv){g.fillStyle=rgba(fc(),.1);g.fillRect(x,y,CW,RH-1);}
      g.fillStyle=rgba(VCOL[d.v],hv?.4:.16);g.fillRect(x+2,y+1,CW-4,RH-3);if(hv)frameBox(x+1,y,CW-2,RH-1,'sel');
      vMark(d.v,x+Math.round(CW/2)-3,y+Math.round(RH/2)-4);
      hits.push({id,x:x+1,y,w:CW-2,h:RH-1,label:o.name+' gegen '+e.name,click:()=>{},enter:()=>{hot=id;hcell={o,e,d};},leave:()=>{if(hot===id){hot='';hcell=null;}}});});});}
function tableSide(hits){panel(TR,'');const x=X(TR.x+12),w=TR.w-24;let y=Y(TR.y+10);
  DT(g,'Gegner',x,y+12,'muted',1);y+=18;FK.forEach((f,i)=>{facChip(hits,i,x,y,w);y+=21;});
  y+=14;[[1,'du bist stark'],[0,'ausgeglichen'],[-1,'du bist schwach']].forEach(([v,txt])=>{vMark(v,x,y-8);DT(g,txt,x+14,y,'soft',1);y+=16;});
  y+=6;g.fillStyle=rgba(fc(),.3);g.fillRect(x,y,w,1);y+=14;
  if(!hcell){fitLines('Über ein Feld fahren zeigt das Duell.',w,2).lines.forEach((l,i)=>DT(g,l,x,y+8+i*12,'muted',1));return;}
  const {o,e,d}=hcell;frameBox(x-1,y-1,66,66,'');por(o,x,y,64);frameBox(x+w-65,y-1,66,66,'');por(e,x+w-64,y,64);DT(g,'gegen',x+w/2,y+36,'muted',1,'c');
  y+=82;const verb=d.v>0?'ist stark gegen':d.v<0?'ist schwach gegen':'und';
  const sent=d.v===0?[o.name+' und',e.name,'sind etwa gleich stark']:[o.name,verb,e.name];
  sent.forEach((l,i)=>fitLines(l,w,1).lines.forEach(q=>DT(g,q,x,y+i*16,i===1&&d.v!==0?(d.v>0?'good':'bad'):'softHi',1)));}
function counterTab(hits){if(ksub==='rat'){clipTo(KL,()=>enemyList(hits));clipTo(KM,()=>rules(hits));clipTo(KR,()=>advisor(hits));}else{clipTo(TB,()=>table(hits));clipTo(TR,()=>tableSide(hits));}}


/* ================= Reiter „Grundlagen“ (Kachelraster, Nutzer 10.12.) =================
   11 gleich große Kacheln: Symbol (PixelLab, 2×), Titel, eine kurze Zeile; Überfahren zeigt den Rest. Inhalte aus dem Spiel (codex.ts basicsTab, RULES). */
const BASICS=[
  ['ziel','Ziel','Zerstöre das gegnerische HQ.','Fabriken bauen von selbst – du wählst Einheit, Lane und Haltung.'],
  ['phasen','Phasen','Aufbau · Eskalation · Entscheidung','Aufbau ab 0:00, Eskalation ab 8:00 (Energie ×1,3), Entscheidung ab 11:00 – dann kann das HQ fallen.'],
  ['energie','Energie','Fließt von selbst, mehr Gebiet bringt mehr.','Höchstens 400 auf Vorrat – ausgeben! Bezahlt Fabriken, Forschung, Gelände und Wälle.'],
  ['fabrik','Fabriken','Bauen ununterbrochen ihre Einheit.','Stufen schalten neue Einheiten frei. Der Marschbefehl bestimmt die Lane.'],
  ['haltung','Haltungen','Verteidigen · Halten · Sichern · Front','Verteidigen an der Basis, Halten an der Grenze, Sichern an der Station, Front bis zum HQ.'],
  ['gelaende','Gelände und Wälle','Boden formen kostet Energie.','Erdwälle lenken den Gegner um – ganz sperren darf man nicht.'],
  ['aufklaerung','Aufklärung','Der Späher zeigt, was im Nebel steht.','Tarnen täuscht den Gegner über deine Fabriken.'],
  ['markt','Markt','Viele gleiche Einheiten verteuern ihr Bauteil.','Die Fabriken werden dann langsamer. Eine Scheinbestellung bremst den Gegner.'],
  ['forschung','Forschung','Kampfwerte · Verhalten · Spezialisierung','Im Reiter Ausbau. Die Punkte über einem Verband zeigen seine Ausrüstung.'],
  ['schluss','Schluss|steine','Ab 10:00 alle 2:00 eine neue Regel.','Taste K. Wer die Kartenmitte hält, bekommt sie früher.'],
  ['held','Held','Kommt über das HQ, kehrt nach dem Tod zurück.','Jede Fraktion hat einen Helden.'],
];
const BA={x:12,y:106,w:936,h:426};
/* Spielstil (Nutzer 10.12.: „mehr wie das Spiel, rauer“): Stahlplatte als Grund, Nietenrahmen mit Kupferkante, Titel auf
   einer Plakette – alles aus den UI-Grafiken des Spiels (assets/ui), ganzzahlig (Plakette 2×). */
function nine(im,sl,x,y,w,h,k){if(!im)return;k=k||1;const W=im.width,H=im.height,s=sl*k,cw=W-2*sl,ch=H-2*sl;
  const P=(sx,sy,sw,sh,dx,dy,dw,dh)=>{if(dw>0&&dh>0)g.drawImage(im,sx,sy,sw,sh,dx,dy,dw,dh);};
  P(0,0,sl,sl,x,y,s,s);P(W-sl,0,sl,sl,x+w-s,y,s,s);P(0,H-sl,sl,sl,x,y+h-s,s,s);P(W-sl,H-sl,sl,sl,x+w-s,y+h-s,s,s);
  P(sl,0,cw,sl,x+s,y,w-2*s,s);P(sl,H-sl,cw,sl,x+s,y+h-s,w-2*s,s);P(0,sl,sl,ch,x,y+s,s,h-2*s);P(W-sl,sl,sl,ch,x+w-s,y+s,s,h-2*s);}
function nineFill(im,sl,x,y,w,h,k){nine(im,sl,x,y,w,h,k);k=k||1;const s=sl*k;if(w>2*s&&h>2*s)g.drawImage(im,sl,sl,im.width-2*sl,im.height-2*sl,x+s,y+s,w-2*s,h-2*s);}
let PLATE_PAT=null;
function steel(x,y,w,h){const im=AS.ui_plate;if(!im)return;if(!PLATE_PAT||PLATE_PAT.g!==g)PLATE_PAT={p:g.createPattern(im,'repeat'),g};g.save();g.translate(x,y);g.fillStyle=PLATE_PAT.p;g.fillRect(0,0,w,h);g.restore();
  g.fillStyle='rgba(6,8,12,.38)';g.fillRect(x,y,w,h);}
function basicsTab(hits){const G=12,cols=4,tw=Math.floor((BA.w-G*(cols-1))/cols),th=Math.floor((BA.h-G*2)/3);
  BASICS.forEach(([k,title,line,more],i)=>{const row=Math.floor(i/cols),inRow=row<2?cols:BASICS.length-cols*2,col=i%cols,off=row<2?0:Math.floor((BA.w-(inRow*tw+(inRow-1)*G))/2);
    const x=X(BA.x)+off+col*(tw+G),y=Y(BA.y)+row*(th+G),id='ba_'+k,hv=hot===id;
    steel(x+4,y+4,tw-8,th-8);nine(AS.ui_board,12,x,y,tw,th);if(hv){g.fillStyle='rgba(232,160,80,.10)';g.fillRect(x+6,y+6,tw-12,th-12);}
    // Titel auf der Plakette (ganze Breite), darunter Symbol (2×) im schmalen Rahmen und der Text
    const tt=title.replace('|','');nineFill(AS.ui_plaque,4,x+12,y+12,tw-24,22,1);DT(g,tt,x+tw/2,y+27,hv?'gold':'ivory',1,'c');
    g.fillStyle='rgba(4,6,10,.65)';g.fillRect(x+15,y+43,70,70);nine(AS.ui_thin,6,x+12,y+40,76,76);const im=AS['g32_'+k];if(im)g.drawImage(im,0,0,32,32,x+18,y+46,64,64);
    fitLines(line,tw-94-8,5).lines.forEach((l,j)=>DT(g,l,x+93,y+56+j*13,'wSoft',1));
    hits.push({id,x,y,w:tw,h:th,label:title.replace('|','')+': '+line+' '+more,click:()=>{},enter:()=>{hot=id;BD.detail=more;},leave:()=>{if(hot===id){hot='';BD.detail=null;}}});});}


/* ================= Reiter „Ausbau“ als ein Baum (Variante C, Nutzer 10.12.) =================
   HQ links, Äste zu den Fabriken (und Held, fraktionsweite Ausbauten). Je Ast: Fabrik, ihre Einheiten (Porträts),
   dann die Ausbauten als kleine Symbol-Knoten; alle Details beim Überfahren. */
const PIL={kampf:['Kampfwerte','kampf'],verh:['Verhalten','verh'],spez:['Spezialisierung','spez'],ks:['Schlussstein','ks']};
const TRA={x:12,y:106,w:936,h:426};
function costTxt(x,base,c){bolt(x,base-7,'#ffe08a');const b=DT(g,String(c),x+6,base,'gold',1);return 6+b.w;}
function tNode(hits,id,x,y,w,h,detail,draw){const hv=hot===id;frameBox(x,y,w,h,hv?'sel':'hot');draw(hv);
  hits.push({id,x,y,w,h,label:detail,click:()=>{},enter:()=>{hot=id;BD.detail=detail;},leave:()=>{if(hot===id){hot='';BD.detail=null;}}});}
function pilIcon(p,x,y,sz){const im=AS['u'+(sz||16)+'_'+PIL[p][1]];if(im)g.drawImage(im,x,y);else{g.fillStyle=fc();g.fillRect(x+4,y+4,8,8);}}
function treeTab(hits){panel(TRA,'');const T=TREE[FK[fac]],x0=X(TRA.x+12),top=Y(TRA.y+10);
  // Legende oben rechts
  let lx=X(TRA.x+TRA.w-12);['ks','spez','verh','kampf'].forEach(p=>{const n=PIL[p][0],w=ownWidth(n);lx-=w;DT(g,n,lx,top+12,'muted',1);lx-=20;pilIcon(p,lx,top);lx-=14;});
  const rows=[];if(T.wide.length)rows.push({kind:'wide'});T.facs.forEach(f=>rows.push({kind:'fac',f}));if(T.hero)rows.push({kind:'hero'});
  const RH=Math.min(64,Math.floor((TRA.h-46)/rows.length)),y0=top+26+Math.max(0,Math.floor((TRA.h-46-rows.length*RH)/2)),hqY=y0+Math.floor(rows.length*RH/2)-18;
  // HQ und Stamm
  const tx=x0+64;g.fillStyle=rgba(fc(),.6);g.fillRect(tx,y0+16,2,(rows.length-1)*RH+2);g.fillRect(x0+52,hqY+18,tx-x0-52,2);
  tNode(hits,'tr_hq',x0,hqY,52,36,'HQ: Hier beginnt alles. Fabriken baust du um dein Gebiet herum.',hv=>{DT(g,'HQ',x0+26,hqY+23,hv?'gold':'ivory',2,'c');});
  rows.forEach((r,i)=>{const y=y0+i*RH,cy=y+17;g.fillStyle=rgba(fc(),.6);g.fillRect(tx,cy,14,2);let x=tx+16;
    if(r.kind==='hero'){const u=all.find(q=>q.unit===T.hero.unit);tNode(hits,'tr_hero',x,y,132,34,'Held: '+(u?u.name:'')+' – über das HQ für '+T.hero.cost+' Energie, kehrt nach '+T.hero.respawn+' s zurück.',hv=>{const im=AS.g32_held;if(im)g.drawImage(im,x+2,y+1);DT(g,'Held',x+38,y+15,hv?'gold':'ivory',1);costTxt(x+38,y+28,T.hero.cost);});
      x+=140;if(u){por(u,x,y+1,32);frameBox(x,y+1,32,32,'');DT(g,u.name,x+40,y+21,'soft',1);}return;}
    if(r.kind==='wide'){tNode(hits,'tr_wide',x,y,132,34,'Alle Linienfabriken: einmal erforscht, gilt überall.',hv=>{DT(g,'Alle Fabriken',x+8,y+15,hv?'gold':'ivory',1);DT(g,'gilt überall',x+8,y+28,'muted',1);});x+=140+12+3*42;
      x=upNodes(hits,'w',T.wide,[],[],x,y);return;}
    const f=r.f;tNode(hits,'tr_f_'+f.id,x,y,132,34,f.name+(f.levels.length?': Stufe '+f.levels.map((c,k)=>['II','III'][k]+' für '+c+' Energie').join(', ')+'.':'.'),hv=>{DT(g,fitLines(f.name,110,1).lines[0],x+8,y+15,hv?'gold':'ivory',1);if(f.levels.length){let lx2=x+8;f.levels.forEach((c,k)=>{const b=DT(g,['II','III'][k],lx2,y+28,'soft',1);lx2+=b.w+4;lx2+=costTxt(lx2,y+28,c)+8;});}});
    x+=140;f.units.forEach((q,k)=>{const u=all.find(a=>a.unit===q.unit);if(!u)return;if(k){g.fillStyle='#8a8aa8';if(/^Stufe/.test(q.tag))arrow(x-11,x-2,y+17);else{g.fillRect(x-8,y+16,5,1);g.fillRect(x-6,y+14,1,5);}}
      const id='tr_u_'+f.id+'_'+k;tNode(hits,id,x,y,34,34,u.name+(q.tag?' – '+q.tag:''),()=>{por(u,x+1,y+1,32);});x+=36+(k<f.units.length-1?6:0);});
    x=Math.max(x+12,tx+16+140+12+3*42);x=upNodes(hits,f.id,f.chains,f.tricks,f.keys,x,y);});}
/* Ausbau-Knoten einer Zeile: Ketten (Symbol + I·II·III), Kniffe, Schlusssteine */
function upNodes(hits,key,chains,tricks,keys,x,y){
  chains.forEach((c,ci)=>{tNode(hits,'tr_c_'+key+ci,x,y,34,34,c.name+': '+c.steps.map(s=>s.name.replace(c.name,'').trim()||'').filter(Boolean).join(' · ')+(c.steps.length>1?'':'')+' – '+c.steps[0].desc,()=>pilIcon(c.pil,x+1,y+1,32));x+=36;
    if(c.steps.length>1)c.steps.forEach((s,si)=>{const id='tr_s_'+key+ci+'_'+si,lab=['I','II','III'][si],sw=ownWidth(lab)+10;tNode(hits,id,x,y+9,sw,16,s.name+' ('+s.cost+' Energie): '+s.desc,hv=>{DT(g,lab,x+sw/2,y+21,hv?'gold':'soft',1,'c');});x+=sw+2;});
    else{x+=costTxt(x+2,y+21,c.steps[0].cost)+4;}x+=12;});
  tricks.forEach((t,ti)=>{tNode(hits,'tr_t_'+key+ti,x,y,34,34,'Spezialisierung '+t.name+' ('+t.cost+' Energie): '+t.desc,()=>pilIcon('spez',x+1,y+1,32));x+=36;});
  if(tricks.length)x+=6;
  keys.forEach((k2,ki)=>{tNode(hits,'tr_k_'+key+ki,x,y,34,34,'Schlussstein '+k2.name+': '+k2.desc,()=>pilIcon('ks',x+1,y+1,32));x+=36;});
  return x;}


/* ================= Reiter „Ausbau“ – drei Varianten zum Vergleichen (Nutzer 10.12.) =================
   Inhalt: was man bauen und ausbauen kann und was es bringt; Preise weggelassen, Werte konkret.
   Gewählt (Nutzer 10.12.): „Liste“ – links alles, was man bauen kann; rechts für die gewählte Einheit jeder Ausbau mit genauen Werten. */
let aSel=null;
const AB={x:12,y:106,w:936,h:426};
const unitOf=id=>all.find(q=>q.unit===id);
function gainText(id,lvl){const d=UPS[id];if(!d||!d.chain)return'';const st=d.chain.steps[lvl-1].stat,b=d.base,o=[];
  if(b.effFire>0){const r=st.effFire/b.effFire;if(r>1.005)o.push('Feuerkraft '+pct(r));}const r2=st.effHp/b.effHp;if(r2>1.005)o.push('hält '+pct(r2)+' aus');return o.join(', ');}
function aTip(hits,id,x,y,w,h,detail,click){hits.push({id,x,y,w,h,label:detail,click:click||(()=>{}),enter:()=>{hot=id;BD.detail=detail;},leave:()=>{if(hot===id){hot='';BD.detail=null;}}});}
function facRows(){const T=TREE[FK[fac]];return T.facs;}
function wideOf(){return TREE[FK[fac]].wide;}
function chainUnits(f,c){return f?f.units.map(q=>q.unit).filter(id=>UPS[id]&&UPS[id].chain&&UPS[id].chain.name===c.name):all.filter(q=>q.faction===FK[fac]&&UPS[q.unit]&&UPS[q.unit].chain&&UPS[q.unit].chain.name===c.name).map(q=>q.unit);}
function chainLine(f,c){const ids=chainUnits(f,c).filter(id=>UPS[id].chain);if(c.pil!=='kampf'||!ids.length)return c.steps[0].desc;let mf=1,ml=1;ids.forEach(id=>{const d=UPS[id],st=d.chain.steps[d.chain.steps.length-1].stat;if(d.base.effFire)mf=Math.max(mf,st.effFire/d.base.effFire);ml=Math.max(ml,st.effHp/d.base.effHp);});
  return 'mit III: Feuerkraft bis '+pct(mf)+', hält bis '+pct(ml)+' aus';}
function chainTip(f,c){const ids=chainUnits(f,c);if(c.pil!=='kampf')return c.name+': '+c.steps.map(s=>s.desc).join(' / ');
  return c.name+' I–III: je Stufe ein Angriffs- und ein Panzerungsschritt. Mit Stufe III: '+ids.map(id=>{const u=unitOf(id);return (u?u.name:id)+' '+gainText(id,3);}).join(' · ');}

/* ---------- B: Liste + Detail ---------- */
const BL={x:12,y:106,w:300,h:426},BR={x:324,y:106,w:624,h:426};
function ausbauB(hits){const F=facRows(),T=TREE[FK[fac]];if(!aSel||!unitOf(aSel)||unitOf(aSel).faction!==FK[fac])aSel=F[0].units[0].unit;
  panel(BL,'');let x=X(BL.x+10),y=Y(BL.y+10);const w=BL.w-20;
  const seen=new Set(),cwid=Math.floor((w-6)/2);F.forEach((f,fi)=>{const L=f.units.filter(q=>!seen.has(q.unit)&&unitOf(q.unit));L.forEach(q=>seen.add(q.unit));if(!L.length)return;DT(g,f.name,x,y+10,'muted',1);g.fillStyle='#3a3a55';g.fillRect(x+ownWidth(f.name)+6,y+6,w-ownWidth(f.name)-6,1);y+=14;
    L.forEach((q,k)=>{const u=unitOf(q.unit),px=x+(k%2)*(cwid+6),py=y+Math.floor(k/2)*30,id='ab_u'+fi+'_'+k,on=aSel===q.unit,hv=hot===id;frameBox(px,py,cwid,28,on?'sel':hv?'hot':'');
      g.save();g.beginPath();g.rect(px+2,py+2,24,24);g.clip();por(u,px-2,py,32);g.restore();DT(g,fitLines(u.name,cwid-34,1).lines[0],px+30,py+18,on?'gold':'soft',1);
      hits.push({id,x:px,y:py,w:cwid,h:28,label:u.name,click:()=>{aSel=q.unit;},enter:()=>{hot=id;},leave:()=>{if(hot===id)hot='';}});});y+=Math.ceil(L.length/2)*30+6;});
  if(T.hero){const u=unitOf(T.hero.unit);DT(g,'Held',x,y+10,'muted',1);y+=14;if(u){const id='ab_h',on=aSel===u.unit,hv=hot===id;frameBox(x,y,cwid,28,on?'sel':hv?'hot':'');g.save();g.beginPath();g.rect(x+2,y+2,24,24);g.clip();por(u,x-2,y,32);g.restore();DT(g,fitLines(u.name,cwid-34,1).lines[0],x+30,y+18,on?'gold':'soft',1);hits.push({id,x,y,w:cwid,h:28,label:u.name,click:()=>{aSel=u.unit;},enter:()=>{hot=id;},leave:()=>{if(hot===id)hot='';}});}}
  // Detail
  panel(BR,'');const u=unitOf(aSel),d=UPS[aSel];if(!u||!d)return;x=X(BR.x+14);y=Y(BR.y+12);const W2=BR.w-28,R=UF[u.unit];
  // Figur links oben, Name daneben
  if(R){const [bx0,by0,bx1,by1]=R.bb,PD=holoPad(Math.round((bx1-bx0)/2)+5),fx=x+50,gy=y+82;g.drawImage(PD.c,fx-PD.rx,gy-PD.ry);g.drawImage(R.fr[((t*8)|0)%R.fr.length],Math.round(fx-(bx0+bx1)/2),gy-by1);}
  DT(g,u.name,x+110,y+22,'ivory',2);DT(g,u.source,x+110,y+40,FCS[fac],1);fitLines(u.role,W2-110,2).lines.forEach((l,j)=>DT(g,l,x+110,y+58+j*12,'soft',1));
  y+=100;g.fillStyle=rgba(fc(),.3);g.fillRect(x,y,W2,1);y+=10;
  const row=(icon,title,draw)=>{const im=AS['u32_'+icon];if(im)g.drawImage(im,x,y);DT(g,title,x+40,y+13,'gold',1);const h=draw(x+40,y+18,W2-40);y+=Math.max(36,h+22)+6;};
  if(d.chain)row('kampf',d.chain.name+' I–III',(cx,cy,cw)=>{const sw=Math.floor((cw-12)/3);d.chain.steps.forEach((st,si)=>{const sx=cx+si*(sw+6);frameBox(sx,cy,sw,74,'');DT(g,['Stufe I','Stufe II','Stufe III'][si],sx+6,cy+12,'muted',1);
      fitLines(st.text,sw-12,2).lines.forEach((l,j)=>DT(g,l,sx+6,cy+25+j*12,'softHi',1));const gt=gainText(aSel,si+1).split(', ');gt.forEach((l,j)=>DT(g,l,sx+6,cy+52+j*12,'upg',1));});return 76;});
  if(d.elite)row('verh','Eliteprogramm',(cx,cy,cw)=>{const L=fitLines('Jeder 4. Verband kommt gleich als Elite: Leben ×'+d.elite.hp+', '+d.elite.text,cw,2).lines;L.forEach((l,j)=>DT(g,l,cx,cy+10+j*12,'soft',1));return L.length*12;});
  d.behaviours.filter(b=>b.kind!=='elite').forEach(b=>row('verh',b.name,(cx,cy,cw)=>{const L=fitLines(b.text,cw,2).lines;L.forEach((l,j)=>DT(g,l,cx,cy+10+j*12,'soft',1));return L.length*12;}));
  if(d.trick)row('spez','Spezialisierung: '+d.trick.name,(cx,cy,cw)=>{const L=fitLines(d.trick.text,cw,2).lines;L.forEach((l,j)=>DT(g,l,cx,cy+10+j*12,'soft',1));return L.length*12;});
  if(d.keystone){const bk=(all.find(q=>q.unit===d.unit)||{}).keystone;row('ks','Schlussstein: '+d.keystone.name+(bk&&bk.boughtAt?' (gekauft, Tor '+bk.boughtAt+')':' (ab 10:00)'),(cx,cy,cw)=>{const L=fitLines(d.keystone.rule,cw,2).lines;L.forEach((l,j)=>DT(g,l,cx,cy+10+j*12,'soft',1));return L.length*12;});}
  if(!d.chain&&!d.elite&&!d.trick&&!d.keystone&&!d.behaviours.length)DT(g,'Für diese Einheit gibt es keinen Ausbau.',x,y+12,'muted',1);}

function ausbauTab(hits){ausbauB(hits);}


/* ================= Reiter „Gelände“ – drei Varianten (Nutzer 10.12.: gern mit Spielgrafiken) =================
   Bodenbilder aus den Gelände-Atlanten des Spiels (tiles1–3, walls), Figuren mit ihrer Laufanimation.
   A „Tafel“: Gelände × Bewegungsart als Balken. B „Karten“: je Gelände eine Karte mit Bodenbild. C „Strecke“: vier Bahnen,
   je Bewegungsart läuft eine Einheit durch alle Böden – man sieht, wo sie langsamer wird oder hängen bleibt. */
const GA={x:12,y:106,w:936,h:426};
const MV=()=>LAND.moves,TERR=()=>LAND.terrain;
const TERR_SHORT={meadow:'Offen, alle kommen gut voran.',forest:'Deckung für Fußtruppen, blockiert Sicht.',mud:'Bremst – vor allem Räder.',snow:'Bremst leicht, hinterlässt Spuren.',
  mountain:'Unpassierbar, blockiert Sicht.',gorge:'Nur Schweber kommen drüber; man schießt darüber.',rubble:'Bremst Räder; Katapulte werfen von hier Felsen.',wall:'Blockiert, bis ihn schwere Einheiten brechen.',waste:'Nach einem Ruf kurz nicht formbar.'};
const STA_SHORT={workshop:'Fabriken der Lane bauen schneller.',siegeTower:'Ab 8:00 mehr Schaden an Gebäuden und HQ.',windvale:'Truppen der Lane laufen schneller.',hospital:'Truppen der Lane heilen sich.',
  shield:'Haltende Truppen bekommen einen Schild.',flak:'Turm, der Würfe und Schweber abschießt.',barrier:'Gegner in der Nähe werden langsamer.',sensor:'Sicht über die Mitte, entdeckt Getarnte.',junction:'Marschbefehle greifen schneller.'};
function spTxt(v,x,y,al,st){if(v>0)return DT(g,Math.round(v*100)+' %',x,y,st||'soft',1,al);vMark(-1,al==='r'?x-7:al==='c'?x-3:x,y-7);}
function speedBar(x,y,w,v){g.fillStyle='rgba(4,6,10,.7)';g.fillRect(x,y,w,8);if(v<=0){g.fillStyle='#ff8a78';for(let i=0;i<w;i+=4)g.fillRect(x+i,y+3,2,2);return;}
  const c=v>=.9?'#9be37b':v>=.7?'#ffd36a':'#ff9a6a';g.fillStyle=c;g.fillRect(x+1,y+1,Math.round((w-2)*Math.min(1,v)),6);}
function stationsRow(hits,y){const x0=X(GA.x+12);DT(g,'Stationen',x0,y+10,'muted',1);DT(g,'allein im Kreis stehen nimmt sie ein – sie hilft dann deiner Lane',x0+ownWidth('Stationen')+10,y+10,'muted',1);y+=16;let x=x0;
  LAND.stations.forEach((s2,i)=>{const id='st_'+s2.id,hv=hot===id,w=ownWidth(s2.name)+30;if(x+w>X(GA.x+GA.w-12)){x=x0;y+=22;}frameBox(x,y,w,18,hv?'sel':'hot');g.fillStyle=rgba(fc(),.3);g.fillRect(x+2,y+2,14,14);DT(g,s2.letter,x+9,y+13,'gold',1,'c');DT(g,s2.name,x+22,y+13,hv?'gold':'soft',1);
    aTip(hits,id,x,y,w,18,s2.name+': '+(STA_SHORT[s2.id]||s2.text));x+=w+6;});}
/* Strecke (Nutzer 10.12.: gewählt). Alle Bewegungsarten laufen gleichzeitig, nach jedem Boden warten alle aufeinander –
   so sieht man den direkten Vergleich. Vertreter nur aus der gewählten Fraktion; fehlt eine Bewegungsart, bleibt die Bahn leer. */
const LORDER=['meadow','forest','mud','snow','rubble','waste','wall','gorge','mountain'];
function moverOwn(m){const L=m.units.map(unitOf).filter(u=>u&&u.faction===FK[fac]);return L.find(u=>!/hero|Held/.test(u.source))||L[0]||null;}
let RACE=null;
function raceStep(M,T,segW){if(!RACE||RACE.fac!==fac)RACE={fac,k:0,f:{},stop:{},pause:.8,after:'go',last:t};
  const R=RACE,dt=Math.min(.1,Math.max(0,t-R.last));R.last=t;const act=M.filter(m=>moverOwn(m)&&R.stop[m.id]==null);
  if(R.pause>0){R.pause-=dt;if(R.pause<=0){if(R.after==='reset'){RACE=null;return;}if(R.after==='next'){R.k++;act.forEach(m=>R.f[m.id]=0);}R.after='';}return;}
  if(R.k>=T.length||!act.length){R.pause=2.2;R.after='reset';return;}
  let done=true;act.forEach(m=>{const v=m.speed[T[R.k].id];if(v<=0){R.stop[m.id]=R.k;return;}const f=R.f[m.id]||0;if(f<1){R.f[m.id]=Math.min(1,f+dt*46*v/segW);done=false;}});
  if(done){const left=M.filter(m=>moverOwn(m)&&R.stop[m.id]==null);if(R.k+1>=T.length||!left.length){R.pause=2.2;R.after='reset';}else{R.pause=.7;R.after='next';}}}
function landC(hits){panel(GA,'');const T=LORDER.map(id=>TERR().find(q=>q.id===id)),M=MV();
  const x0=X(GA.x+12),LW=112,sx=x0+LW,segW=Math.floor((GA.w-24-LW)/T.length),y0=Y(GA.y+10),LH=66;raceStep(M,T,segW);const R=RACE||{k:0,f:{},stop:{},pause:1};
  T.forEach((t2,i)=>{const x=sx+i*segW,id='rt_'+t2.id;DT(g,fitLines(t2.name,segW-4,1).lines[0],x+segW/2,y0+10,hot===id?'gold':R.k===i?'ivory':'soft',1,'c');aTip(hits,id,x,y0,segW,14+M.length*LH,t2.name+': '+(TERR_SHORT[t2.id]||t2.hint));});
  M.forEach((m,j)=>{const y=y0+16+j*LH,u=moverOwn(m);
    T.forEach((t2,i)=>{const im=AS['terr_'+t2.id],x=sx+i*segW;if(im)g.drawImage(im,0,0,segW,LH-4,x,y,segW,LH-4);g.fillStyle=u?'rgba(4,6,10,.35)':'rgba(4,6,10,.72)';g.fillRect(x,y,segW,LH-4);
      const v=m.speed[t2.id];g.fillStyle='rgba(4,6,10,.7)';g.fillRect(x+2,y+LH-18,segW-4,12);spTxt(v,x+segW/2,y+LH-8,'c',!u?'muted':v>=.9?'good':v>=.7?'gold':'bad');});
    g.fillStyle=rgba(fc(),.5);g.fillRect(sx,y+LH-4,segW*T.length,1);
    if(u){por(u,x0,y+8,32);frameBox(x0,y+8,32,32,'');}else frameBox(x0,y+8,32,32,'');
    DT(g,m.name,x0+38,y+22,u?'ivory':'muted',1);DT(g,u?fitLines(u.name,LW-40,1).lines[0]:'keine Einheit',x0+38,y+34,'muted',1);aTip(hits,'rm_'+m.id,x0,y,LW-4,LH-4,m.name+': '+m.hint);
    if(!u)return;
    const st=R.stop[m.id],kk=st!=null?st:R.k,f=st!=null?0:(R.f[m.id]||0),p=Math.max(12,kk*segW+f*segW),moving=st==null&&R.pause<=0&&f<1;
    const W2=WALK[u.unit];if(W2){const fr=W2.fr[((t*(moving?10:3))|0)%W2.fr.length],[bx0,,bx1,by1]=W2.bb,px=Math.round(sx+p-(bx0+bx1)/2),py=y+LH-20-by1;
      g.save();g.beginPath();g.rect(sx,y-20,segW*T.length,LH+16);g.clip();g.fillStyle='rgba(0,0,0,.35)';g.fillRect(px+bx0+4,y+LH-21,bx1-bx0-8,2);g.drawImage(fr,px,py);g.restore();}});
  stationsRow(hits,y0+16+M.length*LH+10);}


/* ================= Reiter „Eigenheiten“ – drei Varianten (Nutzer 10.12.) =================
   Inhalt wie im Spiel (codex.ts traitsTab): die besonderen Regeln jeder Fraktion und ihre Schlusssteine; Bilder aus dem Spiel
   (Figuren, Elite-Figuren, Bodenbilder, Waffensymbole). A „Karten“ im Spielstil, B „Liste“ mit Detail, C „Schaubild“. */
let tSel=0;
const TRAITS={
  technoclan:[
    {k:'netz',t:'Netz',l:'Verbände nahe beieinander verbinden sich.',m:'Verbände derselben Lane, die nah beieinander stehen, verbinden sich zu einem Netz (höchstens 6, mit Commander 8). Leuchtende Linien zeigen es.',v:{units:['sniper','plasma','gunner']}},
    {k:'bau',t:'Bausteine',l:'Fällt ein Mitglied, erbt das nächste seinen Baustein.',m:'Jede Einheit bringt einen Baustein mit – ihre Spezialität. Erbt ein Verband einen fremden Baustein, kann er das zusätzlich. Gleiche stapeln schwächer.',v:{units:['hoverscout']},list:'blocks'},
    {k:'elite',t:'Elite',l:'Ab 4 Bausteinen – oder über das Eliteprogramm.',m:'Mit 4 Bausteinen steigt ein Verband zur Elite auf: doppeltes Leben, voll geheilt, jeder Baustein in Elite-Fassung. Der häufigste Baustein bestimmt die Art.',v:{elite:'colossus'},list:'elite'},
    {k:'rep',t:'Reparatur',l:'Nano-Heiler flicken die Truppe im Feld.',m:'Nano-Heiler reparieren verletzte Verbände in ihrer Nähe.',v:{units:['nanomedic']}}],
  myriaden:[
    {k:'schwarm',t:'Schwarm',l:'Je mehr Myrs beisammen, desto stärker.',m:'Myriaden-Verbände werden stärker, je mehr von ihnen beisammen sind – Drohnen ab 6 Nachbarn mit Durchschlag +1.',v:{units:['drone','drone','drone']}},
    {k:'muni',t:'Lebende Munition',l:'Kanone und Katapult verschießen eigene Drohnen.',m:'Myr-Kanone und Myr-Katapult verschießen eigene Einheiten: Drohnen-Trupps und Verspotter landen mitten beim Gegner.',v:{units:['myrcannon','catapult']}},
    {k:'uhr',t:'Lebensuhr',l:'Drohnen leben kurz – am Ende in Todeswut.',m:'Drohnen altern: Sie leben nur eine Weile und greifen am Ende in Todeswut an.',v:{units:['drone']}},
    {k:'zers',t:'Zersetzung',l:'Drohnen weichen die Rüstung schwerer Ziele auf.',m:'Viele Treffer von Drohnen schwächen die Rüstung schwerer Ziele – davon profitieren alle eigenen Einheiten.',v:{icon:'zersetzung',units:['drone']}},
    {k:'gelege',t:'Gelege',l:'Die Brut lässt ihre Verbände gemeinsam schlüpfen.',m:'Die Myr-Brut sammelt ihre Verbände im Gelege und lässt sie gemeinsam schlüpfen.',v:{units:['drone','bomber','hound']}},
    {k:'nichts',t:'Nichts geht verloren',l:'Sphären zerfallen in Drohnen.',m:'Fällt eine Battlesphäre, zerfällt sie in Drohnen.',v:{units:['sphere','drone']}}],
  terraformer:[
    {k:'tf',t:'Terraformer',l:'Legt Boden und ruft darauf ein Wesen.',m:'Der Terraformer legt den führenden Boden seiner Lane und ruft auf einem 2×2-Block ein Wesen. Welches, gibst du je Lane im Menü „Boden“ vor.',v:{units:['terraformer'],terr:'meadow'}},
    {k:'boden',t:'Eigener Boden',l:'Wächter und Gerufene sind auf ihrem Boden stärker.',m:'Wächter und Gerufene bekommen auf ihrem eigenen Boden ihren Boden-Bonus.',v:{units:['wardMeadow'],terr:'meadow'}},
    {k:'oed',t:'Ödland',l:'Nach einem Ruf ist der Boden kurz ausgelaugt.',m:'Nach einer Beschwörung wird der Boden zu Ödland: kurz nicht formbar, Wächter und Gerufene sind dort nicht stärker. Für den Lane-Bonus zählt er weiter, danach kehrt er zurück.',v:{terr:'waste'}},
    {k:'syn',t:'Lane-Bonus',l:'Genug eigener Boden in einer Lane hilft dort allen deinen Truppen.',m:'Liegen in einer Lane '+LAND.laneMin+' eigene Kacheln eines Bodens, hilft er dort allen deinen Truppen. Natürlicher Boden zählt erst, wenn du ihn kaufst.',v:{terr:'forest'},list:'syn'}]};
const KEYS_OF=f=>LAND.keys.filter(k=>k.faction===f);
function trList(){return TRAITS[FK[fac]];}
/* Bild eines Merkmals in einem Kasten: Bodenbild als Grund, Figuren 1× bodenbündig, ggf. Symbol */
function trVisual(tr,x,y,w,h){const v=tr.v||{};g.fillStyle='rgba(4,6,10,.65)';g.fillRect(x,y,w,h);
  if(v.terr&&AS['terr_'+v.terr]){g.save();g.beginPath();g.rect(x,y,w,h);g.clip();for(let tx=0;tx<w;tx+=128)for(let ty=h-64;ty>-64;ty-=64)g.drawImage(AS['terr_'+v.terr],x+tx,y+ty);g.fillStyle='rgba(4,6,10,.25)';g.fillRect(x,y,w,h);g.restore();}
  const us=(v.units||[]).map(unitOf).filter(Boolean);if(v.elite){const R=UFE[v.elite]||UF[v.elite];if(R){const [bx0,,bx1,by1]=R.bb;g.save();g.beginPath();g.rect(x,y,w,h);g.clip();g.drawImage(R.fr[((t*8)|0)%R.fr.length],Math.round(x+w/2-(bx0+bx1)/2),y+h-3-by1);g.restore();}}
  const n=us.length;us.forEach((u,i)=>{const R=UF[u.unit];if(!R)return;const [bx0,,bx1,by1]=R.bb,cx=x+Math.round(w*(i+1)/(n+1));g.save();g.beginPath();g.rect(x,y,w,h);g.clip();g.drawImage(R.fr[((t*8+i*3)|0)%R.fr.length],Math.round(cx-(bx0+bx1)/2),y+h-3-by1);g.restore();});
  if(v.icon){const im=AS['w32_'+v.icon]||AS['u32_'+v.icon];if(im)g.drawImage(im,x+w-36,y+4);}
}
function trSubList(tr,x,y,w,maxH,hits){const f=FK[fac];let yy=y;const line=(id,draw,tip)=>{if(yy-y+40>maxH)return;draw(yy);aTip(hits,id,x,yy,w,38,tip);yy+=40;};
  if(tr.list==='blocks')LAND.blocks.forEach((b,i)=>{const u=unitOf(b.unit);line('tb'+i,yy=>{if(u){por(u,x,yy,32);}DT(g,b.name,x+30,yy+10,'gold',1);fitLines(b.copies[0],w-30,2).lines.forEach((l,q)=>DT(g,l,x+30,yy+22+q*12,'soft',1));},b.name+(u?' ('+u.name+')':'')+': '+b.copies.join(' · '));});
  if(tr.list==='elite')LAND.blocks.forEach((b,i)=>{const u=unitOf(b.unit);line('te'+i,yy=>{if(u){por(u,x,yy,32);}DT(g,b.name+' (Elite)',x+30,yy+10,'gold',1);fitLines(b.elite,w-30,2).lines.forEach((l,q)=>DT(g,l,x+30,yy+22+q*12,'soft',1));},b.name+' als Elite: '+b.elite);});
  if(tr.list==='syn')LAND.synergy.forEach((s2,i)=>{line('ts'+i,yy=>{const im=AS['tt_'+s2.ground];if(im)g.drawImage(im,x,yy,24,24);DT(g,s2.name,x+30,yy+10,'gold',1);fitLines(s2.text,w-30,2).lines.forEach((l,q)=>DT(g,l,x+30,yy+22+q*12,'soft',1));},s2.name+': '+s2.text);});
  if(tr.list==='keys')KEYS_OF(f).forEach((k2,i)=>{const u=unitOf(k2.unit);line('tk'+i,yy=>{if(u)por(u,x,yy,32);DT(g,k2.name,x+30,yy+10,'gold',1);fitLines(k2.rule,w-30,2).lines.forEach((l,q)=>DT(g,l,x+30,yy+22+q*12,'soft',1));},k2.name+': '+k2.rule);});
  return yy-y;}
/* B: Liste + Detail */
function traitsB(hits){const L=trList();if(tSel>=L.length)tSel=0;panel(BL,'');let x=X(BL.x+10),y=Y(BL.y+10);
  L.forEach((tr,i)=>{const id='tl_'+tr.k,on=tSel===i,hv=hot===id;frameBox(x,y,BL.w-20,30,on?'sel':hv?'hot':'');const v=tr.v||{};
    const ic=v.icon?(AS['w16_'+v.icon]||AS['u16_'+v.icon]):null;if(ic)g.drawImage(ic,x+6,y+7);else if(v.terr&&AS['tt_'+v.terr])g.drawImage(AS['tt_'+v.terr],x+5,y+5,20,20);else if(v.units&&unitOf(v.units[0])){g.save();g.beginPath();g.rect(x+4,y+3,24,24);g.clip();por(unitOf(v.units[0]),x,y+1,32);g.restore();}else if(v.elite){g.save();g.beginPath();g.rect(x+4,y+3,24,24);g.clip();por(unitOf(v.elite),x,y+1,32);g.restore();}
    DT(g,tr.t,x+34,y+19,on?'gold':'soft',1);hits.push({id,x,y,w:BL.w-20,h:30,label:tr.t,click:()=>{tSel=i;},enter:()=>{hot=id;},leave:()=>{if(hot===id)hot='';}});y+=34;});
  const tr=L[tSel];panel(BR,'');x=X(BR.x+14);y=Y(BR.y+12);const W=BR.w-28;DT(g,tr.t,x,y+22,'ivory',2);
  trVisual(tr,x,y+34,200,90);frameBox(x-1,y+33,202,92,'');fitLines(tr.m,W-216,6).lines.forEach((l,j)=>DT(g,l,x+216,y+46+j*13,'soft',1));
  y+=136;if(tr.list){g.fillStyle=rgba(fc(),.3);g.fillRect(x,y,W,1);y+=8;const half=Math.floor((W-12)/2),items=tr.list==='keys'?KEYS_OF(FK[fac]).length:tr.list==='syn'?LAND.synergy.length:LAND.blocks.length,per=Math.ceil(items/2);
    // zwei Spalten
    const save=trSubList;let h=save({...tr},x,y,half,per*40,hits);const tr2={...tr};
    if(items>per){const sub=tr.list;const orig=LAND;const slice=(arr)=>arr.slice(per);
      if(sub==='blocks'||sub==='elite'){const bk=LAND.blocks;LAND.blocks=bk.slice(per);trSubList(tr2,x+half+12,y,half,per*40,hits);LAND.blocks=bk;}
      else if(sub==='syn'){const sy=LAND.synergy;LAND.synergy=sy.slice(per);trSubList(tr2,x+half+12,y,half,per*40,hits);LAND.synergy=sy;}
      else if(sub==='keys'){const ks=LAND.keys,mine=KEYS_OF(FK[fac]);LAND.keys=mine.slice(per);trSubList(tr2,x+half+12,y,half,per*40,hits);LAND.keys=ks;}}}}
function traitsTab(hits){traitsB(hits);}

function landTab(hits){landC(hits);}

/* ---------- Bild für Bild ---------- */
let hitKey='';const HIT={};
function syncHits(list){const key=list.map(h=>h.id+':'+[h.x,h.y,h.w,h.h].map(Math.round).join(',')).join('|');list.forEach(h=>{HIT[h.id]=h;});if(key===hitKey)return;hitKey=key;const seen=new Set();
  for(const h of list){seen.add(h.id);let b=box.querySelector('[data-id="'+h.id+'"]');
    if(!b){b=document.createElement('button');b.className='hit';b.dataset.id=h.id;const id=h.id;b.addEventListener('click',()=>{const x=HIT[id];if(x&&x.click)x.click();});
      const en=()=>{const x=HIT[id];if(!x)return;if(x.enter)x.enter();else hot=id;},lv=()=>{const x=HIT[id];if(!x)return;if(x.leave)x.leave();else if(hot===id)hot='';};
      b.addEventListener('mouseenter',en);b.addEventListener('focus',en);b.addEventListener('mouseleave',lv);b.addEventListener('blur',lv);box.appendChild(b);}
    b.textContent=h.label;Object.assign(b.style,{left:Math.round(h.x)+'px',top:Math.round(h.y)+'px',width:Math.round(h.w)+'px',height:Math.round(h.h)+'px'});}
  for(const b of [...box.children])if(!seen.has(b.dataset.id))b.remove();}
let BGC=null;
function buildBG(){const c=mk(LW,LH),q=c.getContext('2d'),id=q.createImageData(LW,LH),d=id.data;
  const pal=THEME==='holo'?['#070a10','#05070c','#030408']:THEME==='schlicht'?['#17131a','#110e14','#0b090d']:['#1d1927','#141119','#100e15'],top=hex(pal[0]),midc=hex(pal[1]),low=hex(pal[2]);
  for(let y=0;y<LH;y++)for(let x=0;x<LW;x++){const v=y/LH;let col=v<.55?(dith(x,y,v/.55)?midc:top):(dith(x,y,(v-.55)/.45)?low:midc);
    if(THEME==='holo'&&x%8===0&&y%8===0)col=hex('#12202a');const k=(y*LW+x)*4;d[k]=col[0];d[k+1]=col[1];d[k+2]=col[2];d[k+3]=255;}
  q.putImageData(id,0,0);return c;}
/* Höhe der Ausbau-Tafel nach Inhalt; Vorschau und Werte bekommen den Rest */
function measureBottom(u){if(!u)return 60;const n=upRows(u).length;return n?28+n*22+8:60;}
let BOTMAX=0,KALL=1;
function relayout(){if(!BOTMAX&&ready){BOTMAX=Math.max(...all.map(measureBottom));WROWS=Math.max(2,...all.map(u=>wirkLayout(u).rows));}const bh=clamp(BOTMAX||150,80,210);BOT.h=bh;BOT.y=532-bh;MID.h=RIGHT.h=BOT.y-8-106;}
function clipTo(p,fn){g.save();g.beginPath();g.rect(X(p.x),Y(p.y),p.w,p.h);g.clip();try{fn();}finally{g.restore();}}
function render(){relayout();g.imageSmoothingEnabled=false;const hits=[];if(BGC)g.drawImage(BGC,0,0);if(!ready){DT(g,'Lädt …',LW/2,LH/2,'muted',2,'c');return;}
  beam();if(sub==='counter')counterTab(hits);else if(sub==='basics')basicsTab(hits);else if(sub==='build')clipTo(AB,()=>ausbauTab(hits));else if(sub==='terrain')clipTo(GA,()=>landTab(hits));else if(sub==='traits')clipTo(GA,()=>traitsTab(hits));else{clipTo(LEFT,()=>leftList(hits));clipTo(MID,()=>mid(hits));clipTo(RIGHT,right);clipTo(BOT,()=>bottom(hits));}header(hits);drawTip();
  if(THEME==='holo'){const by=Math.round((t*60)%(LH+80))-40;g.fillStyle=rgba(fc(),.05);g.fillRect(0,by,LW,26);g.fillStyle=rgba(fc(),.08);g.fillRect(0,by+12,LW,2);}
  syncHits(hits);}
function fit(){const full=!!document.fullscreenElement,aw=full?screen.width:Math.max(320,window.innerWidth),ah=full?screen.height:Math.max(300,window.innerHeight);S=Math.max(1,Math.floor(Math.min(aw/960,ah/540)));
  LW=Math.max(960,Math.floor(aw/S));LH=Math.max(540,Math.floor(ah/S));OX=Math.floor((LW-960)/2);OY=Math.floor((LH-540)/2);
  cv.width=LW;cv.height=LH;g=cv.getContext('2d');cv.style.width=LW*S+'px';cv.style.height=LH*S+'px';frame.style.width=LW*S+'px';frame.style.height=LH*S+'px';
  box.style.width=LW+'px';box.style.height=LH+'px';box.style.transform=`scale(${S})`;BGC=buildBG();hitKey='';}
function toggleFull(){const el=frame;try{if(document.fullscreenElement)document.exitFullscreen();else el.requestFullscreen().catch(()=>toast('Vollbild wird hier nicht unterstützt'));}catch(e){toast('Vollbild wird hier nicht unterstützt');}}

/* ---------- Steuerung aus dem Spiel ---------- */
const SUB_OF = { units: 'units', counters: 'counter', basics: 'basics', tree: 'build', terrain: 'terrain', traits: 'traits' };
let open = false, raf = 0, last = 0;
const onResize = () => fit();
const onFull = () => setTimeout(fit, 60);
function loop(n) { if (!open) return; const now = n / 1000, dt = last ? Math.min(.1, now - last) : 0; last = now; t += dt; render(); raf = requestAnimationFrame(loop); }
/** Pfeiltasten: in der Liste weiter (Einheiten) bzw. Gegner wechseln (Konter-Ratgeber). */
function arrows(k) {
  const fwd = k === 'arrowdown' || k === 'arrowright', back = k === 'arrowup' || k === 'arrowleft';
  if (!fwd && !back) return false;
  if (sub === 'counter' && ksub === 'rat') { const L = facUnits(efac), i = L.indexOf(esel); esel = L[(i + (fwd ? 1 : L.length - 1)) % L.length]; selT = t; return true; }
  if (sub !== 'units' || !sel) return false;
  const list = DATA[FK[fac]].groups.flatMap((gr) => gr.units), i = list.indexOf(sel);
  pick(list[(i + (fwd ? 1 : list.length - 1)) % list.length]);
  return true;
}
return {
  /** Öffnen bzw. auf den Zustand bringen: Fraktion, Reiter, gekaufte Schlusssteine der laufenden Partie. */
  show(state, sheets) {
    // Gekaufte Schlusssteine: dieselben Objekte behalten (Auswahl bleibt), nur die Werte nachtragen.
    if (sheets) FK.forEach((f) => sheets[f].groups.forEach((gr, gi) => gr.units.forEach((u, ui) => { const o = DATA[f].groups[gi]?.units[ui]; if (o && o.unit === u.unit) Object.assign(o, u); })));
    const fi = FK.indexOf(state.faction);
    if (fi >= 0 && fi !== fac) { fac = fi; sel = null; }
    sub = SUB_OF[state.tab] || 'units';
    hot = ''; BD.detail = null;
    if (ready && !sel) pick(DATA[FK[fac]].groups[0].units[0]);
    loadAll();
    if (!open) {
      open = true; last = 0;
      window.addEventListener('resize', onResize);
      document.addEventListener('fullscreenchange', onFull);
      fit();
      raf = requestAnimationFrame(loop);
      // Fokus auf den Rahmen: Tab führt dann in die Knöpfe, Pfeiltasten wechseln die Einheit.
      frame.focus({ preventScroll: true });
    }
  },
  hide() {
    if (!open) return;
    open = false;
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', onResize);
    document.removeEventListener('fullscreenchange', onFull);
    if (document.fullscreenElement === frame) document.exitFullscreen().catch(() => {});
  },
  /** Tasten (kleingeschrieben wie in game.ts); true = verbraucht. Esc und F1 schließt das Spiel selbst. */
  key(k) {
    if (!open) return false;
    if (k === 'f') { toggleFull(); return true; }
    return arrows(k);
  },
  /** Für Tests: gewählte Einheit, Reiter, Fraktion. */
  state() { return { unit: sel && sel.unit, sub, faction: FK[fac], ready }; },
};
}
