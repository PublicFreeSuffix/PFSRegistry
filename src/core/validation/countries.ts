export interface CountryOption {
  code: string;
  name: string;
}

export const WHOIS_COUNTRIES: readonly CountryOption[] = [
  { code: 'CN', name: 'China (CN)' },
  { code: 'US', name: 'United States (US)' },
  { code: 'JP', name: 'Japan (JP)' },
  { code: 'KR', name: 'South Korea (KR)' },
  { code: 'RU', name: 'Russia (RU)' },
  { code: 'GB', name: 'United Kingdom (GB)' },
  { code: 'DE', name: 'Germany (DE)' },
  { code: 'FR', name: 'France (FR)' },
  { code: 'CA', name: 'Canada (CA)' },
  { code: 'AU', name: 'Australia (AU)' },
  { code: 'SG', name: 'Singapore (SG)' },
  { code: 'HK', name: 'Hong Kong (HK)' },
  { code: 'TW', name: 'Taiwan (TW)' },
  { code: 'NL', name: 'Netherlands (NL)' },
  { code: 'CH', name: 'Switzerland (CH)' },
  { code: 'SE', name: 'Sweden (SE)' },
  { code: 'IN', name: 'India (IN)' },
  { code: 'BR', name: 'Brazil (BR)' },
  { code: 'IT', name: 'Italy (IT)' },
  { code: 'ES', name: 'Spain (ES)' },
  { code: 'PL', name: 'Poland (PL)' },
  { code: 'UA', name: 'Ukraine (UA)' },
  { code: 'VN', name: 'Vietnam (VN)' },
  { code: 'TH', name: 'Thailand (TH)' },
  { code: 'MY', name: 'Malaysia (MY)' },
  { code: 'ID', name: 'Indonesia (ID)' },
  { code: 'PH', name: 'Philippines (PH)' },
  { code: 'TR', name: 'Turkey (TR)' },
  { code: 'MX', name: 'Mexico (MX)' },
  { code: 'AR', name: 'Argentina (AR)' },
  { code: 'NZ', name: 'New Zealand (NZ)' },
  { code: 'IE', name: 'Ireland (IE)' },
  { code: 'FI', name: 'Finland (FI)' },
  { code: 'NO', name: 'Norway (NO)' },
  { code: 'DK', name: 'Denmark (DK)' },
  { code: 'AT', name: 'Austria (AT)' },
  { code: 'BE', name: 'Belgium (BE)' },
  { code: 'CZ', name: 'Czechia (CZ)' },
  { code: 'PT', name: 'Portugal (PT)' },
  { code: 'ZA', name: 'South Africa (ZA)' },
  { code: 'AE', name: 'United Arab Emirates (AE)' },
  { code: 'IL', name: 'Israel (IL)' },
  { code: 'KZ', name: 'Kazakhstan (KZ)' },
  { code: 'BY', name: 'Belarus (BY)' }
];

export const WHOIS_COUNTRY_CODES = new Set(WHOIS_COUNTRIES.map((c) => c.code));
