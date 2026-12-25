import { Docs } from '@/docs/PageHi';
import { pageMeta } from '@/meta';

export const metadata = pageMeta('hi', 'docs');

export default function Page() {
  return <Docs />;
}
