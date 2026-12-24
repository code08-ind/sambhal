import { resources } from '@sambhal/shared/i18n';
import { Feedback } from '@/components/Feedback';
import { pageMeta } from '@/meta';

export const metadata = pageMeta('en', 'feedback');

export default function Page() {
  return <Feedback lang="en" words={resources.en.translation.feedback} />;
}
