'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Check,
  Globe,
  Layers,
  Mail,
  Palette,
  Save,
  ShieldAlert,
  Users
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { useI18n } from '@/components/i18n/i18n-provider';
import { THEMES } from '@/components/themes/theme.config';
import { useThemeConfig } from '@/components/themes/active-theme';
import { AdminLogsTable } from './admin-logs-table';
import { AdminUsersTable, type AdminUserRow } from './admin-users-table';
import { AdminDomainsTable, type AdminDomainRow } from './admin-domains-table';
import { AdminSuffixesTable, type AdminSuffixRow } from './admin-suffixes-table';
import { AdminOAuthProvidersPanel } from './admin-oauth-providers';
import { AdminOAuthBindingsCard } from './admin-oauth-bindings';
import { NS_PRESETS } from '@/core/validation/ns-presets';

interface AdminSettingsData {
  appPublicUrl: string;
  brandName: string;
  copyrightName: string;
  contactEmail: string;
  uiTheme: string;
  gaId: string;
  pfsApiBaseUrl: string;
  pfsApiTokenMasked: string;
  pfsWebhookSecretMasked: string;
  pfsWebhookId: string;
  pfsWebhookUrl: string;
  initialUserQuota: number;
  inviteEnabled: boolean;
  inviteOnlyMode: boolean;
  inviteRewardQuota: number;
  telegramUrl: string;
  forumUrl: string;
  homepageUrl: string;
  oauthGithubClientId: string;
  oauthGithubClientSecretMasked: string;
  oauthGoogleClientId: string;
  oauthGoogleClientSecretMasked: string;
  requireGithubVerify: boolean;
  githubMinAgeMonths: number;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  smtpUser: string;
  smtpPassMasked: string;
  smtpFromEmail: string;
  smtpFromName: string;
  suspendedNameservers: string;
  disabledNsPresets?: string[];
}

