'use client';

import { useEffect } from 'react';
import { Button } from '@/components/ui/button';

export default function Error({
  error,
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[app-error]', error);
  }, [error]);

  return (
    <div className='mx-auto flex min-h-[60vh] max-w-[980px] flex-col items-center justify-center gap-4 px-4 text-center'>
      <h2 className='text-lg font-semibold'>Something went wrong</h2>
      <p className='text-muted-foreground text-sm'>
        {error.message || 'An unexpected error occurred.'}
      </p>
      <Button onClick={() => reset()} size='sm'>
        Try again
      </Button>
    </div>
  );
}
