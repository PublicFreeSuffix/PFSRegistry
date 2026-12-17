'use client';

import React, { useMemo, useState } from 'react';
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
import { Switch } from '@/components/ui/switch';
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

export interface AdminSuffixRow {
  id: string;
  upstreamSuffixId: string;
  suffix: string;
  suffixUnicode: string;
  source: 'official' | 'byos';
  visibility: 'shared' | 'private';
  enabled: boolean;
  maxPerUser: number | null;
  domainCount: number;
}

type SortBy = 'suffix' | 'domainCount' | 'enabled';
type SortDir = 'asc' | 'desc';

export function AdminSuffixesTable({
  suffixes,
  syncing,
  onSync,
  onToggleEnabled,
  onEditQuota
}: {
  suffixes: AdminSuffixRow[];
  syncing: boolean;
  onSync: () => void;
  onToggleEnabled: (suffix: AdminSuffixRow, enabled: boolean) => void;
  onEditQuota: (suffix: AdminSuffixRow) => void;
}) {
  const { dict } = useI18n();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'enabled' | 'disabled'>('all');
  const [sortBy, setSortBy] = useState<SortBy>('suffix');
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = suffixes.filter((s) => {
      if (statusFilter === 'enabled' && !s.enabled) return false;
      if (statusFilter === 'disabled' && s.enabled) return false;
      if (q && !s.suffixUnicode.toLowerCase().includes(q) && !s.suffix.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
    const mult = sortDir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      if (sortBy === 'domainCount') return (a.domainCount - b.domainCount) * mult;
      if (sortBy === 'enabled') return (Number(a.enabled) - Number(b.enabled)) * mult;
      return a.suffixUnicode.localeCompare(b.suffixUnicode) * mult;
    });
  }, [suffixes, search, statusFilter, sortBy, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const toggleSort = (col: SortBy) => {
    if (sortBy === col) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortBy(col);
      setSortDir(col === 'suffix' ? 'asc' : 'desc');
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
            {dict.admin.tabSuffixes} ({filtered.length})
          </CardTitle>
          <Button
            type='button'
            size='sm'
            variant='outline'
            className='h-7 gap-1.5 text-xs'
            disabled={syncing}
            onClick={onSync}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? dict.common.loading : dict.admin.importSuffixes}
          </Button>
        </div>

        <div className='flex flex-wrap items-center gap-2'>
          <div className='relative min-w-[200px] flex-1'>
            <Search className='text-muted-foreground pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5' />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder='Filter suffixes…'
              className='h-8 pl-8 text-xs'
            />
          </div>

          <Select
            value={statusFilter}
            onValueChange={(val) => {
              if (val === 'all' || val === 'enabled' || val === 'disabled') {
                setStatusFilter(val);
                setPage(1);
              }
            }}
          >
            <SelectTrigger className='h-8 w-28 text-xs'>
              <SelectValue>
                {statusFilter === 'all'
                  ? 'All'
                  : statusFilter === 'enabled'
                    ? 'Enabled'
                    : 'Disabled'}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='all' className='text-xs'>
                All
              </SelectItem>
              <SelectItem value='enabled' className='text-xs'>
                Enabled
              </SelectItem>
              <SelectItem value='disabled' className='text-xs'>
                Disabled
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
      </CardHeader>

      <CardContent className='space-y-3 pt-0'>
        <div className='overflow-x-auto rounded-lg border'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className='h-8 text-xs'>
                  <button
                    type='button'
                    onClick={() => toggleSort('suffix')}
                    className='hover:text-foreground inline-flex cursor-pointer items-center font-medium'
                  >
                    Suffix
                    {sortIcon('suffix')}
                  </button>
                </TableHead>
                <TableHead className='h-8 text-xs'>Type</TableHead>
                <TableHead className='h-8 text-xs'>
                  <button
                    type='button'
                    onClick={() => toggleSort('domainCount')}
                    className='hover:text-foreground inline-flex cursor-pointer items-center font-medium'
                  >
                    Registered
                    {sortIcon('domainCount')}
                  </button>
                </TableHead>
                <TableHead className='h-8 text-xs'>
                  <button
                    type='button'
                    onClick={() => toggleSort('enabled')}
                    className='hover:text-foreground inline-flex cursor-pointer items-center font-medium'
                  >
                    Accepting Reg.
                    {sortIcon('enabled')}
                  </button>
                </TableHead>
                <TableHead className='h-8 text-right text-xs'>{dict.setup.maxPerUser}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paged.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className='text-muted-foreground py-8 text-center text-xs'>
                    {dict.common.noData}
                  </TableCell>
                </TableRow>
              ) : (
                paged.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className='py-2.5 font-mono text-xs font-semibold'>
                      .{s.suffixUnicode}
                    </TableCell>
                    <TableCell className='py-2.5'>
                      <div className='flex items-center gap-1'>
                        <Badge variant='outline' className='text-[10px]'>
                          {s.source}
                        </Badge>
                        {s.visibility === 'private' && (
                          <Badge variant='secondary' className='text-[10px]'>
                            private
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className='py-2.5 font-mono text-xs'>{s.domainCount}</TableCell>
                    <TableCell className='py-2.5'>
                      <Switch
                        checked={s.enabled}
                        onCheckedChange={(checked) => onToggleEnabled(s, checked)}
                      />
                    </TableCell>
                    <TableCell className='py-2.5 text-right'>
                      <Button
                        size='sm'
                        variant='outline'
                        className='h-7 px-2.5 font-mono text-xs'
                        onClick={() => onEditQuota(s)}
                      >
                        {s.maxPerUser ?? dict.common.unlimited}
                      </Button>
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
              Page {safePage} / {totalPages}
            </span>
            <Button
              type='button'
              variant='outline'
              size='icon'
              className='h-7 w-7'
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className='h-3.5 w-3.5' />
            </Button>
            <Button
              type='button'
              variant='outline'
              size='icon'
              className='h-7 w-7'
              disabled={safePage >= totalPages}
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
