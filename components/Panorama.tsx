// A drawn skyline: what the bare ground looks like against the sky in every direction from the house site.
// Three layers show depth: ground within 1 km, 1 to 5 km, and 5 to 25 km.
const NAMES = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

export default function Panorama({ horizon, centerAz, landmarks }: { horizon: number[][]; centerAz: number; landmarks: { name: string; az?: number }[] }) {
  const n = horizon[0].length, step = 360 / n, W = 900, H = 210, sky = 150;
  const all = horizon.flat().filter(v => v > -80);
  const top = Math.max(4, ...all) + 1.5, bottom = -4;
  const y = (a: number) => sky - ((Math.max(bottom, a) - bottom) / (top - bottom)) * (sky - 12);
  // put the best view direction in the middle of the drawing
  const xOf = (az: number) => ((((az - centerAz + 180) % 360) + 360) % 360) / 360 * W;
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => xOf(a * step) - xOf(b * step));
  const area = (band: number[]) => {
    const pts = order.map(i => `${xOf(i * step).toFixed(1)},${y(band[i]).toFixed(1)}`);
    return `M0,${sky + 2} L0,${y(band[order[0]]).toFixed(1)} L${pts.join(' L')} L${W},${y(band[order[n - 1]]).toFixed(1)} L${W},${sky + 2} Z`;
  };
  const fills = ['#3f5d4a', '#7d9b86', '#b9c9d6']; // near, middle, far
  return (
    <svg className="pano" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Skyline in every direction from the site">
      <rect x="0" y="0" width={W} height={sky + 2} fill="#eaf1f6" />
      <line x1="0" x2={W} y1={y(0)} y2={y(0)} stroke="#c3d0da" strokeDasharray="4 4" />
      {[2, 1, 0].map(b => <path key={b} d={area(horizon[b])} fill={fills[b]} />)}
      <rect x="0" y={sky + 2} width={W} height={H - sky - 2} fill="#3f5d4a" />
      {NAMES.map((d, i) => <text key={d} x={xOf(i * 45)} y={H - 34} textAnchor="middle" className="pano-dir">{d}</text>)}
      {landmarks.filter(l => l.az != null).map(l => (
        <g key={l.name}><line x1={xOf(l.az!)} x2={xOf(l.az!)} y1={14} y2={y(0) - 4} stroke="#1c2733" strokeWidth="1" /><text x={xOf(l.az!)} y={10} textAnchor="middle" className="pano-lm">{l.name}</text></g>
      ))}
      <text x={W / 2} y={H - 10} textAnchor="middle" className="pano-note">Centered on the most open direction. Heights are stretched so small rises show.</text>
    </svg>
  );
}
