'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Copy,
  Gift,
  Mail,
  ShieldAlert,
  Sparkles
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
import { useI18n } from '@/components/i18n/i18n-provider';
import { resolveLegalVariables } from '@/core/legal/documents';
import type { PublicSiteConfig } from '@/services/settings';

const ABUSE_CATEGORIES = [
  { id: 'phishing', zh: '网络钓鱼 / 仿冒欺诈', en: 'Phishing / Brand Impersonation' },
  { id: 'malware', zh: '恶意软件 / 木马 / C2', en: 'Malware / Trojan / C2' },
  { id: 'spam', zh: '垃圾邮件 / 欺诈营销', en: 'Spam / Unsolicited Bulk Messaging' },
  { id: 'scam', zh: '金融诈骗 / 非法内容', en: 'Scam / Fraud / Illegal Content' },
  { id: 'copyright', zh: '商标抢注 / 版权侵权', en: 'Trademark / Copyright Infringement' },
  { id: 'other', zh: '其他违反可接受使用协议', en: 'Other AUP Violation' }
] as const;

export function AbuseReportClient({
  site,
  requestOrigin,
  userEmail
}: {
  site: PublicSiteConfig;
  requestOrigin?: string;
  userEmail?: string | null;
}) {
  const { locale, dict } = useI18n();
  const isZh = locale === 'zh-CN';
  const vars = resolveLegalVariables(site, requestOrigin);

  const [fqdn, setFqdn] = useState('');
  const [category, setCategory] = useState<string>('phishing');
  const [evidenceUrl, setEvidenceUrl] = useState('');
  const [reporterAccountEmail, setReporterAccountEmail] = useState(userEmail ?? '');
  const [details, setDetails] = useState('');

  const selectedCatLabel = useMemo(() => {
    const found = ABUSE_CATEGORIES.find((c) => c.id === category);
    return found ? (isZh ? found.zh : found.en) : category;
  }, [category, isZh]);

  const emailSubject = `[${vars.brandName} Abuse Report] ${fqdn.trim() || '<domain>'} — ${selectedCatLabel}`;
  const emailBody = useMemo(() => {
    const lines = isZh
      ? [
          `您好 ${vars.brandName} 反滥用安全团队：`,
          '',
          `涉事域名（FQDN）：${fqdn.trim() || '（请填写完整域名）'}`,
          `违规类型：${selectedCatLabel}`,
          `违规页面/证据链接：${evidenceUrl.trim() || '（请粘贴 URL 或附带截图）'}`,
          `我的平台账户邮箱（用于发放额度奖励，选填）：${reporterAccountEmail.trim() || '未填写'}`,
          '',
          '详细说明与客观证据：',
          details.trim() || '（请简述发现的违规事实，并可在邮件附件中附上截图或日志）',
          '',
          `来源站点：${vars.siteUrl}`
        ]
      : [
          `Hello ${vars.brandName} Anti-Abuse Team,`,
          '',
          `Offending Domain (FQDN): ${fqdn.trim() || '<enter full domain>'}`,
          `Violation Category: ${selectedCatLabel}`,
          `Evidence URL / Reference: ${evidenceUrl.trim() || '<paste URL or attach screenshots>'}`,
          `My Registry Account Email (optional, for quota reward): ${reporterAccountEmail.trim() || 'N/A'}`,
          '',
          'Details & Supporting Evidence:',
          details.trim() || '<describe the abuse and attach screenshots/logs if available>',
          '',
          `Submitted via: ${vars.siteUrl}`
        ];
    return lines.join('\n');
  }, [
    details,
    evidenceUrl,
    fqdn,
    isZh,
    reporterAccountEmail,
    selectedCatLabel,
    vars.brandName,
    vars.siteUrl
  ]);

  const mailtoHref = `mailto:${vars.contactEmail}?subject=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(emailBody)}`;

  const copyText = (text: string, msg: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(text);
      toast.success(msg);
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
        <Badge variant='destructive' className='gap-1 text-[11px]'>
          <ShieldAlert className='h-3 w-3' />
          {isZh ? '反滥用守护中心' : 'Anti-Abuse Center'}
        </Badge>
      </div>

      {/* Positive Community Advocacy & Reward Hero */}
      <Card className='border-primary/30 bg-primary/5'>
        <CardHeader className='space-y-2 pb-3'>
          <div className='flex flex-wrap items-center gap-2'>
            <Badge variant='default' className='gap-1 text-[11px]'>
              <Gift className='h-3 w-3' />
              {isZh ? '举报成功赢取域名注册额度奖励' : 'Verified Reports Earn Bonus Domain Quota'}
            </Badge>
          </div>
          <CardTitle className='text-xl font-bold tracking-tight'>
            {isZh
              ? `共同守护 ${vars.brandName} 清朗的免费域名生态`
              : `Help Keep ${vars.brandName} Clean & Trustworthy`}
          </CardTitle>
          <CardDescription className='text-foreground/80 text-xs leading-relaxed'>
            {isZh
              ? '公益免费域名的长久信誉，离不开每一位开发者的共同监督。我们大力提倡并诚挚感谢社区成员积极举报钓鱼、恶意软件、诈骗或垃圾滥用域名——每一条经核实并成功处置的有效举报，我们都将向举报人账户发放额外的免费域名注册额度作为感谢奖励！'
              : 'A healthy, trusted free domain namespace depends on all of us. We warmly encourage community members to report phishing, malware, scams, or AUP violations—every verified report that results in enforcement earns bonus free domain registration quota on your account!'}
          </CardDescription>
        </CardHeader>
        <CardContent className='grid grid-cols-1 gap-2.5 border-t pt-3 text-xs sm:grid-cols-3'>
          <div className='bg-background/80 flex items-start gap-2 rounded-xl border p-2.5'>
            <Sparkles className='text-primary mt-0.5 h-4 w-4 shrink-0' />
            <div>
              <div className='font-semibold'>{isZh ? '快速核查响应' : 'Rapid Triage'}</div>
              <div className='text-muted-foreground text-[11px]'>
                {isZh
                  ? '高危钓鱼与恶意软件优先立即处置'
                  : 'Phishing & malware prioritized immediately'}
              </div>
            </div>
          </div>
          <div className='bg-background/80 flex items-start gap-2 rounded-xl border p-2.5'>
            <Award className='text-primary mt-0.5 h-4 w-4 shrink-0' />
            <div>
              <div className='font-semibold'>{isZh ? '成功即奖额度' : 'Quota Reward'}</div>
              <div className='text-muted-foreground text-[11px]'>
                {isZh
                  ? '核实违规后赠送额外免费域名额度'
                  : 'Verified reports earn extra domain slots'}
              </div>
            </div>
          </div>
          <div className='bg-background/80 flex items-start gap-2 rounded-xl border p-2.5'>
            <CheckCircle2 className='text-primary mt-0.5 h-4 w-4 shrink-0' />
            <div>
              <div className='font-semibold'>{isZh ? '隐私严格保密' : 'Confidential'}</div>
              <div className='text-muted-foreground text-[11px]'>
                {isZh ? '绝不向被举报方泄露举报人信息' : 'Reporter identity is never disclosed'}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Email Report Builder */}
      <Card>
        <CardHeader className='space-y-1 pb-3'>
          <CardTitle className='flex items-center gap-2 text-sm'>
            <Mail className='text-destructive h-4 w-4' />
            {isZh ? '通过电子邮件提交反滥用举报' : 'Submit an Abuse Report via Email'}
          </CardTitle>
          <CardDescription className='text-xs'>
            {isZh ? (
              <>
                请发送举报邮件至官方反滥用邮箱{' '}
                <code className='text-foreground font-mono font-semibold'>{vars.contactEmail}</code>
                。您可在下方填写要点，一键拉起邮件客户端或复制规范模板。
              </>
            ) : (
              <>
                Send your report to{' '}
                <code className='text-foreground font-mono font-semibold'>{vars.contactEmail}</code>
                . Fill in the quick helper below to launch a pre-formatted email or copy the
                template.
              </>
            )}
          </CardDescription>
        </CardHeader>
        <CardContent className='space-y-3.5'>
          <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
            <div className='space-y-1'>
              <Label className='text-xs'>
                {isZh ? '涉事完整域名（FQDN）' : 'Offending Domain (FQDN)'}
              </Label>
              <Input
                value={fqdn}
                onChange={(e) => setFqdn(e.target.value)}
                placeholder='bad-example.yourdomain.org'
                className='font-mono text-xs'
              />
            </div>

            <div className='space-y-1'>
              <Label className='text-xs'>{isZh ? '违规类型' : 'Violation Category'}</Label>
              <Select
                value={category}
                onValueChange={(val) => {
                  if (val) setCategory(val);
                }}
              >
                <SelectTrigger className='h-9 w-full text-xs'>
                  <SelectValue>{selectedCatLabel}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {ABUSE_CATEGORIES.map((c) => (
                    <SelectItem key={c.id} value={c.id} className='text-xs'>
                      {isZh ? c.zh : c.en}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className='space-y-1'>
              <Label className='text-xs'>
                {isZh ? '违规页面链接 / 证据 URL（选填）' : 'Evidence URL (optional)'}
              </Label>
              <Input
                value={evidenceUrl}
                onChange={(e) => setEvidenceUrl(e.target.value)}
                placeholder='https://...'
                className='font-mono text-xs'
              />
            </div>

            <div className='space-y-1'>
              <Label className='text-xs'>
                {isZh
                  ? '您的注册邮箱（用于发放额度奖励，选填）'
                  : 'Your Account Email (for reward, optional)'}
              </Label>
              <Input
                type='email'
                value={reporterAccountEmail}
                onChange={(e) => setReporterAccountEmail(e.target.value)}
                placeholder='you@example.org'
                className='text-xs'
              />
            </div>
          </div>

          <div className='space-y-1'>
            <Label className='text-xs'>
              {isZh ? '违规事实与证据描述（选填）' : 'Details & Evidence (optional)'}
            </Label>
            <Textarea
              rows={3}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder={
                isZh
                  ? '简述发现的钓鱼页面、恶意载荷或侵权情况，发送邮件时可附带截图…'
                  : 'Briefly describe the abuse; you may attach screenshots or logs in your email…'
              }
              className='text-xs'
            />
          </div>

          <div className='flex flex-wrap items-center gap-2 pt-1'>
            <a href={mailtoHref}>
              <Button type='button' variant='destructive' size='sm' className='gap-1.5'>
                <Mail className='h-3.5 w-3.5' />
                {isZh ? '一键拉起邮件客户端举报' : 'Open Email Client & Report'}
              </Button>
            </a>
            <Button
              type='button'
              variant='outline'
              size='sm'
              className='gap-1.5'
              onClick={() =>
                copyText(
                  vars.contactEmail,
                  isZh ? '已复制反滥用邮箱' : 'Abuse email address copied'
                )
              }
            >
              <Copy className='h-3.5 w-3.5' />
              {isZh ? '复制举报邮箱' : 'Copy Email'}
            </Button>
            <Button
              type='button'
              variant='secondary'
              size='sm'
              className='gap-1.5'
              onClick={() =>
                copyText(
                  `${emailSubject}\n\n${emailBody}`,
                  isZh ? '已复制举报邮件模板' : 'Report template copied'
                )
              }
            >
              <Copy className='h-3.5 w-3.5' />
              {isZh ? '复制完整模板' : 'Copy Full Template'}
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className='text-muted-foreground flex flex-wrap items-center justify-between gap-2 px-1 text-xs'>
        <span>
          {isZh ? '查看完整违规定义与处置准则：' : 'Read full enforcement policy:'}{' '}
          <Link href='/legal/aup' className='text-primary underline underline-offset-2'>
            {isZh ? '可接受使用协议（AUP）' : 'Acceptable Use Policy (AUP)'}
          </Link>
        </span>
        <a
          href='https://whois9.org'
          target='_blank'
          rel='noopener noreferrer'
          className='text-primary hover:underline'
        >
          {isZh ? '前往 whois9.org 查询 Whois →' : 'Lookup Whois on whois9.org →'}
        </a>
      </div>
    </div>
  );
}
