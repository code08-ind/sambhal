import type { ReactNode } from 'react';
import { SiteFrame } from '@/components/Shell';

export default function Layout({ children }: { children: ReactNode }) {
  return <SiteFrame lang="hi">{children}</SiteFrame>;
}
