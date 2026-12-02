// Decision: which trees count against a view?
// Trees on the site's own parcel can be cleared by the owner. Trees beyond it cannot.
// So the view score counts only the tree cover beyond the parcel. The page shows both numbers.
// rings: parcel outline as [[lon, lat], ...] rings, the form ArcGIS returns. Extra rings are holes or separate parts.
export function insideParcel(lat, lon, rings) {
  let inside = false;
  for (const r of rings || []) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
// points: [{ lat, lon, cover }] with cover 0 to 100, taken along the line toward the view.
// Returns tree cover today, tree cover if the parcel were cleared, and how much of the line is on the parcel.
export function splitTrees(points, rings) {
  const ok = points.filter(p => Number.isFinite(p.cover)); if (!ok.length) return null;
  const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
  const todayPct = mean(ok.map(p => p.cover));
  if (!rings || !rings.length) return { todayPct, clearedPct: null, onParcelPct: null };
  const on = ok.map(p => insideParcel(p.lat, p.lon, rings));
  return { todayPct, clearedPct: mean(ok.map((p, i) => (on[i] ? 0 : p.cover))), onParcelPct: 100 * on.filter(Boolean).length / ok.length };
}
// The tree cover the view score should use: after clearing when the parcel is known, today's otherwise.
export const treesAgainstView = split => (split ? split.clearedPct ?? split.todayPct : null);
