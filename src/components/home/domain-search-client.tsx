'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, CheckCircle2, Gift, Globe, Search, XCircle, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useI18n } from '@/components/i18n/i18n-provider';
import type { ShellUser } from '@/components/layout/narrow-shell';

export interface PublicSuffixItem {
  id: string;
  suffix: string;
  suffixUnicode: string;
  maxPerUser: number | null;
  minLabelLength: number;
  maxLabelLength: number;
  externalNsForbidden: boolean;
}

interface CheckResult {
  available: boolean;
  label: string;
  fqdn: string;
  fqdnUnicode: string;
  reason?: 'taken' | 'reserved';
  suffix: {
    id: string;
    suffix: string;
  };
}

export function DomainSearchClient({
  suffixes,
  user,
  totalRegisteredDomains = 0,
  inviteEnabled = false,
  inviteRewardQuota = 1
}: {
  suffixes: PublicSuffixItem[];
  user: ShellUser | null;
  totalRegisteredDomains?: number;
  inviteEnabled?: boolean;
  inviteRewardQuota?: number;
}) {
  const { dict, fmt, locale } = useI18n();
  const isZh = locale === 'zh-CN';
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [label, setLabel] = useState('');
  const [suffixId, setSuffixId] = useState(suffixes[0]?.id ?? '');
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CheckResult | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const selectedSuffix = suffixes.find((s) => s.id === suffixId) ?? suffixes[0];

  const handleCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = label.trim().toLowerCase();
    if (!cleaned || !suffixId) return;

    setChecking(true);
    setError(null);
    setResult(null);

    try {
      const qs = new URLSearchParams({ suffixId, label: cleaned });
      const res = await fetch(`/api/domains/check?${qs.toString()}`);
      const data = (await res.json()) as CheckResult & { error?: string };
      if (!res.ok) {
        setError(data.error || 'Failed to check availability');
      } else {
        setResult(data);
      }
    } catch {
      setError('Network error while checking domain availability.');
    } finally {
      setChecking(false);
    }
  };

  const goToRegister = () => {
    if (!result) return;
    const qs = new URLSearchParams({
      suffixId: result.suffix.id,
      label: result.label
    });
    if (!user) {
      router.push(`/auth/signin?next=${encodeURIComponent(`/register?${qs.toString()}`)}`);
      return;
    }
    router.push(`/register?${qs.toString()}`);
  };

  return (
    <div className='space-y-6'>
      {/* Hero section */}
      <section className='space-y-3 pt-4 text-center'>
        <div className='flex flex-wrap items-center justify-center gap-2'>
          <div className='bg-muted text-muted-foreground inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium'>
            <Sparkles className='h-3.5 w-3.5' />
            <span>{isZh ? '公益免费域名计划' : 'Free Public Domain Project'}</span>
          </div>
          <div className='bg-primary/10 text-primary inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-xs font-medium'>
            <Globe className='h-3.5 w-3.5' />
            <span>
              {isZh
                ? `已累计注册 ${totalRegisteredDomains.toLocaleString()} 个域名`
                : `${totalRegisteredDomains.toLocaleString()} Domains Registered`}
            </span>
          </div>
        </div>
        <h1 className='text-2xl font-bold tracking-tight sm:text-3xl'>{dict.home.heroTitle}</h1>
        <p className='text-muted-foreground mx-auto max-w-md text-sm'>{dict.home.heroSubtitle}</p>
      </section>

      {/* Quota banner for signed-in users */}
      {user && (
        <div className='bg-muted/50 space-y-2 rounded-xl border px-4 py-3 text-xs'>
          <div className='flex flex-wrap items-center justify-between gap-2'>
            <span className='text-muted-foreground font-medium'>{dict.home.quotaBanner}</span>
            <div className='flex items-center gap-2'>
              <Badge variant='secondary' className='font-mono'>
                {fmt(dict.home.quotaUsedOf, {
                  used: user.usedDomains,
                  total: user.domainQuota
                })}
              </Badge>
              <Link href='/domains' className='text-primary font-medium hover:underline'>
                {dict.nav.domains}
              </Link>
            </div>
          </div>
          {inviteEnabled && inviteRewardQuota > 0 && (
            <div className='text-muted-foreground flex flex-wrap items-center justify-between gap-2 border-t pt-2 text-[11px]'>
              <span className='inline-flex items-center gap-1.5'>
                <Gift className='text-primary h-3.5 w-3.5 shrink-0' />
                {isZh
                  ? `想要更多免费域名额度？每成功邀请 1 位好友，双方各得 +${inviteRewardQuota} 个额外额度。`
                  : `Need more free domain slots? Invite friends and both of you earn +${inviteRewardQuota} extra quota.`}
              </span>
              <Link
                href='/invites'
                className='text-primary inline-flex shrink-0 items-center gap-1 font-medium hover:underline'
              >
                {isZh ? '查看邀请奖励说明' : 'Invite & earn quota'}
                <ArrowRight className='h-3 w-3' />
              </Link>
            </div>
          )}
        </div>
      )}

      {/* Search form */}
      <Card>
        <CardContent className='p-4 sm:p-5'>
          {suffixes.length === 0 ? (
            <p className='text-muted-foreground py-4 text-center text-sm'>{dict.home.noSuffixes}</p>
          ) : (
            <form onSubmit={handleCheck} className='space-y-3'>
              <div className='flex flex-col gap-2 sm:flex-row'>
                <div className='flex flex-1 items-center rounded-lg border bg-background focus-within:ring-2 focus-within:ring-ring'>
                  <Input
                    ref={inputRef}
                    autoFocus
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    placeholder={dict.home.labelPlaceholder}
                    className='border-0 font-mono text-sm shadow-none focus-visible:ring-0'
                    autoCapitalize='none'
                    autoCorrect='off'
                    spellCheck={false}
                    maxLength={selectedSuffix?.maxLabelLength ?? 63}
                    required
                  />
                  <span className='text-muted-foreground select-none px-1 font-mono text-sm'>
                    .
                  </span>
                  <Select
                    value={suffixId}
                    onValueChange={(val) => {
                      if (val) {
                        setSuffixId(val);
                        setResult(null);
                      }
                    }}
                  >
                    <SelectTrigger
                      aria-label='Domain suffix'
                      className='h-9 border-0 bg-transparent pr-2 pl-1 font-mono text-sm font-medium shadow-none focus-visible:ring-0 dark:bg-transparent'
                    >
                      <SelectValue>{selectedSuffix?.suffixUnicode ?? ''}</SelectValue>
                    </SelectTrigger>
                    <SelectContent align='end'>
                      {suffixes.map((s) => (
                        <SelectItem key={s.id} value={s.id} className='font-mono text-xs'>
                          .{s.suffixUnicode}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <Button type='submit' disabled={checking || !label.trim()} className='sm:w-28'>
                  <Search className='mr-1.5 h-4 w-4' />
                  {checking ? dict.home.checking : dict.home.checkButton}
                </Button>
              </div>

              {/* Suffix pills quick-switch */}
              {suffixes.length > 1 && (
                <div className='flex flex-wrap items-center gap-1.5 pt-1'>
                  {suffixes.map((s) => (
                    <button
                      key={s.id}
                      type='button'
                      onClick={() => {
                        setSuffixId(s.id);
                        setResult(null);
                      }}
                      className={`rounded-md border px-2 py-0.5 font-mono text-xs transition-colors ${
                        s.id === suffixId
                          ? 'border-primary bg-primary/10 text-primary font-medium'
                          : 'text-muted-foreground hover:border-foreground/30'
                      }`}
                    >
                      .{s.suffixUnicode}
                    </button>
                  ))}
                </div>
              )}
            </form>
          )}
        </CardContent>
      </Card>

      {/* Error message */}
      {error && (
        <div className='border-destructive/40 bg-destructive/10 text-destructive rounded-xl border px-4 py-3 text-sm'>
          {error}
        </div>
      )}

      {/* Availability Result */}
      {result && (
        <Card
          className={
            result.available
              ? 'border-emerald-500/40 bg-emerald-500/5'
              : 'border-destructive/30 bg-destructive/5'
          }
        >
          <CardContent className='flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center sm:p-5'>
            <div className='flex items-start gap-3'>
              {result.available ? (
                <CheckCircle2 className='mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400' />
              ) : (
                <XCircle className='mt-0.5 h-5 w-5 shrink-0 text-destructive' />
              )}
              <div className='space-y-0.5'>
                <div className='flex flex-wrap items-center gap-1.5 text-sm font-semibold'>
                  <span className='font-mono'>{result.fqdnUnicode}</span>
                  <span>
                    {result.available
                      ? dict.home.availableTitle
                      : result.reason === 'reserved'
                        ? dict.home.reservedTitle
                        : dict.home.takenTitle}
                  </span>
                </div>
                <p className='text-muted-foreground text-xs'>
                  {result.available ? dict.home.availableDesc : dict.home.unavailableDesc}
                </p>
              </div>
            </div>

            {result.available && (
              <Button onClick={goToRegister} className='shrink-0 gap-1.5'>
                {user ? dict.home.registerNow : dict.nav.signIn}
                <ArrowRight className='h-4 w-4' />
              </Button>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
