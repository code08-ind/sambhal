'use client';
import { Crash } from '@/components/Crash';

export default function ErrorPage(props: { error: Error; reset: () => void }) {
  return <Crash lang="hi" {...props} />;
}
