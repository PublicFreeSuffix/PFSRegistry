'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ChevronDown,
  HelpCircle,
  Mail,
  Search,
  ShieldAlert,
  Sparkles
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { useI18n } from '@/components/i18n/i18n-provider';
import {
  FAQ_CATEGORIES,
  getFaqItems,
  type FaqCategoryId,
  type FaqRenderVars
} from '@/core/content/faq';

export function FaqClient({ vars }: { vars: FaqRenderVars }) {
  const { locale, dict } = useI18n();
  const isZh = locale === 'zh-CN';
  const allItems = useMemo(() => getFaqItems(vars), [vars]);

  const [category, setCategory] = useState<'all' | FaqCategoryId>('all');
  const [query, setQuery] = useState('');
  const [openIds, setOpenIds] = useState<Set<string>>(
    () => new Set(allItems.slice(0, 3).map((i) => i.id))
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allItems.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (!q) return true;
      const hay = `${item.qZh} ${item.aZh} ${item.qEn} ${item.aEn}`.toLowerCase();
      return hay.includes(q);
    });
  }, [allItems, category, query]);

  const toggleItem = (id: string) => {
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const expandAll = () => setOpenIds(new Set(filtered.map((i) => i.id)));
  const collapseAll = () => setOpenIds(new Set());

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
          <HelpCircle className='h-3 w-3' />
          {isZh ? `共 ${allItems.length} 条科普问答` : `${allItems.length} Questions`}
        </Badge>
      </div>

      {/* Hero Header */}
      <Card>
        <CardContent className='space-y-4 p-5'>
          <div className='space-y-1.5'>
            <div className='text-primary inline-flex items-center gap-1.5 text-xs font-medium'>
              <Sparkles className='h-3.5 w-3.5' />
              <span>
                {isZh ? '公益免费域名 & DNS 科普中心' : 'Free Domain & DNS Knowledge Base'}
              </span>
            </div>
            <h1 className='text-xl font-bold tracking-tight sm:text-2xl'>
              {isZh ? '常见问题解答（FAQ）' : 'Frequently Asked Questions'}
            </h1>
            <p className='text-muted-foreground text-xs leading-relaxed'>
              {isZh
                ? `全面解答关于 ${vars.brandName} 公益免费域名注册、独立 NS 委托、Cloudflare / IPv6 / SSL 接入、额度与邀请奖励、WHOIS 隐私与反滥用合规的常见疑问。`
                : `Everything you need to know about ${vars.brandName} free domains, custom NS delegation, Cloudflare / IPv6 / Let’s Encrypt setup, quota rewards, WHOIS privacy, and anti-abuse rules.`}
            </p>
          </div>

          {/* Search Bar */}
          <div className='relative'>
            <Search className='text-muted-foreground pointer-events-none absolute top-2.5 left-3 h-4 w-4' />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                isZh
                  ? '搜索关键词：Cloudflare、续期、NS、IPv6、邀请额度、WHOIS、举报…'
                  : 'Search topics: Cloudflare, renewal, NS, IPv6, invite quota, WHOIS, abuse…'
              }
              className='h-9 pl-9 text-xs'
            />
          </div>

          {/* Category Filter Pills */}
          <div className='flex flex-wrap items-center justify-between gap-2'>
            <div className='flex flex-wrap gap-1.5'>
              <button
                type='button'
                onClick={() => setCategory('all')}
                className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  category === 'all'
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'bg-background text-muted-foreground hover:bg-muted hover:text-foreground'
                }`}
              >
                {isZh ? `全部 (${allItems.length})` : `All (${allItems.length})`}
              </button>
              {FAQ_CATEGORIES.map((cat) => {
                const count = allItems.filter((i) => i.category === cat.id).length;
                const active = category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type='button'
                    onClick={() => setCategory(cat.id)}
                    className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      active
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'bg-background text-muted-foreground hover:bg-muted hover:text-foreground'
                    }`}
                  >
                    {isZh ? cat.labelZh : cat.labelEn} ({count})
                  </button>
                );
              })}
            </div>

            <div className='flex items-center gap-1.5'>
              <Button
                type='button'
                size='sm'
                variant='ghost'
                className='h-7 px-2 text-[11px]'
                onClick={expandAll}
              >
                {isZh ? '全部展开' : 'Expand all'}
              </Button>
              <Button
                type='button'
                size='sm'
                variant='ghost'
                className='h-7 px-2 text-[11px]'
                onClick={collapseAll}
              >
                {isZh ? '全部收起' : 'Collapse all'}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Accordion List */}
      {filtered.length === 0 ? (
        <Card>
          <CardContent className='text-muted-foreground py-10 text-center text-xs'>
            {isZh ? '没有找到匹配的问答，请尝试更换关键词。' : 'No matching questions found.'}
          </CardContent>
        </Card>
      ) : (
        <div className='space-y-2.5'>
          {filtered.map((item) => {
            const isOpen = openIds.has(item.id);
            const cat = FAQ_CATEGORIES.find((c) => c.id === item.category);
            return (
              <Card key={item.id} className='overflow-hidden transition-shadow hover:shadow-xs'>
                <button
                  type='button'
                  onClick={() => toggleItem(item.id)}
                  aria-expanded={isOpen}
                  className='flex w-full cursor-pointer items-start justify-between gap-3 p-4 text-left'
                >
                  <div className='space-y-1'>
                    {cat && (
                      <Badge variant='secondary' className='h-4 px-1.5 text-[10px] font-normal'>
                        {isZh ? cat.labelZh : cat.labelEn}
                      </Badge>
                    )}
                    <div className='text-sm font-semibold leading-snug'>
                      {isZh ? item.qZh : item.qEn}
                    </div>
                  </div>
                  <ChevronDown
                    className={`text-muted-foreground mt-1 h-4 w-4 shrink-0 transition-transform duration-200 ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className='text-muted-foreground border-t px-4 pt-3 pb-4 text-xs leading-relaxed'>
                    {isZh ? item.aZh : item.aEn}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* Still need help CTA */}
      <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
        <Card>
          <CardContent className='flex items-center justify-between gap-3 p-4'>
            <div className='space-y-0.5'>
              <div className='text-xs font-semibold'>
                {isZh ? '还有其他问题？' : 'Still have questions?'}
              </div>
              <p className='text-muted-foreground text-[11px]'>
                {isZh
                  ? '直接通过官方联系邮箱与我们沟通。'
                  : 'Reach out directly via our official contact page.'}
              </p>
            </div>
            <Link href='/contact'>
              <Button size='sm' variant='outline' className='h-8 shrink-0 gap-1.5 text-xs'>
                <Mail className='h-3.5 w-3.5' />
                {isZh ? '联系我们' : 'Contact'}
              </Button>
            </Link>
          </CardContent>
        </Card>

        <Card className='border-destructive/30 bg-destructive/5'>
          <CardContent className='flex items-center justify-between gap-3 p-4'>
            <div className='space-y-0.5'>
              <div className='text-destructive text-xs font-semibold'>
                {isZh ? '发现滥用或钓鱼域名？' : 'Spotted phishing or abuse?'}
              </div>
              <p className='text-muted-foreground text-[11px]'>
                {isZh
                  ? '核实举报可获免费域名额度奖励。'
                  : 'Verified abuse reports earn bonus free quota.'}
              </p>
            </div>
            <Link href='/abuse'>
              <Button size='sm' variant='destructive' className='h-8 shrink-0 gap-1.5 text-xs'>
                <ShieldAlert className='h-3.5 w-3.5' />
                {isZh ? '立即举报' : 'Report Abuse'}
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
