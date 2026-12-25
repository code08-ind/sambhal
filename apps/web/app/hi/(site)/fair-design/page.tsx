import { Document } from '@/components/Document';
import { pageMeta } from '@/meta';

export const metadata = pageMeta('hi', 'fair-design');

export default function Page() {
  return <Document lang="hi" page="fair-design" />;
}
