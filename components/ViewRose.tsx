// A compass plot of how open the view is in each of 16 directions (bare ground, no trees or buildings).
export default function ViewRose({ sectors, size = 64, label = false }: { sectors: number[]; size?: number; label?: boolean }) {
  const c = size / 2, rMax = c - (label ? 9 : 2), max = Math.max(0.05, ...sectors);
  const pt = (az: number, r: number) => [c + r * Math.sin((az * Math.PI) / 180), c - r * Math.cos((az * Math.PI) / 180)];
  const wedges = sectors.map((v, i) => {
    const r = Math.max(1.5, (v / max) * rMax), a0 = i * 22.5 - 10, a1 = i * 22.5 + 10;
    const [x0, y0] = pt(a0, r), [x1, y1] = pt(a1, r);
    return <path key={i} d={`M${c},${c} L${x0.toFixed(1)},${y0.toFixed(1)} A${r},${r} 0 0 1 ${x1.toFixed(1)},${y1.toFixed(1)} Z`} />;
  });
  return (
    <svg className="rose" width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Open view by compass direction">
      <circle cx={c} cy={c} r={rMax} className="rose-ring" />
      <circle cx={c} cy={c} r={rMax / 2} className="rose-ring" />
      <g className="rose-wedges">{wedges}</g>
      {label && <text x={c} y={8} textAnchor="middle" className="rose-n">N</text>}
    </svg>
  );
}
