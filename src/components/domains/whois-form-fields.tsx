'use client';

import React from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { WHOIS_COUNTRIES } from '@/core/validation/countries';
import { useI18n } from '@/components/i18n/i18n-provider';

export interface WhoisFormValue {
  label: string;
  firstName: string;
  lastName: string;
  email: string;
  country: string;
  province: string;
  city: string;
  address1: string;
  address2: string;
  phone: string;
  fax: string;
}

export const EMPTY_WHOIS_FORM: WhoisFormValue = {
  label: '',
  firstName: '',
  lastName: '',
  email: '',
  country: 'US',
  province: '',
  city: '',
  address1: '',
  address2: '',
  phone: '',
  fax: ''
};

export function WhoisFormFields({
  value,
  onChange
}: {
  value: WhoisFormValue;
  onChange: (next: WhoisFormValue) => void;
}) {
  const { dict } = useI18n();
  const set = (key: keyof WhoisFormValue, v: string) => onChange({ ...value, [key]: v });

  return (
    <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
      <div className='space-y-1 sm:col-span-2'>
        <Label className='text-xs'>{dict.register.holderLabel}</Label>
        <Input
          value={value.label}
          onChange={(e) => set('label', e.target.value)}
          placeholder='Personal / Work'
          maxLength={60}
        />
      </div>

      <div className='space-y-1'>
        <Label className='text-xs'>{dict.register.firstName} *</Label>
        <Input
          value={value.firstName}
          onChange={(e) => set('firstName', e.target.value)}
          required
          maxLength={80}
        />
      </div>

      <div className='space-y-1'>
        <Label className='text-xs'>{dict.register.lastName} *</Label>
        <Input
          value={value.lastName}
          onChange={(e) => set('lastName', e.target.value)}
          required
          maxLength={80}
        />
      </div>

      <div className='space-y-1 sm:col-span-2'>
        <Label className='text-xs'>{dict.register.email} *</Label>
        <Input
          type='email'
          value={value.email}
          onChange={(e) => set('email', e.target.value)}
          required
          maxLength={255}
        />
      </div>

      <div className='space-y-1'>
        <Label className='text-xs'>{dict.register.country} *</Label>
        <select
          value={value.country}
          onChange={(e) => set('country', e.target.value)}
          className='border-input bg-background flex h-9 w-full rounded-md border px-3 text-sm outline-none focus:ring-2 focus:ring-ring'
          required
        >
          {WHOIS_COUNTRIES.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      <div className='space-y-1'>
        <Label className='text-xs'>{dict.register.province} *</Label>
        <Input
          value={value.province}
          onChange={(e) => set('province', e.target.value)}
          required
          maxLength={80}
        />
      </div>

      <div className='space-y-1'>
        <Label className='text-xs'>{dict.register.city} *</Label>
        <Input
          value={value.city}
          onChange={(e) => set('city', e.target.value)}
          required
          maxLength={80}
        />
      </div>

      <div className='space-y-1'>
        <Label className='text-xs'>{dict.register.phone}</Label>
        <Input
          value={value.phone}
          onChange={(e) => set('phone', e.target.value)}
          placeholder='+14155551234'
          maxLength={32}
        />
      </div>

      <div className='space-y-1 sm:col-span-2'>
        <Label className='text-xs'>{dict.register.address1}</Label>
        <Input
          value={value.address1}
          onChange={(e) => set('address1', e.target.value)}
          maxLength={160}
        />
      </div>

      <div className='space-y-1'>
        <Label className='text-xs'>{dict.register.address2}</Label>
        <Input
          value={value.address2}
          onChange={(e) => set('address2', e.target.value)}
          maxLength={160}
        />
      </div>

      <div className='space-y-1'>
        <Label className='text-xs'>{dict.register.fax}</Label>
        <Input
          value={value.fax}
          onChange={(e) => set('fax', e.target.value)}
          placeholder='+14155551235'
          maxLength={32}
        />
      </div>
    </div>
  );
}
