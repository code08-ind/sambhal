import { Suspense } from 'react';
import { Dashboard } from '@/dash/Dashboard';
import { pickWords } from '@/dash/words';
import { pageMeta } from '@/meta';

export const metadata = pageMeta('hi', 'app');

export default function Page() {
  return (
    <Suspense>
      <Dashboard lang="hi" words={pickWords('hi')} />
    </Suspense>
  );
}
