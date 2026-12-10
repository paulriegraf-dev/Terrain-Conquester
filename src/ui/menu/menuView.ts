// @ts-nocheck – aus dem Canvas-Prototyp übernommen (Artifact „Menüfluss“, Version 11); die Schnittstelle unten ist typisiert.
/**
 * Hauptmenü (10.12.): Titelbild „Felsenpass“ (400×224, ganzzahlig skaliert) mit Gefechten auf drei Gängen und dem Menü
 * Einzelspieler · Mehrspieler · Übersicht · Einstellungen; Einzelspieler führt in die Fraktionswahl (960×540): drei
 * hängende Stoffbanner (überfahren zeigt Farbe und Effekte der Fraktion), erst die eigene, dann den Gegner (oder Zufall),
 * dann senkt sich das Konsolen-Banner mit der gezeichneten Karte, Schwierigkeit, „Optionen“ (Seite, Stationen) und dem
 * Wappen zum Starten. Unten links „Truppenübersicht“ (F1-Übersicht), unten rechts Tutorial und Test-Box.
 * Mehrspieler (11.12.): Titelseite „Raum erstellen / Raum beitreten“ (Code-Feld), dann dieselbe Bannerwahl als Lobby –
 * jeder wählt seine Fraktion (Banner wandert auf seine Seite), gegenüber erscheint die des Mitspielers; sind beide fest,
 * senkt sich die Konsole: der Host stellt Karte, Seite und Beschleuniger ein und startet, der Gast sieht mit.
 * Bedienung über unsichtbare Knöpfe über der Leinwand (Maus, Tastatur, Gamepad, Screenreader).
 */
import { BAYER, OWN, STY, clamp, dith, drawText, ease, easeIn, easeOut, easeOutBack, fDraw, fWidth, hex, hs, mk, ownWidth, shade, still, textCanvas, txtW, wrapText } from '../pixel/pixelText';
import { OVERTIME_VARIANTS, OVERTIME_VARIANT_IDS } from '../../data/rules';
import { MENU_IMG } from './menuAssets';
import { menuData } from './menuData';

void OWN; void ease; void fDraw; void fWidth; void shade; void txtW;

export function createMenu(root, hooks) {
const MAPDATA = menuData();
const MUS = { enabled: true, volume: 0.7, track: '', saved: 0, local: false, code: '' };
const frame = document.createElement('div'); frame.className = 'mn-frame';
const tcv = document.createElement('canvas'); tcv.className = 'mn-title'; tcv.width = 400; tcv.height = 224;
const thit = document.createElement('div'); thit.className = 'mn-hits';
const selEl = document.createElement('div'); selEl.className = 'mn-sel'; selEl.hidden = true;
const scv = document.createElement('canvas'); scv.width = 960; scv.height = 540;
const shit = document.createElement('div'); shit.className = 'mn-hits mn-shits';
selEl.append(scv, shit);
const ov = document.createElement('canvas'); ov.className = 'mn-ov'; ov.width = 10; ov.height = 10;
// Raum-Code (Beitreten): echtes Eingabefeld über der Zeile „Code“, unsichtbar – gezeichnet wird in der Pixelschrift.
const codeIn = document.createElement('input');
codeIn.className = 'mn-code'; codeIn.maxLength = 8; codeIn.autocomplete = 'off'; codeIn.spellcheck = false;
codeIn.setAttribute('aria-label', 'Raum-Code'); codeIn.hidden = true;
frame.append(tcv, thit, selEl, ov, codeIn);
root.append(frame);

let rt=0;
const tweens=[];
function tween(delay,dur,fn,done){tweens.push({s:rt+delay,dur:Math.max(.001,still?dur*.3:dur),fn,done});}
function runTweens(){for(let i=tweens.length-1;i>=0;i--){const w=tweens[i];if(rt<w.s)continue;const p=Math.min(1,(rt-w.s)/w.dur);w.fn(p);if(p>=1){tweens.splice(i,1);if(w.done)w.done();}}}

/* ================= Titelbild ================= */
const Title=(function(){
const W=400,H=224;
const cv=tcv,ctx=cv.getContext('2d');ctx.imageSmoothingEnabled=false;
const st={active:0,logoDY:0,menuDX:0,flashT:-9,toast:null,page:'main'};
let t=0;
const bg=new Image();bg.src=MENU_IMG.title;
const GLYPH={
  T:["######","######","..##..","..##..","..##..","..##..","..##..","..##.."],
  E:["######","######","##....","#####.","#####.","##....","######","######"],
  R:["#####.","######","##..##","######","#####.","##.##.","##..##","##..##"],
  A:[".####.","######","##..##","##..##","######","######","##..##","##..##"],
  I:["######","######","..##..","..##..","..##..","..##..","######","######"],
  N:["##..##","###.##","######","######","##.###","##..##","##..##","##..##"],
  C:[".#####","######","##....","##....","##....","##....","######",".#####"],
  O:[".####.","######","##..##","##..##","##..##","##..##","######",".####."],
  Q:[".####.","######","##..##","##..##","##..##","##.###","######",".#####"],
  U:["##..##","##..##","##..##","##..##","##..##","##..##","######",".####."],
  S:[".#####","######","##....","#####.",".#####","....##","######","#####."],
};
/* Logo „Elfenbein, verwittert“: Blockbuchstaben mit Keilen, abgeschlagenen Kanten und Rissen */
let LOGO=null;
function logoLayer(){if(LOGO)return LOGO;
  const M=new Int16Array(W*H).fill(-1);const words=[['TERRAIN',3],['CONQUESTER',2]];const right=W-14;let top=10;const rows=[];let li=0;
  words.forEach(([word,k],wi)=>{const gwd=6*k,gap=k,total=word.length*gwd+(word.length-1)*gap;let x=right-total,ymin=H,ymax=0;
    [...word].forEach(ch=>{const g=GLYPH[ch];
      for(let r=0;r<8;r++)for(let c=0;c<6;c++){if(g[r][c]!=='#')continue;for(let j=0;j<k;j++)for(let i=0;i<k;i++){const px=x+c*k+i,py=top+r*k+j;M[py*W+px]=li;ymin=Math.min(ymin,py);ymax=Math.max(ymax,py);}}
      for(const r of [0,7])for(let c=0;c<6;c++){if(g[r][c]!=='#')continue;const py=r===0?top:top+r*k+k-1;
        if(c===0||g[r][c-1]!=='#')M[py*W+x+c*k-1]=li;if(c===5||g[r][c+1]!=='#')M[py*W+x+c*k+k]=li;}
      x+=gwd+gap;li++;});
    rows.push([ymin,ymax]);top=ymax+(wi===0?6:0);});
  const inM=(x,y)=>x>=0&&x<W&&y>=0&&y<H&&M[y*W+x]>=0;
  const kill=[];for(let y=0;y<H;y++)for(let x=0;x<W;x++){if(!inM(x,y))continue;const edge=!inM(x-1,y)||!inM(x+1,y)||!inM(x,y-1)||!inM(x,y+1);if(edge&&hs(x>>1,y>>1)>.84)kill.push(y*W+x);}
  kill.forEach(i=>M[i]=-1);
  const crack=new Uint8Array(W*H);
  for(let n=0;n<14;n++){let x=Math.floor(hs(n,7)*W),y=Math.floor(hs(n,8)*60)+8;for(let s=0;s<6;s++){if(inM(x,y))crack[y*W+x]=1;x+=hs(n,s)>.5?1:0;y+=1;}}
  const out=new ImageData(W,H),o=out.data,put=(x,y,h)=>{if(x<0||y<0||x>=W||y>=H)return;const k=(y*W+x)*4,[r,g,b]=hex(h);o[k]=r;o[k+1]=g;o[k+2]=b;o[k+3]=255;};
  const near=(x,y)=>{for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++)if(inM(x+i,y+j))return true;return false;};
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){if(inM(x,y))continue;if(near(x,y))put(x,y,'#1a1410');else if(inM(x-2,y-2)||inM(x-1,y-2)||inM(x-2,y-1))put(x,y,'#0c0a0e');}
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const v=M[y*W+x];if(v<0)continue;const ri=v<7?0:1,[t0,t1]=rows[ri],f=(y-t0)/Math.max(1,t1-t0);
    let c=!inM(x,y-1)?'#ffffff':f<.45?'#f4ecd8':f<.8?'#d8cdb4':'#a89c84';if(!inM(x+1,y)&&f>.3)c='#a89c84';if(crack[y*W+x])c='#6e6150';put(x,y,c);}
  const cc=mk(W,H);cc.getContext('2d').putImageData(out,0,0);return LOGO={canvas:cc,rows};}
const MAIN_ITEMS=['Einzelspieler','Mehrspieler','Übersicht','Einstellungen'];
function settingsItems(){return['Musik: '+(MUS.enabled?'an':'aus'),'Lautstärke ‹ '+Math.round(MUS.volume*100)+' % ›','Startmusik: '+MUS.track,'Partien exportieren ('+MUS.saved+')','Zurück'];}
function mpItems(){return['Raum erstellen','Raum beitreten','Test im selben Browser: '+(MUS.local?'an':'aus'),'Zurück'];}
function joinItems(){return['Code: '+(MUS.code?MUS.code+(MUS.code.length<8?'_':''):'_____'),'Beitreten','Zurück'];}
const items=()=>st.page==='settings'?settingsItems():st.page==='mp'?mpItems():st.page==='join'?joinItems():MAIN_ITEMS;
function menuMetrics(){const top=logoLayer().rows[1][1]+22,lh=19;
  return items().map((s,i)=>{const T=textCanvas(s,'ivory'),base=top+i*lh;return{base,x:W-16-T.w,w:T.w,row:[base-T.B0+T.t0,base-T.B0+T.t1]};});}
function drawMenu(){const m=menuMetrics(),a=st.active,dx=st.menuDX;
  const ab=m[a],x0=Math.min(...m.map(l=>l.x))-18+dx,y0=ab.row[0]-4,y1=ab.row[1]+4;
  ctx.fillStyle='rgba(12,10,16,.72)';ctx.fillRect(x0,y0,W-x0,y1-y0);
  for(let x=x0;x<W;x++){ctx.fillStyle=(x>>1)%2?'#e8c070':'#8a5a26';ctx.fillRect(x,y0-1,1,1);ctx.fillRect(x,y1,1,1);}
  m.forEach((l,i)=>{let sty=i===a?'gold':'ivory';if(i===a&&rt-st.flashT<.36)sty=((rt-st.flashT)*14|0)%2?'gold':'flash';drawText(ctx,items()[i],l.x+dx,l.base,sty,1);});
  const cy=Math.round((ab.row[0]+ab.row[1])/2),bx=Math.min(...m.map(l=>l.x))-10+dx;
  ctx.fillStyle='#0b0a0e';ctx.fillRect(bx-1,cy-4,6,9);ctx.fillStyle='#ffe08a';for(let k=0;k<4;k++)ctx.fillRect(bx+k,cy-3+k,1,7-2*k);
  if(st.toast&&rt<st.toast.until){const l=m[st.toast.i];drawText(ctx,st.toast.msg||'',l.x-14+dx,l.base,'softHi',1,'r');}}

/* --- Gefechte auf den drei Gängen (aus dem Titelbild übernommen) --- */
const FAC={tc:{acc:'#7fe0ff',n:3,hp:3,rate:1.5},myr:{acc:'#ff6ad5',n:6,hp:1,rate:.8},tf:{acc:'#9be37b',n:4,hp:2,rate:1.1}};
const LANES=[
  {B:[52,214],T:[118,98],fac:['tc','myr'],home:[-.06,.5],front:[.1,.3],cover:[{u:.035,dx:-28,type:'forest'},null]},
  {B:[200,224],T:[201,74],fac:['tf','tc'],home:[-.06,.5],front:[.05,.19],cover:[{u:.045,dx:0,type:'wall'},{u:.205,dx:0,type:'wall'}]},
  {B:[332,224],T:[228,80],fac:['myr','tf'],home:[-.06,.5],front:[.1,.3],cover:[null,null]},
];
function lanePos(l,u){const k=3,s=(1-1/(1+k*u))/(1-1/(1+k));return{x:l.B[0]+(l.T[0]-l.B[0])*s,y:l.B[1]+(l.T[1]-l.B[1])*s};}
const R=.3,sides=[];
LANES.forEach((l,li)=>[0,1].forEach(s=>{const f=FAC[l.fac[s]];const side={lane:l,li,s,f,dir:s===0?1:-1,mode:'advance',hold:0,spawnT:0,units:[]};
  for(let i=0;i<f.n;i++)side.units.push(newUnit(side,i,l.front[s]-side.dir*(.02+Math.random()*.05)));sides.push(side);}));
function newUnit(side,i,u){return{shotT:-9,i,u,tu:u,hp:side.f.hp,cd:Math.random()*side.f.rate,dead:0,flash:0,spread:((i%3)-1)*9+(i>=3?4:0)+(Math.random()-.5)*3,row:i>=3?1:0};}
const enemyOf=side=>sides.find(o=>o.li===side.li&&o.s!==side.s);
const alive=side=>side.units.filter(u=>!u.dead);
function frontU(side){const a=alive(side);if(!a.length)return side.lane.home[side.s];return side.dir>0?Math.max(...a.map(u=>u.u)):Math.min(...a.map(u=>u.u));}
const coverOf=side=>side.lane.cover[side.s];
function inCover(side,un){const c=coverOf(side);return!!c&&Math.abs(un.u-c.u)<.03;}
const shots=[];
function step(dt){t+=dt;
  for(const side of sides){const en=enemyOf(side),a=alive(side),ea=alive(en),f=side.f,L=side.lane;
    if(side.mode!=='retreat'&&a.length<=Math.ceil(f.n*.34))side.mode='retreat';
    else if(side.mode==='retreat'&&a.length>=f.n){side.mode='advance';side.hold=0;}
    else if(side.mode==='hold'){side.hold+=dt;if(side.hold>(side.wait||(side.wait=3+Math.random()*4))&&(a.length>=ea.length||Math.random()<.004)){side.mode='push';side.pushT=0;side.wait=0;}}
    else if(side.mode==='push'){side.pushT+=dt;if(side.pushT>4+Math.random()*3){side.mode='advance';side.hold=0;}}
    const c=coverOf(side),ef=frontU(en);
    let goal=side.mode==='retreat'?L.home[side.s]:(c?c.u:L.front[side.s]);
    if(side.mode==='push')goal=(c?c.u:L.front[side.s])+side.dir*.08;
    goal=side.dir>0?Math.min(goal,ef-.07):Math.max(goal,ef+.07);
    let arrived=true;
    for(const un of side.units){if(un.dead){un.dead+=dt;continue;}
      un.tu=goal-side.dir*un.row*.025+(side.mode==='retreat'?0:Math.sin(t*.45+un.i*1.7+side.li)*.015);const d=un.tu-un.u,sp=(side.mode==='retreat'?.05:.03)*dt;
      if(Math.abs(d)>.004){un.u+=Math.sign(d)*Math.min(Math.abs(d),sp);arrived=false;}
      un.flash=Math.max(0,un.flash-dt);un.cd-=dt;const tg=ea.filter(e=>Math.abs(e.u-un.u)<R);
      if(un.cd<=0&&tg.length&&(side.mode!=='retreat'||Math.random()<.3)){un.cd=f.rate*(.7+Math.random()*.6);un.shotT=t;
        const e=tg[Math.floor(Math.random()*tg.length)];shots.push({from:un,fs:side,to:e,ts:en,t0:t,dur:.3+Math.random()*.2});}}
    if(side.mode==='advance'&&arrived)side.mode='hold';
    side.units=side.units.filter(u=>!u.dead||u.dead<1.4);side.spawnT+=dt;
    if(side.units.length<f.n&&side.spawnT>(side.mode==='retreat'?1.6:3.2)){side.spawnT=0;const used=new Set(side.units.map(u=>u.i));let i=0;while(used.has(i))i++;side.units.push(newUnit(side,i,L.home[side.s]));}}
  for(let k=shots.length-1;k>=0;k--){const s=shots[k];if(t-s.t0<s.dur)continue;
    if(!s.done){s.done=true;const e=s.to;if(!e.dead){const p=inCover(s.ts,e)?.16:.42;if(Math.random()<p){e.hp--;e.flash=.1;if(e.hp<=0)e.dead=.001;}}}
    if(t-s.t0>s.dur+.12)shots.splice(k,1);}}
function figPos(side,un){const p=lanePos(side.lane,un.u),c=coverOf(side);
  let dx=un.spread+Math.sin(t*.4+un.i*2.1)*3;if(c&&c.type==='forest'){const w=Math.max(0,1-Math.abs(un.u-c.u)/.1);dx=dx*(1-w)+(c.dx+un.spread*.6)*w;}
  return{x:p.x+dx*1.2,y:p.y+un.row*(side.s===0?4:-3)};}
const SPR={};
function prepUnused(src,cb){const im=new Image();im.onload=()=>{const c=mk(im.width,im.height),g=c.getContext('2d');g.drawImage(im,0,0);
  const d=g.getImageData(0,0,c.width,c.height).data;let bot=0,top=c.height;for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++)if(d[(y*c.width+x)*4+3]>0){bot=Math.max(bot,y);top=Math.min(top,y);}
  cb({c,bot,top});};im.src=src;}
function prepC(c){const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let bot=0,top=c.height;for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++)if(d[(y*c.width+x)*4+3]>0){bot=Math.max(bot,y);top=Math.min(top,y);}return{c,bot,top};}
function sprEntry(base,walk,shoot){const f=prepC(base),n=f.c,w=n.width,h=n.height;
  const wh=mk(w,h),g=wh.getContext('2d');g.drawImage(n,0,0);g.globalCompositeOperation='source-in';g.fillStyle='#ffffff';g.fillRect(0,0,w,h);
  const rot=mk(h,w),r=rot.getContext('2d');r.translate(h,0);r.rotate(Math.PI/2);r.drawImage(n,0,0);
  const fl=mk(w,h),fg=fl.getContext('2d');fg.translate(w,0);fg.scale(-1,1);fg.drawImage(n,0,0);
  return{base:f,wh:{c:wh,bot:f.bot},fl:{c:fl,bot:f.bot},rot,w,h,bot:f.bot,top:f.top,walk:walk.map(prepC),shoot:shoot.map(prepC)};}
