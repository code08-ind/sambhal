// GET and POST /whatsapp-link (03_API_DESIGN.md section 10.4; FR-CAP-10). GET says whether this
// account is linked and how many forwarded bills it has used this month; POST makes a one-time code
// and the link that opens WhatsApp with it typed in. GET also gives the account's email forwarding
// address (FR-CAP-6), made with the database function forwarding_address. Unlinking is a delete on whatsapp_links (RLS).
import { logProblem, serve } from '../_shared/log.ts';
import { fail, json, newRequestId } from '../_shared/http.ts';
import { type InboundConfig, inboundConfig } from '../_shared/inbound.ts';
import { tooMany } from '../_shared/rate.ts';
import { PG_FORBIDDEN, userClient } from '../_shared/supabase.ts';
import { type WhatsAppConfig, whatsappConfig } from '../_shared/whatsapp.ts';

export async function handle(
  req: Request,
  config: WhatsAppConfig | null,
  email: InboundConfig | null = null,
): Promise<Response> {
  const requestId = newRequestId();
  if (req.method !== 'GET' && req.method !== 'POST') return fail('method_not_allowed', requestId);
  const supabase = userClient(req);
  if (!supabase) return fail('unauthenticated', requestId);
  if (req.method === 'POST' && !config) return fail('not_found', requestId);
  const over = req.method === 'POST' && (await tooMany(supabase, 'whatsapp-link', requestId));
  if (over) return over;

  const { data, error } = await supabase.rpc(
    req.method === 'GET' ? 'forwarding_status' : 'new_whatsapp_link_code',
  );
  if (error) {
    if (error.code === PG_FORBIDDEN || error.code === 'PGRST301') {
      return fail('unauthenticated', requestId);
    }
    logProblem(requestId, `whatsapp-link failed: ${error.code}`);
    return fail('internal', requestId);
  }
  if (req.method === 'GET') {
    const { email_local, ...rest } = data;
    return json(
      {
        available: config !== null,
        number: config?.number ?? null,
        ...rest,
        email: {
          available: email !== null,
          address: email && email_local ? `${email_local}@${email.domain}` : null,
        },
      },
      requestId,
    );
  }
  const text = encodeURIComponent(`LINK ${data.code}`);
  return json({ ...data, open_url: `https://wa.me/${config!.number}?text=${text}` }, requestId);
}

if (import.meta.main)
  serve('whatsapp-link', (req) => handle(req, whatsappConfig(), inboundConfig()));
