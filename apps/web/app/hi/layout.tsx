import type { ReactNode } from 'react';
import { Shell } from '@/components/Shell';
import '../globals.css';

export default function Layout({ children }: { children: ReactNode }) {
  return <Shell lang="hi">{children}</Shell>;
}