export function AdminConsoleClient() {
  const { dict } = useI18n();
  const { setActiveTheme } = useThemeConfig();
  const [tab, setTab] = useState(() => {
    if (typeof window !== 'undefined') {
      const qsTab = new URLSearchParams(window.location.search).get('tab');
      if (qsTab && ['users', 'domains', 'suffixes', 'settings', 'logs'].includes(qsTab)) {
        return qsTab;
      }
    }
    return 'users';
  });

  const [usersRefreshKey, setUsersRefreshKey] = useState(0);
  const [domainsRefreshKey, setDomainsRefreshKey] = useState(0);
  const [syncingDomains, setSyncingDomains] = useState(false);

  const [kpi, setKpi] = useState({
    totalUsers: 0,
    bannedUsers: 0,
    activeDomains: 0,
    suspendedDomains: 0
  });

  const [suffixes, setSuffixes] = useState<AdminSuffixRow[]>([]);
  const [syncingSuffixes, setSyncingSuffixes] = useState(false);

  // Dialog states replacing browser confirm()/prompt()
  const [banTarget, setBanTarget] = useState<AdminUserRow | null>(null);
  const [banReasonInput, setBanReasonInput] = useState('');
  const [quotaTarget, setQuotaTarget] = useState<AdminUserRow | null>(null);
  const [quotaInput, setQuotaInput] = useState('');
  const [suspendTarget, setSuspendTarget] = useState<AdminDomainRow | null>(null);
  const [suspendReasonInput, setSuspendReasonInput] = useState('');
  const [suffixQuotaTarget, setSuffixQuotaTarget] = useState<AdminSuffixRow | null>(null);
  const [suffixQuotaInput, setSuffixQuotaInput] = useState('');
  const [dialogBusy, setDialogBusy] = useState(false);

  const [settings, setSettings] = useState<AdminSettingsData | null>(null);
  const [secretInputs, setSecretInputs] = useState({
    pfsApiToken: '',
    pfsWebhookSecret: '',
    oauthGithubClientSecret: '',
    oauthGoogleClientSecret: '',
    smtpPass: ''
  });
  const [savingSettings, setSavingSettings] = useState(false);
  const [provisioningWebhook, setProvisioningWebhook] = useState(false);
  const [testingWebhook, setTestingWebhook] = useState(false);
  const [conflictWebhookId, setConflictWebhookId] = useState<string | null>(null);
  const [testEmailTo, setTestEmailTo] = useState('');
  const [sendingTestEmail, setSendingTestEmail] = useState(false);

  const refreshUsers = useCallback(() => setUsersRefreshKey((k) => k + 1), []);
  const refreshDomains = useCallback(() => setDomainsRefreshKey((k) => k + 1), []);

  const loadSuffixes = useCallback(async () => {
    const res = await fetch('/api/admin/suffixes');
    if (res.ok) {
      const data = (await res.json()) as { suffixes: AdminSuffixRow[] };
      setSuffixes(data.suffixes);
    }
  }, []);

  const loadSettings = useCallback(async () => {
    const res = await fetch('/api/admin/settings');
    if (res.ok) {
      const data = (await res.json()) as { settings: AdminSettingsData };
      setSettings(data.settings);
    }
  }, []);

  // Preload KPI strip counts & suffixes on mount
  useEffect(() => {
    void loadSuffixes();
    void fetch('/api/admin/domains?pageSize=5')
      .then(
        (res) =>
          (res.ok ? res.json() : null) as Promise<{
            activeCount?: number;
            suspendedCount?: number;
          } | null>
      )
      .then((data) => {
        if (!data) return;
        setKpi((prev) => ({
          ...prev,
          activeDomains: data.activeCount ?? prev.activeDomains,
          suspendedDomains: data.suspendedCount ?? prev.suspendedDomains
        }));
      })
      .catch(() => {});
  }, [loadSuffixes]);

  useEffect(() => {
    if (tab === 'suffixes') void loadSuffixes();
    if (tab === 'settings') void loadSettings();
  }, [tab, loadSuffixes, loadSettings]);

  const handleBanToggle = async (u: AdminUserRow) => {
    if (!u.banned) {
      setBanTarget(u);
      setBanReasonInput('');
      return;
    }
    const res = await fetch(`/api/admin/users/${u.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'unban' })
    });
    if (!res.ok) {
      toast.error('Failed to unban user');
    } else {
      toast.success('User unbanned');
      refreshUsers();
    }
  };

  const confirmBanUser = async () => {
    if (!banTarget) return;
    setDialogBusy(true);
    try {
      const res = await fetch(`/api/admin/users/${banTarget.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'ban', reason: banReasonInput.trim() })
      });
      const data = (await res.json()) as { error?: string; suspendedDomainsCount?: number };
      if (!res.ok) {
        toast.error(data.error || 'Failed to ban user');
      } else {
        toast.success(`User banned (${data.suspendedDomainsCount ?? 0} domains suspended)`);
        setBanTarget(null);
        refreshUsers();
        refreshDomains();
      }
    } finally {
      setDialogBusy(false);
    }
  };

  const handleAdjustQuota = (u: AdminUserRow) => {
    setQuotaTarget(u);
    setQuotaInput(String(u.domainQuota));
  };

  const confirmAdjustQuota = async () => {
    if (!quotaTarget) return;
    const domainQuota = Number.parseInt(quotaInput, 10);
    if (!Number.isFinite(domainQuota) || domainQuota < 0) {
      toast.error('Please enter a valid non-negative integer');
      return;
    }
    setDialogBusy(true);
    try {
      const res = await fetch(`/api/admin/users/${quotaTarget.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'set_quota', domainQuota })
      });
      if (res.ok) {
        toast.success('Quota updated');
        setQuotaTarget(null);
        refreshUsers();
      } else {
        toast.error('Failed to update quota');
      }
    } finally {
      setDialogBusy(false);
    }
  };

  const handleDomainStatus = async (d: AdminDomainRow, status: 'active' | 'suspended') => {
    if (status === 'suspended') {
      setSuspendTarget(d);
      setSuspendReasonInput('');
      return;
    }
    const res = await fetch(`/api/admin/domains/${d.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status })
    });
    if (res.ok) {
      toast.success(`Domain ${status}`);
      refreshDomains();
    } else {
      toast.error('Failed to update domain');
    }
  };

  const confirmSuspendDomain = async () => {
    if (!suspendTarget) return;
    setDialogBusy(true);
    try {
      const res = await fetch(`/api/admin/domains/${suspendTarget.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'suspended',
          suspendReason: suspendReasonInput.trim() || undefined
        })
      });
      if (res.ok) {
        toast.success('Domain suspended');
        setSuspendTarget(null);
        refreshDomains();
      } else {
        toast.error('Failed to suspend domain');
      }
    } finally {
      setDialogBusy(false);
    }
  };

  const confirmSuffixQuota = async () => {
    if (!suffixQuotaTarget) return;
    const raw = suffixQuotaInput.trim();
    const parsed = raw ? Number.parseInt(raw, 10) : null;
    if (parsed !== null && (!Number.isFinite(parsed) || parsed < 1 || parsed > 1000)) {
      toast.error('Enter an integer between 1 and 1000, or leave blank for unlimited');
      return;
    }
    setDialogBusy(true);
    try {
      await handleUpdateSuffix(suffixQuotaTarget, { maxPerUser: parsed });
      setSuffixQuotaTarget(null);
    } finally {
      setDialogBusy(false);
    }
  };

  const handleSyncAllDomains = async () => {
    setSyncingDomains(true);
    try {
      const res = await fetch('/api/admin/domains/sync', { method: 'POST' });
      const data = (await res.json()) as {
        total?: number;
        updated?: number;
        failed?: number;
        error?: string;
      };
      if (!res.ok) {
        toast.error(data.error || 'Sync failed');
      } else {
        toast.success(
          `Synced ${data.total ?? 0} domain(s): ${data.updated ?? 0} updated, ${data.failed ?? 0} failed`
        );
        refreshDomains();
      }
    } finally {
      setSyncingDomains(false);
    }
  };

  const handleSyncSuffixes = async () => {
    setSyncingSuffixes(true);
    try {
      const res = await fetch('/api/admin/suffixes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'sync' })
      });
      const data = (await res.json()) as {
        imported?: number;
        updated?: number;
        disabled?: number;
        suffixes?: AdminSuffixRow[];
        error?: string;
      };
      if (!res.ok) {
        toast.error(data.error || 'Sync failed');
      } else {
        toast.success(
          `Synced: ${data.imported ?? 0} new, ${data.updated ?? 0} updated${data.disabled ? `, ${data.disabled} disabled` : ''}`
        );
        if (data.suffixes) setSuffixes(data.suffixes);
      }
    } finally {
      setSyncingSuffixes(false);
    }
  };

  const handleUpdateSuffix = async (
    s: AdminSuffixRow,
    patch: { enabled?: boolean; maxPerUser?: number | null }
  ) => {
    const res = await fetch(`/api/admin/suffixes/${s.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch)
    });
    if (res.ok) {
      toast.success(`Updated .${s.suffixUnicode}`);
      void loadSuffixes();
    } else {
      toast.error('Failed to update suffix');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSavingSettings(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          appPublicUrl: settings.appPublicUrl,
          brandName: settings.brandName,
          copyrightName: settings.copyrightName,
          contactEmail: settings.contactEmail,
          uiTheme: settings.uiTheme,
          gaId: settings.gaId,
          pfsApiBaseUrl: settings.pfsApiBaseUrl,
          pfsApiToken: secretInputs.pfsApiToken || undefined,
          pfsWebhookSecret: secretInputs.pfsWebhookSecret || undefined,
          pfsWebhookUrl: settings.pfsWebhookUrl || undefined,
          initialUserQuota: settings.initialUserQuota,
          inviteEnabled: settings.inviteEnabled,
          inviteOnlyMode: settings.inviteOnlyMode,
          inviteRewardQuota: settings.inviteRewardQuota,
          telegramUrl: settings.telegramUrl,
          forumUrl: settings.forumUrl,
          homepageUrl: settings.homepageUrl,
          oauthGithubClientId: settings.oauthGithubClientId,
          oauthGithubClientSecret: secretInputs.oauthGithubClientSecret || undefined,
          oauthGoogleClientId: settings.oauthGoogleClientId,
          oauthGoogleClientSecret: secretInputs.oauthGoogleClientSecret || undefined,
          requireGithubVerify: settings.requireGithubVerify,
          githubMinAgeMonths: settings.githubMinAgeMonths,
          smtpHost: settings.smtpHost,
          smtpPort: settings.smtpPort,
          smtpSecure: settings.smtpSecure,
          smtpUser: settings.smtpUser,
          smtpPass: secretInputs.smtpPass || undefined,
          smtpFromEmail: settings.smtpFromEmail,
          smtpFromName: settings.smtpFromName,
          suspendedNameservers: settings.suspendedNameservers,
          disabledNsPresets: settings.disabledNsPresets ?? []
        })
      });
      const data = (await res.json()) as {
        settings?: AdminSettingsData;
        webhookAligned?: boolean;
        webhookSynced?: boolean;
        webhookSyncWarning?: string | null;
        error?: string;
      };
      if (!res.ok) {
        toast.error(data.error || 'Failed to save settings');
      } else {
        if (data.settings) setSettings(data.settings);
        setSecretInputs({
          pfsApiToken: '',
          pfsWebhookSecret: '',
          oauthGithubClientSecret: '',
          oauthGoogleClientSecret: '',
          smtpPass: ''
        });
        if (data.webhookSynced) {
          toast.success(
            `${dict.admin.settingsSaved} — Upstream PFS webhook automatically re-synced to ${data.settings?.pfsWebhookUrl || 'the new System URL'}.`
          );
        } else if (data.webhookSyncWarning) {
          toast.success(dict.admin.settingsSaved);
          toast.warning(data.webhookSyncWarning);
        } else if (data.webhookAligned) {
          toast.success(
            `${dict.admin.settingsSaved} — Webhook URL aligned to ${data.settings?.pfsWebhookUrl || 'System URL'}.`
          );
        } else {
          toast.success(dict.admin.settingsSaved);
        }
      }
    } finally {
      setSavingSettings(false);
    }
  };

  const applyPublicUrlChange = (nextUrl: string) => {
    setSettings((prev) => {
      if (!prev) return prev;
      const trimmed = nextUrl.trim().replace(/\/+$/, '');
      const currentWebhook = prev.pfsWebhookUrl.trim().replace(/\/+$/, '');
      const shouldAlignWebhook =
        Boolean(trimmed) && (!currentWebhook || currentWebhook.endsWith('/api/webhooks/pfs'));
      return {
        ...prev,
        appPublicUrl: nextUrl,
        ...(shouldAlignWebhook ? { pfsWebhookUrl: `${trimmed}/api/webhooks/pfs` } : {})
      };
    });
  };

  const handleProvisionWebhook = async () => {
    if (!settings) return;
    const alignedFromPublicUrl = settings.appPublicUrl.trim()
      ? `${settings.appPublicUrl.trim().replace(/\/+$/, '')}/api/webhooks/pfs`
      : '';
    const targetUrl =
      settings.pfsWebhookUrl.trim() ||
      alignedFromPublicUrl ||
      (typeof window !== 'undefined' ? `${window.location.origin}/api/webhooks/pfs` : '');
    if (!targetUrl) {
      toast.error('Enter a public HTTPS Webhook URL first');
      return;
    }
    setProvisioningWebhook(true);
    setConflictWebhookId(null);
    try {
      const res = await fetch('/api/setup/provision-webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          baseUrl: settings.pfsApiBaseUrl.trim() || undefined,
          apiToken: secretInputs.pfsApiToken.trim() || undefined,
          webhookUrl: targetUrl
        })
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        code?: string;
        details?: { existingWebhookId?: string };
      };
      if (!res.ok || !data.ok) {
        if (data.code === 'webhook_already_registered' && data.details?.existingWebhookId) {
          setConflictWebhookId(data.details.existingWebhookId);
        }
        toast.error(data.error || 'Failed to register webhook');
      } else {
        toast.success('Webhook registered on MyBlogs and signing secret saved!');
        void loadSettings();
      }
    } finally {
      setProvisioningWebhook(false);
    }
  };

  const handleReplaceUpstreamWebhook = async (existingId: string) => {
    setProvisioningWebhook(true);
    try {
      const res = await fetch('/api/setup/provision-webhook', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ webhookId: existingId })
      });
      if (!res.ok) {
        toast.error('Failed to delete existing upstream webhook');
        return;
      }
      setConflictWebhookId(null);
      setProvisioningWebhook(false);
      await handleProvisionWebhook();
    } finally {
      setProvisioningWebhook(false);
    }
  };

  const handleSelfTestWebhook = async () => {
    setTestingWebhook(true);
    try {
      const res = await fetch('/api/setup/test-webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          secret: secretInputs.pfsWebhookSecret.trim() || undefined
        })
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; secretPrefix?: string };
      if (!res.ok || !data.ok) {
        toast.error(data.error || 'Webhook signature self-test failed');
      } else {
        toast.success(
          `Webhook signature self-test passed (${data.secretPrefix ?? 'whsec_'}…). Recorded in Logs.`
        );
      }
    } finally {
      setTestingWebhook(false);
    }
  };

  const handleTestWebhook = async () => {
    setTestingWebhook(true);
    try {
      const res = await fetch('/api/admin/webhook/test', { method: 'POST' });
      const data = (await res.json()) as { ok?: boolean; deliveryId?: string; error?: string };
      if (!res.ok || !data.ok) {
        toast.error(data.error || 'Failed to queue test webhook');
      } else {
        toast.success(
          `Test ping queued (delivery ${data.deliveryId?.slice(0, 8) ?? ''}). Check Logs tab.`
        );
      }
    } finally {
      setTestingWebhook(false);
    }
  };

  const handleSendTestEmail = async () => {
    if (!testEmailTo.trim()) return;
    setSendingTestEmail(true);
    try {
      const res = await fetch('/api/admin/settings/test-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: testEmailTo.trim() })
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        toast.error(data.error || 'Test email failed');
      } else {
        toast.success('Test email sent!');
      }
    } finally {
      setSendingTestEmail(false);
    }
  };

  const handleUserStats = useCallback((s: { totalUsers: number; bannedCount: number }) => {
    setKpi((prev) => ({ ...prev, totalUsers: s.totalUsers, bannedUsers: s.bannedCount }));
  }, []);

  const handleDomainStats = useCallback((s: { activeCount: number; suspendedCount: number }) => {
    setKpi((prev) => ({
      ...prev,
      activeDomains: s.activeCount,
      suspendedDomains: s.suspendedCount
    }));
  }, []);

  return (
    <div className='space-y-5'>
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <h1 className='text-lg font-bold tracking-tight'>{dict.admin.title}</h1>
      </div>

      {/* Overview KPI Strip */}
      <div className='grid grid-cols-2 gap-3 sm:grid-cols-4'>
        <Card>
          <CardContent className='flex items-center justify-between p-3.5'>
            <div>
              <div className='text-muted-foreground text-[11px] font-medium'>Total Users</div>
              <div className='font-mono text-xl font-bold'>{kpi.totalUsers}</div>
            </div>
            <span className='bg-primary/10 text-primary flex h-8 w-8 items-center justify-center rounded-lg'>
              <Users className='h-4 w-4' />
            </span>
          </CardContent>
        </Card>
        <Card>
          <CardContent className='flex items-center justify-between p-3.5'>
            <div>
              <div className='text-muted-foreground text-[11px] font-medium'>Active Domains</div>
              <div className='font-mono text-xl font-bold'>{kpi.activeDomains}</div>
            </div>
            <span className='bg-primary/10 text-primary flex h-8 w-8 items-center justify-center rounded-lg'>
              <Globe className='h-4 w-4' />
            </span>
          </CardContent>
        </Card>
        <Card>
          <CardContent className='flex items-center justify-between p-3.5'>
            <div>
              <div className='text-muted-foreground text-[11px] font-medium'>Enabled Suffixes</div>
              <div className='font-mono text-xl font-bold'>
                {suffixes.filter((s) => s.enabled).length} / {suffixes.length}
              </div>
            </div>
            <span className='bg-primary/10 text-primary flex h-8 w-8 items-center justify-center rounded-lg'>
              <Layers className='h-4 w-4' />
            </span>
          </CardContent>
        </Card>
        <Card>
          <CardContent className='flex items-center justify-between p-3.5'>
            <div>
              <div className='text-muted-foreground text-[11px] font-medium'>
                Suspended / Banned
              </div>
              <div className='font-mono text-xl font-bold'>
                {kpi.suspendedDomains} / {kpi.bannedUsers}
              </div>
            </div>
            <span className='bg-destructive/10 text-destructive flex h-8 w-8 items-center justify-center rounded-lg'>
              <ShieldAlert className='h-4 w-4' />
            </span>
          </CardContent>
        </Card>
      </div>

      <Tabs value={tab} onValueChange={setTab} className='space-y-4'>
        <TabsList className='grid w-full grid-cols-5'>
          <TabsTrigger value='users' className='text-xs'>
            {dict.admin.tabUsers}
          </TabsTrigger>
          <TabsTrigger value='domains' className='text-xs'>
            {dict.admin.tabDomains}
          </TabsTrigger>
          <TabsTrigger value='suffixes' className='text-xs'>
            {dict.admin.tabSuffixes}
          </TabsTrigger>
          <TabsTrigger value='settings' className='text-xs'>
            {dict.admin.tabSettings}
          </TabsTrigger>
          <TabsTrigger value='logs' className='text-xs'>
            {dict.admin.tabLogs}
          </TabsTrigger>
        </TabsList>

        {/* USERS TAB */}
        <TabsContent value='users' className='space-y-3'>
          <AdminUsersTable
            refreshKey={usersRefreshKey}
            onStats={handleUserStats}
            onAdjustQuota={(u) => handleAdjustQuota(u)}
            onBanToggle={(u) => void handleBanToggle(u)}
          />
        </TabsContent>

        {/* DOMAINS TAB */}
        <TabsContent value='domains' className='space-y-3'>
          <AdminDomainsTable
            refreshKey={domainsRefreshKey}
            syncingDomains={syncingDomains}
            onStats={handleDomainStats}
            onSyncAll={() => void handleSyncAllDomains()}
            onDomainStatus={(d, st) => void handleDomainStatus(d, st)}
          />
        </TabsContent>

        {/* SUFFIXES TAB */}
        <TabsContent value='suffixes' className='space-y-3'>
          <AdminSuffixesTable
            suffixes={suffixes}
            syncing={syncingSuffixes}
            onSync={() => void handleSyncSuffixes()}
            onToggleEnabled={(s, checked) => void handleUpdateSuffix(s, { enabled: checked })}
            onEditQuota={(s) => {
              setSuffixQuotaTarget(s);
              setSuffixQuotaInput(s.maxPerUser ? String(s.maxPerUser) : '');
            }}
          />
        </TabsContent>

        {/* SETTINGS TAB */}
        <TabsContent value='settings'>
          {settings && (
            <form onSubmit={handleSaveSettings} className='space-y-4'>
              <Card>
                <CardHeader className='pb-2'>
                  <CardTitle className='text-sm'>{dict.setup.sectionBrand}</CardTitle>
                </CardHeader>
                <CardContent className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
                  <div className='space-y-1 sm:col-span-2'>
                    <Label className='text-xs font-medium'>
                      System Public URL (Canonical Hostname / Origin)
                    </Label>
                    <div className='flex gap-2'>
                      <Input
                        type='url'
                        className='font-mono text-xs'
                        placeholder='https://nic.example.org (no trailing slash)'
                        value={settings.appPublicUrl ?? ''}
                        onChange={(e) => applyPublicUrlChange(e.target.value)}
                      />
                      <Button
                        type='button'
                        size='sm'
                        variant='outline'
                        className='shrink-0 text-xs'
                        onClick={() => {
                          if (typeof window !== 'undefined') {
                            applyPublicUrlChange(window.location.origin);
                          }
                        }}
                      >
                        Use Current URL
                      </Button>
                    </div>
                    <p className='text-muted-foreground text-[11px]'>
                      Authoritative public URL of this panel. Aligns OAuth callback URIs, PFS
                      webhooks, invite links, email CTA links, and SEO/LinkCard URLs behind reverse
                      proxies or Cloudflare Workers.
                    </p>
                  </div>
                  <div className='space-y-1'>
                    <Label className='text-xs'>{dict.setup.brandName}</Label>
                    <Input
                      value={settings.brandName}
                      onChange={(e) => setSettings({ ...settings, brandName: e.target.value })}
                    />
                  </div>
                  <div className='space-y-1'>
                    <Label className='text-xs'>Admin Contact / Abuse / Legal Email</Label>
                    <Input
                      type='email'
                      placeholder='admin@yourdomain.com'
                      value={settings.contactEmail ?? ''}
                      onChange={(e) => setSettings({ ...settings, contactEmail: e.target.value })}
                    />
                    <p className='text-muted-foreground text-[11px]'>
                      Receives abuse reports, contact inquiries, legal notices, and email replies.
                      Defaults to the administrator account email if left blank.
                    </p>
                  </div>
                  <div className='space-y-1'>
                    <Label className='text-xs'>{dict.setup.copyrightName}</Label>
                    <Input
                      value={settings.copyrightName}
                      onChange={(e) => setSettings({ ...settings, copyrightName: e.target.value })}
                    />
                  </div>
                  <div className='space-y-1 sm:col-span-2'>
                    <Label className='text-xs'>
                      {dict.setup.homepageUrl}{' '}
                      <span className='text-muted-foreground font-normal'>
                        ({dict.common.optional} — hidden if blank)
                      </span>
                    </Label>
                    <Input
                      placeholder='https://example.org (leave blank to hide)'
                      value={settings.homepageUrl}
                      onChange={(e) => setSettings({ ...settings, homepageUrl: e.target.value })}
                    />
                  </div>
                  <div className='space-y-1'>
                    <Label className='text-xs'>
                      {dict.setup.telegramUrl}{' '}
                      <span className='text-muted-foreground font-normal'>
                        ({dict.common.optional})
                      </span>
                    </Label>
                    <Input
                      placeholder='https://t.me/... (leave blank to hide)'
                      value={settings.telegramUrl}
                      onChange={(e) => setSettings({ ...settings, telegramUrl: e.target.value })}
                    />
                  </div>
                  <div className='space-y-1'>
                    <Label className='text-xs'>
                      {dict.setup.forumUrl}{' '}
                      <span className='text-muted-foreground font-normal'>
                        ({dict.common.optional})
                      </span>
                    </Label>
                    <Input
                      placeholder='https://forum.example.org (leave blank to hide)'
                      value={settings.forumUrl}
                      onChange={(e) => setSettings({ ...settings, forumUrl: e.target.value })}
                    />
                  </div>
                </CardContent>
              </Card>

              {/* Site-wide UI Theme & Google Analytics */}
              <Card>
                <CardHeader className='pb-2'>
                  <CardTitle className='flex items-center gap-1.5 text-sm'>
                    <Palette className='h-4 w-4' />
                    UI Theme &amp; Analytics
                  </CardTitle>
                </CardHeader>
                <CardContent className='space-y-4'>
                  <div className='space-y-2'>
                    <Label className='text-xs'>Site-Wide UI Theme Style (Live Preview)</Label>
                    <div className='grid grid-cols-2 gap-2 sm:grid-cols-5'>
                      {THEMES.map((t) => {
                        const selected = (settings.uiTheme || 'vercel') === t.value;
                        return (
                          <button
                            key={t.value}
                            type='button'
                            onClick={() => {
                              setSettings({ ...settings, uiTheme: t.value });
                              setActiveTheme(t.value);
                            }}
                            className={`flex cursor-pointer items-center justify-between rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                              selected
                                ? 'border-primary bg-primary/10 text-primary'
                                : 'bg-background hover:bg-muted text-foreground'
                            }`}
                          >
                            <span className='truncate'>{t.name}</span>
                            {selected && <Check className='h-3.5 w-3.5 shrink-0' />}
                          </button>
                        );
                      })}
                    </div>
                    <p className='text-muted-foreground text-[11px]'>
                      Click any theme to preview immediately, then click Save at the bottom to apply
                      site-wide for all visitors.
                    </p>
                  </div>

                  <div className='space-y-1 border-t pt-3'>
                    <Label className='flex items-center gap-1.5 text-xs'>
                      <BarChart3 className='h-3.5 w-3.5' />
                      Google Tag / GA4 Measurement ID (optional)
                    </Label>
                    <Input
                      className='max-w-sm font-mono text-xs'
                      placeholder='G-XXXXXXXXXX / GTM-XXXXXXX'
                      value={settings.gaId ?? ''}
                      onChange={(e) => setSettings({ ...settings, gaId: e.target.value.trim() })}
                    />
                    <p className='text-muted-foreground text-[11px]'>
                      Leave blank to disable. Google Analytics hosts (googletagmanager.com &amp;
                      google-analytics.com) are automatically allowed by the default CSP header.
                    </p>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className='pb-2'>
                  <CardTitle className='text-sm'>{dict.setup.sectionPolicies}</CardTitle>
                </CardHeader>
                <CardContent className='space-y-3'>
                  <div className='grid grid-cols-2 gap-3'>
                    <div className='space-y-1'>
                      <Label className='text-xs'>{dict.setup.initialQuota}</Label>
                      <Input
                        type='number'
                        min={0}
                        value={settings.initialUserQuota}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            initialUserQuota: Number(e.target.value)
                          })
                        }
                      />
                    </div>
                    <div className='space-y-1'>
                      <Label className='text-xs'>{dict.setup.inviteReward}</Label>
                      <Input
                        type='number'
                        min={0}
                        value={settings.inviteRewardQuota}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            inviteRewardQuota: Number(e.target.value)
                          })
                        }
                      />
                    </div>
                  </div>
                  <div className='flex items-center justify-between'>
                    <Label className='text-xs'>{dict.setup.inviteEnabled}</Label>
                    <Switch
                      checked={settings.inviteEnabled}
                      onCheckedChange={(v) => setSettings({ ...settings, inviteEnabled: v })}
                    />
                  </div>
                  <div className='flex items-center justify-between'>
                    <Label className='text-xs'>{dict.setup.inviteOnly}</Label>
                    <Switch
                      checked={settings.inviteOnlyMode}
                      onCheckedChange={(v) => setSettings({ ...settings, inviteOnlyMode: v })}
                    />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className='pb-2'>
                  <CardTitle className='text-sm'>{dict.setup.sectionPfs}</CardTitle>
                </CardHeader>
                <CardContent className='space-y-3'>
                  <div className='space-y-1'>
                    <Label className='text-xs'>{dict.setup.pfsBaseUrl}</Label>
                    <Input
                      value={settings.pfsApiBaseUrl}
                      onChange={(e) => setSettings({ ...settings, pfsApiBaseUrl: e.target.value })}
                    />
                  </div>
                  <div className='space-y-1'>
                    <Label className='text-xs'>
                      {dict.setup.pfsToken}{' '}
                      {settings.pfsApiTokenMasked && (
                        <span className='text-muted-foreground font-mono'>
                          ({settings.pfsApiTokenMasked})
                        </span>
                      )}
                    </Label>
                    <Input
                      type='password'
                      placeholder='Leave blank to keep existing token'
                      value={secretInputs.pfsApiToken}
                      onChange={(e) =>
                        setSecretInputs({ ...secretInputs, pfsApiToken: e.target.value })
                      }
                    />
                  </div>
                  <div className='space-y-2 rounded-lg border p-3'>
                    <div className='flex flex-wrap items-center justify-between gap-2'>
                      <Label className='text-xs font-medium'>
                        PFS Webhook Sync{' '}
                        {settings.pfsWebhookId && (
                          <span className='text-muted-foreground font-mono font-normal'>
                            (ID: {settings.pfsWebhookId.slice(0, 8)}…)
                          </span>
                        )}
                      </Label>
                      <div className='flex flex-wrap gap-1.5'>
                        <Button
                          type='button'
                          variant='outline'
                          size='sm'
                          disabled={provisioningWebhook}
                          onClick={() => void handleProvisionWebhook()}
                          className='h-7 text-xs'
                        >
                          {provisioningWebhook ? 'Registering…' : 'One-Click Register'}
                        </Button>
                        <Button
                          type='button'
                          variant='outline'
                          size='sm'
                          disabled={testingWebhook}
                          onClick={() => void handleSelfTestWebhook()}
                          className='h-7 text-xs'
                        >
                          Self-Test Secret
                        </Button>
                        {settings.pfsWebhookId && (
                          <Button
                            type='button'
                            variant='outline'
                            size='sm'
                            disabled={testingWebhook}
                            onClick={() => void handleTestWebhook()}
                            className='h-7 text-xs'
                          >
                            {testingWebhook ? 'Sending…' : 'Send Test Ping'}
                          </Button>
                        )}
                        {conflictWebhookId && (
                          <Button
                            type='button'
                            variant='destructive'
                            size='sm'
                            disabled={provisioningWebhook}
                            onClick={() => void handleReplaceUpstreamWebhook(conflictWebhookId)}
                            className='h-7 text-xs'
                          >
                            Replace Existing
                          </Button>
                        )}
                      </div>
                    </div>

                    <div className='space-y-1'>
                      <Label className='text-xs'>Public Webhook Callback URL (HTTPS)</Label>
                      <Input
                        type='url'
                        className='font-mono text-xs'
                        placeholder={
                          settings.appPublicUrl
                            ? `${settings.appPublicUrl.replace(/\/+$/, '')}/api/webhooks/pfs`
                            : typeof window !== 'undefined'
                              ? `${window.location.origin}/api/webhooks/pfs`
                              : 'https://registry.example.org/api/webhooks/pfs'
                        }
                        value={settings.pfsWebhookUrl}
                        onChange={(e) =>
                          setSettings({ ...settings, pfsWebhookUrl: e.target.value })
                        }
                      />
                      {settings.pfsApiBaseUrl.startsWith('http') && (
                        <p className='text-muted-foreground text-[11px]'>
                          Create your webhook in{' '}
                          <a
                            href={`${settings.pfsApiBaseUrl.replace(/\/+$/, '')}/settings`}
                            target='_blank'
                            rel='noreferrer'
                            className='text-primary underline underline-offset-2'
                          >
                            MyBlogs Settings → Webhooks
                          </a>{' '}
                          and paste the generated <code>whsec_...</code> secret below.
                        </p>
                      )}
                    </div>

                    <div className='space-y-1'>
                      <Label className='text-xs'>
                        PFS Webhook Signing Secret (whsec_...){' '}
                        {settings.pfsWebhookSecretMasked && (
                          <span className='text-muted-foreground font-mono'>
                            ({settings.pfsWebhookSecretMasked})
                          </span>
                        )}
                      </Label>
                      <Input
                        type='password'
                        placeholder='Auto-filled by One-Click Register or paste manually'
                        value={secretInputs.pfsWebhookSecret}
                        onChange={(e) =>
                          setSecretInputs({
                            ...secretInputs,
                            pfsWebhookSecret: e.target.value
                          })
                        }
                      />
                    </div>
                  </div>
                  <div className='space-y-1'>
                    <Label className='text-xs'>
                      Suspended / Hold Nameservers (optional, comma-separated)
                    </Label>
                    <Input
                      placeholder='ns1.hold.example.org, ns2.hold.example.org'
                      value={settings.suspendedNameservers}
                      onChange={(e) =>
                        setSettings({ ...settings, suspendedNameservers: e.target.value })
                      }
                    />
                  </div>

                  {/* NS Presets Enable / Disable */}
                  <div className='space-y-2 border-t pt-3'>
                    <div>
                      <Label className='text-xs font-medium'>
                        Available Nameserver (NS) Presets
                      </Label>
                      <p className='text-muted-foreground text-[11px]'>
                        Toggle which quick-select NS presets appear during domain registration and
                        NS editing. Users can always enter 2–4 custom nameservers.
                      </p>
                    </div>
                    <div className='grid grid-cols-1 gap-2 sm:grid-cols-2'>
                      {NS_PRESETS.map((preset) => {
                        const disabledList = settings.disabledNsPresets ?? [];
                        const isEnabled = !disabledList.includes(preset.id);
                        return (
                          <div
                            key={preset.id}
                            className='flex items-center justify-between rounded-lg border px-3 py-2'
                          >
                            <div className='min-w-0 pr-2'>
                              <div className='text-xs font-medium'>{preset.label}</div>
                              <div className='text-muted-foreground truncate font-mono text-[10px]'>
                                {preset.nameservers.slice(0, 2).join(', ')}
                              </div>
                            </div>
                            <Switch
                              checked={isEnabled}
                              onCheckedChange={(checked) => {
                                const next = checked
                                  ? disabledList.filter((id) => id !== preset.id)
                                  : Array.from(new Set([...disabledList, preset.id]));
                                setSettings({ ...settings, disabledNsPresets: next });
                              }}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </CardContent>
              </Card>

              <AdminOAuthProvidersPanel publicAppUrl={settings.appPublicUrl} />

              <AdminOAuthBindingsCard />

              <Card>
                <CardHeader className='pb-2'>
                  <CardTitle className='text-sm'>GitHub Developer Verification</CardTitle>
                </CardHeader>
                <CardContent className='space-y-3'>
                  <div className='flex items-center justify-between gap-3'>
                    <div className='space-y-0.5'>
                      <Label className='text-xs font-medium'>
                        Require GitHub Developer Verification
                      </Label>
                      <p className='text-muted-foreground text-[11px]'>
                        Users must verify a GitHub account (strict 1:1 binding) before completing
                        sign-in or registering domains. Non-GitHub sign-ins will be prompted to
                        verify GitHub.
                      </p>
                    </div>
                    <Switch
                      checked={Boolean(settings.requireGithubVerify)}
                      onCheckedChange={(v) => setSettings({ ...settings, requireGithubVerify: v })}
                    />
                  </div>
                  <div className='space-y-1'>
                    <Label className='text-xs'>
                      Minimum GitHub Account Age (months, 0 = no minimum)
                    </Label>
                    <Input
                      type='number'
                      min={0}
                      max={120}
                      value={settings.githubMinAgeMonths ?? 0}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          githubMinAgeMonths: Math.max(0, Number(e.target.value) || 0)
                        })
                      }
                      className='w-32 text-xs'
                    />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className='pb-2'>
                  <CardTitle className='text-sm'>
                    HTTP Email Settings (Cloudflare Workers)
                  </CardTitle>
                  <p className='text-muted-foreground text-xs'>
                    Enter <code>resend</code>, <code>brevo</code>, or a custom <code>https://</code>{' '}
                    mail webhook URL with your API key.
                  </p>
                </CardHeader>
                <CardContent className='space-y-3'>
                  <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
                    <div className='space-y-1'>
                      <Label className='text-xs'>Mail Provider / Webhook URL</Label>
                      <Input
                        value={settings.smtpHost}
                        onChange={(e) => setSettings({ ...settings, smtpHost: e.target.value })}
                        placeholder='resend | brevo | https://...'
                      />
                    </div>
                    <div className='space-y-1'>
                      <Label className='text-xs'>
                        API Key / Bearer Token{' '}
                        {settings.smtpPassMasked && (
                          <span className='text-muted-foreground'>({settings.smtpPassMasked})</span>
                        )}
                      </Label>
                      <Input
                        type='password'
                        placeholder='re_... / xkeysib-... (leave blank to keep)'
                        value={secretInputs.smtpPass}
                        onChange={(e) =>
                          setSecretInputs({ ...secretInputs, smtpPass: e.target.value })
                        }
                      />
                    </div>
                    <div className='space-y-1'>
                      <Label className='text-xs'>From Email</Label>
                      <Input
                        type='email'
                        value={settings.smtpFromEmail}
                        onChange={(e) =>
                          setSettings({ ...settings, smtpFromEmail: e.target.value })
                        }
                      />
                    </div>
                    <div className='space-y-1'>
                      <Label className='text-xs'>From Name</Label>
                      <Input
                        value={settings.smtpFromName}
                        onChange={(e) => setSettings({ ...settings, smtpFromName: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className='flex items-center justify-between'>
                    <Label className='text-xs'>Use TLS / SSL (Port 465)</Label>
                    <Switch
                      checked={settings.smtpSecure}
                      onCheckedChange={(v) => setSettings({ ...settings, smtpSecure: v })}
                    />
                  </div>
                  <div className='flex gap-2 pt-2'>
                    <Input
                      type='email'
                      value={testEmailTo}
                      onChange={(e) => setTestEmailTo(e.target.value)}
                      placeholder={dict.admin.testEmailPlaceholder}
                      className='text-xs'
                    />
                    <Button
                      type='button'
                      variant='outline'
                      size='sm'
                      onClick={() => void handleSendTestEmail()}
                      disabled={sendingTestEmail}
                      className='shrink-0 gap-1.5'
                    >
                      <Mail className='h-3.5 w-3.5' />
                      {dict.admin.sendTestEmail}
                    </Button>
                  </div>
                </CardContent>
              </Card>

              <Button type='submit' className='w-full gap-1.5' disabled={savingSettings}>
                <Save className='h-4 w-4' />
                {savingSettings ? dict.common.saving : dict.common.save}
              </Button>
            </form>
          )}
        </TabsContent>

        {/* LOGS TAB */}
        <TabsContent value='logs' className='space-y-4'>
          <AdminLogsTable />
        </TabsContent>
      </Tabs>

      {/* Ban User Dialog */}
      <Dialog open={Boolean(banTarget)} onOpenChange={(open) => !open && setBanTarget(null)}>
        <DialogContent className='sm:max-w-md'>
          <DialogHeader>
            <DialogTitle className='text-base'>Ban User</DialogTitle>
            <DialogDescription className='text-xs'>
              {dict.admin.banConfirm} ({banTarget?.email})
            </DialogDescription>
          </DialogHeader>
          <div className='space-y-1.5'>
            <Label className='text-xs'>Ban Reason (optional)</Label>
            <Input
              value={banReasonInput}
              onChange={(e) => setBanReasonInput(e.target.value)}
              placeholder='AUP violation / spam / phishing'
            />
          </div>
          <DialogFooter>
            <Button
              type='button'
              variant='outline'
              size='sm'
              onClick={() => setBanTarget(null)}
              disabled={dialogBusy}
            >
              {dict.common.cancel}
            </Button>
            <Button
              type='button'
              variant='destructive'
              size='sm'
              onClick={() => void confirmBanUser()}
              disabled={dialogBusy}
            >
              {dialogBusy ? dict.common.saving : dict.admin.banUser}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Adjust User Quota Dialog */}
      <Dialog open={Boolean(quotaTarget)} onOpenChange={(open) => !open && setQuotaTarget(null)}>
        <DialogContent className='sm:max-w-md'>
          <DialogHeader>
            <DialogTitle className='text-base'>Set Domain Quota</DialogTitle>
            <DialogDescription className='text-xs'>{quotaTarget?.email}</DialogDescription>
          </DialogHeader>
          <div className='space-y-1.5'>
            <Label className='text-xs'>Domain Quota</Label>
            <Input
              type='number'
              min={0}
              max={10000}
              value={quotaInput}
              onChange={(e) => setQuotaInput(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button
              type='button'
              variant='outline'
              size='sm'
              onClick={() => setQuotaTarget(null)}
              disabled={dialogBusy}
            >
              {dict.common.cancel}
            </Button>
            <Button
              type='button'
              size='sm'
              onClick={() => void confirmAdjustQuota()}
              disabled={dialogBusy}
            >
              {dialogBusy ? dict.common.saving : dict.common.save}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Suspend Domain Dialog */}
      <Dialog
        open={Boolean(suspendTarget)}
        onOpenChange={(open) => !open && setSuspendTarget(null)}
      >
        <DialogContent className='sm:max-w-md'>
          <DialogHeader>
            <DialogTitle className='text-base'>
              Suspend Domain — <span className='font-mono'>{suspendTarget?.fqdnUnicode}</span>
            </DialogTitle>
            <DialogDescription className='text-xs'>
              Suspends DNS delegation upstream and notifies the domain owner.
            </DialogDescription>
          </DialogHeader>
          <div className='space-y-1.5'>
            <Label className='text-xs'>Suspend Reason (optional)</Label>
            <Input
              value={suspendReasonInput}
              onChange={(e) => setSuspendReasonInput(e.target.value)}
              placeholder='Abuse report / policy violation'
            />
          </div>
          <DialogFooter>
            <Button
              type='button'
              variant='outline'
              size='sm'
              onClick={() => setSuspendTarget(null)}
              disabled={dialogBusy}
            >
              {dict.common.cancel}
            </Button>
            <Button
              type='button'
              variant='destructive'
              size='sm'
              onClick={() => void confirmSuspendDomain()}
              disabled={dialogBusy}
            >
              {dialogBusy ? dict.common.saving : 'Suspend'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Suffix Per-User Limit Dialog */}
      <Dialog
        open={Boolean(suffixQuotaTarget)}
        onOpenChange={(open) => !open && setSuffixQuotaTarget(null)}
      >
        <DialogContent className='sm:max-w-md'>
          <DialogHeader>
            <DialogTitle className='text-base'>
              Per-User Limit —{' '}
              <span className='font-mono'>.{suffixQuotaTarget?.suffixUnicode}</span>
            </DialogTitle>
            <DialogDescription className='text-xs'>
              Maximum domains per user for this suffix. Leave blank for unlimited.
            </DialogDescription>
          </DialogHeader>
          <div className='space-y-1.5'>
            <Label className='text-xs'>{dict.setup.maxPerUser}</Label>
            <Input
              type='number'
              min={1}
              max={1000}
              placeholder={dict.common.unlimited}
              value={suffixQuotaInput}
              onChange={(e) => setSuffixQuotaInput(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button
              type='button'
              variant='outline'
              size='sm'
              onClick={() => setSuffixQuotaTarget(null)}
              disabled={dialogBusy}
            >
              {dict.common.cancel}
            </Button>
            <Button
              type='button'
              size='sm'
              onClick={() => void confirmSuffixQuota()}
              disabled={dialogBusy}
            >
              {dialogBusy ? dict.common.saving : dict.common.save}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
