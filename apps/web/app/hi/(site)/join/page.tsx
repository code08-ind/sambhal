import { Join } from '@/components/Join';
import { pageMeta } from '@/meta';

export const metadata = pageMeta('hi', 'join');

export default function Page() {
  return <Join lang="hi" />;
}
