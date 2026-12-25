import { Document } from '@/components/Document';
import { pageMeta } from '@/meta';

export const metadata = pageMeta('hi', 'about');

export default function Page() {
  return <Document lang="hi" page="about" />;
}
