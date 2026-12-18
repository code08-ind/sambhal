import { Home } from '@/components/Home';
import { pageMeta } from '@/meta';

export const metadata = pageMeta('en', '');

export default function Page() {
  return <Home lang="en" />;
}