function slice(im,n){const w=im.width/n,out=[];for(let i=0;i<n;i++){const c=mk(w,im.height);c.getContext('2d').drawImage(im,-i*w,0);out.push(c);}return out;}
for(const f of ['tc','myr','tf']){
  const a=new Image();a.onload=()=>{const fr=slice(a,9);SPR[f+'_back']=sprEntry(fr[0],fr.slice(1,5),fr.slice(5,9));};a.src=MENU_IMG['troop_'+f];
  const b=new Image();b.onload=()=>{const c=mk(b.width,b.height);c.getContext('2d').drawImage(b,0,0);SPR[f+'_front16']=sprEntry(c,[],[]);};b.src=MENU_IMG['troop_'+f+'_front'];}
const spriteFor=side=>SPR[side.lane.fac[side.s]+'_'+(side.s===0?'back':'front16')]||null;
function drawSprite(sp,pos,un,side){const yb=Math.round(pos.y),x0=Math.round(pos.x-sp.w/2);
  if(un.dead){if(un.dead<.12)ctx.drawImage(sp.wh.c,x0,yb-sp.bot-1);ctx.globalAlpha=Math.max(0,1-Math.max(0,un.dead-.7)/.7);ctx.drawImage(sp.rot,Math.round(pos.x-sp.h/2),yb-sp.w+Math.round(sp.w*.55));ctx.globalAlpha=1;return;}
  const moving=Math.abs(un.tu-un.u)>.004,s=t-un.shotT,animated=sp.walk.length===4&&sp.shoot.length===4;let fr=sp.base,lift=0;
  if(un.flash>0)fr=sp.wh;else if(animated&&s<.4)fr=sp.shoot[Math.min(3,Math.floor(s/.1))];else if(animated&&moving)fr=sp.walk[((t*8+un.i*1.3)|0)%4];
  else if(!animated&&moving){if(((t*6+un.i*.37)|0)%2)fr=sp.fl;else lift=1;}
  if(!animated&&s<.08)lift=-1;
  ctx.fillStyle='rgba(10,8,12,.45)';ctx.fillRect(x0+3,yb,sp.w-6,1);ctx.drawImage(fr.c,x0,yb-fr.bot-1-lift);
  if(!animated&&s<.1){const mx=x0+Math.round(sp.w*.65),my=yb-fr.bot-1+sp.top+Math.round((sp.bot-sp.top)*.45);
    ctx.fillStyle='#fff6d0';ctx.fillRect(mx,my,1,1);ctx.fillStyle=side.f.acc;ctx.fillRect(mx-1,my,1,1);ctx.fillRect(mx+1,my,1,1);ctx.fillRect(mx,my+1,1,1);}}
function drawTroops(){const list=[];for(const side of sides)for(const un of side.units)list.push({side,un,p:figPos(side,un)});list.sort((a,b)=>a.p.y-b.p.y);
  for(const o of list){const sp=spriteFor(o.side);if(sp)drawSprite(sp,o.p,o.un,o.side);}
  for(const s of shots){const a=figPos(s.fs,s.from),b=figPos(s.ts,s.to),p=Math.min(1,(t-s.t0)/s.dur);
    const ax=a.x+3,ay=a.y-(s.fs.s===0?14:8),bx=b.x,by=b.y-8;ctx.fillStyle=s.fs.f.acc;
    if(p<1){ctx.fillRect(Math.round(ax+(bx-ax)*p),Math.round(ay+(by-ay)*p),1,1);if(p<.1){ctx.fillStyle='#fff6d0';ctx.fillRect(Math.round(ax),Math.round(ay),1,1);}}
    else{ctx.fillRect(Math.round(bx)-1,Math.round(by),3,1);ctx.fillRect(Math.round(bx),Math.round(by)-1,1,3);}}}
function render(){ctx.imageSmoothingEnabled=false;ctx.fillStyle='#0b0a0e';ctx.fillRect(0,0,W,H);if(bg.complete&&bg.naturalWidth)ctx.drawImage(bg,0,0);drawTroops();
  ctx.drawImage(logoLayer().canvas,0,Math.round(st.logoDY));drawMenu();}
if(still){for(let i=0;i<400;i++)step(.05);}
return{st,get ITEMS(){return items();},menuMetrics,render,step:dt=>{if(!still)step(dt);}};
})();

