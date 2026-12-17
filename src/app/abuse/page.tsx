import { headers } from 'next/headers';
import { NarrowShell } from '@/components/layout/narrow-shell';
import { AbuseReportClient } from '@/components/info/abuse-client';
import { getPageContext } from '@/lib/page-context';

export const dynamic = 'force-dynamic';

export default async function AbuseReportPage() {
  const { site, user } = await getPageContext({ allowIncompleteSetup: true });
  const h = await headers();
  const proto = h.get('x-forwarded-proto') || 'https';
  const host = h.get('x-forwarded-host') || h.get('host');
  const origin = host ? `${proto}://${host}` : undefined;

  return (
    <NarrowShell site={site} user={user}>
      <AbuseReportClient site={site} requestOrigin={origin} userEmail={user?.email ?? null} />
    </NarrowShell>
  );
}
