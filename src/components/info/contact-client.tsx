'use client';

import React from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Copy,
  ExternalLink,
  FileSearch,
  Globe,
  Mail,
  MessageSquare,
  Send,
  ShieldAlert
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useI18n } from '@/components/i18n/i18n-provider';
import { resolveLegalVariables } from '@/core/legal/documents';
import type { PublicSiteConfig } from '@/services/settings';

export function ContactClient({
  site,
  requestOrigin
}: {
  site: PublicSiteConfig;
  requestOrigin?: string;
}) {
  const { locale, dict } = useI18n();
  const isZh = locale === 'zh-CN';
  const vars = resolveLegalVariables(site, requestOrigin);

  const copyEmail = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(vars.contactEmail);
      toast.success(isZh ? '已复制联系邮箱' : 'Contact email copied');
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
        <Badge variant='outline' className='gap-1 text-[11px]'>
          <Mail className='h-3 w-3' />
          {isZh ? '联系我们' : 'Contact Us'}
        </Badge>
      </div>

      <Card>
        <CardHeader className='space-y-1.5 pb-3'>
          <CardTitle className='text-xl font-bold tracking-tight'>
            {isZh ? `联系 ${vars.brandName}` : `Contact ${vars.brandName}`}
          </CardTitle>
          <CardDescription className='text-xs leading-relaxed'>
            {isZh
              ? '无论是域名使用咨询、公益合作建议、隐私权利申请还是账户支持，都可以通过以下官方渠道与我们取得联系。'
              : 'Reach our team for domain support, community inquiries, privacy requests, or partnership proposals via the official channels below.'}
          </CardDescription>
        </CardHeader>
        <CardContent className='space-y-3 border-t pt-4'>
          <div className='bg-muted/40 flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5'>
            <div className='min-w-0 space-y-0.5'>
              <div className='text-muted-foreground text-[11px]'>
                {isZh ? '官方支持与商务邮箱' : 'Official Support & Legal Email'}
              </div>
              <div className='truncate font-mono text-sm font-semibold'>{vars.contactEmail}</div>
            </div>
            <div className='flex gap-1.5'>
              <Button
                type='button'
                variant='outline'
                size='sm'
                onClick={copyEmail}
                className='gap-1.5'
              >
                <Copy className='h-3.5 w-3.5' />
                {isZh ? '复制邮箱' : 'Copy'}
              </Button>
              <a
                href={`mailto:${vars.contactEmail}?subject=${encodeURIComponent(`[${vars.brandName}] Inquiry`)}`}
              >
                <Button type='button' size='sm' className='gap-1.5'>
                  <Mail className='h-3.5 w-3.5' />
                  {isZh ? '发送邮件' : 'Send Email'}
                </Button>
              </a>
            </div>
          </div>

          <div className='grid grid-cols-1 gap-2.5 sm:grid-cols-2'>
            {site.homepageUrl.trim() && (
              <a
                href={site.homepageUrl.trim()}
                target='_blank'
                rel='noopener noreferrer'
                className='bg-card hover:bg-muted/50 flex items-center justify-between rounded-xl border p-3 text-xs transition-colors'
              >
                <div className='flex min-w-0 items-center gap-2'>
                  <Globe className='text-primary h-4 w-4 shrink-0' />
                  <div className='min-w-0'>
                    <div className='font-medium'>{isZh ? '官方网站' : 'Official Website'}</div>
                    <div className='text-muted-foreground truncate text-[11px]'>
                      {site.homepageUrl.trim()}
                    </div>
                  </div>
                </div>
                <ExternalLink className='text-muted-foreground h-3.5 w-3.5 shrink-0' />
              </a>
            )}

            <a
              href='https://whois9.org'
              target='_blank'
              rel='noopener noreferrer'
              className='bg-card hover:bg-muted/50 flex items-center justify-between rounded-xl border p-3 text-xs transition-colors'
            >
              <div className='flex min-w-0 items-center gap-2'>
                <FileSearch className='text-primary h-4 w-4 shrink-0' />
                <div className='min-w-0'>
                  <div className='font-medium'>{isZh ? 'Whois 公共查询' : 'Whois Lookup'}</div>
                  <div className='text-muted-foreground truncate text-[11px]'>whois9.org</div>
                </div>
              </div>
              <ExternalLink className='text-muted-foreground h-3.5 w-3.5 shrink-0' />
            </a>

            {site.forumUrl.trim() && (
              <a
                href={site.forumUrl.trim()}
                target='_blank'
                rel='noopener noreferrer'
                className='bg-card hover:bg-muted/50 flex items-center justify-between rounded-xl border p-3 text-xs transition-colors'
              >
                <div className='flex min-w-0 items-center gap-2'>
                  <MessageSquare className='text-primary h-4 w-4 shrink-0' />
                  <div className='min-w-0'>
                    <div className='font-medium'>{isZh ? '社区帮助论坛' : 'Community Forum'}</div>
                    <div className='text-muted-foreground truncate text-[11px]'>
                      {site.forumUrl.trim()}
                    </div>
                  </div>
                </div>
                <ExternalLink className='text-muted-foreground h-3.5 w-3.5 shrink-0' />
              </a>
            )}

            {site.telegramUrl.trim() && (
              <a
                href={site.telegramUrl.trim()}
                target='_blank'
                rel='noopener noreferrer'
                className='bg-card hover:bg-muted/50 flex items-center justify-between rounded-xl border p-3 text-xs transition-colors'
              >
                <div className='flex min-w-0 items-center gap-2'>
                  <Send className='text-primary h-4 w-4 shrink-0' />
                  <div className='min-w-0'>
                    <div className='font-medium'>
                      {isZh ? 'Telegram 官方群组' : 'Telegram Group'}
                    </div>
                    <div className='text-muted-foreground truncate text-[11px]'>
                      {site.telegramUrl.trim()}
                    </div>
                  </div>
                </div>
                <ExternalLink className='text-muted-foreground h-3.5 w-3.5 shrink-0' />
              </a>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Abuse redirect card */}
      <Card className='border-destructive/30 bg-destructive/5'>
        <CardContent className='flex flex-col items-start justify-between gap-3 p-4 sm:flex-row sm:items-center'>
          <div className='flex items-start gap-2.5'>
            <ShieldAlert className='text-destructive mt-0.5 h-4 w-4 shrink-0' />
            <div className='space-y-0.5 text-xs'>
              <div className='font-semibold'>
                {isZh
                  ? '要举报滥用、钓鱼或恶意域名？'
                  : 'Need to report phishing, malware, or abuse?'}
              </div>
              <p className='text-muted-foreground text-[11px]'>
                {isZh
                  ? '请前往专属反滥用举报页面提交证据，核实通过还可获得免费域名注册额度奖励。'
                  : 'Use our dedicated Anti-Abuse Report page—verified reporters earn bonus domain quota.'}
              </p>
            </div>
          </div>
          <Link href='/abuse'>
            <Button type='button' variant='destructive' size='sm' className='shrink-0 text-xs'>
              {isZh ? '前往反滥用举报' : 'Report Abuse'}
            </Button>
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
