'use client';

import React, { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Plus, Settings2, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  NS_PRESETS,
  isValidNsHostname,
  matchNsPreset,
  normalizeDnsHostname
} from '@/core/validation/ns-presets';
import { useI18n } from '@/components/i18n/i18n-provider';

export function NsEditor({
  nameservers,
  onChange,
  disabledPresets = []
}: {
  nameservers: string[];
  onChange: (next: string[]) => void;
  disabledPresets?: string[];
}) {
  const { dict, locale } = useI18n();
  const isZh = locale === 'zh-CN';

  const enabledPresets = useMemo(
    () => NS_PRESETS.filter((p) => !disabledPresets.includes(p.id)),
    [disabledPresets]
  );

  const activePreset = matchNsPreset(nameservers, enabledPresets);
  const [customForced, setCustomForced] = useState(false);
  const isCustomMode = customForced || !activePreset || enabledPresets.length === 0;

  const updateAt = (index: number, value: string) => {
    setCustomForced(true);
    const next = [...nameservers];
    next[index] = value;
    onChange(next);
  };

  const addRow = () => {
    if (nameservers.length >= 4) return;
    setCustomForced(true);
    onChange([...nameservers, '']);
  };

  const removeRow = (index: number) => {
    if (nameservers.length <= 2) return;
    setCustomForced(true);
    onChange(nameservers.filter((_, i) => i !== index));
  };

  const selectCustomMode = () => {
    setCustomForced(true);
    if (activePreset) {
      onChange(['', '']);
    } else if (nameservers.length < 2) {
      onChange([...nameservers, ...Array(2 - nameservers.length).fill('')]);
    }
  };

  // Duplicate detection across inputs
  const seenCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const raw of nameservers) {
      const n = normalizeDnsHostname(raw);
      if (n) map.set(n, (map.get(n) ?? 0) + 1);
    }
    return map;
  }, [nameservers]);

  return (
    <div className='space-y-3'>
      <div className='space-y-1.5'>
        <div className='text-muted-foreground text-xs font-medium'>
          {dict.register.nsModePreset}
        </div>
        <div className='flex flex-wrap gap-1.5'>
          {enabledPresets.map((preset) => {
            const isSelected = !customForced && activePreset?.id === preset.id;
            return (
              <Button
                key={preset.id}
                type='button'
                size='sm'
                variant={isSelected ? 'default' : 'outline'}
                className='h-7 cursor-pointer px-2.5 text-xs'
                onClick={() => {
                  setCustomForced(false);
                  onChange([...preset.nameservers]);
                }}
              >
                {preset.label}
              </Button>
            );
          })}
          <Button
            type='button'
            size='sm'
            variant={isCustomMode ? 'default' : 'outline'}
            className='h-7 cursor-pointer gap-1 px-2.5 text-xs'
            onClick={selectCustomMode}
          >
            <Settings2 className='h-3 w-3' />
            {dict.register.nsModeCustom}
          </Button>
        </div>
      </div>

      <div className='space-y-2'>
        <div className='flex items-center justify-between'>
          <span className='text-muted-foreground text-xs font-medium'>
            {dict.register.nsModeCustom}{' '}
            <span className='font-normal'>
              ({isZh ? '最少 2 个，最多 4 个合法主机名' : 'Min 2, max 4 valid hostnames'})
            </span>
          </span>
        </div>

        {nameservers.map((ns, i) => {
          const normalized = normalizeDnsHostname(ns);
          const isEmpty = normalized.length === 0;
          const validHost = !isEmpty && isValidNsHostname(normalized);
          const isDup = validHost && (seenCounts.get(normalized) ?? 0) > 1;
          const fieldError = isEmpty
            ? null
            : !validHost
              ? isZh
                ? '请输入合法的 DNS 主机名（如 ns1.example.com，不可含协议或 IP）'
                : 'Enter a valid DNS hostname (e.g. ns1.example.com, no protocol or IP)'
              : isDup
                ? isZh
                  ? '存在重复的 NS 主机名'
                  : 'Duplicate nameserver hostname'
                : null;

          return (
            <div key={i} className='space-y-1'>
              <div className='flex items-center gap-2'>
                <div className='relative flex-1'>
                  <Input
                    value={ns}
                    onChange={(e) => updateAt(i, e.target.value)}
                    placeholder={`ns${i + 1}.example.com`}
                    className={`pr-8 font-mono text-xs ${
                      fieldError ? 'border-destructive focus-visible:ring-destructive' : ''
                    }`}
                    autoCapitalize='none'
                    autoCorrect='off'
                    spellCheck={false}
                    required
                  />
                  {!isEmpty && (
                    <span className='pointer-events-none absolute top-2.5 right-2.5'>
                      {fieldError ? (
                        <AlertCircle className='text-destructive h-4 w-4' />
                      ) : (
                        <CheckCircle2 className='text-primary h-4 w-4' />
                      )}
                    </span>
                  )}
                </div>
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
              {fieldError && <p className='text-destructive text-[11px]'>{fieldError}</p>}
            </div>
          );
        })}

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
