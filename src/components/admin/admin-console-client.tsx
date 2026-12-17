'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Mail,
  RefreshCw,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useI18n } from '@/components/i18n/i18n-provider';

interface AdminUserRow {
  id: string;
  email: string;
  name: string;
  role: 'user' | 'admin';
  domainQuota: number;
  domainCount: number;
  referralCount: number;
  inviteCode: string;
  banned: boolean;
  banReason: string | null;
  lastLoginIp: string | null;
  createdAt: string;
}

interface AdminDomainRow {
  id: string;
  fqdnUnicode: string;
  status: 'active' | 'suspended' | 'expired' | 'released';
  nameservers: string[];
  expiresAt: string;
  ownerEmail: string;
  ownerName: string;
  ownerBanned: boolean;
  suspendReason: string | null;
}

interface AdminSuffixRow {
  id: string;
  upstreamSuffixId: string;
  suffix: string;
  suffixUnicode: string;
  source: 'official' | 'byos';
  visibility: 'shared' | 'private';
  enabled: boolean;
  maxPerUser: number | null;
  domainCount: number;
}

interface AdminSuffixGrantRow {
  id: string;
  userId: string;
  userEmail: string;
  userName: string;
  banned: boolean;
  createdAt: string;
}

interface AdminSettingsData {
  brandName: string;
  copyrightName: string;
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
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  smtpUser: string;
  smtpPassMasked: string;
  smtpFromEmail: string;
  smtpFromName: string;
  suspendedNameservers: string;
}

interface LogEntry {
  id: string;
  createdAt: string;
  action?: string;
  ipAddress?: string | null;
  recipient?: string;
  template?: string;
  event?: string;
  summary?: string | null;
  status?: string;
  error?: string | null;
}

