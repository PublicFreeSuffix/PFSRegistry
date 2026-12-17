import { ImageResponse } from 'next/og';
import { getPublicSiteConfig } from '@/services/settings';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const alt = 'Free Domain Name For Everyone';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default async function OpenGraphImage() {
  let brandName = 'PFS Registry';
  try {
    brandName = getPublicSiteConfig().brandName;
  } catch {
    // fallback
  }

  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '64px 72px',
        background: 'linear-gradient(135deg, #09090b 0%, #111827 55%, #18181b 100%)',
        color: '#fafafa',
        fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, sans-serif',
        position: 'relative'
      }}
    >
      {/* Top brand badge */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <div
          style={{
            width: 48,
            height: 48,
            borderRadius: 12,
            background: '#fafafa',
            color: '#09090b',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 26,
            fontWeight: 800
          }}
        >
          {brandName.charAt(0).toUpperCase()}
        </div>
        <div style={{ fontSize: 28, fontWeight: 700, letterSpacing: '-0.02em' }}>{brandName}</div>
      </div>

      {/* Center headline */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div
          style={{
            fontSize: 64,
            fontWeight: 800,
            lineHeight: 1.08,
            letterSpacing: '-0.03em'
          }}
        >
          Free Domain Name
          <br />
          For Everyone.
        </div>
        <div style={{ fontSize: 26, color: '#a1a1aa', maxWidth: 880, lineHeight: 1.4 }}>
          Instant availability check · 1–3 Year Free Registration · Custom Nameserver (NS)
          Delegation · Zero Ads
        </div>
      </div>

      {/* Bottom feature pills */}
      <div style={{ display: 'flex', gap: 14 }}>
        {[
          'Custom NS / Cloudflare',
          'IPv6 & Let’s Encrypt',
          'Free Renewals',
          'Community Governed'
        ].map((pill) => (
          <div
            key={pill}
            style={{
              padding: '10px 18px',
              borderRadius: 999,
              border: '1px solid rgba(255,255,255,0.16)',
              background: 'rgba(255,255,255,0.06)',
              fontSize: 18,
              color: '#e4e4e7'
            }}
          >
            {pill}
          </div>
        ))}
      </div>
    </div>,
    { ...size }
  );
}
