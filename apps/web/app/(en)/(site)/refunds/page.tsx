import { Document } from '@/components/Document';
import { pageMeta } from '@/meta';

export const metadata = pageMeta('en', 'refunds');

export default function Page() {
  return <Document lang="en" page="refunds" />;
}
