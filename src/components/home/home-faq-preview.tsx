'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ChevronDown, HelpCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useI18n } from '@/components/i18n/i18n-provider';
import { getFaqItems, type FaqRenderVars } from '@/core/content/faq';

export function HomeFaqPreview({ vars }: { vars: FaqRenderVars }) {
  const { locale } = useI18n();
  const isZh = locale === 'zh-CN';
  const allItems = useMemo(() => getFaqItems(vars), [vars]);
  const featured = useMemo(() => allItems.filter((i) => i.featured).slice(0, 6), [allItems]);
  const [openId, setOpenId] = useState<string | null>(featured[0]?.id ?? null);

  return (
    <section className='space-y-3 pt-2'>
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <div className='space-y-0.5'>
          <div className='text-primary inline-flex items-center gap-1.5 text-xs font-medium'>
            <HelpCircle className='h-3.5 w-3.5' />
            <span>{isZh ? '域名与 DNS 科普问答' : 'Free Domain & DNS FAQ'}</span>
          </div>
          <h2 className='text-base font-bold tracking-tight sm:text-lg'>
            {isZh ? '新手与开发者最关心的常见问题' : 'Common Questions Answered'}
          </h2>
        </div>
        <Link href='/faq'>
          <Button size='sm' variant='outline' className='h-8 gap-1.5 text-xs'>
            {isZh ? `查看全部 ${allItems.length} 条 FAQ` : `View all ${allItems.length} FAQs`}
            <ArrowRight className='h-3.5 w-3.5' />
          </Button>
        </Link>
      </div>

      <div className='grid grid-cols-1 gap-2.5 md:grid-cols-2'>
        {featured.map((item) => {
          const isOpen = openId === item.id;
          return (
            <Card key={item.id} className='overflow-hidden'>
              <button
                type='button'
                onClick={() => setOpenId(isOpen ? null : item.id)}
                aria-expanded={isOpen}
                className='flex w-full cursor-pointer items-start justify-between gap-2.5 p-3.5 text-left'
              >
                <span className='text-xs font-semibold leading-snug sm:text-sm'>
                  {isZh ? item.qZh : item.qEn}
                </span>
                <ChevronDown
                  className={`text-muted-foreground mt-0.5 h-4 w-4 shrink-0 transition-transform duration-200 ${
                    isOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {isOpen && (
                <CardContent className='text-muted-foreground border-t px-3.5 pt-2.5 pb-3.5 text-xs leading-relaxed'>
                  {isZh ? item.aZh : item.aEn}
                </CardContent>
              )}
            </Card>
          );
        })}
      </div>
    </section>
  );
}
