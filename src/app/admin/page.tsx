import { NarrowShell } from '@/components/layout/narrow-shell';
import { AdminConsoleClient } from '@/components/admin/admin-console-client';
import { getPageContext } from '@/lib/page-context';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  const { site, user } = await getPageContext({ requireAdmin: true });

  return (
    <NarrowShell site={site} user={user}>
      <AdminConsoleClient />
    </NarrowShell>
  );
}
