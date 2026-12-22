// What the functions write down (docs/04_SYSTEM_DESIGN.md section 7): one JSON line for each call and one
// for each problem, so Supabase's logs can be searched by function, status or request id. Problems also
// go to Sentry once SENTRY_DSN is set. Never pass document content, names, phone numbers or emails.
import { fail, newRequestId } from './http.ts';
import { scrub, sendProblem } from './sentry.ts';

declare const EdgeRuntime: { waitUntil(work: Promise<unknown>): void } | undefined;

let where = 'functions';

/** Work after the answer, so nobody waits for it */
function later(work: Promise<unknown>): void {
  if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(work);
}

/** Something went wrong that somebody should look at. `requestId` is '' where there is none. */
export function logProblem(requestId: string, what: string): void {
  const said = scrub(what);
  console.error(
    JSON.stringify({ level: 'error', fn: where, request_id: requestId || undefined, what: said }),
  );
  const dsn = Deno.env.get('SENTRY_DSN');
  if (!dsn) return;
  later(
    sendProblem(dsn, {
      where,
      what: said,
      requestId: requestId || undefined,
      environment: Deno.env.get('SENTRY_ENVIRONMENT') || undefined,
    }),
  );
}

/** Times and logs each call, and turns a crash into the usual error answer */
export const watched =
  (name: string, handler: (req: Request) => Response | Promise<Response>) =>
  async (req: Request): Promise<Response> => {
    where = name;
    const start = performance.now();
    let res: Response;
    try {
      res = await handler(req);
    } catch (e) {
      const requestId = newRequestId();
      logProblem(
        requestId,
        `crashed: ${e instanceof Error ? `${e.name}: ${e.message}` : 'unknown'}`,
      );
      res = fail('internal', requestId);
      // The website's pages can only read an answer that allows them to
      res.headers.set('Access-Control-Allow-Origin', '*');
    }
    // No address: its query can hold a token
    console.log(
      JSON.stringify({
        level: 'info',
        fn: name,
        request_id: res.headers.get('X-Request-Id') ?? undefined,
        method: req.method,
        status: res.status,
        ms: Math.round(performance.now() - start),
      }),
    );
    return res;
  };

/** Starts a function. Use instead of Deno.serve. */
export function serve(name: string, handler: (req: Request) => Response | Promise<Response>): void {
  Deno.serve(watched(name, handler));
}