/* ================= Fraktionswahl ================= */
const Sel=(function(){
const cv=scv,box=shit;let g=cv.getContext('2d');
const F=[{id:'tc',name:'Technoclan',tag:'Elite durch Protokolle',col:'#5fd0ff',ink:'inkTc'},
         {id:'myr',name:'Myriaden',tag:'Masse mit Lebensuhr',col:'#ff9a3c',ink:'inkMyr'},
         {id:'tf',name:'Terra-Former',tag:'Naturgewalt',col:'#9bd65a',ink:'inkTf'}];
/* Aufstellung der echten Spiel-Sprites je Fraktion: [Einheit, Versatz zur Drittelmitte, Reihe (0 hinten, 1 vorn), fliegt] */
const LINEUP=[[['colossus',-40,0],['commander',50,0],['gunner',-104,1],['gunner',6,1]],
              [['sphere',-50,0],['swarmmind',40,0],['drone',-4,0,1],['hound',-104,1],['hound',16,1]],
              [['landformer',-34,0],['wardMeadow',54,0],['terraformer',-100,1],['wardMeadow',2,1]]];
/* Karten aus dem Spiel (src/data/maps): Gelände, HQs, Außenposten, Beschreibung, Stationspaare */
const MAPS=['Zufällige Karte',...MAPDATA.maps.map(m=>m.name)];
const TCOL={};MAPDATA.terrain.forEach(t2=>TCOL[t2.char]=t2.color);
const DIFFINFO={normal:'Entscheidet gemächlich und greift öfter zur zweitbesten Wahl.',paulslike:'Entscheidet schnell und nimmt immer die beste Wahl.'};
let optOpen=false,stMode='random';
function stationChoices(){const pool=mapI===0?[]:MAPDATA.maps[mapI-1].pool,both='Oben und unten je eine – wer sie hält, stärkt seine Lane.';
  const pi=i=>pool[i]?'Oben '+pool[i].top+', unten '+pool[i].bottom+'.':both;
  return[{v:'random',label:'Zufall aus dem Pool der Karte',info:both},{v:'main',label:pool[0]?'Hauptpaarung: '+pool[0].label:'Hauptpaarung',info:pi(0)},
    ...pool.slice(1).map((q,i)=>({v:'pair'+(i+1),label:q.label,info:pi(i+1)})),{v:'off',label:'Aus (keine Stationen)',info:'Ohne Stationen.'}];}
function wrapText(str,maxW){const words=str.split(' '),lines=[];let cur='';for(const w2 of words){const tr=cur?cur+' '+w2:w2;if(ownWidth(tr)>maxW&&cur){lines.push(cur);cur=w2;}else cur=tr;}if(cur)lines.push(cur);return lines;}
let LW=960,LH=540,OY=0,TWd=320,t=0,ready=false;const Y=v=>OY+v;
const SRC=[],UF={};let BGC=null,COL=[],HALO=[],PARCH=null,SEAL=null;const SK={};
function loadImg(src){return new Promise(r=>{const im=new Image();im.onload=()=>r(im);im.onerror=()=>r(null);im.src=src;});}

/* --- Banner: Name in eigener Schrift auf die Pergamentrolle, Platz für das Wachssiegel merken --- */
function finishSrc(c,sx,sy){const w=c.width,h=c.height,dark=mk(w,h),q=dark.getContext('2d');q.drawImage(c,0,0);q.globalCompositeOperation='source-atop';q.fillStyle='rgba(8,6,12,.62)';q.fillRect(0,0,w,h);
  const d=c.getContext('2d').getImageData(0,0,w,h).data,op=(x,y)=>d[(y*w+x)*4+3]>40;let best=0,rx0=0,rx1=w-1;
  for(let y=0;y<Math.floor(h*.3);y++){let n=0,a=w,b=0;for(let x=0;x<w;x++)if(op(x,y)){n++;a=Math.min(a,x);b=Math.max(b,x);}if(n>best){best=n;rx0=a;rx1=b;}}
  const hang=[.2,.8].map(f=>{const x=Math.round(rx0+(rx1-rx0)*f);let y=0;while(y<h-1&&!op(x,y))y++;return[x,y];});
  return{c,dark,w,h,sx,sy,hang};}
function bannerSrc(f,im){const c=mk(im.width,im.height),q=c.getContext('2d');q.drawImage(im,0,0);
  const d=q.getImageData(0,0,c.width,c.height).data,cream=i=>d[i+3]>0&&d[i]>190&&d[i+1]>165&&d[i+2]>110&&d[i]-d[i+2]<90;
  let best=-1,by=0,bx0=0,bx1=0;
  for(let y=Math.floor(c.height*.4);y<c.height;y++){let n=0,x0=c.width,x1=0;for(let x=0;x<c.width;x++)if(cream((y*c.width+x)*4)){n++;x0=Math.min(x0,x);x1=Math.max(x1,x);}if(n>best){best=n;by=y;bx0=x0;bx1=x1;}}
  const cx=(bx0+bx1)/2,tr=Math.round(cx+ownWidth(f.name)/2);drawText(q,f.name,cx+1,by+5,'parchHi',1,'c');drawText(q,f.name,cx,by+4,'ink',1,'c');
  return finishSrc(c,Math.min(c.width-8,Math.max(bx1-2,tr+9)),by+(tr+9>bx1+2?6:0));}
function randomSrc(){const w=150,h=240,c=mk(w,h),q=c.getContext('2d');
  for(let y=10;y<h;y++){const notch=y>h-26?Math.round((y-(h-26))*2.6):-1;for(let x=8;x<w-8;x++){if(notch>=0&&Math.abs(x-w/2)<notch)continue;
    const e=x<12||x>w-13||(notch>=0&&Math.abs(Math.abs(x-w/2)-notch)<2)||y>h-2;const trim=x===14||x===w-15;
    q.fillStyle=e?'#1a1720':trim?'#8a8494':(hs(x>>1,y>>1)>.9?'#2f2b37':'#38333f');q.fillRect(x,y,1,1);}}
  const rod=['#2a1a10','#8a5a30','#b07a44','#8a5a30','#5a3a20','#2a1a10'];rod.forEach((col,i)=>{q.fillStyle=col;q.fillRect(2,4+i,w-4,1);});
  q.fillStyle='#c8963e';q.fillRect(0,3,4,8);q.fillRect(w-4,3,4,8);
  drawText(q,'?',w/2,128,'ivory',6,'c');
  const sy=176;q.fillStyle='#3a2614';q.fillRect(26,sy-8,w-52,16);q.fillStyle='#e6d3a8';q.fillRect(27,sy-7,w-54,14);drawText(q,'Zufall',w/2,sy+4,'ink',1,'c');
  return finishSrc(c,w-30,sy);}
/* --- Spiel-Sprites: Streifen in Einzelbilder, unterstes Pixel je Bild, gespiegelte Fassung --- */
function frames(img,cell,n){const out=[];for(let i=0;i<n;i++){const c=mk(cell,cell),q=c.getContext('2d');q.drawImage(img,i*cell,0,cell,cell,0,0,cell,cell);
  const d=q.getImageData(0,0,cell,cell).data;let bot=0;for(let y=0;y<cell;y++)for(let x=0;x<cell;x++)if(d[(y*cell+x)*4+3]>0)bot=y;
  const fl=mk(cell,cell),fq=fl.getContext('2d');fq.translate(cell,0);fq.scale(-1,1);fq.drawImage(c,0,0);out.push({c,fl,bot});}return out;}
const assets=Promise.all([...F.map((f,i)=>loadImg(MENU_IMG['banner_'+f.id]).then(im=>{SRC[i]=bannerSrc(f,im);}))])
  .then(()=>{SRC[3]=randomSrc();ready=true;layout();});

const conAssets=loadImg(MENU_IMG.console).then(im=>{CONI.b=im;conReady=true;});void conAssets;

/* --- Vorberechnete Pixelflächen (gedithert) --- */
/* Hintergrund aus PixelLab (Varianten a–c), ganzzahlig so groß skaliert, dass er die Fläche deckt, dann abgedunkelt */
const BGI={};let bgVar='plain';
function buildBG(){if(bgVar==='plain'){const c=mk(LW,LH),q=c.getContext('2d'),id=q.createImageData(LW,LH),d=id.data,top=hex('#1d1927'),mid=hex('#141119'),low=hex('#100e15');
  for(let y=0;y<LH;y++)for(let x=0;x<LW;x++){const v=y/LH,col=v<.55?(dith(x,y,v/.55)?mid:top):(dith(x,y,(v-.55)/.45)?low:mid),k=(y*LW+x)*4;d[k]=col[0];d[k+1]=col[1];d[k+2]=col[2];d[k+3]=255;}
  q.putImageData(id,0,0);return c;}
  if(bgVar==='k'){const c=mk(LW,LH),q=c.getContext('2d');q.fillStyle='#0c0b10';q.fillRect(0,0,LW,LH);return c;}const im=BGI[bgVar];if(!im)return buildBG0();const c=mk(LW,LH),q=c.getContext('2d');q.imageSmoothingEnabled=false;
  const k=Math.max(2,Math.ceil(Math.max(LW/im.width,LH/im.height))),dw=im.width*k,dh=im.height*k;q.drawImage(im,Math.round((LW-dw)/2),Math.round((LH-dh)/2),dw,dh);
  const d=q.getImageData(0,0,LW,LH),dd=d.data;for(let i=0;i<dd.length;i+=4){const l=dd[i]*.3+dd[i+1]*.59+dd[i+2]*.11;dd[i]=(dd[i]*.3+l*.7)*.17+10;dd[i+1]=(dd[i+1]*.3+l*.7)*.17+9;dd[i+2]=(dd[i+2]*.3+l*.7)*.17+14;}q.putImageData(d,0,0);const gr=q.createLinearGradient(0,Y(300),0,LH);gr.addColorStop(0,'rgba(8,6,12,0)');gr.addColorStop(1,'rgba(8,6,12,.55)');q.fillStyle=gr;q.fillRect(0,Y(300),LW,LH-Y(300));
  return c;}
function buildBG0(){const c=mk(LW,LH),q=c.getContext('2d'),id=q.createImageData(LW,LH),d=id.data,gy=Y(440);
  const r1=[],r2=[];for(let x=0;x<LW;x++){r1[x]=gy-Math.round(72+24*Math.sin(x*.0105+1.3)+13*Math.sin(x*.029+2.1)+6*Math.sin(x*.083)+hs(x>>2,5)*3);
    r2[x]=gy-Math.round(30+14*Math.sin(x*.016+4.2)+7*Math.sin(x*.047+.7)+hs(x>>1,9)*2);}
  const top=hex('#1d1927'),mid=hex('#141119'),low=hex('#100e15');
  for(let y=0;y<LH;y++)for(let x=0;x<LW;x++){let col;
    if(y>=gy)col=hex(y===gy?'#2b2531':y<gy+3?'#1c1822':hs(x>>1,y>>1)>.93?'#17131b':'#0f0c12');
    else if(y>=r2[x])col=hex(y===r2[x]?'#211c28':'#110e15');
    else if(y>=r1[x])col=hex(y===r1[x]?'#29233a':(y>gy-46&&dith(x,y,(y-(gy-46))/60))?'#211d2b':'#19151f');
    else{const v=y/gy;col=v<.6?(dith(x,y,v/.6)?mid:top):(dith(x,y,(v-.6)/.4)?low:mid);}
    const k=(y*LW+x)*4;d[k]=col[0];d[k+1]=col[1];d[k+2]=col[2];d[k+3]=255;}
  q.putImageData(id,0,0);return c;}
/* Farbschein als weiches Licht (Alpha je Pixel), damit das Drittel nicht flimmert */
function buildCol(col){const w=Math.ceil(TWd)+1,c=mk(w,LH),q=c.getContext('2d'),id=q.createImageData(w,LH),d=id.data,[r,gg,b]=hex(col);
  for(let y=0;y<LH;y++){const v=clamp((y-Y(30))/(LH-Y(30)),0,1);for(let x=0;x<w;x++){const e=clamp(Math.min(x,w-x)/70,0,1),a=(.04+Math.pow(v,1.4)*.42)*(.25+.75*e);
    const k=(y*w+x)*4;d[k]=r;d[k+1]=gg;d[k+2]=b;d[k+3]=Math.round(a*255);}}q.putImageData(id,0,0);return c;}
function buildHalo(col){const c=mk(300,320),q=c.getContext('2d'),id=q.createImageData(300,320),d=id.data,[r,gg,b]=hex(col);
  for(let y=0;y<320;y++)for(let x=0;x<300;x++){const dx=(x-150)/150,dy=(y-150)/165,dd=Math.sqrt(dx*dx+dy*dy);if(dd>=1)continue;const k=(y*300+x)*4;d[k]=r;d[k+1]=gg;d[k+2]=b;d[k+3]=Math.round(Math.pow(1-dd,1.8)*255);}
  q.putImageData(id,0,0);return c;}
function makeParch(w,h){const c=mk(w,h),q=c.getContext('2d'),id=q.createImageData(w,h),d=id.data;
  for(let y=0;y<h;y++){const L=1+Math.floor(hs(y>>1,3)*3),Rr=1+Math.floor(hs(y>>1,4)*3);
    for(let x=L;x<w-Rr;x++){const de=Math.min(x-L,w-Rr-1-x),n=hs(x,y);let col='#e6d3a8';
      if(n<.05)col='#d6bf8e';else if(n>.975)col='#f2e4c4';if(hs(x>>2,y)>.988)col='#d9c495';
      const st1=Math.hypot(x-70,y-330),st2=Math.hypot(x-300,y-120);if((st1<30&&dith(x,y,.35*(1-st1/30)))||(st2<22&&dith(x,y,.3*(1-st2/22))))col='#d4bc8c';
      if(de<1)col='#a8874f';else if(de<3)col='#c4a56c';else if(de<6&&hs(x,y>>1)>.45)col='#d4bb85';
      const k=(y*w+x)*4,[r,gg,b]=hex(col);d[k]=r;d[k+1]=gg;d[k+2]=b;d[k+3]=255;}}
  q.putImageData(id,0,0);return c;}
function makeSeal(){const c=mk(40,40),q=c.getContext('2d');
  for(let y=0;y<40;y++)for(let x=0;x<40;x++){const dx=x-19.5,dy=y-19.5,dd=Math.hypot(dx,dy),a=Math.atan2(dy,dx),rr=15+Math.sin(a*5+1)*1.1+hs(Math.round(a*8),2)*1.2;
    let col=null;if(dd<rr){const l=(-dx-dy)/(rr*1.4);col=l>.55?'#e0604e':l>.2?'#bf3a2c':l<-.5?'#6e140d':'#a3241a';
      if(dd>9&&dd<10.6)col='#7a160f';else if(dd>=8&&dd<=9&&dx+dy<0)col='#cf4a3c';
      const ax=Math.abs(dx),ay=Math.abs(dy);if((ax<1.2&&ay<6.5)||(ay<1.2&&ax<6.5)||(Math.abs(ax-ay)<.8&&ax<3.6))col=(dx+dy>0)?'#d0574a':'#6e140d';}
    else if(dd<rr+1.2)col='#3a0806';
    if(col){q.fillStyle=col;q.fillRect(x,y,1,1);}}return c;}

/* --- Zustand --- */
let step='me',me=-1,foe=null,hover=-1,hot='',mapI=1,diff='normal',side='links';
let clashT=-9,flipT=-9,flipFrom=1,startT=-9,moreT=-9,circT={diff:-9,side:-9},hdText='',hdA=0,rndA=0;
const mkBan=fi=>({fi,x:0,y:-999,vx:0,vy:0,tx:0,ty:0,want:false,at:0,shown:false,hov:0,dim:0,shake:0,seal:false,sealT:-9,ph:Math.random()*6});
const PICK=[0,1,2].map(mkBan),FOEC=[0,1,2].map(mkBan),MINE=mkBan(0),RND=mkBan(3);
const OPP=mkBan(3);
const ALL=()=>[...PICK,...FOEC,MINE,RND,OPP];
/* Mehrspieler: Stand der Lobby aus dem Spiel (LobbyView), eigene Seite, Fraktion des Mitspielers (oder -1) */
let MODE='ki',LOB=null;
const isHost=()=>!!LOB&&LOB.role==='host';
const linked=()=>!!LOB&&LOB.status==='connected';
const mySide=()=>MODE==='mp'&&LOB?(LOB.role==='host'?LOB.settings.hostSide:1-LOB.settings.hostSide):(side==='links'?0:1);
function oppIdx(){if(!LOB)return -1;const st=LOB.settings,f=LOB.role==='host'?st.guestFaction:(st.hostReady?st.hostFaction:null);return f?FKEY.indexOf(f):-1;}
function layout(){const ty=Y(104);
  PICK.forEach((b,i)=>{b.tx=Math.round(TWd*(i+.5));b.ty=ty;});
  FOEC.forEach((b,i)=>{b.tx=Math.round(step==='set'&&foe===i?TWd*2.5:TWd*(1.333+i*.667));b.ty=ty;});
  MINE.tx=Math.round(TWd*.5);MINE.ty=ty;RND.tx=Math.round(TWd*2.5);RND.ty=ty;
  if(MODE==='mp'){const ms=mySide();MINE.tx=Math.round(TWd*(ms?2.5:.5));OPP.tx=Math.round(TWd*(ms?.5:2.5));OPP.ty=ty;}}
function sceneFor(k){if(step==='me')return hover>=0&&k===hover?hover:-1;
  if(MODE==='mp'){const ms=mySide()?2:0;if(k===ms)return me;if(k===2-ms)return foe!=null&&foe>=0?foe:-1;return -1;}
  if(k===0)return me;if(k===2){if(step==='foe')return hover;return foe!=null&&foe>=0?foe:-1;}return -1;}
const dirFor=k=>k===2?-1:1;

/* --- Farbe je Drittel (nur Schein und Teilchen, keine Truppen beim Überfahren) --- */
const glow=[0,0,0];
function updGlow(dt){for(let k=0;k<3;k++){const on=sceneFor(k)>=0;glow[k]+=((on?1:0)-glow[k])*Math.min(1,dt*(on?5:3.2));}}
const lastF=[-1,-1,-1];
/* --- Gegenüberstellung nach der Wahl: Gelände wächst von beiden Rändern, dann je drei Truppen ---
   Auswahl je Fraktion, von der Mitte nach außen: leichte Einheit, Anführer, schwere Einheit. */
/* je Fraktion sechs Truppen, von der Mitte nach außen; Reihe 0 hinten, 1 vorn; f = fliegt */
const FACE=[[['gunner',0,1],['gunner',.18,0],['commander',.36,1],['gunner',.52,0],['colossus',.72,1],['colossus',.95,0]],
            [['hound',0,1],['drone',.16,0,1],['hound',.34,1],['swarmmind',.52,0],['sphere',.72,1],['sphere',.95,0]],
            [['wardMeadow',0,1],['terraformer',.18,0],['wardMeadow',.36,1],['terraformer',.52,0],['landformer',.72,1],['landformer',.95,0]]];
const fo={a:0,L:null,R:null,terL:0,terR:0,seam:false,rf:0};
let TER=[];
function mkLine(f,dir,sil){const span=Math.min(LW/2-256,380);return{f,dir,sil,units:FACE[f].map(([n,q,row,fly],j)=>{const d=214+q*span,slot=Math.round(LW/2-dir*d);return{n,row,fly:!!fly,slot,x:slot-dir*240,ph:Math.random()*20,go:t+.75+j*.1};})};}
function startFaceoff(){fo.tl=me;fo.tr=foe>=0?foe:3;fo.L=mkLine(me,1,false);fo.R=mkLine(foe>=0?foe:fo.rf,-1,foe<0);fo.terL=0;fo.terR=0;fo.seam=false;}
/* Boden aus PixelLab-Kacheln (Stil C): je Seite gespiegelt gekachelt, der aufgewühlte Rand zeigt zur Mitte;
   in der Mitte gehen beide Böden über ein Dither-Band ineinander über, oben blendet der Boden weich ein. */
const TERI=[];let TCOMP=null,TKEY='';
const TDAT=[];
function tileData(f){if(TDAT[f])return TDAT[f];const im=TERI[f],m=4,w=im.width-2*m,h=im.height-2*m,c=mk(w,h),q=c.getContext('2d');q.drawImage(im,-m,-m);return TDAT[f]=q.getImageData(0,0,w,h);}
/* Eine Seite: Kacheln von der Mitte nach außen (aufgewühlter Rand an der Mitte), Stöße horizontal und vertikal per Dither verblendet */
function terSide(f){const T=tileData(f),w=T.width,h=T.height,td=T.data,TH=LH-Y(400),half=Math.round(LW/2),out=new ImageData(LW,TH),o=out.data,OV=48,OVy=28;
  for(let y=0;y<TH;y++){let j=Math.floor(y/(h-OVy)),ty=y-j*(h-OVy);if(j>0&&ty<OVy&&ty/OVy<=(BAYER[y&3][(y>>2)&3]+.5)/16)ty+=h-OVy;if(ty>=h)ty=h-1;
    for(let x=0;x<LW;x++){const d=Math.abs(half-1-x)-(x>=half?1:0);let k=Math.floor(d/(w-OV)),dd=d-k*(w-OV);
      if(k>0&&dd<OV&&dd/OV<=(BAYER[y&3][x&3]+.5)/16)dd+=w-OV;if(dd>=w)dd=w-1;const tx=w-1-dd,si=(ty*w+tx)*4,di=(y*LW+x)*4;
      o[di]=td[si];o[di+1]=td[si+1];o[di+2]=td[si+2];o[di+3]=255;}}
  return out;}
function terComp(fl,fr){const key=fl+'|'+fr+'|'+LW+'|'+LH;if(TKEY===key)return TCOMP;TKEY=key;
  const A=terSide(fl),B=terSide(fr),TH=A.height,half=Math.round(LW/2),out=new ImageData(LW,TH),o=out.data,ZW=56;
  for(let y=0;y<TH;y++)for(let x=0;x<LW;x++){const k=(y*LW+x)*4;let src=x<half-ZW/2?A:x>=half+ZW/2?B:((x-(half-ZW/2))/ZW>(BAYER[y&3][x&3]+.5)/16?B:A);
    o[k]=src.data[k];o[k+1]=src.data[k+1];o[k+2]=src.data[k+2];o[k+3]=(y<30&&y/30<(BAYER[(y>>1)&3][(x>>1)&3]+.5)/16)?0:255;}
  const c=mk(LW,TH);c.getContext('2d').putImageData(out,0,0);return TCOMP=c;}
const SIL=new Map();
function silh(c){let s2=SIL.get(c);if(s2)return s2;s2=mk(c.width,c.height);const q=s2.getContext('2d');q.drawImage(c,0,0);q.globalCompositeOperation='source-atop';q.fillStyle='#0e0c12';q.fillRect(0,0,c.width,c.height);SIL.set(c,s2);return s2;}
function updFaceoff(dt){const on=step==='set'&&t>clashT+.05,half=LW/2;
  if(on){fo.terL=Math.min(half,fo.terL+dt*half/.85);fo.terR=Math.min(half,fo.terR+dt*half/.85);fo.a=Math.min(1,fo.a+dt*4);
    if(!fo.seam&&fo.terL>=half&&fo.terR>=half){fo.seam=true;burst(half,Y(470),['#d8cdb4','#8a7a5a','#c8b48a'],30,90);}
    for(const Ln of [fo.L,fo.R])if(Ln)for(const u of Ln.units){if(t<u.go)continue;const d=u.slot-u.x;if(Math.abs(d)>.5)u.x+=Math.sign(d)*Math.min(Math.abs(d),150*dt);else u.x=u.slot;}}
  else{fo.terL=Math.max(0,fo.terL-dt*half/.35);fo.terR=Math.max(0,fo.terR-dt*half/.35);fo.a=Math.max(0,fo.a-dt*4);fo.seam=false;}}
function drawTerrain(){if(fo.terL<=0&&fo.terR<=0)return;if(!TERI[fo.tl]||!TERI[fo.tr])return;const src=terComp(fo.tl,fo.tr),gy=Y(400),TH=src.height,half=LW/2;
  const side=(w,right)=>{for(let r=0;r<TH;r+=2){const jag=w>=half-1?0:Math.round(hs(r>>1,right?11:7)*14),ww=Math.max(0,Math.round(w)-jag);if(!ww)continue;
    const sx=right?LW-ww:0;g.drawImage(src,sx,r,ww,2,sx,gy+r,ww,2);}};
  side(fo.terL,false);side(fo.terR,true);}
function drawFaceoff(){if(fo.a<=0)return;g.globalAlpha=fo.a;const list=[];for(const Ln of [fo.L,fo.R])if(Ln)for(const u of Ln.units)list.push([Ln,u]);
  list.sort((a,b)=>a[1].row-b[1].row);
  for(const [Ln,u] of list){const U=UF[u.n];if(!U||t<u.go)continue;g.globalAlpha=fo.a*clamp((t-u.go)/.35,0,1);const walking=u.x!==u.slot,set=walking?U.walk:U.idle,fr=set[((t*(walking?12:8)+u.ph)|0)%set.length];
    const gb=Y(u.row?528:506),base=u.fly?gb-22+Math.round(Math.sin(t*3+u.ph)):gb,x0=Math.round(u.x-U.cell/2),sw=Math.round(U.cell*.42);
    g.fillStyle='rgba(0,0,0,.4)';g.fillRect(Math.round(u.x-sw/2),gb,sw,2);
    let im=Ln.dir>0?fr.c:fr.fl;if(Ln.sil)im=silh(im);g.drawImage(im,x0,base-fr.bot-1);}
  g.globalAlpha=1;}

/* --- Effekte je Fraktion, rund um das Banner im Drittel ---
   Technoclan: aufsteigende Datenstriche, blinkende Bits, kurze Funkenbögen.
   Myriaden: ein Schwarm winziger Funken, der das Banner umkreist, flackernde Glut, Zahnräder.
   Terra-Former: fallende Blätter, die sich drehen, aufsteigende Sporen, Glühwürmchen. */
const P=[];
const GEAR=[["...#...",".#####.",".##.##.","###.###",".##.##.",".#####.","...#..."],[".#...#.","..###..",".##.##.",".#...#.",".##.##.","..###..",".#...#."]];
const LEAF=[["##.",".##"],["##","##"],[".#","##","#."],["###"]];
const SWARM=[[],[],[]];
function banCenter(k){if(MODE==='mp'&&step!=='me'){const ms=mySide()?2:0,b=k===ms?MINE:k===2-ms?OPP:null,S=b&&SRC[b.fi];return S&&b.shown?{x:b.x,y:b.y+S.h*.45,w:S.w,h:S.h}:{x:TWd*(k+.5),y:Y(230),w:170,h:250};}
  const b=step==='me'?PICK[k]:k===0?MINE:(step==='set'&&foe!=null&&foe<0?RND:FOEC[step==='set'?foe:(hover>=0?hover:0)]);
  const S=b&&SRC[b.fi];return S&&b.shown?{x:b.x,y:b.y+S.h*.45,w:S.w,h:S.h}:{x:TWd*(k+.5),y:Y(230),w:170,h:250};}
function emit(k,f,dt){const a=glow[k];if(a<.05||still)return;const B=banCenter(k),chance=n=>Math.random()<n*dt*a;
  const rx=(sp)=>B.x+(Math.random()-.5)*(B.w+sp),ry=()=>B.y+(Math.random()-.5)*B.h;
  if(f===0){if(chance(24))P.push({k:'stream',x:Math.round(rx(70)),y:ry()+B.h*.4,vy:-70-Math.random()*60,len:4+(Math.random()*6|0),life:.5+Math.random()*.6,z:k});
    if(chance(7))P.push({k:'bit',x:Math.round(rx(110)),y:Math.round(ry()),vy:-6,life:.9+Math.random()*.6,z:k,ph:Math.random()*6});
    if(chance(1.6)){const side=Math.random()<.5?-1:1;P.push({k:'arc',x:Math.round(B.x+side*(B.w/2+4)),y:Math.round(ry()),life:.14,z:k,seed:Math.random()*99,dir:side});}}
  if(f===1){if(chance(10))P.push({k:'ember',x:rx(60),y:B.y+B.h*.5,vy:-16-Math.random()*20,life:1.8+Math.random()*1.4,z:k,ph:Math.random()*6});
    if(chance(.9))P.push({k:'gear',x:rx(90),y:B.y+B.h*.5,vx:(Math.random()-.5)*6,vy:-10-Math.random()*6,life:3.2+Math.random(),z:k});}
  if(f===2){if(chance(6))P.push({k:'leaf',x:rx(120),y:B.y-B.h*.55,vy:12+Math.random()*10,life:6,z:k,ph:Math.random()*6,c:['#9bd65a','#6aa83a','#c8d860'][Math.random()*3|0]});
    if(chance(7))P.push({k:'spore',x:rx(80),y:B.y+B.h*.5,vy:-7-Math.random()*7,life:3+Math.random()*2,z:k,ph:Math.random()*6});
    if(chance(1.6))P.push({k:'fly',x:rx(140),y:ry(),life:3+Math.random()*2,z:k,ph:Math.random()*6});}}
function burst(x,y,cols,n,sp){for(let i=0;i<n;i++){const a=Math.random()*Math.PI*2,v=sp*(.4+Math.random()*.8);P.push({k:'burst',x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v*.6,life:.4+Math.random()*.4,c:cols[i%cols.length],z:-1});}}
function updParts(dt){for(let i=P.length-1;i>=0;i--){const p=P[i];p.life-=dt;
  if(p.k==='ember')p.x+=Math.sin(t*3+p.ph)*10*dt;if(p.k==='leaf')p.x+=Math.sin(t*1.4+p.ph)*22*dt;if(p.k==='spore')p.x+=Math.sin(t*1.1+p.ph)*6*dt;
  if(p.k==='fly'){p.x+=Math.sin(t*.7+p.ph)*14*dt;p.y+=Math.cos(t*.9+p.ph*1.3)*10*dt;}
  if(p.k==='burst'){p.vx*=.92;p.vy=p.vy*.92+40*dt;p.x+=p.vx*dt;}
  if(p.k==='gear')p.x+=p.vx*dt;
  if(p.vy)p.y+=p.vy*dt;if(p.life<=0||(p.z>=0&&glow[p.z]<.05))P.splice(i,1);}}
function drawSwarm(){if(still)return;for(let k=0;k<3;k++){if(sceneFor(k)!==1&&!(glow[k]>.05&&lastF[k]===1))continue;const a=glow[k];if(a<.05)continue;const B=banCenter(k);
  for(let i=0;i<34;i++){const sp=.55+(i%5)*.12,an=t*sp*(i%2?1:-1)+i*2.4,rx=B.w*.62+Math.sin(t*.8+i)*14,ry=B.h*.5+Math.cos(t*.6+i*1.7)*16;
    const x=Math.round(B.x+Math.cos(an)*rx),y=Math.round(B.y+Math.sin(an*1.3)*ry*.8);g.globalAlpha=a*(.55+.45*Math.sin(t*6+i));g.fillStyle=i%7===0?'#ff6ad5':i%3?'#ffb060':'#ffd890';g.fillRect(x,y,i%4?2:1,i%4?2:1);
    const tx=Math.round(B.x+Math.cos(an-.06*(i%2?1:-1))*rx),ty2=Math.round(B.y+Math.sin((an-.06*(i%2?1:-1))*1.3)*ry*.8);g.globalAlpha*=.45;g.fillRect(tx,ty2,1,1);}}g.globalAlpha=1;}
function drawParts(){drawSwarm();for(const p of P){const a=p.z>=0?glow[p.z]:1,x=Math.round(p.x),y=Math.round(p.y);g.globalAlpha=clamp(Math.min(1,p.life*2.5)*a,0,1);
  if(p.k==='stream'){g.fillStyle='#1f6f9a';g.fillRect(x-1,y+1,3,p.len);g.fillStyle='#5fd0ff';g.fillRect(x,y,1,p.len);g.fillStyle='#e8fbff';g.fillRect(x,y,1,2);}
  else if(p.k==='bit'){if(Math.sin(t*14+p.ph)>-.2){g.fillStyle='#1f6f9a';g.fillRect(x-1,y-1,4,4);g.fillStyle=Math.sin(t*5+p.ph)>.6?'#e8fbff':'#5fd0ff';g.fillRect(x,y,2,2);}}
  else if(p.k==='arc'){g.fillStyle='#bff4ff';let ax=x,ay=y;for(let sgm=0;sgm<6;sgm++){const nx=ax+p.dir*(2+((p.seed*(sgm+1))|0)%3),ny=ay+(((p.seed*7*(sgm+1))|0)%5)-2;
      for(let s2=0;s2<=4;s2++){g.fillRect(Math.round(ax+(nx-ax)*s2/4),Math.round(ay+(ny-ay)*s2/4),1,1);}ax=nx;ay=ny;}g.fillStyle='#ffffff';g.fillRect(x,y,1,1);}
  else if(p.k==='ember'){const fl=Math.sin(t*18+p.ph)>0;g.fillStyle=p.life>1.2?(fl?'#ffd890':'#ffb060'):(fl?'#ff8a3a':'#c8502a');g.fillRect(x,y,2,2);g.globalAlpha*=.45;g.fillRect(x,y+2,2,2);}
  else if(p.k==='gear'){const G=GEAR[((t*5)|0)%2];g.fillStyle='#6a4a20';for(let r=0;r<7;r++)for(let c=0;c<7;c++)if(G[r][c]==='#')g.fillRect(x+c-3+1,y+r-3+1,1,1);
    g.fillStyle='#c88a3e';for(let r=0;r<7;r++)for(let c=0;c<7;c++)if(G[r][c]==='#')g.fillRect(x+c-3,y+r-3,1,1);g.fillStyle='#f0c66a';g.fillRect(x-1,y-3,1,1);}
  else if(p.k==='leaf'){const Lf=LEAF[((t*3+p.ph)|0)%4];g.fillStyle=p.c;Lf.forEach((row,r)=>{for(let c=0;c<row.length;c++)if(row[c]==='#')g.fillRect(x+c,y+r,1,1);});}
  else if(p.k==='spore'){g.fillStyle='#d8f0a0';g.fillRect(x,y,2,2);g.globalAlpha*=.4;g.fillRect(x-1,y,4,2);}
  else if(p.k==='fly'){const on=Math.sin(t*3+p.ph);if(on>0){g.globalAlpha*=on;g.fillStyle='#f0f080';g.fillRect(x,y,2,2);g.globalAlpha*=.35;g.fillRect(x-2,y,6,2);g.fillRect(x,y-2,2,6);}}
  else if(p.k==='burst'){g.fillStyle=p.c;g.fillRect(x,y,2,1);}}
  g.globalAlpha=1;}

/* --- Banner zeichnen: Pendel und Flattern als ganzzahlige Zeilenversätze, Ketten zum Balken --- */
function updBan(b,dt){const S=SRC[b.fi];if(!S)return;const show=b.want&&t>=b.at;
  if(show&&!b.shown){b.shown=true;b.y=-S.h-60;b.vy=0;b.x=b.tx;b.vx=0;}
  if(!b.shown)return;const ty=show?b.ty:-S.h-120;
  const ky=show?95:70,cy=show?13:10;b.vy+=(ky*(ty-b.y)-cy*b.vy)*dt;b.y+=b.vy*dt;
  b.vx+=(55*(b.tx-b.x)-14*b.vx)*dt;b.x+=b.vx*dt;
  if(!show&&b.y<-S.h-60)b.shown=false;
  b.shake=Math.max(0,b.shake-dt);}
function sealR(b){if(!b.seal)return 0;const p=(t-b.sealT)/.3;if(p<0)return 0;if(p>=1)return 6;return[2,4,6,8,7,6][Math.floor(p*6)];}
function drawMiniSeal(x,y,r){for(let j=-r-1;j<=r+1;j++)for(let i=-r-1;i<=r+1;i++){const d=Math.hypot(i,j);if(d>r+.6)continue;
  g.fillStyle=d>r-.4?'#3a0806':(i+j<-r*.6)?'#e0604e':(i+j>r*.5)?'#7a160f':'#a3241a';g.fillRect(x+i,y+j,1,1);}
  if(r>=5){g.fillStyle='#6e140d';g.fillRect(x-1,y-1,2,2);g.fillStyle='#d0574a';g.fillRect(x+1,y+1,1,1);}}
function drawBan(b){const S=SRC[b.fi];if(!S||!b.shown)return;const w=S.w,h=S.h;
  const sx=b.shake>0?Math.round(Math.sin(t*90)*2):0,x0=Math.round(b.x-w/2)+sx,y0=Math.round(b.y);
  const sway=still?0:Math.sin(t*1.3+b.ph)*1.4,lag=clamp(-b.vx*.03,-10,10),fl=still?0:b.hov*2.4;
  const off=r=>{const k=r/h;return Math.round((sway+lag)*k+fl*k*Math.sin(r/13-t*8+b.ph));};
  // Ketten: vom Ösenhaken am Balken bis genau auf die Stange, Glieder abwechselnd von vorn und von der Seite
  const beam=Y(88);for(const [hx,hy] of S.hang){const ax=x0+hx+off(hy),end=y0+hy;if(end<beam+3)continue;
    g.fillStyle='#1a1820';g.fillRect(ax-2,beam-1,5,3);g.fillStyle='#8a8590';g.fillRect(ax-1,beam-1,3,1);
    for(let yy=beam+1,k=0;yy<end;yy+=4,k++){const hgt=Math.min(5,end-yy+1);
      if(k%2===0){g.fillStyle='#1e1b24';g.fillRect(ax-2,yy,5,hgt);g.fillStyle='#a8a2b0';g.fillRect(ax-1,yy,1,hgt);g.fillRect(ax+1,yy,1,hgt);g.fillStyle='#5e5966';g.fillRect(ax+1,yy+hgt-1,1,1);g.fillStyle='#1e1b24';g.fillRect(ax,yy+1,1,Math.max(0,hgt-2));}
      else{g.fillStyle='#1e1b24';g.fillRect(ax-1,yy,3,hgt);g.fillStyle='#7a7484';g.fillRect(ax,yy,1,hgt);}}
    g.fillStyle='#1e1b24';g.fillRect(ax-2,end-2,5,3);g.fillStyle='#b8b2c0';g.fillRect(ax-1,end-2,3,1);g.fillStyle='#6e6878';g.fillRect(ax-1,end-1,3,1);}
  // Schein hinter dem Banner
  const hc=b.fi<3?HALO[b.fi]:null;if(hc&&b.hov>.02){g.globalAlpha=b.hov*(.5+.1*Math.sin(t*3));g.drawImage(hc,Math.round(b.x-150),y0-20);g.globalAlpha=1;}
  for(let r=0;r<h;r+=2){const o=off(r);g.drawImage(S.c,0,r,w,2,x0+o,y0+r,w,2);if(b.dim>.02){g.globalAlpha=b.dim;g.drawImage(S.dark,0,r,w,2,x0+o,y0+r,w,2);g.globalAlpha=1;}}
  const sr=sealR(b);if(sr){const o=off(S.sy),p=(t-b.sealT)/.3;drawMiniSeal(x0+S.sx+o,y0+S.sy,sr);
    if(p<1.6&&p>0){const R=Math.round(6+p*16);g.globalAlpha=clamp(1-p/1.6,0,1);g.fillStyle='#ffe0b0';for(let a=0;a<24;a++){const an=a/24*Math.PI*2;g.fillRect(Math.round(x0+S.sx+o+Math.cos(an)*R),Math.round(y0+S.sy+Math.sin(an)*R),1,1);}g.globalAlpha=1;}}}
function drawBeam(){const y=Y(80),C=['#120d0a','#4a3020','#6e4a2e','#5a3a24','#4a2e1c','#3a2416','#2a1a10','#120d0a'];
  C.forEach((c,i)=>{g.fillStyle=c;g.fillRect(0,y+i,LW,1);});
  g.fillStyle='#2e1c10';for(let x=7;x<LW;x+=11+((x*7)%5))g.fillRect(x,y+3+(x%2),2,1);
  for(let x=40;x<LW;x+=160){g.fillStyle='#1a1820';g.fillRect(x,y-1,8,10);g.fillStyle='#55505e';g.fillRect(x+1,y+1,1,1);g.fillRect(x+6,y+6,1,1);}}

/* --- Konsole: Stoffbanner aus PixelLab, Abzeichen als Knöpfe, Schrift in der eigenen Schrift ---
   Je Variante die Lage der Abzeichen im Bild (Bildpixel): Karte, zwei Schilde, zwei Pfeile, Leiste, Wappen. */
const CONI={};let conReady=false,conVar='b';
const CLAY={a:{rod:45,ink:'ink',map:[95,83,205,135],sh:[[80,151,142,187],[154,151,217,187]],ar:[[78,199,144,224],[154,199,218,224]],tab:[114,234,183,253],crest:[150,305,25]},
            b:{rod:62,ink:'ink',map:[102,97,198,147],sh:[[85,163,144,192],[153,163,212,192]],ar:[[85,199,144,229],[154,199,212,229]],tab:[116,238,181,253],crest:[150,300,25]},
            c:{rod:45,ink:'pale',map:[96,76,202,132],sh:[[84,149,145,185],[154,149,212,185]],ar:[[84,195,145,221],[154,195,214,221]],tab:[114,232,183,250],crest:[150,292,24]}};
const PATCH={};
/* Fläche eines Abzeichens per Füllung ab der Mitte bestimmen, daraus Tönungen für gewählt, abgedunkelt, Glanz */
function patchMask(v,id,r){const key=v+id;if(PATCH[key])return PATCH[key];const im=CONI[v],w=im.width,h=im.height,c=mk(w,h),q=c.getContext('2d');q.drawImage(im,0,0);
  const d=q.getImageData(0,0,w,h).data,[x0,y0,x1,y1]=r,cx=Math.round((x0+x1)/2),cy=Math.round((y0+y1)/2),i0=(cy*w+cx)*4,sr=d[i0],sg=d[i0+1],sb=d[i0+2];
  const seen=new Uint8Array(w*h),st=[[cx,cy]],m=mk(w,h),mq=m.getContext('2d'),md=mq.createImageData(w,h);let n=0;
  while(st.length){const [x,y]=st.pop();if(x<x0-2||x>x1+2||y<y0-2||y>y1+2)continue;const k=y*w+x;if(seen[k])continue;seen[k]=1;const j=k*4;
    if(d[j+3]<200||Math.abs(d[j]-sr)+Math.abs(d[j+1]-sg)+Math.abs(d[j+2]-sb)>70)continue;md.data[j]=255;md.data[j+1]=255;md.data[j+2]=255;md.data[j+3]=255;n++;st.push([x+1,y],[x-1,y],[x,y+1],[x,y-1]);}
  mq.putImageData(md,0,0);const tint=col=>{const t2=mk(w,h),tq=t2.getContext('2d');tq.drawImage(m,0,0);tq.globalCompositeOperation='source-in';tq.fillStyle=col;tq.fillRect(0,0,w,h);return t2;};
  return PATCH[key]={gold:tint('#f0c66a'),dark:tint('#0c0a10'),white:tint('#ffffff'),n};}
function circleMask(v,cx,cy,r){const key=v+'crest';if(PATCH[key])return PATCH[key];const im=CONI[v],w=im.width,h=im.height,m=mk(w,h),mq=m.getContext('2d');mq.fillStyle='#fff';
  for(let y=-r;y<=r;y++)for(let x=-r;x<=r;x++)if(x*x+y*y<=r*r)mq.fillRect(cx+x,cy+y,1,1);
  const tint=col=>{const t2=mk(w,h),tq=t2.getContext('2d');tq.drawImage(m,0,0);tq.globalCompositeOperation='source-in';tq.fillStyle=col;tq.fillRect(0,0,w,h);return t2;};
  return PATCH[key]={gold:tint('#f0c66a'),dark:tint('#0c0a10'),white:tint('#ffffff')};}
const CB={y:-999,vy:0,shown:false,landT:-9,comp:null};
/* --- Truppenleiste unter den Bannern: alle Einheiten der Fraktion als kleine Tafeln mit Stand-Animation,
       Klick öffnet eine Lexikon-Karte (Name, Fabrik, Rolle, Werte aus dem Spiel) --- */
const FKEY=['technoclan','myriaden','terraformer'],RF={};let rosterReady=false,card=null,cardMsgT=-9,ovT=-9;const barA={};
if(0)Promise.all(FKEY.flatMap(k=>[][k].map(u=>loadImg(u.src).then(im=>{const fr=frames(im,u.cell,u.n);
  const c0=fr[0].c,d=c0.getContext('2d').getImageData(0,0,u.cell,u.cell).data;let x0=u.cell,x1=0,y0=u.cell,y1=0;
  for(let y=0;y<u.cell;y++)for(let x=0;x<u.cell;x++)if(d[(y*u.cell+x)*4+3]>0){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}
  RF[u.id]={fr,bb:[x0,y0,x1,y1],u};})))).then(()=>{rosterReady=true;});
const num=v=>String(Math.round(v*10)/10).replace('.',',');
function barsNow(){const L2=[];if(step==='me'){if(hover>=0)L2.push({f:hover,x:PICK[hover].tx,key:'me'+hover});}
  else if(step==='foe'){L2.push({f:me,x:MINE.tx,key:'mine'});if(hover>=0)L2.push({f:hover,x:FOEC[hover].tx,key:'foe'+hover});}
  else if(step==='set'){L2.push({f:me,x:MINE.tx,key:'mine'});L2.push({f:foe!=null&&foe>=0?foe:-1,x:RND.tx,key:'foeSet'});}return L2;}
function drawBars(hits,dt){if(!rosterReady)return;const want=barsNow(),keys=new Set(want.map(b=>b.key));
  for(const k in barA)if(!keys.has(k)){barA[k].a-=dt*6;if(barA[k].a<=0)delete barA[k];}
  for(const b of want){if(!barA[b.key])barA[b.key]={a:0,b};barA[b.key].b=b;barA[b.key].a=Math.min(1,barA[b.key].a+dt*5);}
  for(const k in barA){const {a,b}=barA[k];g.globalAlpha=a;drawBar(b,hits,a>.9);}g.globalAlpha=1;}
function drawBar(b,hits,active){const list=b.f>=0?[]:Array.from({length:8},()=>null),n=list.length,rows=Math.ceil(n/7),cols=Math.ceil(n/rows),TS=34,GP=4;
  const w=cols*(TS+GP)-GP,x0=clamp(Math.round(b.x-w/2),10,LW-10-w),y0=Y(400);
  drawText(g,b.f>=0?'Truppen · Lexikon':'Truppen unbekannt',x0,y0-6,'muted',1);
  let hovU=null;
  list.forEach((u,i)=>{const r=Math.floor(i/cols),c=i%cols,tx=x0+c*(TS+GP),ty=y0+r*(TS+GP),id=u?'u_'+b.key+'_'+u.id:'',hv=u&&hot===id,lift=hv?1:0;
    g.fillStyle='rgba(14,12,20,.88)';g.fillRect(tx,ty-lift,TS,TS);
    g.fillStyle=hv?'#ffe08a':'#8a8590';g.fillRect(tx,ty-lift,TS,1);g.fillRect(tx,ty-lift,1,TS);g.fillStyle=hv?'#c8963e':'#3a3642';g.fillRect(tx,ty+TS-1-lift,TS,1);g.fillRect(tx+TS-1,ty-lift,1,TS);
    if(!u){drawText(g,'?',tx+TS/2,ty+TS/2+4,'muted',1,'c');return;}
    const R=RF[u.id];if(!R)return;const fr=R.fr[((t*8+i*1.7)|0)%R.fr.length],[bx0,by0,bx1,by1]=R.bb,ww=TS-4,hh=TS-4;
    const cx=Math.round((bx0+bx1)/2),sx=clamp(cx-ww/2,0,u.cell-ww),sy=by1-by0+1<=hh?Math.max(0,by1+1-hh):by0;
    g.drawImage(fr.c,sx,sy,ww,hh,tx+2,ty+2-lift,ww,hh);
    if(hv)hovU=u;
    if(active)hits.push({id,x:tx,y:ty,w:TS,h:TS,label:u.name+' im Lexikon',click:()=>{card={u,f:b.f,t0:t};}});});
  const ly=y0+rows*(TS+GP)+10;if(hovU)drawText(g,hovU.name+' · '+hovU.group,x0,ly,'softHi',1);}
function drawCard(hits){if(!card)return;const u=card.u,R=RF[u.id],p=clamp((t-card.t0)/.18,0,1),W3=400,H3=176,x0=Math.round(LW/2-W3/2),y0=Math.round(Y(250)-H3/2+(1-p)*12);
  hits.push({id:'cardbg',x:0,y:0,w:LW,h:LH,label:'Lexikon-Karte schließen',click:()=>{card=null;}});
  g.globalAlpha=.55*p;g.fillStyle='#050408';g.fillRect(0,0,LW,LH);g.globalAlpha=p;
  g.fillStyle='rgba(12,10,16,.97)';g.fillRect(x0,y0,W3,H3);for(let x=x0;x<x0+W3;x++){g.fillStyle=(x>>1)%2?'#c8c4d8':'#5a5670';g.fillRect(x,y0-1,1,1);g.fillRect(x,y0+H3,1,1);}
  const col=F[card.f].col;g.fillStyle=col;g.fillRect(x0,y0,3,H3);
  if(R){const fr=R.fr[((t*8)|0)%R.fr.length];g.fillStyle='rgba(255,255,255,.04)';g.fillRect(x0+14,y0+14,96,H3-28);g.drawImage(fr.c,Math.round(x0+62-u.cell/2),y0+H3-22-fr.bot-1);}
  const tx=x0+124,tw=W3-140;const big=txtW(u.name,2)<=tw;drawText(g,u.name,tx,y0+(big?30:24),'ivory',big?2:1);
  drawText(g,F[card.f].name+' · '+u.group,tx,y0+44,'muted',1);
  wrapText(u.role||'',tw).slice(0,4).forEach((ln,i)=>drawText(g,ln,tx,y0+62+i*12,'soft',1));
  const st='Leben '+u.hp+' · '+u.armor+' · Tempo '+num(u.speed)+(u.range?' · Reichweite '+num(u.range):'');wrapText(st,tw).slice(0,2).forEach((ln,i)=>drawText(g,ln,tx,y0+118+i*12,'gold',1));
  const msg=t-cardMsgT<2.2,bl=drawText(g,msg?'Im Spiel öffnet sich hier die Übersicht':'Ganzen Eintrag öffnen ›',tx,y0+H3-14,hot==='cardOpen'?'gold':'softHi',1);
  const bc=drawText(g,'Schließen',x0+W3-14,y0+H3-14,hot==='cardClose'?'gold':'muted',1,'r');
  hits.push({id:'cardOpen',x:bl.x-4,y:y0+H3-28,w:bl.w+8,h:20,label:'Eintrag in der Übersicht öffnen',click:()=>{cardMsgT=t;}});
  hits.push({id:'cardClose',x:bc.x-4,y:y0+H3-28,w:bc.w+8,h:20,label:'Lexikon-Karte schließen',click:()=>{card=null;}});
  g.globalAlpha=1;}
function updCon(dt){const want=step==='set'&&t>clashT+.5&&conReady,L=CLAY[conVar],ty=Y(108)-L.rod;
  if(want&&!CB.shown){CB.shown=true;CB.y=-460;CB.vy=0;CB.landT=-9;}
  if(!CB.shown)return;const target=want?ty:-520;CB.vy+=(100*(target-CB.y)-(want?13:10)*CB.vy)*dt;CB.y+=CB.vy*dt;
  if(want&&CB.landT<0&&Math.abs(CB.y-ty)<3&&Math.abs(CB.vy)<40)CB.landT=t;
  if(!want&&CB.y<-440)CB.shown=false;}
function miniMap(i,w,h,I,L2){const key='m'+i+w+'x'+h+I;if(SK[key])return SK[key];const c=mk(w,h),q=c.getContext('2d'),sx=w/280,sy=h/80;
  const px=(x,y,col)=>{q.fillStyle=col||I;q.fillRect(Math.round(x*sx),Math.round(y*sy),1,1);};
  const mtn=(x,y,s2)=>{s2=Math.max(2,Math.round(s2*.6));for(let k=0;k<=s2;k++){q.fillStyle=I;q.fillRect(Math.round(x*sx)-k,Math.round(y*sy)+k,1,1);q.fillRect(Math.round(x*sx)+k,Math.round(y*sy)+k,1,1);}};
  const tree=(x,y)=>{const X=Math.round(x*sx),Yy=Math.round(y*sy);q.fillStyle=I;q.fillRect(X,Yy-1,1,1);q.fillRect(X-1,Yy,3,1);q.fillStyle=L2;q.fillRect(X,Yy+1,1,1);};
  const lane=fy=>{for(let X=3;X<w-3;X++)if((X>>1)%2===0){q.fillStyle=L2;q.fillRect(X,Math.round(fy(X/sx)*sy),1,1);}};
  const rnd=a=>hs(a*7+i*131,i+3);
  if(i===0){q.fillStyle=L2;for(let y=0;y<h;y++)for(let x=0;x<w;x++)if((x+y)%4===0&&hs(x,y)>.35)q.fillRect(x,y,1,1);drawText(q,'?',w/2,Math.round(h/2)+7,I==='#3a2614'?'ink':'pale',2,'c');}
  if(i===1){for(let k=0;k<16;k++){mtn(20+rnd(k)*240,4+rnd(k+40)*8,5);mtn(20+rnd(k+120)*240,58+rnd(k+160)*6,4);}[-20,0,20].forEach(o=>lane(x=>40+o*(.3+.7*Math.abs(x-140)/124)));}
  if(i===2){for(let y=2;y<78;y++){const j=Math.round(Math.sin(y*.35)*2+hs(y,1)*2);px(132+j,y);px(150+j,y);}[18,40,62].forEach(yy=>lane(()=>yy));for(let k=0;k<10;k++){tree(20+rnd(k)*90,8+rnd(k+30)*64);tree(170+rnd(k+60)*90,8+rnd(k+90)*64);}}
  if(i===3){for(let x=4;x<276;x++){px(x,56+Math.sin(x*.06)*3);if(x%6===0)px(x,66,L2);}[16,38].forEach(yy=>lane(x=>yy+Math.sin(x*.05)*2));for(let k=0;k<6;k++)mtn(20+rnd(k)*80,3+rnd(k+9)*4,4);}
  if(i===4){for(let k=0;k<4;k++){let x=30+k*62+rnd(k)*20,y=2;while(y<78){px(x,y);x+=(hs(k,y)-.5)*3+.4;y+=1;}}[18,40,62].forEach((yy,j)=>lane(x=>yy+Math.sin(x*.045+j*2)*5));for(let k=0;k<10;k++)tree(14+rnd(k)*250,6+rnd(k+50)*68);}
  return SK[key]=c;}
/* Tuschezeichnung der echten Karte: Gebirge schraffiert mit Umriss, Schlucht mit Wellen, Wald als Bäumchen, Schnee gepunktet, Matsch gestrichelt */
function inkMap(i,w,h,I,L2){const key='i'+i+'_'+w+'x'+h+I;if(SK[key])return SK[key];const c=mk(w,h),q=c.getContext('2d');const P2=(x,y,col)=>{q.fillStyle=col;q.fillRect(x,y,1,1);};
  if(i===0){for(let y=0;y<h;y++)for(let x=0;x<w;x++)if((x+y)%4===0&&hs(x,y)>.45)P2(x,y,L2);q.clearRect(Math.round(w/2)-9,2,18,h-4);drawText(q,'?',w/2,Math.round(h/2)+7,I==='#3a2614'?'ink':'pale',2,'c');return SK[key]=c;}
  const md=MAPDATA.maps[i-1],at=(x,y)=>{if(x<0||y<0||x>=w||y>=h)return'#';return md.rows[Math.min(md.h-1,Math.floor(y*md.h/h))][Math.min(md.w-1,Math.floor(x*md.w/w))];};
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const ch=at(x,y),edge=at(x-1,y)!==ch||at(x+1,y)!==ch||at(x,y-1)!==ch||at(x,y+1)!==ch;
    if(ch==='#'){if(edge&&!(x<=0||y<=0||x>=w-1||y>=h-1))P2(x,y,I);else if((x+y)%3===0)P2(x,y,L2);}
    else if(ch==='~'){if(edge)P2(x,y,I);else if((x+Math.round(Math.sin(y*1.3)*1.5))%3===0)P2(x,y,I);}
    else if(ch==='"'){if(x%4===1&&y%3===1){P2(x,y-1,I);P2(x-1,y,I);P2(x+1,y,I);P2(x,y+1,L2);}}
    else if(ch==='*'){if((x*7+y*3)%6===0)P2(x,y,L2);}
    else if(ch===','){if(x%4<2&&y%3===1)P2(x,y,L2);}
    else if(ch===':'){if((x+y*2)%5===0)P2(x,y,L2);}
    else if(ch==='='){P2(x,y,I);}}
  (md.pads||[]).forEach(pd=>{const X=Math.floor(pd.x*w/md.w),Yy=Math.floor(pd.y*h/md.h);P2(X,Yy,I);P2(X+1,Yy,I);P2(X,Yy+1,I);P2(X+1,Yy+1,I);});
  // Korridore: gestrichelte Wege von Basis zu Basis, nur über begehbares Gelände
  if(md.wp){const hy=(md.hq[0].y+md.hq[0].h/2)*h/md.h,x0=Math.round((md.hq[0].x+md.hq[0].w)*w/md.w),x1=Math.round(md.hq[1].x*w/md.w),ramp=Math.round(w*.14);
    for(const ly of [md.wp.top,md.wp.mid,md.wp.bottom]){const yy=ly*h/md.h;for(let x=x0;x<=x1;x++){const f=x<x0+ramp?(x-x0)/ramp:x>x1-ramp?(x1-x)/ramp:1,y=Math.round(hy+(yy-hy)*Math.min(1,f));
      const chh=at(x,y);if(chh==='#'||chh==='~')continue;if((x>>1)%2===0)P2(x,y,I);}}}
  return SK[key]=c;}
function realMap(i,w,h){const key='r'+i+'_'+w+'x'+h;if(SK[key])return SK[key];const c=mk(w,h),q=c.getContext('2d');
  if(i===0){for(let y=0;y<h;y++)for(let x=0;x<w;x++){q.fillStyle=hs(x>>1,y>>1)>.5?'#3a3a44':'#2e2e38';q.fillRect(x,y,1,1);}drawText(q,'?',w/2,Math.round(h/2)+7,'ivory',2,'c');}
  else{const md=MAPDATA.maps[i-1];for(let y=0;y<h;y++){const cy=Math.min(md.h-1,Math.floor(y*md.h/h)),row=md.rows[cy];for(let x=0;x<w;x++){const cx=Math.min(md.w-1,Math.floor(x*md.w/w));q.fillStyle=TCOL[row[cx]]||'#35473a';q.fillRect(x,y,1,1);}}
    // Gebirge und Schluchten etwas betonen, damit die Korridore lesbar sind
    const d=q.getImageData(0,0,w,h),dd=d.data;for(let y=0;y<h;y++)for(let x=0;x<w;x++){const ch=md.rows[Math.min(md.h-1,Math.floor(y*md.h/h))][Math.min(md.w-1,Math.floor(x*md.w/w))],k=(y*w+x)*4;
      const f=ch==='#'?1.25:ch==='~'?.7:ch==='*'?1.15:1.1;dd[k]=Math.min(255,dd[k]*f);dd[k+1]=Math.min(255,dd[k+1]*f);dd[k+2]=Math.min(255,dd[k+2]*f);}
    q.putImageData(d,0,0);(md.pads||[]).forEach(pd=>{q.fillStyle='#e8c070';q.fillRect(Math.floor(pd.x*w/md.w),Math.floor(pd.y*h/md.h),2,2);});}
  q.fillStyle='#0c0a10';q.fillRect(0,0,w,1);q.fillRect(0,h-1,w,1);q.fillRect(0,0,1,h);q.fillRect(w-1,0,1,h);return SK[key]=c;}
/* Infoband unter der Konsole: erklärt, was gerade gewählt oder überfahren ist; mit „Optionen“ kommen die Stationen dazu */
function drawInfo(hits){if(!CB.shown||CB.landT<0)return;const a=clamp((t-CB.landT)*3-.4,0,1);if(a<=0)return;g.globalAlpha=a;
  const mf=F[me],fr=foe!=null&&foe>=0?F[foe]:null,bw=Math.min(700,LW-60),bx=Math.round(LW/2-bw/2),tw=bw-40;
  let head,body;const md=mapI>0?MAPDATA.maps[mapI-1]:null;
  if(hot.startsWith('diff')){const dv=hot.slice(4);head='Schwierigkeit: '+(dv==='normal'?'Normal':'Paulslike');body=DIFFINFO[dv];}
  else if(hot==='start'){head='Partie starten';body=mf.name+' gegen '+(fr?fr.name:'eine zufällige Fraktion')+', '+MAPS[mapI]+', Schwierigkeit '+(diff==='normal'?'Normal':'Paulslike')+'. Du beginnst links.';}
  else if(hot==='opts'){head='Optionen';body=optOpen?'Stationen einstellen. Noch einmal klicken schließt die Optionen.':'Weitere Einstellungen für diese Partie: Stationen an den Lanes.';}
  else{head=MAPS[mapI];body=md?md.description:'Jede Runde eine andere Karte.';}
  // große Kartenansicht links: 2 Pixel je Feld, deine Basis links, Gegner rechts, Außenposten golden
  const cs=md?(md.w<=48?3:2):3,pw=md?md.w*cs:144,ph=md?md.h*cs:81,pv=realMap(mapI,pw,ph),tx=bx+16+pw+16,tw2=bw-(tx-bx)-16;
  const lines=wrapText(body,tw2).slice(0,optOpen?3:5),ch=choicesCache(),cur=ch.find(c=>c.v===stMode)||ch[0];
  const textH=29+(lines.length-1)*12+8+(optOpen?40:0),h=Math.max(ph+24,textH+6),by=Y(536)-h;
  g.fillStyle='rgba(12,10,16,.86)';g.fillRect(bx,by,bw,h);for(let x=bx;x<bx+bw;x++){g.fillStyle=(x>>1)%2?'#e8c070':'#8a5a26';g.fillRect(x,by-1,1,1);g.fillRect(x,by+h,1,1);}
  const px0=bx+16,py0=by+12;g.drawImage(pv,px0,py0);
  if(md){md.hq.forEach((r,i)=>{const col=i===0?mf.col:(fr?fr.col:'#c8c0b0');g.fillStyle='#0c0a10';g.fillRect(px0+r.x*cs-1,py0+r.y*cs-1,r.w*cs+2,r.h*cs+2);g.fillStyle=col;g.fillRect(px0+r.x*cs,py0+r.y*cs,r.w*cs,r.h*cs);});
    drawText(g,'Du',px0+md.hq[0].x*cs+Math.round(md.hq[0].w*cs/2)+2,py0+md.hq[0].y*cs-4,'ivory',1,'c');}
  drawText(g,head,tx,by+15,'ivory',1);lines.forEach((ln,i)=>drawText(g,ln,tx,by+29+i*12,'soft',1));
  if(optOpen){const oy=by+29+(lines.length-1)*12+12;g.fillStyle='#3a3040';g.fillRect(tx-4,oy,bw-(tx-bx)-12,1);
    const rb=oy+15;drawText(g,'Stationen',tx,rb,'muted',1);const hp=hot==='stPrev',hn=hot==='stNext';
    const bp=drawText(g,'‹',tx+64,rb,hp?'gold':'ivory',1),bv=drawText(g,cur.label,tx+76,rb,'gold',1),bn=drawText(g,'›',bv.x+bv.w+8,rb,hn?'gold':'ivory',1);
    drawText(g,cur.info,tx,rb+13,'soft',1);
    const stp=d=>{const i=ch.findIndex(c=>c.v===cur.v);stMode=ch[(i+d+ch.length)%ch.length].v;};
    hits.push({id:'stPrev',x:bp.x-6,y:rb-12,w:bp.w+12,h:16,label:'Stationen: vorige Einstellung',click:()=>stp(-1)});
    hits.push({id:'stNext',x:bn.x-6,y:rb-12,w:bn.w+12,h:16,label:'Stationen: nächste Einstellung',click:()=>stp(1)});}
  g.globalAlpha=1;}
let CHK='',CHC=null;function choicesCache(){const k=mapI;if(CHK!==k){CHK=k;CHC=stationChoices();if(!CHC.find(c=>c.v===stMode))stMode='random';}return CHC;}
function drawCon(hits){if(!CB.shown||!conReady)return;const v=conVar,im=CONI[v],L=CLAY[v],W2=im.width,H2=im.height;
  if(!CB.comp||CB.comp.width!==W2)CB.comp=mk(W2,H2);const c=CB.comp,q=c.getContext('2d');q.imageSmoothingEnabled=false;q.clearRect(0,0,W2,H2);q.drawImage(im,0,0);
  const landed=CB.landT>0,rev=y=>landed?clamp(((t-CB.landT)*600-y)/60,0,1):0,ink=L.ink,mf=F[me],fr=foe!=null&&foe>=0?F[foe]:null;
  const x0=Math.round(LW/2-W2/2),y0=Math.round(CB.y);
  const edit=MODE==='ki'||isHost();
  const patch=(id,r,sel,label,click,mask,ro)=>{const M=mask||patchMask(v,id,r),hv=!ro&&hot===id,pr=CB.press===id&&t-CB.pressT<.25;q.globalAlpha=rev(r[1]);
    if(sel){q.globalAlpha*=.42;q.drawImage(M.gold,0,0);}else if(!hv){q.globalAlpha*=.22;q.drawImage(M.dark,0,0);}
    if(hv||pr){q.globalAlpha=rev(r[1])*(pr?.45:.14);q.drawImage(M.white,0,0);}q.globalAlpha=1;
    if(landed&&!ro)hits.push({id,x:x0+r[0],y:0,sy:r[1],w:r[2]-r[0],h:r[3]-r[1],label,click:()=>{CB.press=id;CB.pressT=t;click();}});};
  const txt=(s2,x,b,st,al,ry)=>{q.globalAlpha=rev(ry);drawText(q,s2,x,b,st,1,al);q.globalAlpha=1;};
  // Karte: Name mit ‹ › im Kartenfeld, darunter die Tuschezeichnung der echten Karte mit beiden Basen
  const m=L.map,I=ink==='ink'?'#3a2614':'#e6dcc4',L2=ink==='ink'?'#9a7e5a':'#8a8070',mw=m[2]-m[0]-8,mh=m[3]-m[1]-18,mx0=m[0]+4,my0=m[1]+15;
  q.globalAlpha=rev(m[1]);const fp=(t-flipT)/.26;let sk=inkMap(mapI,mw,mh,I,L2),sw=1;if(fp<1){sk=fp<.5?inkMap(flipFrom,mw,mh,I,L2):sk;sw=Math.abs(Math.cos(fp*Math.PI));}
  const skw=Math.max(2,Math.round(mw*sw/2)*2);q.drawImage(sk,0,0,mw,mh,Math.round(mx0+mw/2-skw/2),my0,skw,mh);
  if(sw>.95&&mapI>0){const md=MAPDATA.maps[mapI-1];md.hq.forEach((r,i)=>{const col=i===mySide()?mf.col:(fr?fr.col:'#a8a090'),X=mx0+Math.floor((r.x+r.w/2)*mw/md.w),Yy=my0+Math.floor((r.y+r.h/2)*mh/md.h);
      q.fillStyle=I;q.fillRect(X,Yy-5,1,7);q.fillRect(X+1,Yy-5,5,4);q.fillStyle=col;q.fillRect(X+1,Yy-4,4,2);});}
  q.globalAlpha=1;
  const nm=MAPS[mapI].replace(' (asymmetrisch)','').replace(' (groß)',' groß');
  txt(nm,(m[0]+m[2])/2,m[1]+12,'inkOl','c',m[1]);if(edit){txt('‹',m[0]+5,m[1]+12,hot==='mapPrev'?'red':ink,'l',m[1]);txt('›',m[2]-5,m[1]+12,hot==='mapNext'?'red':ink,'r',m[1]);}
  const half=(m[2]-m[0])/2;
  if(landed&&edit){hits.push({id:'mapPrev',x:x0+m[0],y:0,w:half,h:m[3]-m[1],sy:m[1],label:'Vorige Karte',click:()=>setMap(-1)});hits.push({id:'mapNext',x:x0+m[0]+half,y:0,w:half,h:m[3]-m[1],sy:m[1],label:'Nächste Karte',click:()=>setMap(1)});}
  // Schwierigkeit (Schilde), Optionen (Leiste)
  if(MODE==='mp')[['L','Links',0],['R','Rechts',1]].forEach(([id,lab,sd],i)=>{const r=L.sh[i],on=mySide()===sd;patch('diff'+id,r,on,'Deine Seite: '+lab,()=>{if(!on)hooks.mpSetting('side',String(sd));},null,!edit);
    txt(lab,(r[0]+r[2])/2,Math.round((r[1]+r[3])/2)+3,on?'inkOl':'fadedOl','c',r[1]);});
  else [['normal','Normal'],['paulslike','Paulslike']].forEach(([id,lab],i)=>{const r=L.sh[i];patch('diff'+id,r,diff===id,'Schwierigkeit: '+lab,()=>{if(diff!==id){diff=id;circT.diff=t;}});
    txt(lab,(r[0]+r[2])/2,Math.round((r[1]+r[3])/2)+3,diff===id?'inkOl':'fadedOl','c',r[1]);});
  const tb=L.tab;patch('opts',tb,optOpen,optOpen?'Optionen schließen':'Optionen öffnen',()=>{optOpen=!optOpen;});txt('Optionen',(tb[0]+tb[2])/2,Math.round((tb[1]+tb[3])/2)+4,'inkOl','c',tb[1]);
  const [ccx,ccy,cr]=L.crest,CM=circleMask(v,ccx,ccy,cr),cRect=[ccx-cr,ccy-cr,ccx+cr,ccy+cr];
  if(landed&&!still){const pa=.18+.14*Math.sin(t*3.2);q.globalAlpha=pa*rev(cRect[1]);q.drawImage(CM.gold,0,0);q.globalAlpha=1;}
  const crestRO=!edit;
  patch('start',cRect,false,crestRO?'Der Host startet die Partie':'Partie starten',()=>{startT=t;burst(x0+ccx,y0+ccy,['#ffe08a','#f0c66a','#ffffff'],22,90);if(MODE==='mp')hooks.mpStart();else doStart();},CM,crestRO);
  const stt=t-startT<2;if(crestRO){txt('Warte',ccx,ccy-1,'inkOl','c',cRect[1]);txt('auf Host',ccx,ccy+11,'inkOl','c',cRect[1]);}
  else{txt(stt?'Los':'Partie',ccx,ccy-1,'inkOl','c',cRect[1]);if(!stt)txt('starten',ccx,ccy+11,'inkOl','c',cRect[1]);}
  // Zeilen umlegen: die alte Pfeilzeile fällt weg, unter „Optionen“ rollt bei Bedarf ein Stück Tuch mit den Einstellungen aus
  const rs=L.ar[0][1]-4,re=L.ar[0][3]+4,D=re-rs,cut=L.tab[3]+5,slice=L.sh[0][1]-6;
  const ch2=choicesCache(),cur=ch2.find(c2=>c2.v===stMode)||ch2[0],cl=ink==='ink'?'soft':'ink',cw=L.sh[1][2]-L.sh[0][0]-30;
  const pool=mapI===0?[]:MAPDATA.maps[mapI-1].pool,pi2=cur.v==='main'?0:cur.v.startsWith('pair')?+cur.v.slice(4):-1;
  const lines=cur.v==='random'?['Zufällig']:cur.v==='off'?['Aus']:pi2>=0&&pool[pi2]?[...(pi2===0?['Hauptpaarung:']:[]),...wrapText(pool[pi2].top+' /',cw),...wrapText(pool[pi2].bottom,cw)]:wrapText(cur.label,cw);
  const mpOpt=MODE==='mp',OVV=mpOpt?(OVERTIME_VARIANTS[LOB.settings.overtime]||OVERTIME_VARIANTS.off):null,olines=mpOpt?[OVV.name]:null;
  const SIDE_H=34,Emax=mpOpt?26+olines.length*12+8:26+lines.length*12+8+SIDE_H;CB.ext=(CB.ext||0)+((optOpen?Emax:0)-(CB.ext||0))*Math.min(1,.016*14);if(Math.abs(CB.ext-(optOpen?Emax:0))<.5)CB.ext=optOpen?Emax:0;const E=Math.round(CB.ext);
  const outOf=y=>y<rs?y:y<re?rs:y<cut?y-D:y-D+E;const HO=H2-D+E;
  hits.forEach(h=>{if(h.sy!==undefined){h.y=y0+outOf(h.sy);delete h.sy;}else if(h.y>=y0&&h.y<y0+H2&&h.id&&(h.id.startsWith('diff')||h.id==='opts'||h.id==='start')){h.y=y0+outOf(h.y-y0);}});
  const beam=Y(88),rodY=y0+L.rod;if(rodY>beam+3)for(const dx of [-96,96])drawChain(Math.round(LW/2+dx),beam,rodY-2);
  const sway=still?0:Math.sin(t*1.1)*1.1,lag=clamp(-CB.vy*.01,-4,4),offAt=R=>Math.round((sway+lag)*Math.max(0,(R-L.rod)/(HO-L.rod)));
  for(let R=0;R<HO;R+=1){const src=R<rs?R:R<cut-D?R+D:R<cut-D+E?slice+((R-(cut-D))%2):R+D-E;g.drawImage(c,0,src,W2,1,x0+offAt(R),y0+R,W2,1);}
  if(E>6){let ey=y0+cut-D;const o=offAt(cut-D+E/2),cx2=Math.round(LW/2)+o;g.save();g.beginPath();g.rect(x0-20,ey,W2+40,E);g.clip();
    if(mpOpt){drawText(g,'Beschleuniger',cx2,ey+14,cl==='ink'?'faded':'muted',1,'c');
      olines.forEach((ln,i)=>drawText(g,ln,cx2,ey+28+i*12,i===0?(cl==='ink'?'ink':'gold'):(cl==='ink'?'faded':'soft'),1,'c'));
      const oax=Math.round(ownWidth(olines[0])/2)+14;if(edit){drawText(g,'‹',cx2-oax,ey+28,hot==='otPrev'?'gold':cl==='ink'?'ink':'ivory',1,'c');drawText(g,'›',cx2+oax,ey+28,hot==='otNext'?'gold':cl==='ink'?'ink':'ivory',1,'c');}
      g.restore();
      if(E===Emax&&edit){const ids=OVERTIME_VARIANT_IDS,ci=Math.max(0,ids.indexOf(LOB.settings.overtime)),st2=d=>hooks.mpSetting('overtime',ids[(ci+d+ids.length)%ids.length]);
        hits.push({id:'otPrev',x:cx2-oax-10,y:ey+16,w:30,h:20,label:'Beschleuniger: vorige Einstellung',click:()=>st2(-1)});
        hits.push({id:'otNext',x:cx2+oax-20,y:ey+16,w:30,h:20,label:'Beschleuniger: nächste Einstellung ('+OVV.description+')',click:()=>st2(1)});}
      return;}
    drawText(g,'Seite',cx2,ey+14,cl==='ink'?'faded':'muted',1,'c');
    const sv=side==='links'?'Du links':'Du rechts',sp2=hot==='sidePrev'||hot==='sideNext';drawText(g,sv,cx2,ey+28,cl==='ink'?'ink':'gold',1,'c');
    const sax=Math.round(ownWidth(sv)/2)+14;drawText(g,'‹',cx2-sax,ey+28,hot==='sidePrev'?'gold':cl==='ink'?'ink':'ivory',1,'c');drawText(g,'›',cx2+sax,ey+28,hot==='sideNext'?'gold':cl==='ink'?'ink':'ivory',1,'c');void sp2;
    ey+=SIDE_H;
    drawText(g,'Stationen',cx2,ey+14,cl==='ink'?'faded':'muted',1,'c');
    lines.forEach((ln,i)=>drawText(g,ln,cx2,ey+28+i*12,cl==='ink'?'ink':'gold',1,'c'));
    const ly=ey+28,hp=hot==='stPrev',hn=hot==='stNext',ax=Math.round(cw/2)+10;drawText(g,'‹',cx2-ax,ly+(lines.length-1)*6,hp?'gold':cl==='ink'?'ink':'ivory',1,'c');drawText(g,'›',cx2+ax,ly+(lines.length-1)*6,hn?'gold':cl==='ink'?'ink':'ivory',1,'c');
    g.restore();
    if(E===Emax){const stp=d=>{const i=ch2.findIndex(c2=>c2.v===cur.v);stMode=ch2[(i+d+ch2.length)%ch2.length].v;};
      hits.push({id:'stPrev',x:cx2-ax-10,y:ly-12,w:30,h:lines.length*12+8,label:'Stationen: vorige Einstellung',click:()=>stp(-1)});
      hits.push({id:'stNext',x:cx2+ax-20,y:ly-12,w:30,h:lines.length*12+8,label:'Stationen: nächste Einstellung',click:()=>stp(1)});
      const flip2=()=>{side=side==='links'?'rechts':'links';};
      hits.push({id:'sidePrev',x:cx2-sax-10,y:ly-SIDE_H-12,w:30,h:20,label:'Seite: links',click:flip2});
      hits.push({id:'sideNext',x:cx2+sax-20,y:ly-SIDE_H-12,w:30,h:20,label:'Seite: rechts',click:flip2});}}}
/* --- Konsole: Steintafel an Ketten, Schrift in verwittertem Elfenbein wie das Logo --- */
const TB={w:380,h:356,y:-999,vy:0,shown:false,landT:-9};let STONE=null;
function makeStone(w,h){const c=mk(w,h),q=c.getContext('2d'),id=q.createImageData(w,h),d=id.data;
  const crack=new Uint8Array(w*h);for(let n=0;n<7;n++){let x=Math.floor(hs(n,31)*w),y=hs(n,32)>.5?0:Math.floor(hs(n,33)*h);const len=20+Math.floor(hs(n,34)*40);for(let k=0;k<len;k++){if(x>=0&&x<w&&y>=0&&y<h)crack[y*w+x]=1;x+=hs(n,k)>.55?1:hs(n,k)<.2?-1:0;y+=1;}}
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const cut=(x+y<6)||(w-1-x+y<4)||(x+h-1-y<5)||(w-1-x+h-1-y<7);if(cut)continue;
    const de=Math.min(x,y,w-1-x,h-1-y);if(de<2&&hs(x>>2,y>>2)>.88)continue;
    let col;const tl=(x<4||y<4)&&!(w-1-x<4||h-1-y<4);
    if(de<1)col='#0c0b10';else if(de<3)col=tl?(de<2?'#4c4758':'#3e3a4a'):(de<2?'#15131b':'#1d1b25');
    else{const n=hs(x,y);col=n<.08?'#24212c':n>.95?'#363243':(hs(x>>3,y>>3)>.72?'#2f2c39':'#2b2835');
      if(de===9)col='#1a1820';else if(de===10)col='#3a3646';
      if(crack[y*w+x])col='#15131a';else if(x>0&&crack[y*w+x-1])col='#3e3a4a';}
    const k=(y*w+x)*4,[r,gg,b]=hex(col);d[k]=r;d[k+1]=gg;d[k+2]=b;d[k+3]=255;}
  q.putImageData(id,0,0);
  for(const bx of [w/2-150,w/2+150]){q.fillStyle='#0c0b10';q.fillRect(bx-7,0,14,10);q.fillStyle='#4a4652';q.fillRect(bx-6,1,12,8);q.fillStyle='#6e6a78';q.fillRect(bx-6,1,12,1);q.fillStyle='#a8a2b0';q.fillRect(bx-4,4,2,2);q.fillRect(bx+2,4,2,2);}
  return c;}
