/**
 * Detects whether a domain's suspension was caused by an incomplete
 * WHOIS email verification (as opposed to admin abuse / policy suspension).
 *
 * Two signals, either one is sufficient:
 * 1. The suspend reason text explicitly mentions WHOIS / verification.
 * 2. The bound WHOIS contact has never been verified upstream
 *    (the common "user forgot to verify" case, where upstream auto-suspends
 *    after the 7-day grace period).
 */
export function isWhoisUnverifiedSuspension(domain: {
  status: string;
  suspendReason?: string | null;
  whois?: { verifiedAt?: string | null } | null;
}): boolean {
  if (domain.status !== 'suspended') return false;

  const reason = (domain.suspendReason ?? '').toLowerCase();
  const reasonMentionsWhois =
    reason.includes('whois') || reason.includes('verif') || reason.includes('验证');

  if (reasonMentionsWhois) return true;

  return Boolean(domain.whois && !domain.whois.verifiedAt);
}
