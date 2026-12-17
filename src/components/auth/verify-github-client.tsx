'use client';

import React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AlertCircle, ArrowLeft, Github, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useI18n } from '@/components/i18n/i18n-provider';
import type { PublicSiteConfig } from '@/services/settings';

export function VerifyGithubClient({
  site,
  targetEmail
}: {
  site: PublicSiteConfig;
  targetEmail: string | null;
}) {
  const { locale } = useI18n();
  const searchParams = useSearchParams();
  const errorParam = searchParams.get('error');
  const isZh = locale === 'zh-CN';

  const errorMessage = (() => {
    switch (errorParam) {
      case 'github_account_too_new':
        return isZh
          ? `您的 GitHub 账号注册时长未满 ${site.githubMinAgeMonths} 个月，暂无法完成开发者验证。`
          : `Your GitHub account must be at least ${site.githubMinAgeMonths} month(s) old to complete verification.`;
      case 'github_already_linked':
        return isZh
          ? '该 GitHub 账号已被其他账户绑定。一个 GitHub 账号仅可关联一个账户，禁止一对多绑定。'
          : 'This GitHub account is already linked to another user. Each GitHub account can only verify one account.';
      case 'banned':
        return isZh ? '该账户已被封禁。' : 'This account has been suspended.';
      case 'oauth_failed':
        return isZh
          ? 'GitHub 授权验证失败，请重试。'
          : 'GitHub verification failed. Please try again.';
      default:
        return null;
    }
  })();

  return (
    <div className='mx-auto max-w-md space-y-4 py-6'>
      <Link
        href='/auth/signin'
        className='text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-xs font-medium'
      >
        <ArrowLeft className='h-3.5 w-3.5' />
        {isZh ? '返回登录页' : 'Back to Sign In'}
      </Link>

      <Card>
        <CardHeader className='space-y-1.5 text-center'>
          <div className='bg-primary/10 text-primary mx-auto flex h-10 w-10 items-center justify-center rounded-full'>
            <ShieldCheck className='h-5 w-5' />
          </div>
          <CardTitle className='text-lg'>
            {isZh ? '补充验证 GitHub 开发者身份' : 'Verify GitHub Developer Account'}
          </CardTitle>
          <CardDescription className='text-xs leading-relaxed'>
            {isZh
              ? '当前平台已开启 GitHub 开发者身份强制验证。完成验证后即可进入登录状态并注册免费子域名。'
              : 'GitHub developer verification is required to complete sign-in and register domains.'}
          </CardDescription>
        </CardHeader>

        <CardContent className='space-y-4'>
          {targetEmail && (
            <div className='bg-muted/50 rounded-lg border px-3 py-2 text-center text-xs'>
              <span className='text-muted-foreground'>
                {isZh ? '待验证账户：' : 'Pending account: '}
              </span>
              <span className='font-mono font-medium'>{targetEmail}</span>
            </div>
          )}

          {errorMessage && (
            <div className='border-destructive/40 bg-destructive/10 text-destructive flex items-start gap-2 rounded-lg border p-3 text-xs'>
              <AlertCircle className='mt-0.5 h-4 w-4 shrink-0' />
              <span>{errorMessage}</span>
            </div>
          )}

          <ul className='text-muted-foreground list-disc space-y-1.5 pl-4 text-xs leading-relaxed'>
            {site.githubMinAgeMonths > 0 && (
              <li>
                {isZh
                  ? `GitHub 账号注册时间须满 ${site.githubMinAgeMonths} 个月以上。`
                  : `GitHub account must be at least ${site.githubMinAgeMonths} month(s) old.`}
              </li>
            )}
            <li>
              {isZh
                ? '严格 1:1 唯一关联：一个 GitHub 账号仅可认证并绑定一个平台账户。'
                : 'Strict 1:1 binding: each GitHub account can only verify one platform account.'}
            </li>
            <li>
              {isZh
                ? '验证通过前不会建立正式登录态，亦无法进行域名注册。'
                : 'Sign-in and domain registration remain locked until verification succeeds.'}
            </li>
          </ul>

          {site.oauthProviders.github ? (
            <Button
              type='button'
              className='w-full gap-2'
              onClick={() => {
                const ghSlug =
                  site.oauthProviderList?.find((p) => p.kind === 'github')?.slug || 'github';
                window.location.href = `/api/auth/oauth/${encodeURIComponent(ghSlug)}?mode=verify`;
              }}
            >
              <Github className='h-4 w-4' />
              {isZh ? '前往 GitHub 完成开发者验证' : 'Verify with GitHub'}
            </Button>
          ) : (
            <div className='border-destructive/40 bg-destructive/10 text-destructive rounded-lg border p-3 text-center text-xs'>
              {isZh
                ? '管理员尚未配置 GitHub OAuth 凭据，请联系站点管理员。'
                : 'GitHub OAuth is not configured yet. Please contact the administrator.'}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
