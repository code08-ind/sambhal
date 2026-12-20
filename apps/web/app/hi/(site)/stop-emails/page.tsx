import { StopEmails } from '@/components/StopEmails';
import { pageMeta } from '@/meta';

export const metadata = pageMeta('hi', 'stop-emails');

export default function Page() {
  return <StopEmails lang="hi" />;
}
