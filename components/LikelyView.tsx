'use client';
import dynamic from 'next/dynamic';
import type { Place } from '@/lib/types';
import Panorama from './Panorama';
const Terrain3D = dynamic(() => import('./Terrain3D'), { ssr: false, loading: () => <div className="t3d-map loading">Loading 3D view</div> });

export default function LikelyView({ p, eyeM }: { p: Place; eyeM: number }) {
  const t = p.terrain; if (!t || p.lat == null || p.lon == null) return null;
  const az = t.viewAz ?? 0, elevM = t.elevM ?? t.elevFt / 3.28084;
  const streetView = `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${p.lat},${p.lon}&heading=${Math.round(az)}`;
  const earth = `https://earth.google.com/web/@${p.lat},${p.lon},${Math.round(elevM)}a,450d,35y,${Math.round(az)}h,78t,0r`;
  const key = process.env.NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY;
  const embed = key ? `https://www.google.com/maps/embed/v1/streetview?key=${key}&location=${p.lat},${p.lon}&heading=${Math.round(az)}&pitch=0&fov=90` : null;
  return (
    <section className="panel wide">
      <h2>Likely view from the site</h2>
      <Terrain3D lat={p.lat} lon={p.lon} elevM={elevM} eyeM={eyeM} viewAz={az} dropAz={t.dropAz} outline={p.outline} />
      <p className="muted">A 3D model of the ground with Maryland's six-inch aerial photos laid over it. The low view is about 8 meters above the ground, because this model is too coarse to stand in. Trees and buildings are flat in it, so real trees can block more than it shows. Drag to look around.{p.outline ? ' The orange line is the parcel. Trees inside it could be cleared. Trees outside it stay.' : ''}</p>
      {t.horizon && <><h3>Skyline in every direction, from eye level</h3><Panorama horizon={t.horizon} centerAz={az} landmarks={t.landmarks} /></>}
      {embed && <><h3>Nearest Google Street View</h3><iframe className="sv" src={embed} loading="lazy" allowFullScreen referrerPolicy="no-referrer-when-downgrade" title="Google Street View near this site" /></>}
      <p className="links">
        <a href={streetView} target="_blank" rel="noreferrer">Nearest Google Street View</a>
        <a href={earth} target="_blank" rel="noreferrer">Google Earth 3D from here</a>
      </p>
      <p className="muted">Street View shows the nearest road, which may be some distance from the house site. Google Earth includes 3D trees and buildings where Google has them.</p>
    </section>
  );
}
