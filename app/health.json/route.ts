import { loadData } from '@/lib/data';
export const dynamic = 'force-static';
// A small status file the daily update reads to confirm the site published the latest data.
export function GET() {
  const { places, plans, changes, alerts, notices, generatedAt } = loadData();
  return Response.json({
    service: 'plat-twist', enrichedAt: generatedAt, places: places.length, pinned: places.filter(p => p.lat != null).length,
    withView: places.filter(p => p.terrain).length, withFit: places.filter(p => p.fit).length, notices: notices.length, plans: plans.length, changes: changes.length, lastChange: changes[0]?.date ?? null, alertsWaiting: alerts.length,
  });
}
