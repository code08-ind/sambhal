import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import en from '@sambhal/shared/i18n/en.json';
import './globals.css';

export const metadata: Metadata = {
  title: en.app.name,
  description: en.app.tagline,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-canvas text-ink-900 antialiased">{children}</body>
    </html>
  );
}
