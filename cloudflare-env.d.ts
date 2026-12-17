/// <reference types="@cloudflare/workers-types" />

interface CloudflareEnv {
  DB: D1Database;
  ASSETS: Fetcher;
  APP_SECRET?: string;
  SESSION_SECRET?: string;
  CRON_SECRET?: string;
  NEXT_PUBLIC_APP_URL?: string;
  SUPPORT_EMAIL?: string;
  GITHUB_CLIENT_ID?: string;
  GITHUB_CLIENT_SECRET?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
}
