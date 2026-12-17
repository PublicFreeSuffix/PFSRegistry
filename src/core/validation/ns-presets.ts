export interface NsPreset {
  id: 'seus' | 'bunny' | 'desec' | 'he' | 'hostry';
  label: string;
  nameservers: readonly string[];
  docsUrl: string;
}

export const NS_PRESETS: readonly NsPreset[] = [
  {
    id: 'seus',
    label: 'SEUS DNS',
    nameservers: ['a.ns.fs5.net', 'b.ns.fs5.net'],
    docsUrl: 'https://s.eus/dns'
  },
  {
    id: 'bunny',
    label: 'Bunny DNS',
    nameservers: ['kiki.bunny.net', 'coco.bunny.net'],
    docsUrl: 'https://bunny.net/docs/dns'
  },
  {
    id: 'desec',
    label: 'deSEC DNS',
    nameservers: ['ns1.desec.io', 'ns2.desec.org'],
    docsUrl: 'https://desec.io'
  },
  {
    id: 'he',
    label: 'Hurricane Electric',
    nameservers: ['ns1.he.net', 'ns2.he.net', 'ns3.he.net', 'ns4.he.net'],
    docsUrl: 'https://dns.he.net'
  },
  {
    id: 'hostry',
    label: 'Hostry DNS',
    nameservers: ['ns1.hostry.com', 'ns2.hostry.com', 'ns3.hostry.com', 'ns4.hostry.com'],
    docsUrl: 'https://hostry.com/products/dns'
  }
];

export function normalizeDnsHostname(raw: string): string {
  return raw.trim().toLowerCase().replace(/\.+$/, '');
}

const NS_LABEL_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const TLD_ALPHA_RE = /^(?:[a-z]{2,63}|xn--[a-z0-9]{2,59})$/;

/**
 * Validates that a nameserver is a syntactically legal RFC-1123 multi-label FQDN
 * (rejects IPs, URLs/schemes, underscores, whitespace, and single-label hostnames).
 */
export function isValidNsHostname(raw: string): boolean {
  const host = normalizeDnsHostname(raw);
  if (!host || host.length > 253) return false;
  if (host.includes('..') || host.includes('://') || host.includes('/')) return false;
  const labels = host.split('.');
  if (labels.length < 2) return false;
  if (!labels.every((l) => NS_LABEL_RE.test(l))) return false;
  const tld = labels[labels.length - 1];
  return TLD_ALPHA_RE.test(tld);
}

export function validateNameserversList(list: readonly string[]): {
  ok: boolean;
  normalized: string[];
  fieldErrors: Array<string | null>;
  error: string | null;
} {
  const seen = new Map<string, number>();
  const normalized: string[] = [];
  const fieldErrors: Array<string | null> = list.map((raw, idx) => {
    const host = normalizeDnsHostname(raw);
    if (!host) return 'Required';
    if (!isValidNsHostname(host)) {
      return 'Invalid hostname (e.g. ns1.example.com)';
    }
    if (seen.has(host)) {
      return 'Duplicate nameserver';
    }
    seen.set(host, idx);
    normalized.push(host);
    return null;
  });

  const nonEmptyCount = list.filter((s) => normalizeDnsHostname(s).length > 0).length;
  if (nonEmptyCount < 2) {
    return {
      ok: false,
      normalized,
      fieldErrors,
      error: 'At least 2 valid nameserver hostnames are required.'
    };
  }
  if (normalized.length > 4) {
    return {
      ok: false,
      normalized,
      fieldErrors,
      error: 'A maximum of 4 nameservers is allowed.'
    };
  }
  const firstErr = fieldErrors.find(Boolean) ?? null;
  if (firstErr) {
    return { ok: false, normalized, fieldErrors, error: firstErr };
  }
  return { ok: true, normalized, fieldErrors, error: null };
}

export function matchNsPreset(
  nameservers: readonly string[],
  allowedPresets: readonly NsPreset[] = NS_PRESETS
): NsPreset | undefined {
  const actual = new Set(nameservers.map(normalizeDnsHostname));
  return allowedPresets.find(
    (p) =>
      p.nameservers.length === actual.size &&
      p.nameservers.every((ns) => actual.has(normalizeDnsHostname(ns)))
  );
}
