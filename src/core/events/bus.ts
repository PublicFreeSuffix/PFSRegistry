export interface AppEventMap {
  'user.registered': {
    userId: string;
    email: string;
    name: string;
    quota: number;
    provider: 'github' | 'google' | 'setup';
    ipAddress?: string;
  };
  'referral.completed': {
    inviterId: string;
    inviterEmail: string;
    inviterName: string;
    inviterNewQuota: number;
    inviteeId: string;
    inviteeEmail: string;
    inviteeName: string;
    inviteeNewQuota: number;
    rewardQuota: number;
  };
  'domain.registered': {
    userId: string;
    userEmail: string;
    userName: string;
    domainId: string;
    fqdn: string;
    years: number;
    expiresAt: string;
    nameservers: string[];
    ipAddress?: string;
  };
  'domain.renewed': {
    userId: string;
    userEmail: string;
    userName: string;
    domainId: string;
    fqdn: string;
    months: number;
    newExpiresAt: string;
    ipAddress?: string;
  };
  'domain.ns_updated': {
    userId: string;
    userEmail: string;
    userName: string;
    domainId: string;
    fqdn: string;
    nameservers: string[];
    ipAddress?: string;
  };
  'domain.whois_updated': {
    userId: string;
    userEmail: string;
    userName: string;
    domainId: string;
    fqdn: string;
    handle: string;
    contactEmail: string;
    ipAddress?: string;
  };
  'domain.suspended': {
    actorUserId: string;
    userId: string;
    userEmail: string;
    userName: string;
    domainId: string;
    fqdn: string;
    reason?: string;
    ipAddress?: string;
  };
  'user.banned': {
    actorUserId: string;
    userId: string;
    userEmail: string;
    userName: string;
    reason?: string;
    suspendedDomainsCount: number;
    ipAddress?: string;
  };
  'user.unbanned': {
    actorUserId: string;
    userId: string;
    ipAddress?: string;
  };
}

export type AppEventName = keyof AppEventMap;
export type AppEventHandler<K extends AppEventName> = (
  payload: AppEventMap[K]
) => void | Promise<void>;

class TypedEventBus {
  private handlers = new Map<AppEventName, Set<AppEventHandler<never>>>();

  on<K extends AppEventName>(event: K, handler: AppEventHandler<K>): () => void {
    let set = this.handlers.get(event);
    if (!set) {
      set = new Set();
      this.handlers.set(event, set);
    }
    set.add(handler as AppEventHandler<never>);
    return () => {
      set?.delete(handler as AppEventHandler<never>);
    };
  }

  async emit<K extends AppEventName>(event: K, payload: AppEventMap[K]): Promise<void> {
    const set = this.handlers.get(event);
    if (!set || set.size === 0) return;
    const tasks = Array.from(set).map(async (handler) => {
      try {
        await (handler as AppEventHandler<K>)(payload);
      } catch (err) {
        console.error(`[events] Listener error for "${event}":`, err);
      }
    });
    await Promise.allSettled(tasks);
  }

  clear(): void {
    this.handlers.clear();
  }
}

const globalForBus = globalThis as unknown as {
  __pfsEventBus?: TypedEventBus;
};

export const eventBus: TypedEventBus =
  globalForBus.__pfsEventBus ?? (globalForBus.__pfsEventBus = new TypedEventBus());
