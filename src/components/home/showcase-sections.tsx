'use client';

import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import { ArrowRight, Compass, Globe2, HeartHandshake, ShieldCheck, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { useI18n } from '@/components/i18n/i18n-provider';

/**
 * High-DPI animated Canvas artwork with luminous harmonic waves, subtle architectural grid,
 * and floating orbital nodes. Uses explicit theme-aware RGBA colors so it renders with crisp,
 * unmistakable luxury texture in both light and dark modes.
 */
function CraftAuraCanvas({
  brandName,
  totalRegisteredDomains,
  isZh
}: {
  brandName: string;
  totalRegisteredDomains: number;
  isZh: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let t = 0;

    const particles = Array.from({ length: 24 }, (_, i) => ({
      x: ((i * 97) % 600) + 10,
      y: ((i * 53) % 150) + 15,
      r: 1.4 + (i % 3) * 0.7,
      vx: (i % 2 === 0 ? 1 : -1) * (0.14 + (i % 4) * 0.05),
      vy: (i % 3 === 0 ? 1 : -1) * (0.08 + (i % 3) * 0.04)
    }));

    const render = () => {
      const isDark = document.documentElement.classList.contains('dark');
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(300, Math.round(rect.width));
      const height = 176;

      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      // 1. Rich ambient radial backdrop
      const bgGrad = ctx.createLinearGradient(0, 0, width, height);
      if (isDark) {
        bgGrad.addColorStop(0, 'rgba(15, 23, 42, 0.92)');
        bgGrad.addColorStop(0.5, 'rgba(24, 24, 38, 0.95)');
        bgGrad.addColorStop(1, 'rgba(17, 24, 39, 0.92)');
      } else {
        bgGrad.addColorStop(0, 'rgba(248, 250, 252, 0.96)');
        bgGrad.addColorStop(0.5, 'rgba(241, 245, 255, 0.96)');
        bgGrad.addColorStop(1, 'rgba(248, 250, 252, 0.96)');
      }
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // Soft luminous glow orbs
      const orb1X = width * (0.28 + Math.sin(t * 0.6) * 0.08);
      const orb1 = ctx.createRadialGradient(orb1X, 45, 4, orb1X, 45, 150);
      orb1.addColorStop(0, isDark ? 'rgba(99, 102, 241, 0.28)' : 'rgba(79, 70, 229, 0.16)');
      orb1.addColorStop(1, 'rgba(99, 102, 241, 0)');
      ctx.fillStyle = orb1;
      ctx.fillRect(0, 0, width, height);

      const orb2X = width * (0.76 + Math.cos(t * 0.5) * 0.08);
      const orb2 = ctx.createRadialGradient(orb2X, 130, 4, orb2X, 130, 145);
      orb2.addColorStop(0, isDark ? 'rgba(14, 165, 233, 0.24)' : 'rgba(2, 132, 199, 0.14)');
      orb2.addColorStop(1, 'rgba(14, 165, 233, 0)');
      ctx.fillStyle = orb2;
      ctx.fillRect(0, 0, width, height);

      // 2. Crisp architectural micro-grid lines
      ctx.strokeStyle = isDark ? 'rgba(255, 255, 255, 0.065)' : 'rgba(15, 23, 42, 0.065)';
      ctx.lineWidth = 1;
      const step = 28;
      ctx.beginPath();
      for (let x = (t * 8) % step; x < width; x += step) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
      }
      for (let y = 20; y < height; y += step) {
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      ctx.stroke();

      // 3. Flowing silk harmonic waves (3 layered ribbons)
      const waveConfigs = [
        {
          amp: 16,
          freq: 0.011,
          speed: 1.1,
          yBase: height * 0.52,
          color: isDark ? 'rgba(129, 140, 248, 0.55)' : 'rgba(79, 70, 229, 0.42)',
          lw: 1.8
        },
        {
          amp: 12,
          freq: 0.015,
          speed: -0.85,
          yBase: height * 0.62,
          color: isDark ? 'rgba(56, 189, 248, 0.45)' : 'rgba(14, 165, 233, 0.36)',
          lw: 1.4
        },
        {
          amp: 9,
          freq: 0.019,
          speed: 0.65,
          yBase: height * 0.44,
          color: isDark ? 'rgba(167, 139, 250, 0.35)' : 'rgba(124, 58, 237, 0.26)',
          lw: 1.1
        }
      ];

      for (const w of waveConfigs) {
        ctx.beginPath();
        for (let x = 0; x <= width; x += 4) {
          const y =
            w.yBase +
            Math.sin(x * w.freq + t * w.speed) * w.amp +
            Math.cos(x * (w.freq * 0.55) - t * 0.5) * (w.amp * 0.35);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = w.color;
        ctx.lineWidth = w.lw;
        ctx.stroke();
      }

      // 4. Constellation nodes & delicate connecting links
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (!reducedMotion) {
          p.x += p.vx;
          p.y += p.vy;
          if (p.x < 8 || p.x > width - 8) p.vx *= -1;
          if (p.y < 10 || p.y > height - 10) p.vy *= -1;
        }
        const px = Math.min(Math.max(p.x, 8), width - 8);
        const py = Math.min(Math.max(p.y, 10), height - 10);

        for (let j = i + 1; j < particles.length; j++) {
          const q = particles[j];
          const qx = Math.min(Math.max(q.x, 8), width - 8);
          const qy = Math.min(Math.max(q.y, 10), height - 10);
          const dist = Math.hypot(px - qx, py - qy);
          if (dist < 85) {
            const alpha = (1 - dist / 85) * (isDark ? 0.25 : 0.18);
            ctx.strokeStyle = isDark
              ? `rgba(148, 163, 184, ${alpha.toFixed(3)})`
              : `rgba(79, 70, 229, ${alpha.toFixed(3)})`;
            ctx.lineWidth = 0.85;
            ctx.beginPath();
            ctx.moveTo(px, py);
            ctx.lineTo(qx, qy);
            ctx.stroke();
          }
        }

        ctx.fillStyle = isDark ? 'rgba(224, 231, 255, 0.85)' : 'rgba(67, 56, 202, 0.75)';
        ctx.beginPath();
        ctx.arc(px, py, p.r, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();

      if (!reducedMotion) {
        t += 0.018;
        rafId = window.requestAnimationFrame(render);
      }
    };

    render();

    const observer = new MutationObserver(() => {
      if (reducedMotion) render();
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class']
    });

    return () => {
      observer.disconnect();
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div className='relative overflow-hidden rounded-2xl border shadow-xs'>
      <canvas
        ref={canvasRef}
        className='block h-[176px] w-full'
        aria-label={isZh ? '免费域名全球解析动态艺术画布' : 'Free domain global presence artwork'}
      />
      <div className='pointer-events-none absolute inset-0 flex flex-col justify-between p-4'>
        <div className='flex items-center justify-between gap-2'>
          <Badge
            variant='secondary'
            className='bg-background/80 gap-1 text-[11px] backdrop-blur-sm'
          >
            <Sparkles className='h-3 w-3' />
            {brandName}
          </Badge>
          <span className='bg-background/80 text-foreground rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-medium backdrop-blur-sm'>
            {isZh
              ? `已助力 ${totalRegisteredDomains.toLocaleString()} 个独立域名上线`
              : `${totalRegisteredDomains.toLocaleString()} Free Domains Live`}
          </span>
        </div>
        <div className='max-w-md space-y-1'>
          <div className='text-foreground text-sm font-semibold tracking-tight sm:text-base'>
            {isZh
              ? '让每一个好想法，都拥有体面的专属域名'
              : 'Every Great Idea Deserves a Clean, Memorable Domain'}
          </div>
          <p className='text-muted-foreground text-xs leading-relaxed'>
            {isZh
              ? '面向全球创作者、学生与独立开发者的长期公益免费域名计划。'
              : 'A long-term public-benefit free domain initiative for creators, students, and builders worldwide.'}
          </p>
        </div>
      </div>
    </div>
  );
}

function PersonalSiteSvg() {
  return (
    <svg
      viewBox='0 0 120 72'
      fill='none'
      className='text-primary h-14 w-24 shrink-0'
      aria-hidden='true'
    >
      <rect
        x='6'
        y='8'
        width='108'
        height='56'
        rx='9'
        stroke='currentColor'
        strokeOpacity='0.4'
        strokeWidth='1.5'
      />
      <line x1='6' y1='21' x2='114' y2='21' stroke='currentColor' strokeOpacity='0.25' />
      <circle cx='15' cy='14.5' r='2' fill='currentColor' fillOpacity='0.55' />
      <circle cx='22' cy='14.5' r='2' fill='currentColor' fillOpacity='0.35' />
      <circle cx='29' cy='14.5' r='2' fill='currentColor' fillOpacity='0.2' />
      <rect x='16' y='29' width='46' height='6' rx='3' fill='currentColor' fillOpacity='0.7' />
      <rect x='16' y='40' width='60' height='4' rx='2' fill='currentColor' fillOpacity='0.28' />
      <rect x='16' y='48' width='48' height='4' rx='2' fill='currentColor' fillOpacity='0.2' />
      <rect
        x='84'
        y='29'
        width='20'
        height='24'
        rx='5'
        fill='currentColor'
        fillOpacity='0.14'
        stroke='currentColor'
        strokeOpacity='0.45'
      />
    </svg>
  );
}

function PersonalProjectSvg() {
  return (
    <svg
      viewBox='0 0 120 72'
      fill='none'
      className='text-primary h-14 w-24 shrink-0'
      aria-hidden='true'
    >
      <rect
        x='6'
        y='8'
        width='108'
        height='56'
        rx='9'
        stroke='currentColor'
        strokeOpacity='0.4'
        strokeWidth='1.5'
      />
      <path
        d='M20 28L29 36L20 44'
        stroke='currentColor'
        strokeWidth='2'
        strokeLinecap='round'
        strokeLinejoin='round'
      />
      <line
        x1='35'
        y1='44'
        x2='54'
        y2='44'
        stroke='currentColor'
        strokeOpacity='0.6'
        strokeWidth='2'
        strokeLinecap='round'
      />
      <circle
        cx='82'
        cy='26'
        r='5.5'
        stroke='currentColor'
        strokeOpacity='0.65'
        strokeWidth='1.5'
      />
      <circle
        cx='98'
        cy='46'
        r='5.5'
        fill='currentColor'
        fillOpacity='0.22'
        stroke='currentColor'
        strokeWidth='1.5'
      />
      <circle
        cx='68'
        cy='48'
        r='4.5'
        stroke='currentColor'
        strokeOpacity='0.45'
        strokeWidth='1.5'
      />
      <path
        d='M82 31.5V40C82 43.5 85.5 46 92.5 46M72.5 48H92.5'
        stroke='currentColor'
        strokeOpacity='0.45'
        strokeWidth='1.25'
      />
    </svg>
  );
}

function PersonalDnsSvg() {
  return (
    <svg
      viewBox='0 0 120 72'
      fill='none'
      className='text-primary h-14 w-24 shrink-0'
      aria-hidden='true'
    >
      <circle
        cx='60'
        cy='36'
        r='11'
        fill='currentColor'
        fillOpacity='0.16'
        stroke='currentColor'
        strokeWidth='1.5'
      />
      <circle cx='20' cy='20' r='5' stroke='currentColor' strokeOpacity='0.55' strokeWidth='1.5' />
      <circle cx='100' cy='20' r='5' stroke='currentColor' strokeOpacity='0.55' strokeWidth='1.5' />
      <circle cx='20' cy='52' r='5' stroke='currentColor' strokeOpacity='0.55' strokeWidth='1.5' />
      <circle cx='100' cy='52' r='5' stroke='currentColor' strokeOpacity='0.55' strokeWidth='1.5' />
      <line
        x1='25'
        y1='22'
        x2='50'
        y2='32'
        stroke='currentColor'
        strokeOpacity='0.4'
        strokeWidth='1.25'
      />
      <line
        x1='95'
        y1='22'
        x2='70'
        y2='32'
        stroke='currentColor'
        strokeOpacity='0.4'
        strokeWidth='1.25'
      />
      <line
        x1='25'
        y1='50'
        x2='50'
        y2='40'
        stroke='currentColor'
        strokeOpacity='0.4'
        strokeWidth='1.25'
      />
      <line
        x1='95'
        y1='50'
        x2='70'
        y2='40'
        stroke='currentColor'
        strokeOpacity='0.4'
        strokeWidth='1.25'
      />
      <circle cx='60' cy='36' r='3.5' fill='currentColor' />
    </svg>
  );
}

export function ShowcaseSections({
  brandName,
  totalRegisteredDomains = 0
}: {
  brandName: string;
  totalRegisteredDomains?: number;
}) {
  const { locale } = useI18n();
  const isZh = locale === 'zh-CN';

  const useCases = [
    {
      icon: PersonalSiteSvg,
      tag: isZh ? '个人站点' : 'Personal Sites',
      title: isZh ? '独立博客、个人主页与作品集' : 'Personal Blogs, Resumes & Portfolios',
      desc: isZh
        ? '告别冗长难记的第三方平台二级路径。将你的免费域名直接绑定至 GitHub Pages、Cloudflare Pages、Vercel 或独立主机，打造简洁体面的个人互联网名片。'
        : 'Move beyond long platform URLs. Connect your free domain to GitHub Pages, Cloudflare Pages, Vercel, or any web host to publish a clean, personal home on the web.'
    },
    {
      icon: PersonalProjectSvg,
      tag: isZh ? '个人项目' : 'Personal Projects',
      title: isZh ? '独立产品、开源项目与技术文档站' : 'Indie Apps, Open-Source & Documentation',
      desc: isZh
        ? '为你的个人应用、开源软件官网、在线工具与 API 接口赋予易记且专业的正式域名，轻松配置 HTTPS 证书，让世界第一时间记住你的作品。'
        : 'Give your indie applications, open-source documentation, web utilities, and APIs a crisp, trustworthy domain with full TLS certificate support.'
    },
    {
      icon: PersonalDnsSvg,
      tag: isZh ? '个人 DNS 解析' : 'Personal DNS',
      title: isZh ? '自主掌控的个人 DNS 解析与路由服务' : 'Full-Control Personal DNS & Routing',
      desc: isZh
        ? '支持自由接入 Cloudflare、Bunny DNS、deSEC 等主流权威 DNS 服务商，完全开放 A / AAAA / CNAME / MX / TXT 解析管理，轻松构建专属个人邮箱路由与多节点解析。'
        : 'Delegate directly to Cloudflare, Bunny DNS, deSEC, or your preferred DNS provider with complete A / AAAA / CNAME / MX / TXT record control for email and routing.'
    }
  ];

  const pillars = [
    {
      icon: HeartHandshake,
      title: isZh ? '纯粹公益 · 免费续期' : 'Genuinely Free, Free Renewal',
      desc: isZh
        ? '无需绑卡、零注册费，免费注册 1–3 年有效期；到期前 12 个月内随时免费续期，没有隐藏商业套路。'
        : 'Zero registration fees, no credit card required. Register for 1–3 years and renew free for +12 months whenever under 12 months remain.'
    },
    {
      icon: Globe2,
      title: isZh ? '完整解析自由 · 拒绝劫持' : 'True DNS Freedom, Zero Lock-In',
      desc: isZh
        ? '标准权威 NS 委派，无强制广告停放页、无流量劫持，你可以随时自由切换任何 DNS 服务商。'
        : 'Standard authoritative NS delegation with zero forced parking ads or vendor lock-in—switch DNS providers anytime.'
    },
    {
      icon: Compass,
      title: isZh ? '长期主义 · 开放稳定' : 'Built for the Long Term',
      desc: isZh
        ? '以开放互联网公益精神持续运营，致力于为每一位学生、写作者与独立创造者提供可靠的长效域名归属。'
        : 'Operated with a long-term open-web mission so students, writers, and independent creators can build with confidence.'
    },
    {
      icon: ShieldCheck,
      title: isZh ? '清朗共治 · 举报有奖' : 'Clean Namespace, Community Rewards',
      desc: isZh
        ? '零容忍钓鱼与恶意滥用，诚邀每一位用户共同监督；有效举报滥用域名核实后可获赠免费域名注册额度奖励。'
        : 'Zero tolerance for phishing or malware. Help protect the namespace—verified abuse reports earn bonus domain quota.'
    }
  ];

  return (
    <div className='space-y-8 pt-2'>
      {/* Section 1: Premium Animated Canvas Banner */}
      <section className='space-y-3'>
        <CraftAuraCanvas
          brandName={brandName}
          totalRegisteredDomains={totalRegisteredDomains}
          isZh={isZh}
        />
      </section>

      {/* Section 2: 3 Core Free-Domain Use Cases */}
      <section className='space-y-3'>
        <div className='space-y-1'>
          <h2 className='text-base font-semibold tracking-tight'>
            {isZh ? '一个免费域名，点亮你的三种创作场景' : 'One Free Domain, Endless Possibilities'}
          </h2>
          <p className='text-muted-foreground text-xs'>
            {isZh
              ? '无论是个人站点、独立项目，还是专属 DNS 解析服务，都能以极简优雅的方式即刻启程。'
              : 'Whether you are launching a personal site, shipping an indie project, or configuring personal DNS.'}
          </p>
        </div>

        <div className='space-y-3'>
          {useCases.map((item) => {
            const Art = item.icon;
            return (
              <Card
                key={item.tag}
                className='overflow-hidden transition-colors hover:border-primary/40'
              >
                <CardContent className='flex flex-col items-start gap-4 p-4 sm:flex-row sm:items-center'>
                  <div className='bg-muted/40 flex items-center justify-center rounded-xl border p-2'>
                    <Art />
                  </div>
                  <div className='min-w-0 flex-1 space-y-1'>
                    <Badge variant='secondary' className='text-[10px]'>
                      {item.tag}
                    </Badge>
                    <h3 className='text-sm font-semibold tracking-tight'>{item.title}</h3>
                    <p className='text-muted-foreground text-xs leading-relaxed'>{item.desc}</p>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Section 3: Public-Benefit Promises */}
      <section className='space-y-3'>
        <h2 className='text-base font-semibold tracking-tight'>
          {isZh ? '公益域名项目的四项核心承诺' : 'Our Public-Benefit Commitments'}
        </h2>
        <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
          {pillars.map((p) => {
            const Icon = p.icon;
            return (
              <div key={p.title} className='bg-card space-y-1.5 rounded-xl border p-3.5'>
                <div className='flex items-center gap-2'>
                  <span className='bg-primary/10 text-primary flex h-6 w-6 items-center justify-center rounded-md'>
                    <Icon className='h-3.5 w-3.5' />
                  </span>
                  <h3 className='text-xs font-semibold'>{p.title}</h3>
                </div>
                <p className='text-muted-foreground text-xs leading-relaxed'>{p.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 4: Community Anti-Abuse Callout */}
      <section className='bg-muted/35 flex flex-col items-start justify-between gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center'>
        <div className='space-y-1'>
          <div className='text-xs font-semibold'>
            {isZh
              ? '一起守护清朗的免费域名生态 · 举报滥用赢取额外额度'
              : 'Help Keep Our Free Domains Clean & Earn Bonus Quota'}
          </div>
          <p className='text-muted-foreground text-[11px] leading-relaxed'>
            {isZh
              ? '发现钓鱼、恶意软件或违规站点？欢迎随时举报，核实处置后我们将为您发放免费域名注册额度奖励。'
              : 'Spotted phishing, malware, or abuse? Report it—verified reports are rewarded with extra free domain quota.'}
          </p>
        </div>
        <Link
          href='/abuse'
          className='bg-destructive/10 text-destructive hover:bg-destructive/15 inline-flex shrink-0 items-center gap-1 rounded-lg border border-destructive/30 px-3 py-1.5 text-xs font-medium transition-colors'
        >
          {isZh ? '前往反滥用举报' : 'Report Abuse'}
          <ArrowRight className='h-3.5 w-3.5' />
        </Link>
      </section>
    </div>
  );
}
