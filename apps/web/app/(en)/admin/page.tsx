import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Admin } from '@/admin/Admin';

// Not in the sitemap or the menus. The page itself holds nothing: the database decides who sees what.
export const metadata: Metadata = {
  title: 'Admin · Sambhal',
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <Suspense>
      <Admin />
    </Suspense>
  );
}
