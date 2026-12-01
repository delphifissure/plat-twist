import Explorer from '@/components/Explorer';
import { loadData } from '@/lib/data';

export default function Home() {
  const { places } = loadData();
  return <Explorer places={places} />;
}
