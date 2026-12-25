#!/usr/bin/env bash
# Type-checks the Edge Functions and runs their tests against the local stack.
# Needs `pnpm db:start` and `pnpm functions:serve` running.
set -euo pipefail
cd "$(dirname "$0")/.."

eval "$(pnpm exec supabase status -o env 2>/dev/null | grep -E '^(ANON_KEY|API_URL|SERVICE_ROLE_KEY)=')"
export SUPABASE_URL="$API_URL" SUPABASE_ANON_KEY="$ANON_KEY" SUPABASE_SERVICE_ROLE_KEY="$SERVICE_ROLE_KEY"

cd supabase/functions
deno check */index.ts tests/*.ts
deno test --allow-net --allow-env --allow-read=../../packages/shared/i18n,../../packages/shared/src/plans.ts,../../packages/shared/src/ticket.ts,../../packages/shared/src/review.ts tests/
