# PFSRegistry Deployment Guide

This guide covers deploying **PFSRegistry** to production using Docker Compose or bare-metal Node.js, configuring reverse proxies (Nginx / Cloudflare), automating SQLite WAL backups, and scheduling domain expiry reminder emails.

---

## 1. Environment Variables

Copy `env.example.txt` to `.env` and configure the required values before starting:

| Variable | Required | Description |
| --- | --- | --- |
| `APP_SECRET` | **Yes** | 32+ byte random secret (`openssl rand -hex 32`) used for AES-256-GCM encryption of stored API tokens, SMTP passwords, and OAuth secrets. |
| `SESSION_SECRET` | **Yes** | 32+ byte random secret used for signing verification cookies and session tokens. |
| `NEXT_PUBLIC_APP_URL` | **Yes** | Public HTTPS origin of your registry panel, with **no trailing slash** (e.g., `https://nic.example.org`). Used for OAuth callbacks, canonical SEO tags, sitemap, and LinkCards. |
| `DATABASE_URL` | No | Path to SQLite database file (default: `./data/pfs-registry.db`, Docker default: `/app/data/pfs-registry.db`). Migrations run automatically on boot. |
| `CRON_SECRET` | Recommended | Bearer token required to call `POST /api/cron/expiry-reminders` from external cron jobs. |
| `SUPPORT_EMAIL` | Optional | Fallback contact email (overridden by Admin Settings `brand.contactEmail` and primary admin account email). |
| `TRUSTED_PROXY_IPS` | Optional | Comma-separated trusted reverse proxy IPs when running behind custom proxies. |
| `BUILD_STANDALONE` | Docker | Set to `true` when building standalone Docker bundles. |

> **Important**: Never lose or rotate `APP_SECRET` without re-entering encrypted secrets in Admin Console → Settings, as stored API tokens and OAuth client secrets are encrypted with `APP_SECRET`.

---

## 2. Option A: Docker Compose (Recommended)

### Build and Start

```bash
git clone https://github.com/PublicFreeSuffix/PFSRegistry.git
cd PFSRegistry

cp env.example.txt .env
nano .env   # Set APP_SECRET, SESSION_SECRET, NEXT_PUBLIC_APP_URL, CRON_SECRET

docker compose up -d --build
```

### Verify Health

```bash
docker compose ps
curl -sS http://127.0.0.1:3000/api/health
```

Expected response:

```json
{
  "status": "ok",
  "db": "ok",
  "uptimeSec": 12,
  "timestamp": "2026-12-17T00:00:00.000Z"
}
```

### Updating Docker Deployment

```bash
git pull origin main
docker compose up -d --build
```

SQLite data persists safely in the named volume `pfs_registry_data` mounted at `/app/data`, and any new Drizzle migrations in `drizzle/` are applied automatically on startup.

---

## 3. Option B: Bare-Metal Node.js + systemd

### Prerequisites
- Node.js `22+` (LTS)
- `pnpm` (`corepack enable && corepack prepare pnpm@latest --activate`)
- Build tools for `better-sqlite3` (`build-essential python3` on Debian/Ubuntu)

### Install & Build

```bash
git clone https://github.com/PublicFreeSuffix/PFSRegistry.git /opt/pfs-registry
cd /opt/pfs-registry

cp env.example.txt .env
# Edit .env with production secrets and NEXT_PUBLIC_APP_URL

pnpm install
pnpm build
```

### systemd Unit (`/etc/systemd/system/pfs-registry.service`)

```ini
[Unit]
Description=PFSRegistry Domain Control Panel
After=network.target

[Service]
Type=simple
User=www-data
WorkingDirectory=/opt/pfs-registry
EnvironmentFile=/opt/pfs-registry/.env
Environment=NODE_ENV=production
Environment=PORT=3000
ExecStart=/usr/bin/env pnpm start
Restart=always
RestartSec=5
NoNewPrivileges=true

[Install]
WantedBy=multi-user.target
```

Enable and start:

```bash
sudo chown -R www-data:www-data /opt/pfs-registry
sudo systemctl daemon-reload
sudo systemctl enable --now pfs-registry
sudo systemctl status pfs-registry
```

---

## 4. Reverse Proxy & Real Client IP Setup

