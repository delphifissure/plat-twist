'use client';
import { useMarks } from '@/lib/marks';

// Favorite and rule-out buttons. The choice is kept in this browser only.
export default function MarkButtons({ id, small = false }: { id: string; small?: boolean }) {
  const { marks, toggle } = useMarks(); const m = marks[id];
  const press = (kind: 'fav' | 'out') => (e: React.MouseEvent) => { e.preventDefault(); e.stopPropagation(); toggle(id, kind); };
  return (
    <span className={'marks' + (small ? ' small' : '')}>
      <button type="button" className={m === 'fav' ? 'on fav' : 'fav'} aria-pressed={m === 'fav'} title={m === 'fav' ? 'Remove from favorites' : 'Add to favorites'} onClick={press('fav')}>{small ? '★' : m === 'fav' ? '★ Favorite' : '☆ Favorite'}</button>
      <button type="button" className={m === 'out' ? 'on out' : 'out'} aria-pressed={m === 'out'} title={m === 'out' ? 'Stop ruling this out' : 'Rule this out'} onClick={press('out')}>{small ? '✕' : m === 'out' ? '✕ Ruled out' : 'Rule out'}</button>
    </span>
  );
}
