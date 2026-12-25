import { Docs } from '@/docs/PageEn';
import { pageMeta } from '@/meta';

export const metadata = pageMeta('en', 'docs');

export default function Page() {
  return <Docs />;
}
