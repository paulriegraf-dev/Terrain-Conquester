/**
 * Wetter über der Lane (Ausbau-Umbau Teil A, Variante B „Wetter“): zeigt beiden Spielern, welcher Lane-Bonus der
 * Terra-Former gerade wirkt. Je Spieler und Lane ein Netz mit einem Zeichenaufruf: eine Bodenfläche (Farbton,
 * Verwehungen, Welle beim Beginn) und die Teilchen. Die Bewegung rechnet der Shader aus der Spielzeit – in der Pause
 * steht das Wetter.
 *
 * Lesbarkeit: Das Netz liegt in der undurchsichtigen Ebene und schreibt keine Tiefe. Figuren, Gebäude, Lebensbalken,
 * Schüsse und Bodenmarken (samt Nebel) kommen danach und liegen deshalb immer darüber.
 * Reine Darstellung: liest nur `laneStatus`, Orte aus einer festen Folge.
 */
import * as THREE from 'three';
import type { TerrainId } from '../../data/terrain';
import { laneStatus } from '../../sim/systems/synergy';
import { PLAYERS, ROUTES } from '../../sim/types';
import type { PlayerId } from '../../sim/types';
import type { World } from '../../sim/world';
import type { ZoomLevel } from './anim';

/** Nummer je Boden im Shader (0 = kein Wetter). */
export const WEATHER: Readonly<Partial<Record<TerrainId, number>>> = { snow: 1, mud: 2, meadow: 3, forest: 4, rubble: 5 };
/** Teilchen je Lane und Zoomstufe – weiter weg mehr, weil dann mehr Lane zu sehen ist (01.01.: mit 120/60 ging es aus der Ferne unter). */
export const WEATHER_PARTS: Readonly<Record<ZoomLevel, number>> = { near: 160, mid: 280, lanes: 240, map: 0 };
/** Laufzeit der Welle vom HQ nach vorn (s). */
export const WAVE_SECONDS = 1.5;

interface LaneSlot {
  p: PlayerId;
  /** Lane (Index in ROUTES). */
  k: number;
  mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  active: TerrainId | null;
  /** Zielstärke 0 … 1 (Nachlauf: fällt auf 0). */
  target: number;
  /** Beginn der Welle (s Spielzeit). */
  since: number;
}

export class LaneWeather {
  readonly slots: LaneSlot[] = [];
  private readonly geo = weatherGeometry();
  /** Für alle Lanes gleich: Zeit, Bildgröße, Mindestabstand (begrenzt Teilchen dicht vor der Kamera), Dunst. */
  private readonly shared = { t: { value: 0 }, res: { value: new THREE.Vector2(1, 1) }, minW: { value: 1 }, haze: { value: new THREE.Vector2(1, 2) } };
  private world: World | null = null;
  private second = -1;
  private last = 0;
  /** Weniger Bewegung (Systemeinstellung): stehendes Bild, keine Welle. */
  private readonly still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(private readonly scene: THREE.Scene, private readonly camera: THREE.PerspectiveCamera, private readonly canvas: { width: number; height: number }) {
    for (const p of PLAYERS) {
      for (let k = 0; k < ROUTES.length; k++) {
        const mat = new THREE.ShaderMaterial({
          vertexShader: VS,
          fragmentShader: FS,
          // Nicht `transparent` (sonst läge es zwischen den Figuren), gemischt wird trotzdem.
          blending: THREE.CustomBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
          uniforms: {
            ...this.shared,
            rect: { value: new THREE.Vector4() },
            win: { value: new THREE.Vector2() },
            look: { value: new THREE.Vector4() },
            wave: { value: new THREE.Vector3() },
          },
        });
        const mesh = new THREE.Mesh(this.geo, mat);
        mesh.frustumCulled = false;
        mesh.visible = false;
        mesh.renderOrder = 1; // nach Gelände und Bäumen
        scene.add(mesh);
        this.slots.push({ p, k, mesh, active: null, target: 0, since: -1e9 });
      }
    }
  }

