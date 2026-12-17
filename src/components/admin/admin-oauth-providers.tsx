'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Edit3,
  Globe,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import { OAuthProviderIcon } from '@/components/auth/oauth-provider-icon';
import type { AdminOAuthProviderView, OAuthProviderKind } from '@/services/oauth-providers';

interface ProviderFormState {
  id?: string;
  slug: string;
  name: string;
  kind: OAuthProviderKind;
  issuerUrl: string;
  authorizationUrl: string;
  tokenUrl: string;
  userInfoUrl: string;
  scopes: string;
  clientId: string;
  clientSecret: string;
  clientSecretMasked: string;
  logoDataUrl: string | null;
  usePkce: boolean;
  enabled: boolean;
  sortOrder: number;
  signupBonusQuota: number;
}

const PRESETS: Record<
  OAuthProviderKind,
  Omit<
    ProviderFormState,
    | 'clientId'
    | 'clientSecret'
    | 'clientSecretMasked'
    | 'logoDataUrl'
    | 'enabled'
    | 'sortOrder'
    | 'signupBonusQuota'
  >
> = {
  seus: {
    slug: 'seus',
    name: 'SEUS',
    kind: 'seus',
    issuerUrl: 'https://s.eus',
    authorizationUrl: 'https://s.eus/oauth/authorize',
    tokenUrl: 'https://s.eus/api/oauth/token',
    userInfoUrl: 'https://s.eus/api/oauth/userinfo',
    scopes: 'openid profile email',
    usePkce: true
  },
  github: {
    slug: 'github',
    name: 'GitHub',
    kind: 'github',
    issuerUrl: 'https://github.com',
    authorizationUrl: 'https://github.com/login/oauth/authorize',
    tokenUrl: 'https://github.com/login/oauth/access_token',
    userInfoUrl: 'https://api.github.com/user',
    scopes: 'read:user user:email',
    usePkce: false
  },
  google: {
    slug: 'google',
    name: 'Google',
    kind: 'google',
    issuerUrl: 'https://accounts.google.com',
    authorizationUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    userInfoUrl: 'https://www.googleapis.com/oauth2/v3/userinfo',
    scopes: 'openid email profile',
    usePkce: true
  },
  oidc: {
    slug: '',
    name: '',
    kind: 'oidc',
    issuerUrl: '',
    authorizationUrl: '',
    tokenUrl: '',
    userInfoUrl: '',
    scopes: 'openid profile email',
    usePkce: true
  }
};

function slugify(val: string): string {
  return val
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
}

