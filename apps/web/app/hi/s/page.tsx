import { SharedItem } from '@/components/SharedItem';
import { sharedWords } from '@/dash/words';
import { pageMeta } from '@/meta';

export const metadata = pageMeta('hi', 's');

export default function Page() {
  return <SharedItem lang="hi" words={sharedWords('hi')} />;
}
