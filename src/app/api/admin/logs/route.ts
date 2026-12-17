import { NextResponse } from 'next/server';
import { asc, desc, eq, like, or, and, sql, type SQL } from 'drizzle-orm';
import { getDb } from '@/db';
import { auditLogs, emailLogs, webhookDeliveries } from '@/db/schema';
import { handleApiError, requireAdmin } from '@/core/auth/guards';

export const dynamic = 'force-dynamic';

type LogType = 'webhook' | 'email' | 'audit';
type SortBy = 'createdAt' | 'status' | 'primary';
type SortDir = 'asc' | 'desc';

export async function GET(req: Request) {
  try {
    await requireAdmin();
    const db = getDb();
    const url = new URL(req.url);

    const rawType = url.searchParams.get('type') || 'webhook';
    const type: LogType = rawType === 'email' || rawType === 'audit' ? rawType : 'webhook';
    const q = (url.searchParams.get('q') || '').trim();
    const status = (url.searchParams.get('status') || '').trim();
    const rawSortBy = url.searchParams.get('sortBy') || 'createdAt';
    const sortBy: SortBy =
      rawSortBy === 'status' || rawSortBy === 'primary' ? rawSortBy : 'createdAt';
    const sortDir: SortDir = url.searchParams.get('sortDir') === 'asc' ? 'asc' : 'desc';
    const page = Math.max(1, Number.parseInt(url.searchParams.get('page') || '1', 10) || 1);
    const pageSize = Math.min(
      100,
      Math.max(5, Number.parseInt(url.searchParams.get('pageSize') || '10', 10) || 10)
    );
    const offset = (page - 1) * pageSize;
    const orderFn = sortDir === 'asc' ? asc : desc;
    const pattern = q ? `%${q}%` : null;

    if (type === 'webhook') {
      const conds: SQL[] = [];
      if (status && status !== 'all') {
        conds.push(eq(webhookDeliveries.status, status as 'processed' | 'ignored' | 'failed'));
      }
      if (pattern) {
        const searchCond = or(
          like(webhookDeliveries.event, pattern),
          like(webhookDeliveries.deliveryId, pattern),
          like(webhookDeliveries.summary, pattern),
          like(webhookDeliveries.error, pattern)
        );
        if (searchCond) conds.push(searchCond);
      }
      const whereClause = conds.length ? and(...conds) : undefined;
      const sortCol =
        sortBy === 'status'
          ? webhookDeliveries.status
          : sortBy === 'primary'
            ? webhookDeliveries.event
            : webhookDeliveries.createdAt;

      const totalRow = await db
        .select({ count: sql<number>`count(*)` })
        .from(webhookDeliveries)
        .where(whereClause)
        .get();
      const total = Number(totalRow?.count ?? 0);

      const rows = await db
        .select()
        .from(webhookDeliveries)
        .where(whereClause)
        .orderBy(orderFn(sortCol))
        .limit(pageSize)
        .offset(offset)
        .all();

      return NextResponse.json({
        type,
        total,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
        items: rows.map((w) => ({
          id: w.id,
          primary: w.event,
          detail: w.summary || w.deliveryId,
          status: w.status,
          error: w.error,
          createdAt: w.createdAt.toISOString()
        }))
      });
    }

    if (type === 'email') {
      const conds: SQL[] = [];
      if (status && status !== 'all') {
        conds.push(eq(emailLogs.status, status as 'sent' | 'failed' | 'skipped'));
      }
      if (pattern) {
        const searchCond = or(
          like(emailLogs.recipient, pattern),
          like(emailLogs.template, pattern),
          like(emailLogs.subject, pattern),
          like(emailLogs.error, pattern)
        );
        if (searchCond) conds.push(searchCond);
      }
      const whereClause = conds.length ? and(...conds) : undefined;
      const sortCol =
        sortBy === 'status'
          ? emailLogs.status
          : sortBy === 'primary'
            ? emailLogs.template
            : emailLogs.createdAt;

      const totalRow = await db
        .select({ count: sql<number>`count(*)` })
        .from(emailLogs)
        .where(whereClause)
        .get();
      const total = Number(totalRow?.count ?? 0);

      const rows = await db
        .select()
        .from(emailLogs)
        .where(whereClause)
        .orderBy(orderFn(sortCol))
        .limit(pageSize)
        .offset(offset)
        .all();

      return NextResponse.json({
        type,
        total,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
        items: rows.map((e) => ({
          id: e.id,
          primary: e.template,
          detail: `${e.recipient} · ${e.subject}`,
          status: e.status,
          error: e.error,
          createdAt: e.createdAt.toISOString()
        }))
      });
    }

    // audit logs
    const conds: SQL[] = [];
    if (pattern) {
      const searchCond = or(
        like(auditLogs.action, pattern),
        like(auditLogs.ipAddress, pattern),
        like(auditLogs.targetType, pattern),
        like(auditLogs.targetId, pattern),
        like(auditLogs.metadataJson, pattern)
      );
      if (searchCond) conds.push(searchCond);
    }
    const whereClause = conds.length ? and(...conds) : undefined;
    const sortCol = sortBy === 'primary' ? auditLogs.action : auditLogs.createdAt;

    const totalRow = await db
      .select({ count: sql<number>`count(*)` })
      .from(auditLogs)
      .where(whereClause)
      .get();
    const total = Number(totalRow?.count ?? 0);

    const rows = await db
      .select()
      .from(auditLogs)
      .where(whereClause)
      .orderBy(orderFn(sortCol))
      .limit(pageSize)
      .offset(offset)
      .all();

    return NextResponse.json({
      type,
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      items: rows.map((a) => ({
        id: a.id,
        primary: a.action,
        detail: [a.targetType, a.ipAddress].filter(Boolean).join(' · ') || '—',
        status: 'logged',
        error: null,
        createdAt: a.createdAt.toISOString()
      }))
    });
  } catch (err) {
    return handleApiError(err);
  }
}
