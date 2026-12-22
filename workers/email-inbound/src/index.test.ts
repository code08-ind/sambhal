import PostalMime from 'postal-mime';
import { describe, expect, it, vi } from 'vitest';
import { type Env, receive, serveFile, watched } from './index';
import { billFiles, billText, billTitle, senderIsReal } from './read';
import { sign, signed } from './sign';

const REAL = 'mx.cloudflare.net; spf=pass; dkim=pass header.d=gmail.com; dmarc=pass';
const big = (n: number) => Buffer.alloc(n, 1).toString('base64');

interface Part {
  type: string;
  body: string;
  name?: string;
  inline?: boolean;
}
function mime({
  auth = [REAL] as string[],
  from = 'Amit <amit@gmail.com>',
  subject = 'Fwd: Your Croma order',
  parts = [{ type: 'text/plain', body: 'Order total Rs 32,990 on 28 Nov 2026' }] as Part[],
} = {}) {
  const b = 'XX';
  return [
    ...auth.map((a) => `Authentication-Results: ${a}`),
    `From: ${from}`,
    'To: amit.k7x2q9@bills.example.com',
    `Subject: ${subject}`,
    'Message-ID: <1@mail.gmail.com>',
    'MIME-Version: 1.0',
    `Content-Type: multipart/mixed; boundary="${b}"`,
    '',
    ...parts.flatMap((p) => [
      `--${b}`,
      `Content-Type: ${p.type}`,
      ...(p.name || p.inline
        ? [
            `Content-Disposition: ${p.inline ? 'inline' : 'attachment'}; filename="${p.name ?? 'x'}"`,
            'Content-Transfer-Encoding: base64',
          ]
        : []),
      '',
      p.body,
    ]),
    `--${b}--`,
    '',
  ].join('\r\n');
}
const pdf: Part = { type: 'application/pdf', name: 'invoice.pdf', body: big(2000) };

describe('who sent it', () => {
  const real = async (auth: string[], envelope = 'amit@gmail.com') =>
    senderIsReal(await PostalMime.parse(mime({ auth })), envelope);
  it('believes only the first result, and only from Cloudflare', async () => {
    expect(await real([REAL])).toBe(true);
    expect(await real(['mx.cloudflare.net; spf=pass; dkim=pass; dmarc=fail', REAL])).toBe(false);
    expect(await real(['mail.evil.example; dmarc=pass'])).toBe(false);
    expect(await real(['mx.cloudflare.net.evil.example; dmarc=pass'])).toBe(false);
    expect(await real(['mx.cloudflare.net; dmarc=fail (x; dmarc=pass)'])).toBe(false);
    expect(await real([])).toBe(false);
  });
  it('without DMARC, needs SPF for the same domain', async () => {
    const none = 'mx.cloudflare.net; spf=pass; dkim=none; dmarc=none';
    expect(await real([none])).toBe(true);
    expect(await real([none], 'x@evil.example')).toBe(false);
    expect(await real(['mx.cloudflare.net; spf=fail; dmarc=none'])).toBe(false);
  });
});

describe('what is in it', () => {
  const read = (parts: Part[]) => PostalMime.parse(mime({ parts }));
  it('keeps PDFs and photos, not logos', async () => {
    const logo = { type: 'image/png', name: 'logo.png', body: big(3000) };
    const banner = { type: 'image/png', name: 'banner.png', body: big(80_000), inline: true };
    const photo = { type: 'image/jpeg', name: 'bill.jpg', body: big(80_000), inline: true };
    const odd = { type: 'application/octet-stream', name: 'Bill.PDF', body: big(2000) };
    const names = async (parts: Part[]) => billFiles(await read(parts)).map((f) => f.name);
    expect(await names([pdf, logo, banner])).toEqual(['invoice.pdf']);
    expect(await names([photo, logo])).toEqual(['bill.jpg']);
    expect(billFiles(await read([odd]))[0]).toMatchObject({ mime: 'application/pdf', ext: 'pdf' });
    expect(await names(Array.from({ length: 8 }, () => pdf))).toHaveLength(5);
  });
  it('reads the text of a web-page email', async () => {
    const html =
      '<style>p{color:red}</style><table><tr><td>Thank you for shopping at Croma</td></tr><tr><td>Total &#8377;32,990</td></tr></table>';
    const text = billText(await read([{ type: 'text/html', body: html }]), false);
    expect(text).toContain('Croma');
    expect(text).toContain('32,990');
    expect(text).not.toContain('color');
    expect(billText(await read([{ type: 'text/plain', body: 'hi' }]), false)).toBeNull();
  });
  it('tidies the subject', () => {
    expect(billTitle('Fwd: FW: Re: Your order')).toBe('Your order');
    expect(billTitle('Refund for order 7')).toBe('Refund for order 7');
    expect(billTitle(undefined)).toBeNull();
  });
});

