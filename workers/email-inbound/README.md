# Email inbound worker

Cloudflare Email Worker for bills forwarded by email (FR-CAP-6; docs/03_API_DESIGN.md section 10.2).
For each email to the forwarding domain it checks that the sender is real, keeps the PDFs and photos
in R2, and calls the `webhook-inbound` function, which decides whose bill it is. If the bill isn't
taken, the files are deleted and the sender's mail server is told why. It also gives a kept file back
to the `forwarded-file` function.

## Setting up

The forwarding domain is `roznio.com` itself: Cloudflare has a catch-all address only for the main domain,
[not for a subdomain](https://developers.cloudflare.com/email-service/configuration/subdomains/). Addresses
such as `privacy@roznio.com` get their own rule, which goes before the catch-all. Another app that wants to
receive email needs its own rules, or this worker has to share the catch-all with it.

1. Make a private R2 bucket `sambhal-inbound`, with a lifecycle rule that deletes objects after 90 days.
2. Put the `webhook-inbound` address in `wrangler.jsonc` (`WEBHOOK_URL`).
3. `pnpm dlx wrangler secret put INBOUND_SECRET` (long and random), then `pnpm dlx wrangler deploy`.
4. Email Routing: turn it on for the forwarding domain and send the catch-all address to this worker.
5. `supabase secrets set INBOUND_DOMAIN=roznio.com INBOUND_SECRET=... INBOUND_FILES_URL=...` (the same secret;
   the worker's own address), and deploy the functions. The app then shows email forwarding.
6. Forward a real bill from Gmail and from Outlook.
7. Set the repository variable `INBOUND_DEPLOY` to `on`. From then on `email-worker-deploy.yml` deploys the
   worker with every release tag, with the address from the variable `SUPABASE_URL`; the secrets stay.
