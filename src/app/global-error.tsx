'use client';

import { Button } from '@/components/ui/button';

export default function GlobalError({
  error,
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang='en'>
      <body className='bg-background text-foreground flex min-h-screen items-center justify-center p-6 font-sans'>
        <div className='max-w-[480px] space-y-4 text-center'>
          <h2 className='text-lg font-semibold'>Application Error</h2>
          <p className='text-sm text-zinc-500'>
            {error.message || 'A critical error occurred.'}
          </p>
          <Button onClick={() => reset()}>Reload</Button>
        </div>
      </body>
    </html>
  );
}
