import { defineConfig } from 'drizzle-kit';

// `pnpm db:generate` writes a migration to ./drizzle after a change to src/db/schema.ts.
export default defineConfig({
  dialect: 'sqlite',
  driver: 'expo',
  schema: './src/db/schema.ts',
  out: './drizzle',
});
