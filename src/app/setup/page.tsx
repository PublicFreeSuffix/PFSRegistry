import { redirect } from 'next/navigation';
import { NarrowShell } from '@/components/layout/narrow-shell';
import { SetupWizardClient } from '@/components/setup/setup-wizard-client';
import { getPageContext } from '@/lib/page-context';

export const dynamic = 'force-dynamic';

export default async function SetupPage() {
  const { site, user } = await getPageContext({ allowIncompleteSetup: true });
  if (site.setupCompleted) {
    redirect('/');
  }

  return (
    <NarrowShell site={site} user={user}>
      <SetupWizardClient />
    </NarrowShell>
  );
}
