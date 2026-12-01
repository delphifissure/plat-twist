import Link from 'next/link';
import { loadData } from '@/lib/data';

export const metadata = { title: 'Updates | Plat Twist' };

export default function Updates() {
  const { changes, alerts, notices, generatedAt, places } = loadData();
  const ids = new Set(places.map(p => p.id));
  const ageDays = generatedAt ? Math.floor((Date.now() - Date.parse(generatedAt)) / 86400000) : null;
  return (
    <main className="prose">
      <h1>Updates</h1>
      <p>{generatedAt ? `Locations, views and estimates were last rebuilt on ${generatedAt.slice(0, 10)}.` : 'The data has not been built yet.'} The service checks its sources every day and records each change here.</p>
      {ageDays != null && ageDays > 3 && <p className="stale">The last rebuild was {ageDays} days before this page was published. The daily update may have stopped.</p>}
      {notices.length > 0 && (<>
        <h2>Worth a look</h2>
        <p className="muted">Raised by rule: a good fit, and sales opened, a builder was named, a price dropped, or a new place has a high view score.</p>
        <ul className="feed">{notices.slice(0, 30).map((n, i) => <li key={i}><time>{n.date}</time>{ids.has(n.id) ? <Link href={`/place/${n.id}`}><b>{n.name}</b></Link> : <b>{n.name}</b>}. {n.detail} Fit score {n.fit}.</li>)}</ul>
      </>)}
      {alerts.length > 0 && (<>
        <h2>Waiting to be researched</h2>
        <p className="muted">Found automatically on the county pipeline map. The next daily update looks these up.</p>
        <ul className="feed">{alerts.map((a: any, i: number) => <li key={i}><time>{a.date}</time><b>{a.name}</b> {a.id && `(${a.id})`}. {a.kind}. {a.detail}</li>)}</ul>
      </>)}
      <h2>Changes</h2>
      {changes.length === 0 && <p className="muted">No changes recorded yet. The log starts on 2026-12-01.</p>}
      <ul className="feed">{changes.slice(0, 200).map((c, i) => (
        <li key={i}>
          <time>{c.date}</time>
          {ids.has(c.id) ? <Link href={`/place/${c.id}`}><b>{c.name}</b></Link> : <b>{c.name}</b>}. {c.what}{c.from || c.to ? ': ' : ''}{c.from && <s>{c.from}</s>} {c.to}
          {c.source && <> (<a href={c.source.url} target="_blank" rel="noreferrer">{c.source.label}</a>)</>}
        </li>
      ))}</ul>
    </main>
  );
}
