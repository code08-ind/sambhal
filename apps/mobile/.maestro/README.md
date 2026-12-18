# Phone tests (Maestro)

Run on a real Android phone or an emulator, against the local backend. Not run yet: the Mac this was
written on has no emulator. Expect to adjust a step or two the first time.

1. `pnpm db:start`, `pnpm functions:serve`, and a development build on the phone with
   `EXPO_PUBLIC_SUPABASE_URL` set to this computer's address on the Wi-Fi.
2. Install Maestro (docs.maestro.dev), then from `apps/mobile`:

```sh
maestro test -e MAILPIT=http://127.0.0.1:56324 .maestro/family-invite.yaml
```

`MAILPIT` is where the local stack shows the sign-in emails. Each run makes new accounts.
