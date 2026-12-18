import { Document } from '@/components/Document';
import { pageMeta } from '@/meta';

export const metadata = pageMeta('hi', 'privacy');

export default function Page() {
  return <Document lang="hi" page="privacy" />;
}
