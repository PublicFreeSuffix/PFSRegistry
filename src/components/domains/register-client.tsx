'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Globe,
  MailWarning,
  Pencil,
  RefreshCw,
  ShieldCheck
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
import { WizardStepper, type WizardStepItem } from '@/components/ui/wizard-stepper';
import { useI18n } from '@/components/i18n/i18n-provider';
import { NS_PRESETS } from '@/core/validation/ns-presets';
import { nameserversSchema, whoisContactFieldsSchema } from '@/core/validation/domain';
import { EMPTY_WHOIS_FORM, WhoisFormFields, type WhoisFormValue } from './whois-form-fields';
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
  quotaTotal,
  disabledNsPresets = [],
  forumUrl = ''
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
  disabledNsPresets?: string[];
  forumUrl?: string;
}) {
  const { dict, fmt } = useI18n();
  const router = useRouter();

  const steps: WizardStepItem[] = useMemo(
    () => [
      { id: 'term', label: 'Domain & Term' },
      { id: 'holder', label: dict.register.stepHolder },
      { id: 'ns', label: dict.register.stepNs },
      { id: 'review', label: 'Review' }
    ],
    [dict.register.stepHolder, dict.register.stepNs]
  );

  const [step, setStep] = useState(0);
  const [completedSteps, setCompletedSteps] = useState<Set<number>>(new Set());

  // Step 1: Domain, availability & term
  const [years, setYears] = useState<number>(1);
  const [agreedTerms, setAgreedTerms] = useState(true);
  const [availabilityState, setAvailabilityState] = useState<'unknown' | 'available' | 'taken'>(
    'available'
  );
  const [checkingAvail, setCheckingAvail] = useState(false);

  // Step 2: WHOIS Holder
  const [contactList, setContactList] = useState<SavedContactItem[]>(contacts);
  const [holderMode, setHolderMode] = useState<'existing' | 'new'>(
    contacts.length > 0 ? 'existing' : 'new'
  );
  const [selectedContactId, setSelectedContactId] = useState(contacts[0]?.id ?? '');
  const [whoisForm, setWhoisForm] = useState<WhoisFormValue>({
    ...EMPTY_WHOIS_FORM,
    email: userEmail
  });
  const [whoisErrors, setWhoisErrors] = useState<Record<string, string>>({});

  // Step 3: Nameservers (default to first enabled preset, or 2 empty custom inputs)
  const [nameservers, setNameservers] = useState<string[]>(() => {
    const firstEnabled = NS_PRESETS.find((p) => !disabledNsPresets.includes(p.id));
    return firstEnabled ? [...firstEnabled.nameservers] : ['', ''];
  });
  const [nsError, setNsError] = useState<string | null>(null);

  // Submit & rollback recovery state
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [recoveryNotice, setRecoveryNotice] = useState<string | null>(null);

  // WHOIS verification confirm dialog (before final submit)
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [whoisAck, setWhoisAck] = useState(false);
  const noticeParts = useMemo(
    () => dict.register.whoisNoticeBody.split('{email}'),
    [dict.register.whoisNoticeBody]
  );

  const quotaExceeded = quotaUsed >= quotaTotal;
  const fqdn = `${label}.${suffix.suffixUnicode}`;

  const estimatedExpiry = useMemo(() => {
    const d = new Date();
    d.setFullYear(d.getFullYear() + years);
    return d.toISOString().slice(0, 10);
  }, [years]);

  const selectedContact = useMemo(
    () => contactList.find((c) => c.id === selectedContactId) ?? null,
    [contactList, selectedContactId]
  );

  // Email address that will receive the WHOIS verification email
  const whoisEmail = useMemo(
    () =>
      holderMode === 'existing'
        ? (contactList.find((c) => c.id === selectedContactId)?.email ?? userEmail)
        : whoisForm.email.trim() || userEmail,
    [holderMode, contactList, selectedContactId, whoisForm.email, userEmail]
  );

  const handleRecheckAvailability = async () => {
    setCheckingAvail(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ suffixId: suffix.id, label });
      const res = await fetch(`/api/domains/check?${qs.toString()}`);
      const data = (await res.json()) as { available?: boolean; reason?: string; error?: string };
      if (!res.ok) {
        setError(data.error || 'Failed to check domain availability');
      } else if (data.available) {
        setAvailabilityState('available');
        toast.success(`${fqdn} is available!`);
      } else {
        setAvailabilityState('taken');
        setError(`Domain ${fqdn} is no longer available (${data.reason ?? 'taken'}).`);
      }
    } catch {
      setError('Network error while checking domain availability.');
    } finally {
      setCheckingAvail(false);
    }
  };

  const validateStep = (idx: number): boolean => {
    setError(null);
    setErrorCode(null);

    if (idx === 0) {
      if (quotaExceeded) {
        setError(dict.register.quotaExceeded);
        return false;
      }
      if (availabilityState === 'taken') {
        setError(`Domain ${fqdn} is not available for registration.`);
        return false;
      }
      if (![1, 2, 3].includes(years)) {
        setError('Registration term must be 1 to 3 years.');
        return false;
      }
      if (!agreedTerms) {
        setError('Please accept the PFS / BYOS registration & acceptable use policy to continue.');
        return false;
      }
      return true;
    }

    if (idx === 1) {
      setWhoisErrors({});
      if (holderMode === 'existing') {
        if (!selectedContactId || !contactList.some((c) => c.id === selectedContactId)) {
          setError('Please select a saved WHOIS holder or switch to creating a new holder.');
          return false;
        }
        return true;
      }

      const parsed = whoisContactFieldsSchema.safeParse({
        firstName: whoisForm.firstName,
        lastName: whoisForm.lastName,
        email: whoisForm.email,
        country: whoisForm.country,
        province: whoisForm.province,
        city: whoisForm.city,
        address1: whoisForm.address1,
        address2: whoisForm.address2,
        phone: whoisForm.phone,
        fax: whoisForm.fax
      });

      if (!parsed.success) {
        const map: Record<string, string> = {};
        for (const issue of parsed.error.issues) {
          const key = String(issue.path[0] ?? '');
          if (key && !map[key]) map[key] = issue.message;
        }
        setWhoisErrors(map);
        setError(parsed.error.issues[0]?.message || 'Please check the highlighted WHOIS fields.');
        return false;
      }
      return true;
    }

    if (idx === 2) {
      setNsError(null);
      if (suffix.externalNsForbidden) return true;
      const cleaned = nameservers.map((n) => n.trim()).filter(Boolean);
      const parsed = nameserversSchema.safeParse(cleaned);
      if (!parsed.success) {
        const msg = parsed.error.issues[0]?.message || 'Please provide 2 to 4 valid nameservers.';
        setNsError(msg);
        setError(msg);
        return false;
      }
      return true;
    }

    return true;
  };

  const handleNext = () => {
    if (!validateStep(step)) return;
    setCompletedSteps((prev) => new Set(prev).add(step));
    setStep((prev) => Math.min(prev + 1, steps.length - 1));
  };

  const handleBack = () => {
    setError(null);
    setErrorCode(null);
    setStep((prev) => Math.max(prev - 1, 0));
  };

  const handleSubmit = async () => {
    for (const idx of [0, 1, 2]) {
      if (!validateStep(idx)) {
        setStep(idx);
        return;
      }
    }

    setSubmitting(true);
    setError(null);
    setErrorCode(null);
    setRecoveryNotice(null);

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
      const data = (await res.json()) as {
        error?: string;
        code?: string;
        details?: { createdContact?: SavedContactItem };
      };

      if (!res.ok) {
        setError(data.error || 'Registration failed');
        setErrorCode(data.code || null);

        // Compensation / Rollback aid: if a new WHOIS contact was created before upstream failed,
        // automatically reuse it so retrying does not create duplicate WHOIS contacts.
        if (data.details?.createdContact) {
          const created = data.details.createdContact;
          setContactList((prev) =>
            prev.some((c) => c.id === created.id) ? prev : [created, ...prev]
          );
          setHolderMode('existing');
          setSelectedContactId(created.id);
          setRecoveryNotice(
            `Your WHOIS holder (${created.handle}) was saved and automatically selected so retrying will reuse it without duplicates.`
          );
        }

        if (data.code === 'domain_taken' || data.code === 'domain_reserved') {
          setAvailabilityState('taken');
        }
      } else {
        toast.success(dict.register.successTitle);
        router.push('/domains');
        router.refresh();
      }
    } catch {
      setError('Network error while registering domain. Your form inputs have been preserved.');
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
        <Badge variant={availabilityState === 'taken' ? 'destructive' : 'outline'}>
          {availabilityState === 'taken' ? (
            'Unavailable'
          ) : (
            <>
              <CheckCircle2 className='mr-1 h-3 w-3' />
              Free
            </>
          )}
        </Badge>
      </div>

      <WizardStepper
        steps={steps}
        currentStep={step}
        completedSteps={completedSteps}
        onStepClick={(idx) => {
          setError(null);
          setStep(idx);
        }}
      />

      {quotaExceeded && (
        <div className='border-destructive/40 bg-destructive/10 text-destructive rounded-xl border p-3.5 text-xs'>
          {dict.register.quotaExceeded}
        </div>
      )}

      {recoveryNotice && (
        <div className='bg-muted/50 text-foreground flex items-start gap-2 rounded-xl border p-3 text-xs'>
          <ShieldCheck className='text-primary mt-0.5 h-4 w-4 shrink-0' />
          <span>{recoveryNotice}</span>
        </div>
      )}

      {error && (
        <div className='border-destructive/40 bg-destructive/10 text-destructive space-y-2 rounded-xl border p-3.5 text-xs'>
          <div className='flex items-start gap-2'>
            <AlertTriangle className='mt-0.5 h-4 w-4 shrink-0' />
            <span>{error}</span>
          </div>
          {(errorCode === 'domain_taken' || errorCode === 'domain_reserved') && (
            <div>
              <Link href='/' className='underline underline-offset-2 font-medium'>
                Search another available domain →
              </Link>
            </div>
          )}
        </div>
      )}

      {/* Step 1: Domain & Term */}
      {step === 0 && (
        <Card>
          <CardHeader className='pb-3'>
            <CardTitle className='text-sm'>{dict.register.yearsLabel}</CardTitle>
            <CardDescription className='text-xs'>
              Confirm domain availability and choose a registration period (1–3 years).
            </CardDescription>
          </CardHeader>
          <CardContent className='space-y-4'>
            <div className='bg-muted/30 flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-xs'>
              <div>
                <span className='text-muted-foreground'>Target domain: </span>
                <span className='font-mono font-semibold'>{fqdn}</span>
              </div>
              <Button
                type='button'
                variant='outline'
                size='sm'
                onClick={() => void handleRecheckAvailability()}
                disabled={checkingAvail}
                className='h-7 gap-1.5 text-xs'
              >
                <RefreshCw className={`h-3 w-3 ${checkingAvail ? 'animate-spin' : ''}`} />
                Re-check
              </Button>
            </div>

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

            <p className='text-muted-foreground text-xs'>
              Estimated expiration date:{' '}
              <span className='text-foreground font-mono font-medium'>{estimatedExpiry}</span>
            </p>

            <label className='flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 text-xs'>
              <Checkbox
                checked={agreedTerms}
                onCheckedChange={(checked) => setAgreedTerms(checked === true)}
                className='mt-0.5'
              />
              <span className='text-muted-foreground leading-relaxed'>
                I agree to the{' '}
                <Link
                  href='/legal/domain-registration'
                  target='_blank'
                  className='text-primary underline underline-offset-2'
                >
                  Domain Registration Agreement
                </Link>
                ,{' '}
                <Link
                  href='/legal/aup'
                  target='_blank'
                  className='text-primary underline underline-offset-2'
                >
                  Acceptable Use Policy
                </Link>
                , and{' '}
                <Link
                  href='/legal/privacy'
                  target='_blank'
                  className='text-primary underline underline-offset-2'
                >
                  Privacy Policy
                </Link>
                , and confirm that the WHOIS holder details I provide are accurate.
              </span>
            </label>
          </CardContent>
        </Card>
      )}

      {/* Step 2: WHOIS Holder */}
      {step === 1 && (
        <Card>
          <CardHeader className='pb-3'>
            <CardTitle className='text-sm'>{dict.register.stepHolder}</CardTitle>
            <CardDescription className='text-xs'>
              Select an existing WHOIS holder or register a new one. All required fields are
              validated before continuing.
            </CardDescription>
          </CardHeader>
          <CardContent className='space-y-4'>
            {contactList.length > 0 && (
              <div className='flex gap-2'>
                <Button
                  type='button'
                  size='sm'
                  variant={holderMode === 'existing' ? 'default' : 'outline'}
                  onClick={() => {
                    setHolderMode('existing');
                    setWhoisErrors({});
                  }}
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

            {holderMode === 'existing' && contactList.length > 0 ? (
              <div className='space-y-2'>
                <Label className='text-xs'>{dict.register.selectHolder}</Label>
                <Select
                  value={selectedContactId}
                  onValueChange={(val) => {
                    if (val) setSelectedContactId(val);
                  }}
                >
                  <SelectTrigger className='h-9 w-full text-xs'>
                    <SelectValue>
                      {selectedContact
                        ? `${selectedContact.handle} — ${selectedContact.firstName} ${selectedContact.lastName} (${selectedContact.email})`
                        : dict.register.selectHolder}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {contactList.map((c) => (
                      <SelectItem key={c.id} value={c.id} className='text-xs'>
                        {c.handle} — {c.firstName} {c.lastName} ({c.email})
                        {c.label ? ` [${c.label}]` : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <WhoisFormFields value={whoisForm} onChange={setWhoisForm} errors={whoisErrors} />
            )}
          </CardContent>
        </Card>
      )}

      {/* Step 3: Nameservers */}
      {step === 2 && (
        <Card>
          <CardHeader className='pb-3'>
            <CardTitle className='text-sm'>{dict.register.stepNs}</CardTitle>
            <CardDescription className='text-xs'>
              Pick a preset DNS provider or enter 2 to 4 custom authoritative nameservers.
            </CardDescription>
          </CardHeader>
          <CardContent className='space-y-3'>
            {suffix.externalNsForbidden ? (
              <p className='text-muted-foreground text-xs'>{dict.register.nsHostedNotice}</p>
            ) : (
              <>
                <NsEditor
                  nameservers={nameservers}
                  disabledPresets={disabledNsPresets}
                  onChange={(next) => {
                    setNameservers(next);
                    setNsError(null);
                  }}
                />
                {nsError && <p className='text-destructive text-xs'>{nsError}</p>}
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* Step 4: Review & Submit */}
      {step === 3 && (
        <Card>
          <CardHeader className='pb-3'>
            <CardTitle className='text-sm'>Review &amp; Confirm Registration</CardTitle>
            <CardDescription className='text-xs'>
              Double-check your domain details before submitting to the upstream PFS registry.
            </CardDescription>
          </CardHeader>
          <CardContent className='divide-y text-xs'>
            <div className='flex items-start justify-between gap-2 py-2.5'>
              <div className='space-y-0.5'>
                <div className='font-medium'>1. Domain &amp; Term</div>
                <div className='font-mono font-semibold'>{fqdn}</div>
                <div className='text-muted-foreground'>
                  {fmt(dict.register.yearOption, { years })} · Expires ~{estimatedExpiry}
                </div>
              </div>
              <Button type='button' variant='ghost' size='sm' onClick={() => setStep(0)}>
                <Pencil className='mr-1 h-3 w-3' />
                Edit
              </Button>
            </div>

            <div className='flex items-start justify-between gap-2 py-2.5'>
              <div className='space-y-0.5'>
                <div className='font-medium'>2. WHOIS Holder</div>
                {holderMode === 'existing' && selectedContact ? (
                  <div className='text-muted-foreground'>
                    {selectedContact.firstName} {selectedContact.lastName} ({selectedContact.email})
                    · <span className='font-mono'>{selectedContact.handle}</span>
                  </div>
                ) : (
                  <div className='text-muted-foreground'>
                    {whoisForm.firstName} {whoisForm.lastName} ({whoisForm.email}) ·{' '}
                    {whoisForm.city}, {whoisForm.province}, {whoisForm.country}
                  </div>
                )}
              </div>
              <Button type='button' variant='ghost' size='sm' onClick={() => setStep(1)}>
                <Pencil className='mr-1 h-3 w-3' />
                Edit
              </Button>
            </div>

            <div className='flex items-start justify-between gap-2 py-2.5'>
              <div className='space-y-0.5'>
                <div className='font-medium'>3. Nameservers</div>
                {suffix.externalNsForbidden ? (
                  <div className='text-muted-foreground'>Managed automatically by registry</div>
                ) : (
                  <div className='text-muted-foreground space-y-0.5 font-mono'>
                    {nameservers
                      .map((n) => n.trim())
                      .filter(Boolean)
                      .map((ns) => (
                        <div key={ns}>{ns}</div>
                      ))}
                  </div>
                )}
              </div>
              <Button type='button' variant='ghost' size='sm' onClick={() => setStep(2)}>
                <Pencil className='mr-1 h-3 w-3' />
                Edit
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Navigation Footer */}
      <div className='flex items-center justify-between gap-3 pt-1'>
        <Button
          type='button'
          variant='outline'
          onClick={handleBack}
          disabled={step === 0 || submitting}
          className='gap-1.5'
        >
          <ArrowLeft className='h-4 w-4' />
          {dict.common.back}
        </Button>

        {step < steps.length - 1 ? (
          <Button
            type='button'
            onClick={handleNext}
            disabled={quotaExceeded || availabilityState === 'taken'}
            className='gap-1.5'
          >
            Next Step
            <ArrowRight className='h-4 w-4' />
          </Button>
        ) : (
          <Button
            type='button'
            size='lg'
            onClick={() => {
              setWhoisAck(false);
              setConfirmOpen(true);
            }}
            disabled={submitting || quotaExceeded || availabilityState === 'taken'}
          >
            {submitting ? dict.register.registering : dict.register.submitBtn}
          </Button>
        )}
      </div>

      {/* WHOIS Verification Notice Dialog (shown before final submit) */}
      <Dialog
        open={confirmOpen}
        onOpenChange={(open) => {
          if (!open) setConfirmOpen(false);
        }}
      >
        <DialogContent className='sm:max-w-lg'>
          <DialogHeader>
            <DialogTitle className='flex items-center gap-2 text-base'>
              <MailWarning className='text-amber-600 h-4 w-4 dark:text-amber-400' />
              {dict.register.whoisNoticeTitle}
            </DialogTitle>
          </DialogHeader>

          <div className='bg-amber-500/[0.06] text-foreground space-y-2 rounded-lg border border-amber-500/40 p-3 text-xs'>
            <p className='leading-relaxed'>
              {noticeParts[0]}
              <span className='font-mono font-semibold'>{whoisEmail}</span>
              {noticeParts.slice(1).join('{email}')}
            </p>
            {forumUrl.trim() && (
              <a
                href={forumUrl.trim()}
                target='_blank'
                rel='noopener noreferrer'
                className='text-primary inline-flex items-center gap-1 font-medium underline underline-offset-2'
              >
                <ExternalLink className='h-3 w-3' />
                {dict.register.whoisNoticeForum}
              </a>
            )}
          </div>

          <label className='flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 text-xs'>
            <Checkbox
              checked={whoisAck}
              onCheckedChange={(checked) => setWhoisAck(checked === true)}
              className='mt-0.5'
            />
            <span className='text-muted-foreground leading-relaxed'>
              {dict.register.whoisNoticeAck}
            </span>
          </label>

          <DialogFooter>
            <Button
              type='button'
              variant='outline'
              onClick={() => setConfirmOpen(false)}
              disabled={submitting}
            >
              {dict.common.cancel}
            </Button>
            <Button
              type='button'
              disabled={!whoisAck || submitting}
              onClick={() => {
                setConfirmOpen(false);
                void handleSubmit();
              }}
            >
              {submitting ? dict.register.registering : dict.register.whoisNoticeConfirmBtn}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
