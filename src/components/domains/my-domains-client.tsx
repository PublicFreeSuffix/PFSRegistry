'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, CalendarClock, Globe, RefreshCw, Server, UserCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { useI18n } from '@/components/i18n/i18n-provider';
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
  quotaTotal
}: {
  initialDomains: UserDomainItem[];
  quotaUsed: number;
  quotaTotal: number;
}) {
  const { dict, fmt } = useI18n();
  const [domains, setDomains] = useState<UserDomainItem[]>(initialDomains);
  const [busyId, setBusyId] = useState<string | null>(null);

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
        <Badge className='bg-emerald-600/15 text-emerald-700 hover:bg-emerald-600/20 dark:text-emerald-400'>
          {dict.common.active}
        </Badge>
      );
    }
    if (status === 'suspended') {
      return <Badge variant='destructive'>{dict.common.suspended}</Badge>;
    }
    if (status === 'expired') {
      return (
        <Badge variant='outline' className='border-amber-500 text-amber-600'>
          {dict.common.expired}
        </Badge>
      );
    }
    return <Badge variant='secondary'>{dict.common.released}</Badge>;
  };

  return (
    <div className='space-y-5'>
      <div className='flex items-center justify-between'>
        <h1 className='text-lg font-bold tracking-tight'>{dict.domains.title}</h1>
        <Badge variant='secondary' className='font-mono text-xs'>
          {fmt(dict.home.quotaUsedOf, { used: quotaUsed, total: quotaTotal })}
        </Badge>
      </div>

      {domains.length === 0 ? (
        <Card>
          <CardContent className='space-y-3 py-10 text-center'>
            <Globe className='text-muted-foreground mx-auto h-8 w-8 opacity-60' />
            <p className='text-muted-foreground text-sm'>{dict.domains.empty}</p>
            <Link href='/'>
              <Button size='sm'>{dict.domains.registerFirst}</Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className='space-y-3'>
          {domains.map((domain) => (
            <Card key={domain.id}>
              <CardContent className='space-y-3 p-4'>
                <div className='flex flex-wrap items-center justify-between gap-2'>
                  <div className='flex items-center gap-2'>
                    <span className='font-mono text-sm font-bold'>{domain.fqdnUnicode}</span>
                    {statusBadge(domain.status)}
                  </div>
                  <div className='text-muted-foreground flex items-center gap-1 text-xs'>
                    <CalendarClock className='h-3.5 w-3.5' />
                    <span>
                      {dict.domains.expiresAt}: {new Date(domain.expiresAt).toLocaleDateString()}
                    </span>
                  </div>
                </div>

                {domain.status === 'suspended' && (
                  <div className='border-destructive/30 bg-destructive/10 text-destructive flex items-start gap-2 rounded-lg border p-2.5 text-xs'>
                    <AlertTriangle className='mt-0.5 h-3.5 w-3.5 shrink-0' />
                    <span>
                      {dict.domains.suspendedNotice}
                      {domain.suspendReason ? ` (${domain.suspendReason})` : ''}
                    </span>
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
                          · {domain.whois.firstName} {domain.whois.lastName} ({domain.whois.email})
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
                    title={domain.renewable ? dict.domains.renewBtn : dict.domains.renewNotEligible}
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
          ))}
        </div>
      )}

      {/* Edit Nameservers Dialog */}
      <Dialog open={Boolean(nsTarget)} onOpenChange={(open) => !open && setNsTarget(null)}>
        <DialogContent className='max-w-[520px]'>
          <DialogHeader>
            <DialogTitle className='text-base'>
              {dict.domains.editNsTitle} —{' '}
              <span className='font-mono'>{nsTarget?.fqdnUnicode}</span>
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveNs} className='space-y-4'>
            <NsEditor nameservers={nsDraft} onChange={setNsDraft} />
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
        <DialogContent className='max-w-sm'>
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
        <DialogContent className='max-h-[85vh] max-w-[560px] overflow-y-auto'>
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
