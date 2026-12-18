import { Document } from '@/components/Document';
import { pageMeta } from '@/meta';

export const metadata = pageMeta('en', 'support');

export default function Page() {
  return <Document lang="en" page="support" />;
}
