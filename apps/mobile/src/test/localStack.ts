// Addresses and keys of the local Supabase stack, for integration tests (from `supabase status`).
import { execFileSync } from 'node:child_process';
import path from 'node:path';

export function localStack() {
  const repoRoot = path.join(__dirname, '../../../..');
  const env = Object.fromEntries(
    execFileSync('pnpm', ['exec', 'supabase', 'status', '-o', 'env'], {
      cwd: repoRoot,
      encoding: 'utf8',
    })
      .split('\n')
      .map((l) => l.match(/^([A-Z_]+)="?(.*?)"?$/))
      .filter((m): m is RegExpMatchArray => m !== null)
      .map((m) => [m[1], m[2]]),
  ) as Record<string, string>;
  return {
    url: env.API_URL!,
    anonKey: env.ANON_KEY!,
    serviceKey: env.SERVICE_ROLE_KEY!,
    mailpitUrl: env.MAILPIT_URL!,
  };
}
