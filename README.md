# PFSRegistry — Free Domain Name Control Panel

A focused, **650px narrow** Next.js 16 + shadcn/ui domain registration & management control panel built on top of `next-shadcn-dashboard-starter` and powered by the **PFS (MyBlogs) BYOS Subregistry API**.

## Key Features

- **650px Narrow PC UI & Mobile Adaptive**: Minimalist, distraction-free layout with zero unrelated starter menus.
- **PFS BYOS API Driver (`src/core/drivers/registry/pfs-byos.ts`)**: Full integration with MyBlogs `/api/domains/*` endpoints (suffix discovery, availability check, registration, NS updates, renewal, WHOIS contact creation & editing). Includes `MockRegistryDriver` (`mock://local`) for local testing.
- **Domain Registration Flow**:
  - Homepage hero **"Free Domain Name For Everyone"** with instant availability check and direct jump to registration.
  - Registration periods: **1 to 3 years**.
  - **WHOIS Holder Management**: Create new or reuse existing PFS WHOIS Holder profiles, and update WHOIS contact details synced upstream.
  - **NS Configuration**: One-click presets (SEUS, Bunny, deSEC, Hurricane Electric, Hostry) or custom 2–4 nameservers.
  - **Quota & Renewal Rules**: Configurable initial quota (default `2`), per-suffix max-per-user caps, and renewal strictly enabled when remaining validity is `< 12 months` (extending by `+12 months`).
- **OAuth-Only User Auth + Referral System**:
  - GitHub & Google OAuth 2.0 (configurable via `.env` or Admin Settings).
  - Personal invite links (`/?ref=CODE`), optional **invite-only registration mode**, and automatic `+1` (configurable) quota reward to both inviter and invitee.
- **Setup Wizard (`/setup`) & Admin Console (`/admin`)**:
  - Guided first-boot setup for admin account, PFS API link & connection test, suffix publishing, brand/copyright, community links (Telegram, Help Forum, Homepage), quotas, and invite policies.
  - Full Admin management for Users (quota adjustment, **ban with cascading domain suspension** and immediate session revocation), Domains, Suffixes, Settings (Brand, Copyright, OAuth, SMTP + Test Email), and Audit/Email Logs.
- **Event-Driven Email Notifications**: Responsive HTML + plaintext templates matching the panel UI for welcome, registration, renewal, NS/WHOIS updates, referral rewards, domain suspension, account ban, and SMTP test.
- **Multi-Language (i18n)**: Automatic browser `Accept-Language` detection + manual switcher for **简体中文 (`zh-CN`), 한국어 (`ko`), 日本語 (`ja`), English (`en`), Русский (`ru`)**.
- **Adaptive Real Client IP**: Supports Cloudflare (`CF-Connecting-IP`), Nginx (`X-Real-IP` / `X-Forwarded-For`), and direct native deployment via `TRUST_PROXY=auto|cloudflare|nginx|direct`, plus IPv6 `/64` rate-limit normalization.
- **PWA & Chrome App Ready**: Dynamic `/manifest.webmanifest`, Service Worker (`/sw.js`), and SVG app icons.

## Quick Start

```bash
cp .env.example .env
pnpm install
pnpm db:migrate
pnpm dev
```

Open `http://localhost:3000` — on first launch you will be guided to `/setup`.
(Tip: For local sandbox testing without a live PFS server, enter `mock://local` as the PFS API Base URL during setup.)

## Scripts

- `pnpm dev` — Start development server
- `pnpm build` — Build production bundle
- `pnpm start` — Start production Node.js server
- `pnpm db:generate` — Generate Drizzle SQL migrations from `src/db/schema.ts`
- `pnpm db:migrate` — Apply SQL migrations to SQLite database
- `pnpm test` — Run Vitest unit & integration test suite
- `pnpm typecheck` — Run TypeScript type checking
