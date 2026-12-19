import { Suspense } from 'react';
import { Dashboard } from '@/dash/Dashboard';
import { pickWords } from '@/dash/words';
import { pageMeta } from '@/meta';

export const metadata = pageMeta('en', 'app');

export default function Page() {
  return (
    <Suspense>
      <Dashboard lang="en" words={pickWords('en')} />
    </Suspense>
  );
}
