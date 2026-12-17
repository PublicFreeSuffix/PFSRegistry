# Deploying PFSRegistry on Cloudflare Workers + D1

This branch (`cloudflare`) is engineered specifically for **Cloudflare Workers + Cloudflare D1** via [`@opennextjs/cloudflare`](https://opennext.js.org/cloudflare), enabling zero-cost hosting on Cloudflare's free tier (100,000 Workers requests/day, unlimited static bandwidth, and 5 GB D1 SQLite storage).

---

## Key Differences from `main` (Docker / VPS)

| Component | `main` (Docker / VPS) | `cloudflare` Branch |
| --- | --- | --- |
| Database | `better-sqlite3` (local file) | **Cloudflare D1** (`drizzle-orm/d1`, native SQLite) |
| Email Delivery | `nodemailer` (TCP SMTP) | **HTTP Mail Driver** (`resend`, `brevo`, or custom `https://` webhook) |
| SSRF Protection | `node:dns/promises` | **Cloudflare DoH** (`cloudflare-dns.com/dns-query`) + pure-JS IP guard |
| Runtime | Node.js standalone server | **Cloudflare Workers** (`nodejs_compat`) via OpenNext |

---

## 1. Prerequisites

- A Cloudflare account (Free plan is sufficient)
- Node.js `22+` and `pnpm`
- Wrangler CLI authenticated:

```bash
pnpm dlx wrangler login
```

---

## 2. Create the D1 Database & Apply Migrations

```bash
# 1. Create the D1 database
pnpm dlx wrangler d1 create pfs-registry-db
```

Copy the returned `database_id` into `wrangler.jsonc`:

```jsonc
"d1_databases": [
  {
    "binding": "DB",
    "database_name": "pfs-registry-db",
    "database_id": "YOUR_D1_DATABASE_ID",
    "migrations_dir": "drizzle"
  }
]
```

Also update `vars.NEXT_PUBLIC_APP_URL` in `wrangler.jsonc` to your production domain (e.g. `https://nic.example.org`).

Apply all Drizzle SQL migrations to your remote D1 database:

```bash
pnpm cf:migrate:remote
```

---

## 3. Configure Production Secrets

Generate strong random 32-byte hex secrets (`openssl rand -hex 32`) and upload them as Cloudflare Worker secrets:

```bash
pnpm dlx wrangler secret put APP_SECRET
pnpm dlx wrangler secret put SESSION_SECRET
pnpm dlx wrangler secret put CRON_SECRET
```

---

## 4. Build & Deploy to Cloudflare Workers

```bash
pnpm install
pnpm cf:deploy
```

Bind your custom domain in **Cloudflare Dashboard → Workers & Pages → `pfs-registry` → Settings → Domains & Routes**, then visit `https://your-domain.com` to complete the 6-step Setup Wizard.

### Local Development with Local D1

```bash
pnpm cf:migrate:local
pnpm dev
```

---

## 5. Configuring HTTP Transactional Email (Cloudflare Workers)

Because Cloudflare Workers cannot open raw TCP port 587/465 SMTP connections, this branch uses a native `fetch()` **HTTP Mail Driver**. In **Setup Wizard** or **Admin Console → Settings → Email Settings**:

| Field | Resend (3,000 free/mo) | Brevo (300 free/day) | Custom Webhook |
| --- | --- | --- | --- |
| **Provider / Host** | `resend` | `brevo` | `https://mail-relay.example.org/send` |
| **API Key / Password** | `re_...` | `xkeysib-...` | Bearer token |
| **From Email** | `noreply@yourdomain.com` | `noreply@yourdomain.com` | `noreply@yourdomain.com` |

Click **Send Test Email** to verify delivery immediately.

---

## 6. Recommended Free WAF Rules (Prevent Abuse & Bill Shock)

Requests blocked by Cloudflare WAF / Rate Limiting **never invoke your Worker and never consume D1 rows**:

1. **Rate Limiting Rule (Free tier includes 1 rule)**:
   - Match: `(http.request.uri.path contains "/api/domains/check") or (http.request.uri.path contains "/api/auth/")`
   - Threshold: `20 requests per 10 seconds` per IP
   - Action: `Block` for 60 seconds
2. **Custom WAF Rule — Block Common Scanners**:
   - Match: `http.request.uri.path contains ".php" or http.request.uri.path contains "wp-login" or http.request.uri.path contains ".env"`
   - Action: `Block`
3. **Bot Fight Mode**:
   - Enable under **Security → Bots → Bot Fight Mode**.

---

## 7. Automated Daily Expiry Reminders

Trigger `/api/cron/expiry-reminders` daily using a free GitHub Actions schedule or a separate Cloudflare Cron Worker:

```bash
curl -fsS -X POST \
  -H "Authorization: Bearer YOUR_CRON_SECRET" \
  https://nic.example.org/api/cron/expiry-reminders
```
