'use client';

import {useEffect, useRef, useState} from 'react';
import * as maplibregl from 'maplibre-gl';
import type {StyleSpecification} from 'maplibre-gl';
import {MapboxOverlay} from '@deck.gl/mapbox';
import {GeoJsonLayer, ScatterplotLayer} from '@deck.gl/layers';
import type {PickingInfo} from '@deck.gl/core';
import {Compass, Minus, Plus, RotateCcw} from 'lucide-react';
import {placeName, type Observation, type Snapshot, type Zone} from '@/lib/types';
import 'maplibre-gl/dist/maplibre-gl.css';
import CanvasMap from './CanvasMap';

// Served from public/ (see scripts/copy-map-worker.mjs); without it the map never finishes loading.
maplibregl.setWorkerUrl('/maplibre/maplibre-gl-worker.mjs');

type Props = {data: Snapshot; selected: Zone | null; onSelect: (zone: Zone) => void; layer: 'detections' | 'priority' | 'population'; country: string; reset: number};
const views: Record<string, [number, number, number]> = {
  Indonesia: [115, -2.5, 4.5], Malaysia: [109, 4, 5], Thailand: [101, 16, 5],
  Myanmar: [96, 20, 5], Cambodia: [105, 12.5, 6], Laos: [103, 18, 5.5],
  Vietnam: [108, 16, 5], Philippines: [123, 11, 5], Singapore: [103.8, 1.35, 8],
  Brunei: [114.8, 4.5, 7], 'Timor-Leste': [125.8, -8.8, 7],
};
const labels: [string, number, number][] = [
  ['MYANMAR', 95.5, 22], ['THAILAND', 101, 16], ['VIETNAM', 108, 18], ['LAOS', 103, 20.7],
  ['CAMBODIA', 104.8, 12.5], ['MALAYSIA', 102, 5.8], ['INDONESIA', 115, -5.2],
  ['PHILIPPINES', 123.5, 13.2], ['BORNEO', 114.5, 1.5], ['SUMATRA', 100.7, -1.4],
];

function style(): StyleSpecification {
  const lines = [];
  for (let lng = 80; lng <= 150; lng += 5) lines.push({type: 'Feature' as const, properties: {}, geometry: {type: 'LineString' as const, coordinates: [[lng, -20], [lng, 40]]}});
  for (let lat = -20; lat <= 40; lat += 5) lines.push({type: 'Feature' as const, properties: {}, geometry: {type: 'LineString' as const, coordinates: [[80, lat], [150, lat]]}});
  return {
    version: 8,
    sources: {
      land: {type: 'geojson', data: '/geography/countries.geojson', attribution: 'Natural Earth · public domain'},
      grid: {type: 'geojson', data: {type: 'FeatureCollection', features: lines}},
    },
    layers: [
      {id: 'ocean', type: 'background', paint: {'background-color': '#0c141b'}},
      {id: 'grid', type: 'line', source: 'grid', paint: {'line-color': '#1b2b35', 'line-width': 0.6, 'line-opacity': 0.5}},
      {id: 'land', type: 'fill', source: 'land', paint: {'fill-color': '#1d2a2b'}},
      {id: 'borders', type: 'line', source: 'land', paint: {'line-color': '#344641', 'line-width': 0.8}},
    ],
  };
}