function setUp(raw: string, answer: () => Response | Promise<Response>) {
  const stored = new Map<string, unknown>();
  const env = {
    WEBHOOK_URL: 'https://api.example.com/webhook-inbound',
    INBOUND_SECRET: 'shh',
    FILES: {
      put: async (k: string, v: unknown) => void stored.set(k, v),
      delete: async (keys: string[]) => keys.forEach((k) => stored.delete(k)),
      get: async (k: string) =>
        stored.has(k) ? { body: 'file', httpMetadata: { contentType: 'application/pdf' } } : null,
    },
  } as unknown as Env;
  const setReject = vi.fn();
  const message = {
    from: 'amit@gmail.com',
    to: 'amit.k7x2q9@bills.example.com',
    raw: new Response(raw).body,
    setReject,
  } as unknown as ForwardableEmailMessage;
  const fetcher = vi.fn(async () => answer());
  return {
    stored,
    env,
    setReject,
    fetcher,
    run: () => receive(message, env, fetcher as unknown as typeof fetch),
  };
}
const says = (outcome: string) => () => Response.json({ outcome });

describe('receiving', () => {
  it('keeps the file and tells the webhook, signed', async () => {
    const t = setUp(mime({ parts: [pdf] }), says('saved'));
    await t.run();
    const [, init] = t.fetcher.mock.calls[0] as unknown as [string, RequestInit & { body: string }];
    const sent = JSON.parse(init.body);
    expect(sent).toMatchObject({
      to: 'amit.k7x2q9@bills.example.com',
      from: 'amit@gmail.com',
      message_id: '<1@mail.gmail.com>',
      title: 'Your Croma order',
      files: [{ file_name: 'invoice.pdf', mime_type: 'application/pdf' }],
    });
    expect([...t.stored.keys()]).toEqual([sent.files[0].file_key]);
    expect(await signed(new Headers(init.headers), 'shh', init.body)).toBe(true);
    expect(t.setReject).not.toHaveBeenCalled();
  });
  it('drops the file and says why when the bill is not taken', async () => {
    const t = setUp(mime({ parts: [pdf] }), says('quota'));
    await t.run();
    expect(t.stored.size).toBe(0);
    expect(t.setReject).toHaveBeenCalledWith(expect.stringContaining('used up'));
  });
  it('quietly ignores a repeat', async () => {
    const t = setUp(mime({ parts: [pdf] }), says('repeat'));
    await t.run();
    expect(t.stored.size).toBe(0);
    expect(t.setReject).not.toHaveBeenCalled();
  });
  it('fails, so it is sent again, when the webhook is down', async () => {
    const t = setUp(mime({ parts: [pdf] }), () => new Response(null, { status: 500 }));
    await expect(t.run()).rejects.toThrow('500');
    expect(t.stored.size).toBe(1); // it may have been saved before the answer was lost
  });
  it('asks nobody about a forged or empty email', async () => {
    const forged = setUp(mime({ auth: ['mx.cloudflare.net; dmarc=fail'] }), says('saved'));
    await forged.run();
    const empty = setUp(mime({ parts: [{ type: 'text/plain', body: 'hi' }] }), says('saved'));
    await empty.run();
    for (const t of [forged, empty]) {
      expect(t.fetcher).not.toHaveBeenCalled();
      expect(t.setReject).toHaveBeenCalledOnce();
    }
  });
});

describe('files', () => {
  it('signs as the functions do', async () => {
    // supabase/functions/tests/inbound_test.ts checks this value too
    expect(await sign('shh', '1800000000', 'hello')).toBe(
      'b3b692e62b685de976ded0f87fee92357e05eb0a299483ab975a314c62892c2c',
    );
  });
  it('are given only to a signed request', async () => {
    const t = setUp(mime({ parts: [pdf] }), says('saved'));
    await t.run();
    const path = `/files/${[...t.stored.keys()][0]}`;
    const ask = async (p: string, secret: string) => {
      const ts = String(Math.floor(Date.now() / 1000));
      const headers = {
        'X-Sambhal-Timestamp': ts,
        'X-Sambhal-Signature': await sign(secret, ts, `GET ${p}`),
      };
      return (await serveFile(new Request(`https://w.example${p}`, { headers }), t.env)).status;
    };
    expect(await ask(path, 'shh')).toBe(200);
    expect(await ask(path, 'guess')).toBe(401);
    expect(await ask(path.replace('/0.pdf', '/1.pdf'), 'shh')).toBe(404);
    expect(await ask('/files/../other', 'shh')).toBe(404);
  });
});

describe('failures', () => {
  it('are reported without addresses, and still fail', async () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const fetcher = vi.fn(async () => new Response('{}'));
    const work: Promise<unknown>[] = [];
    const env = { SENTRY_DSN: 'https://abc@o1.ingest.de.sentry.io/42' } as Env;
    const ctx = { waitUntil: (w: Promise<unknown>) => void work.push(w) };
    await expect(
      watched(env, ctx, 'email', () => Promise.reject(new Error('no amit@gmail.com')), fetcher),
    ).rejects.toThrow('no amit@gmail.com');
    await Promise.all(work);
    const sent = String((fetcher.mock.calls as unknown as [string, RequestInit][])[0]![1].body);
    for (const text of [sent, String(said.mock.calls[0]![0])]) {
      expect(text).toContain('[email]');
      expect(text).not.toContain('amit');
    }
    said.mockRestore();
  });
});
