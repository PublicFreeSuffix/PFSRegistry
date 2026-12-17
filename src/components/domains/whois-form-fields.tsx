'use client';

import React from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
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
  onChange,
  errors
}: {
  value: WhoisFormValue;
  onChange: (next: WhoisFormValue) => void;
  errors?: Record<string, string>;
}) {
  const { dict } = useI18n();
  const set = (key: keyof WhoisFormValue, v: string) => onChange({ ...value, [key]: v });
  const err = (key: keyof WhoisFormValue) =>
    errors?.[key] ? <p className='text-destructive text-[11px]'>{errors[key]}</p> : null;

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
          aria-invalid={Boolean(errors?.firstName)}
          required
          maxLength={80}
        />
        {err('firstName')}
      </div>

      <div className='space-y-1'>
        <Label className='text-xs'>{dict.register.lastName} *</Label>
        <Input
          value={value.lastName}
          onChange={(e) => set('lastName', e.target.value)}
          aria-invalid={Boolean(errors?.lastName)}
          required
          maxLength={80}
        />
        {err('lastName')}
      </div>

      <div className='space-y-1 sm:col-span-2'>
        <Label className='text-xs'>{dict.register.email} *</Label>
        <Input
          type='email'
          value={value.email}
          onChange={(e) => set('email', e.target.value)}
          aria-invalid={Boolean(errors?.email)}
          required
          maxLength={255}
        />
        {err('email')}
      </div>

      <div className='space-y-1'>
        <Label className='text-xs'>{dict.register.country} *</Label>
        <Select
          value={value.country}
          onValueChange={(val) => {
            if (val) set('country', val);
          }}
        >
          <SelectTrigger className='h-9 w-full text-xs'>
            <SelectValue>
              {WHOIS_COUNTRIES.find((c) => c.code === value.country)?.name ?? value.country}
            </SelectValue>
          </SelectTrigger>
          <SelectContent className='max-h-64'>
            {WHOIS_COUNTRIES.map((c) => (
              <SelectItem key={c.code} value={c.code} className='text-xs'>
                {c.name} ({c.code})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {err('country')}
      </div>

      <div className='space-y-1'>
        <Label className='text-xs'>{dict.register.province} *</Label>
        <Input
          value={value.province}
          onChange={(e) => set('province', e.target.value)}
          aria-invalid={Boolean(errors?.province)}
          required
          maxLength={80}
        />
        {err('province')}
      </div>

      <div className='space-y-1'>
        <Label className='text-xs'>{dict.register.city} *</Label>
        <Input
          value={value.city}
          onChange={(e) => set('city', e.target.value)}
          aria-invalid={Boolean(errors?.city)}
          required
          maxLength={80}
        />
        {err('city')}
      </div>

      <div className='space-y-1'>
        <Label className='text-xs'>{dict.register.phone}</Label>
        <Input
          value={value.phone}
          onChange={(e) => set('phone', e.target.value)}
          aria-invalid={Boolean(errors?.phone)}
          placeholder='+14155551234'
          maxLength={32}
        />
        {err('phone')}
      </div>

      <div className='space-y-1 sm:col-span-2'>
        <Label className='text-xs'>{dict.register.address1}</Label>
        <Input
          value={value.address1}
          onChange={(e) => set('address1', e.target.value)}
          maxLength={160}
        />
        {err('address1')}
      </div>

      <div className='space-y-1'>
        <Label className='text-xs'>{dict.register.address2}</Label>
        <Input
          value={value.address2}
          onChange={(e) => set('address2', e.target.value)}
          maxLength={160}
        />
        {err('address2')}
      </div>

      <div className='space-y-1'>
        <Label className='text-xs'>{dict.register.fax}</Label>
        <Input
          value={value.fax}
          onChange={(e) => set('fax', e.target.value)}
          aria-invalid={Boolean(errors?.fax)}
          placeholder='+14155551235'
          maxLength={32}
        />
        {err('fax')}
      </div>
    </div>
  );
}
