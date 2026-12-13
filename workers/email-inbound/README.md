# Email inbound worker

Cloudflare Email Worker that receives bills forwarded to the user's Sambhal address, parses them with `postal-mime`, stores the raw email and attachments in R2 and calls the `webhook-inbound` function (docs/05_TECH_STACK.md section 5, docs/03_API_DESIGN.md).

Built in Phase 3 (closed beta), once the domain's DNS is on Cloudflare. Nothing here yet.
