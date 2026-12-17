'use client';

import React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowRight, CheckCircle2, Gift, Globe2, PartyPopper } from 'lucide-react';
import { useI18n } from '@/components/i18n/i18n-provider';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle
} from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import type { PublicSiteConfig } from '@/services/settings';

interface RewardRow {
  key: string;
  label: string;
  value: number;
  highlight?: boolean;
}

function parseNonNegativeInt(raw: string | null): number {
  const n = Number.parseInt(raw ?? '0', 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function WelcomeClient({ site, signedIn }: { site: PublicSiteConfig; signedIn: boolean }) {
  const { dict } = useI18n();
  const searchParams = useSearchParams();

  const providerName = (searchParams.get('provider') || '').slice(0, 64);
  const initial = parseNonNegativeInt(searchParams.get('initial'));
  const invite = parseNonNegativeInt(searchParams.get('invite'));
  const channel = parseNonNegativeInt(searchParams.get('channel'));
  const quota = parseNonNegativeInt(searchParams.get('quota'));

  const rewards: RewardRow[] = [
    { key: 'initial', label: dict.auth.welcomeBaseQuota, value: initial }
  ];
  if (invite > 0) {
    rewards.push({ key: 'invite', label: dict.auth.welcomeInviteReward, value: invite });
  }
  if (channel > 0) {
    rewards.push({
      key: 'channel',
      label: dict.auth.welcomeChannelReward.replace('{provider}', providerName),
      value: channel,
      highlight: true
    });
  }

  const hasQuotaInfo = quota > 0;
  const total = hasQuotaInfo ? quota : initial + invite + channel;

  return (
    <Card className='w-full'>
      <CardHeader className='items-center text-center'>
        <div className='bg-primary/10 text-primary mx-auto flex h-14 w-14 items-center justify-center rounded-full'>
          <PartyPopper className='h-7 w-7' />
        </div>
        <CardTitle className='mt-2 text-lg'>{dict.auth.welcomeTitle}</CardTitle>
        <CardDescription className='text-xs'>
          {dict.auth.welcomeSubtitle.replace('{brand}', site.brandName)}
          {!signedIn ? ' · ' + dict.auth.welcomeSessionPending : ''}
        </CardDescription>
      </CardHeader>
      <CardContent className='space-y-3'>
        {hasQuotaInfo && (
          <div className='bg-muted/40 space-y-2 rounded-lg border p-3'>
            <div className='text-foreground/80 flex items-center gap-1.5 text-xs font-medium'>
              <Gift className='h-3.5 w-3.5' />
              {dict.auth.welcomeRewardTitle}
            </div>
            {rewards.map((row) => (
              <div key={row.key} className='flex items-center justify-between text-xs'>
                <span
                  className={row.highlight ? 'text-primary font-medium' : 'text-muted-foreground'}
                >
                  {row.label}
                </span>
                <span
                  className={
                    row.highlight
                      ? 'text-primary font-mono font-semibold'
                      : 'text-foreground font-mono'
                  }
                >
                  +{row.value}
                </span>
              </div>
            ))}
            <Separator />
            <div className='flex items-center justify-between text-xs'>
              <span className='text-foreground font-semibold'>{dict.auth.welcomeTotalQuota}</span>
              <Badge variant='secondary' className='font-mono text-sm'>
                {total}
              </Badge>
            </div>
            <p className='text-muted-foreground text-[10px] leading-snug'>
              {dict.auth.welcomeQuotaNote}
            </p>
          </div>
        )}
        {!hasQuotaInfo && (
          <div className='text-muted-foreground flex items-center justify-center gap-1.5 py-2 text-xs'>
            <CheckCircle2 className='text-primary h-4 w-4' />
            {dict.auth.welcomeGenericNote}
          </div>
        )}
      </CardContent>
      <CardFooter className='flex flex-col gap-2'>
        <Link
          href='/register'
          className={cn(buttonVariants({ size: 'sm' }), 'w-full gap-1 text-xs')}
        >
          <Globe2 className='h-3.5 w-3.5' />
          {dict.auth.welcomeCtaRegister}
          <ArrowRight className='h-3.5 w-3.5' />
        </Link>
        <Link
          href='/domains'
          className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'w-full text-xs')}
        >
          {dict.auth.welcomeCtaDomains}
        </Link>
      </CardFooter>
    </Card>
  );
}
