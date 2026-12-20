import { SharedItem } from '@/components/SharedItem';
import { sharedWords } from '@/dash/words';
import { pageMeta } from '@/meta';

export const metadata = pageMeta('en', 's');

export default function Page() {
  return <SharedItem lang="en" words={sharedWords('en')} />;
}
