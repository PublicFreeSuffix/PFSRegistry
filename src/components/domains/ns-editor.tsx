'use client';

import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NS_PRESETS, matchNsPreset } from '@/core/validation/ns-presets';
import { useI18n } from '@/components/i18n/i18n-provider';

export function NsEditor({
  nameservers,
  onChange
}: {
  nameservers: string[];
  onChange: (next: string[]) => void;
}) {
  const { dict } = useI18n();
  const activePreset = matchNsPreset(nameservers);

  const updateAt = (index: number, value: string) => {
    const next = [...nameservers];
    next[index] = value;
    onChange(next);
  };

  const addRow = () => {
    if (nameservers.length >= 4) return;
    onChange([...nameservers, '']);
  };

  const removeRow = (index: number) => {
    if (nameservers.length <= 2) return;
    onChange(nameservers.filter((_, i) => i !== index));
  };

  return (
    <div className='space-y-3'>
      <div className='space-y-1.5'>
        <div className='text-muted-foreground text-xs font-medium'>
          {dict.register.nsModePreset}
        </div>
        <div className='flex flex-wrap gap-1.5'>
          {NS_PRESETS.map((preset) => {
            const isSelected = activePreset?.id === preset.id;
            return (
              <Button
                key={preset.id}
                type='button'
                size='sm'
                variant={isSelected ? 'default' : 'outline'}
                className='h-7 px-2.5 text-xs'
                onClick={() => onChange([...preset.nameservers])}
              >
                {preset.label}
              </Button>
            );
          })}
        </div>
      </div>

      <div className='space-y-2'>
        <div className='text-muted-foreground text-xs font-medium'>
          {dict.register.nsModeCustom}
        </div>
        {nameservers.map((ns, i) => (
          <div key={i} className='flex items-center gap-2'>
            <Input
              value={ns}
              onChange={(e) => updateAt(i, e.target.value)}
              placeholder={`ns${i + 1}.example.com`}
              className='font-mono text-xs'
              autoCapitalize='none'
              autoCorrect='off'
              spellCheck={false}
              required
            />
            {nameservers.length > 2 && (
              <Button
                type='button'
                variant='ghost'
                size='icon'
                className='h-9 w-9 shrink-0'
                onClick={() => removeRow(i)}
                aria-label='Remove NS'
              >
                <Trash2 className='h-4 w-4' />
              </Button>
            )}
          </div>
        ))}
        {nameservers.length < 4 && (
          <Button
            type='button'
            variant='outline'
            size='sm'
            onClick={addRow}
            className='h-8 gap-1 text-xs'
          >
            <Plus className='h-3.5 w-3.5' />
            {dict.register.nsAdd}
          </Button>
        )}
        <p className='text-muted-foreground text-xs'>{dict.register.nsHint}</p>
      </div>
    </div>
  );
}
