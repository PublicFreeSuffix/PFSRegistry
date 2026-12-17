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

      {/* Commercial multi-column footer */}
      <footer className='bg-muted/25 mt-8 border-t'>
        <div className='mx-auto w-full max-w-[980px] px-4 pt-10 pb-8 text-xs'>
          <div className='grid grid-cols-2 gap-8 sm:grid-cols-12'>
            {/* Col 1: Brand Identity & Status */}
            <div className='col-span-2 space-y-3.5 sm:col-span-4'>
              <Link
                href='/'
                className='inline-flex items-center gap-2 font-semibold tracking-tight transition-opacity hover:opacity-80'
              >
                <span className='bg-primary text-primary-foreground flex h-7 w-7 items-center justify-center rounded-lg'>
                  <Globe className='h-4 w-4' />
                </span>
                <span className='text-foreground text-sm font-bold'>{site.brandName}</span>
              </Link>
              <p className='text-muted-foreground max-w-xs text-xs leading-relaxed'>
                {isZh
                  ? '面向个人开发者、创作者与学生的公益免费域名项目。支持独立 NS 委托、免费续期与零广告停放。'
                  : 'Public-benefit free domain names for developers, creators, and students. Full custom NS delegation, free renewals, and zero ads.'}
              </p>
              <div className='bg-background inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px]'>
                <span className='bg-primary h-2 w-2 rounded-full' />
                <span className='text-foreground/90 font-medium'>
                  {isZh ? '域名与 DNS 服务运行正常' : 'Registry & DNS Operational'}
                </span>
              </div>
            </div>

            {/* Col 2: Product & Services */}
            <div className='col-span-1 space-y-3 sm:col-span-2'>
              <h3 className='text-foreground text-[11px] font-semibold tracking-wider uppercase'>
                {isZh ? '产品服务' : 'Services'}
              </h3>
              <ul className='text-muted-foreground space-y-2'>
                <li>
                  <Link href='/' className='hover:text-foreground transition-colors'>
                    {dict.nav.home}
                  </Link>
                </li>
                <li>
                  <Link href='/faq' className='hover:text-foreground transition-colors'>
                    {isZh ? '常见问题 FAQ' : 'FAQ & DNS Guide'}
                  </Link>
                </li>
                <li>
                  <a
                    href='https://whois9.org'
                    target='_blank'
                    rel='noopener noreferrer'
                    className='hover:text-foreground inline-flex items-center gap-1 transition-colors'
                  >
                    <span>Whois</span>
                    <ExternalLink className='h-2.5 w-2.5 opacity-60' />
                  </a>
                </li>
                {user ? (
                  <li>
                    <Link href='/domains' className='hover:text-foreground transition-colors'>
                      {dict.nav.domains}
                    </Link>
                  </li>
                ) : (
                  <li>
                    <Link href='/auth/signin' className='hover:text-foreground transition-colors'>
                      {dict.nav.signIn}
                    </Link>
                  </li>
                )}
                {site.inviteEnabled && (
                  <li>
                    <Link
                      href={user ? '/invites' : '/auth/signin'}
                      className='hover:text-foreground transition-colors'
                    >
                      {isZh ? '邀请赚额度' : 'Invite Rewards'}
                    </Link>
                  </li>
                )}
              </ul>
            </div>

            {/* Col 3: Organization & Community */}
            <div className='col-span-1 space-y-3 sm:col-span-3'>
              <h3 className='text-foreground text-[11px] font-semibold tracking-wider uppercase'>
                {isZh ? '社区与支持' : 'Resources'}
              </h3>
              <ul className='text-muted-foreground space-y-2'>
                <li>
                  <Link href='/about' className='hover:text-foreground transition-colors'>
                    {isZh ? '关于我们' : 'About Us'}
                  </Link>
                </li>
                <li>
                  <Link href='/contact' className='hover:text-foreground transition-colors'>
                    {isZh ? '联系我们' : 'Contact Us'}
                  </Link>
                </li>
                <li>
                  <Link
                    href='/abuse'
                    className='text-destructive hover:text-destructive/80 inline-flex items-center gap-1 font-medium transition-colors'
                  >
                    <ShieldAlert className='h-3 w-3' />
                    <span>{isZh ? '反滥用举报（有奖）' : 'Report Abuse (Rewards)'}</span>
                  </Link>
                </li>
                {site.homepageUrl.trim() && (
                  <li>
                    <a
                      href={site.homepageUrl.trim()}
                      target='_blank'
                      rel='noopener noreferrer'
                      className='hover:text-foreground inline-flex items-center gap-1 transition-colors'
                    >
                      <span>{dict.nav.homepage}</span>
                      <ExternalLink className='h-2.5 w-2.5 opacity-60' />
                    </a>
                  </li>
                )}
                {site.forumUrl.trim() && (
                  <li>
                    <a
                      href={site.forumUrl.trim()}
                      target='_blank'
                      rel='noopener noreferrer'
                      className='hover:text-foreground inline-flex items-center gap-1 transition-colors'
                    >
                      <span>{dict.nav.forum}</span>
                      <ExternalLink className='h-2.5 w-2.5 opacity-60' />
                    </a>
                  </li>
                )}
                {site.telegramUrl.trim() && (
                  <li>
                    <a
                      href={site.telegramUrl.trim()}
                      target='_blank'
                      rel='noopener noreferrer'
                      className='hover:text-foreground inline-flex items-center gap-1 transition-colors'
                    >
                      <span>{dict.nav.telegram}</span>
                      <ExternalLink className='h-2.5 w-2.5 opacity-60' />
                    </a>
                  </li>
                )}
              </ul>
            </div>

            {/* Col 4: Legal & Compliance */}
            <div className='col-span-2 space-y-3 sm:col-span-3'>
              <h3 className='text-foreground text-[11px] font-semibold tracking-wider uppercase'>
                {isZh ? '合规与协议' : 'Legal & Compliance'}
              </h3>
              <ul className='text-muted-foreground grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-1'>
                {legalLinks.map((item) => (
                  <li key={item.slug}>
                    <Link href={item.href} className='hover:text-foreground transition-colors'>
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Bottom Legal / Copyright Bar */}
          <div className='text-muted-foreground mt-8 flex flex-col items-center justify-between gap-3 border-t pt-5 text-[11px] sm:flex-row'>
            <div>{site.copyrightName}</div>
            <div className='flex flex-wrap items-center justify-center gap-x-4 gap-y-1'>
              <button
                type='button'
                onClick={openCookieSettings}
                className='hover:text-foreground cursor-pointer transition-colors'
              >
                {isZh ? 'Cookie 偏好设置' : 'Cookie Preferences'}
              </button>
              <span className='opacity-40'>·</span>
              <span>{isZh ? 'GDPR 合规 · 隐私优先' : 'GDPR Compliant · Privacy First'}</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
