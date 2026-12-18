'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Link2, Unlink, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { OAuthProviderIcon } from '@/components/auth/oauth-provider-icon';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useI18n } from '@/components/i18n/i18n-provider';
import type { PublicOAuthProviderItem } from '@/services/oauth-providers';

type AnnotatedProvider = PublicOAuthProviderItem & {
  signupBonusQuota: number;
  canEarnBonus: boolean;
};

interface BindingItem {
  id: string;
  provider: string;
  providerAccountId: string;
  providerEmail: string | null;
  providerUsername: string | null;
  createdAt: string;
}

export function SettingsClient({
  user,
  bindings: initialBindings,
  providers,
  userHasEverEarnedBonus
}: {
  user: {
    email: string;
    name: string;
    avatarUrl: string | null;
    role: 'user' | 'admin';
    domainQuota: number;
    usedDomains: number;
  };
  bindings: BindingItem[];
  providers: AnnotatedProvider[];
  userHasEverEarnedBonus: boolean;
}) {
  const { dict } = useI18n();
  const t = dict.settings;
  const router = useRouter();

  const [name, setName] = useState(user.name);
  const [savingName, setSavingName] = useState(false);
  const [bindings, setBindings] = useState(initialBindings);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Toast when returning from the OAuth bind callback (?bound=Provider or ?error=...)
  useEffect(() => {
    const qs = new URLSearchParams(window.location.search);
    const bound = qs.get('bound');
    const error = qs.get('error');
    if (bound) {
      toast.success(t.boundToast.replace('{provider}', bound));
      qs.delete('bound');
      router.replace(
        `${window.location.pathname}${qs.toString() ? `?${qs.toString()}` : ''}`,
        undefined
      );
    } else if (error) {
      toast.error(t.bindFailed);
      qs.delete('error');
      router.replace(
        `${window.location.pathname}${qs.toString() ? `?${qs.toString()}` : ''}`,
        undefined
      );
    }
  }, [router, t]);

  const reloadBindings = useCallback(async () => {
    const res = await fetch('/api/me/oauth-bindings');
    if (res.ok) {
      const data = (await res.json()) as { bindings: BindingItem[] };
      setBindings(data.bindings);
      router.refresh();
    }
  }, [router]);

  const handleSaveName = async () => {
    const trimmed = name.trim();
    if (!trimmed || trimmed === user.name) return;
    setSavingName(true);
    try {
      const res = await fetch('/api/auth/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: trimmed })
      });
      if (res.ok) {
        toast.success(t.nameUpdated);
        router.refresh();
      } else {
        const data = (await res.json().catch(() => null)) as { message?: string } | null;
        toast.error(data?.message ?? 'Invalid nickname');
      }
    } finally {
      setSavingName(false);
    }
  };

  const handleUnbind = async (item: BindingItem) => {
    if (!window.confirm(t.unbindConfirm)) return;
    setBusyId(item.id);
    try {
      const res = await fetch(`/api/me/oauth-bindings/${item.id}`, { method: 'DELETE' });
      if (res.ok) {
        toast.success(t.unboundToast.replace('{provider}', item.provider));
        await reloadBindings();
      } else {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        if (data?.error === 'last_login_method') {
          toast.error(t.lastLoginMethod);
        } else {
          toast.error(t.unbindFailed);
        }
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className='space-y-4'>
      {/* Header */}
      <div>
        <h1 className='text-lg font-semibold tracking-tight'>{t.title}</h1>
        <p className='text-muted-foreground text-xs'>{t.subtitle}</p>
      </div>

      {/* Profile card */}
      <Card>
        <CardHeader className='pb-2'>
          <CardTitle className='flex items-center gap-1.5 text-sm'>
            <UserRound className='h-4 w-4' />
            {t.profileCardTitle}
          </CardTitle>
        </CardHeader>
        <CardContent className='space-y-4'>
          <div className='flex items-center gap-3'>
            <Avatar className='h-10 w-10 rounded-lg'>
              <AvatarImage src={user.avatarUrl ?? ''} alt={user.name} />
              <AvatarFallback className='rounded-lg'>
                {user.name.slice(0, 2).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div className='grid flex-1 text-left text-sm leading-tight'>
              <span className='truncate font-semibold'>{user.name}</span>
              <span className='text-muted-foreground truncate text-xs'>{user.email}</span>
            </div>
            <Badge variant='secondary' className='text-[10px]'>
              {t.quotaLabel}: {user.usedDomains}/{user.domainQuota}
            </Badge>
          </div>

          <div className='space-y-1.5'>
            <Label htmlFor='nickname' className='text-xs'>
              {t.nicknameLabel}
            </Label>
            <div className='flex gap-2'>
              <Input
                id='nickname'
                value={name}
                maxLength={50}
                placeholder={t.nicknamePlaceholder}
                onChange={(e) => setName(e.target.value)}
                className='h-8 text-sm'
              />
              <Button
                type='button'
                size='sm'
                className='h-8 text-xs'
                disabled={savingName || !name.trim() || name.trim() === user.name}
                onClick={() => void handleSaveName()}
              >
                {savingName ? dict.common.saving : dict.common.save}
              </Button>
            </div>
            <p className='text-muted-foreground text-[11px]'>{t.emailHint}</p>
          </div>
        </CardContent>
      </Card>

      {/* OAuth bindings card */}
      <Card>
        <CardHeader className='pb-2'>
          <CardTitle className='flex items-center gap-1.5 text-sm'>
            <Link2 className='h-4 w-4' />
            {t.oauthCardTitle}
          </CardTitle>
          <p className='text-muted-foreground text-xs'>{t.oauthHint}</p>
        </CardHeader>
        <CardContent className='space-y-3'>
          {/* One-time bonus notice */}
          <p className='text-muted-foreground bg-muted/40 rounded-md border px-3 py-2 text-[11px] leading-relaxed'>
            {userHasEverEarnedBonus ? t.bonusEarnedHint : t.bonusHint}
          </p>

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
                  <div className='flex items-center gap-2'>
                    <span className='text-muted-foreground text-[10px]'>
                      {t.boundAt} {new Date(b.createdAt).toLocaleDateString()}
                    </span>
                    <Button
                      type='button'
                      size='sm'
                      variant='ghost'
                      className='text-destructive hover:text-destructive h-7 gap-1 px-2 text-xs'
                      disabled={busyId === b.id}
                      onClick={() => void handleUnbind(b)}
                    >
                      <Unlink className='h-3 w-3' />
                      {t.unbind}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {providers.length === 0 ? (
            <p className='text-muted-foreground text-xs'>{t.noProviders}</p>
          ) : (
            <div className='flex flex-wrap gap-2'>
              {providers.map((p) => {
                const alreadyBound = bindings.some((b) => b.provider === p.slug);
                const rebind = alreadyBound;
                return (
                  <div key={p.slug} className='flex flex-col items-start gap-1'>
                    <Button
                      type='button'
                      size='sm'
                      variant={rebind ? 'secondary' : 'outline'}
                      className='h-8 cursor-pointer gap-1.5 text-xs'
                      onClick={() => {
                        window.location.href = `/api/auth/oauth/${encodeURIComponent(p.slug)}?mode=bind&redirect=/settings`;
                      }}
                    >
                      <OAuthProviderIcon
                        kind={p.kind}
                        name={p.name}
                        logoDataUrl={p.logoDataUrl}
                        className='h-3.5 w-3.5'
                      />
                      <span>{rebind ? `${t.rebind} ${p.name}` : `${t.bind} ${p.name}`}</span>
                    </Button>
                    {p.canEarnBonus && !rebind && (
                      <span className='text-muted-foreground text-[10px]'>
                        {t.bonusPerChannel.replace('{n}', String(p.signupBonusQuota))}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