function drawChain(ax,top,end){g.fillStyle='#1a1820';g.fillRect(ax-2,top-1,5,3);g.fillStyle='#8a8590';g.fillRect(ax-1,top-1,3,1);
  for(let yy=top+1,k=0;yy<end;yy+=4,k++){const hgt=Math.min(5,end-yy+1);
    if(k%2===0){g.fillStyle='#1e1b24';g.fillRect(ax-2,yy,5,hgt);g.fillStyle='#a8a2b0';g.fillRect(ax-1,yy,1,hgt);g.fillRect(ax+1,yy,1,hgt);g.fillStyle='#1e1b24';g.fillRect(ax,yy+1,1,Math.max(0,hgt-2));}
    else{g.fillStyle='#1e1b24';g.fillRect(ax-1,yy,3,hgt);g.fillStyle='#7a7484';g.fillRect(ax,yy,1,hgt);}}}
function sketch(i){if(SK[i])return SK[i];const w=280,h=60,c=mk(w,h),q=c.getContext('2d');const I='#d8cdb4',L='#6e6882';
  const px=(x,y,col)=>{q.fillStyle=col||I;q.fillRect(Math.round(x),Math.round(y*.75),1,1);};
  q.fillStyle=L;q.fillRect(0,0,w,1);q.fillRect(0,h-1,w,1);q.fillRect(0,0,1,h);q.fillRect(w-1,0,1,h);
  const mtn=(x,y,s2)=>{for(let k=0;k<=s2;k++){px(x-k,y+k);px(x+k,y+k);if(k>1&&k%2===0)for(let j=1;j<k;j+=2)px(x+j,y+k,L);}};
  const tree=(x,y)=>{px(x,y-1);px(x-1,y);px(x+1,y);px(x,y+1);px(x,y+2,L);};
  const lane=(fy)=>{for(let x=16;x<w-16;x++)if((x>>2)%2===0)px(x,fy(x),L);};
  const rnd=(a)=>hs(a*7+i*131,i+3);
  if(i===0){for(let k=-80;k<w;k+=6)for(let j=0;j<80;j++)if((j+k)%2===0&&k+j>=0&&k+j<w&&hs(k,j)>.5)px(k+j,j,L);
    q.fillStyle='#15131b';q.fillRect(122,8,36,44);drawText(q,'?',140,46,'ivory',3,'c');}
  if(i===1){for(let k=0;k<22;k++){mtn(20+rnd(k)*240,4+rnd(k+40)*8,4+Math.floor(rnd(k+80)*4));mtn(20+rnd(k+120)*240,58+rnd(k+160)*6,3+Math.floor(rnd(k+200)*3));}
    [-20,0,20].forEach(o=>lane(x=>40+o*(.3+.7*Math.abs(x-140)/124)));}
  if(i===2){for(let y=4;y<76;y++){const j=Math.round(Math.sin(y*.35)*2+hs(y,1)*2);px(132+j,y);px(150+j,y);if(y%2===0)for(let x=134+j;x<149+j;x+=3)px(x+(y%4?1:0),y,L);}
    [18,40,62].forEach(yy=>{lane(()=>yy);for(let x=130;x<154;x++){px(x,yy-2);px(x,yy+2);}});for(let k=0;k<14;k++){tree(20+rnd(k)*90,8+rnd(k+30)*64);tree(170+rnd(k+60)*90,8+rnd(k+90)*64);}}
  if(i===3){for(let x=4;x<w-4;x++){const cy=56+Math.round(Math.sin(x*.06)*3+hs(x>>2,2)*2);px(x,cy);for(let y=cy+2;y<77;y+=2)if((x+y)%5===0)px(x,y,L);}
    [16,38].forEach(yy=>lane(x=>yy+Math.sin(x*.05)*2));for(let k=0;k<8;k++)mtn(20+rnd(k)*80,3+rnd(k+9)*4,3);}
  if(i===4){for(let k=0;k<4;k++){let x=30+k*62+rnd(k)*20,y=4;while(y<76){px(x,y);px(x+1,y,L);x+=(hs(k,y)-.5)*3+.4;y+=1;}}
    [18,40,62].forEach((yy,j)=>lane(x=>yy+Math.sin(x*.045+j*2)*5));for(let k=0;k<16;k++)tree(14+rnd(k)*250,6+rnd(k+50)*68);}
  return SK[i]=c;}