PFSRegistry automatically detects client IPs in the following priority order:
1. Cloudflare (`CF-Connecting-IP`)
2. Standard proxies (`X-Real-IP` / `X-Forwarded-For`)
3. Direct socket address

### Nginx Configuration

```nginx
server {
    listen 80;
    listen [::]:80;
    server_name nic.example.org;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name nic.example.org;

    ssl_certificate     /etc/letsencrypt/live/nic.example.org/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/nic.example.org/privkey.pem;

    client_max_body_size 2m;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_read_timeout 60s;
    }
}
```

### Cloudflare Proxy / Tunnel
- Enable **Full (strict)** SSL/TLS mode.
- Cloudflare automatically injects `CF-Connecting-IP`, which PFSRegistry uses natively for rate limiting and audit logs.
- No special caching rules are required; dynamic routes return appropriate cache headers.

---

## 5. Initial Setup Wizard & Upstream PFS Webhooks

1. Open `https://nic.example.org` in your browser; you will be redirected to `/setup`.
2. Complete the 6 steps:
   - **Step 1**: Create your Administrator account.
   - **Step 2**: Set Brand Name, Contact/Abuse Email, Copyright, and optional links (Homepage, Telegram, Forum — leave blank to hide).
   - **Step 3**: Connect your PFS BYOS API Base URL (e.g., `https://s.eus`) and `mbt_...` Bearer Token, then click **Test & Fetch Suffixes**.
   - **Step 4**: Choose which owned BYOS suffixes to publish and set per-user caps.
   - **Step 5**: Configure initial quota, invite policies, and optional SMTP settings (with live test email).
   - **Step 6**: Configure the Webhook URL (`https://nic.example.org/api/webhooks/pfs`) and signing secret (`whsec_...`) — you can register it automatically via One-Click Provisioning or paste an existing secret.
3. After launch, go to **Admin Console → Settings → OAuth 2.0 / OIDC Login Providers** to add SEUS, GitHub, Google, or custom OIDC login providers.

---

## 6. Scheduled Expiry Reminders (Cron)

PFSRegistry provides `/api/cron/expiry-reminders` to email users whose domains are approaching expiration. Trigger it once daily using host `cron`, systemd timers, or GitHub Actions:

```cron
# Run daily at 08:00 UTC
0 8 * * * curl -fsS -X POST -H "Authorization: Bearer YOUR_CRON_SECRET" https://nic.example.org/api/cron/expiry-reminders >/dev/null 2>&1
```

---

## 7. SQLite WAL Backup & Restore

Because SQLite runs in WAL mode, always use the SQLite online backup command (never raw `cp` while the app is writing):

### Automated Daily Backup (Bare-Metal)

```bash
sqlite3 /opt/pfs-registry/data/pfs-registry.db ".backup '/var/backups/pfs-registry-$(date +%F).db'"
```

### Automated Daily Backup (Docker)

```bash
docker run --rm \
  -v pfs_registry_data:/data:ro \
  -v /var/backups:/backups \
  alpine sh -c "apk add --no-cache sqlite && sqlite3 /data/pfs-registry.db \".backup '/backups/pfs-registry-\$(date +%F).db'\""
```

### Restore

1. Stop the service (`docker compose down` or `systemctl stop pfs-registry`).
2. Replace `pfs-registry.db` with your backup and remove any stale `pfs-registry.db-wal` / `pfs-registry.db-shm` files.
3. Start the service again.

---

## 8. Troubleshooting

| Symptom | Cause & Fix |
| --- | --- |
| OAuth callback fails with `oauth_failed` | Verify `NEXT_PUBLIC_APP_URL` matches your exact HTTPS origin and the callback URI registered in your OAuth provider is `<NEXT_PUBLIC_APP_URL>/api/auth/callback/<slug>`. |
| Google Analytics not firing | GA4 is strictly GDPR-gated. Accept Analytics cookies in the Cookie Banner (or click **Cookie Preferences** in the footer) to activate `gtag.js`. |
| `better-sqlite3` native module mismatch after Node upgrade | Run `pnpm rebuild better-sqlite3` and restart the server. |
| Healthcheck returns `503` | Ensure the `/app/data` (or `./data`) directory is writable by the runtime user (`node` in Docker, `www-data` on systemd). |