  /** Jedes Bild: `now` = Spielzeit in Ticks (mit Zwischenschritt), `focus` = Bildmitte, x0/cols = sichtbare Spalten. */
  update(world: World, now: number, level: ZoomLevel, focus: { cx: number; cz: number }, x0: number, cols: number): void {
    const t = now / world.tps;
    const second = Math.floor(world.tick / world.tps);
    if (world !== this.world || second !== this.second) this.sample(world, t, x0, cols);
    this.second = second;
    const dt = Math.max(0, Math.min(0.25, t - this.last));
    this.last = t;
    const cam = this.camera;
    const fog = this.scene.fog as THREE.Fog | null;
    if (!this.still) this.shared.t.value = t;
    this.shared.res.value.set(this.canvas.width, this.canvas.height);
    const dist = Math.hypot(cam.position.y, cam.position.z - focus.cz);
    this.shared.minW.value = 0.8 * dist;
    // Die Teilchen verteilen sich nur auf die sichtbaren Spalten (hinten sieht man breiter); in 4er-Schritten, damit sie
    // beim Zoomen nicht dauernd umspringen.
    const seen = 4 * Math.ceil((2.8 * dist * Math.tan((cam.fov * Math.PI) / 360) * cam.aspect) / 4);
    if (fog) this.shared.haze.value.set(fog.near, fog.far);
    this.geo.instanceCount = 1 + WEATHER_PARTS[level];
    for (const s of this.slots) {
      const u = s.mesh.material.uniforms;
      const look = u.look!.value as THREE.Vector4;
      look.z += Math.sign(s.target - look.z) * Math.min(Math.abs(s.target - look.z), dt);
      s.mesh.visible = level !== 'map' && look.x > 0 && look.z > 0;
      if (!s.mesh.visible) continue;
      const r = u.rect!.value as THREE.Vector4;
      const w = Math.min(seen, r.z);
      (u.win!.value as THREE.Vector2).set(Math.max(r.x, Math.min(r.x + r.z - w, focus.cx - w / 2)), w);
      const run = (t - s.since) / WAVE_SECONDS;
      // Ist die Welle durch (3 Kacheln Saum), gilt das neue Wetter überall.
      (u.wave!.value as THREE.Vector3).z = run >= 1 ? 1e4 : run * (r.z + 3);
    }
  }

  /** Einmal je Sekunde Spielzeit: Stand der Lanes lesen (zählt alle Kacheln), Wechsel und Nachlauf übernehmen. */
  private sample(world: World, t: number, x0: number, cols: number): void {
    const fresh = world !== this.world;
    this.world = world;
    const mirror = world.players[0].faction.id === world.players[1].faction.id;
    const depth = world.grid.height / ROUTES.length;
    for (const p of PLAYERS) {
      const lanes = world.players[p].faction.id === 'terraformer' ? laneStatus(world, p) : null;
      const right = (world.hq(p)?.pos.x ?? p * world.map.width) > world.map.width / 2;
      const mid = world.map.width / 2;
      for (const s of this.slots) {
        if (s.p !== p) continue;
        const u = s.mesh.material.uniforms;
        const look = u.look!.value as THREE.Vector4;
        // Terra-Former gegen Terra-Former: nur die Hälfte des Besitzers, sonst die ganze Lane.
        const a = mirror && right ? mid : x0;
        const b = mirror && !right ? mid : x0 + cols;
        (u.rect!.value as THREE.Vector4).set(a, s.k * depth, b - a, depth);
        (u.wave!.value as THREE.Vector3).set(right ? b : a, right ? -1 : 1, 1e4);
        const st = lanes?.[s.k];
        const active = st?.active ?? null;
        s.target = active === null ? 0 : st!.fade === null ? 1 : st!.fade / world.rules.laneHysteresis;
        if (fresh) {
          look.set(0, 0, 0, 0);
          s.active = null;
        }
        if (active !== null && active !== s.active) {
          // Neues Wetter hinter der Welle, das alte bleibt davor stehen, bis sie durch ist.
          look.set(WEATHER[active] ?? 0, look.x, s.target, look.z);
          s.since = fresh || this.still ? -1e9 : t;
        }
        s.active = active;
      }
    }
  }
}

/** Ein Rechteck je Teilchen, dazu das erste als Bodenfläche. `seed` = Ort entlang der Lane, Ort quer, Phase, Rang (−1 = Boden). */
function weatherGeometry(): THREE.InstancedBufferGeometry {
  const n = Math.max(...Object.values(WEATHER_PARTS));
  const seed = new Float32Array((n + 1) * 4);
  seed[3] = -1;
  // Gleichmäßig gestreute Folgen (Vielfache irrationaler Zahlen): auch jeder Anfang der Liste ist gut verteilt – so
  // dürfen Fernsicht und Nachlauf einfach Teilchen weglassen.
  for (let i = 1; i <= n; i++) seed.set([(i * 0.7548777) % 1, (i * 0.5698403) % 1, (i * 0.4142136) % 1, (i * 0.6180340) % 1], i * 4);
  const quad = new THREE.PlaneGeometry(1, 1);
  const g = new THREE.InstancedBufferGeometry();
  g.index = quad.index;
  g.setAttribute('position', quad.attributes.position!);
  g.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4));
  return g;
}

