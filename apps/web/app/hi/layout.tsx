import type { ReactNode } from 'react';
import { Html } from '@/components/Shell';
import '../globals.css';

export default function Layout({ children }: { children: ReactNode }) {
  return <Html lang="hi">{children}</Html>;
}
