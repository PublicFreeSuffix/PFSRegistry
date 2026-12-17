'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, Calendar, Globe, Mail, Printer, Scale } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import { useI18n } from '@/components/i18n/i18n-provider';
import { getLegalDocument, getLegalNavLinks, type LegalDocSlug } from '@/core/legal/documents';
import type { PublicSiteConfig } from '@/services/settings';
import { cn } from '@/lib/utils';

export function LegalDocumentView({
  slug,
  site,
  requestOrigin
}: {
  slug: LegalDocSlug;
  site: PublicSiteConfig;
  requestOrigin?: string;
}) {
  const { locale, dict } = useI18n();
  const doc = getLegalDocument(slug, locale, site, requestOrigin);
  const navLinks = getLegalNavLinks(locale);
  const isZh = locale === 'zh-CN';

  return (
    <div className='space-y-5'>
      <div className='flex flex-wrap items-center justify-between gap-2 print:hidden'>
        <Link
          href='/'
          className='text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-xs font-medium'
        >
          <ArrowLeft className='h-3.5 w-3.5' />
          {dict.common.back}
        </Link>
        <div className='flex items-center gap-2'>
          <Badge variant='outline' className='gap-1 font-mono text-[11px]'>
            <Scale className='h-3 w-3' />
            {doc.docCode} · {doc.version}
          </Badge>
          <Button
            type='button'
            variant='outline'
            size='sm'
            className='h-7 gap-1 px-2.5 text-xs'
            onClick={() => typeof window !== 'undefined' && window.print()}
          >
            <Printer className='h-3 w-3' />
            {isZh ? '打印 / 导出 PDF' : 'Print / PDF'}
          </Button>
        </div>
      </div>

      {/* Document switcher across all 8 legal pages */}
      <nav aria-label='Legal documents' className='flex flex-wrap gap-1.5 print:hidden'>
        {navLinks.map((item) => {
          const active = item.slug === slug;
          return (
            <Link
              key={item.slug}
              href={item.href}
              className={cn(
                'rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors',
                active
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground'
              )}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>

      {/* Header & auto-substituted operator metadata */}
      <Card>
        <CardHeader className='space-y-2 pb-3'>
          <CardTitle className='text-xl font-bold tracking-tight'>{doc.title}</CardTitle>
          <p className='text-muted-foreground text-xs leading-relaxed'>{doc.subtitle}</p>
        </CardHeader>
        <CardContent className='grid grid-cols-1 gap-2 border-t pt-3 text-xs sm:grid-cols-3'>
          <div className='flex items-center gap-1.5'>
            <Calendar className='text-muted-foreground h-3.5 w-3.5 shrink-0' />
            <span className='text-muted-foreground'>
              {isZh ? '生效日期：' : 'Effective:'}{' '}
              <strong className='text-foreground font-mono'>{doc.effectiveDate}</strong>
            </span>
          </div>
          <div className='flex items-center gap-1.5 truncate'>
            <Globe className='text-muted-foreground h-3.5 w-3.5 shrink-0' />
            <a
              href={doc.variables.siteUrl}
              target='_blank'
              rel='noopener noreferrer'
              className='text-primary truncate hover:underline'
            >
              {doc.variables.siteUrl}
            </a>
          </div>
          <div className='flex items-center gap-1.5 truncate'>
            <Mail className='text-muted-foreground h-3.5 w-3.5 shrink-0' />
            <a
              href={`mailto:${doc.variables.contactEmail}`}
              className='text-primary truncate hover:underline'
            >
              {doc.variables.contactEmail}
            </a>
          </div>
        </CardContent>
      </Card>

      {/* Quick Table of Contents */}
      <Card className='print:hidden'>
        <CardContent className='py-3'>
          <div className='text-muted-foreground mb-2 text-[11px] font-semibold uppercase tracking-wider'>
            {isZh ? '条款目录' : 'Table of Contents'}
          </div>
          <div className='grid grid-cols-1 gap-1 sm:grid-cols-2'>
            {doc.sections.map((sec) => (
              <a
                key={sec.id}
                href={`#${sec.id}`}
                className='text-muted-foreground hover:text-foreground truncate text-xs transition-colors'
              >
                {sec.heading}
              </a>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Legal Clauses */}
      <article className='space-y-4'>
        {doc.sections.map((sec) => (
          <section
            key={sec.id}
            id={sec.id}
            className='bg-card scroll-mt-20 space-y-2.5 rounded-xl border p-4'
          >
            <h2 className='text-sm font-semibold tracking-tight'>{sec.heading}</h2>
            {sec.paragraphs.map((p, idx) => (
              <p key={idx} className='text-muted-foreground text-xs leading-relaxed'>
                {p}
              </p>
            ))}
            {sec.bullets && sec.bullets.length > 0 && (
              <ul className='text-muted-foreground list-disc space-y-1.5 pl-4 text-xs leading-relaxed'>
                {sec.bullets.map((b, idx) => (
                  <li key={idx}>{b}</li>
                ))}
              </ul>
            )}
            {sec.table && (
              <div className='overflow-x-auto rounded-lg border'>
                <Table>
                  <TableHeader>
                    <TableRow>
                      {sec.table.headers.map((h) => (
                        <TableHead key={h} className='h-8 text-xs'>
                          {h}
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sec.table.rows.map((row, rIdx) => (
                      <TableRow key={rIdx}>
                        {row.map((cell, cIdx) => (
                          <TableCell
                            key={cIdx}
                            className={cn(
                              'py-2 text-xs',
                              cIdx === 0 && 'font-mono font-medium whitespace-nowrap'
                            )}
                          >
                            {cell}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </section>
        ))}
      </article>
    </div>
  );
}
