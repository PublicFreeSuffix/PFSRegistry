'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  CheckCircle2,
  Gift,
  Loader2,
  RefreshCw,
  ShieldCheck,
  XCircle
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { useI18n } from '@/components/i18n/i18n-provider';
import { OAuthProviderIcon } from '@/components/auth/oauth-provider-icon';
import type { PublicSiteConfig } from '@/services/settings';
import type { PublicOAuthProviderItem } from '@/services/oauth-providers';

interface InviteValidationState {
  status: 'idle' | 'checking' | 'valid' | 'invalid';
  inviterName?: string;
  rewardQuota?: number;
  reason?: string;
}

export function SignInClient({ site }: { site: PublicSiteConfig }) {
  const { dict, locale } = useI18n();
  const isZh = locale === 'zh-CN';
  const router = useRouter();
  const searchParams = useSearchParams();
  const errorParam = searchParams.get('error');
  const initialRef = (searchParams.get('ref') || '').trim().toUpperCase();

  const [inviteCode, setInviteCode] = useState(initialRef);
  const [inviteCheck, setInviteCheck] = useState<InviteValidationState>({ status: 'idle' });

  // Mandatory per-document legal agreement checkboxes
  const [agreements, setAgreements] = useState({
    terms: false,
    privacy: false,
    domainReg: false,
    aup: false
  });
  const [agreementWarning, setAgreementWarning] = useState(false);

  const adminPasswordAllowed = site.adminPasswordLoginEnabled !== false;

  const [showAdmin, setShowAdmin] = useState(false);
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [captchaSvg, setCaptchaSvg] = useState<string | null>(null);
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaCode, setCaptchaCode] = useState('');
  const [captchaLoading, setCaptchaLoading] = useState(false);
  const [ipLocked, setIpLocked] = useState(false);
  const [adminLoading, setAdminLoading] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);

  const loadCaptcha = useCallback(async () => {
    if (!adminPasswordAllowed) return;
    setCaptchaLoading(true);
    try {
      const res = await fetch('/api/auth/admin-captcha', { cache: 'no-store' });
      const data = (await res.json()) as {
        svgDataUrl?: string;
        captchaToken?: string;
        error?: string;
        code?: string;
      };
      if (res.status === 429 || data.code === 'ip_locked') {
        setIpLocked(true);
        setCaptchaSvg(null);
        setCaptchaToken('');
        setAdminError(
          data.error ||
            (isZh
              ? '当前 IP 连续失败次数过多，已被封禁 72 小时。'
              : 'Your IP address is locked for 72 hours due to repeated failed attempts.')
        );
      } else if (!res.ok) {
        setCaptchaSvg(null);
        setCaptchaToken('');
        setAdminError(data.error || 'Unable to load verification code');
      } else {
        setIpLocked(false);
        setCaptchaSvg(data.svgDataUrl || null);
        setCaptchaToken(data.captchaToken || '');
        setCaptchaCode('');
      }
    } catch {
      setAdminError(
        isZh ? '加载验证码失败，请重试。' : 'Failed to load captcha. Please try again.'
      );
    } finally {
      setCaptchaLoading(false);
    }
  }, [adminPasswordAllowed, isZh]);

  useEffect(() => {
    if (showAdmin && adminPasswordAllowed) {
      void loadCaptcha();
    }
  }, [showAdmin, adminPasswordAllowed, loadCaptcha]);

  const allAgreed =
    agreements.terms && agreements.privacy && agreements.domainReg && agreements.aup;

  // Auto-validate invite code on mount (if ?ref= present) and debounced on edit
  useEffect(() => {
    if (!site.inviteEnabled) {
      setInviteCheck({ status: 'idle' });
      return;
    }
    const trimmed = inviteCode.trim().toUpperCase();
    if (!trimmed) {
      setInviteCheck({ status: 'idle' });
      return;
    }

    let cancelled = false;
    setInviteCheck({ status: 'checking' });

    const timer = setTimeout(
      async () => {
        try {
          const res = await fetch(`/api/invites/validate?code=${encodeURIComponent(trimmed)}`);
          const data = (await res.json()) as {
            valid?: boolean;
            inviterName?: string;
            rewardQuota?: number;
            reason?: string;
          };
          if (cancelled) return;
          if (data.valid) {
            setInviteCheck({
              status: 'valid',
              inviterName: data.inviterName,
              rewardQuota: data.rewardQuota ?? site.inviteRewardQuota
            });
          } else {
            setInviteCheck({
              status: 'invalid',
              reason: data.reason || 'not_found'
            });
          }
        } catch {
          if (!cancelled) {
            setInviteCheck({ status: 'invalid', reason: 'network_error' });
          }
        }
      },
      initialRef && trimmed === initialRef ? 50 : 350
    );

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [inviteCode, site.inviteEnabled, site.inviteRewardQuota, initialRef]);

  const providers: PublicOAuthProviderItem[] =
    site.oauthProviderList && site.oauthProviderList.length > 0
      ? site.oauthProviderList
      : [
          ...(site.oauthProviders.github
            ? [{ slug: 'github', name: 'GitHub', kind: 'github' as const, logoDataUrl: null }]
            : []),
          ...(site.oauthProviders.google
            ? [{ slug: 'google', name: 'Google', kind: 'google' as const, logoDataUrl: null }]
            : [])
        ];

  const startOAuth = (slug: string) => {
    if (!allAgreed) {
      setAgreementWarning(true);
      toast.error(
        isZh
          ? '请先阅读并逐项勾选同意全部法律协议后再继续登录。'
          : 'Please read and check all required legal agreements before signing in.'
      );
      return;
    }

    const trimmedInvite = inviteCode.trim().toUpperCase();
    // Do NOT block empty invite code on the client even in invite-only mode, because
    // existing users share the same OAuth sign-in button and do not need an invite code.
    // The backend (`completeOAuthSignIn`) enforces `inviteOnlyMode` exclusively for new registrations.
    if (site.inviteEnabled && trimmedInvite && inviteCheck.status === 'checking') {
      toast.info(isZh ? '正在校验邀请码，请稍候…' : 'Validating invite code, please wait…');
      return;
    }
    if (site.inviteEnabled && trimmedInvite && inviteCheck.status === 'invalid') {
      toast.error(
        isZh
          ? '您填写的邀请码无效，请更正或清空后再继续。'
          : 'The entered invite code is invalid. Please fix or clear it before continuing.'
      );
      return;
    }

    const qs = new URLSearchParams();
    if (trimmedInvite && inviteCheck.status === 'valid') {
      qs.set('ref', trimmedInvite);
    }
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    window.location.href = `/api/auth/oauth/${encodeURIComponent(slug)}${suffix}`;
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminLoading(true);
    setAdminError(null);
    try {
      const res = await fetch('/api/auth/admin-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: adminEmail,
          password: adminPassword,
          captchaCode: captchaCode.trim(),
          captchaToken
        })
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        code?: string;
        locked?: boolean;
      };
      if (!res.ok) {
        setAdminError(data.error || 'Login failed');
        if (res.status === 429 || data.locked || data.code === 'ip_locked') {
          setIpLocked(true);
          setCaptchaSvg(null);
          setCaptchaToken('');
        } else if (data.code !== 'admin_password_login_disabled') {
          void loadCaptcha();
        }
      } else {
        router.push('/admin');
        router.refresh();
      }
    } catch {
      setAdminError('Network error');
    } finally {
      setAdminLoading(false);
    }
  };

  const errorMessage =
    errorParam === 'banned'
      ? dict.auth.errBanned
      : errorParam === 'invite_required'
        ? dict.auth.errInviteRequired
        : errorParam === 'github_account_too_new'
          ? `Your GitHub account must be at least ${site.githubMinAgeMonths} month(s) old to sign in.`
          : errorParam === 'github_already_linked'
            ? 'This GitHub account is already linked to another user (1:1 binding enforced).'
            : errorParam
              ? dict.auth.errOauthFailed
              : null;

  const agreementItems: Array<{
    key: keyof typeof agreements;
    label: string;
    href: string;
  }> = [
    {
      key: 'terms',
      label: isZh ? '《用户服务协议》' : 'Terms of Service',
      href: '/legal/terms'
    },
    {
      key: 'privacy',
      label: isZh ? '《隐私协议》' : 'Privacy Policy',
      href: '/legal/privacy'
    },
    {
      key: 'domainReg',
      label: isZh ? '《域名注册协议》' : 'Domain Registration Agreement',
      href: '/legal/domain-registration'
    },
    {
      key: 'aup',
      label: isZh ? '《可接受使用协议》' : 'Acceptable Use Policy',
      href: '/legal/aup'
    }
  ];

  return (
    <div className='mx-auto max-w-md space-y-4 pt-4'>
      <Card>
        <CardHeader className='space-y-1 text-center'>
          <CardTitle className='text-xl'>{dict.auth.signInTitle}</CardTitle>
          <CardDescription>{dict.auth.signInSubtitle}</CardDescription>
        </CardHeader>
        <CardContent className='space-y-4'>
          {errorMessage && (
            <div className='border-destructive/40 bg-destructive/10 text-destructive flex items-start gap-2 rounded-lg border p-3 text-xs'>
              <AlertCircle className='mt-0.5 h-4 w-4 shrink-0' />
              <span>{errorMessage}</span>
            </div>
          )}

          {site.inviteEnabled && (
            <div className='space-y-2'>
              <Label htmlFor='invite-code' className='text-xs'>
                {dict.auth.inviteCodeLabel}{' '}
                <span className='text-muted-foreground'>
                  (
                  {site.inviteOnlyMode
                    ? isZh
                      ? '仅新用户注册必填，老用户留空即可'
                      : 'New sign-ups only; existing users leave blank'
                    : dict.common.optional}
                  )
                </span>
              </Label>
              <div className='relative'>
                <Input
                  id='invite-code'
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                  placeholder={dict.auth.inviteCodePlaceholder}
                  className={`pr-9 font-mono uppercase ${
                    inviteCheck.status === 'invalid'
                      ? 'border-destructive focus-visible:ring-destructive'
                      : inviteCheck.status === 'valid'
                        ? 'border-primary'
                        : ''
                  }`}
                  maxLength={16}
                />
                <span className='pointer-events-none absolute top-2.5 right-2.5'>
                  {inviteCheck.status === 'checking' && (
                    <Loader2 className='text-muted-foreground h-4 w-4 animate-spin' />
                  )}
                  {inviteCheck.status === 'valid' && (
                    <CheckCircle2 className='text-primary h-4 w-4' />
                  )}
                  {inviteCheck.status === 'invalid' && (
                    <XCircle className='text-destructive h-4 w-4' />
                  )}
                </span>
              </div>

              {inviteCheck.status === 'valid' && (
                <div className='border-primary/30 bg-primary/10 text-foreground flex items-start gap-2 rounded-lg border p-2.5 text-xs'>
                  <Gift className='text-primary mt-0.5 h-4 w-4 shrink-0' />
                  <span>
                    {isZh
                      ? `邀请码有效${inviteCheck.inviterName ? `（来自 ${inviteCheck.inviterName}）` : ''}！完成注册后，您和邀请人将各额外获得 +${inviteCheck.rewardQuota ?? site.inviteRewardQuota} 个免费域名额度。`
                      : `Valid invite code${inviteCheck.inviterName ? ` from ${inviteCheck.inviterName}` : ''}! Registering now awards +${inviteCheck.rewardQuota ?? site.inviteRewardQuota} bonus domain quota to both of you.`}
                  </span>
                </div>
              )}

              {inviteCheck.status === 'invalid' && (
                <div className='border-destructive/40 bg-destructive/10 text-destructive flex items-start gap-2 rounded-lg border p-2.5 text-xs'>
                  <AlertCircle className='mt-0.5 h-4 w-4 shrink-0' />
                  <span>
                    {isZh
                      ? '该邀请码无效或已停用，请检查拼写是否正确。'
                      : 'This invite code is invalid or unavailable. Please check and try again.'}
                  </span>
                </div>
              )}

              {site.inviteOnlyMode && inviteCheck.status !== 'valid' && (
                <p className='text-muted-foreground text-xs'>
                  {isZh
                    ? '仅新用户注册需要有效邀请码；已注册用户可直接点击下方按钮登录，无需填写。'
                    : 'Invite code is only required for new registrations. Existing users can sign in directly below without entering one.'}
                </p>
              )}
            </div>
          )}

          {/* Mandatory Per-Agreement Checkboxes */}
          <div
            className={`space-y-2 rounded-lg border p-3 transition-colors ${
              agreementWarning && !allAgreed ? 'border-destructive bg-destructive/5' : 'bg-muted/30'
            }`}
          >
            <div className='text-xs font-medium'>
              {isZh
                ? '请逐项阅读并勾选同意以下协议后继续：'
                : 'Please read and agree to each policy below to continue:'}
            </div>
            <div className='space-y-2'>
              {agreementItems.map((item) => {
                const checked = agreements[item.key];
                return (
                  <label
                    key={item.key}
                    className='flex cursor-pointer items-center gap-2 text-xs leading-snug'
                  >
                    <Checkbox
                      checked={checked}
                      onCheckedChange={(v) => {
                        const next = { ...agreements, [item.key]: Boolean(v) };
                        setAgreements(next);
                        if (next.terms && next.privacy && next.domainReg && next.aup) {
                          setAgreementWarning(false);
                        }
                      }}
                    />
                    <span className='text-muted-foreground'>
                      {isZh ? '我已阅读并同意 ' : 'I have read and agree to the '}
                      <Link
                        href={item.href}
                        target='_blank'
                        className='text-primary font-medium underline underline-offset-2'
                        onClick={(e) => e.stopPropagation()}
                      >
                        {item.label}
                      </Link>
                    </span>
                  </label>
                );
              })}
            </div>
            {agreementWarning && !allAgreed && (
              <p className='text-destructive flex items-center gap-1 pt-0.5 text-[11px] font-medium'>
                <AlertCircle className='h-3.5 w-3.5 shrink-0' />
                {isZh
                  ? '请先阅读并逐项勾选以上全部协议再点击登录。'
                  : 'You must check all 4 agreements above before signing in.'}
              </p>
            )}
          </div>

          {/* Clean Icon + Text OAuth Buttons */}
          {providers.length > 0 ? (
            <div
              className={`grid gap-2.5 ${providers.length >= 2 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}
            >
              {providers.map((p) => (
                <Button
                  key={p.slug}
                  type='button'
                  variant='outline'
                  className='h-10 w-full cursor-pointer justify-center gap-2 font-medium'
                  onClick={() => startOAuth(p.slug)}
                >
                  <OAuthProviderIcon
                    kind={p.kind}
                    name={p.name}
                    logoDataUrl={p.logoDataUrl}
                    className='h-4 w-4'
                  />
                  <span className='truncate'>{p.name}</span>
                </Button>
              ))}
            </div>
          ) : (
            <p className='text-muted-foreground rounded-lg border border-dashed p-3 text-center text-xs'>
              {dict.auth.noProviders}
            </p>
          )}

          {adminPasswordAllowed && (
            <>
              <Separator />

              <div className='text-center'>
                <button
                  type='button'
                  onClick={() => setShowAdmin((v) => !v)}
                  className='text-muted-foreground hover:text-foreground inline-flex cursor-pointer items-center gap-1.5 text-xs transition-colors'
                >
                  <ShieldCheck className='h-3.5 w-3.5' />
                  {dict.auth.adminSignInToggle}
                </button>
              </div>

              {showAdmin && (
                <form onSubmit={handleAdminLogin} className='space-y-3 pt-1'>
                  {adminError && (
                    <div className='border-destructive/40 bg-destructive/10 text-destructive flex items-start gap-2 rounded-lg border p-2.5 text-xs'>
                      <AlertCircle className='mt-0.5 h-4 w-4 shrink-0' />
                      <span>{adminError}</span>
                    </div>
                  )}
                  <div className='space-y-1'>
                    <Label htmlFor='admin-email' className='text-xs'>
                      {dict.auth.adminEmail}
                    </Label>
                    <Input
                      id='admin-email'
                      type='email'
                      value={adminEmail}
                      onChange={(e) => setAdminEmail(e.target.value)}
                      disabled={ipLocked}
                      required
                    />
                  </div>
                  <div className='space-y-1'>
                    <Label htmlFor='admin-pass' className='text-xs'>
                      {dict.auth.adminPassword}
                    </Label>
                    <Input
                      id='admin-pass'
                      type='password'
                      value={adminPassword}
                      onChange={(e) => setAdminPassword(e.target.value)}
                      disabled={ipLocked}
                      required
                    />
                  </div>
                  <div className='space-y-1.5'>
                    <div className='flex items-center justify-between'>
                      <Label htmlFor='admin-captcha' className='text-xs'>
                        {isZh ? '6 位数字验证码' : '6-Digit Verification Code'}
                      </Label>
                      <button
                        type='button'
                        onClick={() => void loadCaptcha()}
                        disabled={captchaLoading || ipLocked}
                        className='text-muted-foreground hover:text-foreground inline-flex cursor-pointer items-center gap-1 text-[11px] disabled:opacity-50'
                      >
                        <RefreshCw className={`h-3 w-3 ${captchaLoading ? 'animate-spin' : ''}`} />
                        {isZh ? '换一张' : 'Refresh'}
                      </button>
                    </div>
                    <div className='flex items-center gap-2'>
                      <div className='bg-muted/40 flex h-10 w-[144px] shrink-0 items-center justify-center overflow-hidden rounded-md border'>
                        {captchaLoading ? (
                          <Loader2 className='text-muted-foreground h-4 w-4 animate-spin' />
                        ) : captchaSvg ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={captchaSvg}
                            alt='Verification code'
                            className='h-full w-full cursor-pointer object-contain select-none'
                            onClick={() => void loadCaptcha()}
                          />
                        ) : (
                          <span className='text-muted-foreground text-[11px]'>
                            {ipLocked ? (isZh ? '已封禁' : 'Locked') : '--'}
                          </span>
                        )}
                      </div>
                      <Input
                        id='admin-captcha'
                        type='text'
                        inputMode='numeric'
                        autoComplete='off'
                        maxLength={6}
                        pattern='\d{6}'
                        placeholder={isZh ? '输入 6 位数字' : '6 digits'}
                        value={captchaCode}
                        onChange={(e) =>
                          setCaptchaCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                        }
                        disabled={ipLocked || !captchaToken}
                        className='font-mono tracking-widest'
                        required
                      />
                    </div>
                    <p className='text-muted-foreground text-[11px]'>
                      {isZh
                        ? '安全策略：同一真实 IP 连续验证失败 3 次将被自动封禁 72 小时。'
                        : 'Security policy: 3 consecutive failed attempts from the same IP will ban that IP for 72 hours.'}
                    </p>
                  </div>
                  <Button
                    type='submit'
                    size='sm'
                    className='w-full'
                    disabled={
                      adminLoading || ipLocked || !captchaToken || captchaCode.trim().length !== 6
                    }
                  >
                    {adminLoading ? dict.common.loading : dict.auth.adminSignInBtn}
                  </Button>
                </form>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
