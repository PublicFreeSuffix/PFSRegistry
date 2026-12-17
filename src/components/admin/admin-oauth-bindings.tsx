'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Link2, Unlink } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { OAuthProviderIcon } from '@/components/auth/oauth-provider-icon';
import type { PublicOAuthProviderItem } from '@/services/oauth-providers';

interface BoundOAuthItem {
  id: string;
  provider: string;
  providerAccountId: string;
  providerEmail: string | null;
  providerUsername: string | null;
  createdAt: string;
}

export function AdminOAuthBindingsCard() {
  const [adminEmail, setAdminEmail] = useState('');
  const [bindings, setBindings] = useState<BoundOAuthItem[]>([]);
  const [providers, setProviders] = useState<PublicOAuthProviderItem[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch('/api/admin/oauth-bindings');
    if (res.ok) {
      const data = (await res.json()) as {
        adminEmail: string;
        bindings: BoundOAuthItem[];
        availableProviders: PublicOAuthProviderItem[];
      };
      setAdminEmail(data.adminEmail);
      setBindings(data.bindings);
      setProviders(data.availableProviders);
    }
  }, []);

  useEffect(() => {
    void load();
    // Show toast if returning from ?bound=Provider or ?error=...
    if (typeof window !== 'undefined') {
      const qs = new URLSearchParams(window.location.search);
      const bound = qs.get('bound');
      const err = qs.get('error');
      if (bound) {
        toast.success(`Successfully linked ${bound} to your administrator account!`);
        qs.delete('bound');
        const nextUrl = `${window.location.pathname}${qs.toString() ? `?${qs.toString()}` : ''}`;
        window.history.replaceState({}, '', nextUrl);
      } else if (err === 'github_already_linked') {
        toast.error('That OAuth account is already linked to another user.');
        qs.delete('error');
        const nextUrl = `${window.location.pathname}${qs.toString() ? `?${qs.toString()}` : ''}`;
        window.history.replaceState({}, '', nextUrl);
      }
    }
  }, [load]);

  const handleUnlink = async (item: BoundOAuthItem) => {
    setBusyId(item.id);
    try {
      const res = await fetch(`/api/admin/oauth-bindings/${item.id}`, { method: 'DELETE' });
      if (res.ok) {
        toast.success(`Unlinked ${item.provider}`);
        await load();
      } else {
        toast.error('Failed to unlink OAuth account');
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Card>
      <CardHeader className='pb-2'>
        <div className='flex flex-wrap items-center justify-between gap-2'>
          <CardTitle className='flex items-center gap-1.5 text-sm'>
            <Link2 className='h-4 w-4' />
            Administrator OAuth Account Linking
          </CardTitle>
          {bindings.length > 0 && (
            <Badge variant='default' className='text-[10px]'>
              Password Login Disabled (OAuth-Only)
            </Badge>
          )}
        </div>
        <p className='text-muted-foreground text-xs'>
          Link an OAuth account (SEUS, GitHub, Google, or Custom OIDC) to your administrator account
          {adminEmail ? ` (${adminEmail})` : ''}. Once linked, email + password admin login is
          automatically disabled at both UI and API layers.
        </p>
      </CardHeader>
      <CardContent className='space-y-3'>
        {bindings.length > 0 && (
          <div className='divide-y rounded-lg border'>
            {bindings.map((b) => (
              <div
                key={b.id}
                className='flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs'
              >
                <div className='flex items-center gap-2'>
                  <Badge variant='secondary' className='font-mono text-[10px] uppercase'>
                    {b.provider}
                  </Badge>
                  <span className='font-medium'>
                    {b.providerUsername
                      ? `@${b.providerUsername}`
                      : b.providerEmail || b.providerAccountId}
                  </span>
                  {b.providerEmail && b.providerUsername && (
                    <span className='text-muted-foreground text-[11px]'>({b.providerEmail})</span>
                  )}
                </div>
                <Button
                  type='button'
                  size='sm'
                  variant='ghost'
                  className='text-destructive hover:text-destructive h-7 gap-1 px-2 text-xs'
                  disabled={busyId === b.id}
                  onClick={() => void handleUnlink(b)}
                >
                  <Unlink className='h-3 w-3' />
                  Unlink
                </Button>
              </div>
            ))}
          </div>
        )}

        {providers.length === 0 ? (
          <p className='text-muted-foreground text-xs'>
            Add and enable at least one OAuth provider above first, then link your administrator
            account here.
          </p>
        ) : (
          <div className='flex flex-wrap gap-2'>
            {providers.map((p) => {
              const alreadyBound = bindings.some((b) => b.provider === p.slug);
              return (
                <Button
                  key={p.slug}
                  type='button'
                  size='sm'
                  variant={alreadyBound ? 'secondary' : 'outline'}
                  className='h-8 cursor-pointer gap-1.5 text-xs'
                  onClick={() => {
                    window.location.href = `/api/auth/oauth/${encodeURIComponent(p.slug)}?mode=bind`;
                  }}
                >
                  <OAuthProviderIcon
                    kind={p.kind}
                    name={p.name}
                    logoDataUrl={p.logoDataUrl}
                    className='h-3.5 w-3.5'
                  />
                  <span>{alreadyBound ? `Re-link ${p.name}` : `Link ${p.name}`}</span>
                </Button>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
