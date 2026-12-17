# PFSRegistry

> **Free Domain Name For Everyone** — An open-source, self-hostable public domain registration and management control panel powered by the **Public Free Suffix (PFS) BYOS API**.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Next.js 16](https://img.shields.io/badge/Next.js-16-black)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6)](https://www.typescriptlang.org)
[![SQLite + Drizzle](https://img.shields.io/badge/Database-SQLite%20(Drizzle%20ORM)-003B57)](https://orm.drizzle.team)

**PFSRegistry** lets registry operators, communities, and suffix owners run their own branded, production-grade free domain registrar portal on top of [SEUS / PFS BYOS](https://s.eus). Users can search available domains, register for 1–3 years with full custom Nameserver (NS) delegation, manage WHOIS holder profiles, renew for free when `< 12 months` remain, and earn extra registration quota through referrals or verified anti-abuse reporting.

---

## Features

### Domain Registration & DNS Management
- **Instant Availability Search**: Auto-focused homepage domain checker with live total registered domains counter and instant transition into registration.
- **4-Step Guided Registration Wizard**: Domain & term (1–3 years) → WHOIS holder creation or saved profile reuse (with rollback protection) → Preset or Custom Authoritative Nameservers (Cloudflare, Route 53, DNSPod, Hurricane Electric, self-hosted DNS) → Review & Provision.
- **Free Renewals**: One-click `+12 Months` renewal automatically unlocked when less than 12 months remain.
- **WHOIS Holder Management**: Update registrant contact details anytime with upstream PFS sync and one-click WHOIS email verification resend.
- **Real-Time Upstream Sync & Webhooks**: HMAC-SHA256 verified webhook receiver (`/api/webhooks/pfs`) plus manual & bulk upstream sync so domain status changes stay consistent.

### Authentication & Anti-Abuse
- **Standard OAuth 2.0 / OIDC Login**:
  - Built-in presets for **SEUS (`https://s.eus`)**, **GitHub**, and **Google**.
  - **Custom OIDC / OAuth 2.0 Providers**: Enter any Provider URL and click **Auto-Discover** (`/.well-known/openid-configuration`, SSRF-protected) with automatic **PKCE (`S256`)**, custom scopes, and **Logo Upload** (PNG / JPEG / WebP / GIF / sanitized SVG).
- **Optional GitHub Developer Verification Gate**: Require non-admin users to verify a GitHub account with configurable minimum account age and strict **1:1 binding** (enforced across both sign-in and API guards).
- **Invite & Quota System**: Configurable initial domain quota per user, optional invite-only registration mode, and mutual bonus quota rewards on successful referrals.
- **Community Anti-Abuse Portal (`/abuse`)**: Structured abuse report email builder routed directly to the administrator's configured email, encouraging community reporting with quota rewards.

### Admin Console & Operations
- **6-Step Initial Setup Wizard (`/setup`)**: Atomic onboarding for Administrator account, Brand & Links, PFS BYOS API connection test, Suffix import, Quota/Invite policies, SMTP test, and Webhook provisioning.
- **Unified Paginated & Sortable Admin Tables**: Server-side search, status filtering, column sorting, and pagination for **Users**, **Domains**, **Suffixes**, and **Audit / Email / Webhook Logs**, topped by a live 4-card Overview KPI strip.
- **Cascading User Bans**: Banning a user immediately revokes active sessions, blocks sign-in, and cascades suspension across their active domains (with optional hold nameservers).
- **10 Built-In UI Themes**: Live-preview and apply any of the 10 built-in shadcn themes (`Vercel`, `Claude`, `Discord`, `Supabase`, `Mono`, `Notebook`, `Light Green`, `Zen`, `Astro Vista`, `WhatsApp`) site-wide from Admin Settings.
- **Transactional SMTP Emails**: Responsive HTML email templates for welcome, registration, renewal, WHOIS updates, suspension, and scheduled expiry reminders.

### SEO, Privacy, Compliance & UX
- **8-Document Compliance Suite (`/legal/[slug]`)**: Terms of Service, Privacy Policy, Domain Registration Agreement, Acceptable Use Policy, Cookie Policy (with structured cookie inventory), WHOIS Policy, UDRP/DMCA Dispute Policy, and Legal Disclaimer — all automatically populated with your brand name, URL, and admin contact email.
- **GDPR Cookie Consent + Gated GA4**: Optional Google Analytics 4 (`analytics.gaId`) with default CSP allowlist — strictly gated behind explicit user consent (`consent.analytics === true`).
- **SEO & LinkCard Ready**: Dynamic `/opengraph-image` (`1200×630` PNG), Open Graph & Twitter Card metadata on all public pages, `/robots.txt`, `/sitemap.xml`, `noindex` on private/auth routes, and XSS-safe Schema.org JSON-LD (`WebSite` + `FAQPage`).
- **Built-In FAQ Knowledge Base (`/faq`)**: 18 bilingual Q&As with search, category filters, and homepage featured preview.
- **Multi-Language i18n**: Automatic browser language detection with switcher supporting English (`en`), Simplified Chinese (`zh-CN`), Japanese (`ja`), Korean (`ko`), and Russian (`ru`).
- **PWA & Proxy-Aware Real IP**: Installable Progressive Web App (`manifest.webmanifest` + service worker) and adaptive real client IP resolution behind Cloudflare, Nginx, or direct deployments.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Framework | Next.js 16 (App Router, Turbopack) + React 19 + TypeScript (strict) |
| Styling & UI | Tailwind CSS v4 + shadcn/ui (Base UI primitives) + 10 theme presets |
| Database | SQLite (WAL mode) via `better-sqlite3` + Drizzle ORM migrations |
| Validation & Crypto | Zod + AES-256-GCM encrypted secrets + HMAC-SHA256 webhooks + PKCE S256 |
| Testing | Vitest (unit & integration tests with isolated in-memory SQLite) |

---

## Quick Start

### Option 1: Docker Compose (Recommended)

```bash
git clone https://github.com/PublicFreeSuffix/PFSRegistry.git
cd PFSRegistry

cp env.example.txt .env
# Edit .env and set strong APP_SECRET, SESSION_SECRET, and NEXT_PUBLIC_APP_URL
openssl rand -hex 32

docker compose up -d --build
```

Open `http://localhost:3000` — you will be guided automatically to `/setup` to complete the 6-step initial configuration.

### Option 2: Local Development

**Prerequisites**: Node.js `>= 22` and `pnpm` (`corepack enable`).

```bash
git clone https://github.com/PublicFreeSuffix/PFSRegistry.git
cd PFSRegistry

cp env.example.txt .env.local
pnpm install
pnpm dev
```

Visit `http://localhost:3000` to launch the Setup Wizard.

---

## Configuration & OAuth Setup

All runtime settings (brand name, contact/abuse email, UI theme, GA4 ID, PFS BYOS API token, SMTP, webhook secret, suffixes, and OAuth providers) are managed from **Admin Console → Settings** and stored encrypted (AES-256-GCM) in SQLite.

### Configuring OAuth Providers (SEUS, GitHub, Google, Custom OIDC)

1. Go to **Admin Console → Settings → OAuth 2.0 / OIDC Login Providers**.
2. Click **+ SEUS**, **+ GitHub**, **+ Google**, or **+ Custom OIDC**.
3. For SEUS or any standard OIDC provider, enter the Provider URL (e.g., `https://s.eus`) and click **Auto-Discover** to populate all endpoints automatically.
4. Copy the displayed **Callback URL** (`https://your-domain.com/api/auth/callback/<slug>`) into your OAuth provider's app settings.
5. Paste the `Client ID` and `Client Secret`, optionally upload a custom logo (≤ 150 KB), and save.

---

## Development & Testing Commands

```bash
pnpm dev          # Start development server
pnpm typecheck    # Run TypeScript strict type-checking (tsc --noEmit)
pnpm test         # Run Vitest unit & integration test suite
pnpm build        # Build production Next.js bundle
pnpm start        # Start production server
```

---

## Deployment

For full production deployment instructions — including **Docker Compose**, **bare-metal systemd**, **Nginx reverse proxy**, **Cloudflare Proxy / Tunnel real-IP configuration**, **SQLite WAL backups**, **expiry reminder cron jobs**, and **healthchecks (`/api/health`)** — see **[docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md)**.

---

## Security & Privacy

- All sensitive credentials (`pfs.apiToken`, `pfs.webhookSecret`, `smtp.pass`, OAuth `clientSecret`) are encrypted at rest with **AES-256-GCM**.
- Session tokens are stored exclusively as **SHA-256 hashes** in HttpOnly `SameSite=Lax` cookies; banning a user revokes all active sessions immediately.
- OIDC auto-discovery enforces strict **SSRF protection** (HTTPS-only, DNS resolution blocking loopback/RFC1918/link-local/CGNAT/ULA/IPv6 private ranges, no redirects, 64 KB cap).
- SVG logo uploads are sanitized against embedded scripts and inline event handlers.
- Built-in CSP headers allow Google Analytics hosts while blocking framing (`frame-ancestors 'none'`).

---

## License

Released under the [MIT License](./LICENSE) © 2026 PublicFreeSuffix.
