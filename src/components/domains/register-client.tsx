'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, CheckCircle2, Globe } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { useI18n } from '@/components/i18n/i18n-provider';
import { NS_PRESETS } from '@/core/validation/ns-presets';
import {
  EMPTY_WHOIS_FORM,
  WhoisFormFields,
  type WhoisFormValue
} from './whois-form-fields';
import { NsEditor } from './ns-editor';

export interface SavedContactItem {
  id: string;
  handle: string;
  label: string | null;
  firstName: string;
  lastName: string;
  email: string;
  country: string;
  province: string;
  city: string;
}

export function RegisterClient({
  suffix,
  label,
  contacts,
  userEmail,
  quotaUsed,
  quotaTotal
}: {
  suffix: {
    id: string;
    suffix: string;
    suffixUnicode: string;
    externalNsForbidden: boolean;
  };
  label: string;
  contacts: SavedContactItem[];
  userEmail: string;
  quotaUsed: number;
  quotaTotal: number;
}) {
  const { dict, fmt } = useI18n();
  const router = useRouter();

  const [years, setYears] = useState<number>(1);
  const [holderMode, setHolderMode] = useState<'existing' | 'new'>(
    contacts.length > 0 ? 'existing' : 'new'
  );
  const [selectedContactId, setSelectedContactId] = useState(contacts[0]?.id ?? '');
  const [whoisForm, setWhoisForm] = useState<WhoisFormValue>({
    ...EMPTY_WHOIS_FORM,
    email: userEmail
  });
  const [nameservers, setNameservers] = useState<string[]>([
    ...NS_PRESETS[0].nameservers
  ]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const quotaExceeded = quotaUsed >= quotaTotal;
  const fqdn = `${label}.${suffix.suffixUnicode}`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const payload = {
        suffixId: suffix.id,
        label,
        years,
        ...(suffix.externalNsForbidden
          ? {}
          : { nameservers: nameservers.map((n) => n.trim()).filter(Boolean) }),
        whois:
          holderMode === 'existing'
            ? { contactId: selectedContactId }
            : {
                label: whoisForm.label || undefined,
                contact: {
                  firstName: whoisForm.firstName,
                  lastName: whoisForm.lastName,
                  email: whoisForm.email,
                  country: whoisForm.country,
                  province: whoisForm.province,
                  city: whoisForm.city,
                  address1: whoisForm.address1 || undefined,
                  address2: whoisForm.address2 || undefined,
                  phone: whoisForm.phone || undefined,
                  fax: whoisForm.fax || undefined
                }
              }
      };

      const res = await fetch('/api/domains', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || 'Registration failed');
      } else {
        toast.success(dict.register.successTitle);
        router.push('/domains');
        router.refresh();
      }
    } catch {
      setError('Network error while registering domain.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className='space-y-5'>
      <div className='flex items-center justify-between'>
        <Link
          href='/'
          className='text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-xs font-medium'
        >
          <ArrowLeft className='h-3.5 w-3.5' />
          {dict.common.back}
        </Link>
        <Badge variant='secondary' className='font-mono text-xs'>
          {fmt(dict.home.quotaUsedOf, { used: quotaUsed, total: quotaTotal })}
        </Badge>
      </div>

      <div className='bg-muted/40 flex items-center justify-between rounded-xl border p-4'>
        <div className='flex items-center gap-2.5'>
          <Globe className='text-primary h-5 w-5' />
          <div>
            <div className='font-mono text-base font-bold'>{fqdn}</div>
            <div className='text-muted-foreground text-xs'>{dict.register.title}</div>
          </div>
        </div>
        <Badge variant='outline' className='text-emerald-600 dark:text-emerald-400'>
          <CheckCircle2 className='mr-1 h-3 w-3' />
          Free
        </Badge>
      </div>

      {quotaExceeded && (
        <div className='border-destructive/40 bg-destructive/10 text-destructive rounded-xl border p-3.5 text-sm'>
          {dict.register.quotaExceeded}
        </div>
      )}

      {error && (
        <div className='border-destructive/40 bg-destructive/10 text-destructive rounded-xl border p-3.5 text-sm'>
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className='space-y-4'>
        {/* Step 1: Term (1-3 years) */}
        <Card>
          <CardHeader className='pb-3'>
            <CardTitle className='text-sm'>{dict.register.yearsLabel}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className='grid grid-cols-3 gap-2'>
              {[1, 2, 3].map((y) => (
                <Button
                  key={y}
                  type='button'
                  variant={years === y ? 'default' : 'outline'}
                  onClick={() => setYears(y)}
                  className='w-full'
                >
                  {fmt(dict.register.yearOption, { years: y })}
                </Button>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Step 2: WHOIS Holder */}
        <Card>
          <CardHeader className='pb-3'>
            <CardTitle className='text-sm'>{dict.register.stepHolder}</CardTitle>
          </CardHeader>
          <CardContent className='space-y-4'>
            {contacts.length > 0 && (
              <div className='flex gap-2'>
                <Button
                  type='button'
                  size='sm'
                  variant={holderMode === 'existing' ? 'default' : 'outline'}
                  onClick={() => setHolderMode('existing')}
                >
                  {dict.register.holderModeExisting}
                </Button>
                <Button
                  type='button'
                  size='sm'
                  variant={holderMode === 'new' ? 'default' : 'outline'}
                  onClick={() => setHolderMode('new')}
                >
                  {dict.register.holderModeNew}
                </Button>
              </div>
            )}

            {holderMode === 'existing' && contacts.length > 0 ? (
              <div className='space-y-2'>
                <Label className='text-xs'>{dict.register.selectHolder}</Label>
                <select
                  value={selectedContactId}
                  onChange={(e) => setSelectedContactId(e.target.value)}
                  className='border-input bg-background flex h-9 w-full rounded-md border px-3 text-sm outline-none focus:ring-2 focus:ring-ring'
                >
                  {contacts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.handle} — {c.firstName} {c.lastName} ({c.email})
                      {c.label ? ` [${c.label}]` : ''}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <WhoisFormFields value={whoisForm} onChange={setWhoisForm} />
            )}
          </CardContent>
        </Card>

        {/* Step 3: Nameservers */}
        <Card>
          <CardHeader className='pb-3'>
            <CardTitle className='text-sm'>{dict.register.stepNs}</CardTitle>
          </CardHeader>
          <CardContent>
            {suffix.externalNsForbidden ? (
              <p className='text-muted-foreground text-xs'>
                {dict.register.nsHostedNotice}
              </p>
            ) : (
              <NsEditor nameservers={nameservers} onChange={setNameservers} />
            )}
          </CardContent>
        </Card>

        <Button
          type='submit'
          className='w-full'
          size='lg'
          disabled={submitting || quotaExceeded}
        >
          {submitting ? dict.register.registering : dict.register.submitBtn}
        </Button>
      </form>
    </div>
  );
}