/** Gemeinsam: Streuwert, Rauschen und die Lane (look = Boden jetzt/davor, Stärke jetzt/davor; wave = Startkante, Richtung, Weg). */
const COMMON = `uniform float t;uniform vec4 rect;uniform vec4 look;uniform vec3 wave;uniform vec2 haze;
varying vec2 vQ;varying vec4 vCol;varying vec4 vDark;varying vec3 vBox;varying float vDepth;
float rnd(float a,float b){return fract(sin(a*12.9898+b*78.233)*43758.5453);}`;

/**
 * Teilchen in ganzen Bildpunkten: `box` = Breite und Höhe in Figurenpixeln (1/36 Kachel), dazu ein dunkler Saum
 * rechts unten (`dark`), damit Helles auch auf hellem Boden zu sehen ist.
 */
const VS = `attribute vec4 seed;uniform vec2 res;uniform vec2 win;uniform float minW;
${COMMON}
void main(){
  if(seed.w<0.0){
    vec4 mv=viewMatrix*vec4(rect.x+(position.x+0.5)*rect.z,0.07,rect.y+(position.y+0.5)*rect.w,1.0);
    vQ=rect.xy+(position.xy+0.5)*rect.zw;vBox=vec3(0.0);vCol=vec4(0.0);vDark=vec4(0.0);vDepth=-mv.z;gl_Position=projectionMatrix*mv;return;
  }
  float x=win.x+mod(seed.x*win.y-win.x,win.y);
  bool neu=(x-wave.x)*wave.y<wave.z;
  int k=int((neu?look.x:look.y)+0.5);
  float dir=wave.y;
  float life=k==1?3.0:k==2?0.6:k==3?3.5:k==4?4.0:2.0;
  float ph=t/life+seed.z;
  float c=mod(floor(ph),512.0);
  float p=fract(ph);
  float r1=rnd(seed.y,c),r2=rnd(seed.z+0.3,c),r3=rnd(seed.w,c);
  x+=(r2-0.5)*3.0;
  float z=rect.y+0.3+r1*(rect.w-0.6);
  float y=0.1;
  vec2 box=vec2(1.0);
  vec4 col=vec4(1.0);
  vec4 dark=vec4(0.08,0.07,0.13,0.5);
  float hole=0.0;
  if(k==1){ // Schnee: Flocken treiben schräg
    x+=dir*p*2.2+sin(p*6.3+seed.z*20.0)*0.12;y=(1.0-p)*2.6;
    box=vec2(r3<0.6?2.0:1.0);col=vec4(0.96,0.98,1.0,min(1.0,(1.0-p)*8.0));dark=vec4(0.38,0.56,0.80,0.9);
  }else if(k==2){ // Matsch: dünner Regen, unten ein Spritzer
    col=vec4(0.74,0.84,0.92,0.75);
    if(p<0.7){y=(1.0-p/0.7)*2.8+0.1;x+=dir*(p-0.7)*0.5;box=vec2(1.0,r3<0.5?5.0:4.0);}
    else{box=vec2(p<0.85?3.0:5.0,1.0);y=p<0.85?0.06:0.12;hole=box.x-2.0;}
  }else if(k==3){ // Wiese: Pollen und Halme wehen nach vorn
    x+=dir*(p-0.5)*7.0;y=0.2+r3*0.9+sin(p*9.0+seed.z*20.0)*0.14;z+=sin(p*5.0+seed.y*9.0)*0.25;
    bool halm=r2<0.35;
    box=halm?vec2(3.0,1.0):vec2(r3<0.7?2.0:1.0);
    col=halm?vec4(0.87,0.95,0.60,1.0):vec4(1.0,0.91,0.49,1.0);col.a=min(1.0,sin(p*3.1416)*2.0);
  }else if(k==4){ // Wald: Blätter trudeln
    x+=sin(p*11.0+seed.z*20.0)*0.4+dir*p*0.5;y=(1.0-p)*2.4+0.05;
    float f=mod(floor(p*14.0+seed.z*4.0),4.0);
    box=f<1.0?vec2(2.0,1.0):f<2.0?vec2(2.0):f<3.0?vec2(1.0,2.0):vec2(2.0);hole=box.x*box.y>3.0?-1.0:0.0;
    col=r3<0.45?vec4(0.66,0.83,0.33,1.0):r3<0.8?vec4(0.87,0.72,0.27,1.0):vec4(0.82,0.47,0.20,1.0);col.a=min(1.0,(1.0-p)*6.0);
  }else{ // Geröll: Staubkörner flach über den Boden
    x+=dir*(p-0.5)*4.5;z+=(p-0.5)*2.6;y=0.08+r3*0.4*sin(p*3.1416);
    box=vec2(r3<0.5?2.0:1.0,1.0);col=vec4(0.90,0.82,0.66,min(1.0,sin(p*3.1416)*2.0));
  }
  if(k==0||seed.w>(neu?look.z:look.w)){gl_Position=vec4(2.0,2.0,2.0,1.0);return;}
  vec4 mv=viewMatrix*vec4(x,y,z,1.0);
  vec4 pos=projectionMatrix*mv;
  vec4 vorn=projectionMatrix*vec4(mv.xyz*(1.0+1.5/mv.z),1.0); // Tiefe 1,5 Kacheln näher: Baumkronen ringsum verdecken nichts
  float px=max(1.0,floor(projectionMatrix[1][1]*res.y*0.5/max(pos.w,minW)/36.0+0.5));
  if(px<2.0&&k!=2)box=max(box,vec2(2.0)); // weit weg: nie unter 2 Bildpunkten
  vec2 size=box+1.0;
  vec2 at=floor((pos.xy/pos.w*0.5+0.5)*res)+(position.xy+0.5)*size*px;
  vQ=(position.xy+0.5)*size;vCol=col;vDark=vec4(dark.rgb,dark.a*col.a);vBox=vec3(box,hole);vDepth=-mv.z;
  gl_Position=vec4(at/res*2.0-1.0,vorn.z/vorn.w,1.0);
}`;

