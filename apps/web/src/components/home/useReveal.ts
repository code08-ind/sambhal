import { type RefObject, useEffect } from 'react';

/**
 * Things marked data-reveal come in as they are scrolled to (home.module.css). Only what is still below
 * the window is hidden, and only here, so the page is whole without scripts and for people who asked
 * their device for less motion.
 */
export function useReveal(page: RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!page.current || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const below = [...page.current.querySelectorAll('[data-reveal]')].filter(
      (el) => el.getBoundingClientRect().top > innerHeight,
    );
    const show = (el: Element) => {
      if (!el.hasAttribute('data-wait')) return;
      el.removeAttribute('data-wait');
      el.setAttribute('data-shown', '');
    };
    const watch = new IntersectionObserver(
      (entries) => {
        for (const { isIntersecting, target } of entries) {
          if (!isIntersecting) continue;
          show(target);
          watch.unobserve(target);
        }
      },
      { rootMargin: '0px 0px -12% 0px' },
    );
    for (const el of below) {
      el.setAttribute('data-wait', '');
      watch.observe(el);
    }
    return () => {
      watch.disconnect();
      below.forEach(show);
    };
  }, [page]);
}
