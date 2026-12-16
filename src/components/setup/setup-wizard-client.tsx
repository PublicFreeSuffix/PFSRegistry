'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Plug, Rocket } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useI18n } from '@/components/i18n/i18n-provider';

interface SetupSuffixDraft {
  upstreamSuffixId: string;
  suffix: string;
  suffixUnicode: string;
  source: 'official' | 'byos';
  enabled: boolean;
  maxPerUser: string;
  minLabelLength: number;
  maxLabelLength: number;
  externalNsForbidden: boolean;
  dnssecAvailable: boolean;
}

export function SetupWizardClient() {
  const { dict, fmt } = useI18n();
  const router = useRouter();

  const [adminName, setAdminName] = useState('Administrator');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  const [brandName, setBrandName] = useState('PFS Registry');
  const [copyrightName, setCopyrightName] = useState('© PFS Registry. All rights reserved.');
  const [telegramUrl, setTelegramUrl] = useState('');
  const [forumUrl, setForumUrl] = useState('');
  const [homepageUrl, setHomepageUrl] = useState('');

  const [pfsApiBaseUrl, setPfsApiBaseUrl] = useState('https://s.eus');
  const [pfsApiToken, setPfsApiToken] = useState('');
  const [testingPfs, setTestingPfs] = useState(false);
  const [pfsStatus, setPfsStatus] = useState<string | null>(null);

  const [suffixes, setSuffixes] = useState<SetupSuffixDraft[]>([]);

  const [initialUserQuota, setInitialUserQuota] = useState('2');
  const [inviteEnabled, setInviteEnabled] = useState(true);
  const [inviteOnlyMode, setInviteOnlyMode] = useState(false);
  const [inviteRewardQuota, setInviteRewardQuota] = useState('1');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleTestPfs = async () => {
    if (!pfsApiBaseUrl.trim() || !pfsApiToken.trim()) {
      toast.error('Enter PFS API Base URL and Bearer token first');
      return;
    }
    setTestingPfs(true);
    setPfsStatus(null);
    setError(null);
    try {
      const res = await fetch('/api/setup/test-pfs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          baseUrl: pfsApiBaseUrl.trim(),
          apiToken: pfsApiToken.trim()
        })
      });
      const data = (await res.json()) as {
        ok?: boolean;
        suffixCount?: number;
        suffixes?: Array<{
          id: string;
          suffix: string;
          suffixUnicode: string;
          source: 'official' | 'byos';
          enabled: boolean;
          minLabelLength: number;
          maxLabelLength: number;
          externalNsForbidden: boolean;
          dnssecAvailable: boolean;
        }>;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || 'Failed to connect to PFS API');
      } else {
        setPfsStatus(fmt(dict.setup.connectionOk, { count: data.suffixCount ?? 0 }));
        setSuffixes(
          (data.suffixes ?? []).map((s) => ({
            upstreamSuffixId: s.id,
            suffix: s.suffix,
            suffixUnicode: s.suffixUnicode,
            source: s.source,
            enabled: true,
            maxPerUser: '',
            minLabelLength: s.minLabelLength,
            maxLabelLength: s.maxLabelLength,
            externalNsForbidden: s.externalNsForbidden,
            dnssecAvailable: s.dnssecAvailable
          }))
        );
      }
    } catch {
      setError('Network error while testing PFS connection.');
    } finally {
      setTestingPfs(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const payload = {
        adminName,
        adminEmail,
        adminPassword,
        brandName,
        copyrightName,
        pfsApiBaseUrl,
        pfsApiToken,
        initialUserQuota: Number(initialUserQuota) || 2,
        inviteEnabled,
        inviteOnlyMode,
        inviteRewardQuota: Number(inviteRewardQuota) || 1,
        telegramUrl,
        forumUrl,
        homepageUrl,
        suffixes: suffixes.map((s) => ({
          upstreamSuffixId: s.upstreamSuffixId,
          suffix: s.suffix,
          suffixUnicode: s.suffixUnicode,
          source: s.source,
          enabled: s.enabled,
          maxPerUser: s.maxPerUser.trim() ? Number(s.maxPerUser) : null,
          minLabelLength: s.minLabelLength,
          maxLabelLength: s.maxLabelLength,
          externalNsForbidden: s.externalNsForbidden,
          dnssecAvailable: s.dnssecAvailable
        }))
      };

      const res = await fetch('/api/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setError(data.error || 'Setup failed');
      } else {
        toast.success('Setup completed!');
        router.push('/admin');
        router.refresh();
      }
    } catch {
      setError('Network error during setup.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className='space-y-5'>
      <div className='space-y-1 text-center'>
        <h1 className='text-2xl font-bold tracking-tight'>{dict.setup.title}</h1>
        <p className='text-muted-foreground text-xs'>{dict.setup.subtitle}</p>
      </div>

      {error && (
        <div className='border-destructive/40 bg-destructive/10 text-destructive rounded-xl border p-3.5 text-xs'>
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className='space-y-4'>
        {/* 1. Admin Account */}
        <Card>
          <CardHeader className='pb-3'>
            <CardTitle className='text-sm'>{dict.setup.sectionAdmin}</CardTitle>
          </CardHeader>
          <CardContent className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
            <div className='space-y-1'>
              <Label className='text-xs'>Name *</Label>
              <Input value={adminName} onChange={(e) => setAdminName(e.target.value)} required />
            </div>
            <div className='space-y-1'>
              <Label className='text-xs'>{dict.auth.adminEmail} *</Label>
              <Input
                type='email'
                value={adminEmail}
                onChange={(e) => setAdminEmail(e.target.value)}
                required
              />
            </div>
            <div className='space-y-1 sm:col-span-2'>
              <Label className='text-xs'>{dict.auth.adminPassword} (min 8 chars) *</Label>
              <Input
                type='password'
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                minLength={8}
                required
              />
            </div>
          </CardContent>
        </Card>

        {/* 2. Brand & Registry Links */}
        <Card>
          <CardHeader className='pb-3'>
            <CardTitle className='text-sm'>{dict.setup.sectionBrand}</CardTitle>
          </CardHeader>
          <CardContent className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
            <div className='space-y-1'>
              <Label className='text-xs'>{dict.setup.brandName} *</Label>
              <Input value={brandName} onChange={(e) => setBrandName(e.target.value)} required />
            </div>
            <div className='space-y-1'>
              <Label className='text-xs'>{dict.setup.copyrightName} *</Label>
              <Input
                value={copyrightName}
                onChange={(e) => setCopyrightName(e.target.value)}
                required
              />
            </div>
            <div className='space-y-1 sm:col-span-2'>
              <Label className='text-xs'>{dict.setup.homepageUrl}</Label>
              <Input
                type='url'
                value={homepageUrl}
                onChange={(e) => setHomepageUrl(e.target.value)}
                placeholder='https://example.org'
              />
            </div>
            <div className='space-y-1'>
              <Label className='text-xs'>{dict.setup.telegramUrl}</Label>
              <Input
                type='url'
                value={telegramUrl}
                onChange={(e) => setTelegramUrl(e.target.value)}
                placeholder='https://t.me/yourgroup'
              />
            </div>
            <div className='space-y-1'>
              <Label className='text-xs'>{dict.setup.forumUrl}</Label>
              <Input
                type='url'
                value={forumUrl}
                onChange={(e) => setForumUrl(e.target.value)}
                placeholder='https://forum.example.org'
              />
            </div>
          </CardContent>
        </Card>

        {/* 3. PFS BYOS API Connection */}
        <Card>
          <CardHeader className='pb-3'>
            <CardTitle className='text-sm'>{dict.setup.sectionPfs}</CardTitle>
          </CardHeader>
          <CardContent className='space-y-3'>
            <div className='space-y-1'>
              <Label className='text-xs'>{dict.setup.pfsBaseUrl} *</Label>
              <Input
                value={pfsApiBaseUrl}
                onChange={(e) => setPfsApiBaseUrl(e.target.value)}
                placeholder='https://s.eus'
                required
              />
            </div>
            <div className='space-y-1'>
              <Label className='text-xs'>{dict.setup.pfsToken} *</Label>
              <Input
                type='password'
                value={pfsApiToken}
                onChange={(e) => setPfsApiToken(e.target.value)}
                placeholder='mbt_...'
                required
              />
            </div>
            <div className='flex flex-wrap items-center gap-3'>
              <Button
                type='button'
                variant='outline'
                size='sm'
                onClick={() => void handleTestPfs()}
                disabled={testingPfs}
                className='gap-1.5'
              >
                <Plug className='h-3.5 w-3.5' />
                {testingPfs ? dict.common.loading : dict.setup.testConnection}
              </Button>
              {pfsStatus && (
                <span className='inline-flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400'>
                  <CheckCircle2 className='h-3.5 w-3.5' />
                  {pfsStatus}
                </span>
              )}
            </div>
          </CardContent>
        </Card>

        {/* 4. Suffixes */}
        {suffixes.length > 0 && (
          <Card>
            <CardHeader className='pb-3'>
              <CardTitle className='text-sm'>{dict.setup.sectionSuffixes}</CardTitle>
            </CardHeader>
            <CardContent className='divide-y'>
              {suffixes.map((s, idx) => (
                <div
                  key={s.upstreamSuffixId}
                  className='flex flex-wrap items-center justify-between gap-3 py-2.5'
                >
                  <div className='flex items-center gap-2'>
                    <Switch
                      checked={s.enabled}
                      onCheckedChange={(checked) => {
                        setSuffixes((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, enabled: checked } : item
                          )
                        );
                      }}
                    />
                    <span className='font-mono text-sm font-medium'>.{s.suffixUnicode}</span>
                    <Badge variant='outline' className='text-[10px]'>
                      {s.source}
                    </Badge>
                  </div>
                  <div className='flex items-center gap-2'>
                    <Label className='text-muted-foreground text-xs'>
                      {dict.setup.maxPerUser}:
                    </Label>
                    <Input
                      type='number'
                      min={1}
                      max={1000}
                      placeholder={dict.common.unlimited}
                      value={s.maxPerUser}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSuffixes((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, maxPerUser: val } : item
                          )
                        );
                      }}
                      className='h-8 w-24 text-xs'
                    />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {/* 5. Policies */}
        <Card>
          <CardHeader className='pb-3'>
            <CardTitle className='text-sm'>{dict.setup.sectionPolicies}</CardTitle>
          </CardHeader>
          <CardContent className='space-y-4'>
            <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
              <div className='space-y-1'>
                <Label className='text-xs'>{dict.setup.initialQuota}</Label>
                <Input
                  type='number'
                  min={0}
                  max={1000}
                  value={initialUserQuota}
                  onChange={(e) => setInitialUserQuota(e.target.value)}
                />
              </div>
              <div className='space-y-1'>
                <Label className='text-xs'>{dict.setup.inviteReward}</Label>
                <Input
                  type='number'
                  min={0}
                  max={100}
                  value={inviteRewardQuota}
                  onChange={(e) => setInviteRewardQuota(e.target.value)}
                />
              </div>
            </div>

            <div className='flex items-center justify-between'>
              <Label className='text-xs'>{dict.setup.inviteEnabled}</Label>
              <Switch checked={inviteEnabled} onCheckedChange={setInviteEnabled} />
            </div>

            <div className='flex items-center justify-between'>
              <Label className='text-xs'>{dict.setup.inviteOnly}</Label>
              <Switch checked={inviteOnlyMode} onCheckedChange={setInviteOnlyMode} />
            </div>
          </CardContent>
        </Card>

        <Button type='submit' size='lg' className='w-full gap-2' disabled={submitting}>
          <Rocket className='h-4 w-4' />
          {submitting ? dict.common.saving : dict.setup.completeSetup}
        </Button>
      </form>
    </div>
  );
}
