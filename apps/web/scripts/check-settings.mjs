// Stops a publish that would show a made-up contact address or a form that can't work
import { settings } from './env.mjs';

const env = settings();
const missing = [
  'NEXT_PUBLIC_SITE_URL',
  'NEXT_PUBLIC_CONTACT_EMAIL',
  'NEXT_PUBLIC_SELLER_NAME',
  'NEXT_PUBLIC_SELLER_ADDRESS',
  'NEXT_PUBLIC_SELLER_PHONE',
  'NEXT_PUBLIC_GRIEVANCE_OFFICER',
  'NEXT_PUBLIC_SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_KEY',
].filter((k) => !env[k] || /127\.0\.0\.1|localhost|example\.com/.test(env[k]));
if (missing.length) {
  console.error(`Set these to their real values before publishing: ${missing.join(', ')}`);
  process.exit(1);
}
