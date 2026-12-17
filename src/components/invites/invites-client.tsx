'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Copy, Gift, Search, Share2, Users } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import { useI18n } from '@/components/i18n/i18n-provider';

const PAGE_SIZE = 10;

export function InvitesClient({
  inviteCode,
  inviteEnabled,
  rewardQuota,
  publicAppUrl,
  totalInvites,
  totalEarned,
  history
}: {
  inviteCode: string;
  inviteEnabled: boolean;
  rewardQuota: number;
  publicAppUrl?: string;
  totalInvites: number;
  totalEarned: number;
  history: Array<{ id: string; inviteeName: string; reward: number; createdAt: string }>;
}) {
  const { dict, fmt } = useI18n();
  const [origin, setOrigin] = useState('');
  const [copiedKey, setCopiedKey] = useState<'url' | 'code' | null>(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const effectiveOrigin = publicAppUrl?.trim().replace(/\/+$/, '') || origin;
  const inviteUrl = effectiveOrigin
    ? `${effectiveOrigin}/?ref=${inviteCode}`
    : `/?ref=${inviteCode}`;

  const handleCopy = async (text: string, key: 'url' | 'code') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      toast.success(dict.common.copied);
      setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 2000);
    } catch {
      toast.error('Copy failed');
    }
  };

  const filteredHistory = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return history;
    return history.filter((item) => item.inviteeName.toLowerCase().includes(q));
  }, [history, search]);

  const totalPages = Math.max(1, Math.ceil(filteredHistory.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedHistory = filteredHistory.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <div className='space-y-5'>
      <div className='space-y-1'>
        <h1 className='text-lg font-bold tracking-tight'>{dict.invites.title}</h1>
        <p className='text-muted-foreground text-xs'>
          {fmt(dict.invites.subtitle, { reward: rewardQuota })}
        </p>
      </div>

      {!inviteEnabled ? (
        <Card>
          <CardContent className='text-muted-foreground py-8 text-center text-sm'>
            {dict.invites.disabledNotice}
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Stats Grid */}
          <div className='grid grid-cols-1 gap-3 sm:grid-cols-3'>
            <Card>
              <CardContent className='flex items-center gap-3 p-4'>
                <div className='bg-primary/10 text-primary flex h-9 w-9 shrink-0 items-center justify-center rounded-lg'>
                  <Users className='h-4 w-4' />
                </div>
                <div>
                  <div className='font-mono text-xl font-bold'>{totalInvites}</div>
                  <div className='text-muted-foreground text-xs'>{dict.invites.statsTotal}</div>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className='flex items-center gap-3 p-4'>
                <div className='bg-primary/10 text-primary flex h-9 w-9 shrink-0 items-center justify-center rounded-lg'>
                  <Gift className='h-4 w-4' />
                </div>
                <div>
                  <div className='font-mono text-xl font-bold'>+{totalEarned}</div>
                  <div className='text-muted-foreground text-xs'>{dict.invites.statsEarned}</div>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className='flex items-center gap-3 p-4'>
                <div className='bg-muted text-foreground flex h-9 w-9 shrink-0 items-center justify-center rounded-lg'>
                  <Share2 className='h-4 w-4' />
                </div>
                <div>
                  <div className='font-mono text-xl font-bold'>+{rewardQuota}</div>
                  <div className='text-muted-foreground text-xs'>Per referral (each side)</div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Share Link & Code Card */}
          <Card>
            <CardContent className='space-y-4 p-4'>
              <div className='space-y-1.5'>
                <div className='text-muted-foreground text-xs font-medium'>
                  {dict.invites.yourLink}
                </div>
                <div className='flex gap-2'>
                  <Input value={inviteUrl} readOnly className='font-mono text-xs' />
                  <Button
                    type='button'
                    variant='default'
                    onClick={() => void handleCopy(inviteUrl, 'url')}
                    className='shrink-0 gap-1.5'
                  >
                    {copiedKey === 'url' ? (
                      <Check className='h-4 w-4' />
                    ) : (
                      <Copy className='h-4 w-4' />
                    )}
                    {copiedKey === 'url' ? dict.common.copied : dict.common.copy}
                  </Button>
                </div>
              </div>

              <div className='flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-xs'>
                <span className='text-muted-foreground'>{dict.invites.yourCode}</span>
                <div className='flex items-center gap-2'>
                  <Badge variant='secondary' className='px-2.5 py-0.5 font-mono text-xs'>
                    {inviteCode}
                  </Badge>
                  <Button
                    type='button'
                    size='sm'
                    variant='ghost'
                    className='h-7 gap-1 px-2 text-xs'
                    onClick={() => void handleCopy(inviteCode, 'code')}
                  >
                    {copiedKey === 'code' ? (
                      <Check className='h-3.5 w-3.5' />
                    ) : (
                      <Copy className='h-3.5 w-3.5' />
                    )}
                    {copiedKey === 'code' ? dict.common.copied : dict.common.copy}
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Referral History Table */}
          <Card>
            <CardHeader className='flex flex-row flex-wrap items-center justify-between gap-2 pb-3'>
              <CardTitle className='text-sm'>{dict.invites.historyTitle}</CardTitle>
              {history.length > 0 && (
                <div className='relative w-48'>
                  <Search className='text-muted-foreground pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5' />
                  <Input
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                    placeholder='Filter by name…'
                    className='h-7 pl-8 text-xs'
                  />
                </div>
              )}
            </CardHeader>
            <CardContent className='space-y-3 pt-0'>
              {pagedHistory.length === 0 ? (
                <p className='text-muted-foreground py-6 text-center text-xs'>
                  {dict.common.noData}
                </p>
              ) : (
                <>
                  <div className='overflow-x-auto rounded-lg border'>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className='h-8 text-xs'>Invited User</TableHead>
                          <TableHead className='h-8 text-xs'>Joined</TableHead>
                          <TableHead className='h-8 text-right text-xs'>Reward</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {pagedHistory.map((item) => (
                          <TableRow key={item.id}>
                            <TableCell className='py-2.5 text-xs font-medium'>
                              {item.inviteeName}
                            </TableCell>
                            <TableCell className='text-muted-foreground py-2.5 font-mono text-[11px]'>
                              {new Date(item.createdAt).toLocaleDateString()}
                            </TableCell>
                            <TableCell className='py-2.5 text-right'>
                              <Badge variant='secondary' className='font-mono text-[11px]'>
                                +{item.reward}
                              </Badge>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>

                  {totalPages > 1 && (
                    <div className='flex items-center justify-between text-xs'>
                      <span className='text-muted-foreground'>
                        Page {safePage} / {totalPages} ({filteredHistory.length} total)
                      </span>
                      <div className='flex items-center gap-1'>
                        <Button
                          type='button'
                          size='icon'
                          variant='outline'
                          className='h-7 w-7'
                          disabled={safePage <= 1}
                          onClick={() => setPage((p) => Math.max(1, p - 1))}
                          aria-label='Previous page'
                        >
                          <ChevronLeft className='h-3.5 w-3.5' />
                        </Button>
                        <Button
                          type='button'
                          size='icon'
                          variant='outline'
                          className='h-7 w-7'
                          disabled={safePage >= totalPages}
                          onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                          aria-label='Next page'
                        >
                          <ChevronRight className='h-3.5 w-3.5' />
                        </Button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
