export const RECOMMENDED_PFS_WEBHOOK_EVENTS = [
  'domain:suspended',
  'domain:activated',
  'domain:expired',
  'domain:released',
  'domain:deleted',
  'domain:renewed',
  'domain:nsChanged',
  'domain:transferred',
  'domain:contactVerified',
  'domain:contactUpdated',
  'domain:contactChanged'
] as const;
