'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck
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

export interface AdminDomainRow {
  id: string;
  fqdnUnicode: string;
  status: 'active' | 'suspended' | 'expired' | 'released';
  nameservers: string[];
  expiresAt: string;
  ownerEmail: string;
  ownerName: string;
  ownerBanned: boolean;
  suspendReason: string | null;
}

type SortBy = 'createdAt' | 'fqdn' | 'expiresAt' | 'status';
type SortDir = 'asc' | 'desc';

export function AdminDomainsTable({
  refreshKey,
  syncingDomains,
  onStats,
  onSyncAll,
  onDomainStatus
}: {
  refreshKey: number;
  syncingDomains: boolean;
  onStats?: (stats: { activeCount: number; suspendedCount: number }) => void;
  onSyncAll: () => void;
  onDomainStatus: (domain: AdminDomainRow, status: 'active' | 'suspended') => void;
}) {
  const { dict } = useI18n();
  const [searchInput, setSearchInput] = useState('');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState<SortBy>('createdAt');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [rows, setRows] = useState<AdminDomainRow[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);

  const fetchDomains = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        q: query,
        status: statusFilter,
        sortBy,
        sortDir,
        page: String(page),
        pageSize: String(pageSize)
      });
      const res = await fetch(`/api/admin/domains?${qs.toString()}`);
      if (res.ok) {
        const data = (await res.json()) as {
          domains: AdminDomainRow[];
          total: number;
          activeCount: number;
          suspendedCount: number;
          totalPages: number;
        };
        setRows(data.domains);
        setTotal(data.total);
        setTotalPages(data.totalPages);
        onStats?.({
          activeCount: data.activeCount,
          suspendedCount: data.suspendedCount
        });
      }
    } finally {
      setLoading(false);
    }
  }, [query, statusFilter, sortBy, sortDir, page, pageSize, onStats]);

  useEffect(() => {
    void fetchDomains();
  }, [fetchDomains, refreshKey]);

  const toggleSort = (col: SortBy) => {
    if (sortBy === col) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortBy(col);
      setSortDir('desc');
    }
    setPage(1);
  };

  const sortIcon = (col: SortBy) => {
    if (sortBy !== col) return <ArrowUpDown className='ml-1 inline h-3 w-3 opacity-50' />;
    return sortDir === 'asc' ? (
      <ArrowUp className='ml-1 inline h-3 w-3' />
    ) : (
      <ArrowDown className='ml-1 inline h-3 w-3' />
    );
  };

  return (
    <Card>
      <CardHeader className='space-y-3 pb-3'>
        <div className='flex flex-wrap items-center justify-between gap-2'>
          <CardTitle className='text-sm'>
            {dict.admin.tabDomains} ({total})
          </CardTitle>
          <Button
            type='button'
            size='sm'
            variant='outline'
            className='h-7 gap-1.5 text-xs'
            disabled={syncingDomains}
            onClick={onSyncAll}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncingDomains ? 'animate-spin' : ''}`} />
            {syncingDomains ? dict.common.loading : 'Sync All from PFS'}
          </Button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setQuery(searchInput.trim());
            setPage(1);
          }}
          className='flex flex-wrap items-center gap-2'
        >
          <div className='relative min-w-[200px] flex-1'>
            <Search className='text-muted-foreground pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5' />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder='Search FQDN, owner email or name…'
              className='h-8 pl-8 text-xs'
            />
          </div>

          <Select
            value={statusFilter}
            onValueChange={(val) => {
              if (val) {
                setStatusFilter(val);
                setPage(1);
              }
            }}
          >
            <SelectTrigger className='h-8 w-32 text-xs'>
              <SelectValue>{statusFilter === 'all' ? 'All status' : statusFilter}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {['all', 'active', 'suspended', 'expired', 'released'].map((st) => (
                <SelectItem key={st} value={st} className='text-xs'>
                  {st === 'all' ? 'All status' : st}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button type='submit' size='sm' variant='secondary' className='h-8 px-2.5 text-xs'>
            Search
          </Button>
          <Button
            type='button'
            size='icon'
            variant='outline'
            className='h-8 w-8'
            onClick={() => void fetchDomains()}
            disabled={loading}
            aria-label='Refresh domains'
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
                    onClick={() => toggleSort('fqdn')}
                    className='hover:text-foreground inline-flex cursor-pointer items-center font-medium'
                  >
                    Domain
                    {sortIcon('fqdn')}
                  </button>
                </TableHead>
                <TableHead className='h-8 text-xs'>Owner</TableHead>
                <TableHead className='h-8 text-xs'>
                  <button
                    type='button'
                    onClick={() => toggleSort('status')}
                    className='hover:text-foreground inline-flex cursor-pointer items-center font-medium'
                  >
                    Status
                    {sortIcon('status')}
                  </button>
                </TableHead>
                <TableHead className='h-8 text-xs'>
                  <button
                    type='button'
                    onClick={() => toggleSort('expiresAt')}
                    className='hover:text-foreground inline-flex cursor-pointer items-center font-medium'
                  >
                    Expires
                    {sortIcon('expiresAt')}
                  </button>
                </TableHead>
                <TableHead className='h-8 text-right text-xs'>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className='text-muted-foreground py-8 text-center text-xs'>
                    {loading ? dict.common.loading : dict.common.noData}
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((d) => (
                  <TableRow key={d.id}>
                    <TableCell className='max-w-[220px] py-2.5'>
                      <a
                        href={`https://${d.fqdnUnicode}`}
                        target='_blank'
                        rel='noopener noreferrer'
                        className='hover:text-primary inline-flex items-center gap-1 font-mono text-xs font-semibold'
                      >
                        <span className='truncate'>{d.fqdnUnicode}</span>
                        <ExternalLink className='h-2.5 w-2.5 shrink-0 opacity-50' />
                      </a>
                      {d.nameservers.length > 0 && (
                        <div className='text-muted-foreground truncate font-mono text-[10px]'>
                          {d.nameservers.join(', ')}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className='max-w-[180px] py-2.5 text-xs'>
                      <div className='truncate font-medium'>{d.ownerName}</div>
                      <div className='text-muted-foreground truncate text-[11px]'>
                        {d.ownerEmail}
                      </div>
                    </TableCell>
                    <TableCell className='py-2.5'>
                      <Badge
                        variant={
                          d.status === 'suspended'
                            ? 'destructive'
                            : d.status === 'active'
                              ? 'secondary'
                              : 'outline'
                        }
                        className='text-[10px]'
                      >
                        {d.status}
                      </Badge>
                      {d.suspendReason && (
                        <div className='text-destructive max-w-[140px] truncate text-[10px]'>
                          {d.suspendReason}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className='text-muted-foreground whitespace-nowrap py-2.5 font-mono text-[11px]'>
                      {new Date(d.expiresAt).toLocaleDateString()}
                    </TableCell>
                    <TableCell className='py-2.5 text-right'>
                      {d.status === 'suspended' ? (
                        <Button
                          size='sm'
                          variant='outline'
                          className='h-7 gap-1 px-2 text-xs'
                          onClick={() => onDomainStatus(d, 'active')}
                        >
                          <ShieldCheck className='h-3 w-3' />
                          Activate
                        </Button>
                      ) : d.status !== 'released' ? (
                        <Button
                          size='sm'
                          variant='destructive'
                          className='h-7 gap-1 px-2 text-xs'
                          onClick={() => onDomainStatus(d, 'suspended')}
                        >
                          <ShieldAlert className='h-3 w-3' />
                          Suspend
                        </Button>
                      ) : (
                        <span className='text-muted-foreground text-[11px]'>—</span>
                      )}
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
            >
              <ChevronRight className='h-3.5 w-3.5' />
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
