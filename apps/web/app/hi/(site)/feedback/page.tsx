import { resources } from '@sambhal/shared/i18n';
import { Feedback } from '@/components/Feedback';
import { pageMeta } from '@/meta';

export const metadata = pageMeta('hi', 'feedback');

export default function Page() {
  return <Feedback lang="hi" words={resources.hi.translation.feedback} />;
}
