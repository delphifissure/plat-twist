import Link from 'next/link';
import { notFound } from 'next/navigation';
import { loadData, plansFor } from '@/lib/data';
import { GROUP_LABEL, money, priceLine, windowLine, viewTypes } from '@/lib/format';
import ViewRose from '@/components/ViewRose';
import Score from '@/components/Score';
import SingleMap from '@/components/SingleMap';
import LikelyView from '@/components/LikelyView';
import MarkButtons from '@/components/MarkButtons';

export function generateStaticParams() { return loadData().places.map(p => ({ id: p.id })); }
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const p = loadData().places.find(x => x.id === id);
  return { title: p ? `${p.name} | Homecoming` : 'Homecoming' };
}

const FIT_LABEL: Record<string, string> = { price: 'Price, out of 30', view: 'View, out of 45', kind: 'Kind of opportunity, out of 15', area: 'Area, out of 10' };
const PART_LABEL: Record<string, string> = {
  base: 'Starting score', dropOff: 'Drop-off near the house site', downslopeGrade: 'Downhill grade toward the view',
  protectedInView: 'Protected land in view', steepForeground: 'Steep ground nearby that is hard to build on', pipelineInView: 'Planned projects in view', treeCover: 'Trees toward the view that cannot be cleared',
};

export default async function PlacePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { places, settings } = loadData();
  const p = places.find(x => x.id === id); if (!p) notFound();
  const t = p.terrain; const parent = p.leadId ? places.find(x => x.id === p.leadId) : null;
  const homes = places.filter(x => x.leadId === p.id);
  const planGroups = plansFor(p); const guessed = planGroups.length > 0 && !planGroups[0].note;
  const missing = [
    !t && (p.lat == null ? 'Map location. Nothing on this page that depends on location is calculated.' : 'Exact location. The pin is approximate, so the view and terrain are not calculated.'),
    t && t.protectedPct == null && 'Protected land in view.',
    'Buildable land in view. This needs county zoning data.',
    !p.site && 'Site development cost. It needs an exact location.',
    p.site && !p.site.cost.complete && `Part of the site development cost: ${p.site.cost.missing.map(m => m.replace(/\.$/, '').toLowerCase()).join(', ')}. No reliable price source has been found for these yet.`,
    t && t.canopyViewPct != null ? 'Trees today. Tree cover is from 2011 to 2013, and the wider view is still measured on bare ground. Buildings are not included.' : 'Trees and buildings. Views are measured on bare ground.',
    p.kind === 'community' && t && 'Individual lots. Terrain is measured at one point near the center of the site.',
  ].filter(Boolean) as string[];
  return (
    <main className="detail">
      <p className="crumbs"><Link href="/">Map</Link>{parent && <> / <Link href={`/place/${parent.id}`}>{parent.name}</Link></>}</p>
      <div className="detail-head">
        <div>
          <span className={`tag ${p.group}`}>{GROUP_LABEL[p.group]}{p.kind === 'community' ? ` · ${p.stage}` : p.kind === 'lot' ? ' · Lot only' : ' · Home and lot'}</span>
          <h1>{p.name}</h1>
          <MarkButtons id={p.id} />
          {(p.myStatus || p.myNotes) && <p className="mine-line">{p.myStatus && <span className="mine">{p.myStatus}</span>} {p.myNotes}</p>}
          <p className="sub">{[p.kind !== 'community' && p.leadName !== p.name.split(',')[0] ? p.leadName : '', p.lot, p.area].filter(Boolean).join(' · ')}</p>
        </div>
        <div className="detail-price">
          <strong>{priceLine(p)}</strong>
          <span>{p.priceKind === 'projected' ? 'Estimated price of a new home here, from nearby new homes' : p.priceKind === 'listed' ? (p.kind === 'community' ? 'Published prices' : `Listed price, ${p.priceCovers.toLowerCase()}`) : ''}</span>
          {p.timing && <span className="when">{windowLine(p)}</span>}
        </div>
      </div>

      <div className="detail-grid">
        <LikelyView p={p} eyeM={settings.view.eyeHeightMeters} />
        <section className="panel">
          <h2>View</h2>
          {t ? (
            <>
              <div className="view-top">
                <ViewRose sectors={t.sectors} size={150} label />
                <div>
                  <p className="score-line"><Score value={t.score} /> <span>view longevity score</span></p>
                  <p>{viewTypes(p).join(', ') || 'No view type yet'}</p>
                  {t.landmarks.length > 0 && <ul className="plain">{t.landmarks.map(l => <li key={l.name}>{l.name} is in line of sight, {l.distMi} mi to the {l.dir}</li>)}</ul>}
                  <p className="muted">The compass plot shows how much ground is visible in each direction within {settings.view.viewshedRadiusKm} km.</p>
                </div>
              </div>
              <table className="kv"><tbody>
                <tr><th>Ground elevation</th><td>{t.elevFt.toLocaleString()} ft</td></tr>
                <tr><th>Height above the ground {settings.view.ringMeters} m away</th><td>{t.heightAboveFt > 0 ? '+' : ''}{t.heightAboveFt} ft</td></tr>
                <tr><th>Biggest drop within {settings.view.ringMeters} m</th><td>{t.dropFt} ft, toward the {t.dropDir}</td></tr>
                <tr><th>Grade in that direction</th><td>{t.gradePct}%</td></tr>
                <tr><th>Slope at the site</th><td>{t.slopePct}%, facing {t.faces}</td></tr>
                <tr><th>Open view within {settings.view.viewshedRadiusKm} km</th><td>{t.openPct}% of the ground</td></tr>
                {t.canopyViewPct != null && <tr><th>Tree cover toward the view, within {settings.view.ringMeters} m</th><td>{t.canopyViewPct}% today{t.canopyViewClearedPct != null ? `. ${t.canopyViewClearedPct}% if this parcel were cleared` : ''}</td></tr>}
                {t.viewOnParcelPct != null && <tr><th>How much of that stretch is on this parcel</th><td>{t.viewOnParcelPct}%{t.canopyOnParcelPct != null ? `. Tree cover on the parcel near the site: ${t.canopyOnParcelPct}%` : ''}</td></tr>}
                <tr><th>Protected land in view</th><td>{t.protectedPct == null ? 'Not calculated' : t.protectedPct + '%'}</td></tr>
                <tr><th>Planned projects in view</th><td>{t.pipelineInView.length ? t.pipelineInView.join(', ') : 'None of the tracked projects'}</td></tr>
              </tbody></table>
              <p className="muted">Ground near the site: {t.groundSource ?? '30 m terrain tiles'}. The wider view uses 30 m terrain tiles.{t.canopyViewPct != null ? ' Tree cover is from the Maryland canopy cover layer, mapped 2011 to 2013 at 30 m. Trees on this parcel can be cleared, so only trees beyond it count against the score. The parcel outline is from Frederick County GIS.' : ''}</p>
              <h3>How the score adds up</h3>
              <table className="kv parts"><tbody>
                {Object.entries(t.scoreParts).map(([k, v]) => <tr key={k}><th>{PART_LABEL[k] ?? k}</th><td>{v == null ? 'not included' : (k !== 'base' && v > 0 ? '+' : '') + v}</td></tr>)}
                <tr className="total"><th>Score</th><td>{t.score}</td></tr>
              </tbody></table>
            </>
          ) : <p className="muted">{p.lat == null ? 'This place has no map location yet, so its view is not measured.' : 'The pin is approximate, so the view is not measured. It needs an exact site location.'}</p>}
          {p.viewsText && !/^Not stated\.?$/.test(p.viewsText) && <p className="quote"><b>From the listing or builder:</b> {p.viewsText}</p>}
        </section>

        {p.fit && (
          <section className="panel">
            <h2>Fit</h2>
            <p className="score-line"><Score value={p.fit.score} /> <span>fit score, 0 to 100</span></p>
            <p className="muted">How well this place matches the search: a single-family home or lot near {money(settings.criteria.targetPrice)}, no more than {money(settings.criteria.ceilingPrice)}, with a view, ideally early in a new community or in a small subdivision.</p>
            <table className="kv parts"><tbody>
              {Object.entries(p.fit.parts).map(([k, v]) => <tr key={k}><th>{FIT_LABEL[k] ?? k}</th><td>{v}</td></tr>)}
              <tr className="total"><th>Fit score</th><td>{p.fit.score}</td></tr>
            </tbody></table>
            <ul className="plain">{p.fit.basis.map(b => <li key={b}>{b}</li>)}</ul>
          </section>
        )}

        <section className="panel">
          <h2>{p.kind === 'community' ? 'Status' : 'Home'}</h2>
          <table className="kv"><tbody>
            {p.kind === 'community' && <tr><th>Stage</th><td>{p.stage}{p.stageDate ? `, ${p.stageDate}` : ''}</td></tr>}
            {p.milestone && <tr><th>Next milestone</th><td>{p.milestone}</td></tr>}
            {p.timing && <tr><th>Estimated first sales</th><td>{p.timing.start} to {p.timing.end}</td></tr>}
            {p.approved != null && <tr><th>Approved homes</th><td>{p.approved}{p.built != null ? `, ${p.built} built or permitted` : ''}</td></tr>}
            {p.sfLeft != null && <tr><th>Single-family left</th><td>{p.sfLeft}</td></tr>}
            <tr><th>Builder</th><td>{/^Not (found|announced)$/.test(p.builder) || !p.builder ? 'Not announced or not found' : p.builder}{p.builderBasis && p.builder ? ` (${p.builderBasis.toLowerCase()})` : ''}</td></tr>
            {p.likelyBuilder && <tr><th>Likely builder</th><td>{p.likelyBuilder.name} ({p.likelyBuilder.confidence.toLowerCase()} confidence). {p.likelyBuilder.basis}</td></tr>}
            {!p.likelyBuilder && p.nearbyBuilders.length > 0 && <tr><th>Builders selling nearby</th><td>{p.nearbyBuilders.map(n => `${n.builder} at ${n.community}, ${n.miles} mi`).join('. ')}. No public record names a builder for this site, so this is context and not a prediction.</td></tr>}
            {p.plan && <tr><th>Plan</th><td>{p.plan}{p.planBase ? `, base ${money(p.planBase)}` : ''}</td></tr>}
            {p.sqft && <tr><th>Size</th><td>{p.sqft.toLocaleString()} sq ft</td></tr>}
            {(p.acres ?? p.parcelAcres) && <tr><th>{p.acres ? 'Lot' : 'Parcel on record'}</th><td>{p.acres ?? p.parcelAcres} acres</td></tr>}
            {(p.water || p.sewer) && <tr><th>Water and sewer</th><td>{[p.water, p.sewer].filter(Boolean).join(', ')}</td></tr>}
            {p.schools && <tr><th>Schools</th><td>{p.schools}</td></tr>}
            {p.owner && <tr><th>Landowner or developer</th><td>{p.owner}</td></tr>}
            {p.sale && <tr><th>Land last changed hands</th><td>{p.sale.date}{p.sale.price ? ` for ${money(p.sale.price)}` : ', price not recorded'}. From the MD iMAP Maryland Property Data.</td></tr>}
            {p.files && <tr><th>County file numbers</th><td>{p.files}</td></tr>}
          </tbody></table>
          {p.summary && <p>{p.summary}</p>}
          {p.timing && <p className="muted">{p.timing.basis}</p>}
          {p.priceModel && (<>
            <h3>Price estimate</h3>
            <p>{money(p.priceModel.low)} to {money(p.priceModel.high)}. {p.priceModel.basis}</p>
            <ul className="plain">{p.priceModel.comps.map(c => <li key={c.name}>{c.name}: {money(c.low)}{c.high !== c.low ? ` to ${money(c.high)}` : ''}, {c.miles} mi away</li>)}</ul>
          </>)}
          {p.links.length > 0 && <p className="links">{p.links.map(l => <a key={l.url} href={l.url} target="_blank" rel="noreferrer">{l.label}</a>)}</p>}
          {p.contact && <p><b>Contact:</b> {p.contact}</p>}
          {p.nextStep && <p><b>Next step:</b> {p.nextStep}</p>}
          {homes.length > 0 && (<><h3>Homes listed here</h3><ul className="plain">{homes.map(h => <li key={h.id}><Link href={`/place/${h.id}`}>{h.name}</Link> {h.price ? money(h.price) : ''}</li>)}</ul></>)}
        </section>

        {p.site && (
          <section className="panel">
            <h2>Site development cost</h2>
            <p><b>{money(p.site.cost.total)}</b> {p.site.cost.complete ? 'estimated.' : 'in costs that are known. Some costs are not included yet.'}</p>
            <table className="kv"><tbody>
              {p.site.cost.items.map(i => <tr key={i.label}><th>{i.label}<br /><span className="muted">{i.basis}</span></th><td>{money(i.amount)}</td></tr>)}
              {p.site.cost.missing.map(m => <tr key={m}><th>{m}</th><td>Not included</td></tr>)}
            </tbody></table>
            <p className="muted">These are costs on top of the land and the house. {p.group === 'market' && p.kind !== 'lot' ? 'A builder\'s listed price normally already includes them. ' : ''}Fees are from Frederick County's published schedules. The water and sewer category is from the county Water and Sewerage Plan map at the pin{p.kind === 'community' ? ', which is one point near the center of the site' : ''}.</p>
            <p className="links">{Object.values(settings.cost.sources as Record<string, string>).filter(s => !s.startsWith('Left blank')).map(s => { const i = s.lastIndexOf('|'); return [s.slice(0, i).split('.')[0].split(',')[1]?.trim() || s.slice(0, i), s.slice(i + 1)]; }).filter((x, i, a) => a.findIndex(y => y[1] === x[1]) === i).map(([label, url]) => <a key={url} href={url} target="_blank" rel="noreferrer">{label}</a>)}</p>
          </section>
        )}

        {planGroups.length > 0 && (
          <section className="panel wide">
            <h2>{guessed ? 'Homes builders are selling nearby' : 'Sample homes'}</h2>
            {guessed && <p className="muted">The builder here is not announced. These are the plans at the nearest communities with published plan lists. They show what new homes in this area look like and cost today. They are not a prediction of who will build here.</p>}
            {planGroups.map(g => (
              <div key={g.title}>
                <h3>{g.title}</h3>
                {g.note && <p className="muted">{g.note}</p>}
                <div className="plans">{g.plans.map(pl => (
                  <a key={pl.builder + pl.community + pl.plan} className="plan" href={pl.source?.url} target="_blank" rel="noreferrer">
                    <b>{pl.plan}</b><span className="muted">{pl.builder}</span>
                    <span>{[pl.beds && `${pl.beds} bed`, pl.baths && `${pl.baths} bath`, pl.garage && `${pl.garage}-car`].filter(Boolean).join(' · ')}</span>
                    <span>{pl.sqft ? `${pl.sqft.toLocaleString()} sq ft` : ''}</span>
                    <strong>{pl.price ? `From ${money(pl.price)}` : 'Price not published'}</strong>
                    <span className="muted">{pl.tour ? 'Photos and 3D tour' : 'Photos and floor plan'} on {pl.source?.label}</span>
                  </a>
                ))}</div>
              </div>
            ))}
          </section>
        )}

        <section className="panel">
          <h2>Location</h2>
          {p.lat != null ? <SingleMap place={p} /> : <p className="muted">Not located yet.</p>}
          {p.lat != null && <p className="links"><a href={`https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}`} target="_blank" rel="noreferrer">Driving directions in Google Maps</a></p>}
          <p className="muted">{p.precision}. {p.locatedBy}</p>
        </section>

        <section className="panel">
          <h2>Not known yet</h2>
          <ul className="plain">{missing.map(m => <li key={m}>{m}</li>)}</ul>
          <h3>Sources</h3>
          <p className="links">{p.sources.map(l => <a key={l.url} href={l.url} target="_blank" rel="noreferrer">{l.label}</a>)}</p>
          {p.conflicts.length > 0 && (<><h3>Sources that disagreed</h3><ul className="plain">{p.conflicts.map(c => <li key={c}>{c}</li>)}</ul></>)}
          <p className="muted">Last checked {p.lastChecked}.{p.nextCheck ? ` Next check due ${p.nextCheck}.` : ''}</p>
        </section>
      </div>
    </main>
  );
}
