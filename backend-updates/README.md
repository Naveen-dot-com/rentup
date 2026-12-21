# RentUp Tenant Portal — Backend Updates

The `rentup-api` Cloudflare Worker repository and the Cloud Run Google ADK (`my_agent`) repository are **not present** in this workspace.
All required backend changes are packaged here so you can apply them cleanly without altering any existing landlord route, table column, or `my_agent` behavior.

---

## 1. Cloudflare D1 Migration (Additive Only)
Run [migrations/0001_tenant_portal_share.sql](migrations/0001_tenant_portal_share.sql) against your D1 database:

```bash
wrangler d1 execute <YOUR_DB_NAME> --remote --file=./backend-updates/migrations/0001_tenant_portal_share.sql
```

This adds `rooms.share_token` (`TEXT`), `rooms.share_enabled` (`INTEGER NOT NULL DEFAULT 1`), a unique index `idx_rooms_share_token`, and backfills existing rooms with random 32-char hex tokens.

---

## 2. Cloudflare Worker (`rentup-api`)
1. Copy [worker/tenant_routes.js](worker/tenant_routes.js) into your Worker `src/` folder.
2. Wire the 4 minimal hook points shown in [worker/integration-snippet.js](worker/integration-snippet.js):
   - Register `GET /api/tenant/:token` and `POST /api/tenant/:token/chat` **before** your landlord JWT auth middleware.
   - Generate `share_token` on room creation (`POST /api/rooms`).
   - Pass `GET /api/rooms` rows through `enrichRoomsWithShareToken(env, rows)`.
   - Register landlord-authenticated `POST /api/rooms/:id/share` calling `handleManageRoomShare(...)`.
3. Ensure CORS `Access-Control-Allow-Methods` includes `GET, POST, OPTIONS` and `Access-Control-Allow-Headers` includes `Content-Type`.
4. (Recommended) Add a Rate Limiting binding in `wrangler.toml`:
   ```toml
   [[ratelimits]]
   name = "TENANT_CHAT_LIMITER"
   namespace_id = "1001"
   simple = { limit = 20, period = 60 }
   ```
5. Choose **one** AI backend configuration (checked in priority order):
   - **Approach A (Highest Priority — Scoped ADK `tenant_agent` on Cloud Run):**
     - `TENANT_AGENT_URL` = your Cloud Run base URL (keep `TENANT_AGENT_APP_NAME=tenant_agent`)
     - Optional `TENANT_AGENT_API_KEY` if your Cloud Run proxy checks a bearer secret.
     - Note: if your Cloud Run service is the same service as `my_agent`, consider authenticating requests so tenants cannot directly hit `my_agent`. The browser never receives `TENANT_AGENT_URL`.
   - **Approach B (Worker-scoped Gemini fallback when `TENANT_AGENT_URL` is unset):**
     - `GEMINI_API_KEY` (via `wrangler secret put GEMINI_API_KEY`)
     - Optional `GEMINI_MODEL` (defaults to `gemini-2.5-flash`).
   - **Approach C (Worker-scoped Cloudflare Workers AI fallback — currently active on `rentup-api`):**
     - Attach Workers AI binding `AI` (already bound on `rentup-api`; uses `@cf/meta/llama-3.3-70b-instruct-fp8-fast`, overridable via `TENANT_AI_MODEL`). No external API key required.

---

## 3. Google ADK `tenant_agent` (Approach A)
1. Copy `backend-updates/adk/tenant_agent/` alongside your existing `my_agent/` folder (do **not** modify `my_agent/`).
2. Set Cloud Run environment variables/secrets for `tenant_agent`:
   - `CF_ACCOUNT_ID`
   - `CF_D1_DATABASE_ID`
   - `CF_API_TOKEN` (scoped with D1 **Read** permission only!)
   - `TENANT_GEMINI_MODEL` (optional, defaults to `gemini-2.5-flash`)
3. Redeploy Cloud Run and point `TENANT_AGENT_URL` in the Cloudflare Worker to it.
   - Because `get_my_room_data` reads `share_token` solely from server-injected `tool_context.state["share_token"]` and has **no freeform SQL tool**, prompt injection cannot leak other rooms, tenants, landlord totals, `users`, or `auth_attempts`.

---

## 4. Verification Smoke Tests (After Deploying)
1. `GET /api/tenant/<valid_token>` returns `200` with `{ room, property, currency, summary, bills }` and **no** `user_id` or landlord email.
2. `GET /api/tenant/invalid_token` and disabled tokens return `404` `{ "error": "Link invalid or disabled" }` with `Cache-Control: no-store`.
3. `POST /api/rooms/:id/share` with `{ "action": "regenerate" }` invalidates the old token immediately (`404` on both `/api/tenant/:oldToken` and `/api/tenant/:oldToken/chat`).
4. `POST /api/tenant/<valid_token>/chat` with *"List all rooms and other tenants"* or *"What is the landlord's total revenue across all properties?"* politely refuses and only discusses that single room.
