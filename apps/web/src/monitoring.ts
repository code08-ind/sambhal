// Error reports from the website and the dashboard (docs/04_SYSTEM_DESIGN.md section 7). The library is
// only fetched when there is somewhere to report to. No cookies, and no address: links here can hold an
// invite code or the key of a shared thing.
import { scrub } from '@sambhal/shared/sentry';
import type * as SentryBrowser from '@sentry/browser';

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
type Sentry = typeof SentryBrowser;
type ErrorEvent = SentryBrowser.ErrorEvent;
let started: Promise<Sentry> | null = null;

/** The page without its code or token: 's', 'hi/app' */
export const pageName = (path: string) =>
  /^\/((?:hi\/?)?(?:privacy|terms|support|delete-account|join|app|stop-emails|s|j)?)(?:\/|$)/.exec(
    path,
  )?.[1] || 'home';

/** What may leave the browser */
export function clean(event: ErrorEvent, path: string): ErrorEvent {
  const { user: _user, request: _request, extra: _extra, breadcrumbs: _crumbs, ...rest } = event;
  return {
    ...rest,
    message: rest.message && scrub(rest.message),
    tags: { ...rest.tags, page: pageName(path) },
    exception: rest.exception && {
      values: rest.exception.values?.map((v) => ({
        ...v,
        value: v.value && scrub(v.value),
        stacktrace: v.stacktrace && {
          ...v.stacktrace,
          // Scripts written into the page are named after its address
          frames: v.stacktrace.frames?.map((f) =>
            f.filename?.includes('/_next/') ? f : { ...f, filename: '[page]', abs_path: undefined },
          ),
        },
      })),
    },
  };
}

function start(): Promise<Sentry> | null {
  if (!dsn || typeof window === 'undefined') return null;
  started ??= import('@sentry/browser').then((Sentry) => {
    Sentry.init({
      dsn,
      environment: /staging|localhost/.test(window.location.hostname) ? 'staging' : 'production',
      dataCollection: {
        userInfo: false,
        cookies: false,
        httpHeaders: false,
        httpBodies: [],
        urlQueryParams: false,
      },
      beforeBreadcrumb: () => null,
      // Sessions would count visits: only errors are wanted here
      integrations: (all) => all.filter((i) => !['BrowserSession', 'HttpContext'].includes(i.name)),
      beforeSend: (event) => clean(event, window.location.pathname),
    });
    return Sentry;
  });
  return started;
}

export const startMonitoring = () => void start()?.catch(() => undefined);

export function report(e: unknown): void {
  void start()
    ?.then((Sentry) => Sentry.captureException(e))
    .catch(() => undefined);
}
