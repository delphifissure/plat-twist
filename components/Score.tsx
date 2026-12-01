export default function Score({ value, small = false }: { value: number | null | undefined; small?: boolean }) {
  if (value == null) return <span className={'score none' + (small ? ' small' : '')} title="View score needs an exact location">–</span>;
  const tone = value >= 70 ? 'hi' : value >= 55 ? 'mid' : 'lo';
  return <span className={`score ${tone}` + (small ? ' small' : '')} title="View longevity score, 0 to 100">{value}</span>;
}
