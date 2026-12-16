'use client';

import React from 'react';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface WizardStepItem {
  id: string;
  label: string;
  optional?: boolean;
}

export function WizardStepper({
  steps,
  currentStep,
  completedSteps,
  onStepClick
}: {
  steps: WizardStepItem[];
  currentStep: number;
  completedSteps: ReadonlySet<number>;
  onStepClick?: (index: number) => void;
}) {
  const progressPct = steps.length > 1 ? Math.round((currentStep / (steps.length - 1)) * 100) : 100;

  return (
    <nav aria-label='Progress' className='space-y-3'>
      <div className='bg-muted h-1.5 w-full overflow-hidden rounded-full'>
        <div
          className='bg-primary h-full rounded-full transition-all duration-300'
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <ol className='grid grid-cols-3 gap-1.5 sm:flex sm:items-center sm:justify-between sm:gap-1'>
        {steps.map((step, index) => {
          const isCurrent = index === currentStep;
          const isCompleted = completedSteps.has(index);
          const isClickable = Boolean(onStepClick && (isCompleted || index <= currentStep));

          return (
            <li key={step.id} className='min-w-0 flex-1'>
              <button
                type='button'
                disabled={!isClickable}
                onClick={() => isClickable && onStepClick?.(index)}
                className={cn(
                  'flex w-full items-center gap-1.5 rounded-lg border px-2 py-1.5 text-left transition-colors',
                  isCurrent && 'border-primary bg-primary/5 text-foreground',
                  !isCurrent &&
                    isCompleted &&
                    'border-border bg-card text-foreground hover:bg-muted/60',
                  !isCurrent &&
                    !isCompleted &&
                    'border-transparent bg-muted/40 text-muted-foreground',
                  isClickable ? 'cursor-pointer' : 'cursor-default'
                )}
              >
                <span
                  className={cn(
                    'flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold',
                    isCurrent && 'bg-primary text-primary-foreground',
                    !isCurrent && isCompleted && 'bg-primary/15 text-primary',
                    !isCurrent && !isCompleted && 'bg-muted text-muted-foreground'
                  )}
                >
                  {isCompleted && !isCurrent ? <Check className='h-3 w-3' /> : index + 1}
                </span>
                <span className='truncate text-[11px] font-medium'>{step.label}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