function flag(x,y,col){g.fillStyle='#d8cdb4';g.fillRect(x,y-8,1,10);g.fillStyle='#0c0b10';g.fillRect(x+1,y-8,6,5);g.fillStyle=col;g.fillRect(x+1,y-7,5,3);}
function cord(x0,x1,y){for(let x=x0;x<x1;x++){g.fillStyle=(x>>1)%2?'#e8c070':'#8a5a26';g.fillRect(x,y,1,2);}}
function carve(x0,x1,y){g.fillStyle='#15131a';g.fillRect(x0,y,x1-x0,1);g.fillStyle='#45404f';g.fillRect(x0,y+1,x1-x0,1);}
function updTablet(dt){const want=step==='set'&&t>clashT+.5,ty=Y(98);
  if(want&&!TB.shown){TB.shown=true;TB.y=-TB.h-40;TB.vy=0;TB.landT=-9;}
  if(!TB.shown)return;const target=want?ty:-TB.h-160;TB.vy+=(110*(target-TB.y)-(want?14:11)*TB.vy)*dt;TB.y+=TB.vy*dt;
  if(want&&TB.landT<0&&Math.abs(TB.y-ty)<3&&Math.abs(TB.vy)<40)TB.landT=t;
  if(!want&&TB.y<-TB.h-80)TB.shown=false;}
