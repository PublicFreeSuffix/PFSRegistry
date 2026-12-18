'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { ChevronDown, Layers, LogOut, Settings, Shield, UserPlus } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import { useI18n } from '@/components/i18n/i18n-provider';
import type { ShellUser } from '@/components/layout/narrow-shell';

/**
 * Avatar + nickname trigger with an account management dropdown:
 * settings (nickname / OAuth bindings), my domains, invites, admin console and logout.
 */
export function UserMenu({ user, inviteEnabled }: { user: ShellUser; inviteEnabled: boolean }) {
  const { dict } = useI18n();
  const router = useRouter();

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/');
    router.refresh();
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant='ghost'
            size='sm'
            className='h-8 max-w-[180px] gap-1.5 px-2 text-xs'
            title={user.email}
          />
        }
      >
        <Avatar className='h-6 w-6 rounded-full'>
          <AvatarImage src={user.avatarUrl ?? ''} alt={user.name} />
          <AvatarFallback className='text-[10px]'>
            {user.name.slice(0, 2).toUpperCase()}
          </AvatarFallback>
        </Avatar>
        <span className='hidden max-w-[110px] truncate sm:inline'>{user.name}</span>
        <ChevronDown className='h-3 w-3 opacity-60' />
      </DropdownMenuTrigger>
      <DropdownMenuContent align='end' sideOffset={6} className='w-56'>
        <DropdownMenuGroup>
          <DropdownMenuLabel className='p-0 font-normal'>
            <div className='flex items-center gap-2 px-2 py-1.5 text-left text-sm'>
              <Avatar className='h-8 w-8 rounded-lg'>
                <AvatarImage src={user.avatarUrl ?? ''} alt={user.name} />
                <AvatarFallback className='rounded-lg text-[10px]'>
                  {user.name.slice(0, 2).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div className='grid flex-1 text-left text-sm leading-tight'>
                <span className='truncate font-semibold'>{user.name}</span>
                <span className='text-muted-foreground truncate text-xs'>{user.email}</span>
              </div>
            </div>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem onClick={() => router.push('/settings')}>
            <Settings className='mr-2 h-4 w-4' />
            {dict.nav.settings}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => router.push('/domains')}>
            <Layers className='mr-2 h-4 w-4' />
            {dict.nav.domains}
          </DropdownMenuItem>
          {inviteEnabled && (
            <DropdownMenuItem onClick={() => router.push('/invites')}>
              <UserPlus className='mr-2 h-4 w-4' />
              {dict.nav.invites}
            </DropdownMenuItem>
          )}
          {user.role === 'admin' && (
            <DropdownMenuItem onClick={() => router.push('/admin')}>
              <Shield className='mr-2 h-4 w-4' />
              {dict.nav.admin}
            </DropdownMenuItem>
          )}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem onClick={() => void handleLogout()}>
            <LogOut className='mr-2 h-4 w-4' />
            {dict.nav.signOut}
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
