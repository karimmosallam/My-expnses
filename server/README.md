# Masarefy notifications server

A small Cloudflare Worker that sends the app's push notifications.
It is deployed by `.github/workflows/deploy-push.yml` with the repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.

- It makes its own push (VAPID) keys on first use and keeps them in its own storage. No key is in this repository.
- The phone sends it only the notification times, the next card due date, how many fixed payments fall on which dates, and the last day something was logged. No amounts, names or account digits.
- Tests: `node test/server-test.mjs src`
- Fresh start (new keys, no owner): change `STORE_NAME` in `wrangler.jsonc` and push.
