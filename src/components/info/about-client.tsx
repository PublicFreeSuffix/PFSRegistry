'use client';

import React from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  Globe,
  HeartHandshake,
  Mail,
  Scale,
  ShieldCheck,
  Sparkles
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useI18n } from '@/components/i18n/i18n-provider';
import { resolveLegalVariables } from '@/core/legal/documents';
import type { PublicSiteConfig } from '@/services/settings';

export function AboutClient({
  site,
  requestOrigin,
  totalRegisteredDomains,
  activeSuffixCount
}: {
  site: PublicSiteConfig;
  requestOrigin?: string;
  totalRegisteredDomains: number;
  activeSuffixCount: number;
}) {
  const { locale, dict } = useI18n();
  const isZh = locale === 'zh-CN';
  const vars = resolveLegalVariables(site, requestOrigin);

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
          <Sparkles className='h-3 w-3' />
          {isZh ? '关于项目' : 'About'}
        </Badge>
      </div>

      <Card>
        <CardHeader className='space-y-2 pb-3'>
          <CardTitle className='text-xl font-bold tracking-tight'>
            {isZh ? `关于 ${vars.brandName}` : `About ${vars.brandName}`}
          </CardTitle>
          <p className='text-muted-foreground text-xs leading-relaxed'>
            {isZh
              ? `${vars.brandName}${site.homepageUrl.trim() ? `（${site.homepageUrl.trim()}）` : ''}是一项面向全球个人创作者、学生与独立开发者的公益免费域名项目。我们相信，拥有一个简洁、体面且由自己掌控解析的专属域名，不应当被高昂的年费或信用卡门槛所阻挡。`
              : `${vars.brandName}${site.homepageUrl.trim() ? ` (${site.homepageUrl.trim()})` : ''} is a public-benefit free domain initiative for independent creators, students, and builders worldwide. We believe a clean, memorable domain with full DNS freedom should be accessible to everyone without paywalls.`}
          </p>
        </CardHeader>
        <CardContent className='grid grid-cols-2 gap-3 border-t pt-3 text-center'>
          <div className='bg-muted/40 rounded-xl border p-3'>
            <div className='font-mono text-xl font-bold'>
              {totalRegisteredDomains.toLocaleString()}
            </div>
            <div className='text-muted-foreground text-[11px]'>
              {isZh ? '累计免费注册域名' : 'Free Domains Registered'}
            </div>
          </div>
          <div className='bg-muted/40 rounded-xl border p-3'>
            <div className='font-mono text-xl font-bold'>{activeSuffixCount}</div>
            <div className='text-muted-foreground text-[11px]'>
              {isZh ? '开放注册域名后缀' : 'Active Domain Suffixes'}
            </div>
          </div>
        </CardContent>
      </Card>

      <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
        <Card>
          <CardContent className='space-y-1.5 p-4'>
            <div className='flex items-center gap-2 text-sm font-semibold'>
              <HeartHandshake className='text-primary h-4 w-4' />
              <span>{isZh ? '纯粹公益初心' : 'Public-Benefit Mission'}</span>
            </div>
            <p className='text-muted-foreground text-xs leading-relaxed'>
              {isZh
                ? '免费提供 1–3 年注册期限与到期前免费续期，不植入停放广告、不捆绑收费套餐，专注服务真实正当的个人网站、开源项目与个人 DNS 解析需求。'
                : 'Free 1–3 year registration and free renewals with zero parking ads or upsells—dedicated to real personal websites, open-source projects, and personal DNS.'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className='space-y-1.5 p-4'>
            <div className='flex items-center gap-2 text-sm font-semibold'>
              <ShieldCheck className='text-primary h-4 w-4' />
              <span>{isZh ? '清朗共治与信誉守护' : 'Clean & Trusted Namespace'}</span>
            </div>
            <p className='text-muted-foreground text-xs leading-relaxed'>
              {isZh
                ? '域名后缀的长期信誉属于每一位合法用户。我们对钓鱼、恶意软件与垃圾滥用零容忍，并设立反滥用举报额度奖励机制，诚邀社区共同守护。'
                : 'Namespace reputation belongs to every legitimate user. We enforce zero tolerance for phishing or malware and reward verified community abuse reports with bonus quota.'}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className='space-y-2.5 p-4 text-xs'>
          <div className='font-semibold'>{isZh ? '品牌与合规信息' : 'Brand & Governance'}</div>
          <div className='text-muted-foreground space-y-1.5'>
            {site.homepageUrl.trim() && (
              <div className='flex items-center gap-2'>
                <Globe className='h-3.5 w-3.5 shrink-0' />
                <span>
                  {isZh ? '官方网站：' : 'Official Website: '}
                  <a
                    href={site.homepageUrl.trim()}
                    target='_blank'
                    rel='noopener noreferrer'
                    className='text-primary hover:underline'
                  >
                    {site.homepageUrl.trim()}
                  </a>
                </span>
              </div>
            )}
            <div className='flex items-center gap-2'>
              <Mail className='h-3.5 w-3.5 shrink-0' />
              <span>
                {isZh ? '官方联系邮箱：' : 'Official Contact Email: '}
                <a href={`mailto:${vars.contactEmail}`} className='text-primary hover:underline'>
                  {vars.contactEmail}
                </a>
              </span>
            </div>
            <div className='flex items-center gap-2'>
              <Scale className='h-3.5 w-3.5 shrink-0' />
              <span>{vars.copyrightName}</span>
            </div>
          </div>

          <div className='flex flex-wrap gap-2 border-t pt-3'>
            <Link
              href='/contact'
              className='text-primary inline-flex items-center gap-1 font-medium hover:underline'
            >
              {isZh ? '联系我们' : 'Contact Us'}
              <ArrowRight className='h-3 w-3' />
            </Link>
            <span className='text-muted-foreground'>·</span>
            <Link
              href='/abuse'
              className='text-destructive inline-flex items-center gap-1 font-medium hover:underline'
            >
              {isZh ? '反滥用举报与奖励' : 'Report Abuse & Rewards'}
              <ArrowRight className='h-3 w-3' />
            </Link>
            <span className='text-muted-foreground'>·</span>
            <Link href='/legal/terms' className='text-muted-foreground hover:text-foreground'>
              {isZh ? '服务协议' : 'Terms'}
            </Link>
            <span className='text-muted-foreground'>·</span>
            <Link href='/legal/privacy' className='text-muted-foreground hover:text-foreground'>
              {isZh ? '隐私协议' : 'Privacy'}
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
