'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ShieldCheck, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { useI18n } from '@/components/i18n/i18n-provider';
import { OAuthProviderIcon } from '@/components/auth/oauth-provider-icon';
import type { PublicSiteConfig } from '@/services/settings';
import type { PublicOAuthProviderItem } from '@/services/oauth-providers';

export function SignInClient({ site }: { site: PublicSiteConfig }) {
  const { dict } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();
  const errorParam = searchParams.get('error');
  const initialRef = searchParams.get('ref') || '';

  const [inviteCode, setInviteCode] = useState(initialRef);
  const [showAdmin, setShowAdmin] = useState(false);
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminLoading, setAdminLoading] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);

  const providers: PublicOAuthProviderItem[] =
    site.oauthProviderList && site.oauthProviderList.length > 0
      ? site.oauthProviderList
      : [
          ...(site.oauthProviders.github
            ? [{ slug: 'github', name: 'GitHub', kind: 'github' as const, logoDataUrl: null }]
            : []),
          ...(site.oauthProviders.google
            ? [{ slug: 'google', name: 'Google', kind: 'google' as const, logoDataUrl: null }]
            : [])
        ];

  const startOAuth = (slug: string) => {
    const qs = new URLSearchParams();
    if (inviteCode.trim()) qs.set('ref', inviteCode.trim().toUpperCase());
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    window.location.href = `/api/auth/oauth/${encodeURIComponent(slug)}${suffix}`;
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminLoading(true);
    setAdminError(null);
    try {
      const res = await fetch('/api/auth/admin-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: adminEmail, password: adminPassword })
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setAdminError(data.error || 'Login failed');
      } else {
        router.push('/admin');
        router.refresh();
      }
    } catch {
      setAdminError('Network error');
    } finally {
      setAdminLoading(false);
    }
  };

  const errorMessage =
    errorParam === 'banned'
      ? dict.auth.errBanned
      : errorParam === 'invite_required'
        ? dict.auth.errInviteRequired
        : errorParam === 'github_account_too_new'
          ? `Your GitHub account must be at least ${site.githubMinAgeMonths} month(s) old to sign in.`
          : errorParam === 'github_already_linked'
            ? 'This GitHub account is already linked to another user (1:1 binding enforced).'
            : errorParam
              ? dict.auth.errOauthFailed
              : null;

  return (
    <div className='mx-auto max-w-md space-y-4 pt-4'>
      <Card>
        <CardHeader className='space-y-1 text-center'>
          <CardTitle className='text-xl'>{dict.auth.signInTitle}</CardTitle>
          <CardDescription>{dict.auth.signInSubtitle}</CardDescription>
        </CardHeader>
        <CardContent className='space-y-4'>
          {errorMessage && (
            <div className='border-destructive/40 bg-destructive/10 text-destructive flex items-start gap-2 rounded-lg border p-3 text-xs'>
              <AlertCircle className='mt-0.5 h-4 w-4 shrink-0' />
              <span>{errorMessage}</span>
            </div>
          )}

          {site.inviteEnabled && (
            <div className='space-y-1.5'>
              <Label htmlFor='invite-code' className='text-xs'>
                {dict.auth.inviteCodeLabel}{' '}
                <span className='text-muted-foreground'>
                  ({site.inviteOnlyMode ? dict.common.required : dict.common.optional})
                </span>
              </Label>
              <Input
                id='invite-code'
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                placeholder={dict.auth.inviteCodePlaceholder}
                className='font-mono uppercase'
                maxLength={16}
              />
              {site.inviteOnlyMode && (
                <p className='text-muted-foreground text-xs'>{dict.auth.inviteOnlyNotice}</p>
              )}
            </div>
          )}

          {/* Clean Icon + Text OAuth Buttons */}
          {providers.length > 0 ? (
            <div
              className={`grid gap-2.5 ${providers.length >= 2 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}
            >
              {providers.map((p) => (
                <Button
                  key={p.slug}
                  type='button'
                  variant='outline'
                  className='h-10 w-full cursor-pointer justify-center gap-2 font-medium'
                  onClick={() => startOAuth(p.slug)}
                >
                  <OAuthProviderIcon
                    kind={p.kind}
                    name={p.name}
                    logoDataUrl={p.logoDataUrl}
                    className='h-4 w-4'
                  />
                  <span className='truncate'>{p.name}</span>
                </Button>
              ))}
            </div>
          ) : (
            <p className='text-muted-foreground rounded-lg border border-dashed p-3 text-center text-xs'>
              {dict.auth.noProviders}
            </p>
          )}

          <p className='text-muted-foreground text-center text-[11px] leading-relaxed'>
            By signing in, you agree to our{' '}
            <Link href='/legal/terms' className='text-primary underline underline-offset-2'>
              Terms of Service
            </Link>
            ,{' '}
            <Link href='/legal/privacy' className='text-primary underline underline-offset-2'>
              Privacy Policy
            </Link>
            , and{' '}
            <Link href='/legal/aup' className='text-primary underline underline-offset-2'>
              Acceptable Use Policy
            </Link>
            .
          </p>

          <Separator />

          <div className='text-center'>
            <button
              type='button'
              onClick={() => setShowAdmin((v) => !v)}
              className='text-muted-foreground hover:text-foreground inline-flex cursor-pointer items-center gap-1.5 text-xs transition-colors'
            >
              <ShieldCheck className='h-3.5 w-3.5' />
              {dict.auth.adminSignInToggle}
            </button>
          </div>

          {showAdmin && (
            <form onSubmit={handleAdminLogin} className='space-y-3 pt-1'>
              {adminError && <p className='text-destructive text-xs'>{adminError}</p>}
              <div className='space-y-1'>
                <Label htmlFor='admin-email' className='text-xs'>
                  {dict.auth.adminEmail}
                </Label>
                <Input
                  id='admin-email'
                  type='email'
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  required
                />
              </div>
              <div className='space-y-1'>
                <Label htmlFor='admin-pass' className='text-xs'>
                  {dict.auth.adminPassword}
                </Label>
                <Input
                  id='admin-pass'
                  type='password'
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  required
                />
              </div>
              <Button type='submit' size='sm' className='w-full' disabled={adminLoading}>
                {adminLoading ? dict.common.loading : dict.auth.adminSignInBtn}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
