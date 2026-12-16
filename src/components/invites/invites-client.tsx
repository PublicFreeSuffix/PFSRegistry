'use client';

import React, { useEffect, useState } from 'react';
import { Check, Copy, Gift, Users } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { useI18n } from '@/components/i18n/i18n-provider';

export function InvitesClient({
  inviteCode,
  inviteEnabled,
  rewardQuota,
  totalInvites,
  totalEarned,
  history
}: {
  inviteCode: string;
  inviteEnabled: boolean;
  rewardQuota: number;
  totalInvites: number;
  totalEarned: number;
  history: Array<{ id: string; inviteeName: string; reward: number; createdAt: string }>;
}) {
  const { dict, fmt } = useI18n();
  const [origin, setOrigin] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const inviteUrl = origin ? `${origin}/?ref=${inviteCode}` : `/?ref=${inviteCode}`;

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success(dict.common.copied);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Copy failed');
    }
  };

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
          <Card>
            <CardContent className='space-y-3 p-4'>
              <div className='space-y-1.5'>
                <div className='text-muted-foreground text-xs font-medium'>
                  {dict.invites.yourLink}
                </div>
                <div className='flex gap-2'>
                  <Input value={inviteUrl} readOnly className='font-mono text-xs' />
                  <Button
                    type='button'
                    variant='outline'
                    onClick={() => void handleCopy(inviteUrl)}
                    className='shrink-0 gap-1.5'
                  >
                    {copied ? <Check className='h-4 w-4' /> : <Copy className='h-4 w-4' />}
                    {copied ? dict.common.copied : dict.common.copy}
                  </Button>
                </div>
              </div>

              <div className='flex items-center justify-between pt-1 text-xs'>
                <span className='text-muted-foreground'>{dict.invites.yourCode}</span>
                <Badge variant='secondary' className='font-mono text-xs'>
                  {inviteCode}
                </Badge>
              </div>
            </CardContent>
          </Card>

          <div className='grid grid-cols-2 gap-3'>
            <Card>
              <CardContent className='flex items-center gap-3 p-4'>
                <Users className='text-primary h-5 w-5' />
                <div>
                  <div className='text-xl font-bold'>{totalInvites}</div>
                  <div className='text-muted-foreground text-xs'>
                    {dict.invites.statsTotal}
                  </div>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className='flex items-center gap-3 p-4'>
                <Gift className='text-emerald-600 h-5 w-5 dark:text-emerald-400' />
                <div>
                  <div className='text-xl font-bold'>+{totalEarned}</div>
                  <div className='text-muted-foreground text-xs'>
                    {dict.invites.statsEarned}
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className='pb-2'>
              <CardTitle className='text-sm'>{dict.invites.historyTitle}</CardTitle>
            </CardHeader>
            <CardContent>
              {history.length === 0 ? (
                <p className='text-muted-foreground py-4 text-center text-xs'>
                  {dict.common.noData}
                </p>
              ) : (
                <div className='divide-y'>
                  {history.map((item) => (
                    <div
                      key={item.id}
                      className='flex items-center justify-between py-2.5 text-xs'
                    >
                      <div>
                        <div className='font-medium'>{item.inviteeName}</div>
                        <div className='text-muted-foreground text-[11px]'>
                          {new Date(item.createdAt).toLocaleDateString()}
                        </div>
                      </div>
                      <Badge variant='secondary' className='font-mono'>
                        +{item.reward}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
