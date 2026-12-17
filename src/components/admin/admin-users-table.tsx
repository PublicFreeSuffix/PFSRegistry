'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Ban,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Github,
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

export interface AdminUserRow {
  id: string;
  email: string;
  name: string;
  role: 'user' | 'admin';
  domainQuota: number;
  domainCount: number;
  referralCount: number;
  inviteCode: string;
  githubVerified?: boolean;
  githubUsername?: string | null;
  banned: boolean;
  banReason: string | null;
  lastLoginIp: string | null;
  createdAt: string;
}

type SortBy = 'createdAt' | 'email' | 'domainCount' | 'domainQuota' | 'referralCount';
type SortDir = 'asc' | 'desc';

export function AdminUsersTable({
  refreshKey,
  onStats,
  onAdjustQuota,
  onBanToggle
}: {
  refreshKey: number;
  onStats?: (stats: { totalUsers: number; bannedCount: number }) => void;
  onAdjustQuota: (user: AdminUserRow) => void;
  onBanToggle: (user: AdminUserRow) => void;
}) {
  const { dict } = useI18n();
  const [searchInput, setSearchInput] = useState('');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState<SortBy>('createdAt');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [rows, setRows] = useState<AdminUserRow[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);

  const fetchUsers = useCallback(async () => {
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
      const res = await fetch(`/api/admin/users?${qs.toString()}`);
      if (res.ok) {
        const data = (await res.json()) as {
          users: AdminUserRow[];
          total: number;
          totalUsers: number;
          bannedCount: number;
          totalPages: number;
        };
        setRows(data.users);
        setTotal(data.total);
        setTotalPages(data.totalPages);
        onStats?.({ totalUsers: data.totalUsers, bannedCount: data.bannedCount });
      }
    } finally {
      setLoading(false);
    }
  }, [query, statusFilter, sortBy, sortDir, page, pageSize, onStats]);

  useEffect(() => {
    void fetchUsers();
  }, [fetchUsers, refreshKey]);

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
            {dict.admin.tabUsers} ({total})
          </CardTitle>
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
              placeholder='Search name, email, GitHub, invite code, IP…'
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
            <SelectTrigger className='h-8 w-36 text-xs'>
              <SelectValue>
                {statusFilter === 'all'
                  ? 'All users'
                  : statusFilter === 'active'
                    ? 'Active'
                    : statusFilter === 'banned'
                      ? 'Banned'
                      : 'GitHub Verified'}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='all' className='text-xs'>
                All users
              </SelectItem>
              <SelectItem value='active' className='text-xs'>
                Active
              </SelectItem>
              <SelectItem value='banned' className='text-xs'>
                Banned
              </SelectItem>
              <SelectItem value='gh_verified' className='text-xs'>
                GitHub Verified
              </SelectItem>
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
            onClick={() => void fetchUsers()}
            disabled={loading}
            aria-label='Refresh users'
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
                    onClick={() => toggleSort('email')}
                    className='hover:text-foreground inline-flex cursor-pointer items-center font-medium'
                  >
                    User
                    {sortIcon('email')}
                  </button>
                </TableHead>
                <TableHead className='h-8 text-xs'>Status</TableHead>
                <TableHead className='h-8 text-xs'>
                  <button
                    type='button'
                    onClick={() => toggleSort('domainCount')}
                    className='hover:text-foreground inline-flex cursor-pointer items-center font-medium'
                  >
                    Domains
                    {sortIcon('domainCount')}
                  </button>
                </TableHead>
                <TableHead className='h-8 text-xs'>
                  <button
                    type='button'
                    onClick={() => toggleSort('referralCount')}
                    className='hover:text-foreground inline-flex cursor-pointer items-center font-medium'
                  >
                    Referrals
                    {sortIcon('referralCount')}
                  </button>
                </TableHead>
                <TableHead className='h-8 text-xs'>
                  <button
                    type='button'
                    onClick={() => toggleSort('createdAt')}
                    className='hover:text-foreground inline-flex cursor-pointer items-center font-medium'
                  >
                    Joined
                    {sortIcon('createdAt')}
                  </button>
                </TableHead>
                <TableHead className='h-8 text-right text-xs'>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className='text-muted-foreground py-8 text-center text-xs'>
                    {loading ? dict.common.loading : dict.common.noData}
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((u) => (
                  <TableRow key={u.id}>
                    <TableCell className='max-w-[240px] py-2.5'>
                      <div className='flex items-center gap-1.5'>
                        <span className='truncate text-xs font-medium'>{u.name}</span>
                        {u.role === 'admin' && (
                          <Badge variant='default' className='h-4 px-1.5 text-[10px]'>
                            Admin
                          </Badge>
                        )}
                        {u.githubVerified && (
                          <Badge
                            variant='secondary'
                            className='h-4 gap-0.5 px-1.5 text-[10px]'
                            title={u.githubUsername ? `@${u.githubUsername}` : 'GitHub Verified'}
                          >
                            <Github className='h-2.5 w-2.5' />
                            {u.githubUsername ? `@${u.githubUsername}` : 'GH'}
                          </Badge>
                        )}
                      </div>
                      <div className='text-muted-foreground truncate text-[11px]'>{u.email}</div>
                      {u.lastLoginIp && (
                        <div className='text-muted-foreground/80 font-mono text-[10px]'>
                          IP: {u.lastLoginIp}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className='py-2.5'>
                      {u.banned ? (
                        <Badge variant='destructive' className='text-[10px]'>
                          Banned
                        </Badge>
                      ) : (
                        <Badge variant='outline' className='text-[10px]'>
                          {dict.common.active}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className='py-2.5 font-mono text-xs'>
                      {u.domainCount} / {u.domainQuota}
                    </TableCell>
                    <TableCell className='py-2.5 font-mono text-xs'>{u.referralCount}</TableCell>
                    <TableCell className='text-muted-foreground whitespace-nowrap py-2.5 font-mono text-[11px]'>
                      {new Date(u.createdAt).toLocaleDateString()}
                    </TableCell>
                    <TableCell className='py-2.5 text-right'>
                      <div className='inline-flex items-center justify-end gap-1.5'>
                        <Button
                          size='sm'
                          variant='outline'
                          className='h-7 px-2 text-xs'
                          onClick={() => onAdjustQuota(u)}
                        >
                          {dict.admin.adjustQuota}
                        </Button>
                        {u.role !== 'admin' && (
                          <Button
                            size='sm'
                            variant={u.banned ? 'outline' : 'destructive'}
                            className='h-7 gap-1 px-2 text-xs'
                            onClick={() => onBanToggle(u)}
                          >
                            {u.banned ? (
                              <>
                                <CheckCircle2 className='h-3 w-3' />
                                {dict.admin.unbanUser}
                              </>
                            ) : (
                              <>
                                <Ban className='h-3 w-3' />
                                {dict.admin.banUser}
                              </>
                            )}
                          </Button>
                        )}
                      </div>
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
