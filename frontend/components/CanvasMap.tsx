'use client';

// Graceful WebGL fallback using the same geographic geometry and observations.
// Mercator math mirrors a flat map: y = log(tan(pi/4 + latitude/2)).
import {useEffect, useRef, useState} from 'react';
import {Minus, Plus, RotateCcw} from 'lucide-react';
import {type Snapshot, type Zone, scoreFor} from '@/lib/types';

type Polygon = number[][][];
type Feature = {properties: {name: string}; geometry: {type: string; coordinates: Polygon | Polygon[]}};
type Props = {data: Snapshot; selected: Zone | null; onSelect: (zone: Zone) => void; layer: string; country: string; reset: number};
const centers: Record<string, [number, number]> = {Indonesia:[115,-2],Malaysia:[108,4],Thailand:[101,16],Myanmar:[96,20],Cambodia:[105,12],Laos:[103,18],Vietnam:[108,16],Philippines:[123,11],Singapore:[104,1],Brunei:[115,4],'Timor-Leste':[126,-9]};
const places: [string,number,number][] = [['MYANMAR',95,22],['THAILAND',101,16],['LAOS',103,20],['VIETNAM',109,18],['CAMBODIA',105,12],['MALAYSIA',102,5],['INDONESIA',115,-5],['PHILIPPINES',124,13],['BORNEO',115,1],['SUMATRA',101,-2]];
const mercator = (lat: number) => Math.log(Math.tan(Math.PI/4 + Math.max(-85, Math.min(85,lat))*Math.PI/360));

