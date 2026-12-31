'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CalendarClock,
  Check,
  Copy,
  ExternalLink,
  Globe,
  MailWarning,
  Plus,
  RefreshCw,
  Search,
  Server,
  ShieldBan,
  UserCheck,
  Globe2
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { useI18n } from '@/components/i18n/i18n-provider';
import { isWhoisUnverifiedSuspension } from '@/lib/whois-suspend';
import { NsEditor } from './ns-editor';
import { EMPTY_WHOIS_FORM, WhoisFormFields, type WhoisFormValue } from './whois-form-fields';

export interface UserDomainItem {
  id: string;
  fqdn: string;
  fqdnUnicode: string;
  status: 'active' | 'suspended' | 'expired' | 'released';
  nameservers: string[];
  externalNsForbidden: boolean;
  suspendReason: string | null;
  registeredAt: string;
  expiresAt: string;
  renewable: boolean;
  whois: {
    id: string;
    handle: string;
    label: string | null;
    firstName: string;
    lastName: string;
    email: string;
    country: string;
    province: string;
    city: string;
    address1: string | null;
    address2: string | null;
    phone: string | null;
    fax: string | null;
    verifiedAt: string | null;
  } | null;
}

export function MyDomainsClient({
  initialDomains,
  quotaUsed,
  quotaTotal,
  disabledNsPresets = [],
  forumUrl = ''
}: {
  initialDomains: UserDomainItem[];
  quotaUsed: number;
  quotaTotal: number;
  disabledNsPresets?: string[];
  forumUrl?: string;
}) {
  const { dict, fmt } = useI18n();
  const [domains, setDomains] = useState<UserDomainItem[]>(initialDomains);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'active' | 'suspended' | 'expired' | 'released'
  >('all');
  const [sortBy, setSortBy] = useState<'expires_asc' | 'newest' | 'name_asc'>('newest');

  const handleCopyFqdn = async (domain: UserDomainItem) => {
    try {
      await navigator.clipboard.writeText(domain.fqdnUnicode);
      setCopiedId(domain.id);
      toast.success(`${dict.common.copied}: ${domain.fqdnUnicode}`);
      setTimeout(() => setCopiedId((curr) => (curr === domain.id ? null : curr)), 1800);
    } catch {
      toast.error('Copy failed');
    }
  };

  const filteredDomains = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = domains.filter((d) => {
      if (statusFilter !== 'all' && d.status !== statusFilter) return false;
      if (!q) return true;
      return (
        d.fqdn.toLowerCase().includes(q) ||
        d.fqdnUnicode.toLowerCase().includes(q) ||
        d.nameservers.some((ns) => ns.toLowerCase().includes(q)) ||
        (d.whois?.handle.toLowerCase().includes(q) ?? false) ||
        (d.whois?.email.toLowerCase().includes(q) ?? false)
      );
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'expires_asc') {
        return new Date(a.expiresAt).getTime() - new Date(b.expiresAt).getTime();
      }
      if (sortBy === 'name_asc') {
        return a.fqdnUnicode.localeCompare(b.fqdnUnicode);
      }
      return new Date(b.registeredAt).getTime() - new Date(a.registeredAt).getTime();
    });
  }, [domains, searchQuery, statusFilter, sortBy]);

  const quotaPct = quotaTotal > 0 ? Math.min(100, Math.round((quotaUsed / quotaTotal) * 100)) : 0;
  const quotaRemaining = Math.max(0, quotaTotal - quotaUsed);

  // NS Dialog state
  const [nsTarget, setNsTarget] = useState<UserDomainItem | null>(null);
  const [nsDraft, setNsDraft] = useState<string[]>([]);
  const [nsSaving, setNsSaving] = useState(false);

  const [renewTarget, setRenewTarget] = useState<UserDomainItem | null>(null);

  // WHOIS Dialog state
  const [whoisTarget, setWhoisTarget] = useState<UserDomainItem | null>(null);
  const [whoisDraft, setWhoisDraft] = useState<WhoisFormValue>(EMPTY_WHOIS_FORM);
  const [whoisSaving, setWhoisSaving] = useState(false);

  const openNsDialog = (d: UserDomainItem) => {
    setNsTarget(d);
    setNsDraft(d.nameservers.length >= 2 ? [...d.nameservers] : ['', '']);
  };

  const openWhoisDialog = (d: UserDomainItem) => {
    setWhoisTarget(d);
    setWhoisDraft(
      d.whois
        ? {
            label: d.whois.label ?? '',
            firstName: d.whois.firstName,
            lastName: d.whois.lastName,
            email: d.whois.email,
            country: d.whois.country,
            province: d.whois.province,
            city: d.whois.city,
            address1: d.whois.address1 ?? '',
            address2: d.whois.address2 ?? '',
            phone: d.whois.phone ?? '',
            fax: d.whois.fax ?? ''
          }
        : EMPTY_WHOIS_FORM
    );
  };

  const handleRenew = (domain: UserDomainItem) => {
    if (!domain.renewable) return;
    setRenewTarget(domain);
  };

  const confirmRenew = async () => {
    if (!renewTarget) return;
    const domain = renewTarget;
    setBusyId(domain.id);
    try {
      const res = await fetch(`/api/domains/${domain.id}/renew`, { method: 'POST' });
      const data = (await res.json()) as { domain?: UserDomainItem; error?: string };
      if (!res.ok) {
        toast.error(data.error || 'Renewal failed');
      } else if (data.domain) {
        setDomains((prev) => prev.map((item) => (item.id === domain.id ? data.domain! : item)));
        toast.success(dict.domains.renewSuccess);
        setRenewTarget(null);
      }
    } catch {
      toast.error('Network error');
    } finally {
      setBusyId(null);
    }
  };

  const handleSyncDomain = async (domain: UserDomainItem) => {
    setBusyId(domain.id);
    try {
      const res = await fetch(`/api/domains/${domain.id}/sync`, { method: 'POST' });
      const data = (await res.json()) as { domain?: UserDomainItem; error?: string };
      if (!res.ok) {
        toast.error(data.error || 'Sync failed');
      } else if (data.domain) {
        setDomains((prev) => prev.map((item) => (item.id === domain.id ? data.domain! : item)));
        toast.success('Synced latest status from PFS');
      }
    } catch {
      toast.error('Network error');
    } finally {
      setBusyId(null);
    }
  };

  const handleResendWhois = async (domain: UserDomainItem) => {
    setBusyId(domain.id);
    try {
      const res = await fetch(`/api/domains/${domain.id}/whois/resend`, {
        method: 'POST'
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        toast.error(data.error || 'Failed to resend verification email');
      } else {
        toast.success('WHOIS verification email sent!');
      }
    } catch {
      toast.error('Network error');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveNs = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nsTarget) return;
    setNsSaving(true);
    try {
      const res = await fetch(`/api/domains/${nsTarget.id}/ns`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nameservers: nsDraft.map((s) => s.trim()).filter(Boolean)
        })
      });
      const data = (await res.json()) as { domain?: UserDomainItem; error?: string };
      if (!res.ok) {
        toast.error(data.error || 'Failed to update NS');
      } else if (data.domain) {
        setDomains((prev) => prev.map((item) => (item.id === nsTarget.id ? data.domain! : item)));
        toast.success(dict.domains.editNsSuccess);
        setNsTarget(null);
      }
    } catch {
      toast.error('Network error');
    } finally {
      setNsSaving(false);
    }
  };

  const handleSaveWhois = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!whoisTarget) return;
    setWhoisSaving(true);
    try {
      const res = await fetch(`/api/domains/${whoisTarget.id}/whois`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          label: whoisDraft.label || undefined,
          contact: {
            firstName: whoisDraft.firstName,
            lastName: whoisDraft.lastName,
            email: whoisDraft.email,
            country: whoisDraft.country,
            province: whoisDraft.province,
            city: whoisDraft.city,
            address1: whoisDraft.address1 || undefined,
            address2: whoisDraft.address2 || undefined,
            phone: whoisDraft.phone || undefined,
            fax: whoisDraft.fax || undefined
          }
        })
      });
      const data = (await res.json()) as { domain?: UserDomainItem; error?: string };
      if (!res.ok) {
        toast.error(data.error || 'Failed to update WHOIS holder');
      } else if (data.domain) {
        setDomains((prev) =>
          prev.map((item) => (item.id === whoisTarget.id ? data.domain! : item))
        );
        toast.success(dict.domains.editWhoisSuccess);
        setWhoisTarget(null);
      }
    } catch {
      toast.error('Network error');
    } finally {
      setWhoisSaving(false);
    }
  };

  const statusBadge = (status: UserDomainItem['status']) => {
    if (status === 'active') {
      return (
        <Badge variant='default' className='text-[11px]'>
          {dict.common.active}
        </Badge>
      );
    }
    if (status === 'suspended') {
      return (
        <Badge variant='destructive' className='text-[11px]'>
          {dict.common.suspended}
        </Badge>
      );
    }
    if (status === 'expired') {
      return (
        <Badge variant='outline' className='text-[11px]'>
          {dict.common.expired}
        </Badge>
      );
    }
    return (
      <Badge variant='secondary' className='text-[11px]'>
        {dict.common.released}
      </Badge>
    );
  };

  return (
    <div className='space-y-5'>
      {/* Header + Quota Bar */}
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <div>
          <h1 className='text-lg font-bold tracking-tight'>{dict.domains.title}</h1>
          <p className='text-muted-foreground text-xs'>
            {quotaRemaining > 0
              ? `${quotaRemaining} registration slot${quotaRemaining === 1 ? '' : 's'} available`
              : 'Quota full — invite friends to earn more domain slots'}
          </p>
        </div>
        <div className='flex items-center gap-2'>
          <Link href='/'>
            <Button size='sm' className='h-8 gap-1.5 text-xs'>
              <Plus className='h-3.5 w-3.5' />
              {dict.home.registerNow}
            </Button>
          </Link>
        </div>
      </div>

      {/* Quota Progress Strip */}
      <Card>
        <CardContent className='space-y-2 p-3.5'>
          <div className='flex items-center justify-between text-xs'>
            <span className='text-muted-foreground font-medium'>{dict.home.quotaBanner}</span>
            <span className='font-mono font-semibold'>
              {fmt(dict.home.quotaUsedOf, { used: quotaUsed, total: quotaTotal })}
            </span>
          </div>
          <div className='bg-muted h-1.5 w-full overflow-hidden rounded-full'>
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                quotaPct >= 100 ? 'bg-destructive' : 'bg-primary'
              }`}
              style={{ width: `${quotaPct}%` }}
            />
          </div>
        </CardContent>
      </Card>

      {/* Usage Notice */}
      <Card className='border-amber-500/40 bg-amber-500/[0.04]'>
        <CardContent className='space-y-2 p-3.5'>
          <div className='flex items-center gap-1.5'>
            <AlertTriangle className='h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400' />
            <span className='text-xs font-semibold text-amber-600 dark:text-amber-400'>
              {dict.domains.noticeTitle}
            </span>
          </div>
          <ul className='space-y-1.5'>
            <li className='flex items-start gap-2'>
              <MailWarning className='text-muted-foreground mt-0.5 h-3 w-3 shrink-0' />
              <span className='text-muted-foreground text-[11px] leading-relaxed'>
                {dict.domains.noticeItem1}
              </span>
            </li>
            <li className='flex items-start gap-2'>
              <Globe2 className='text-muted-foreground mt-0.5 h-3 w-3 shrink-0' />
              <span className='text-muted-foreground text-[11px] leading-relaxed'>
                {dict.domains.noticeItem2}
              </span>
            </li>
            <li className='flex items-start gap-2'>
              <ShieldBan className='text-muted-foreground mt-0.5 h-3 w-3 shrink-0' />
              <span className='text-muted-foreground text-[11px] leading-relaxed'>
                {dict.domains.noticeItem3}
              </span>
            </li>
          </ul>
        </CardContent>
      </Card>

      {domains.length === 0 ? (
        <Card>
          <CardContent className='space-y-3 py-12 text-center'>
            <Globe className='text-muted-foreground mx-auto h-8 w-8 opacity-60' />
            <p className='text-muted-foreground text-sm'>{dict.domains.empty}</p>
            <Link href='/'>
              <Button size='sm'>{dict.domains.registerFirst}</Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className='space-y-3'>
          {/* Search / Filter / Sort Bar */}
          <div className='flex flex-wrap items-center gap-2'>
            <div className='relative min-w-[200px] flex-1'>
              <Search className='text-muted-foreground pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5' />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder='Search domains, nameservers, WHOIS…'
                className='h-8 pl-8 text-xs'
              />
            </div>

            <Select
              value={statusFilter}
              onValueChange={(val) => {
                if (
                  val === 'all' ||
                  val === 'active' ||
                  val === 'suspended' ||
                  val === 'expired' ||
                  val === 'released'
                ) {
                  setStatusFilter(val);
                }
              }}
            >
              <SelectTrigger className='h-8 w-32 text-xs'>
                <SelectValue>
                  {statusFilter === 'all'
                    ? 'All status'
                    : statusFilter === 'active'
                      ? dict.common.active
                      : statusFilter === 'suspended'
                        ? dict.common.suspended
                        : statusFilter === 'expired'
                          ? dict.common.expired
                          : dict.common.released}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value='all' className='text-xs'>
                  All status
                </SelectItem>
                <SelectItem value='active' className='text-xs'>
                  {dict.common.active}
                </SelectItem>
                <SelectItem value='suspended' className='text-xs'>
                  {dict.common.suspended}
                </SelectItem>
                <SelectItem value='expired' className='text-xs'>
                  {dict.common.expired}
                </SelectItem>
                <SelectItem value='released' className='text-xs'>
                  {dict.common.released}
                </SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={sortBy}
              onValueChange={(val) => {
                if (val === 'expires_asc' || val === 'newest' || val === 'name_asc') {
                  setSortBy(val);
                }
              }}
            >
              <SelectTrigger className='h-8 w-36 text-xs'>
                <SelectValue>
                  {sortBy === 'newest'
                    ? 'Newest first'
                    : sortBy === 'expires_asc'
                      ? 'Expiring soon'
                      : 'Name (A–Z)'}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value='newest' className='text-xs'>
                  Newest first
                </SelectItem>
                <SelectItem value='expires_asc' className='text-xs'>
                  Expiring soon
                </SelectItem>
                <SelectItem value='name_asc' className='text-xs'>
                  Name (A–Z)
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          {filteredDomains.length === 0 ? (
            <Card>
              <CardContent className='text-muted-foreground py-8 text-center text-xs'>
                {dict.common.noData}
              </CardContent>
            </Card>
          ) : (
            filteredDomains.map((domain) => (
              <Card key={domain.id} className='transition-shadow hover:shadow-sm'>
                <CardContent className='space-y-3 p-4'>
                  <div className='flex flex-wrap items-center justify-between gap-2'>
                    <div className='flex items-center gap-2'>
                      <span className='font-mono text-sm font-bold'>{domain.fqdnUnicode}</span>
                      <button
                        type='button'
                        onClick={() => void handleCopyFqdn(domain)}
                        className='text-muted-foreground hover:text-foreground inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md transition-colors'
                        title={dict.common.copy}
                        aria-label={`Copy ${domain.fqdnUnicode}`}
                      >
                        {copiedId === domain.id ? (
                          <Check className='text-primary h-3.5 w-3.5' />
                        ) : (
                          <Copy className='h-3.5 w-3.5' />
                        )}
                      </button>
                      {domain.status === 'active' && (
                        <a
                          href={`https://${domain.fqdn}`}
                          target='_blank'
                          rel='noopener noreferrer'
                          className='text-muted-foreground hover:text-foreground inline-flex h-6 w-6 items-center justify-center rounded-md transition-colors'
                          title={`Open https://${domain.fqdn}`}
                          aria-label={`Open ${domain.fqdnUnicode}`}
                        >
                          <ExternalLink className='h-3.5 w-3.5' />
                        </a>
                      )}
                      {statusBadge(domain.status)}
                    </div>
                    <div className='text-muted-foreground flex items-center gap-1.5 text-xs'>
                      <CalendarClock className='h-3.5 w-3.5' />
                      <span className='font-mono'>
                        {dict.domains.expiresAt}: {new Date(domain.expiresAt).toLocaleDateString()}
                      </span>
                      {domain.renewable && (
                        <Badge variant='secondary' className='h-4 px-1.5 text-[10px]'>
                          Renewable
                        </Badge>
                      )}
                    </div>
                  </div>

                  {domain.status === 'suspended' && (
                    <div
                      className={`flex items-start gap-2 rounded-lg border p-2.5 text-xs ${
                        isWhoisUnverifiedSuspension(domain)
                          ? 'border-amber-500/40 bg-amber-500/[0.06] text-amber-700 dark:text-amber-400'
                          : 'border-destructive/30 bg-destructive/10 text-destructive'
                      }`}
                    >
                      <AlertTriangle className='mt-0.5 h-3.5 w-3.5 shrink-0' />
                      {isWhoisUnverifiedSuspension(domain) ? (
                        <div className='w-full space-y-2.5'>
                          <div className='flex flex-wrap items-center gap-1.5'>
                            <Badge variant='destructive' className='text-[10px]'>
                              {dict.domains.whoisSuspendBadge}
                            </Badge>
                            <span className='font-semibold'>{dict.domains.whoisSuspendTitle}</span>
                          </div>
                          <ol className='space-y-1.5'>
                            <li className='leading-relaxed'>
                              1.{' '}
                              {fmt(dict.domains.whoisSuspendStep1, {
                                email: domain.whois?.email ?? ''
                              })}
                            </li>
                            <li className='leading-relaxed'>2. {dict.domains.whoisSuspendStep2}</li>
                            <li className='leading-relaxed'>3. {dict.domains.whoisSuspendStep3}</li>
                          </ol>
                          <div className='flex flex-wrap items-center gap-3 pt-0.5'>
                            <button
                              type='button'
                              disabled={busyId === domain.id}
                              onClick={() => void handleResendWhois(domain)}
                              className='inline-flex cursor-pointer items-center gap-1 font-medium underline underline-offset-2 hover:opacity-80 disabled:opacity-50'
                            >
                              <MailWarning className='h-3 w-3' />
                              {dict.domains.whoisSuspendResend}
                            </button>
                            {forumUrl.trim() && (
                              <a
                                href={forumUrl.trim()}
                                target='_blank'
                                rel='noopener noreferrer'
                                className='inline-flex items-center gap-1 font-medium underline underline-offset-2 hover:opacity-80'
                              >
                                <ExternalLink className='h-3 w-3' />
                                {dict.domains.whoisSuspendForum}
                              </a>
                            )}
                          </div>
                        </div>
                      ) : (
                        <span>
                          {dict.domains.suspendedNotice}
                          {domain.suspendReason ? ` (${domain.suspendReason})` : ''}
                        </span>
                      )}
                    </div>
                  )}

                  <div className='bg-muted/40 space-y-1.5 rounded-lg p-3 text-xs'>
                    <div className='flex items-start gap-2'>
                      <Server className='text-muted-foreground mt-0.5 h-3.5 w-3.5 shrink-0' />
                      <div className='flex flex-wrap gap-1.5 font-mono'>
                        {domain.nameservers.map((ns) => (
                          <span
                            key={ns}
                            className='bg-background rounded border px-1.5 py-0.5 text-[11px]'
                          >
                            {ns}
                          </span>
                        ))}
                      </div>
                    </div>
                    {domain.whois && (
                      <div className='flex flex-wrap items-center justify-between gap-2 pt-1'>
                        <div className='flex items-center gap-2'>
                          <UserCheck className='text-muted-foreground h-3.5 w-3.5 shrink-0' />
                          <span className='text-muted-foreground'>
                            <strong className='text-foreground font-mono'>
                              {domain.whois.handle}
                            </strong>{' '}
                            · {domain.whois.firstName} {domain.whois.lastName} ({domain.whois.email}
                            )
                          </span>
                        </div>
                        {domain.whois.verifiedAt ? (
                          <Badge
                            variant='outline'
                            className='border-emerald-500/40 text-[10px] text-emerald-600 dark:text-emerald-400'
                          >
                            Verified
                          </Badge>
                        ) : (
                          <button
                            type='button'
                            disabled={busyId === domain.id}
                            onClick={() => void handleResendWhois(domain)}
                            className='text-[11px] font-medium text-amber-600 underline hover:opacity-80 dark:text-amber-400'
                          >
                            Unverified · Resend
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <div className='flex flex-wrap items-center gap-2 pt-1'>
                    <Button
                      size='sm'
                      variant={domain.renewable ? 'default' : 'outline'}
                      disabled={!domain.renewable || busyId === domain.id}
                      onClick={() => void handleRenew(domain)}
                      className='h-8 gap-1.5 text-xs'
                      title={
                        domain.renewable ? dict.domains.renewBtn : dict.domains.renewNotEligible
                      }
                    >
                      <RefreshCw className='h-3.5 w-3.5' />
                      {dict.domains.renewBtn}
                    </Button>

                    {!domain.externalNsForbidden && domain.status === 'active' && (
                      <Button
                        size='sm'
                        variant='outline'
                        onClick={() => openNsDialog(domain)}
                        className='h-8 text-xs'
                      >
                        {dict.domains.editNsTitle}
                      </Button>
                    )}

                    {domain.status !== 'released' && (
                      <>
                        <Button
                          size='sm'
                          variant='outline'
                          onClick={() => openWhoisDialog(domain)}
                          className='h-8 text-xs'
                        >
                          {dict.domains.editWhoisTitle}
                        </Button>
                        <Button
                          size='sm'
                          variant='ghost'
                          disabled={busyId === domain.id}
                          onClick={() => void handleSyncDomain(domain)}
                          className='h-8 gap-1 text-xs'
                        >
                          <RefreshCw className='h-3 w-3' />
                          {dict.domains.syncBtn}
                        </Button>
                      </>
                    )}
                  </div>

                  {!domain.renewable && domain.status === 'active' && (
                    <p className='text-muted-foreground text-[11px]'>
                      {dict.domains.renewNotEligible}
                    </p>
                  )}
                </CardContent>
              </Card>
            ))
          )}
        </div>
      )}

      {/* Edit Nameservers Dialog */}
      <Dialog open={Boolean(nsTarget)} onOpenChange={(open) => !open && setNsTarget(null)}>
        <DialogContent className='sm:max-w-xl'>
          <DialogHeader>
            <DialogTitle className='text-base'>
              {dict.domains.editNsTitle} —{' '}
              <span className='font-mono'>{nsTarget?.fqdnUnicode}</span>
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveNs} className='space-y-4'>
            <NsEditor
              nameservers={nsDraft}
              onChange={setNsDraft}
              disabledPresets={disabledNsPresets}
            />
            <DialogFooter>
              <Button type='button' variant='outline' onClick={() => setNsTarget(null)}>
                {dict.common.cancel}
              </Button>
              <Button type='submit' disabled={nsSaving}>
                {nsSaving ? dict.common.saving : dict.common.save}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Renew Confirmation Dialog */}
      <Dialog open={Boolean(renewTarget)} onOpenChange={(open) => !open && setRenewTarget(null)}>
        <DialogContent className='sm:max-w-md'>
          <DialogHeader>
            <DialogTitle className='text-base'>
              {dict.domains.renewBtn} —{' '}
              <span className='font-mono'>{renewTarget?.fqdnUnicode}</span>
            </DialogTitle>
          </DialogHeader>
          <p className='text-muted-foreground text-xs leading-relaxed'>
            {dict.domains.renewConfirm}
          </p>
          <DialogFooter>
            <Button
              type='button'
              variant='outline'
              size='sm'
              onClick={() => setRenewTarget(null)}
              disabled={busyId === renewTarget?.id}
            >
              {dict.common.cancel}
            </Button>
            <Button
              type='button'
              size='sm'
              onClick={() => void confirmRenew()}
              disabled={busyId === renewTarget?.id}
            >
              {busyId === renewTarget?.id ? dict.common.saving : dict.domains.renewBtn}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit WHOIS Holder Dialog */}
      <Dialog open={Boolean(whoisTarget)} onOpenChange={(open) => !open && setWhoisTarget(null)}>
        <DialogContent className='max-h-[88vh] overflow-y-auto sm:max-w-2xl'>
          <DialogHeader>
            <DialogTitle className='text-base'>
              {dict.domains.editWhoisTitle} —{' '}
              <span className='font-mono'>{whoisTarget?.fqdnUnicode}</span>
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveWhois} className='space-y-4'>
            <WhoisFormFields value={whoisDraft} onChange={setWhoisDraft} />
            <DialogFooter>
              <Button type='button' variant='outline' onClick={() => setWhoisTarget(null)}>
                {dict.common.cancel}
              </Button>
              <Button type='submit' disabled={whoisSaving}>
                {whoisSaving ? dict.common.saving : dict.common.save}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
