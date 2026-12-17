'use client';

import React, { useEffect, useRef } from 'react';
import { Globe2, ShieldCheck, Sparkles, Terminal, Workflow } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { useI18n } from '@/components/i18n/i18n-provider';

/**
 * High-DPI Canvas + SVG overlay illustrating real-time DNS delegation flow:
 * Visitor -> Edge Resolver -> Custom Authoritative NS -> PFS/BYOS Subregistry.
 * Respects `prefers-reduced-motion` and adapts seamlessly to light/dark themes.
 */
function DnsTopologyCanvas({ isZh }: { isZh: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = 580;
    const height = 148;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);

    const nodes = [
      { x: 64, y: 74, label: isZh ? '访客浏览器' : 'Visitor' },
      { x: 215, y: 42, label: isZh ? '权威 NS' : 'Auth NS' },
      { x: 215, y: 106, label: isZh ? 'WHOIS / 同步' : 'WHOIS Sync' },
      { x: 375, y: 74, label: 'PFS / BYOS' },
      { x: 516, y: 74, label: isZh ? '你的服务' : 'Your App' }
    ];

    const edges: Array<[number, number]> = [
      [0, 1],
      [0, 2],
      [1, 3],
      [2, 3],
      [3, 4]
    ];

    let rafId = 0;
    let phase = 0;

    const draw = () => {
      const style = getComputedStyle(canvas);
      const fg = style.color || '#888888';

      ctx.clearRect(0, 0, width, height);

      // Subtle architectural dot grid
      ctx.fillStyle = fg;
      ctx.globalAlpha = 0.08;
      for (let gx = 16; gx < width; gx += 24) {
        for (let gy = 16; gy < height; gy += 24) {
          ctx.beginPath();
          ctx.arc(gx, gy, 1, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Edges
      ctx.strokeStyle = fg;
      ctx.lineWidth = 1.25;
      for (const [aIdx, bIdx] of edges) {
        const a = nodes[aIdx];
        const b = nodes[bIdx];
        ctx.globalAlpha = 0.22;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();

        // Animated signal packet along each edge
        const t = reducedMotion ? 0.5 : (phase + aIdx * 0.23 + bIdx * 0.17) % 1;
        const px = a.x + (b.x - a.x) * t;
        const py = a.y + (b.y - a.y) * t;
        ctx.globalAlpha = 0.85;
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(px, py, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }

      // Nodes
      ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      for (const node of nodes) {
        ctx.globalAlpha = 0.12;
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(node.x, node.y, 13, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = 0.9;
        ctx.beginPath();
        ctx.arc(node.x, node.y, 4, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = 0.72;
        ctx.fillText(node.label, node.x, node.y + 25);
      }

      ctx.globalAlpha = 1;
      if (!reducedMotion) {
        phase = (phase + 0.0045) % 1;
        rafId = window.requestAnimationFrame(draw);
      }
    };

    draw();
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [isZh]);

  return (
    <div className='bg-muted/35 relative overflow-hidden rounded-xl border'>
      <canvas
        ref={canvasRef}
        className='text-foreground block h-[148px] w-full'
        aria-label={
          isZh ? '实时 DNS 委派架构动态拓扑图' : 'Real-time DNS delegation architecture topology'
        }
      />
      <div className='pointer-events-none absolute top-2.5 right-3 flex items-center gap-1.5'>
        <span className='bg-primary inline-block h-1.5 w-1.5 rounded-full' />
        <span className='text-muted-foreground font-mono text-[10px]'>
          {isZh ? '实时委派 · 标准 NS' : 'Live Delegation · Standard NS'}
        </span>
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
        rx='8'
        stroke='currentColor'
        strokeOpacity='0.35'
        strokeWidth='1.5'
      />
      <line x1='6' y1='20' x2='114' y2='20' stroke='currentColor' strokeOpacity='0.25' />
      <circle cx='15' cy='14' r='2' fill='currentColor' fillOpacity='0.5' />
      <circle cx='22' cy='14' r='2' fill='currentColor' fillOpacity='0.35' />
      <circle cx='29' cy='14' r='2' fill='currentColor' fillOpacity='0.2' />
      <rect x='16' y='28' width='44' height='6' rx='3' fill='currentColor' fillOpacity='0.65' />
      <rect x='16' y='39' width='62' height='4' rx='2' fill='currentColor' fillOpacity='0.25' />
      <rect x='16' y='47' width='50' height='4' rx='2' fill='currentColor' fillOpacity='0.2' />
      <rect
        x='84'
        y='28'
        width='20'
        height='24'
        rx='4'
        fill='currentColor'
        fillOpacity='0.14'
        stroke='currentColor'
        strokeOpacity='0.4'
      />
    </svg>
  );
}

function IndieProjectSvg() {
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
        rx='8'
        stroke='currentColor'
        strokeOpacity='0.35'
        strokeWidth='1.5'
      />
      <path
        d='M18 28L26 36L18 44'
        stroke='currentColor'
        strokeWidth='2'
        strokeLinecap='round'
        strokeLinejoin='round'
      />
      <line
        x1='32'
        y1='44'
        x2='50'
        y2='44'
        stroke='currentColor'
        strokeOpacity='0.55'
        strokeWidth='2'
        strokeLinecap='round'
      />
      <circle cx='82' cy='26' r='5' stroke='currentColor' strokeOpacity='0.6' strokeWidth='1.5' />
      <circle
        cx='98'
        cy='46'
        r='5'
        fill='currentColor'
        fillOpacity='0.2'
        stroke='currentColor'
        strokeWidth='1.5'
      />
      <circle cx='68' cy='48' r='4' stroke='currentColor' strokeOpacity='0.4' strokeWidth='1.5' />
      <path
        d='M82 31V40C82 43 85 46 93 46M72 48H93'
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
        r='10'
        fill='currentColor'
        fillOpacity='0.16'
        stroke='currentColor'
        strokeWidth='1.5'
      />
      <circle cx='22' cy='20' r='5' stroke='currentColor' strokeOpacity='0.5' strokeWidth='1.5' />
      <circle cx='98' cy='20' r='5' stroke='currentColor' strokeOpacity='0.5' strokeWidth='1.5' />
      <circle cx='22' cy='54' r='5' stroke='currentColor' strokeOpacity='0.5' strokeWidth='1.5' />
      <circle cx='98' cy='54' r='5' stroke='currentColor' strokeOpacity='0.5' strokeWidth='1.5' />
      <line
        x1='27'
        y1='22'
        x2='51'
        y2='32'
        stroke='currentColor'
        strokeOpacity='0.35'
        strokeWidth='1.25'
      />
      <line
        x1='93'
        y1='22'
        x2='69'
        y2='32'
        stroke='currentColor'
        strokeOpacity='0.35'
        strokeWidth='1.25'
      />
      <line
        x1='27'
        y1='52'
        x2='51'
        y2='40'
        stroke='currentColor'
        strokeOpacity='0.35'
        strokeWidth='1.25'
      />
      <line
        x1='93'
        y1='52'
        x2='69'
        y2='40'
        stroke='currentColor'
        strokeOpacity='0.35'
        strokeWidth='1.25'
      />
      <circle cx='60' cy='36' r='3' fill='currentColor' />
    </svg>
  );
}

export function ShowcaseSections({ brandName }: { brandName: string }) {
  const { locale } = useI18n();
  const isZh = locale === 'zh-CN';

  const useCases = [
    {
      icon: PersonalSiteSvg,
      tag: isZh ? '个人站点' : 'Personal Sites',
      title: isZh ? '个人博客、作品集与数字花园' : 'Personal Blogs, Portfolios & Digital Gardens',
      desc: isZh
        ? '零门槛绑定 GitHub Pages、Cloudflare Pages、Vercel 或自建博客引擎，为你的独立写作与个人名片提供干净、稳定的专属域名。'
        : 'Point your subdomain to GitHub Pages, Cloudflare Pages, Vercel, or self-hosted blogs to establish a clean, memorable personal home on the web.'
    },
    {
      icon: IndieProjectSvg,
      tag: isZh ? '个人项目' : 'Indie & OSS',
      title: isZh
        ? '开源项目文档、在线演示与独立应用'
        : 'Open-Source Docs, Live Demos & Side Projects',
      desc: isZh
        ? '从原型验证、黑客松演示到开源项目文档站与 API 网关，直接配置标准权威 NS，随时签发 HTTPS 证书并快速迭代上线。'
        : 'Launch documentation portals, hackathon demos, API gateways, and SaaS prototypes with full authoritative NS control and instant TLS readiness.'
    },
    {
      icon: PersonalDnsSvg,
      tag: isZh ? '个人 DNS 服务' : 'Personal DNS',
      title: isZh
        ? '自由接入权威 DNS 与家庭实验室自托管'
        : 'Custom Authoritative DNS & Homelab Self-Hosting',
      desc: isZh
        ? '支持 Cloudflare、Bunny DNS、deSEC 或任意自建权威 DNS 服务器，轻松承载个人 DDNS、反向代理、内网穿透及边缘路由服务。'
        : 'Delegate directly to Cloudflare, Bunny DNS, deSEC, or your own authoritative nameservers for personal DDNS, reverse proxies, and homelab services.'
    }
  ];

  const pillars = [
    {
      icon: Sparkles,
      title: isZh ? '纯粹公益 · 免费续期' : 'Public-Benefit & Free Renewal',
      desc: isZh
        ? '默认免费提供 1–3 年有效期；到期前 12 个月内随时一键免费顺延 12 个月，无隐藏续费陷阱。'
        : 'Register free for 1–3 years and extend +12 months whenever remaining validity drops below 12 months—zero paywalls.'
    },
    {
      icon: Globe2,
      title: isZh ? '标准 NS 委派 · 零锁定' : 'Standard NS Delegation',
      desc: isZh
        ? '完整支持 2–4 条自定义权威域名服务器与即时同步，你的 DNS 解析策略完全由你自主掌控。'
        : 'Configure 2–4 custom authoritative nameservers with real-time upstream sync—zero DNS vendor lock-in.'
    },
    {
      icon: ShieldCheck,
      title: isZh ? '透明治理 · 反滥用守护' : 'Fair Quota & Abuse Shield',
      desc: isZh
        ? '结合 OAuth 实名认证、配额治理与自动化威胁情报防护，长久维护母后缀信誉与全体合法用户的解析安全。'
        : 'OAuth authentication, fair quotas, and automated threat-intelligence keep parent suffixes clean and trustworthy.'
    },
    {
      icon: Workflow,
      title: isZh ? '事件驱动 · 实时同步' : 'Event-Driven Live Sync',
      desc: isZh
        ? '对接上游 PFS/BYOS 注册局 Webhook 与 WHOIS 持有者档案，状态变更、到期提醒与验证通知毫秒级触达。'
        : 'Signed webhooks and WHOIS holder sync keep domain states, verification alerts, and expiry reminders always up to date.'
    }
  ];

  const steps = [
    {
      num: '01',
      title: isZh ? '检索可用域名' : 'Search & Claim',
      desc: isZh ? '输入前缀实时核验上游注册局可用性' : 'Check live upstream registry availability'
    },
    {
      num: '02',
      title: isZh ? '配置 WHOIS 与 NS' : 'Set WHOIS & NS',
      desc: isZh
        ? '填写持有者信息并选择预设或自定义 NS'
        : 'Provide holder info and preset or custom NS'
    },
    {
      num: '03',
      title: isZh ? '全球委派生效' : 'Live Worldwide',
      desc: isZh
        ? '自动推送上游 DNS 权威区，即刻解析上线'
        : 'Authoritative delegation synced globally'
    }
  ];

  return (
    <div className='space-y-8 pt-2'>
      {/* Section 1: Public-Benefit Mission & Live Delegation Canvas */}
      <section className='space-y-3'>
        <div className='space-y-1'>
          <Badge variant='outline' className='gap-1 text-[11px]'>
            <Terminal className='h-3 w-3' />
            {isZh ? '公益互联网基础设施' : 'Open Community Infrastructure'}
          </Badge>
          <h2 className='text-lg font-semibold tracking-tight'>
            {isZh
              ? `为什么选择 ${brandName}？`
              : `Crafted for Independent Builders on ${brandName}`}
          </h2>
          <p className='text-muted-foreground text-xs leading-relaxed'>
            {isZh
              ? '我们将域名委派回归纯粹的互联网公益精神：无需信用卡、无隐性收费，基于标准权威 NS 委派与上游 PFS/BYOS 架构，让每一位学生、独立开发者与技术爱好者都能拥有值得信赖的线上身份。'
              : 'Built on the open-web ethos: no credit cards, no renewal traps, and standard authoritative NS delegation powered by PFS/BYOS—giving students, makers, and developers a dependable identity online.'}
          </p>
        </div>

        <DnsTopologyCanvas isZh={isZh} />
      </section>

      {/* Section 2: 3 Core Use-Case Cards with Custom Vector SVG Art */}
      <section className='space-y-3'>
        <div className='space-y-1'>
          <h2 className='text-base font-semibold tracking-tight'>
            {isZh ? '覆盖个人开发者的核心场景' : 'Built for Your Everyday Technical Workflows'}
          </h2>
          <p className='text-muted-foreground text-xs'>
            {isZh
              ? '无论是静态博客、开源项目，还是自托管家庭实验室 DNS 解析，开箱即用。'
              : 'From static blogs and open-source launches to self-hosted DNS infrastructure.'}
          </p>
        </div>

        <div className='space-y-3'>
          {useCases.map((item) => {
            const Art = item.icon;
            return (
              <Card key={item.tag} className='overflow-hidden'>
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

      {/* Section 3: Engineering & Governance Craft Pillars */}
      <section className='space-y-3'>
        <h2 className='text-base font-semibold tracking-tight'>
          {isZh ? '公益初心与工程级稳定性' : 'Public-Benefit Ethos, Production-Grade Engineering'}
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

      {/* Section 4: 3-Step Instant Launch */}
      <section className='bg-muted/30 space-y-3 rounded-2xl border p-4'>
        <h2 className='text-sm font-semibold tracking-tight'>
          {isZh ? '三步启用你的免费子域名' : 'Launch Your Subdomain in Three Steps'}
        </h2>
        <div className='grid grid-cols-1 gap-3 sm:grid-cols-3'>
          {steps.map((s) => (
            <div key={s.num} className='space-y-1'>
              <div className='text-primary font-mono text-xs font-bold'>{s.num}</div>
              <div className='text-xs font-semibold'>{s.title}</div>
              <p className='text-muted-foreground text-[11px] leading-relaxed'>{s.desc}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
