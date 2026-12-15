import { type Href, router } from 'expo-router';

/** Goes to `href` with nothing left behind it, so Back can't return to sign-in or onboarding */
export function resetTo(href: Href): void {
  if (router.canDismiss()) router.dismissAll();
  router.replace(href);
}

/** The on-screen Back: Home when there is nothing behind (opened from a link, or reloaded) */
export function goBack(): void {
  if (router.canGoBack()) router.back();
  else router.replace('/home');
}
