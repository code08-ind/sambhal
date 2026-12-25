import { Document } from '@/components/Document';
import { pageMeta } from '@/meta';

export const metadata = pageMeta('en', 'fair-design');

export default function Page() {
  return <Document lang="en" page="fair-design" />;
}
