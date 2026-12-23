#!/usr/bin/env bash
# Asks for Razorpay's test keys, checks them with Razorpay, and saves them as secrets of the staging project
# with a new webhook password, which is then on the clipboard to paste into Razorpay. Shows no secret.
# Run it in a Terminal window: bash scripts/razorpay-setup.sh
set -euo pipefail
cd "$(dirname "$0")/.."
PROJECT=hgnvcimljbksephjuckr
umask 077

read -rp "Key ID (starts with rzp_test_): " id
[[ $id =~ ^rzp_test_[A-Za-z0-9]+$ ]] || { echo "That isn't a test Key ID. Nothing was saved."; exit 1; }
read -rsp "Key Secret (stays hidden while you paste): " secret; echo
[[ $secret =~ ^[A-Za-z0-9]+$ ]] || { echo "That doesn't look like a Key Secret. Nothing was saved."; exit 1; }
read -rp "Email you log in to Sambhal with: " email
[[ $email =~ ^[^[:space:],@]+@[^[:space:],@]+\.[^[:space:],@]+$ ]] || { echo "That isn't an email address. Nothing was saved."; exit 1; }

# Read from a pipe, so the secret isn't in the list of running programs
ask() { printf 'user = "%s:%s"\n' "$id" "$secret" | curl -s -m 20 -o /dev/null -w '%{http_code}' -K - "https://api.razorpay.com/v1/$1"; }
code=$(ask 'payments?count=1' || true)
[[ $code == 200 ]] || { echo "Razorpay didn't accept these keys (answer $code). Nothing was saved."; exit 1; }
echo "Razorpay accepts the keys."
plans=$(ask 'plans?count=1' || true)
if [[ $plans == 200 ]]; then echo "Subscriptions are on."
else echo "Subscriptions seem to be off (answer $plans). Ask Razorpay support to turn them on."; fi

hook=$(openssl rand -hex 32)
file=$(mktemp)
trap 'rm -f "$file"' EXIT
printf 'RAZORPAY_KEY_ID=%s\nRAZORPAY_KEY_SECRET=%s\nRAZORPAY_WEBHOOK_SECRET=%s\nRAZORPAY_TEST_EMAILS=%s\n' \
  "$id" "$secret" "$hook" "$email" >"$file"
if ! pnpm exec supabase secrets set --env-file "$file" --remote="$PROJECT" --yes </dev/null >/dev/null 2>&1; then
  echo "Supabase didn't take them. Nothing was saved."; exit 1
fi
printf %s "$hook" | pbcopy
cat <<END

Saved in Supabase. The webhook password is on your clipboard.
Last step, in Razorpay (Test Mode): Account & Settings > Webhooks > Add New Webhook
  URL:     https://$PROJECT.supabase.co/functions/v1/webhook-razorpay
  Secret:  paste (Cmd+V)
  Events:  everything that starts with subscription.
  Code, if it asks: 754081
END
