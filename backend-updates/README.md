# RentUp Security Hardening — Cloudflare & Cloud Run Deployment Guide

These files implement full end-to-end authentication, multi-user isolation, parameterized D1 queries, off-topic AI guardrails, and API rate limiting without breaking any existing user accounts or passwords.

> [!IMPORTANT]
> **Safe Zero-Downtime Rollout Order:**
> 1. **Cloudflare Worker (`rentup-api`) FIRST** — keep Cloud Run `my_agent` accessible for existing `main` while deploying `POST /api/assistant/chat` + secrets.
> 2. **Merge & test frontend branch (`security/hardening`)** — now frontend Admin AI calls `POST /api/assistant/chat` with JWT instead of hitting Cloud Run directly.
> 3. **Cloud Run (`my_agent`) LAST** — deploy [adk/my_agent/agent.py](adk/my_agent/agent.py) + set `RENTUP_PROXY_SECRET` (and optionally `--no-allow-unauthenticated`). Once active, direct unauthenticated calls to Cloud Run are completely blocked!

---

## 1. Cloudflare Worker (`rentup-api`) Updates
Replace your Worker's files with:
- [worker/index.js](worker/index.js)
- [worker/tenant_routes.js](worker/tenant_routes.js)

Add these **Secrets** in Cloudflare Workers → `rentup-api` → **Settings → Variables and Secrets** (keep existing `DB`, `JWT_SECRET`, `AI`):
- `ADMIN_AGENT_URL` (Text / Secret): `https://my-agent-service-544462328880.us-central1.run.app`
- `ADMIN_AGENT_SECRET` (Secret): Generate a random 64-char hex string (`openssl rand -hex 32`) — **must match `RENTUP_PROXY_SECRET` in Cloud Run**
- `ADMIN_AGENT_APP_NAME` (optional, defaults to `my_agent`)
- `ALLOW_REGISTRATION` (optional, set `"false"` if you want to close new signups; defaults to open)
- `ADMIN_AGENT_SA_JSON` (optional Secret): GCP Service Account JSON (with role `roles/run.invoker`) if you also lock Cloud Run ingress with `--no-allow-unauthenticated`

---

## 2. Google Cloud Run (`my-agent-service`) Updates
1. Replace `my_agent/agent.py` with [adk/my_agent/agent.py](adk/my_agent/agent.py) (and keep `requirements.txt` updated with `google-adk` and `requests`).
   - Optionally replace/deploy `tenant_agent` from [adk/tenant_agent/agent.py](adk/tenant_agent/agent.py) if using Cloud Run for tenant chat instead of Workers AI.
2. Set these Cloud Run environment variables/secrets on `my-agent-service` (`us-central1`, project `muadib-518208`):
   - `CF_ACCOUNT_ID`: `7a090068864e150a67a1ffbe799faa56`
   - `CF_DATABASE_ID`: `86ec455a-bada-44e4-a34e-9408bd8bf6e4`
   - `CF_API_TOKEN`: your Cloudflare API token (**D1 Read permission only**)
   - `RENTUP_PROXY_SECRET`: **exact same** 64-char hex value as `ADMIN_AGENT_SECRET` in Cloudflare Worker
   - `GUARD_MODEL` (optional, defaults to `gemini-2.5-flash-lite`)
3. **(Recommended Extra Edge Lock):** After switching the frontend to `security/hardening` (Step 2 in the order above), you can also disable public unauthenticated Cloud Run access:
   ```bash
   gcloud run services remove-iam-policy-binding my-agent-service \
     --region=us-central1 --project=muadib-518208 \
     --member="allUsers" --role="roles/run.invoker"
   ```
   (Only do this if you also added a Service Account with `roles/run.invoker` and pasted its JSON into `ADMIN_AGENT_SA_JSON` on Cloudflare Worker!)