export default function GeoMap({data, selected, onSelect, layer, country, reset}: Props) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const overlay = useRef<MapboxOverlay | null>(null);
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    if (!container.current) return;
    let instance: maplibregl.Map;
    try {
      instance = new maplibregl.Map({container: container.current, style: style(), center: [111, 8], zoom: 3.75,
        minZoom: 2, maxZoom: 11, attributionControl: {compact: true}, pitch: 0, maxBounds: [[75, -25], [155, 42]]});
    } catch {
      setFallback(true);
      return;
    }
    map.current = instance;
    instance.on('load', () => {
      const deck = new MapboxOverlay({interleaved: false, layers: []});
      overlay.current = deck;
      instance.addControl(deck as unknown as maplibregl.IControl);
      instance.addControl(new maplibregl.ScaleControl({maxWidth: 110}), 'bottom-left');
      for (const [name, lng, lat] of labels) {
        const el = document.createElement('span');
        el.className = 'map-place'; el.textContent = name;
        new maplibregl.Marker({element: el}).setLngLat([lng, lat]).addTo(instance);
      }
      setReady(true);
    });
    instance.on('error', () => setError('Map resources could not load. Analytics remain available in Ranked zones.'));
    const observer = new ResizeObserver(() => instance.resize());
    observer.observe(container.current);
    return () => {observer.disconnect(); instance.remove(); map.current = null; overlay.current = null;};
  }, []);

  useEffect(() => {
    if (!ready || !overlay.current) return;
    const zoneMap = new Map(data.zones.map(z => [z.id, z]));
    const features = data.zones.map(z => ({type: 'Feature' as const, geometry: z.geometry, properties: z}));
    const colour = (z: Zone): [number, number, number, number] => {
      if (layer === 'population') return z.population == null ? [93, 109, 120, 30] : [88, 189, 178, Math.round(35 + Math.min(z.population / 20000, 1) * 150)];
      const score = z[data.ranked_by] ?? z.activity;
      return score >= 65 ? [242, 101, 55, 165] : score >= 45 ? [244, 166, 66, 120] : [212, 189, 103, 60];
    };
    const choose = (info: PickingInfo) => {
      const object = info.object;
      const id = object?.properties?.id ?? object?.h3;
      if (id && zoneMap.has(id)) selectRef.current(zoneMap.get(id)!);
    };
    overlay.current.setProps({layers: [
      new GeoJsonLayer({id: 'cells', data: {type: 'FeatureCollection', features}, pickable: true,
        filled: true, stroked: true, visible: layer !== 'detections',
        getFillColor: f => colour(f.properties as Zone),
        getLineColor: [233, 171, 82, 90], getLineWidth: 0.7, lineWidthUnits: 'pixels', onClick: choose}),
      new ScatterplotLayer<Observation>({id: 'halo', data: data.observations, visible: layer === 'detections',
        getPosition: d => [d.longitude, d.latitude], getRadius: d => 2500 + Math.sqrt(d.frp) * 1000,
        getFillColor: [240, 111, 48, 24], radiusMinPixels: 5, radiusMaxPixels: 18}),
      new ScatterplotLayer<Observation>({id: 'detections', data: data.observations, visible: layer === 'detections', pickable: true,
        getPosition: d => [d.longitude, d.latitude], getRadius: d => 700 + Math.sqrt(d.frp) * 400,
        getFillColor: d => d.confidence === 'high' ? [255, 170, 83, 235] : [226, 102, 57, 185],
        radiusMinPixels: 1.8, radiusMaxPixels: 6, onClick: choose}),
      new GeoJsonLayer({id: 'selected', data: {type: 'FeatureCollection', features: features.filter(f => f.properties.id === selected?.id)},
        stroked: true, filled: true, getFillColor: [255, 218, 152, 35], getLineColor: [255, 223, 162, 255],
        getLineWidth: 2, lineWidthUnits: 'pixels'}),
    ], getTooltip: info => {
      if (!info.object) return null;
      const z = zoneMap.get(info.object.properties?.id ?? info.object.h3);
      return z ? {text: `${placeName(z.country)} · ${z.count} detections\n${data.ranked_by === 'priority' ? 'Priority' : 'Activity'} ${(z[data.ranked_by] ?? z.activity).toFixed(1)} / 100`,
        style: {backgroundColor: '#151f26', color: '#ebedea', fontSize: '13px', padding: '10px 12px', border: '1px solid #34434a'}} : null;
    }});
  }, [data, selected, layer, ready]);

  useEffect(() => {
    if (!ready) return;
    const [lng, lat, zoom] = views[country] || [111, 8, 3.75];
    map.current?.flyTo({center: [lng, lat], zoom, duration: 900, essential: false});
  }, [country, reset, ready]);

  return <div className="map-surface">
    <div ref={container} className="map-canvas" aria-label="Interactive map of Southeast Asian thermal anomalies" style={{display: fallback ? 'none' : undefined}} />
    {fallback && <CanvasMap data={data} selected={selected} onSelect={onSelect} layer={layer} country={country} reset={reset}/>}
    {error && <div className="map-error" role="alert">{error}</div>}
    <div className="map-coordinate"><Compass size={14}/> SOUTHEAST ASIA <span>WGS 84 / H3 R5</span></div>
    {!fallback && <div className="map-controls">
      <button aria-label="Zoom in" onClick={() => map.current?.zoomIn()}><Plus size={18}/></button>
      <button aria-label="Zoom out" onClick={() => map.current?.zoomOut()}><Minus size={18}/></button>
      <button aria-label="Reset map view" onClick={() => map.current?.flyTo({center: [111, 8], zoom: 3.75})}><RotateCcw size={16}/></button>
    </div>}
    <div className="map-legend"><span className="eyebrow">{layer === 'detections' ? 'THERMAL ANOMALIES' : layer === 'population' ? 'RESIDENTS PER CELL' : `${data.ranked_by.toUpperCase()} SCORE`}</span>
      <div className={`legend-ramp ${layer === 'population' ? 'teal' : ''}`}/><div className="legend-labels"><span>{layer === 'population' ? 'Lower count' : 'Lower'}</span><span>{layer === 'population' ? 'Higher count' : 'Higher'}</span></div>
      <small>{layer === 'detections' ? 'Point size = fire radiative power' : layer === 'population' ? 'Grey cells = population unavailable' : 'Heuristic, not a hazard probability'}</small>
    </div>
  </div>;
}