export function AdminOAuthProvidersPanel({ publicAppUrl }: { publicAppUrl?: string }) {
  const [providers, setProviders] = useState<AdminOAuthProviderView[]>([]);
  const [loading, setLoading] = useState(false);
  const [browserOrigin, setBrowserOrigin] = useState('');
  const origin = publicAppUrl?.trim().replace(/\/+$/, '') || browserOrigin;
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState<ProviderFormState | null>(null);
  const [discovering, setDiscovering] = useState(false);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<AdminOAuthProviderView | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setBrowserOrigin(window.location.origin);
  }, []);

  const loadProviders = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/oauth-providers');
      if (res.ok) {
        const data = (await res.json()) as { providers: AdminOAuthProviderView[] };
        setProviders(data.providers);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProviders();
  }, [loadProviders]);

  const openNewDialog = (kind: OAuthProviderKind) => {
    const preset = PRESETS[kind];
    setForm({
      ...preset,
      clientId: '',
      clientSecret: '',
      clientSecretMasked: '',
      logoDataUrl: null,
      enabled: true,
      sortOrder: (providers.length + 1) * 10,
      signupBonusQuota: 0
    });
    setDialogOpen(true);
  };

  const openEditDialog = (p: AdminOAuthProviderView) => {
    setForm({
      id: p.id,
      slug: p.slug,
      name: p.name,
      kind: p.kind,
      issuerUrl: p.issuerUrl,
      authorizationUrl: p.authorizationUrl,
      tokenUrl: p.tokenUrl,
      userInfoUrl: p.userInfoUrl,
      scopes: p.scopes,
      clientId: p.clientId,
      clientSecret: '',
      clientSecretMasked: p.clientSecretMasked,
      logoDataUrl: p.logoDataUrl,
      usePkce: p.usePkce,
      enabled: p.enabled,
      sortOrder: p.sortOrder,
      signupBonusQuota: p.signupBonusQuota
    });
    setDialogOpen(true);
  };

  const handleDiscover = async () => {
    if (!form?.issuerUrl.trim()) {
      toast.error('Please enter a Provider URL first (e.g. https://s.eus)');
      return;
    }
    setDiscovering(true);
    try {
      const res = await fetch('/api/admin/oauth-providers/discover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: form.issuerUrl.trim() })
      });
      const data = (await res.json()) as {
        ok?: boolean;
        endpoints?: {
          issuer: string;
          authorizationUrl: string;
          tokenUrl: string;
          userInfoUrl: string;
          scopes: string;
          usePkce: boolean;
        };
        error?: string;
      };
      if (!res.ok || !data.endpoints) {
        toast.error(data.error || 'Discovery failed');
        return;
      }
      const ep = data.endpoints;
      let guessedName = form.name;
      let guessedSlug = form.slug;
      if (!guessedName || !guessedSlug) {
        try {
          const host = new URL(ep.issuer).hostname.replace(/^www\./, '');
          const label = host === 's.eus' ? 'SEUS' : host.split('.')[0];
          if (!guessedName) {
            guessedName = label.charAt(0).toUpperCase() + label.slice(1);
          }
          if (!guessedSlug) {
            guessedSlug = slugify(label);
          }
        } catch {
          // ignore
        }
      }
      setForm({
        ...form,
        name: guessedName,
        slug: guessedSlug,
        issuerUrl: ep.issuer,
        authorizationUrl: ep.authorizationUrl,
        tokenUrl: ep.tokenUrl,
        userInfoUrl: ep.userInfoUrl,
        scopes: ep.scopes,
        usePkce: ep.usePkce
      });
      toast.success('OIDC endpoints discovered automatically!');
    } catch {
      toast.error('Network error while discovering OIDC endpoints');
    } finally {
      setDiscovering(false);
    }
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !form) return;
    if (file.size > 150 * 1024) {
      toast.error('Logo file must be under 150KB');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm((prev) => (prev ? { ...prev, logoDataUrl: reader.result as string } : prev));
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    try {
      const payload = {
        slug: form.slug.trim(),
        name: form.name.trim(),
        kind: form.kind,
        issuerUrl: form.issuerUrl.trim(),
        authorizationUrl: form.authorizationUrl.trim(),
        tokenUrl: form.tokenUrl.trim(),
        userInfoUrl: form.userInfoUrl.trim(),
        scopes: form.scopes.trim() || 'openid profile email',
        clientId: form.clientId.trim(),
        ...(form.clientSecret.trim() ? { clientSecret: form.clientSecret.trim() } : {}),
        logoDataUrl: form.logoDataUrl,
        usePkce: form.usePkce,
        enabled: form.enabled,
        sortOrder: form.sortOrder,
        signupBonusQuota: Math.max(0, Math.floor(form.signupBonusQuota || 0))
      };

      const url = form.id ? `/api/admin/oauth-providers/${form.id}` : '/api/admin/oauth-providers';
      const method = form.id ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast.error(data.error || 'Failed to save OAuth provider');
        return;
      }
      toast.success(form.id ? 'OAuth provider updated' : 'OAuth provider added');
      setDialogOpen(false);
      setForm(null);
      await loadProviders();
    } finally {
      setSaving(false);
    }
  };

  const handleToggleEnabled = async (p: AdminOAuthProviderView, enabled: boolean) => {
    const res = await fetch(`/api/admin/oauth-providers/${p.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled })
    });
    if (res.ok) {
      setProviders((prev) => prev.map((item) => (item.id === p.id ? { ...item, enabled } : item)));
      toast.success(enabled ? `${p.name} enabled` : `${p.name} disabled`);
    } else {
      toast.error('Failed to update provider');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/admin/oauth-providers/${deleteTarget.id}`, {
        method: 'DELETE'
      });
      if (res.ok) {
        toast.success(`Removed ${deleteTarget.name}`);
        setDeleteTarget(null);
        await loadProviders();
      } else {
        toast.error('Failed to delete provider');
      }
    } finally {
      setDeleting(false);
    }
  };

  const copyCallback = async (slug: string) => {
    const cb = `${origin || ''}/api/auth/callback/${slug}`;
    try {
      await navigator.clipboard.writeText(cb);
      setCopiedSlug(slug);
      toast.success(`Copied callback URL: ${cb}`);
      setTimeout(() => setCopiedSlug((curr) => (curr === slug ? null : curr)), 1800);
    } catch {
      toast.error('Copy failed');
    }
  };

  return (
    <>
      <Card>
        <CardHeader className='flex flex-col gap-3 pb-3 sm:flex-row sm:items-center sm:justify-between'>
          <div>
            <CardTitle className='text-sm'>OAuth 2.0 / OIDC Login Providers</CardTitle>
            <p className='text-muted-foreground text-xs'>
              Configure SEUS, GitHub, Google, or any standard OIDC/OAuth 2.0 provider with custom
              logo.
            </p>
          </div>
          <div className='flex flex-wrap gap-1.5'>
            <Button
              type='button'
              size='sm'
              variant='default'
              className='h-7 gap-1 text-xs'
              onClick={() => openNewDialog('seus')}
            >
              <Plus className='h-3.5 w-3.5' />
              SEUS
            </Button>
            <Button
              type='button'
              size='sm'
              variant='outline'
              className='h-7 gap-1 text-xs'
              onClick={() => openNewDialog('github')}
            >
              <Plus className='h-3.5 w-3.5' />
              GitHub
            </Button>
            <Button
              type='button'
              size='sm'
              variant='outline'
              className='h-7 gap-1 text-xs'
              onClick={() => openNewDialog('google')}
            >
              <Plus className='h-3.5 w-3.5' />
              Google
            </Button>
            <Button
              type='button'
              size='sm'
              variant='secondary'
              className='h-7 gap-1 text-xs'
              onClick={() => openNewDialog('oidc')}
            >
              <Globe className='h-3.5 w-3.5' />
              Custom OIDC
            </Button>
          </div>
        </CardHeader>

        <CardContent className='pt-0'>
          <div className='overflow-x-auto rounded-lg border'>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className='h-8 text-xs'>Provider</TableHead>
                  <TableHead className='h-8 text-xs'>Callback URL</TableHead>
                  <TableHead className='h-8 text-xs'>Enabled</TableHead>
                  <TableHead className='h-8 text-right text-xs'>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {providers.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={4}
                      className='text-muted-foreground py-6 text-center text-xs'
                    >
                      {loading
                        ? 'Loading...'
                        : 'No custom OAuth providers added yet. Click "+ SEUS", "+ GitHub", "+ Google", or "Custom OIDC" above to add one.'}
                    </TableCell>
                  </TableRow>
                ) : (
                  providers.map((p) => {
                    const cbUrl = `${origin}/api/auth/callback/${p.slug}`;
                    return (
                      <TableRow key={p.id}>
                        <TableCell className='py-2.5'>
                          <div className='flex items-center gap-2'>
                            <OAuthProviderIcon
                              kind={p.kind}
                              name={p.name}
                              logoDataUrl={p.logoDataUrl}
                              className='h-4 w-4'
                            />
                            <div className='min-w-0'>
                              <div className='flex items-center gap-1.5'>
                                <span className='text-xs font-medium'>{p.name}</span>
                                <Badge variant='outline' className='h-4 px-1 text-[10px] uppercase'>
                                  {p.kind}
                                </Badge>
                                {p.signupBonusQuota > 0 && (
                                  <Badge
                                    variant='secondary'
                                    className='h-4 px-1 text-[10px]'
                                    title='Extra quota granted to users registering via this provider'
                                  >
                                    +{p.signupBonusQuota}
                                  </Badge>
                                )}
                              </div>
                              <div className='text-muted-foreground truncate font-mono text-[10px]'>
                                /{p.slug} · {p.issuerUrl || p.authorizationUrl}
                              </div>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className='py-2.5'>
                          <button
                            type='button'
                            onClick={() => void copyCallback(p.slug)}
                            className='text-muted-foreground hover:text-foreground inline-flex max-w-[230px] cursor-pointer items-center gap-1 font-mono text-[11px]'
                            title={cbUrl}
                          >
                            <span className='truncate'>{cbUrl}</span>
                            {copiedSlug === p.slug ? (
                              <Check className='text-primary h-3 w-3 shrink-0' />
                            ) : (
                              <Copy className='h-3 w-3 shrink-0' />
                            )}
                          </button>
                        </TableCell>
                        <TableCell className='py-2.5'>
                          <Switch
                            checked={p.enabled}
                            onCheckedChange={(v) => void handleToggleEnabled(p, v)}
                          />
                        </TableCell>
                        <TableCell className='py-2.5 text-right'>
                          <div className='inline-flex items-center gap-1'>
                            <Button
                              type='button'
                              size='icon'
                              variant='ghost'
                              className='h-7 w-7'
                              onClick={() => openEditDialog(p)}
                              aria-label={`Edit ${p.name}`}
                            >
                              <Edit3 className='h-3.5 w-3.5' />
                            </Button>
                            <Button
                              type='button'
                              size='icon'
                              variant='ghost'
                              className='text-destructive hover:text-destructive h-7 w-7'
                              onClick={() => setDeleteTarget(p)}
                              aria-label={`Delete ${p.name}`}
                            >
                              <Trash2 className='h-3.5 w-3.5' />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Add / Edit OAuth Provider Dialog */}
      <Dialog open={dialogOpen} onOpenChange={(open) => !open && setDialogOpen(false)}>
        <DialogContent className='max-h-[88vh] overflow-y-auto sm:max-w-2xl'>
          <DialogHeader>
            <DialogTitle className='text-base'>
              {form?.id ? `Edit OAuth Provider — ${form.name}` : 'Add OAuth 2.0 / OIDC Provider'}
            </DialogTitle>
            <DialogDescription className='text-xs'>
              Enter a standard OIDC Provider URL (like https://s.eus) and click Auto-Discover, or
              configure endpoints manually.
            </DialogDescription>
          </DialogHeader>

          {form && (
            <form onSubmit={handleSave} className='space-y-3.5'>
              {/* Provider Kind + Auto-Discover */}
              <div className='grid grid-cols-1 gap-3 sm:grid-cols-3'>
                <div className='space-y-1'>
                  <Label className='text-xs'>Type</Label>
                  <Select
                    value={form.kind}
                    onValueChange={(val) => {
                      if (
                        val === 'seus' ||
                        val === 'github' ||
                        val === 'google' ||
                        val === 'oidc'
                      ) {
                        const preset = PRESETS[val];
                        setForm({
                          ...form,
                          kind: val,
                          ...(form.id
                            ? {}
                            : {
                                slug: preset.slug || form.slug,
                                name: preset.name || form.name,
                                issuerUrl: preset.issuerUrl || form.issuerUrl,
                                authorizationUrl: preset.authorizationUrl || form.authorizationUrl,
                                tokenUrl: preset.tokenUrl || form.tokenUrl,
                                userInfoUrl: preset.userInfoUrl || form.userInfoUrl,
                                scopes: preset.scopes,
                                usePkce: preset.usePkce
                              })
                        });
                      }
                    }}
                  >
                    <SelectTrigger className='h-8 text-xs'>
                      <SelectValue>
                        {form.kind === 'seus'
                          ? 'SEUS'
                          : form.kind === 'github'
                            ? 'GitHub'
                            : form.kind === 'google'
                              ? 'Google'
                              : 'Custom OIDC'}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value='seus' className='text-xs'>
                        SEUS (s.eus)
                      </SelectItem>
                      <SelectItem value='github' className='text-xs'>
                        GitHub
                      </SelectItem>
                      <SelectItem value='google' className='text-xs'>
                        Google
                      </SelectItem>
                      <SelectItem value='oidc' className='text-xs'>
                        Custom OIDC / OAuth2
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className='space-y-1 sm:col-span-2'>
                  <Label className='text-xs'>Provider URL (OIDC Discovery)</Label>
                  <div className='flex gap-1.5'>
                    <Input
                      className='h-8 font-mono text-xs'
                      placeholder='https://s.eus'
                      value={form.issuerUrl}
                      onChange={(e) => setForm({ ...form, issuerUrl: e.target.value })}
                    />
                    <Button
                      type='button'
                      size='sm'
                      variant='secondary'
                      className='h-8 shrink-0 gap-1 text-xs'
                      disabled={discovering}
                      onClick={() => void handleDiscover()}
                    >
                      {discovering ? (
                        <Loader2 className='h-3.5 w-3.5 animate-spin' />
                      ) : (
                        <Sparkles className='h-3.5 w-3.5' />
                      )}
                      Auto-Discover
                    </Button>
                  </div>
                </div>
              </div>

              {/* Name & Slug */}
              <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
                <div className='space-y-1'>
                  <Label className='text-xs'>Display Name</Label>
                  <Input
                    className='h-8 text-xs'
                    required
                    placeholder='SEUS'
                    value={form.name}
                    onChange={(e) => {
                      const nextName = e.target.value;
                      setForm({
                        ...form,
                        name: nextName,
                        slug: form.id ? form.slug : form.slug || slugify(nextName)
                      });
                    }}
                  />
                </div>
                <div className='space-y-1'>
                  <Label className='text-xs'>URL Slug</Label>
                  <Input
                    className='h-8 font-mono text-xs'
                    required
                    placeholder='seus'
                    value={form.slug}
                    onChange={(e) => setForm({ ...form, slug: slugify(e.target.value) })}
                  />
                </div>
              </div>

              {/* Callback URL preview */}
              {form.slug && (
                <div className='bg-muted/50 flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[11px]'>
                  <div className='min-w-0'>
                    <span className='text-muted-foreground'>Redirect / Callback URI: </span>
                    <code className='font-mono font-medium'>
                      {origin}/api/auth/callback/{form.slug}
                    </code>
                  </div>
                  <Button
                    type='button'
                    size='icon'
                    variant='ghost'
                    className='h-6 w-6 shrink-0'
                    onClick={() => void copyCallback(form.slug)}
                  >
                    <Copy className='h-3 w-3' />
                  </Button>
                </div>
              )}

              {/* Client Credentials */}
              <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
                <div className='space-y-1'>
                  <Label className='text-xs'>Client ID</Label>
                  <Input
                    className='h-8 font-mono text-xs'
                    required
                    value={form.clientId}
                    onChange={(e) => setForm({ ...form, clientId: e.target.value })}
                  />
                </div>
                <div className='space-y-1'>
                  <Label className='text-xs'>
                    Client Secret{' '}
                    {form.clientSecretMasked && (
                      <span className='text-muted-foreground font-mono text-[10px]'>
                        ({form.clientSecretMasked})
                      </span>
                    )}
                  </Label>
                  <Input
                    className='h-8 font-mono text-xs'
                    type='password'
                    placeholder={
                      form.id ? 'Leave blank to keep existing' : 'Optional for PKCE public clients'
                    }
                    value={form.clientSecret}
                    onChange={(e) => setForm({ ...form, clientSecret: e.target.value })}
                  />
                </div>
              </div>

              {/* Logo Upload + Button Preview */}
              <div className='space-y-2 rounded-lg border p-3'>
                <div className='flex items-center justify-between'>
                  <Label className='text-xs'>Provider Logo (PNG / SVG / WebP, max 150KB)</Label>
                  {form.logoDataUrl && (
                    <Button
                      type='button'
                      size='sm'
                      variant='ghost'
                      className='h-6 gap-1 px-2 text-[11px]'
                      onClick={() => setForm({ ...form, logoDataUrl: null })}
                    >
                      <X className='h-3 w-3' />
                      Reset Default
                    </Button>
                  )}
                </div>
                <div className='flex flex-wrap items-center gap-3'>
                  <label className='border-input bg-background hover:bg-muted inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors'>
                    <Upload className='h-3.5 w-3.5' />
                    Upload Logo
                    <input
                      type='file'
                      accept='image/png,image/jpeg,image/webp,image/svg+xml,image/gif'
                      className='hidden'
                      onChange={handleLogoUpload}
                    />
                  </label>
                  <div className='bg-background inline-flex h-8 items-center gap-2 rounded-md border px-3 text-xs font-medium'>
                    <OAuthProviderIcon
                      kind={form.kind}
                      name={form.name || 'Provider'}
                      logoDataUrl={form.logoDataUrl}
                      className='h-4 w-4'
                    />
                    <span>{form.name || 'Provider'}</span>
                  </div>
                </div>
              </div>

              {/* Standard OAuth 2.0 Endpoints */}
              <div className='space-y-2.5 rounded-lg border p-3'>
                <div className='text-xs font-medium'>Standard OAuth 2.0 / OIDC Endpoints</div>
                <div className='space-y-1'>
                  <Label className='text-[11px]'>Authorization URL</Label>
                  <Input
                    className='h-8 font-mono text-xs'
                    required
                    placeholder='https://s.eus/oauth/authorize'
                    value={form.authorizationUrl}
                    onChange={(e) => setForm({ ...form, authorizationUrl: e.target.value })}
                  />
                </div>
                <div className='space-y-1'>
                  <Label className='text-[11px]'>Token URL</Label>
                  <Input
                    className='h-8 font-mono text-xs'
                    required
                    placeholder='https://s.eus/api/oauth/token'
                    value={form.tokenUrl}
                    onChange={(e) => setForm({ ...form, tokenUrl: e.target.value })}
                  />
                </div>
                <div className='space-y-1'>
                  <Label className='text-[11px]'>UserInfo URL</Label>
                  <Input
                    className='h-8 font-mono text-xs'
                    placeholder='https://s.eus/api/oauth/userinfo'
                    value={form.userInfoUrl}
                    onChange={(e) => setForm({ ...form, userInfoUrl: e.target.value })}
                  />
                </div>
                <div className='grid grid-cols-1 gap-2.5 sm:grid-cols-3'>
                  <div className='space-y-1'>
                    <Label className='text-[11px]'>Scopes</Label>
                    <Input
                      className='h-8 font-mono text-xs'
                      placeholder='openid profile email'
                      value={form.scopes}
                      onChange={(e) => setForm({ ...form, scopes: e.target.value })}
                    />
                  </div>
                  <div className='space-y-1'>
                    <Label className='text-[11px]'>Sort Order</Label>
                    <Input
                      className='h-8 font-mono text-xs'
                      type='number'
                      min={0}
                      max={9999}
                      value={form.sortOrder}
                      onChange={(e) => setForm({ ...form, sortOrder: Number(e.target.value) || 0 })}
                    />
                  </div>
                  <div className='space-y-1'>
                    <Label className='text-[11px]'>Signup Bonus Quota</Label>
                    <Input
                      className='h-8 font-mono text-xs'
                      type='number'
                      min={0}
                      max={100000}
                      value={form.signupBonusQuota}
                      onChange={(e) =>
                        setForm({ ...form, signupBonusQuota: Number(e.target.value) || 0 })
                      }
                    />
                  </div>
                </div>
                <p className='text-muted-foreground text-[10px] leading-snug'>
                  Signup Bonus Quota: extra domain registration quota granted to users who REGISTER
                  via this provider, stacked on top of the invite reward. Set to 0 to disable the
                  bonus.
                </p>
                <div className='flex items-center justify-between pt-1'>
                  <Label className='text-xs'>Use PKCE (S256 — recommended for SEUS / OIDC)</Label>
                  <Switch
                    checked={form.usePkce}
                    onCheckedChange={(v) => setForm({ ...form, usePkce: v })}
                  />
                </div>
              </div>

              <DialogFooter>
                <Button
                  type='button'
                  variant='outline'
                  size='sm'
                  onClick={() => setDialogOpen(false)}
                >
                  Cancel
                </Button>
                <Button type='submit' size='sm' disabled={saving}>
                  {saving ? 'Saving...' : form.id ? 'Save Changes' : 'Add Provider'}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent className='sm:max-w-md'>
          <DialogHeader>
            <DialogTitle className='text-base'>Delete OAuth Provider</DialogTitle>
            <DialogDescription className='text-xs'>
              Remove <strong>{deleteTarget?.name}</strong> (<code>/{deleteTarget?.slug}</code>)?
              Existing user accounts remain intact, but users will no longer see this login button.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type='button'
              variant='outline'
              size='sm'
              onClick={() => setDeleteTarget(null)}
              disabled={deleting}
            >
              Cancel
            </Button>
            <Button
              type='button'
              variant='destructive'
              size='sm'
              onClick={() => void confirmDelete()}
              disabled={deleting}
            >
              {deleting ? 'Deleting...' : 'Delete'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
