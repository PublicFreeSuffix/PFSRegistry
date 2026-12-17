'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Search
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import { useI18n } from '@/components/i18n/i18n-provider';

type LogType = 'webhook' | 'email' | 'audit';
type SortBy = 'createdAt' | 'status' | 'primary';
type SortDir = 'asc' | 'desc';

interface LogRow {
  id: string;
  primary: string;
  detail: string;
  status: string;
  error: string | null;
  createdAt: string;
}

const STATUS_OPTIONS: Record<LogType, string[]> = {
  webhook: ['all', 'processed', 'ignored', 'failed'],
  email: ['all', 'sent', 'failed', 'skipped'],
  audit: ['all']
};

export function AdminLogsTable() {
  const { dict } = useI18n();
  const [logType, setLogType] = useState<LogType>('webhook');
  const [searchInput, setSearchInput] = useState('');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState<SortBy>('createdAt');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [items, setItems] = useState<LogRow[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        type: logType,
        q: query,
        status: statusFilter,
        sortBy,
        sortDir,
        page: String(page),
        pageSize: String(pageSize)
      });
      const res = await fetch(`/api/admin/logs?${qs.toString()}`);
      if (res.ok) {
        const data = (await res.json()) as {
          items: LogRow[];
          total: number;
          totalPages: number;
        };
        setItems(data.items);
        setTotal(data.total);
        setTotalPages(data.totalPages);
      }
    } finally {
      setLoading(false);
    }
  }, [logType, query, statusFilter, sortBy, sortDir, page, pageSize]);

  useEffect(() => {
    void fetchLogs();
  }, [fetchLogs]);

  const switchType = (next: LogType) => {
    setLogType(next);
    setStatusFilter('all');
    setSortBy('createdAt');
    setSortDir('desc');
    setPage(1);
  };

  const toggleSort = (col: SortBy) => {
    if (sortBy === col) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortBy(col);
      setSortDir('desc');
    }
    setPage(1);
  };

  const renderSortIcon = (col: SortBy) => {
    if (sortBy !== col) return <ArrowUpDown className='ml-1 inline h-3 w-3 opacity-50' />;
    return sortDir === 'asc' ? (
      <ArrowUp className='ml-1 inline h-3 w-3' />
    ) : (
      <ArrowDown className='ml-1 inline h-3 w-3' />
    );
  };

  const primaryColLabel =
    logType === 'webhook' ? 'Event' : logType === 'email' ? 'Template' : 'Action';

  return (
    <Card>
      <CardHeader className='space-y-3 pb-3'>
        <div className='flex flex-wrap items-center justify-between gap-2'>
          <CardTitle className='text-sm'>System Logs ({total})</CardTitle>
          <div className='flex flex-wrap gap-1'>
            {(['webhook', 'email', 'audit'] as const).map((t) => (
              <Button
                key={t}
                type='button'
                size='sm'
                variant={logType === t ? 'default' : 'outline'}
                className='h-7 px-2.5 text-xs'
                onClick={() => switchType(t)}
              >
                {t === 'webhook' ? 'Webhooks' : t === 'email' ? 'Emails' : 'Audit'}
              </Button>
            ))}
          </div>
        </div>

        {/* Search + Status Filter + Refresh */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setQuery(searchInput.trim());
            setPage(1);
          }}
          className='flex flex-wrap items-center gap-2'
        >
          <div className='relative min-w-[180px] flex-1'>
            <Search className='text-muted-foreground pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5' />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder='Search event, email, IP, action…'
              className='h-8 pl-8 text-xs'
            />
          </div>

          {STATUS_OPTIONS[logType].length > 1 && (
            <Select
              value={statusFilter}
              onValueChange={(val) => {
                if (val) {
                  setStatusFilter(val);
                  setPage(1);
                }
              }}
            >
              <SelectTrigger className='h-8 w-28 text-xs'>
                <SelectValue>{statusFilter === 'all' ? 'All status' : statusFilter}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {STATUS_OPTIONS[logType].map((st) => (
                  <SelectItem key={st} value={st} className='text-xs'>
                    {st === 'all' ? 'All status' : st}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          <Button type='submit' size='sm' variant='secondary' className='h-8 px-2.5 text-xs'>
            Search
          </Button>
          <Button
            type='button'
            size='icon'
            variant='outline'
            className='h-8 w-8'
            onClick={() => void fetchLogs()}
            disabled={loading}
            aria-label='Refresh logs'
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </Button>
        </form>
      </CardHeader>

      <CardContent className='space-y-3 pt-0'>
        <div className='overflow-x-auto rounded-lg border'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className='h-8 text-xs'>
                  <button
                    type='button'
                    onClick={() => toggleSort('primary')}
                    className='hover:text-foreground inline-flex cursor-pointer items-center font-medium'
                  >
                    {primaryColLabel}
                    {renderSortIcon('primary')}
                  </button>
                </TableHead>
                <TableHead className='h-8 text-xs'>Details</TableHead>
                {logType !== 'audit' && (
                  <TableHead className='h-8 text-xs'>
                    <button
                      type='button'
                      onClick={() => toggleSort('status')}
                      className='hover:text-foreground inline-flex cursor-pointer items-center font-medium'
                    >
                      Status
                      {renderSortIcon('status')}
                    </button>
                  </TableHead>
                )}
                <TableHead className='h-8 text-right text-xs'>
                  <button
                    type='button'
                    onClick={() => toggleSort('createdAt')}
                    className='hover:text-foreground inline-flex cursor-pointer items-center font-medium'
                  >
                    Time
                    {renderSortIcon('createdAt')}
                  </button>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={logType === 'audit' ? 3 : 4}
                    className='text-muted-foreground py-8 text-center text-xs'
                  >
                    {loading ? dict.common.loading : dict.common.noData}
                  </TableCell>
                </TableRow>
              ) : (
                items.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className='max-w-[160px] truncate py-2 font-mono text-xs font-medium'>
                      {row.primary}
                    </TableCell>
                    <TableCell className='max-w-[200px] py-2 text-xs'>
                      <div className='text-muted-foreground truncate'>{row.detail}</div>
                      {row.error && (
                        <div className='text-destructive truncate text-[11px]'>{row.error}</div>
                      )}
                    </TableCell>
                    {logType !== 'audit' && (
                      <TableCell className='py-2'>
                        <Badge
                          variant={
                            row.status === 'failed'
                              ? 'destructive'
                              : row.status === 'processed' || row.status === 'sent'
                                ? 'secondary'
                                : 'outline'
                          }
                          className='text-[10px]'
                        >
                          {row.status}
                        </Badge>
                      </TableCell>
                    )}
                    <TableCell className='text-muted-foreground whitespace-nowrap py-2 text-right font-mono text-[11px]'>
                      {new Date(row.createdAt).toLocaleString()}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {/* Pagination Footer */}
        <div className='flex flex-wrap items-center justify-between gap-2 text-xs'>
          <div className='flex items-center gap-2'>
            <span className='text-muted-foreground'>Rows:</span>
            <Select
              value={String(pageSize)}
              onValueChange={(val) => {
                if (val) {
                  setPageSize(Number(val));
                  setPage(1);
                }
              }}
            >
              <SelectTrigger className='h-7 w-16 text-xs'>
                <SelectValue>{pageSize}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {[10, 20, 50].map((n) => (
                  <SelectItem key={n} value={String(n)} className='text-xs'>
                    {n}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className='flex items-center gap-1.5'>
            <span className='text-muted-foreground mr-1'>
              Page {page} / {totalPages}
            </span>
            <Button
              type='button'
              variant='outline'
              size='icon'
              className='h-7 w-7'
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              aria-label='Previous page'
            >
              <ChevronLeft className='h-3.5 w-3.5' />
            </Button>
            <Button
              type='button'
              variant='outline'
              size='icon'
              className='h-7 w-7'
              disabled={page >= totalPages || loading}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              aria-label='Next page'
            >
              <ChevronRight className='h-3.5 w-3.5' />
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
