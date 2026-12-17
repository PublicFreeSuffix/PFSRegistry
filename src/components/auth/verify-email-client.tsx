'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Loader2, MailCheck, MailWarning } from 'lucide-react';
import { useI18n } from '@/components/i18n/i18n-provider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type { PublicSiteConfig } from '@/services/settings';

type Step = 'email' | 'code';

const RESEND_COOLDOWN_SECONDS = 60;

export function VerifyEmailClient({
  providerName,
  suggestedEmail
}: {
  providerName: string;
  suggestedEmail: string;
}) {
  const { dict } = useI18n();
  const router = useRouter();

  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState(suggestedEmail);
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState('');
  const [resendIn, setResendIn] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (resendIn <= 0) {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      return;
    }
    if (!timerRef.current) {
      timerRef.current = setInterval(() => {
        setResendIn((s) => Math.max(0, s - 1));
      }, 1000);
    }
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [resendIn]);

  const mapError = (reason: string): string => {
    switch (reason) {
      case 'invalid_email':
        return dict.auth.errInvalidEmail;
      case 'send_failed':
        return dict.auth.errSendFailed;
      case 'invalid_code':
        return dict.auth.errCodeInvalid;
      case 'expired':
        return dict.auth.errCodeExpired;
      case 'too_many_attempts':
        return dict.auth.errTooManyAttempts;
      case 'banned':
        return dict.auth.errBanned;
      case 'invite_required':
        return dict.auth.errInviteRequired;
      case 'binding_conflict':
        return dict.auth.errBindingConflict;
      case 'session_expired':
        return dict.auth.errSessionExpired;
      case 'rate_limited':
        return dict.auth.errSendFailed;
      default:
        return dict.auth.errOauthFailed;
    }
  };

  const startVerification = async (targetEmail: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/email-verify/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: targetEmail })
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; email?: string };
      if (!res.ok || !data.ok) {
        setError(mapError(data.error || 'send_failed'));
        return;
      }
      setSentTo(data.email || targetEmail);
      setStep('code');
      setResendIn(RESEND_COOLDOWN_SECONDS);
    } catch {
      setError(mapError('send_failed'));
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitEmail = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    void startVerification(email.trim());
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (code.trim().length !== 6) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/email-verify/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: code.trim() })
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; redirect?: string };
      if (!res.ok || !data.ok) {
        setError(mapError(data.error || 'invalid_code'));
        return;
      }
      // Full navigation so the fresh session cookie is used immediately
      window.location.href = data.redirect || '/';
    } catch {
      setError(mapError('invalid_code'));
    } finally {
      setLoading(false);
    }
  };

  const handleResend = () => {
    if (resendIn > 0 || loading) return;
    void startVerification(sentTo);
  };

  return (
    <Card className='w-full'>
      <CardHeader className='items-center text-center'>
        <div className='bg-primary/10 text-primary mx-auto flex h-14 w-14 items-center justify-center rounded-full'>
          {step === 'email' ? (
            <MailWarning className='h-7 w-7' />
          ) : (
            <MailCheck className='h-7 w-7' />
          )}
        </div>
        <CardTitle className='mt-2 text-lg'>{dict.auth.verifyEmailTitle}</CardTitle>
        <CardDescription className='text-xs'>
          {dict.auth.verifyEmailSubtitle.replace('{provider}', providerName)}
        </CardDescription>
        <CardDescription className='text-muted-foreground text-[10px]'>
          {dict.auth.verifyEmailNote.replace('{provider}', providerName)}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {step === 'email' ? (
          <form onSubmit={handleSubmitEmail} className='space-y-3'>
            <div className='space-y-1'>
              <Label className='text-xs' htmlFor='verify-email-input'>
                {dict.auth.emailLabel}
              </Label>
              <Input
                id='verify-email-input'
                className='h-9 text-xs'
                type='email'
                required
                autoComplete='email'
                placeholder={dict.auth.emailPlaceholder}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            {error && <p className='text-destructive text-xs'>{error}</p>}
            <Button type='submit' size='sm' className='w-full gap-1 text-xs' disabled={loading}>
              {loading ? (
                <Loader2 className='h-3.5 w-3.5 animate-spin' />
              ) : (
                <>
                  {dict.auth.sendCodeBtn}
                  <ArrowRight className='h-3.5 w-3.5' />
                </>
              )}
            </Button>
          </form>
        ) : (
          <form onSubmit={handleConfirm} className='space-y-3'>
            <p className='text-muted-foreground text-xs'>
              {dict.auth.codeSentNote.replace('{email}', sentTo)}
            </p>
            <div className='space-y-1'>
              <Label className='text-xs' htmlFor='verify-code-input'>
                {dict.auth.codeLabel}
              </Label>
              <Input
                id='verify-code-input'
                className='h-9 text-center font-mono text-lg tracking-[0.4em]'
                inputMode='numeric'
                autoComplete='one-time-code'
                maxLength={6}
                placeholder='••••••'
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              />
            </div>
            {error && <p className='text-destructive text-xs'>{error}</p>}
            <Button
              type='submit'
              size='sm'
              className='w-full gap-1 text-xs'
              disabled={loading || code.length !== 6}
            >
              {loading ? (
                <Loader2 className='h-3.5 w-3.5 animate-spin' />
              ) : (
                <>
                  {dict.auth.verifyBtn}
                  <ArrowRight className='h-3.5 w-3.5' />
                </>
              )}
            </Button>
            <div className='flex items-center justify-between text-[11px]'>
              <button
                type='button'
                className='text-muted-foreground hover:text-foreground cursor-pointer'
                onClick={() => {
                  setStep('email');
                  setError(null);
                  setCode('');
                }}
              >
                {dict.auth.changeEmailBtn}
              </button>
              <button
                type='button'
                className='text-primary cursor-pointer disabled:cursor-not-allowed disabled:opacity-60'
                onClick={handleResend}
                disabled={resendIn > 0 || loading}
              >
                {resendIn > 0
                  ? dict.auth.resendIn.replace('{seconds}', String(resendIn))
                  : dict.auth.resendBtn}
              </button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
