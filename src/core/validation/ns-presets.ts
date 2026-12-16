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

export function matchNsPreset(nameservers: readonly string[]): NsPreset | undefined {
  const actual = new Set(nameservers.map(normalizeDnsHostname));
  return NS_PRESETS.find(
    (p) =>
      p.nameservers.length === actual.size &&
      p.nameservers.every((ns) => actual.has(normalizeDnsHostname(ns)))
  );
}