/** Bodenfläche: Grundton je Boden, darüber ziehende Flecken (Schneestaub, nasser Glanz, Windwellen, Lichtflecken, Staubböen). */
const FS = `${COMMON}
const vec4 TON[6]=vec4[6](vec4(0.0),vec4(0.56,0.72,0.92,0.18),vec4(0.13,0.19,0.27,0.22),vec4(0.93,0.90,0.40,0.09),vec4(0.05,0.24,0.15,0.20),vec4(0.72,0.55,0.32,0.14));
const vec4 ZUG[6]=vec4[6](vec4(0.0),vec4(0.95,0.98,1.0,0.27),vec4(0.56,0.68,0.78,0.16),vec4(0.97,0.97,0.66,0.21),vec4(0.74,0.86,0.44,0.12),vec4(0.90,0.82,0.64,0.26));
const vec4 LAUF[6]=vec4[6](vec4(0.0),vec4(0.30,1.9,0.9,0.25),vec4(0.9,1.5,0.0,0.0),vec4(0.40,0.45,0.9,0.1),vec4(0.8,0.9,0.12,0.0),vec4(0.28,1.2,0.95,-0.7));
float noise(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.0-2.0*f);
return mix(mix(rnd(i.x,i.y),rnd(i.x+1.0,i.y),f.x),mix(rnd(i.x,i.y+1.0),rnd(i.x+1.0,i.y+1.0),f.x),f.y);}
void main(){
  float far=1.0-smoothstep(haze.x,haze.y,vDepth);
  if(vBox.x>0.0){
    vec2 q=floor(vQ);
    bool hell=q.x<vBox.x&&q.y>=1.0;
    if(hell&&(vBox.z>0.0?q.x>=1.0&&q.x<=vBox.z:vBox.z<0.0&&q.x<1.0&&q.y>1.0))discard;
    if(!hell&&(q.x<1.0||q.y>=vBox.y||vBox.z>0.0))discard;
    vec4 c=hell?vCol:vDark;gl_FragColor=vec4(c.rgb,c.a*far);return;
  }
  vec2 g=floor(vQ*16.0)/16.0;
  float d=(g.x-wave.x)*wave.y+(noise(g*1.3)-0.5)*3.0;
  bool neu=d<wave.z;
  int k=int((neu?look.x:look.y)+0.5);
  float s=neu?look.z:look.w;
  float rand=min(min(g.y-rect.y,rect.y+rect.w-g.y),rect.z-(g.x-wave.x)*wave.y); // ausgefranst zu Nachbar-Lane und Gegner
  if(k==0||rand<noise(g*1.7)*1.1)discard;
  vec4 l=LAUF[k];
  float n=noise(vec2(g.x*wave.y,g.y)*l.xy-l.zw*t)*0.7+noise(g*vec2(0.9,2.6)-vec2(wave.y*t*l.z*1.6,0.0))*0.3;
  float z=clamp(floor((n-0.5)*12.0)/2.0,0.0,1.0);
  vec4 c=mix(TON[k],ZUG[k],z);
  float saum=neu?clamp(1.0-(wave.z-d)/3.0,0.0,1.0):0.0;
  c=mix(c,vec4(mix(ZUG[k].rgb,vec3(1.0),0.4),0.6),floor(saum*4.0)/4.0);
  gl_FragColor=vec4(c.rgb,c.a*s*far);
}`;
