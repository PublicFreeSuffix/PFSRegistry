import { NarrowShell } from '@/components/layout/narrow-shell';
import { DomainSearchClient } from '@/components/home/domain-search-client';
import { getPageContext } from '@/lib/page-context';
import { listEnabledSuffixes } from '@/services/suffixes';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const { site, user } = await getPageContext();
  const suffixes = listEnabledSuffixes().map((s) => ({
    id: s.id,
    suffix: s.suffix,
    suffixUnicode: s.suffixUnicode,
    maxPerUser: s.maxPerUser,
    minLabelLength: s.minLabelLength,
    maxLabelLength: s.maxLabelLength,
    externalNsForbidden: s.externalNsForbidden
  }));

  return (
    <NarrowShell site={site} user={user}>
      <DomainSearchClient suffixes={suffixes} user={user} />
    </NarrowShell>
  );
}