function drawTablet(hits){if(!TB.shown||!STONE)return;const x0=Math.round(LW/2-TB.w/2),y0=Math.round(TB.y),cx=x0+190;
  const beam=Y(88);for(const dx of [-150,150])if(y0+3>beam+3)drawChain(cx+dx,beam,y0+3);
  g.drawImage(STONE,x0,y0);
  const landed=TB.landT>0,R=ry=>{g.globalAlpha=landed?clamp(((t-TB.landT)*520-ry)/50,0,1):0;};
  const mf=F[me],fr=foe!=null&&foe>=0?F[foe]:null,fst=['facTc','facMyr','facTf'];
  R(42);drawText(g,'Gefechtsplan',cx,y0+44,'ivory',3,'c');
  R(56);carve(x0+40,x0+340,y0+56);g.fillStyle='#0c0b10';g.fillRect(cx-4,y0+53,9,7);g.fillStyle='#c8963e';g.fillRect(cx-3,y0+55,7,3);g.fillRect(cx-1,y0+54,3,5);g.fillStyle='#f0c66a';g.fillRect(cx-1,y0+55,1,1);
  R(80);drawText(g,mf.name,cx,y0+80,fst[me],2,'c');
  R(96);drawText(g,'gegen',cx,y0+96,'muted',1,'c');
  R(116);drawText(g,fr?fr.name:'Zufall',cx,y0+116,fr?fst[foe]:'ivory',2,'c');
  R(128);carve(x0+40,x0+340,y0+128);
  R(150);drawText(g,'Karte',x0+24,y0+150,'muted',1);
  const bp=drawText(g,'‹',x0+112,y0+152,hot==='mapPrev'?'gold':'ivory',2),bn=drawText(g,'›',x0+356,y0+152,hot==='mapNext'?'gold':'ivory',2,'r');
  drawText(g,MAPS[mapI],x0+236,y0+152,'ivory',2,'c');
  hits.push({id:'mapPrev',x:bp.x-8,y:y0+132,w:bp.w+16,h:26,label:'Vorige Karte',click:()=>setMap(-1)});
  hits.push({id:'mapNext',x:bn.x-8,y:y0+132,w:bn.w+16,h:26,label:'Nächste Karte',click:()=>setMap(1)});
  R(190);const pw=288,ph=66,pxl=cx-pw/2,pyt=y0+160;g.fillStyle='#0c0b10';g.fillRect(pxl,pyt,pw,2);g.fillRect(pxl,pyt,2,ph);g.fillStyle='#3e3a4a';g.fillRect(pxl,pyt+ph-1,pw,1);g.fillRect(pxl+pw-1,pyt,1,ph);g.fillStyle='#17151d';g.fillRect(pxl+2,pyt+2,pw-3,ph-3);
  const fp=(t-flipT)/.26;let sk=sketch(mapI),sw=1;if(fp<1){sk=fp<.5?sketch(flipFrom):sketch(mapI);sw=Math.abs(Math.cos(fp*Math.PI));}
  const skw=Math.max(2,Math.round(280*sw/2)*2);g.drawImage(sk,0,0,280,60,cx-skw/2,pyt+3,skw,60);
  if(sw>.95){const L=side==='links',grey='#8a8494';flag(cx-128,pyt+36,L?mf.col:(fr?fr.col:grey));flag(cx+120,pyt+36,L?(fr?fr.col:grey):mf.col);}
  const opts=(key,label,base,list,cur,pick)=>{R(base);drawText(g,label,x0+24,y0+base-2,'muted',1);let x=x0+120;
    for(const [id,txt] of list){const sel=id===cur,hv=hot===key+id,b=drawText(g,txt,x,y0+base,sel?'gold':hv?'soft':'muted',2);
      if(sel){const p=clamp((t-circT[key])/.25,0,1);cord(b.x,b.x+Math.round(b.w*p),y0+base+5);}
      hits.push({id:key+id,x:b.x-6,y:y0+base-20,w:b.w+12,h:28,label:label+': '+txt,click:()=>pick(id)});x+=b.w+18;}};
  opts('diff','Schwierigkeit',248,[['normal','Normal'],['paulslike','Paulslike']],diff,v=>{if(diff!==v){diff=v;circT.diff=t;}});
  opts('side','Seite',276,[['links','Links'],['rechts','Rechts']],side,v=>{if(side!==v){side=v;circT.side=t;}});
  R(302);const more=t-moreT<1.6,bm=drawText(g,more?'folgt bald':'Mehr Einstellungen',cx,y0+302,hot==='more'?'soft':'muted',2,'c');
  g.fillStyle=hot==='more'?'#d8cdb4':'#6e6882';for(let x=bm.x;x<bm.x+bm.w;x+=3)g.fillRect(x,y0+307,1,1);
  hits.push({id:'more',x:bm.x-6,y:y0+284,w:bm.w+12,h:28,label:'Mehr Einstellungen',click:()=>{moreT=t;}});
  // Bronzeschild „Partie starten“
  R(330);const hv=hot==='start',press=t-startT<.18?2:0,lift=hv&&!press?1:0,pw2=210,bx=cx-pw2/2,by=y0+322-lift+press;
  g.fillStyle='rgba(0,0,0,.45)';g.fillRect(bx+2,y0+322+25,pw2,2);
  g.fillStyle='#1a1008';g.fillRect(bx-1,by-1,pw2+2,26);
  const rows=['#f0c66a','#e0b25a',hv?'#d8a64e':'#c8963e',hv?'#d8a64e':'#c8963e','#a87a30','#8a6420','#5a3e14'];
  for(let y=0;y<24;y++){g.fillStyle=y<2?rows[y]:y>=21?rows[y-21+4]:rows[2];g.fillRect(bx,by+y,pw2,1);}
  for(const rx of [bx+5,bx+pw2-7]){g.fillStyle='#5a3e14';g.fillRect(rx,by+10,3,3);g.fillStyle='#f0c66a';g.fillRect(rx,by+10,1,1);}
  const ph2=(t*.5)%1.6;if(!still&&ph2<1){const sx=Math.round(bx+ph2*(pw2+40)-20);g.fillStyle='rgba(255,240,200,.55)';for(let y=2;y<21;y++){const xx=sx+(21-y);if(xx>bx+1&&xx<bx+pw2-3)g.fillRect(xx,by+y,3,1);}}
  const stt=t-startT<2;drawText(g,stt?'Partie startet':'Partie starten',cx,by+18,'ink',2,'c');
  hits.push({id:'start',x:bx-4,y:by-4,w:pw2+8,h:32,label:'Partie starten',click:()=>{startT=t;burst(cx,by+12,['#ffe08a','#f0c66a','#ffffff'],20,80);}});
  g.globalAlpha=1;}
