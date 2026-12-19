import { DeleteAccount } from '@/components/DeleteAccount';
import { pageMeta } from '@/meta';

export const metadata = pageMeta('en', 'delete-account');

export default function Page() {
  return <DeleteAccount lang="en" />;
}
