import { existsSync, readFileSync } from 'node:fs';

/** The same settings the build used: the environment first, then .env.local */
export function settings() {
  const env = { ...process.env };
  if (existsSync('.env.local')) {
    for (const line of readFileSync('.env.local', 'utf8').split('\n')) {
      const m = /^([A-Z_]+)=(.*)$/.exec(line.trim());
      if (m) env[m[1]] ??= m[2];
    }
  }
  return env;
}
