import { Home } from '@/components/Home';
import { pageMeta } from '@/meta';

export const metadata = pageMeta('hi', '');

export default function Page() {
  return <Home lang="hi" />;
}
