'use client';
import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { Place } from '@/lib/types';
import { pinLabel } from '@/lib/format';

type Props = { places: Place[]; selected?: string | null; onSelect?: (id: string) => void; single?: boolean };

export default function MapView({ places, selected, onSelect, single }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const markers = useRef<Record<string, L.Marker>>({});
  const fitted = useRef(false);

  useEffect(() => {
    if (!el.current || map.current) return;
    const m = L.map(el.current, { zoomControl: true, scrollWheelZoom: !single }).setView([39.43, -77.4], 11);
    const street = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' });
    const topo = L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', { maxZoom: 17, attribution: 'Map data &copy; OpenStreetMap contributors, SRTM. Style &copy; <a href="https://opentopomap.org">OpenTopoMap</a> (CC-BY-SA)' });
    (single ? topo : street).addTo(m);
    L.control.layers({ Streets: street, Terrain: topo }, {}, { position: 'topright' }).addTo(m);
    layer.current = L.layerGroup().addTo(m);
    map.current = m;
    return () => { m.remove(); map.current = null; };
  }, [single]);

  useEffect(() => {
    const m = map.current, g = layer.current; if (!m || !g) return;
    g.clearLayers(); markers.current = {};
    const pts: [number, number][] = [];
    for (const p of places) {
      if (p.lat == null || p.lon == null) continue;
      const cls = `pin ${p.group} ${p.kind}${p.approx ? ' approx' : ''}`;
      const icon = L.divIcon({ className: 'pin-wrap', html: `<span class="${cls}">${pinLabel(p)}</span>`, iconSize: [0, 0] });
      const mk = L.marker([p.lat, p.lon], { icon, title: p.name, riseOnHover: true, zIndexOffset: p.kind === 'community' ? 0 : 200 });
      if (onSelect) mk.on('click', () => onSelect(p.id));
      mk.addTo(g); markers.current[p.id] = mk; pts.push([p.lat, p.lon]);
    }
    if (pts.length && (!fitted.current || single)) {
      if (pts.length === 1) m.setView(pts[0], 14); else m.fitBounds(L.latLngBounds(pts).pad(0.08));
      fitted.current = true;
    }
  }, [places, onSelect, single]);

  useEffect(() => {
    for (const [id, mk] of Object.entries(markers.current)) {
      const node = mk.getElement()?.querySelector('.pin'); if (!node) continue;
      node.classList.toggle('on', id === selected);
      mk.setZIndexOffset(id === selected ? 1000 : 0);
    }
    const mk = selected ? markers.current[selected] : null;
    if (mk && map.current && !map.current.getBounds().pad(-0.1).contains(mk.getLatLng())) map.current.panTo(mk.getLatLng());
  }, [selected, places]);

  return <div ref={el} className="map" />;
}
