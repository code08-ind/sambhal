'use client';
import { Moon, Sun } from 'lucide-react';
import type { Lang } from '@/site';
import { text } from '@/text';

function change() {
  const page = document.documentElement;
  // Until somebody chooses, the page follows the computer or phone
  const now =
    page.dataset.theme ??
    (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  const next = now === 'dark' ? 'light' : 'dark';
  const turn = () => {
    page.dataset.theme = next;
  };
  // Older browsers, and people who asked their device for less motion: at once
  if (
    typeof document.startViewTransition !== 'function' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
    turn();
  else
    document.startViewTransition(turn).ready.then(open, () => {
      // Pressed again before it was done, or the page is hidden: the theme has changed all the same
    });
  try {
    localStorage.setItem('theme', next);
  } catch {
    // storage is blocked: it lasts until the page closes
  }
}

/** The new theme opens in a circle from the corner, over the old one (globals.css) */
function open() {
  const far = Math.hypot(window.innerWidth, window.innerHeight);
  document.documentElement.animate(
    { clipPath: ['circle(0px at 0px 0px)', `circle(${far}px at 0px 0px)`] },
    { duration: 600, easing: 'ease-in-out', pseudoElement: '::view-transition-new(root)' },
  );
}

/** Light or dark. The picture is the one it changes to, picked by CSS: the built page can't know. */
export function ThemeSwitch({ lang }: { lang: Lang }) {
  const t = text[lang].theme;
  return (
    <button
      type="button"
      onClick={change}
      title={t}
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill border border-line bg-surface text-ink-600 hover:text-ink-900"
    >
      <Moon size={20} aria-hidden className="dark:hidden" />
      <Sun size={20} aria-hidden className="hidden dark:block" />
      <span className="sr-only">{t}</span>
    </button>
  );
}
