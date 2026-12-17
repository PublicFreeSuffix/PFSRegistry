import { and, desc, eq, ne, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { domains, referrals, users } from '@/db/schema';
import { ApiError } from '@/core/auth/guards';
import { revokeAllUserSessions } from '@/core/auth/session';
import { eventBus } from '@/core/events/bus';
import { ensureEventListenersRegistered } from '@/core/events/listeners';
import { activateDomainInternal, suspendDomainInternal } from './domains';

export async function listUsersForAdmin(query?: string) {
  const db = getDb();
  const [allUsers, domainCounts, referralCounts] = await Promise.all([
    db.select().from(users).orderBy(desc(users.createdAt)).all(),
    db
      .select({
        userId: domains.userId,
        count: sql<number>`count(*)`
      })
      .from(domains)
      .where(ne(domains.status, 'released'))
      .groupBy(domains.userId)
      .all(),
    db
      .select({
        inviterId: referrals.inviterId,
        count: sql<number>`count(*)`
      })
      .from(referrals)
      .groupBy(referrals.inviterId)
      .all()
  ]);

  const domainMap = new Map(domainCounts.map((d) => [d.userId, Number(d.count)]));
  const referralMap = new Map(referralCounts.map((r) => [r.inviterId, Number(r.count)]));

  const q = query?.trim().toLowerCase();
  const filtered = q
    ? allUsers.filter(
        (u) =>
          u.email.toLowerCase().includes(q) ||
          u.name.toLowerCase().includes(q) ||
          u.inviteCode.toLowerCase().includes(q) ||
          (u.githubUsername?.toLowerCase().includes(q) ?? false) ||
          (u.lastLoginIp?.toLowerCase().includes(q) ?? false)
      )
    : allUsers;

  return filtered.map((u) => ({
    id: u.id,
    email: u.email,
    name: u.name,
    avatarUrl: u.avatarUrl,
    role: u.role,
    domainQuota: u.domainQuota,
    domainCount: domainMap.get(u.id) ?? 0,
    referralCount: referralMap.get(u.id) ?? 0,
    inviteCode: u.inviteCode,
    githubVerified: Boolean(u.githubVerifiedAt),
    githubUsername: u.githubUsername,
    banned: Boolean(u.bannedAt),
    bannedAt: u.bannedAt ? u.bannedAt.toISOString() : null,
    banReason: u.banReason,
    lastLoginIp: u.lastLoginIp,
    lastLoginAt: u.lastLoginAt ? u.lastLoginAt.toISOString() : null,
    createdAt: u.createdAt.toISOString()
  }));
}

export async function banUserCascade(params: {
  actorUserId: string;
  targetUserId: string;
  reason?: string;
  ipAddress?: string;
}) {
  ensureEventListenersRegistered();
  const db = getDb();

  if (params.actorUserId === params.targetUserId) {
    throw new ApiError('You cannot ban your own account', 400, 'cannot_ban_self');
  }

  const target = await db.select().from(users).where(eq(users.id, params.targetUserId)).get();
  if (!target) {
    throw new ApiError('User not found', 404, 'user_not_found');
  }

  const now = new Date();
  await db
    .update(users)
    .set({
      bannedAt: now,
      banReason: params.reason || 'Banned by administrator',
      updatedAt: now
    })
    .where(eq(users.id, target.id))
    .run();

  await revokeAllUserSessions(target.id);

  const activeDomains = await db
    .select()
    .from(domains)
    .where(and(eq(domains.userId, target.id), eq(domains.status, 'active')))
    .all();

  for (const domain of activeDomains) {
    await suspendDomainInternal({
      domain,
      actorUserId: params.actorUserId,
      reason: params.reason ? `Account banned: ${params.reason}` : 'Account banned',
      suspendedByBan: true,
      emitEmail: false,
      ipAddress: params.ipAddress
    });
  }

  await eventBus.emit('user.banned', {
    actorUserId: params.actorUserId,
    userId: target.id,
    userEmail: target.email,
    userName: target.name,
    reason: params.reason,
    suspendedDomainsCount: activeDomains.length,
    ipAddress: params.ipAddress
  });

  return {
    banned: true,
    suspendedDomainsCount: activeDomains.length
  };
}

export async function unbanUser(params: {
  actorUserId: string;
  targetUserId: string;
  restoreDomains?: boolean;
  ipAddress?: string;
}) {
  ensureEventListenersRegistered();
  const db = getDb();
  const target = await db.select().from(users).where(eq(users.id, params.targetUserId)).get();
  if (!target) {
    throw new ApiError('User not found', 404, 'user_not_found');
  }

  await db
    .update(users)
    .set({
      bannedAt: null,
      banReason: null,
      updatedAt: new Date()
    })
    .where(eq(users.id, target.id))
    .run();

  let restoredDomainsCount = 0;
  if (params.restoreDomains !== false) {
    const banSuspended = await db
      .select()
      .from(domains)
      .where(
        and(
          eq(domains.userId, target.id),
          eq(domains.status, 'suspended'),
          eq(domains.suspendedByBan, true)
        )
      )
      .all();

    for (const domain of banSuspended) {
      await activateDomainInternal(domain);
      restoredDomainsCount++;
    }
  }

  await eventBus.emit('user.unbanned', {
    actorUserId: params.actorUserId,
    userId: target.id,
    ipAddress: params.ipAddress
  });

  return { banned: false, restoredDomainsCount };
}

export async function getUserReferralOverview(userId: string) {
  const db = getDb();
  const rows = await db
    .select({
      id: referrals.id,
      inviterReward: referrals.inviterReward,
      createdAt: referrals.createdAt,
      inviteeName: users.name
    })
    .from(referrals)
    .innerJoin(users, eq(referrals.inviteeId, users.id))
    .where(eq(referrals.inviterId, userId))
    .orderBy(desc(referrals.createdAt))
    .all();

  const totalEarned = rows.reduce((sum, r) => sum + r.inviterReward, 0);
  return {
    totalInvites: rows.length,
    totalEarned,
    history: rows.map((r) => ({
      id: r.id,
      inviteeName: r.inviteeName,
      reward: r.inviterReward,
      createdAt: r.createdAt.toISOString()
    }))
  };
}
