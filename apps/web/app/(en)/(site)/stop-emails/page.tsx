import { StopEmails } from '@/components/StopEmails';
import { pageMeta } from '@/meta';

export const metadata = pageMeta('en', 'stop-emails');

export default function Page() {
  return <StopEmails lang="en" />;
}
