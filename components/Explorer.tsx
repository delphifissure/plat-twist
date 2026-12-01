'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import type { Place, Group } from '@/lib/types';
import { GROUP_LABEL, priceLine, windowLine, viewTypes } from '@/lib/format';
import ViewRose from './ViewRose';
import Score from './Score';
import MarkButtons from './MarkButtons';
import { useMarks } from '@/lib/marks';

const MapView = dynamic(() => import('./MapView'), { ssr: false, loading: () => <div className="map loading">Loading map</div> });
const GROUPS: Group[] = ['predicted', 'soon', 'market'];

export default function Explorer({ places }: { places: Place[] }) {
  const [groups, setGroups] = useState<Set<Group>>(new Set(GROUPS));
  const [kind, setKind] = useState('all');
  const [maxPrice, setMaxPrice] = useState(0);
  const [minScore, setMinScore] = useState(0);
  const [view, setView] = useState('any');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('fit');
  const [selected, setSelected] = useState<string | null>(null);
  const [showMap, setShowMap] = useState(false);
  const [hideRuledOut, setHideRuledOut] = useState(true);
  const [favOnly, setFavOnly] = useState(false);
  const { marks } = useMarks();
  const nFav = Object.values(marks).filter(v => v === 'fav').length, nOut = Object.values(marks).filter(v => v === 'out').length;
  const listRef = useRef<HTMLDivElement>(null);

  const allViews = useMemo(() => [...new Set(places.flatMap(viewTypes))].sort(), [places]);
  const shown = useMemo(() => {
    const text = q.trim().toLowerCase();
    const out = places.filter(p =>
      (favOnly ? marks[p.id] === 'fav' : groups.has(p.group)) && (!hideRuledOut || (p.myStatus !== 'Ruled out' && marks[p.id] !== 'out')) &&
      (kind === 'all' || (kind === 'community' ? p.kind === 'community' : p.kind !== 'community')) &&
      (!maxPrice || (p.price != null && p.price <= maxPrice)) &&
      (!minScore || (p.terrain?.score ?? -1) >= minScore) &&
      (view === 'any' || viewTypes(p).includes(view)) &&
      (!text || `${p.name} ${p.area} ${p.builder} ${p.leadName}`.toLowerCase().includes(text)));
    const key: Record<string, (p: Place) => number> = {
      fit: p => -(p.fit?.score ?? -1),
      score: p => -(p.terrain?.score ?? -1),
      price: p => p.price ?? Infinity,
      soon: p => (p.group === 'market' ? 0 : p.timing ? Date.parse(p.timing.start) : Infinity),
    };
    return out.sort((a, b) => key[sort](a) - key[sort](b) || a.name.localeCompare(b.name));
  }, [places, groups, kind, maxPrice, minScore, view, q, sort, hideRuledOut, favOnly, marks]);

  const onSelect = useCallback((id: string) => setSelected(id), []);
  useEffect(() => {
    if (!selected) return;
    listRef.current?.querySelector(`[data-id="${selected}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [selected]);
  const toggle = (g: Group) => setGroups(s => { const n = new Set(s); n.has(g) ? n.delete(g) : n.add(g); return n; });
  const unpinned = shown.filter(p => p.lat == null).length;

  return (
    <div className="explorer">
      <div className="filters">
        <div className="chips">
          {GROUPS.map(g => (
            <button key={g} className={`chip ${g}${groups.has(g) ? ' on' : ''}`} onClick={() => toggle(g)} aria-pressed={groups.has(g)}>
              <i />{GROUP_LABEL[g]} <b>{places.filter(p => p.group === g).length}</b>
            </button>
          ))}
          <button className={`chip soldout${groups.has('soldout') ? ' on' : ''}`} onClick={() => toggle('soldout')} aria-pressed={groups.has('soldout')}><i />Sold out or stalled</button>
        </div>
        <input className="search" placeholder="Search name, area or builder" value={q} onChange={e => setQ(e.target.value)} />
        <select value={kind} onChange={e => setKind(e.target.value)} aria-label="Type">
          <option value="all">Communities and homes</option><option value="community">Communities only</option><option value="home">Homes and lots only</option>
        </select>
        <select value={maxPrice} onChange={e => setMaxPrice(Number(e.target.value))} aria-label="Maximum price">
          <option value={0}>Any price</option><option value={800000}>Up to $800K</option><option value={1000000}>Up to $1M</option><option value={1250000}>Up to $1.25M</option><option value={1500000}>Up to $1.5M</option>
        </select>
        <select value={minScore} onChange={e => setMinScore(Number(e.target.value))} aria-label="Minimum view score">
          <option value={0}>Any view score</option><option value={55}>View score 55+</option><option value={65}>View score 65+</option><option value={75}>View score 75+</option>
        </select>
        <select value={view} onChange={e => setView(e.target.value)} aria-label="View type">
          <option value="any">Any view</option>{allViews.map(v => <option key={v}>{v}</option>)}
        </select>
        <select value={sort} onChange={e => setSort(e.target.value)} aria-label="Sort">
          <option value="fit">Sort: best fit</option><option value="score">Sort: best view score</option><option value="price">Sort: lowest price</option><option value="soon">Sort: soonest</option>
        </select>
        <label className="check"><input type="checkbox" checked={favOnly} onChange={e => setFavOnly(e.target.checked)} /> Favorites only{nFav ? ` (${nFav})` : ''}</label>
        {(nOut > 0 || places.some(p => p.myStatus === 'Ruled out')) && <label className="check"><input type="checkbox" checked={hideRuledOut} onChange={e => setHideRuledOut(e.target.checked)} /> Hide ruled out{nOut ? ` (${nOut})` : ''}</label>}
      </div>
      <div className={'split' + (showMap ? ' show-map' : '')}>
        <div className="list" ref={listRef}>
          <p className="count">{shown.length} of {places.length} places{unpinned ? `. ${unpinned} not on the map yet.` : '.'}</p>
          {shown.map(p => <Card key={p.id} p={p} on={p.id === selected} onHover={() => setSelected(p.id)} />)}
          {!shown.length && <p className="empty">{favOnly && !nFav ? 'No favorites yet. Press the star on a place to add one. Favorites are kept in this browser only.' : 'Nothing matches these filters.'}</p>}
        </div>
        <MapView places={shown} selected={selected} onSelect={onSelect} />
      </div>
      <button className="map-toggle" onClick={() => setShowMap(s => !s)}>{showMap ? 'Show list' : 'Show map'}</button>
    </div>
  );
}

function Card({ p, on, onHover }: { p: Place; on: boolean; onHover: () => void }) {
  const t = p.terrain;
  const facts = [
    p.kind === 'community' && p.sfLeft != null ? `${p.sfLeft} single-family left` : '',
    p.kind === 'community' && p.sfLeft == null && p.approved != null ? `${p.approved} lots` : '',
    p.sqft ? `${p.sqft.toLocaleString()} sq ft` : '', p.acres ? `${p.acres} acres` : '', p.lot,
  ].filter(Boolean);
  return (
    <Link href={`/place/${p.id}`} className={`card ${p.group}${on ? ' on' : ''}`} data-id={p.id} onMouseEnter={onHover} onFocus={onHover}>
      <div className="card-art">
        {t ? <ViewRose sectors={t.sectors} /> : <div className="rose-missing">{p.lat == null ? 'No pin' : 'Approx.'}</div>}
        <Score value={t?.score} small />
      </div>
      <div className="card-body">
        <div className="card-top">
          <span className={`tag ${p.group}`}>{p.group === 'market' ? (p.kind === 'lot' ? 'Lot for sale' : p.kind === 'home' ? 'Home for sale' : p.stage === 'Lot listed' ? 'Lots for sale' : 'Selling') : p.stage}</span>
          <span className="price">{priceLine(p)}</span>
        </div>
        <h3>{p.name}{p.myStatus && <span className="mine">{p.myStatus}</span>}</h3>
        <MarkButtons id={p.id} small />
        <p className="sub">{p.kind === 'community' ? p.area : p.leadName !== p.name.split(',')[0] ? p.leadName : p.area}{p.builder && !/^Not |^Your/.test(p.builder) ? ` · ${p.builder}` : ''}</p>
        <p className="facts">{[p.fit ? `Fit ${p.fit.score}` : '', windowLine(p), ...facts, ...viewTypes(p)].filter(Boolean).join(' · ')}</p>
      </div>
    </Link>
  );
}