export function AdminConsoleClient() {
  const { dict } = useI18n();
  const [tab, setTab] = useState('users');

  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [userSearch, setUserSearch] = useState('');

  const [domains, setDomains] = useState<AdminDomainRow[]>([]);
  const [domainSearch, setDomainSearch] = useState('');
  const [syncingDomains, setSyncingDomains] = useState(false);

  const [suffixes, setSuffixes] = useState<AdminSuffixRow[]>([]);
  const [syncingSuffixes, setSyncingSuffixes] = useState(false);
  const [grantsSuffixId, setGrantsSuffixId] = useState<string | null>(null);
  const [grants, setGrants] = useState<AdminSuffixGrantRow[]>([]);
  const [grantsLoading, setGrantsLoading] = useState(false);
  const [grantEmail, setGrantEmail] = useState('');
  const [grantingEmail, setGrantingEmail] = useState(false);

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

  const [auditLogs, setAuditLogs] = useState<LogEntry[]>([]);
  const [emailLogs, setEmailLogs] = useState<LogEntry[]>([]);
  const [webhookLogs, setWebhookLogs] = useState<LogEntry[]>([]);

  const loadUsers = useCallback(async (q = '') => {
    const res = await fetch(`/api/admin/users?q=${encodeURIComponent(q)}`);
    if (res.ok) {
      const data = (await res.json()) as { users: AdminUserRow[] };
      setUsers(data.users);
    }
  }, []);

  const loadDomains = useCallback(async (q = '') => {
    const res = await fetch(`/api/admin/domains?q=${encodeURIComponent(q)}`);
    if (res.ok) {
      const data = (await res.json()) as { domains: AdminDomainRow[] };
      setDomains(data.domains);
    }
  }, []);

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

  const loadLogs = useCallback(async () => {
    const res = await fetch('/api/admin/logs');
    if (res.ok) {
      const data = (await res.json()) as {
        auditLogs: LogEntry[];
        emailLogs: LogEntry[];
        webhookDeliveries?: LogEntry[];
      };
      setAuditLogs(data.auditLogs);
      setEmailLogs(data.emailLogs);
      setWebhookLogs(data.webhookDeliveries ?? []);
    }
  }, []);

  useEffect(() => {
    if (tab === 'users') void loadUsers(userSearch);
    if (tab === 'domains') void loadDomains(domainSearch);
    if (tab === 'suffixes') void loadSuffixes();
    if (tab === 'settings') void loadSettings();
    if (tab === 'logs') void loadLogs();
  }, [tab, loadUsers, loadDomains, loadSuffixes, loadSettings, loadLogs, userSearch, domainSearch]);

  const handleBanToggle = async (u: AdminUserRow) => {
    if (!u.banned) {
      if (!window.confirm(dict.admin.banConfirm)) return;
      const reason = window.prompt('Ban reason (optional):') ?? '';
      const res = await fetch(`/api/admin/users/${u.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'ban', reason })
      });
      const data = (await res.json()) as { error?: string; suspendedDomainsCount?: number };
      if (!res.ok) {
        toast.error(data.error || 'Failed to ban user');
      } else {
        toast.success(`User banned (${data.suspendedDomainsCount ?? 0} domains suspended)`);
        void loadUsers(userSearch);
      }
    } else {
      const res = await fetch(`/api/admin/users/${u.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'unban' })
      });
      if (!res.ok) {
        toast.error('Failed to unban user');
      } else {
        toast.success('User unbanned');
        void loadUsers(userSearch);
      }
    }
  };

  const handleAdjustQuota = async (u: AdminUserRow) => {
    const nextRaw = window.prompt(`Set domain quota for ${u.email}:`, String(u.domainQuota));
    if (nextRaw === null) return;
    const domainQuota = Number.parseInt(nextRaw, 10);
    if (!Number.isFinite(domainQuota) || domainQuota < 0) return;

    const res = await fetch(`/api/admin/users/${u.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'set_quota', domainQuota })
    });
    if (res.ok) {
      toast.success('Quota updated');
      void loadUsers(userSearch);
    } else {
      toast.error('Failed to update quota');
    }
  };

  const handleDomainStatus = async (d: AdminDomainRow, status: 'active' | 'suspended') => {
    const suspendReason =
      status === 'suspended' ? (window.prompt('Suspend reason (optional):') ?? '') : undefined;
    const res = await fetch(`/api/admin/domains/${d.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, suspendReason })
    });
    if (res.ok) {
      toast.success(`Domain ${status}`);
      void loadDomains(domainSearch);
    } else {
      toast.error('Failed to update domain');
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
        void loadDomains(domainSearch);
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

  const openGrantsPanel = async (suffixId: string) => {
    setGrantsSuffixId(suffixId);
    setGrantsLoading(true);
    setGrantEmail('');
    try {
      const res = await fetch(`/api/admin/suffixes/${suffixId}/grants`);
      if (res.ok) {
        const data = (await res.json()) as { grants: AdminSuffixGrantRow[] };
        setGrants(data.grants);
      } else {
        setGrants([]);
        toast.error('Failed to load grants');
      }
    } finally {
      setGrantsLoading(false);
    }
  };

  const handleGrantUser = async (suffixId: string) => {
    const email = grantEmail.trim().toLowerCase();
    if (!email) return;
    setGrantingEmail(true);
    try {
      const res = await fetch(`/api/admin/suffixes/${suffixId}/grants`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userEmail: email })
      });
      if (res.ok) {
        const data = (await res.json()) as { grants: AdminSuffixGrantRow[] };
        setGrants(data.grants);
        setGrantEmail('');
        toast.success(dict.admin.grantsSaved);
      } else {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        toast.error(data.error || 'Failed to grant suffix');
      }
    } finally {
      setGrantingEmail(false);
    }
  };

  const handleRevokeGrant = async (suffixId: string, userId: string) => {
    const res = await fetch(
      `/api/admin/suffixes/${suffixId}/grants?userId=${encodeURIComponent(userId)}`,
      { method: 'DELETE' }
    );
    if (res.ok) {
      setGrants((prev) => prev.filter((g) => g.userId !== userId));
      toast.success(dict.admin.grantsSaved);
    } else {
      toast.error('Failed to revoke grant');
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
          brandName: settings.brandName,
          copyrightName: settings.copyrightName,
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
          smtpHost: settings.smtpHost,
          smtpPort: settings.smtpPort,
          smtpSecure: settings.smtpSecure,
          smtpUser: settings.smtpUser,
          smtpPass: secretInputs.smtpPass || undefined,
          smtpFromEmail: settings.smtpFromEmail,
          smtpFromName: settings.smtpFromName,
          suspendedNameservers: settings.suspendedNameservers
        })
      });
      const data = (await res.json()) as {
        settings?: AdminSettingsData;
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
        toast.success(dict.admin.settingsSaved);
      }
    } finally {
      setSavingSettings(false);
    }
  };

  const handleProvisionWebhook = async () => {
    if (!settings) return;
    const targetUrl =
      settings.pfsWebhookUrl.trim() ||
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

  return (
    <div className='space-y-4'>
      <h1 className='text-lg font-bold tracking-tight'>{dict.admin.title}</h1>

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
          <div className='relative'>
            <Search className='text-muted-foreground absolute top-2.5 left-3 h-4 w-4' />
            <Input
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder={dict.common.search}
              className='pl-9 text-xs'
            />
          </div>

          <div className='space-y-2'>
            {users.map((u) => (
              <Card key={u.id}>
                <CardContent className='flex flex-col justify-between gap-3 p-3.5 sm:flex-row sm:items-center'>
                  <div className='min-w-0 space-y-1'>
                    <div className='flex flex-wrap items-center gap-1.5'>
                      <span className='truncate text-sm font-semibold'>{u.name}</span>
                      <Badge variant='outline' className='text-[10px]'>
                        {u.role}
                      </Badge>
                      {u.banned && (
                        <Badge variant='destructive' className='text-[10px]'>
                          Banned
                        </Badge>
                      )}
                    </div>
                    <div className='text-muted-foreground truncate text-xs'>{u.email}</div>
                    <div className='text-muted-foreground flex flex-wrap gap-3 text-[11px]'>
                      <span>
                        Domains: {u.domainCount}/{u.domainQuota}
                      </span>
                      <span>Invites: {u.referralCount}</span>
                      {u.lastLoginIp && <span className='font-mono'>IP: {u.lastLoginIp}</span>}
                    </div>
                  </div>
                  <div className='flex shrink-0 items-center gap-1.5'>
                    <Button
                      size='sm'
                      variant='outline'
                      className='h-7 px-2 text-xs'
                      onClick={() => void handleAdjustQuota(u)}
                    >
                      {dict.admin.adjustQuota}
                    </Button>
                    {u.role !== 'admin' && (
                      <Button
                        size='sm'
                        variant={u.banned ? 'outline' : 'destructive'}
                        className='h-7 gap-1 px-2 text-xs'
                        onClick={() => void handleBanToggle(u)}
                      >
                        {u.banned ? (
                          <>
                            <ShieldCheck className='h-3.5 w-3.5' />
                            {dict.admin.unbanUser}
                          </>
                        ) : (
                          <>
                            <Ban className='h-3.5 w-3.5' />
                            {dict.admin.banUser}
                          </>
                        )}
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* DOMAINS TAB */}
        <TabsContent value='domains' className='space-y-3'>
          <div className='flex gap-2'>
            <div className='relative flex-1'>
              <Search className='text-muted-foreground absolute top-2.5 left-3 h-4 w-4' />
              <Input
                value={domainSearch}
                onChange={(e) => setDomainSearch(e.target.value)}
                placeholder={dict.common.search}
                className='pl-9 text-xs'
              />
            </div>
            <Button
              size='sm'
              variant='outline'
              onClick={() => void handleSyncAllDomains()}
              disabled={syncingDomains}
              className='shrink-0 gap-1.5 text-xs'
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncingDomains ? 'animate-spin' : ''}`} />
              {dict.domains.syncBtn}
            </Button>
          </div>

          <div className='space-y-2'>
            {domains.length === 0 ? (
              <p className='text-muted-foreground py-8 text-center text-xs'>{dict.common.noData}</p>
            ) : (
              domains.map((d) => (
                <Card key={d.id}>
                  <CardContent className='flex flex-col justify-between gap-3 p-3.5 sm:flex-row sm:items-center'>
                    <div className='min-w-0 space-y-1'>
                      <div className='flex flex-wrap items-center gap-1.5'>
                        <span className='font-mono text-sm font-semibold'>{d.fqdnUnicode}</span>
                        <Badge
                          variant={d.status === 'suspended' ? 'destructive' : 'secondary'}
                          className='text-[10px]'
                        >
                          {d.status}
                        </Badge>
                      </div>
                      <div className='text-muted-foreground text-xs'>
                        {d.ownerName} ({d.ownerEmail})
                      </div>
                      <div className='text-muted-foreground font-mono text-[11px]'>
                        NS: {d.nameservers.join(', ')}
                      </div>
                    </div>
                    <div className='flex shrink-0 gap-1.5'>
                      {d.status === 'suspended' ? (
                        <Button
                          size='sm'
                          variant='outline'
                          className='h-7 gap-1 px-2 text-xs'
                          onClick={() => void handleDomainStatus(d, 'active')}
                        >
                          <CheckCircle2 className='h-3.5 w-3.5' />
                          {dict.admin.activateDomain}
                        </Button>
                      ) : (
                        <Button
                          size='sm'
                          variant='destructive'
                          className='h-7 gap-1 px-2 text-xs'
                          onClick={() => void handleDomainStatus(d, 'suspended')}
                        >
                          <ShieldAlert className='h-3.5 w-3.5' />
                          {dict.admin.suspendDomain}
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </TabsContent>

        {/* SUFFIXES TAB */}
        <TabsContent value='suffixes' className='space-y-3'>
          <div className='flex justify-end'>
            <Button
              size='sm'
              variant='outline'
              onClick={() => void handleSyncSuffixes()}
              disabled={syncingSuffixes}
              className='gap-1.5 text-xs'
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncingSuffixes ? 'animate-spin' : ''}`} />
              {dict.admin.importSuffixes}
            </Button>
          </div>

          <div className='space-y-2'>
            {suffixes.map((s) => (
              <Card key={s.id}>
                <CardContent className='flex flex-col gap-3 p-3.5'>
                  <div className='flex flex-wrap items-center justify-between gap-3'>
                    <div className='flex items-center gap-2.5'>
                      <Switch
                        checked={s.enabled}
                        onCheckedChange={(checked) =>
                          void handleUpdateSuffix(s, { enabled: checked })
                        }
                      />
                      <div>
                        <div className='flex items-center gap-1.5'>
                          <span className='font-mono text-sm font-semibold'>
                            .{s.suffixUnicode}
                          </span>
                          <Badge variant='outline' className='text-[10px]'>
                            {s.source}
                          </Badge>
                          {s.visibility === 'private' && (
                            <Badge variant='secondary' className='text-[10px]'>
                              {dict.admin.suffixPrivate}
                            </Badge>
                          )}
                        </div>
                        <div className='text-muted-foreground text-[11px]'>
                          Registered: {s.domainCount}
                        </div>
                      </div>
                    </div>
                    <div className='flex items-center gap-2'>
                      <Button
                        size='sm'
                        variant='outline'
                        className='h-7 gap-1 px-2.5 text-xs'
                        onClick={() => void openGrantsPanel(s.id)}
                      >
                        <ShieldCheck className='h-3 w-3' />
                        {dict.admin.manageGrants}
                      </Button>
                      <span className='text-muted-foreground text-xs'>
                        {dict.setup.maxPerUser}:
                      </span>
                      <Button
                        size='sm'
                        variant='outline'
                        className='h-7 px-2.5 font-mono text-xs'
                        onClick={() => {
                          const raw = window.prompt(
                            `Max domains per user for .${s.suffixUnicode} (leave blank for unlimited):`,
                            s.maxPerUser ? String(s.maxPerUser) : ''
                          );
                          if (raw === null) return;
                          const parsed = raw.trim() ? Number.parseInt(raw, 10) : null;
                          void handleUpdateSuffix(s, { maxPerUser: parsed });
                        }}
                      >
                        {s.maxPerUser ?? dict.common.unlimited}
                      </Button>
                    </div>
                  </div>

                  {grantsSuffixId === s.id && (
                    <div className='border-t pt-3'>
                      <p className='text-muted-foreground text-[11px]'>{dict.admin.grantsHint}</p>
                      <div className='mt-2 flex items-center gap-2'>
                        <Input
                          value={grantEmail}
                          onChange={(e) => setGrantEmail(e.target.value)}
                          placeholder={dict.admin.grantByEmail}
                          type='email'
                          className='h-8 flex-1 text-xs'
                        />
                        <Button
                          size='sm'
                          className='h-8 gap-1 text-xs'
                          disabled={grantingEmail || !grantEmail.trim()}
                          onClick={() => void handleGrantUser(s.id)}
                        >
                          {dict.admin.grantButton}
                        </Button>
                      </div>
                      <div className='mt-2 space-y-1.5'>
                        {grantsLoading ? (
                          <p className='text-muted-foreground text-xs'>…</p>
                        ) : grants.length === 0 ? (
                          <p className='text-muted-foreground text-xs'>{dict.admin.noGrants}</p>
                        ) : (
                          grants.map((g) => (
                            <div
                              key={g.id}
                              className='flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5'
                            >
                              <div className='min-w-0'>
                                <div className='truncate text-xs font-medium'>
                                  {g.userName}
                                  {g.banned ? ' 🚫' : ''}
                                </div>
                                <div className='text-muted-foreground truncate text-[11px]'>
                                  {g.userEmail}
                                </div>
                              </div>
                              <Button
                                size='sm'
                                variant='outline'
                                className='h-7 shrink-0 px-2 text-[11px]'
                                onClick={() => void handleRevokeGrant(s.id, g.userId)}
                              >
                                {dict.admin.revoke}
                              </Button>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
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
                  <div className='space-y-1'>
                    <Label className='text-xs'>{dict.setup.brandName}</Label>
                    <Input
                      value={settings.brandName}
                      onChange={(e) => setSettings({ ...settings, brandName: e.target.value })}
                    />
                  </div>
                  <div className='space-y-1'>
                    <Label className='text-xs'>{dict.setup.copyrightName}</Label>
                    <Input
                      value={settings.copyrightName}
                      onChange={(e) => setSettings({ ...settings, copyrightName: e.target.value })}
                    />
                  </div>
                  <div className='space-y-1 sm:col-span-2'>
                    <Label className='text-xs'>{dict.setup.homepageUrl}</Label>
                    <Input
                      value={settings.homepageUrl}
                      onChange={(e) => setSettings({ ...settings, homepageUrl: e.target.value })}
                    />
                  </div>
                  <div className='space-y-1'>
                    <Label className='text-xs'>{dict.setup.telegramUrl}</Label>
                    <Input
                      value={settings.telegramUrl}
                      onChange={(e) => setSettings({ ...settings, telegramUrl: e.target.value })}
                    />
                  </div>
                  <div className='space-y-1'>
                    <Label className='text-xs'>{dict.setup.forumUrl}</Label>
                    <Input
                      value={settings.forumUrl}
                      onChange={(e) => setSettings({ ...settings, forumUrl: e.target.value })}
                    />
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
                          typeof window !== 'undefined'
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
                </CardContent>
              </Card>

              <Card>
                <CardHeader className='pb-2'>
                  <CardTitle className='text-sm'>{dict.admin.oauthSection}</CardTitle>
                </CardHeader>
                <CardContent className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
                  <div className='space-y-1'>
                    <Label className='text-xs'>GitHub Client ID</Label>
                    <Input
                      value={settings.oauthGithubClientId}
                      onChange={(e) =>
                        setSettings({ ...settings, oauthGithubClientId: e.target.value })
                      }
                    />
                  </div>
                  <div className='space-y-1'>
                    <Label className='text-xs'>
                      GitHub Client Secret{' '}
                      {settings.oauthGithubClientSecretMasked && (
                        <span className='text-muted-foreground'>
                          ({settings.oauthGithubClientSecretMasked})
                        </span>
                      )}
                    </Label>
                    <Input
                      type='password'
                      placeholder='Leave blank to keep'
                      value={secretInputs.oauthGithubClientSecret}
                      onChange={(e) =>
                        setSecretInputs({
                          ...secretInputs,
                          oauthGithubClientSecret: e.target.value
                        })
                      }
                    />
                  </div>
                  <div className='space-y-1'>
                    <Label className='text-xs'>Google Client ID</Label>
                    <Input
                      value={settings.oauthGoogleClientId}
                      onChange={(e) =>
                        setSettings({ ...settings, oauthGoogleClientId: e.target.value })
                      }
                    />
                  </div>
                  <div className='space-y-1'>
                    <Label className='text-xs'>
                      Google Client Secret{' '}
                      {settings.oauthGoogleClientSecretMasked && (
                        <span className='text-muted-foreground'>
                          ({settings.oauthGoogleClientSecretMasked})
                        </span>
                      )}
                    </Label>
                    <Input
                      type='password'
                      placeholder='Leave blank to keep'
                      value={secretInputs.oauthGoogleClientSecret}
                      onChange={(e) =>
                        setSecretInputs({
                          ...secretInputs,
                          oauthGoogleClientSecret: e.target.value
                        })
                      }
                    />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className='pb-2'>
                  <CardTitle className='text-sm'>{dict.admin.smtpSection}</CardTitle>
                </CardHeader>
                <CardContent className='space-y-3'>
                  <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
                    <div className='space-y-1'>
                      <Label className='text-xs'>SMTP Host</Label>
                      <Input
                        value={settings.smtpHost}
                        onChange={(e) => setSettings({ ...settings, smtpHost: e.target.value })}
                        placeholder='smtp.example.com'
                      />
                    </div>
                    <div className='space-y-1'>
                      <Label className='text-xs'>SMTP Port</Label>
                      <Input
                        type='number'
                        value={settings.smtpPort}
                        onChange={(e) =>
                          setSettings({ ...settings, smtpPort: Number(e.target.value) })
                        }
                      />
                    </div>
                    <div className='space-y-1'>
                      <Label className='text-xs'>SMTP Username</Label>
                      <Input
                        value={settings.smtpUser}
                        onChange={(e) => setSettings({ ...settings, smtpUser: e.target.value })}
                      />
                    </div>
                    <div className='space-y-1'>
                      <Label className='text-xs'>
                        SMTP Password{' '}
                        {settings.smtpPassMasked && (
                          <span className='text-muted-foreground'>({settings.smtpPassMasked})</span>
                        )}
                      </Label>
                      <Input
                        type='password'
                        placeholder='Leave blank to keep'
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
          <Card>
            <CardHeader className='pb-2'>
              <CardTitle className='text-sm'>Inbound PFS Webhook Deliveries</CardTitle>
            </CardHeader>
            <CardContent className='divide-y text-xs'>
              {webhookLogs.length === 0 ? (
                <p className='text-muted-foreground py-4 text-center'>{dict.common.noData}</p>
              ) : (
                webhookLogs.map((log) => (
                  <div key={log.id} className='flex items-center justify-between py-2'>
                    <div className='min-w-0'>
                      <div className='truncate font-mono font-medium'>{log.event}</div>
                      {(log.summary || log.error) && (
                        <div className='text-muted-foreground truncate text-[11px]'>
                          {log.error || log.summary}
                        </div>
                      )}
                    </div>
                    <Badge
                      variant={log.status === 'processed' ? 'secondary' : 'outline'}
                      className='ml-2 shrink-0 text-[10px]'
                    >
                      {log.status}
                    </Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className='pb-2'>
              <CardTitle className='text-sm'>Email Delivery Logs</CardTitle>
            </CardHeader>
            <CardContent className='divide-y text-xs'>
              {emailLogs.length === 0 ? (
                <p className='text-muted-foreground py-4 text-center'>{dict.common.noData}</p>
              ) : (
                emailLogs.map((log) => (
                  <div key={log.id} className='flex items-center justify-between py-2'>
                    <div className='min-w-0'>
                      <div className='truncate font-medium'>
                        {log.template} → {log.recipient}
                      </div>
                      {log.error && (
                        <div className='text-destructive truncate text-[11px]'>{log.error}</div>
                      )}
                    </div>
                    <Badge
                      variant={log.status === 'sent' ? 'secondary' : 'destructive'}
                      className='ml-2 shrink-0 text-[10px]'
                    >
                      {log.status}
                    </Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className='pb-2'>
              <CardTitle className='text-sm'>Audit Logs</CardTitle>
            </CardHeader>
            <CardContent className='divide-y text-xs'>
              {auditLogs.length === 0 ? (
                <p className='text-muted-foreground py-4 text-center'>{dict.common.noData}</p>
              ) : (
                auditLogs.map((log) => (
                  <div key={log.id} className='flex items-center justify-between py-2'>
                    <span className='font-mono'>{log.action}</span>
                    <span className='text-muted-foreground text-[11px]'>
                      {log.ipAddress ? `${log.ipAddress} · ` : ''}
                      {new Date(log.createdAt).toLocaleString()}
                    </span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
