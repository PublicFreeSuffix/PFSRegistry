'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { KeyRound, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useI18n } from '@/components/i18n/i18n-provider';

interface ApiTokenRow {
  id: string;
  name: string;
  tokenPrefix: string;
  createdAt: string;
  lastUsedAt: string | null;
}

/**
 * Self-service personal API tokens. The plaintext token is shown exactly
 * once at creation; every API route accepts it via
 * `Authorization: Bearer pfr_…` with identical panel privileges
 * (suffix management excluded).
 */
export function ApiTokensCard() {
  const { dict } = useI18n();
  const [tokens, setTokens] = useState<ApiTokenRow[]>([]);
  const [name, setName] = useState('');
  const [creating, setCreating] = useState(false);
  const [freshToken, setFreshToken] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/tokens');
      if (res.ok) {
        const data = (await res.json()) as { tokens: ApiTokenRow[] };
        setTokens(data.tokens);
      }
    } catch {
      // ignore transient load errors
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async () => {
    setCreating(true);
    try {
      const res = await fetch('/api/tokens', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim() || undefined })
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (res.ok && data.token) {
        setFreshToken(data.token);
        setName('');
        toast.success(dict.apiTokens.created);
        void load();
      } else {
        toast.error(data.error || dict.apiTokens.createFailed);
      }
    } finally {
      setCreating(false);
    }
  };

  const handleRevoke = async (t: ApiTokenRow) => {
    const res = await fetch(`/api/tokens/${t.id}`, { method: 'DELETE' });
    if (res.ok) {
      toast.success(dict.apiTokens.revoked);
      setTokens((prev) => prev.filter((x) => x.id !== t.id));
    } else {
      toast.error(dict.apiTokens.revokeFailed);
    }
  };

  return (
    <Card>
      <CardContent className='space-y-3 p-4'>
        <div className='flex items-center gap-2'>
          <KeyRound className='text-muted-foreground h-4 w-4' />
          <h3 className='text-sm font-semibold'>{dict.apiTokens.title}</h3>
        </div>
        <p className='text-muted-foreground text-xs'>{dict.apiTokens.hint}</p>

        <div className='flex items-center gap-2'>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={dict.apiTokens.namePlaceholder}
            className='h-8 flex-1 text-xs'
            maxLength={80}
          />
          <Button
            size='sm'
            className='h-8 gap-1 text-xs'
            disabled={creating}
            onClick={() => void handleCreate()}
          >
            <Plus className='h-3 w-3' />
            {dict.apiTokens.create}
          </Button>
        </div>

        {freshToken && (
          <div className='bg-muted space-y-1 rounded-md border p-2.5'>
            <p className='text-xs font-medium'>{dict.apiTokens.copyNow}</p>
            <code className='block overflow-x-auto rounded bg-transparent p-1 font-mono text-[11px] break-all'>
              {freshToken}
            </code>
            <p className='text-muted-foreground text-[11px]'>{dict.apiTokens.usage}</p>
            <Button
              size='sm'
              variant='outline'
              className='h-7 text-[11px]'
              onClick={() => setFreshToken(null)}
            >
              {dict.apiTokens.dismiss}
            </Button>
          </div>
        )}

        <div className='space-y-1.5'>
          {tokens.length === 0 ? (
            <p className='text-muted-foreground text-xs'>{dict.apiTokens.empty}</p>
          ) : (
            tokens.map((t) => (
              <div
                key={t.id}
                className='flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5'
              >
                <div className='min-w-0'>
                  <div className='truncate text-xs font-medium'>{t.name}</div>
                  <div className='text-muted-foreground truncate font-mono text-[11px]'>
                    {t.tokenPrefix}
                  </div>
                </div>
                <Button
                  size='sm'
                  variant='outline'
                  className='h-7 shrink-0 gap-1 px-2 text-[11px]'
                  onClick={() => void handleRevoke(t)}
                >
                  <Trash2 className='h-3 w-3' />
                  {dict.apiTokens.revoke}
                </Button>
              </div>
            ))
          )}
        </div>
      </CardContent>
    </Card>
  );
}
