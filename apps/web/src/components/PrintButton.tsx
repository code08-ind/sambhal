'use client';
import { Download } from 'lucide-react';

/** The browser's own print window, which saves a PDF and gets Hindi right */
export function PrintButton({ label }: { label: string }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="flex min-h-12 items-center gap-2 rounded-pill bg-primary px-6 text-label font-semibold text-on-primary print:hidden"
    >
      <Download size={18} aria-hidden />
      {label}
    </button>
  );
}
