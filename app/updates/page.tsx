import Link from 'next/link';
import { loadData } from '@/lib/data';

export const metadata = { title: 'Updates | Plat Twist' };

export default function Updates() {
  const { changes, alerts, generatedAt, places } = loadData();
  const ids = new Set(places.map(p => p.id));
  const ageDays = generatedAt ? Math.floor((Date.now() - Date.parse(generatedAt)) / 86400000) : null;
  return (
    <main className="prose">
      <h1>Updates</h1>
      <p>{generatedAt ? `Locations, views and estimates were last rebuilt on ${generatedAt.slice(0, 10)}.` : 'The data has not been built yet.'} The service checks its sources every day and records each change here.</p>
      {ageDays != null && ageDays > 3 && <p className="stale">The last rebuild was {ageDays} days before this page was published. The daily update may have stopped.</p>}
      {alerts.length > 0 && (<>
        <h2>Waiting for review</h2>
        <p className="muted">Found automatically on the county pipeline map. Not yet checked or added.</p>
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
