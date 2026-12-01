'use client';
import dynamic from 'next/dynamic';
import type { Place } from '@/lib/types';
const MapView = dynamic(() => import('./MapView'), { ssr: false, loading: () => <div className="map loading">Loading map</div> });
export default function SingleMap({ place }: { place: Place }) {
  return <div className="single-map"><MapView places={[place]} single /></div>;
}