function setMap(d){flipFrom=mapI;mapI=(mapI+MAPS.length+d)%MAPS.length;flipT=t;if(MODE==='mp')hooks.mpSetting('map',mapI===0?'random':MAPDATA.maps[mapI-1].id);}
/* Startbefehl ans Spiel: Karte, KI-Stufe (Normal = intern „easy“), Fraktionen, Seite, Stationen */
let starting=false;
function options(){const rnd=Math.floor(Math.random()*3);return{mapId:mapI===0?'random':MAPDATA.maps[mapI-1].id,level:diff==='normal'?'easy':'paulslike',factions:[FKEY[me],FKEY[foe!=null&&foe>=0?foe:rnd]],side:side==='links'?0:1,stations:stMode};}
function doStart(){if(starting||me<0)return;starting=true;setTimeout(()=>{starting=false;hooks.single(options());},still?60:420);}
/* Vorbelegung (neue Runde, andere Einstellungen): direkt an die Konsole, Banner ohne Flug */
function preset(p){const fi=f=>FKEY.indexOf(f);if(p.mapId!==undefined)mapI=p.mapId==='random'?0:Math.max(0,MAPDATA.maps.findIndex(m=>m.id===p.mapId)+1);
  if(p.level)diff=p.level==='paulslike'?'paulslike':'normal';if(p.side!==undefined)side=p.side===1?'rechts':'links';if(p.stations)stMode=p.stations;
  if(p.factions){pick(fi(p.factions[0]));if(p.enemy==='random')pickRandom();else pick(fi(p.factions[1]));for(let k=0;k<240;k++)update(1/60);clashT=t-2;}}

/* --- Ablauf --- */
let onExit=null;
function enter(){step='me';me=-1;foe=null;hover=-1;hot='';optOpen=false;card=null;P.length=0;glow.fill(0);CB.shown=false;fo.a=0;fo.terL=0;fo.terR=0;fo.L=fo.R=null;hdText='Wähle deine Fraktion';hdA=0;
  ALL().forEach(b=>{b.shown=false;b.want=false;b.seal=false;b.hov=0;b.dim=0;});layout();
  PICK.forEach((b,i)=>{b.want=true;b.at=t+.18+i*.14;});}
function leave(cb){PICK.forEach(b=>b.want=false);FOEC.forEach(b=>b.want=false);MINE.want=false;RND.want=false;hover=-1;setTimeout(cb,still?60:320);}
function pick(i){if(MODE==='mp'){if(step!=='me'||i<0)return;me=i;step='wait';hover=-1;const s=PICK[i];
    Object.assign(MINE,{fi:i,x:s.x,y:s.y,vx:0,vy:0,shown:true,want:true,at:0,shake:.24,seal:true,sealT:t+.22,hov:1,dim:0});
    s.shown=false;s.want=false;s.y=-999;PICK.forEach(b=>b.want=false);OPP.want=true;OPP.at=t+.45;hooks.mpPick(FKEY[i]);layout();syncMp();return;}
  if(step==='me'){me=i;step='foe';hover=-1;const s=PICK[i];
    Object.assign(MINE,{fi:i,x:s.x,y:s.y,vx:0,vy:0,shown:true,want:true,at:0,shake:.24,seal:true,sealT:t+.22,hov:1,dim:0});
    s.shown=false;s.want=false;s.y=-999;PICK.forEach(b=>b.want=false);FOEC.forEach((b,k)=>{b.want=true;b.at=t+.5+k*.13;b.seal=false;b.shown=false;});}
  else if(step==='foe'){foe=i;step='set';hover=-1;const b=FOEC[i];b.shake=.24;b.seal=true;b.sealT=t+.22;FOEC.forEach((c,k)=>{if(k!==i)c.want=false;});clash();}
  layout();}
function pickRandom(){if(step!=='foe')return;foe=-1;step='set';hover=-1;FOEC.forEach(c=>c.want=false);Object.assign(RND,{want:true,at:t+.2,seal:true,sealT:t+.75,hov:0});clash();layout();}
function clash(){clashT=t+.28;setTimeout(()=>burst(LW/2,Y(250),['#ffffff','#ffe08a','#f0c66a'],46,170),still?0:280);}
function back(){if(MODE==='mp'){if(step==='me'){hooks.mpLeave();if(onExit)onExit();return;}
    step='me';optOpen=false;const p=PICK[me];Object.assign(p,{x:MINE.x,y:MINE.y,vx:0,vy:0,shown:true,want:true,at:0,hov:1});MINE.shown=false;MINE.want=false;MINE.seal=false;OPP.want=false;
    PICK.forEach((b,k)=>{if(k!==me){b.want=true;b.at=t+.3+k*.1;}});me=-1;foe=null;hover=-1;hooks.mpPick(null);layout();return;}
  if(step==='set'){step='foe';const fb=foe>=0?FOEC[foe]:null;foe=null;RND.want=false;FOEC.forEach((c,k)=>{c.want=true;c.at=c===fb?0:t+.2+k*.1;c.seal=false;});}
  else if(step==='foe'){step='me';const p=PICK[me];Object.assign(p,{x:MINE.x,y:MINE.y,vx:0,vy:0,shown:true,want:true,at:0,hov:1});MINE.shown=false;MINE.want=false;MINE.seal=false;
    FOEC.forEach(b=>b.want=false);PICK.forEach((b,k)=>{if(k!==me){b.want=true;b.at=t+.3+k*.1;}});me=-1;}
  else if(step==='me'){if(onExit)onExit();return;}
  hover=-1;layout();}
const choiceSet=()=>step==='me'?PICK:step==='foe'?FOEC:null;
/* Lobby nachführen: Fraktion des Mitspielers als Banner gegenüber, Karte aus den Einstellungen; beide fest und verbunden → Konsole */
function syncMp(){if(MODE!=='mp'||!LOB||!ready)return;const o=oppIdx();foe=o>=0?o:null;
  const st=LOB.settings,mi=st.mapId==='random'?0:Math.max(0,MAPDATA.maps.findIndex(m=>m.id===st.mapId)+1);if(mi!==mapI){flipFrom=mapI;mapI=mi;flipT=t;}
  const fi=o>=0?o:3;if(OPP.fi!==fi){OPP.fi=fi;if(OPP.shown){OPP.shown=false;OPP.at=t+.05;}OPP.seal=o>=0;OPP.sealT=t+.35;}
  OPP.want=step!=='me';
  if(step==='wait'&&o>=0&&linked()){step='set';clash();}
  else if(step==='set'&&(o<0||!linked())){step='wait';optOpen=false;}
  layout();}
function mpHead(){if(step==='me')return 'Wähle deine Fraktion';const bad=LOB&&(LOB.status==='error'||LOB.status==='closed');
  if(!linked())return bad?'Verbindung beendet':isHost()?'Warte auf deinen Mitspieler ...':'Verbinde ...';
  if(oppIdx()<0)return isHost()?'Dein Mitspieler wählt noch ...':'Der Host wählt noch ...';return '';}
function enterMp(lob,mine){MODE='mp';LOB=lob;enter();Object.assign(OPP,{fi:3,shown:false,want:false,seal:false});const mi=mine?FKEY.indexOf(mine):-1;
  if(mi>=0){pick(mi);for(let k=0;k<200;k++)update(1/60);}syncMp();}
/* Raumzeile oben: Code, Link kopieren (Host), Verbindungsstand */
function drawRoom(hits){const L0=LOB;if(!L0)return;const y=Math.max(18,Math.round(OY/2)+12),cx=Math.round(LW/2),bad=L0.status==='error'||L0.status==='closed';
  const state=bad?(L0.detail||'Verbindung beendet.'):L0.status==='connected'?'Verbunden'+(L0.ping?' · Ping '+Math.round(L0.ping)+' ms':''):L0.status==='connecting'?(L0.role==='host'?'Raum wird eröffnet ...':'Verbinde ...'):L0.role==='host'?'Warte auf deinen Mitspieler ...':'Suche den Raum ...';
  const code=L0.code||'–',copy=L0.role==='host'&&!bad?(L0.copied?'Link kopiert':'Link kopieren'):'';
  const wL=ownWidth('Raum')+8,wC=txtW(code,2)+16,wK=copy?ownWidth(copy)+22:0,wS=ownWidth(state)+12;let x=cx-Math.round((wL+wC+wK+wS)/2);
  drawText(g,'Raum',x,y,'muted',1);x+=wL;drawText(g,code,x,y+2,'gold',2);x+=wC;
  if(copy){const hv=hot==='copy',b=drawText(g,copy,x,y,hv?'gold':'soft',1);g.fillStyle=hv?'#ffe08a':'#8a8494';for(let xx=b.x;xx<b.x+b.w;xx+=3)g.fillRect(xx,y+3,2,1);
    hits.push({id:'copy',x:b.x-4,y:y-12,w:b.w+8,h:18,label:'Einladungslink kopieren',click:()=>hooks.mpCopy()});x+=wK;}
  g.fillStyle=bad?'#ff8a78':L0.status==='connected'?'#9be37b':'#ffd36a';g.fillRect(x,y-6,4,4);drawText(g,state,x+8,y,bad?'softHi':'soft',1);
  // Einladungslink zum Weitergeben (Host), darunter ggf. der Testbetrieb
  let y2=y+15;if(L0.role==='host'&&L0.link&&!bad){const hv=hot==='link',b=drawText(g,L0.link,cx,y2,hv?'gold':'muted',1,'c');hits.push({id:'link',x:b.x-4,y:y2-11,w:b.w+8,h:15,label:'Einladungslink kopieren: '+L0.link,click:()=>hooks.mpCopy()});y2+=13;}
  if(L0.local)drawText(g,'Test im selben Browser',cx,y2,'muted',1,'c');}

/* --- Bild für Bild --- */
let hitKey='';const HIT={};
function syncHits(list){const key=list.map(h=>h.id+':'+[h.x,h.y,h.w,h.h].map(Math.round).join(',')).join('|');
  list.forEach(h=>{HIT[h.id]=h;});if(key===hitKey)return;hitKey=key;const seen=new Set();
  for(const h of list){seen.add(h.id);let b=box.querySelector('[data-id="'+h.id+'"]');
    if(!b){b=document.createElement('button');b.className='hit';b.dataset.id=h.id;const id=h.id;
      b.addEventListener('click',()=>{const x=HIT[id];if(x&&x.click)x.click();});
      const en=()=>{const x=HIT[id];if(!x)return;if(x.enter)x.enter();else hot=id;},lv=()=>{const x=HIT[id];if(!x)return;if(x.leave)x.leave();else if(hot===id)hot='';};
      b.addEventListener('mouseenter',en);b.addEventListener('focus',en);b.addEventListener('mouseleave',lv);b.addEventListener('blur',lv);box.appendChild(b);}
    b.textContent=h.label;Object.assign(b.style,{left:Math.round(h.x)+'px',top:Math.round(h.y)+'px',width:Math.round(h.w)+'px',height:Math.round(h.h)+'px'});}
  for(const b of [...box.children])if(!seen.has(b.dataset.id))b.remove();}
function update(dt){t+=dt;if(!ready)return;
  if(MODE==='mp')syncMp();
  const cs=choiceSet();ALL().forEach(b=>{const cur=cs&&cs.includes(b);b.hovT=cur&&hover===b.fi?1:(b===MINE||b===OPP||(step==='set'&&(b===RND||FOEC.includes(b))))?.45:0;
    b.hov+=(b.hovT-b.hov)*Math.min(1,dt*7);const dimT=cur&&hover>=0&&hover!==b.fi?.55:0;b.dim+=(dimT-b.dim)*Math.min(1,dt*8);updBan(b,dt);});
  updGlow(dt);updCon(dt);for(let k=0;k<3;k++){const f=sceneFor(k);if(f>=0)emit(k,f,dt);}updParts(dt);
  const want=MODE==='mp'?mpHead():step==='me'?'Wähle deine Fraktion':'Wähle deinen Gegner';const hdT=(step!=='set'&&hdText===want)?1:0;hdA+=(hdT-hdA)*Math.min(1,dt*9);if(hdA<.04)hdText=want;
  rndA+=((MODE==='ki'&&step==='foe'?1:0)-rndA)*Math.min(1,dt*8);}
