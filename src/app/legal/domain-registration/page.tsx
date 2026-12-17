import { headers } from 'next/headers';
import { NarrowShell } from '@/components/layout/narrow-shell';
import { LegalDocumentView } from '@/components/legal/legal-document-view';
import { getPageContext } from '@/lib/page-context';

export const dynamic = 'force-dynamic';

export default async function DomainRegistrationAgreementPage() {
  const { site, user } = await getPageContext({ allowIncompleteSetup: true });
  const h = await headers();
  const proto = h.get('x-forwarded-proto') || 'https';
  const host = h.get('x-forwarded-host') || h.get('host');
  const origin = host ? `${proto}://${host}` : undefined;

  return (
    <NarrowShell site={site} user={user}>
      <LegalDocumentView slug='domain-registration' site={site} requestOrigin={origin} />
    </NarrowShell>
  );
}
