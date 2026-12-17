'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useTheme } from 'next-themes';
import {
  Globe,
  LogOut,
  Moon,
  Shield,
  ShieldAlert,
  Sun,
  UserPlus,
  Search,
  Layers,
  ExternalLink,
  MessageSquare,
  Send,
  FileSearch,
  HelpCircle
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { LanguageSwitcher, useI18n } from '@/components/i18n/i18n-provider';
import { useCookieConsent } from '@/components/legal/cookie-consent';
import { getLegalNavLinks } from '@/core/legal/documents';
import type { PublicSiteConfig } from '@/services/settings';
import { cn } from '@/lib/utils';

export interface ShellUser {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  role: 'user' | 'admin';
  domainQuota: number;
  usedDomains: number;
  inviteCode: string;
}

export function NarrowShell({
  site,
  user,
  children
}: {
  site: PublicSiteConfig;
  user: ShellUser | null;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { dict, locale } = useI18n();
  const { openSettings: openCookieSettings } = useCookieConsent();
  const legalLinks = getLegalNavLinks(locale);
  const isZh = locale === 'zh-CN';
  const { resolvedTheme, setTheme } = useTheme();

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/');
    router.refresh();
  };

  const navItems = [
    { href: '/', label: dict.nav.home, icon: Search, show: true },
    { href: '/domains', label: dict.nav.domains, icon: Layers, show: Boolean(user) },
    {
      href: '/invites',
      label: dict.nav.invites,
      icon: UserPlus,
      show: Boolean(user && site.inviteEnabled)
    },
    {
      href: '/admin',
      label: dict.nav.admin,
      icon: Shield,
      show: user?.role === 'admin'
    }
  ].filter((item) => item.show);

  return (
    <div className='bg-background text-foreground flex min-h-dvh flex-col'>
      {/* Sticky narrow 650px header */}
      <header className='bg-background/90 sticky top-0 z-40 border-b backdrop-blur-md'>
        <div className='mx-auto flex h-14 w-full max-w-[980px] items-center justify-between gap-2 px-4'>
          <Link
            href='/'
            className='flex items-center gap-2 font-semibold tracking-tight transition-opacity hover:opacity-80'
          >
            <span className='bg-primary text-primary-foreground flex h-7 w-7 items-center justify-center rounded-lg'>
              <Globe className='h-4 w-4' />
            </span>
            <span className='truncate text-sm sm:text-base'>{site.brandName}</span>
          </Link>

          <div className='flex items-center gap-1'>
            <LanguageSwitcher />
            <Button
              variant='ghost'
              size='icon'
              className='h-8 w-8'
              aria-label='Toggle theme'
              onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
            >
              <Sun className='h-4 w-4 scale-100 rotate-0 transition-all dark:scale-0 dark:-rotate-90' />
              <Moon className='absolute h-4 w-4 scale-0 rotate-90 transition-all dark:scale-100 dark:rotate-0' />
            </Button>

            {user ? (
              <Button
                variant='ghost'
                size='sm'
                onClick={handleLogout}
                className='h-8 gap-1.5 px-2 text-xs'
                title={user.email}
              >
                <LogOut className='h-3.5 w-3.5' />
                <span className='hidden sm:inline'>{dict.nav.signOut}</span>
              </Button>
            ) : (
              <Link href='/auth/signin'>
                <Button size='sm' className='h-8 px-3 text-xs'>
                  {dict.nav.signIn}
                </Button>
              </Link>
            )}
          </div>
        </div>

        {/* Top navigation strip inside 650px container */}
        <nav className='border-t'>
          <div className='mx-auto flex w-full max-w-[980px] items-center gap-1 overflow-x-auto px-4 py-1.5'>
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    'inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                    active
                      ? 'bg-secondary text-secondary-foreground'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                  )}
                >
                  <Icon className='h-3.5 w-3.5' />
                  {item.label}
                </Link>
              );
            })}

            {/* FAQ knowledge base */}
            <Link
              href='/faq'
              className={cn(
                'inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                pathname.startsWith('/faq')
                  ? 'bg-secondary text-secondary-foreground'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              )}
            >
              <HelpCircle className='h-3.5 w-3.5' />
              <span>FAQ</span>
            </Link>

            {/* Whois external lookup -> whois9.org */}
            <a
              href='https://whois9.org'
              target='_blank'
              rel='noopener noreferrer'
              className='text-muted-foreground hover:bg-muted hover:text-foreground inline-flex shrink-0 items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors'
            >
              <FileSearch className='h-3.5 w-3.5' />
              <span>Whois</span>
              <ExternalLink className='h-2.5 w-2.5 opacity-60' />
            </a>

            {/* Forum external link */}
            {site.forumUrl.trim() && (
              <a
                href={site.forumUrl.trim()}
                target='_blank'
                rel='noopener noreferrer'
                className='text-muted-foreground hover:bg-muted hover:text-foreground inline-flex shrink-0 items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors'
              >
                <MessageSquare className='h-3.5 w-3.5' />
                <span>{dict.nav.forum}</span>
                <ExternalLink className='h-2.5 w-2.5 opacity-60' />
              </a>
            )}

            {/* Telegram Group external link */}
            {site.telegramUrl.trim() && (
              <a
                href={site.telegramUrl.trim()}
                target='_blank'
                rel='noopener noreferrer'
                className='text-muted-foreground hover:bg-muted hover:text-foreground inline-flex shrink-0 items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors'
              >
                <Send className='h-3.5 w-3.5' />
                <span>Telegram</span>
                <ExternalLink className='h-2.5 w-2.5 opacity-60' />
              </a>
            )}

            {/* Highlighted Anti-Abuse Report entry */}
            <Link
              href='/abuse'
              className={cn(
                'ml-auto inline-flex shrink-0 items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
                pathname.startsWith('/abuse')
                  ? 'border-destructive bg-destructive text-destructive-foreground'
                  : 'border-destructive/35 bg-destructive/10 text-destructive hover:bg-destructive/15'
              )}
            >
              <ShieldAlert className='h-3.5 w-3.5' />
              <span>{isZh ? '反滥用举报' : 'Report Abuse'}</span>
            </Link>
          </div>
        </nav>
      </header>

      {/* Main 650px narrow content container */}
      <main className='mx-auto w-full max-w-[980px] flex-1 px-4 py-6'>{children}</main>

      {/* Clean 650px footer */}
      <footer className='border-t py-6'>
        <div className='mx-auto flex w-full max-w-[980px] flex-col gap-3 px-4 text-xs text-muted-foreground'>
          <div className='flex flex-col items-center justify-between gap-2 sm:flex-row'>
            {(site.homepageUrl.trim() || site.forumUrl.trim() || site.telegramUrl.trim()) && (
              <div className='flex flex-wrap items-center justify-center gap-4'>
                {site.homepageUrl.trim() && (
                  <a
                    href={site.homepageUrl.trim()}
                    target='_blank'
                    rel='noopener noreferrer'
                    className='hover:text-foreground inline-flex items-center gap-1 transition-colors'
                  >
                    {dict.nav.homepage}
                    <ExternalLink className='h-3 w-3' />
                  </a>
                )}
                {site.forumUrl.trim() && (
                  <a
                    href={site.forumUrl.trim()}
                    target='_blank'
                    rel='noopener noreferrer'
                    className='hover:text-foreground inline-flex items-center gap-1 transition-colors'
                  >
                    {dict.nav.forum}
                    <ExternalLink className='h-3 w-3' />
                  </a>
                )}
                {site.telegramUrl.trim() && (
                  <a
                    href={site.telegramUrl.trim()}
                    target='_blank'
                    rel='noopener noreferrer'
                    className='hover:text-foreground inline-flex items-center gap-1 transition-colors'
                  >
                    {dict.nav.telegram}
                    <ExternalLink className='h-3 w-3' />
                  </a>
                )}
              </div>
            )}
            <div className='text-center sm:text-right'>{site.copyrightName}</div>
          </div>

          <div className='flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-t pt-3 text-[11px] sm:justify-start'>
            <Link href='/faq' className='hover:text-foreground transition-colors'>
              FAQ
            </Link>
            <Link href='/about' className='hover:text-foreground transition-colors'>
              {isZh ? '关于我们' : 'About'}
            </Link>
            <Link href='/contact' className='hover:text-foreground transition-colors'>
              {isZh ? '联系我们' : 'Contact'}
            </Link>
            <Link
              href='/abuse'
              className='text-destructive/90 hover:text-destructive transition-colors'
            >
              {isZh ? '反滥用举报' : 'Report Abuse'}
            </Link>
            {legalLinks.map((item) => (
              <Link
                key={item.slug}
                href={item.href}
                className='hover:text-foreground transition-colors'
              >
                {item.label}
              </Link>
            ))}
            <button
              type='button'
              onClick={openCookieSettings}
              className='hover:text-foreground cursor-pointer transition-colors'
            >
              {isZh ? 'Cookie 设置' : 'Cookie Settings'}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
