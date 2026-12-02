'use client';
import { useEffect, useRef, useState } from 'react';
import 'maplibre-gl/dist/maplibre-gl.css';

type Props = { lat: number; lon: number; elevM: number; eyeM: number; viewAz: number; dropAz?: number; outline?: number[][][] | null };
const D2R = Math.PI / 180;
const LOWEST_M = 8; // tested at 3, 5 and 8 m. Only 8 m drew correctly on every test site.
const ahead = (lat: number, lon: number, az: number, m: number): [number, number] =>
  [lon + (m * Math.sin(az * D2R)) / (111320 * Math.cos(lat * D2R)), lat + (m * Math.cos(az * D2R)) / 111320];

// A 3D look from the house site. Ground shape comes from AWS Terrain Tiles. The picture is Maryland six-inch aerial imagery over USGS imagery.
export default function Terrain3D({ lat, lon, elevM, eyeM, viewAz, dropAz, outline }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const [az, setAz] = useState(viewAz);
  const [mode, setMode] = useState<'eye' | 'above'>('eye');
  const [failed, setFailed] = useState(false);

  const look = (m: any, bearing: number, how: 'eye' | 'above') => {
    try {
      // "eye" is as low as this model allows. Its ground mesh is coarse, and a camera under about 8 m ends up inside it.
      // True eye level needs a finer 3D model. The skyline chart under the map is drawn at eye level. "above" backs up and rises for context.
      // The ground height comes from the map's own terrain, so the camera sits on the ground that is drawn.
      // The look-at point is kept close and only a little lower than the camera. A far, low target makes the map tilt past its limit and lift the camera.
      const ground = m.queryTerrainElevation({ lng: lon, lat }) ?? elevM;
      const camAlt = how === 'eye' ? ground + Math.max(eyeM, LOWEST_M) : ground + 320;
      const from = how === 'eye' ? [lon, lat] : ahead(lat, lon, bearing + 180, 700);
      const to = ahead(lat, lon, bearing, how === 'eye' ? 1200 : 600);
      const cam = m.calculateCameraOptionsFromTo({ lng: from[0], lat: from[1] }, camAlt, { lng: to[0], lat: to[1] }, how === 'eye' ? camAlt - 25 : ground);
      m.jumpTo(cam); // jumpTo, because easeTo ignores the look-at height
    } catch { m.easeTo({ center: [lon, lat], zoom: 14.5, pitch: 75, bearing, duration: 900 }); }
  };

  useEffect(() => {
    let m: any; let cancelled = false;
    (async () => {
      try {
        const maplibregl = (await import('maplibre-gl')).default;
        if (cancelled || !el.current) return;
        m = new maplibregl.Map({
          container: el.current, center: [lon, lat], zoom: 14, pitch: 70, bearing: viewAz, maxPitch: 89, centerClampedToGround: false, attributionControl: { compact: true },
          style: {
            version: 8,
            sources: {
              imagery: { type: 'raster', tiles: ['https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, maxzoom: 16, attribution: 'Imagery: USGS The National Map. Terrain: AWS Terrain Tiles (USGS 3DEP).' },
              // Maryland's six-inch aerial photos, much sharper than the national imagery. Drawn on top of it.
              sharp: { type: 'raster', tiles: ['https://mdgeodata.md.gov/imagery/rest/services/SixInch/SixInchImagery/ImageServer/exportImage?bbox={bbox-epsg-3857}&bboxSR=3857&imageSR=3857&size=512,512&format=jpg&f=image'], tileSize: 512, minzoom: 11, maxzoom: 20, attribution: 'Six-inch imagery: Maryland iMAP.' },
              dem: { type: 'raster-dem', tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'], encoding: 'terrarium', tileSize: 256, maxzoom: 15 },
            },
            layers: [{ id: 'imagery', type: 'raster', source: 'imagery' }, { id: 'sharp', type: 'raster', source: 'sharp', minzoom: 11 }],
            terrain: { source: 'dem', exaggeration: 1 },
            sky: { 'sky-color': '#a9c9e8', 'horizon-color': '#e6eef5', 'fog-color': '#e6eef5', 'fog-ground-blend': 0.6, 'horizon-fog-blend': 0.6, 'sky-horizon-blend': 0.7, 'atmosphere-blend': 0.6 },
          } as any,
        });
        m.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
        new maplibregl.Marker({ color: '#d9541e' }).setLngLat([lon, lat]).addTo(m);
        m.on('error', (e: any) => { if (/webgl/i.test(String(e?.error?.message ?? ''))) setFailed(true); });
        m.once('load', () => {
          if (outline?.length) {
            m.addSource('parcel', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: outline } } });
            m.addLayer({ id: 'parcel', type: 'line', source: 'parcel', paint: { 'line-color': '#ff7a1a', 'line-width': 3 } });
          }
          mapRef.current = m; look(m, viewAz, 'eye'); });
        // Sharper terrain arrives after the first draw. Set the camera on the ground once more when it has.
        m.once('idle', () => { if (!cancelled) look(m, viewAz, 'eye'); });
      } catch { setFailed(true); }
    })();
    return () => { cancelled = true; mapRef.current = null; m?.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lat, lon]);

  const go = (bearing: number, how = mode) => { setAz(bearing); setMode(how); if (mapRef.current) look(mapRef.current, bearing, how); };
  const dirs: [string, number][] = [['N', 0], ['E', 90], ['S', 180], ['W', 270]];
  if (failed) return <p className="muted">The 3D view needs WebGL, which this browser did not provide.</p>;
  return (
    <div className="t3d">
      <div ref={el} className="t3d-map" />
      <div className="t3d-bar">
        <button className={az === viewAz ? 'on' : ''} onClick={() => go(viewAz)}>Most open view</button>
        {dropAz != null && dropAz !== viewAz && <button className={az === dropAz ? 'on' : ''} onClick={() => go(dropAz)}>Toward the drop-off</button>}
        {dirs.map(([d, b]) => <button key={d} className={az === b ? 'on' : ''} onClick={() => go(b)}>{d}</button>)}
        <span className="gap" />
        <button className={mode === 'eye' ? 'on' : ''} onClick={() => go(az, 'eye')}>Low, from the site</button>
        <button className={mode === 'above' ? 'on' : ''} onClick={() => go(az, 'above')}>From above</button>
      </div>
    </div>
  );
}
