'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import Link from 'next/link';
import { Cookie, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { useI18n } from '@/components/i18n/i18n-provider';

export interface CookieConsentState {
  version: number;
  updatedAt: string;
  necessary: true;
  preferences: boolean;
  analytics: boolean;
}

const CONSENT_STORAGE_KEY = 'pfs_cookie_consent_v1';
const CONSENT_COOKIE_NAME = 'pfs_cookie_consent';
const CONSENT_VERSION = 1;

interface CookieConsentContextValue {
  consent: CookieConsentState | null;
  openSettings: () => void;
}

const CookieConsentContext = createContext<CookieConsentContextValue>({
  consent: null,
  openSettings: () => {}
});

export function useCookieConsent() {
  return useContext(CookieConsentContext);
}

function readStoredConsent(): CookieConsentState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CookieConsentState>;
    if (parsed.version !== CONSENT_VERSION) return null;
    return {
      version: CONSENT_VERSION,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
      necessary: true,
      preferences: Boolean(parsed.preferences),
      analytics: Boolean(parsed.analytics)
    };
  } catch {
    return null;
  }
}

function persistConsent(state: CookieConsentState) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
  const cookieVal = `v${state.version}:p${state.preferences ? 1 : 0}:a${state.analytics ? 1 : 0}`;
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${CONSENT_COOKIE_NAME}=${cookieVal}; Path=/; Max-Age=15552000; SameSite=Lax${secure}`;
}

export function CookieConsentProvider({ children }: { children: React.ReactNode }) {
  const { locale } = useI18n();
  const isZh = locale === 'zh-CN';

  const [hydrated, setHydrated] = useState(false);
  const [consent, setConsent] = useState<CookieConsentState | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  // Draft toggles inside preferences modal (GDPR Art. 7: non-essential OFF by default)
  const [prefToggle, setPrefToggle] = useState(false);
  const [analyticsToggle, setAnalyticsToggle] = useState(false);

  useEffect(() => {
    const stored = readStoredConsent();
    setConsent(stored);
    if (stored) {
      setPrefToggle(stored.preferences);
      setAnalyticsToggle(stored.analytics);
    }
    setHydrated(true);
  }, []);

  const saveDecision = useCallback((preferences: boolean, analytics: boolean) => {
    const next: CookieConsentState = {
      version: CONSENT_VERSION,
      updatedAt: new Date().toISOString(),
      necessary: true,
      preferences,
      analytics
    };
    persistConsent(next);
    setConsent(next);
    setPrefToggle(preferences);
    setAnalyticsToggle(analytics);
    setDialogOpen(false);
  }, []);

  const openSettings = useCallback(() => {
    setPrefToggle(consent?.preferences ?? false);
    setAnalyticsToggle(consent?.analytics ?? false);
    setDialogOpen(true);
  }, [consent]);

  const showBanner = hydrated && consent === null && !dialogOpen;

  return (
    <CookieConsentContext.Provider value={{ consent, openSettings }}>
      {children}

      {/* GDPR-compliant Cookie Banner: equal prominence for Reject & Accept, no dark patterns */}
      {showBanner && (
        <div
          role='region'
          aria-label={isZh ? 'Cookie 同意通知' : 'Cookie consent notice'}
          className='fixed inset-x-0 bottom-3 z-50 px-3'
        >
          <div className='bg-card/95 mx-auto w-full max-w-[980px] space-y-3 rounded-2xl border p-4 shadow-lg backdrop-blur-md'>
            <div className='flex items-start gap-2.5'>
              <Cookie className='text-primary mt-0.5 h-4 w-4 shrink-0' />
              <div className='space-y-1 text-xs leading-relaxed'>
                <div className='text-foreground font-semibold'>
                  {isZh ? 'Cookie 与隐私偏好（GDPR 合规）' : 'Cookie & Privacy Preferences (GDPR)'}
                </div>
                <p className='text-muted-foreground'>
                  {isZh ? (
                    <>
                      我们使用严格必要的 Cookie
                      保障登录会话与防伪安全，并在获得您明确同意后使用可选偏好
                      Cookie。我们绝不出售您的数据，亦不运行跨站广告追踪。详情请参阅{' '}
                      <Link href='/legal/privacy#cookies' className='text-primary underline'>
                        隐私协议
                      </Link>
                      。
                    </>
                  ) : (
                    <>
                      We use strictly necessary cookies for authentication and security, and
                      optional preference cookies only with your explicit consent. We never sell
                      your data or run ad trackers. See our{' '}
                      <Link href='/legal/privacy#cookies' className='text-primary underline'>
                        Privacy Policy
                      </Link>
                      .
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className='flex flex-wrap items-center justify-end gap-2'>
              <Button
                type='button'
                variant='ghost'
                size='sm'
                onClick={openSettings}
                className='text-xs'
              >
                {isZh ? '自定义偏好' : 'Customize'}
              </Button>
              <Button
                type='button'
                variant='outline'
                size='sm'
                onClick={() => saveDecision(false, false)}
                className='text-xs'
              >
                {isZh ? '仅保留必要' : 'Reject Non-Essential'}
              </Button>
              <Button
                type='button'
                variant='default'
                size='sm'
                onClick={() => saveDecision(true, true)}
                className='text-xs'
              >
                {isZh ? '接受全部' : 'Accept All'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Granular Cookie Preferences Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className='max-w-md'>
          <DialogHeader>
            <DialogTitle className='flex items-center gap-2 text-base'>
              <ShieldCheck className='text-primary h-4 w-4' />
              {isZh ? 'Cookie 偏好设置' : 'Cookie Preferences'}
            </DialogTitle>
            <DialogDescription className='text-xs'>
              {isZh
                ? '依据 GDPR 第 7 条，您可随时开启、关闭或撤回对非必要 Cookie 的同意。'
                : 'Under GDPR Art. 7, you can grant, customize, or withdraw consent for non-essential cookies at any time.'}
            </DialogDescription>
          </DialogHeader>

          <div className='space-y-3 py-1 text-xs'>
            <div className='flex items-start justify-between gap-3 rounded-xl border p-3'>
              <div className='space-y-1'>
                <div className='flex items-center gap-1.5 font-medium'>
                  <span>{isZh ? '严格必要 Cookie' : 'Strictly Necessary Cookies'}</span>
                  <Badge variant='secondary' className='text-[10px]'>
                    {isZh ? '始终启用' : 'Always Active'}
                  </Badge>
                </div>
                <p className='text-muted-foreground leading-relaxed'>
                  {isZh
                    ? '用于加密登录会话（pfs_session）、OAuth 防 CSRF 校验（pfs_oauth_state）、界面语言（pfs_locale）与本同意状态。关闭将导致无法登录或注册域名。'
                    : 'Required for encrypted sessions (pfs_session), OAuth CSRF state (pfs_oauth_state), interface language (pfs_locale), and this consent record.'}
                </p>
              </div>
              <Switch checked disabled aria-label='Strictly necessary cookies' />
            </div>

            <div className='flex items-start justify-between gap-3 rounded-xl border p-3'>
              <div className='space-y-1'>
                <div className='font-medium'>
                  {isZh ? '功能与界面偏好' : 'Functional & UI Preferences'}
                </div>
                <p className='text-muted-foreground leading-relaxed'>
                  {isZh
                    ? '记住深色/浅色主题及安装向导临时表单草稿，提升连续使用体验。'
                    : 'Remembers your light/dark theme preference and temporary setup form drafts.'}
                </p>
              </div>
              <Switch
                checked={prefToggle}
                onCheckedChange={setPrefToggle}
                aria-label='Functional preferences cookies'
              />
            </div>

            <div className='flex items-start justify-between gap-3 rounded-xl border p-3'>
              <div className='space-y-1'>
                <div className='font-medium'>
                  {isZh ? '统计与诊断（默认关闭）' : 'Analytics & Diagnostics (Off by Default)'}
                </div>
                <p className='text-muted-foreground leading-relaxed'>
                  {isZh
                    ? '本平台当前不加载第三方广告或行为追踪脚本；仅在您主动开启且未来启用匿名性能诊断时生效。'
                    : 'No third-party ad trackers are loaded. Opt-in only for optional anonymous performance diagnostics.'}
                </p>
              </div>
              <Switch
                checked={analyticsToggle}
                onCheckedChange={setAnalyticsToggle}
                aria-label='Analytics cookies'
              />
            </div>
          </div>

          <DialogFooter className='flex-wrap gap-2 sm:justify-between'>
            <Button
              type='button'
              variant='outline'
              size='sm'
              onClick={() => saveDecision(false, false)}
            >
              {isZh ? '拒绝非必要' : 'Reject Non-Essential'}
            </Button>
            <div className='flex gap-2'>
              <Button
                type='button'
                variant='secondary'
                size='sm'
                onClick={() => saveDecision(prefToggle, analyticsToggle)}
              >
                {isZh ? '保存当前选择' : 'Save Preferences'}
              </Button>
              <Button
                type='button'
                variant='default'
                size='sm'
                onClick={() => saveDecision(true, true)}
              >
                {isZh ? '接受全部' : 'Accept All'}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </CookieConsentContext.Provider>
  );
}
