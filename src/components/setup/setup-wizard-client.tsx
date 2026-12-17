'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Copy,
  ExternalLink,
  Mail,
  Pencil,
  Plug,
  RefreshCw,
  Rocket,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Webhook
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { WizardStepper, type WizardStepItem } from '@/components/ui/wizard-stepper';
import { useI18n } from '@/components/i18n/i18n-provider';
import { RECOMMENDED_PFS_WEBHOOK_EVENTS } from '@/core/webhooks/events';

interface SetupSuffixDraft {
  upstreamSuffixId: string;
  suffix: string;
  suffixUnicode: string;
  source: 'official' | 'byos';
  visibility?: 'shared' | 'private';
  officialGrant?: boolean;
  enabled: boolean;
  maxPerUser: string;
  minLabelLength: number;
  maxLabelLength: number;
  externalNsForbidden: boolean;
  dnssecAvailable: boolean;
}

interface ConnectionDiagnostics {
  domainsEnabled: boolean;
  totalByosCount: number;
  activeByosCount: number;
  pendingByos: Array<{ fqdn: string; status: string }>;
  disabledActiveByos?: string[];
}

const DRAFT_STORAGE_KEY = 'pfsregistry_setup_draft_v2';

function isValidHttpUrl(v: string): boolean {
  if (!v.trim()) return true;
  try {
    const u = new URL(v.trim());
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

function isValidEmail(v: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
}

export function SetupWizardClient() {
  const { dict, fmt } = useI18n();
  const router = useRouter();

  const steps: WizardStepItem[] = useMemo(
    () => [
      { id: 'admin', label: 'Admin & Brand' },
      { id: 'pfs', label: 'PFS & Suffixes' },
      { id: 'webhook', label: 'Webhook', optional: true },
      { id: 'policy', label: 'Policies' },
      { id: 'smtp', label: 'SMTP Mail', optional: true },
      { id: 'review', label: 'Review' }
    ],
    []
  );

  const [step, setStep] = useState(0);
  const [completedSteps, setCompletedSteps] = useState<Set<number>>(new Set());
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Step 1: Admin & Brand
  const [adminName, setAdminName] = useState('Administrator');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminPasswordConfirm, setAdminPasswordConfirm] = useState('');
  const [brandName, setBrandName] = useState('PFS Registry');
  const [copyrightName, setCopyrightName] = useState('© PFS Registry. All rights reserved.');
  const [contactEmail, setContactEmail] = useState('');

  // Step 2: PFS BYOS API & Suffixes
  const [pfsApiBaseUrl, setPfsApiBaseUrl] = useState('https://s.eus');
  const [pfsApiToken, setPfsApiToken] = useState('');
  const [testingPfs, setTestingPfs] = useState(false);
  const [pfsTestedOk, setPfsTestedOk] = useState(false);
  const [pfsStatus, setPfsStatus] = useState<string | null>(null);
  const [pfsZeroSuffixWarning, setPfsZeroSuffixWarning] = useState(false);
  const [pfsDiagnostics, setPfsDiagnostics] = useState<ConnectionDiagnostics | null>(null);
  const [suffixes, setSuffixes] = useState<SetupSuffixDraft[]>([]);

  // Step 3: Webhook
  const [webhookUrl, setWebhookUrl] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [webhookId, setWebhookId] = useState('');
  const [provisioningWebhook, setProvisioningWebhook] = useState(false);
  const [testingWebhookSecret, setTestingWebhookSecret] = useState(false);
  const [conflictWebhookId, setConflictWebhookId] = useState<string | null>(null);
  const [webhookNotice, setWebhookNotice] = useState<string | null>(null);

  // Step 4: Policies & Links
  const [initialUserQuota, setInitialUserQuota] = useState('2');
  const [inviteEnabled, setInviteEnabled] = useState(true);
  const [inviteOnlyMode, setInviteOnlyMode] = useState(false);
  const [inviteRewardQuota, setInviteRewardQuota] = useState('1');
  const [homepageUrl, setHomepageUrl] = useState('');
  const [telegramUrl, setTelegramUrl] = useState('');
  const [forumUrl, setForumUrl] = useState('');

  // Step 5: SMTP
  const [smtpHost, setSmtpHost] = useState('');
  const [smtpPort, setSmtpPort] = useState('587');
  const [smtpSecure, setSmtpSecure] = useState(false);
  const [smtpUser, setSmtpUser] = useState('');
  const [smtpPass, setSmtpPass] = useState('');
  const [smtpFromEmail, setSmtpFromEmail] = useState('');
  const [smtpFromName, setSmtpFromName] = useState('');
  const [smtpTestRecipient, setSmtpTestRecipient] = useState('');
  const [testingSmtp, setTestingSmtp] = useState(false);
  const [smtpTestResult, setSmtpTestResult] = useState<{ ok: boolean; message: string } | null>(
    null
  );

  // Global submit state
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Hydrate default webhook URL & non-sensitive draft from sessionStorage
  useEffect(() => {
    if (typeof window === 'undefined') return;
    setWebhookUrl((prev) => prev || `${window.location.origin}/api/webhooks/pfs`);
    try {
      const raw = window.sessionStorage.getItem(DRAFT_STORAGE_KEY);
      if (!raw) return;
      const draft = JSON.parse(raw) as Record<string, unknown>;
      if (typeof draft.adminName === 'string') setAdminName(draft.adminName);
      if (typeof draft.adminEmail === 'string') setAdminEmail(draft.adminEmail);
      if (typeof draft.brandName === 'string') setBrandName(draft.brandName);
      if (typeof draft.copyrightName === 'string') setCopyrightName(draft.copyrightName);
      if (typeof draft.pfsApiBaseUrl === 'string') setPfsApiBaseUrl(draft.pfsApiBaseUrl);
      if (typeof draft.webhookUrl === 'string' && draft.webhookUrl) setWebhookUrl(draft.webhookUrl);
      if (typeof draft.initialUserQuota === 'string') setInitialUserQuota(draft.initialUserQuota);
      if (typeof draft.inviteEnabled === 'boolean') setInviteEnabled(draft.inviteEnabled);
      if (typeof draft.inviteOnlyMode === 'boolean') setInviteOnlyMode(draft.inviteOnlyMode);
      if (typeof draft.inviteRewardQuota === 'string')
        setInviteRewardQuota(draft.inviteRewardQuota);
      if (typeof draft.homepageUrl === 'string') setHomepageUrl(draft.homepageUrl);
      if (typeof draft.telegramUrl === 'string') setTelegramUrl(draft.telegramUrl);
      if (typeof draft.forumUrl === 'string') setForumUrl(draft.forumUrl);
      if (typeof draft.smtpHost === 'string') setSmtpHost(draft.smtpHost);
      if (typeof draft.smtpPort === 'string') setSmtpPort(draft.smtpPort);
      if (typeof draft.smtpSecure === 'boolean') setSmtpSecure(draft.smtpSecure);
      if (typeof draft.smtpUser === 'string') setSmtpUser(draft.smtpUser);
      if (typeof draft.smtpFromEmail === 'string') setSmtpFromEmail(draft.smtpFromEmail);
      if (typeof draft.smtpFromName === 'string') setSmtpFromName(draft.smtpFromName);
    } catch {
      // ignore corrupted draft
    }
  }, []);

  // Persist non-sensitive fields to sessionStorage so accidental refresh doesn't lose progress
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.sessionStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({
          adminName,
          adminEmail,
          brandName,
          copyrightName,
          pfsApiBaseUrl,
          webhookUrl,
          initialUserQuota,
          inviteEnabled,
          inviteOnlyMode,
          inviteRewardQuota,
          homepageUrl,
          telegramUrl,
          forumUrl,
          smtpHost,
          smtpPort,
          smtpSecure,
          smtpUser,
          smtpFromEmail,
          smtpFromName
        })
      );
    } catch {
      // ignore storage quota errors
    }
  }, [
    adminName,
    adminEmail,
    brandName,
    copyrightName,
    pfsApiBaseUrl,
    webhookUrl,
    initialUserQuota,
    inviteEnabled,
    inviteOnlyMode,
    inviteRewardQuota,
    homepageUrl,
    telegramUrl,
    forumUrl,
    smtpHost,
    smtpPort,
    smtpSecure,
    smtpUser,
    smtpFromEmail,
    smtpFromName
  ]);

  const validateStep = (idx: number): boolean => {
    const errs: Record<string, string> = {};

    if (idx === 0) {
      if (adminName.trim().length < 2) errs.adminName = 'Admin name must be at least 2 characters';
      if (!isValidEmail(adminEmail)) errs.adminEmail = 'Please enter a valid admin email';
      if (adminPassword.length < 8) errs.adminPassword = 'Password must be at least 8 characters';
      if (adminPassword !== adminPasswordConfirm) {
        errs.adminPasswordConfirm = 'Passwords do not match';
      }
      if (!brandName.trim()) errs.brandName = 'Brand name is required';
      if (!copyrightName.trim()) errs.copyrightName = 'Copyright text is required';
    } else if (idx === 1) {
      if (
        !pfsApiBaseUrl.trim() ||
        (pfsApiBaseUrl.trim() !== 'mock://local' && !isValidHttpUrl(pfsApiBaseUrl))
      ) {
        errs.pfsApiBaseUrl = 'Valid https:// or http:// PFS API Base URL is required';
      }
      if (pfsApiToken.trim().length < 8) {
        errs.pfsApiToken = 'PFS Bearer API token (mbt_...) is required';
      }
      if (!pfsTestedOk) {
        errs.pfsTest =
          'Please test the PFS connection first to verify credentials and load BYOS suffixes';
      }
      for (const s of suffixes) {
        if (s.maxPerUser.trim()) {
          const n = Number(s.maxPerUser);
          if (!Number.isInteger(n) || n < 1 || n > 1000) {
            errs.suffixes = `Per-user limit for .${s.suffixUnicode} must be an integer between 1 and 1000`;
            break;
          }
        }
      }
    } else if (idx === 2) {
      if (webhookUrl.trim() && !isValidHttpUrl(webhookUrl)) {
        errs.webhookUrl = 'Webhook URL must be a valid http(s):// URL';
      }
    } else if (idx === 3) {
      const q = Number(initialUserQuota);
      if (!Number.isInteger(q) || q < 0 || q > 1000) {
        errs.initialUserQuota = 'Initial user quota must be an integer between 0 and 1000';
      }
      const r = Number(inviteRewardQuota);
      if (!Number.isInteger(r) || r < 0 || r > 100) {
        errs.inviteRewardQuota = 'Invite reward quota must be an integer between 0 and 100';
      }
      if (!isValidHttpUrl(homepageUrl)) errs.homepageUrl = 'Must be a valid http(s):// URL';
      if (!isValidHttpUrl(telegramUrl)) errs.telegramUrl = 'Must be a valid http(s):// URL';
      if (!isValidHttpUrl(forumUrl)) errs.forumUrl = 'Must be a valid http(s):// URL';
    } else if (idx === 4) {
      // SMTP is optional — validate only if user started filling it in
      if (smtpHost.trim()) {
        const p = Number(smtpPort);
        if (!Number.isInteger(p) || p < 1 || p > 65535) {
          errs.smtpPort = 'SMTP port must be between 1 and 65535';
        }
        if (smtpFromEmail.trim() && !isValidEmail(smtpFromEmail)) {
          errs.smtpFromEmail = 'Please enter a valid From email address';
        }
      }
    }

    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      const firstMsg = Object.values(errs)[0];
      setError(firstMsg);
      toast.error(firstMsg);
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return false;
    }
    setError(null);
    return true;
  };

  const handleNext = () => {
    if (!validateStep(step)) return;
    setCompletedSteps((prev) => new Set(prev).add(step));
    if (step === 3 && !smtpTestRecipient && adminEmail) {
      setSmtpTestRecipient(adminEmail);
    }
    setStep((prev) => Math.min(prev + 1, steps.length - 1));
  };

  const handleBack = () => {
    setError(null);
    setFieldErrors({});
    setStep((prev) => Math.max(prev - 1, 0));
  };

  const handleTestPfs = async () => {
    if (!pfsApiBaseUrl.trim() || !pfsApiToken.trim()) {
      setError('Enter PFS API Base URL and Bearer token first');
      return;
    }
    setTestingPfs(true);
    setPfsStatus(null);
    setPfsZeroSuffixWarning(false);
    setError(null);
    setFieldErrors({});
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
        diagnostics?: ConnectionDiagnostics;
        suffixes?: Array<{
          id: string;
          suffix: string;
          suffixUnicode: string;
          source: 'official' | 'byos';
          visibility?: 'shared' | 'private';
          officialGrant?: boolean;
          enabled: boolean;
          minLabelLength: number;
          maxLabelLength: number;
          externalNsForbidden: boolean;
          dnssecAvailable: boolean;
        }>;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setPfsTestedOk(false);
        setPfsDiagnostics(null);
        setError(data.error || 'Failed to connect to PFS API');
      } else {
        setPfsTestedOk(true);
        const count = data.suffixCount ?? 0;
        setPfsStatus(fmt(dict.setup.connectionOk, { count }));
        setPfsZeroSuffixWarning(count === 0);
        setPfsDiagnostics(data.diagnostics ?? null);
        setSuffixes((prev) => {
          const prevMap = new Map(prev.map((p) => [p.upstreamSuffixId, p]));
          return (data.suffixes ?? []).map((s) => {
            const existing = prevMap.get(s.id);
            return {
              upstreamSuffixId: s.id,
              suffix: s.suffix,
              suffixUnicode: s.suffixUnicode,
              source: s.source,
              visibility: s.visibility ?? 'shared',
              officialGrant: s.officialGrant === true,
              enabled: existing ? existing.enabled : true,
              maxPerUser: existing ? existing.maxPerUser : '',
              minLabelLength: s.minLabelLength,
              maxLabelLength: s.maxLabelLength,
              externalNsForbidden: s.externalNsForbidden,
              dnssecAvailable: s.dnssecAvailable
            };
          });
        });
        toast.success('PFS API connected successfully');
      }
    } catch {
      setPfsTestedOk(false);
      setError('Network error while testing PFS connection.');
    } finally {
      setTestingPfs(false);
    }
  };

  const handleTestWebhookSecret = async () => {
    if (!webhookSecret.trim()) {
      setError('Paste your whsec_... signing secret first');
      return;
    }
    setTestingWebhookSecret(true);
    setError(null);
    try {
      const res = await fetch('/api/setup/test-webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ secret: webhookSecret.trim() })
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; secretPrefix?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || 'Webhook signing secret self-test failed');
      } else {
        setWebhookNotice(
          `Signature self-test passed (${data.secretPrefix ?? 'whsec_'}… verified with X-Comit-Signature HMAC-SHA256).`
        );
        toast.success('Webhook signing secret verified!');
      }
    } catch {
      setError('Network error during webhook self-test.');
    } finally {
      setTestingWebhookSecret(false);
    }
  };

  const handleProvisionWebhook = async () => {
    if (!webhookUrl.trim() || !isValidHttpUrl(webhookUrl)) {
      setError('Please enter a valid public HTTPS webhook callback URL');
      return;
    }
    setProvisioningWebhook(true);
    setError(null);
    setConflictWebhookId(null);
    setWebhookNotice(null);
    try {
      const res = await fetch('/api/setup/provision-webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          baseUrl: pfsApiBaseUrl.trim(),
          apiToken: pfsApiToken.trim(),
          webhookUrl: webhookUrl.trim(),
          events: [...RECOMMENDED_PFS_WEBHOOK_EVENTS]
        })
      });
      const data = (await res.json()) as {
        ok?: boolean;
        webhook?: { id: string; secret: string; url: string };
        error?: string;
        code?: string;
        details?: { existingWebhookId?: string };
      };
      if (!res.ok || !data.ok || !data.webhook) {
        if (data.code === 'webhook_already_registered' && data.details?.existingWebhookId) {
          setConflictWebhookId(data.details.existingWebhookId);
        }
        setError(data.error || 'Failed to register webhook on MyBlogs');
      } else {
        setWebhookId(data.webhook.id);
        setWebhookSecret(data.webhook.secret);
        setWebhookNotice(
          `Webhook registered (ID: ${data.webhook.id.slice(0, 8)}…). Signing secret captured automatically.`
        );
        toast.success('Webhook registered on MyBlogs!');
      }
    } catch {
      setError('Network error while registering webhook.');
    } finally {
      setProvisioningWebhook(false);
    }
  };

  const handleDeleteAndRollbackWebhook = async (targetId: string, reprovision: boolean) => {
    setProvisioningWebhook(true);
    setError(null);
    try {
      const res = await fetch('/api/setup/provision-webhook', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          baseUrl: pfsApiBaseUrl.trim(),
          apiToken: pfsApiToken.trim(),
          webhookId: targetId
        })
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || 'Failed to delete upstream webhook');
        return;
      }
      if (targetId === webhookId) {
        setWebhookId('');
        setWebhookSecret('');
      }
      setConflictWebhookId(null);
      setWebhookNotice('Previous upstream webhook removed.');
      if (reprovision) {
        setProvisioningWebhook(false);
        await handleProvisionWebhook();
        return;
      }
      toast.success('Upstream webhook rolled back');
    } catch {
      setError('Network error while deleting upstream webhook.');
    } finally {
      setProvisioningWebhook(false);
    }
  };

  const handleTestSmtp = async () => {
    if (!smtpHost.trim() || !smtpFromEmail.trim()) {
      setError('Enter SMTP Host and From Email before testing');
      return;
    }
    const targetEmail = (smtpTestRecipient || adminEmail).trim();
    if (!isValidEmail(targetEmail)) {
      setError('Enter a valid recipient email for the SMTP test');
      return;
    }
    setTestingSmtp(true);
    setSmtpTestResult(null);
    setError(null);
    try {
      const res = await fetch('/api/setup/test-smtp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          host: smtpHost.trim(),
          port: Number(smtpPort) || 587,
          secure: smtpSecure,
          user: smtpUser.trim(),
          pass: smtpPass,
          fromEmail: smtpFromEmail.trim(),
          fromName: smtpFromName.trim() || brandName.trim(),
          toEmail: targetEmail
        })
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; messageId?: string };
      if (!res.ok || !data.ok) {
        setSmtpTestResult({ ok: false, message: data.error || 'SMTP test failed' });
      } else {
        setSmtpTestResult({ ok: true, message: `Test email sent to ${targetEmail}` });
        toast.success('SMTP test email sent!');
      }
    } catch {
      setSmtpTestResult({ ok: false, message: 'Network error during SMTP test' });
    } finally {
      setTestingSmtp(false);
    }
  };

  const handleSubmit = async () => {
    // Re-validate all required steps before final atomic commit
    for (const idx of [0, 1, 2, 3, 4]) {
      if (!validateStep(idx)) {
        setStep(idx);
        return;
      }
    }

    setSubmitting(true);
    setError(null);
    try {
      const payload = {
        adminName: adminName.trim(),
        adminEmail: adminEmail.trim(),
        adminPassword,
        brandName: brandName.trim(),
        copyrightName: copyrightName.trim(),
        contactEmail: contactEmail.trim() || adminEmail.trim(),
        pfsApiBaseUrl: pfsApiBaseUrl.trim(),
        pfsApiToken: pfsApiToken.trim(),
        pfsWebhookSecret: webhookSecret.trim(),
        pfsWebhookId: webhookId.trim(),
        pfsWebhookUrl: webhookUrl.trim(),
        initialUserQuota: Number(initialUserQuota) || 2,
        inviteEnabled,
        inviteOnlyMode,
        inviteRewardQuota: Number(inviteRewardQuota) || 1,
        telegramUrl: telegramUrl.trim(),
        forumUrl: forumUrl.trim(),
        homepageUrl: homepageUrl.trim(),
        smtpHost: smtpHost.trim(),
        smtpPort: Number(smtpPort) || 587,
        smtpSecure,
        smtpUser: smtpUser.trim(),
        smtpPass,
        smtpFromEmail: smtpFromEmail.trim(),
        smtpFromName: smtpFromName.trim() || brandName.trim(),
        suffixes: suffixes.map((s) => ({
          upstreamSuffixId: s.upstreamSuffixId,
          suffix: s.suffix,
          suffixUnicode: s.suffixUnicode,
          source: s.source,
          visibility: s.visibility ?? 'shared',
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
        setError(data.error || 'Setup failed. Your form inputs have been preserved.');
      } else {
        if (typeof window !== 'undefined') {
          window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
        }
        toast.success('Setup completed!');
        router.push('/admin');
        router.refresh();
      }
    } catch {
      setError('Network error during setup. All inputs are preserved — you can retry safely.');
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

      <WizardStepper
        steps={steps}
        currentStep={step}
        completedSteps={completedSteps}
        onStepClick={(idx) => {
          setError(null);
          setFieldErrors({});
          setStep(idx);
        }}
      />

      {error && (
        <div className='border-destructive/40 bg-destructive/10 text-destructive flex items-start gap-2 rounded-xl border p-3.5 text-xs'>
          <AlertTriangle className='mt-0.5 h-4 w-4 shrink-0' />
          <span>{error}</span>
        </div>
      )}

      {/* Step 1: Admin Account & Brand */}
      {step === 0 && (
        <div className='space-y-4'>
          <Card>
            <CardHeader className='pb-3'>
              <CardTitle className='text-sm'>{dict.setup.sectionAdmin}</CardTitle>
              <CardDescription className='text-xs'>
                Create the initial administrator account for the control panel.
              </CardDescription>
            </CardHeader>
            <CardContent className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
              <div className='space-y-1'>
                <Label className='text-xs'>Admin Name *</Label>
                <Input
                  value={adminName}
                  onChange={(e) => setAdminName(e.target.value)}
                  aria-invalid={Boolean(fieldErrors.adminName)}
                />
                {fieldErrors.adminName && (
                  <p className='text-destructive text-[11px]'>{fieldErrors.adminName}</p>
                )}
              </div>
              <div className='space-y-1'>
                <Label className='text-xs'>{dict.auth.adminEmail} *</Label>
                <Input
                  type='email'
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  placeholder='admin@example.org'
                  aria-invalid={Boolean(fieldErrors.adminEmail)}
                />
                {fieldErrors.adminEmail && (
                  <p className='text-destructive text-[11px]'>{fieldErrors.adminEmail}</p>
                )}
              </div>
              <div className='space-y-1'>
                <Label className='text-xs'>{dict.auth.adminPassword} (min 8 chars) *</Label>
                <Input
                  type='password'
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  aria-invalid={Boolean(fieldErrors.adminPassword)}
                />
                {fieldErrors.adminPassword && (
                  <p className='text-destructive text-[11px]'>{fieldErrors.adminPassword}</p>
                )}
              </div>
              <div className='space-y-1'>
                <Label className='text-xs'>Confirm Password *</Label>
                <Input
                  type='password'
                  value={adminPasswordConfirm}
                  onChange={(e) => setAdminPasswordConfirm(e.target.value)}
                  aria-invalid={Boolean(fieldErrors.adminPasswordConfirm)}
                />
                {fieldErrors.adminPasswordConfirm && (
                  <p className='text-destructive text-[11px]'>{fieldErrors.adminPasswordConfirm}</p>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className='pb-3'>
              <CardTitle className='text-sm'>{dict.setup.sectionBrand}</CardTitle>
            </CardHeader>
            <CardContent className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
              <div className='space-y-1'>
                <Label className='text-xs'>{dict.setup.brandName} *</Label>
                <Input
                  value={brandName}
                  onChange={(e) => setBrandName(e.target.value)}
                  aria-invalid={Boolean(fieldErrors.brandName)}
                />
                {fieldErrors.brandName && (
                  <p className='text-destructive text-[11px]'>{fieldErrors.brandName}</p>
                )}
              </div>
              <div className='space-y-1'>
                <Label className='text-xs'>{dict.setup.copyrightName} *</Label>
                <Input
                  value={copyrightName}
                  onChange={(e) => setCopyrightName(e.target.value)}
                  aria-invalid={Boolean(fieldErrors.copyrightName)}
                />
                {fieldErrors.copyrightName && (
                  <p className='text-destructive text-[11px]'>{fieldErrors.copyrightName}</p>
                )}
              </div>
              <div className='space-y-1 sm:col-span-2'>
                <Label className='text-xs'>
                  Legal / Abuse Contact Email (auto-filled into Terms, Privacy, Domain &amp; AUP)
                </Label>
                <Input
                  type='email'
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder={adminEmail || 'legal@example.org'}
                />
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Step 2: PFS BYOS Connection & Suffixes */}
      {step === 1 && (
        <div className='space-y-4'>
          <Card>
            <CardHeader className='pb-3'>
              <CardTitle className='text-sm'>{dict.setup.sectionPfs}</CardTitle>
              <CardDescription className='text-xs'>
                Connect to your MyBlogs / PFS account via Bearer API Token. Only your owned BYOS and
                granted private suffixes will be imported.
              </CardDescription>
            </CardHeader>
            <CardContent className='space-y-3'>
              <div className='space-y-1'>
                <Label className='text-xs'>{dict.setup.pfsBaseUrl} *</Label>
                <Input
                  value={pfsApiBaseUrl}
                  onChange={(e) => {
                    setPfsApiBaseUrl(e.target.value);
                    setPfsTestedOk(false);
                  }}
                  placeholder='https://s.eus'
                />
                {fieldErrors.pfsApiBaseUrl && (
                  <p className='text-destructive text-[11px]'>{fieldErrors.pfsApiBaseUrl}</p>
                )}
              </div>
              <div className='space-y-1'>
                <Label className='text-xs'>{dict.setup.pfsToken} *</Label>
                <Input
                  type='password'
                  value={pfsApiToken}
                  onChange={(e) => {
                    setPfsApiToken(e.target.value);
                    setPfsTestedOk(false);
                  }}
                  placeholder='mbt_...'
                />
                {fieldErrors.pfsApiToken && (
                  <p className='text-destructive text-[11px]'>{fieldErrors.pfsApiToken}</p>
                )}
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
                  <span className='text-primary inline-flex items-center gap-1 text-xs font-medium'>
                    <CheckCircle2 className='h-3.5 w-3.5' />
                    {pfsStatus}
                  </span>
                )}
                {pfsZeroSuffixWarning && (
                  <div className='text-muted-foreground flex w-full flex-col gap-1 rounded-lg border p-2.5 text-[11px] leading-snug'>
                    <div className='flex items-start gap-1.5'>
                      <AlertTriangle className='mt-0.5 h-3.5 w-3.5 shrink-0' />
                      <span>{dict.setup.noSuffixesWarning}</span>
                    </div>
                    {pfsDiagnostics && !pfsDiagnostics.domainsEnabled && (
                      <div className='text-destructive'>
                        Upstream MyBlogs currently has the Domains module disabled.
                      </div>
                    )}
                    {pfsDiagnostics &&
                      pfsDiagnostics.disabledActiveByos &&
                      pfsDiagnostics.disabledActiveByos.length > 0 && (
                        <div className='text-destructive'>
                          Active BYOS domains currently disabled in MyBlogs suffix settings (
                          <code>enabled = false</code>):{' '}
                          <span className='font-mono font-medium'>
                            {pfsDiagnostics.disabledActiveByos.join(', ')}
                          </span>
                          . Please enable them in MyBlogs Admin → Suffixes.
                        </div>
                      )}
                    {pfsDiagnostics && pfsDiagnostics.pendingByos.length > 0 && (
                      <div>
                        Pending BYOS domains on this account:{' '}
                        {pfsDiagnostics.pendingByos
                          .map((p) => `${p.fqdn} (${p.status})`)
                          .join(', ')}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {suffixes.length > 0 && (
            <Card>
              <CardHeader className='pb-3'>
                <CardTitle className='text-sm'>{dict.setup.sectionSuffixes}</CardTitle>
                <CardDescription className='text-xs'>
                  Choose which authorized suffixes are open for user registration and optional
                  per-user limits.
                </CardDescription>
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
                        {s.officialGrant ? 'official grant' : s.source}
                      </Badge>
                      {s.visibility && (
                        <Badge variant='secondary' className='text-[10px]'>
                          {s.visibility}
                        </Badge>
                      )}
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
                            prev.map((item, i) => (i === idx ? { ...item, maxPerUser: val } : item))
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
        </div>
      )}

      {/* Step 3: Webhook Auto-Configuration */}
      {step === 2 && (
        <Card>
          <CardHeader className='pb-3'>
            <CardTitle className='flex items-center gap-2 text-sm'>
              <Webhook className='h-4 w-4' />
              Real-Time Webhook Sync (Optional)
            </CardTitle>
            <CardDescription className='text-xs'>
              Register this panel&apos;s callback URL on MyBlogs so domain status changes (suspend,
              activate, expire, renew, NS &amp; WHOIS updates) sync in real time.
            </CardDescription>
          </CardHeader>
          <CardContent className='space-y-4'>
            <div className='space-y-1.5'>
              <Label className='text-xs'>
                Public Webhook Callback URL (HTTPS required by MyBlogs)
              </Label>
              <div className='flex gap-2'>
                <Input
                  type='url'
                  value={webhookUrl}
                  onChange={(e) => setWebhookUrl(e.target.value)}
                  placeholder='https://registry.example.org/api/webhooks/pfs'
                  className='font-mono text-xs'
                />
                <Button
                  type='button'
                  variant='outline'
                  size='sm'
                  className='shrink-0 gap-1'
                  onClick={() => {
                    if (webhookUrl && typeof navigator !== 'undefined' && navigator.clipboard) {
                      void navigator.clipboard.writeText(webhookUrl.trim());
                      toast.success('Callback URL copied');
                    }
                  }}
                >
                  <Copy className='h-3.5 w-3.5' />
                  Copy
                </Button>
              </div>
              <div className='flex flex-wrap items-center gap-2 pt-1'>
                {pfsApiBaseUrl.startsWith('http') && (
                  <a
                    href={`${pfsApiBaseUrl.replace(/\/+$/, '')}/settings`}
                    target='_blank'
                    rel='noreferrer'
                    className='text-primary inline-flex items-center gap-1 text-xs font-medium underline underline-offset-2'
                  >
                    Open MyBlogs Settings → Webhooks
                    <ExternalLink className='h-3 w-3' />
                  </a>
                )}
                <span className='text-muted-foreground text-[11px]'>
                  (BYOS &amp; granted-suffix owners can create webhooks without Pro)
                </span>
              </div>
            </div>

            <div className='space-y-1.5 rounded-lg border p-2.5'>
              <div className='text-muted-foreground text-[11px] font-medium'>
                Recommended MyBlogs Webhook Events ({RECOMMENDED_PFS_WEBHOOK_EVENTS.length}):
              </div>
              <div className='flex flex-wrap gap-1'>
                {RECOMMENDED_PFS_WEBHOOK_EVENTS.map((ev) => (
                  <Badge key={ev} variant='secondary' className='font-mono text-[10px]'>
                    {ev}
                  </Badge>
                ))}
              </div>
            </div>

            <div className='flex flex-wrap items-center gap-2'>
              <Button
                type='button'
                variant='default'
                size='sm'
                disabled={provisioningWebhook || !pfsApiToken.trim()}
                onClick={() => void handleProvisionWebhook()}
                className='gap-1.5'
              >
                <RefreshCw className={`h-3.5 w-3.5 ${provisioningWebhook ? 'animate-spin' : ''}`} />
                {provisioningWebhook ? 'Registering…' : 'One-Click Register on MyBlogs'}
              </Button>

              {webhookId && (
                <Button
                  type='button'
                  variant='outline'
                  size='sm'
                  disabled={provisioningWebhook}
                  onClick={() => void handleDeleteAndRollbackWebhook(webhookId, false)}
                  className='gap-1.5'
                >
                  <Trash2 className='h-3.5 w-3.5' />
                  Rollback / Remove
                </Button>
              )}

              {conflictWebhookId && (
                <Button
                  type='button'
                  variant='destructive'
                  size='sm'
                  disabled={provisioningWebhook}
                  onClick={() => void handleDeleteAndRollbackWebhook(conflictWebhookId, true)}
                  className='gap-1.5'
                >
                  <RotateCcw className='h-3.5 w-3.5' />
                  Delete Existing &amp; Re-Register
                </Button>
              )}
            </div>

            {webhookNotice && (
              <div className='bg-muted/50 text-foreground flex items-center gap-2 rounded-lg border p-2.5 text-xs'>
                <CheckCircle2 className='text-primary h-4 w-4 shrink-0' />
                <span>{webhookNotice}</span>
              </div>
            )}

            <div className='space-y-1.5 border-t pt-3'>
              <Label className='text-xs'>
                Webhook Signing Secret (<code>whsec_...</code>) — paste from MyBlogs Settings →
                Webhooks
              </Label>
              <div className='flex gap-2'>
                <Input
                  type='password'
                  value={webhookSecret}
                  onChange={(e) => setWebhookSecret(e.target.value)}
                  placeholder='whsec_...'
                  className='font-mono text-xs'
                />
                <Button
                  type='button'
                  variant='outline'
                  size='sm'
                  disabled={testingWebhookSecret || !webhookSecret.trim()}
                  onClick={() => void handleTestWebhookSecret()}
                  className='shrink-0 gap-1.5'
                >
                  <ShieldCheck className='h-3.5 w-3.5' />
                  {testingWebhookSecret ? 'Verifying…' : 'Self-Test'}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Step 4: Policies & Community Links */}
      {step === 3 && (
        <div className='space-y-4'>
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

          <Card>
            <CardHeader className='pb-3'>
              <CardTitle className='text-sm'>Community &amp; Support Links (Optional)</CardTitle>
            </CardHeader>
            <CardContent className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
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
        </div>
      )}

      {/* Step 5: SMTP Email Settings */}
      {step === 4 && (
        <Card>
          <CardHeader className='pb-3'>
            <CardTitle className='flex items-center gap-2 text-sm'>
              <Mail className='h-4 w-4' />
              SMTP Email Notifications (Optional)
            </CardTitle>
            <CardDescription className='text-xs'>
              Configure outgoing SMTP for registration confirmations, expiry reminders, and account
              alerts. Leave blank to skip and configure later in Admin Settings.
            </CardDescription>
          </CardHeader>
          <CardContent className='space-y-4'>
            <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
              <div className='space-y-1'>
                <Label className='text-xs'>SMTP Host</Label>
                <Input
                  value={smtpHost}
                  onChange={(e) => setSmtpHost(e.target.value)}
                  placeholder='smtp.resend.com'
                />
              </div>
              <div className='space-y-1'>
                <Label className='text-xs'>SMTP Port</Label>
                <Input
                  type='number'
                  min={1}
                  max={65535}
                  value={smtpPort}
                  onChange={(e) => setSmtpPort(e.target.value)}
                />
              </div>
              <div className='space-y-1'>
                <Label className='text-xs'>SMTP Username</Label>
                <Input
                  value={smtpUser}
                  onChange={(e) => setSmtpUser(e.target.value)}
                  placeholder='resend / user@example.org'
                />
              </div>
              <div className='space-y-1'>
                <Label className='text-xs'>SMTP Password</Label>
                <Input
                  type='password'
                  value={smtpPass}
                  onChange={(e) => setSmtpPass(e.target.value)}
                />
              </div>
              <div className='space-y-1'>
                <Label className='text-xs'>From Email</Label>
                <Input
                  type='email'
                  value={smtpFromEmail}
                  onChange={(e) => setSmtpFromEmail(e.target.value)}
                  placeholder='noreply@example.org'
                />
              </div>
              <div className='space-y-1'>
                <Label className='text-xs'>From Name</Label>
                <Input
                  value={smtpFromName}
                  onChange={(e) => setSmtpFromName(e.target.value)}
                  placeholder={brandName || 'PFS Registry'}
                />
              </div>
            </div>

            <div className='flex items-center justify-between'>
              <Label className='text-xs'>Use Implicit TLS / SSL (port 465)</Label>
              <Switch checked={smtpSecure} onCheckedChange={setSmtpSecure} />
            </div>

            <div className='space-y-2 border-t pt-3'>
              <Label className='text-xs'>Send Test Email</Label>
              <div className='flex gap-2'>
                <Input
                  type='email'
                  value={smtpTestRecipient}
                  onChange={(e) => setSmtpTestRecipient(e.target.value)}
                  placeholder={adminEmail || 'test@example.org'}
                  className='text-xs'
                />
                <Button
                  type='button'
                  variant='outline'
                  size='sm'
                  disabled={testingSmtp || !smtpHost.trim()}
                  onClick={() => void handleTestSmtp()}
                  className='shrink-0 gap-1.5'
                >
                  <Mail className='h-3.5 w-3.5' />
                  {testingSmtp ? 'Sending…' : 'Test SMTP'}
                </Button>
              </div>
              {smtpTestResult && (
                <p
                  className={`text-xs ${
                    smtpTestResult.ok ? 'text-primary font-medium' : 'text-destructive'
                  }`}
                >
                  {smtpTestResult.message}
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Step 6: Review & Confirm */}
      {step === 5 && (
        <Card>
          <CardHeader className='pb-3'>
            <CardTitle className='text-sm'>Review &amp; Complete Initialization</CardTitle>
            <CardDescription className='text-xs'>
              Verify your configuration below. Initialization runs in a single atomic database
              transaction — if anything fails, no partial state is written.
            </CardDescription>
          </CardHeader>
          <CardContent className='divide-y text-xs'>
            <div className='flex items-start justify-between gap-2 py-2.5'>
              <div className='space-y-0.5'>
                <div className='font-medium'>1. Admin &amp; Brand</div>
                <div className='text-muted-foreground'>
                  {adminName} ({adminEmail}) · {brandName}
                </div>
              </div>
              <Button type='button' variant='ghost' size='sm' onClick={() => setStep(0)}>
                <Pencil className='mr-1 h-3 w-3' />
                Edit
              </Button>
            </div>

            <div className='flex items-start justify-between gap-2 py-2.5'>
              <div className='space-y-0.5'>
                <div className='font-medium'>2. PFS BYOS API &amp; Suffixes</div>
                <div className='text-muted-foreground font-mono'>{pfsApiBaseUrl}</div>
                <div className='text-muted-foreground'>
                  {suffixes.filter((s) => s.enabled).length} enabled / {suffixes.length} authorized
                  suffixes
                </div>
              </div>
              <Button type='button' variant='ghost' size='sm' onClick={() => setStep(1)}>
                <Pencil className='mr-1 h-3 w-3' />
                Edit
              </Button>
            </div>

            <div className='flex items-start justify-between gap-2 py-2.5'>
              <div className='space-y-0.5'>
                <div className='font-medium'>3. Webhook Sync</div>
                <div className='text-muted-foreground'>
                  {webhookSecret
                    ? `Configured (${webhookUrl || '/api/webhooks/pfs'})`
                    : 'Skipped (can configure later in Admin)'}
                </div>
              </div>
              <Button type='button' variant='ghost' size='sm' onClick={() => setStep(2)}>
                <Pencil className='mr-1 h-3 w-3' />
                Edit
              </Button>
            </div>

            <div className='flex items-start justify-between gap-2 py-2.5'>
              <div className='space-y-0.5'>
                <div className='font-medium'>4. Policies</div>
                <div className='text-muted-foreground'>
                  Initial quota: {initialUserQuota} · Invites:{' '}
                  {inviteEnabled ? (inviteOnlyMode ? 'Invite-only' : 'Open') : 'Disabled'} (+
                  {inviteRewardQuota})
                </div>
              </div>
              <Button type='button' variant='ghost' size='sm' onClick={() => setStep(3)}>
                <Pencil className='mr-1 h-3 w-3' />
                Edit
              </Button>
            </div>

            <div className='flex items-start justify-between gap-2 py-2.5'>
              <div className='space-y-0.5'>
                <div className='font-medium'>5. SMTP Email</div>
                <div className='text-muted-foreground'>
                  {smtpHost
                    ? `${smtpHost}:${smtpPort} (${smtpFromEmail || smtpUser})`
                    : 'Skipped (can configure later in Admin)'}
                </div>
              </div>
              <Button type='button' variant='ghost' size='sm' onClick={() => setStep(4)}>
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
          <Button type='button' onClick={handleNext} className='gap-1.5'>
            {steps[step]?.optional &&
            ((step === 2 && !webhookSecret) || (step === 4 && !smtpHost.trim()))
              ? 'Skip & Continue'
              : 'Next Step'}
            <ArrowRight className='h-4 w-4' />
          </Button>
        ) : (
          <Button
            type='button'
            size='lg'
            onClick={() => void handleSubmit()}
            disabled={submitting}
            className='gap-2'
          >
            <Rocket className='h-4 w-4' />
            {submitting ? dict.common.saving : dict.setup.completeSetup}
          </Button>
        )}
      </div>
    </div>
  );
}