export default function CanvasMap({data, selected, onSelect, layer, country, reset}: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const hit = useRef<{path: Path2D; zone: Zone}[]>([]);
  const [features,setFeatures] = useState<Feature[]>([]);
  const [failed,setFailed] = useState(false);
  const [size,setSize] = useState({width:1000,height:670});
  const [zoom,setZoom] = useState(1);
  const [pan,setPan] = useState({x:0,y:0});
  const drag = useRef<{x:number;y:number;px:number;py:number;moved:boolean} | null>(null);
  useEffect(()=>{fetch('/geography/countries.geojson').then(r=>{if(!r.ok)throw Error();return r.json();}).then(d=>setFeatures(d.features)).catch(()=>setFailed(true));},[]);
  useEffect(()=>{const el=canvas.current;if(!el)return;const observer=new ResizeObserver(entries=>{const {width,height}=entries[0].contentRect;setSize({width,height});});observer.observe(el);return()=>observer.disconnect();},[]);
  useEffect(()=>{setZoom(country?1.7:1);setPan({x:0,y:0});},[country,reset]);
  useEffect(()=>{
    const el=canvas.current;if(!el)return;const ctx=el.getContext('2d');if(!ctx)return;
    const ratio=window.devicePixelRatio||1;el.width=size.width*ratio;el.height=size.height*ratio;ctx.scale(ratio,ratio);
    const {width:w,height:h}=size;ctx.fillStyle='#0c141b';ctx.fillRect(0,0,w,h);
    const [lng,lat]=centers[country]||[111,8];
    const scale=Math.min(w/0.90,(h-125)/0.66)*zoom;
    const project=(p:number[])=>[w*.48+(p[0]-lng)*Math.PI/180*scale+pan.x,(h-120)*.5+(mercator(lat)-mercator(p[1]))*scale+pan.y];
    const pathFor=(rings:Polygon)=>{const p=new Path2D();for(const ring of rings){ring.forEach((point,i)=>{const [x,y]=project(point);if(i===0)p.moveTo(x,y);else p.lineTo(x,y);});p.closePath();}return p;};
    ctx.strokeStyle='#20313a';ctx.lineWidth=.5;
    for(let x=80;x<=150;x+=5){const a=project([x,-25]),b=project([x,42]);ctx.beginPath();ctx.moveTo(...a as [number,number]);ctx.lineTo(...b as [number,number]);ctx.stroke();}
    for(let y=-20;y<=40;y+=5){const a=project([75,y]),b=project([155,y]);ctx.beginPath();ctx.moveTo(...a as [number,number]);ctx.lineTo(...b as [number,number]);ctx.stroke();}
    ctx.fillStyle='#1d2a2b';ctx.strokeStyle='#3a4d47';ctx.lineWidth=.8;
    for(const f of features){const polygons=f.geometry.type==='Polygon'?[f.geometry.coordinates as Polygon]:f.geometry.coordinates as Polygon[];for(const p of polygons){const path=pathFor(p);ctx.fill(path,'evenodd');ctx.stroke(path);}}
    const paths=data.zones.map(zone=>({zone,path:pathFor(zone.geometry.coordinates)}));hit.current=paths;
    if(layer!=='detections')for(const {zone,path} of paths){const score=scoreFor(zone,data.ranked_by);ctx.fillStyle=layer==='population'?(zone.population==null?'#61717b33':`rgba(88,189,178,${.15+Math.min(zone.population/20000,1)*.6})`):score>=65?'#f26537a5':score>=45?'#f4a64278':'#d4bd673c';ctx.strokeStyle='#e9ab525a';ctx.lineWidth=.7;ctx.fill(path);ctx.stroke(path);}
    if(layer==='detections')for(const d of data.observations){const [x,y]=project([d.longitude,d.latitude]);if(x<0||x>w||y<0||y>h)continue;const r=Math.min(5.5,1.4+Math.sqrt(d.frp)*.22)*Math.sqrt(zoom);ctx.fillStyle='#f06f3018';ctx.beginPath();ctx.arc(x,y,r*2.8,0,2*Math.PI);ctx.fill();ctx.fillStyle=d.confidence==='high'?'#ffaa53ec':'#e26639b9';ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fill();}
    ctx.font='10px "IBM Plex Mono", monospace';ctx.textAlign='center';ctx.fillStyle='#94a89e';
    for(const [name,x,y] of places){const p=project([x,y]);ctx.fillText(name,p[0],p[1]);}
    if(selected){const chosen=paths.find(p=>p.zone.id===selected.id);if(chosen){ctx.fillStyle='#ffda9825';ctx.strokeStyle='#ffe2a9';ctx.lineWidth=2;ctx.fill(chosen.path);ctx.stroke(chosen.path);}}
  },[features,size,zoom,pan,data,selected,layer,country]);
  return <><canvas ref={canvas} className="map-canvas compatibility-canvas" aria-label="Interactive compatibility map. Drag to pan; use zoom buttons. Select a cell or use the keyboard-accessible watchlist."
    onPointerDown={e=>{canvas.current?.setPointerCapture(e.pointerId);drag.current={x:e.clientX,y:e.clientY,px:pan.x,py:pan.y,moved:false};}}
    onPointerMove={e=>{if(!drag.current)return;const dx=e.clientX-drag.current.x,dy=e.clientY-drag.current.y;if(Math.abs(dx)+Math.abs(dy)>4)drag.current.moved=true;setPan({x:drag.current.px+dx,y:drag.current.py+dy});}}
    onPointerUp={e=>{const active=drag.current;drag.current=null;if(active?.moved)return;const el=canvas.current,ctx=el?.getContext('2d');if(!ctx||!el)return;const rect=el.getBoundingClientRect();const ratio=window.devicePixelRatio||1;const x=(e.clientX-rect.left)*ratio,y=(e.clientY-rect.top)*ratio;const match=hit.current.find(p=>ctx.isPointInPath(p.path,x,y));if(match)onSelect(match.zone);}}
    onPointerCancel={()=>{drag.current=null;}}/>
    <div className="compatibility-label">2D compatibility map</div>
    {failed&&<div className="map-error" role="alert">Could not load geographic boundaries. Open Ranked zones to inspect the data.</div>}
    <div className="map-controls"><button aria-label="Zoom in" onClick={()=>setZoom(z=>Math.min(8,z*1.35))}><Plus size={18}/></button><button aria-label="Zoom out" onClick={()=>setZoom(z=>Math.max(.5,z/1.35))}><Minus size={18}/></button><button aria-label="Reset map view" onClick={()=>{setZoom(1);setPan({x:0,y:0});}}><RotateCcw size={16}/></button></div>
    <div className="canvas-attribution">Natural Earth · Public domain</div>
  </>;
}
