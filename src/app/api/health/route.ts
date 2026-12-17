import { NextResponse } from 'next/server';
import { sql } from 'drizzle-orm';
import { getDb } from '@/db';

export const dynamic = 'force-dynamic';

/**
 * Lightweight production healthcheck endpoint for Docker, Nginx, Cloudflare, and load balancers.
 */
export async function GET() {
  try {
    const db = getDb();
    await db.get(sql`SELECT 1 AS ok`);
    return NextResponse.json(
      {
        status: 'ok',
        db: 'ok',
        uptimeSec: Math.floor(process.uptime()),
        timestamp: new Date().toISOString()
      },
      {
        status: 200,
        headers: { 'Cache-Control': 'no-store' }
      }
    );
  } catch {
    return NextResponse.json(
      { status: 'error', db: 'unreachable', timestamp: new Date().toISOString() },
      {
        status: 503,
        headers: { 'Cache-Control': 'no-store' }
      }
    );
  }
}