function render(){g.imageSmoothingEnabled=false;const hits=[];
  if(!BGC){g.fillStyle='#0b0a0e';g.fillRect(0,0,LW,LH);return;}
  let shx=0;const cp=(t-clashT)/.55;if(cp>0&&cp<.25&&!still)shx=Math.round(Math.sin(t*70)*3*(1-cp*4));
  g.save();g.translate(shx,0);
  g.drawImage(BGC,0,0);
  for(let k=0;k<3;k++){const sf=sceneFor(k);if(sf>=0)lastF[k]=sf;const f=lastF[k];if(f<0||glow[k]<.02)continue;g.globalAlpha=glow[k]*.7;g.drawImage(COL[f],Math.round(k*TWd),0);g.globalAlpha=1;
    }
  drawBeam();
  const bans=ALL().filter(b=>b.shown).sort((a,b)=>(a===MINE?1:0)-(b===MINE?1:0));bans.forEach(drawBan);
  // Leitsätze unter den wählbaren Bannern
  const cs=choiceSet();if(cs)cs.forEach(b=>{if(!b.shown||!b.want)return;const S=SRC[b.fi],a=clamp(1-Math.abs(b.y-b.ty)/24,0,1);if(a<.05)return;g.globalAlpha=a;
    drawText(g,F[b.fi].tag,b.tx,b.ty+Math.max(SRC[0].h,SRC[1].h,SRC[2].h)+18,hover===b.fi?'softHi':'muted',1,'c');g.globalAlpha=1;
    hits.push({id:'ban'+b.fi,x:b.tx-S.w/2,y:b.ty,w:S.w,h:S.h+24,label:(step==='me'?'Eigene Fraktion: ':'Gegner: ')+F[b.fi].name,click:()=>pick(b.fi),enter:()=>{hover=b.fi;},leave:()=>{if(hover===b.fi)hover=-1;}});});
  drawParts();
  // Überschrift und Zurück
  if(hdA>.02){g.globalAlpha=hdA;drawText(g,hdText,LW/2,Y(52),'ivory',2,'c');g.globalAlpha=1;}
  const bl=step==='me'?(MODE==='mp'?'‹ Raum verlassen':'‹ Hauptmenü'):'‹ Zurück',bk=hot==='back',bb=drawText(g,bl,24,Y(52),bk?'gold':'ivory',2);
  if(bk){g.fillStyle='#ffe08a';for(let x=bb.x;x<bb.x+bb.w;x+=3)g.fillRect(x,Y(56),2,1);}
  hits.push({id:'back',x:bb.x-6,y:Y(30),w:bb.w+12,h:32,label:step==='me'?(MODE==='mp'?'Raum verlassen':'Zurück zum Hauptmenü'):'Zurück',click:back});
  if(MODE==='mp')drawRoom(hits);
  // Zufälliger Gegner
  if(rndA>.02){g.globalAlpha=rndA;const hv=hot==='rnd',cx=Math.round(TWd*2),T=textCanvas('Zufälliger Gegner','ivory',true),wd=T.w+22,x0=cx-Math.round(wd/2),base=Y(422);
    if(hv){g.fillStyle='rgba(12,10,16,.72)';g.fillRect(x0-14,base-22,wd+28,30);for(let x=x0-14;x<x0+wd+14;x++){g.fillStyle=(x>>1)%2?'#e8c070':'#8a5a26';g.fillRect(x,base-23,1,1);g.fillRect(x,base+8,1,1);}}
    g.fillStyle='#1a1410';g.fillRect(x0-1,base-15,14,14);g.fillStyle=hv?'#ffe08a':'#f4ecd8';g.fillRect(x0,base-14,12,12);g.fillStyle='#1a1410';for(const [a,b2] of [[3,3],[8,8],[5,6],[3,8],[8,3]])g.fillRect(x0+a-(a>5?1:0),base-14+b2-(b2>5?1:0),2,2);
    drawText(g,'Zufälliger Gegner',x0+20,base,hv?'gold':'ivory',2);g.globalAlpha=1;
    if(step==='foe')hits.push({id:'rnd',x:x0-14,y:base-22,w:wd+28,h:30,label:'Zufälliger Gegner',click:pickRandom});}
  drawCon(step==='set'?hits:[]);
  // Truppenübersicht: unten links, leicht durchsichtig, beim Überfahren voll und golden
  {const hv=hot==='overview',msg=t-ovT<2.2,x=24,base=LH-20;g.globalAlpha=hv?1:.5;
    g.fillStyle='#0c0a10';for(const [bx2,by2] of [[0,0],[8,0],[0,8],[8,8]])g.fillRect(x+bx2-1,base-17+by2-1,8,8);g.fillStyle=hv?'#ffe08a':'#d8cdb4';for(const [bx2,by2] of [[0,0],[8,0],[0,8],[8,8]])g.fillRect(x+bx2,base-17+by2,6,6);
    const bo=drawText(g,msg?'Truppenübersicht folgt':'Truppenübersicht',x+24,base,hv?'gold':'ivory',2);
    if(hv){g.fillStyle='#ffe08a';for(let xx=bo.x;xx<bo.x+bo.w;xx+=3)g.fillRect(xx,base+5,2,1);}g.globalAlpha=1;
    hits.push({id:'overview',x:x-6,y:base-24,w:bo.x+bo.w-x+12,h:32,label:'Truppenübersicht öffnen',click:()=>{hooks.codex(FKEY[me>=0?me:hover>=0?hover:0]);}});}
  if(MODE==='ki'){let xr=LW-24;const base=LH-20;for(const [id,lab,fn,tip] of [['sandbox','Test-Box',()=>hooks.sandbox(),'Alle Einheiten direkt auf die Karte setzen und ansehen'],['tutorial','Tutorial',()=>hooks.tutorial(),'Eine geführte Runde: ein Handgriff nach dem anderen']]){
    const hv=hot===id;g.globalAlpha=hv?1:.5;const bo=drawText(g,lab,xr,base,hv?'gold':'ivory',2,'r');
    if(hv){g.fillStyle='#ffe08a';for(let xx=bo.x;xx<bo.x+bo.w;xx+=3)g.fillRect(xx,base+5,2,1);}g.globalAlpha=1;
    hits.push({id,x:bo.x-6,y:base-24,w:bo.w+12,h:32,label:lab+' – '+tip,click:fn});xr=bo.x-28;}}
  // Aufeinandertreffen: Blitz und „gegen“
  if(cp>0&&cp<1){g.globalAlpha=clamp(.42-cp*1.4,0,1);g.fillStyle='#fff6e0';g.fillRect(0,0,LW,LH);
    g.globalAlpha=cp<.12?cp/.12:cp>.55?clamp((1-cp)/.45,0,1):1;drawText(g,'gegen',LW/2,Y(262),'gold',3,'c');g.globalAlpha=1;}
  g.restore();
  syncHits(hits);}
function resize(lw,lh,s){LW=lw;LH=lh;OY=Math.floor((lh-540)/2);TWd=lw/3;cv.width=LW;cv.height=LH;g=cv.getContext('2d');
  const el=selEl;el.style.width=LW+'px';el.style.height=LH+'px';el.style.transform=`scale(${s})`;box.style.width=LW+'px';box.style.height=LH+'px';
  BGC=buildBG();COL=F.map(f=>buildCol(f.col));HALO=F.map(f=>buildHalo(f.col));TKEY='';TDAT.length=0;
  layout();ALL().forEach(b=>{if(b.shown){b.x=b.tx;b.y=b.ty;}});hitKey='';}
function key(e){if(e.key==='Escape'){if(card){card=null;}else back();e.preventDefault();return;}
  const cs=choiceSet();if(!cs)return;const btn=document.activeElement&&document.activeElement.tagName==='BUTTON';
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){const d=e.key==='ArrowRight'?1:-1;hover=hover<0?(d>0?0:2):(hover+d+3)%3;e.preventDefault();}
  else if(e.key==='Enter'&&!btn&&hover>=0){pick(hover);e.preventDefault();}}
return{enter:()=>{MODE='ki';LOB=null;enter();},enterMp,setLobby:lob=>{LOB=lob;syncMp();},get mode(){return MODE;},leave,update,render,resize,key,preset,set onExit(f){onExit=f;},get ready(){return ready;},get step(){return step;},assets};
})();


/* ================= Rahmen, Übergänge, Schleife ================= */
const oc=ov.getContext('2d');
let screen='title',busy=false,ovL=0,s1=1,s2=1,FW=400,FH=224,OB=2;
function fit(){const aw=Math.max(320,window.innerWidth),ah=Math.max(260,window.innerHeight);
  s1=clamp(Math.floor(Math.min(aw/400,ah/224)),1,8);s2=clamp(Math.floor(Math.min(aw/960,ah/540)),1,4);
  FW=aw;FH=ah;frame.style.width=FW+'px';frame.style.height=FH+'px';
  const tl=(FW-400*s1)>>1,tt=(FH-224*s1)>>1;Object.assign(tcv.style,{width:400*s1+'px',height:224*s1+'px',left:tl+'px',top:tt+'px'});Object.assign(thit.style,{width:400*s1+'px',height:224*s1+'px',left:tl+'px',top:tt+'px'});
  Sel.resize(Math.ceil(FW/s2),Math.ceil(FH/s2),s2);
  OB=2*s1;ov.width=Math.ceil(FW/OB);ov.height=Math.ceil(FH/OB);ov.style.width=ov.width*OB+'px';ov.style.height=ov.height*OB+'px';
  placeTitleHits();}
function placeTitleHits(){thit.innerHTML='';const m=Title.menuMetrics();codeIn.hidden=Title.st.page!=='join';
  Title.ITEMS.forEach((name,i)=>{const l0=m[i];if(Title.st.page==='join'&&i===0){Object.assign(codeIn.style,{left:((tcv.offsetLeft||0)+(l0.x-12)*s1)+'px',top:((tcv.offsetTop||0)+(l0.row[0]-3)*s1)+'px',width:(l0.w+16)*s1+'px',height:(l0.row[1]-l0.row[0]+7)*s1+'px'});return;}
    const b=document.createElement('button');b.type='button';b.className='hit';b.dataset.i=String(i);b.textContent=name;const l=m[i];
    Object.assign(b.style,{left:(l.x-12)*s1+'px',top:(l.row[0]-3)*s1+'px',width:(l.w+16)*s1+'px',height:(l.row[1]-l.row[0]+7)*s1+'px'});
    b.addEventListener('mouseenter',()=>{if(!busy)Title.st.active=i;});b.addEventListener('focus',()=>{if(!busy)Title.st.active=i;});b.addEventListener('click',()=>activate(i));thit.appendChild(b);});}
function setPage(p){Title.st.page=p;root.dataset.page=p;Title.st.active=0;Title.st.toast=null;placeTitleHits();
  if(p==='join'&&open){codeIn.value=MUS.code;codeIn.focus({preventScroll:true});return;}const b=thit.querySelector('button');if(b&&open)b.focus({preventScroll:true});}
function doJoin(){const c=MUS.code;if(!c){toast(0,'Code fehlt');codeIn.focus({preventScroll:true});return;}hooks.mpJoin(c);}
codeIn.addEventListener('input',()=>{MUS.code=codeIn.value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,8);codeIn.value=MUS.code;Title.st.active=0;placeTitleHits();});
codeIn.addEventListener('focus',()=>{Title.st.active=0;});
codeIn.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();doJoin();}else if(e.key==='Escape'){e.preventDefault();setPage('mp');}
  else if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();const bs=thit.querySelectorAll('button');Title.st.active=e.key==='ArrowDown'?1:2;bs[Title.st.active-1]?.focus({preventScroll:true});}});
function toast(i,msg){Title.st.toast={i,msg,until:rt+1.8};}
function activate(i){if(busy||screen!=='title')return;Title.st.active=i;hooks.interact();
  if(Title.st.page==='main'){if(i===0)goSelect();else if(i===1)setPage('mp');else if(i===2)hooks.codex(null);else setPage('settings');return;}
  if(Title.st.page==='mp'){if(i===0)hooks.mpHost();else if(i===1)setPage('join');else if(i===2){hooks.mpLocal(!MUS.local);placeTitleHits();thit.querySelectorAll('button')[2]?.focus({preventScroll:true});}else setPage('main');return;}
  if(Title.st.page==='join'){if(i===0)codeIn.focus({preventScroll:true});else if(i===1)doJoin();else setPage('mp');return;}
  if(i===0){hooks.music();}
  else if(i===1){hooks.volume(MUS.volume>=1?0:Math.min(1,Math.round(MUS.volume*10+1)/10));}
  else if(i===2){hooks.track();}
  else if(i===3){if(MUS.saved>0)hooks.exportMatches();else toast(i,'noch keine Partien');}
  else setPage('main');
  placeTitleHits();thit.querySelectorAll('button')[i]?.focus({preventScroll:true});}
function drawOverlay(){const w=ov.width,h=ov.height;oc.clearRect(0,0,w,h);if(ovL<=0)return;oc.fillStyle='#0b0a0e';
  if(ovL>=1){oc.fillRect(0,0,w,h);return;}
  for(let y=0;y<h;y++){const bias=ovL*1.35-(y/h)*.35;for(let x=0;x<w;x++)if(bias>(BAYER[y&3][x&3]+.5)/16)oc.fillRect(x,y,1,1);}}
function showSel(){screen='sel';root.dataset.screen='sel';tcv.hidden=true;thit.hidden=true;selEl.hidden=false;}
function showTitleNow(){screen='title';root.dataset.screen='title';selEl.hidden=true;tcv.hidden=false;thit.hidden=false;}
function goSelect(){if(busy)return;busy=true;Title.st.flashT=rt;
  const go=()=>{tween(.12,.5,p=>{Title.st.logoDY=-Math.round(easeIn(p)*100);Title.st.menuDX=Math.round(easeIn(p)*170);});
    tween(.3,.4,p=>{ovL=p;},()=>{showSel();Sel.enter();
      tween(.05,.42,p=>{ovL=1-p;},()=>{busy=false;});});};
  if(Sel.ready)go();else Sel.assets.then(go);}
function goTitle(){if(busy)return;busy=true;
  Sel.leave(()=>{tween(0,.36,p=>{ovL=p;},()=>{showTitleNow();Title.st.logoDY=-100;Title.st.menuDX=170;
    tween(.05,.4,p=>{ovL=1-p;});tween(.12,.6,p=>{Title.st.logoDY=Math.round(-100*(1-easeOutBack(p)));Title.st.menuDX=Math.round(170*(1-easeOut(p)));},()=>{busy=false;thit.querySelector('button')?.focus({preventScroll:true});});});});}
Sel.onExit=goTitle;
let open=false,raf=0,last=0;
function loop(n){if(!open)return;const now=n/1000,dt=last?Math.min(.1,now-last):0;last=now;rt+=dt;runTweens();
  if(screen==='title'){Title.step(dt);Title.render();}else{Sel.update(dt);Sel.render();}
  drawOverlay();raf=requestAnimationFrame(loop);}
const onResize=()=>fit();
function start(){if(open)return;open=true;last=0;window.addEventListener('resize',onResize);fit();raf=requestAnimationFrame(loop);}
return {
  /** Titelbild zeigen (Hauptmenü oder Einstellungen). */
  showTitle(page){start();tweens.length=0;busy=false;ovL=0;Title.st.logoDY=0;Title.st.menuDX=0;showTitleNow();setPage(page||'main');},
  /** Fraktionswahl gegen die KI; `preset` springt mit den Einstellungen direkt an die Konsole. */
  openSelect(p){start();tweens.length=0;busy=false;ovL=0;const go=()=>{showSel();Sel.enter();if(p)Sel.preset(p);};if(Sel.ready)go();else{showSel();Sel.assets.then(go);}},
  /** Mehrspieler-Lobby (Bannerwahl mit Raumzeile); `mine`: eigene Fraktion ist schon fest (Rückkehr nach einer Runde). */
  openLobby(lob,mine){start();tweens.length=0;busy=false;ovL=0;if(Title.st.page!=='mp'&&Title.st.page!=='join')Title.st.page='mp';root.dataset.page=Title.st.page;codeIn.hidden=true;
    const go=()=>{showSel();Sel.enterMp(lob,mine);};if(Sel.ready)go();else{showSel();Sel.assets.then(go);}},
  /** Stand der Lobby nachführen (Verbindung, Fraktionen, Einstellungen des Hosts). */
  setLobby(lob){Sel.setLobby(lob);},
  /** Schleife und Listener anhalten (Partie läuft). */
  hide(){if(!open)return;open=false;cancelAnimationFrame(raf);window.removeEventListener('resize',onResize);},
  /** Anzeige der Einstellungen nachführen. */
  sync(s){Object.assign(MUS,s);if(open&&screen==='title'&&(Title.st.page==='settings'||Title.st.page==='mp')){const a=document.activeElement,i=a&&a.parentElement===thit?+a.dataset.i:-1;placeTitleHits();if(i>=0)thit.querySelectorAll('button')[i]?.focus({preventScroll:true});}},
  /** Tasten (kleingeschrieben wie in game.ts); `onButton`: Fokus liegt auf einem Knopf (Enter löst der Browser aus). True = verbraucht. */
  key(k,onButton){if(!open||busy)return false;
    if(screen==='title'){const n=Title.ITEMS.length;
      if(k==='arrowdown'||k==='arrowup'){Title.st.active=(Title.st.active+(k==='arrowdown'?1:n-1))%n;const off=Title.st.page==='join'?1:0;if(off&&Title.st.active===0)codeIn.focus({preventScroll:true});else thit.querySelectorAll('button')[Title.st.active-off]?.focus({preventScroll:true});return true;}
      if(Title.st.page==='settings'&&Title.st.active===1&&(k==='arrowleft'||k==='arrowright')){hooks.volume(clamp(Math.round(MUS.volume*10+(k==='arrowright'?1:-1))/10,0,1));return true;}
      if((k==='enter'||k===' ')&&!onButton){activate(Title.st.active);return true;}
      if(k==='escape'){if(Title.st.page==='join'){setPage('mp');return true;}if(Title.st.page!=='main'){setPage('main');return true;}return false;}
      return false;}
    let used=false;const map={arrowleft:'ArrowLeft',arrowright:'ArrowRight',enter:'Enter',escape:'Escape'};const kk=map[k];if(!kk)return false;
    if(kk==='Enter'&&onButton)return false;
    Sel.key({key:kk,preventDefault(){used=true;}});return used||kk==='Escape';},
  /** Für Tests: was gerade zu sehen ist. */
  state(){return{screen,page:Title.st.page,step:Sel.step,mode:Sel.mode,busy};},
};
}
