export type FaqCategoryId = 'free-domain' | 'dns' | 'quota-account' | 'whois' | 'abuse-compliance';

export interface FaqCategory {
  id: FaqCategoryId;
  labelZh: string;
  labelEn: string;
}

export interface FaqItem {
  id: string;
  category: FaqCategoryId;
  featured?: boolean;
  qZh: string;
  aZh: string;
  qEn: string;
  aEn: string;
}

export const FAQ_CATEGORIES: FaqCategory[] = [
  { id: 'free-domain', labelZh: '免费域名与续期', labelEn: 'Free Domains & Renewal' },
  { id: 'dns', labelZh: 'DNS 解析与托管', labelEn: 'DNS & Nameservers' },
  { id: 'quota-account', labelZh: '账户、额度与邀请', labelEn: 'Accounts, Quota & Invites' },
  { id: 'whois', labelZh: 'WHOIS 与隐私', labelEn: 'WHOIS & Privacy' },
  { id: 'abuse-compliance', labelZh: '合规与反滥用', labelEn: 'Compliance & Anti-Abuse' }
];

export interface FaqRenderVars {
  brandName: string;
  initialQuota: number;
  inviteReward: number;
}

function interpolate(text: string, vars: FaqRenderVars): string {
  return text
    .replace(/\{\{brandName\}\}/g, vars.brandName)
    .replace(/\{\{initialQuota\}\}/g, String(vars.initialQuota))
    .replace(/\{\{inviteReward\}\}/g, String(vars.inviteReward));
}

const RAW_FAQ_ITEMS: FaqItem[] = [
  // 1. Free Domains & Renewal
  {
    id: 'truly-free',
    category: 'free-domain',
    featured: true,
    qZh: '{{brandName}} 提供的域名真的完全免费吗？有没有隐藏收费或广告停放？',
    aZh: '完全免费。{{brandName}} 是一项公益免费域名计划，不收取任何注册费、续费或隐藏费用，无需绑定信用卡，也绝不会在您的域名下植入任何停放广告或强制跳转页。',
    qEn: 'Are domains on {{brandName}} really 100% free? Are there any hidden fees or parking ads?',
    aEn: 'Yes, 100% free. {{brandName}} is a public-benefit initiative with zero registration fees, zero renewal fees, no credit card required, and never any forced parking ads or monetization banners.'
  },
  {
    id: 'registration-term-and-renewal',
    category: 'free-domain',
    featured: true,
    qZh: '域名一次可以注册几年？到期前如何免费续期？',
    aZh: '新注册时可自由选择 1 年至 3 年有效期。当域名剩余有效期不足 12 个月时，登录「我的域名」即可一键免费延长 12 个月（可循环续期，无次数限制）；剩余时间大于 12 个月时续期按钮会自动锁定，防止误操作。',
    qEn: 'How long is the registration term and how do free renewals work?',
    aEn: 'You can register for 1 to 3 years upfront. Whenever less than 12 months remain on your domain, a one-click Renew (+12 Months) button unlocks in My Domains for unlimited free renewals.'
  },
  {
    id: 'what-can-i-build',
    category: 'free-domain',
    featured: true,
    qZh: '我可以用免费域名搭建什么类型的网站或服务？',
    aZh: '非常适合个人博客（Hugo / Hexo / Astro / WordPress）、作品集与简历站、开源项目文档、GitHub Pages / Cloudflare Pages / Vercel 静态站、个人 API 与个人 DNS 解析服务、学习与教学演示等一切合法正当用途。',
    qEn: 'What kind of sites or projects can I build with my free domain?',
    aEn: 'It is ideal for personal blogs (Hugo, Astro, Hexo, WordPress), developer portfolios, open-source documentation, GitHub Pages / Cloudflare Pages / Vercel deployments, personal APIs, and personal DNS services.'
  },
  {
    id: 'expiry-policy',
    category: 'free-domain',
    qZh: '如果忘记续期，域名到期后会发生什么？',
    aZh: '系统会在到期前通过邮件发送续期提醒。若到期仍未续期，域名将进入过期状态并停止解析，宽限期结束后会被回收释放，重新开放给其他社区用户注册。建议保持账户与 WHOIS 邮箱畅通。',
    qEn: 'What happens if I forget to renew my domain before it expires?',
    aEn: 'We send renewal reminders by email before expiration. If not renewed in time, the domain enters expired status and stops resolving; after the grace period it is released back to the public pool.'
  },
  // 2. DNS & Nameservers
  {
    id: 'custom-ns-delegation',
    category: 'dns',
    featured: true,
    qZh: '支持自定义 NS（Nameserver）委托吗？可以接入 Cloudflare、DNSPod 或自建 DNS 吗？',
    aZh: '支持！我们提供真正的独立 NS 委托能力。注册时及注册后，您都可以填写 2–4 个权威 DNS 服务器（例如 Cloudflare、阿里云 DNS、DNSPod、Hurricane Electric、Route 53 或您自己的权威 DNS），完全掌控所有解析记录。',
    qEn: 'Do you support custom nameserver (NS) delegation for Cloudflare, Route 53, or my own DNS?',
    aEn: 'Yes! We provide true authoritative NS delegation. During or after registration you can point 2–4 custom nameservers (Cloudflare, Route 53, Hurricane Electric, DNSPod, or your own authoritative DNS) for complete DNS control.'
  },
  {
    id: 'dns-propagation-time',
    category: 'dns',
    qZh: '注册域名或修改 NS 地址后，需要多久才能在全球生效？',
    aZh: '提交成功后，上级注册局通常会立即下发 NS 委托记录。由于全球各地递归 DNS 存在 TTL 缓存，一般需要 5 分钟至 2 小时逐步生效，极端情况下最长不超过 24–48 小时。您可以使用 dig / nslookup 或 whois9.org 实时核验。',
    qEn: 'How long does DNS propagation take after registering or changing nameservers?',
    aEn: 'Delegation updates are pushed to the upstream registry immediately. Because global recursive resolvers cache records according to TTL, changes typically propagate in 5 minutes to 2 hours (occasionally up to 24–48 hours).'
  },
  {
    id: 'dns-record-types-and-ssl',
    category: 'dns',
    featured: true,
    qZh: '支持 IPv6 (AAAA)、MX 邮箱、TXT 验证以及 Let’s Encrypt 免费 HTTPS 证书吗？',
    aZh: '完全支持。一旦您将域名委托到自己的 DNS 服务商（如 Cloudflare），您可以自由添加 A、AAAA (IPv6)、CNAME、MX、TXT (SPF / DKIM / DMARC / 站点所有权验证)、SRV、CAA 等任意标准 DNS 记录，并正常签发 Let’s Encrypt、ZeroSSL 等主流 SSL/TLS 证书。',
    qEn: 'Are IPv6 (AAAA), MX email records, TXT verification, and Let’s Encrypt SSL certificates supported?',
    aEn: 'Yes! Once delegated to your DNS provider (such as Cloudflare), you can create A, AAAA (IPv6), CNAME, MX, TXT (SPF/DKIM/DMARC), SRV, and CAA records and issue Let’s Encrypt or ZeroSSL HTTPS certificates seamlessly.'
  },
  {
    id: 'cloudflare-setup-tips',
    category: 'dns',
    qZh: '接入 Cloudflare 时提示「请确保这是已注册域名」或找不到 NS 怎么办？',
    aZh: '请先在本平台完成域名注册并填写一对有效的初始 NS（可先使用预设 NS 或先在 Cloudflare 添加站点获取其分配的两条 *.ns.cloudflare.com 地址），待 NS 生效几分钟后再点击 Cloudflare 的「检查名称服务器」即可激活。',
    qEn: 'How do I connect my domain to Cloudflare smoothly?',
    aEn: 'Add the domain in Cloudflare to obtain your two assigned *.ns.cloudflare.com nameservers, enter those exact two nameservers when registering (or updating NS in My Domains), wait a few minutes for propagation, and trigger a nameserver check in Cloudflare.'
  },
  {
    id: 'subdomains-and-wildcard',
    category: 'dns',
    qZh: '可以在自己注册的域名下继续划分二级/三级子域名或泛解析（*）吗？',
    aZh: '完全可以。由于采用标准 NS 委托，您在自己的 DNS 控制台内可以无限制创建 blog.yourname.xxx、api.yourname.xxx 或 *.yourname.xxx 泛解析记录，不会占用本平台的域名额度。',
    qEn: 'Can I create unlimited sub-subdomains or wildcard (*) records under my registered domain?',
    aEn: 'Absolutely. Because you control the authoritative DNS zone, you can create unlimited nested subdomains (like blog.yourname.tld, api.yourname.tld) and wildcard (*) records without consuming additional registry quota.'
  },
  // 3. Accounts, Quota & Invites
  {
    id: 'quota-and-invites',
    category: 'quota-account',
    featured: true,
    qZh: '每个用户初始有多少免费域名额度？如何免费获得更多额度？',
    aZh: '每位新用户默认享有 {{initialQuota}} 个免费域名注册额度。您可以通过两种公益方式免费提升额度：① 在「邀请」页面分享专属邀请链接，每成功邀请 1 位好友注册，双方各得 +{{inviteReward}} 个额度；② 参与社区反滥用监督，核实有效举报后可获得管理员发放的额外额度奖励。',
    qEn: 'How many free domains can I register, and how can I earn more quota?',
    aEn: 'Every new account starts with {{initialQuota}} free domain slots. You can expand your quota for free in two ways: (1) share your personal invite link from the Invite page—each friend who joins grants +{{inviteReward}} bonus quota to both of you; (2) report verified phishing or malware abuse via our Anti-Abuse page for community reward quota.'
  },
  {
    id: 'oauth-and-github-verify',
    category: 'quota-account',
    qZh: '为什么采用 OAuth 登录？什么是 GitHub 开发者身份验证？',
    aZh: '采用标准 OAuth 登录既免去了管理额外密码的风险，也能有效防止批量机器脚本抢注。若管理员启用了「GitHub 开发者验证」，用户需绑定一个满足注册时长要求的 GitHub 账号（严格 1 对 1 绑定），以确保公益域名资源留给真实个人与开发者。',
    qEn: 'Why is sign-in OAuth-only, and what is GitHub Developer Verification?',
    aEn: 'OAuth sign-in eliminates password reuse risks and deters automated bulk squatting. When enabled by the registry administrator, GitHub Developer Verification requires linking a qualifying GitHub account (strict 1:1 binding) to ensure free resources serve real people and developers.'
  },
  {
    id: 'per-suffix-limit',
    category: 'quota-account',
    qZh: '不同域名后缀是否可能有单独的注册数量限制？',
    aZh: '是的。为了防止单一热门后缀被少数人囤积，管理员可以为某个特定后缀设置单用户注册上限（例如最多 1 个或 2 个），系统会在注册页面清晰提示当前后缀的可用上限。',
    qEn: 'Can individual suffixes have per-user registration limits?',
    aEn: 'Yes. To keep popular suffixes fair for the whole community, administrators may configure a per-user cap on specific suffixes. Your remaining allowance is checked automatically before registration.'
  },
  // 4. WHOIS & Privacy
  {
    id: 'whois-lookup',
    category: 'whois',
    qZh: '如何查询域名的公开 WHOIS 信息？',
    aZh: '您可以点击顶部导航栏的「Whois」链接，直接前往 whois9.org 输入完整域名进行实时公共 WHOIS 查询，核验域名状态、注册/到期时间与权威 NS 信息。',
    qEn: 'How can I look up public WHOIS records for a domain?',
    aEn: 'Click the Whois link in the top navigation bar to open whois9.org, where you can query real-time domain status, expiration date, and authoritative nameservers.'
  },
  {
    id: 'whois-holder-and-verification',
    category: 'whois',
    qZh: '注册时填写的 WHOIS 持有者信息可以修改吗？需要验证邮箱吗？',
    aZh: '可以随时修改。注册时您可以新建或复用已保存的 WHOIS 持有者档案；注册后在「我的域名」中点击「编辑 WHOIS 持有者信息」即可实时同步至上级注册局。若收到 WHOIS 邮箱验证邮件，请及时点击确认（也可在面板中一键重发验证邮件）。',
    qEn: 'Can I update my WHOIS holder details later, and is email verification required?',
    aEn: 'Yes. You can reuse saved WHOIS holder profiles during registration and edit holder details anytime from My Domains, which syncs upstream immediately. If a WHOIS verification email is sent, please confirm it promptly (you can also resend it from My Domains).'
  },
  {
    id: 'whois-privacy-gdpr',
    category: 'whois',
    qZh: '我的个人隐私信息会如何受到保护？',
    aZh: '我们严格遵循《隐私协议》与《WHOIS 信息披露政策》对个人数据进行最小化收集与脱敏处理，不会向第三方出售用户数据，也不会在公共页面明文暴露您的敏感联系信息。',
    qEn: 'How is my personal privacy protected?',
    aEn: 'We follow data-minimization principles under our Privacy Policy and WHOIS Policy. We never sell user data and redact sensitive personal details from public disclosures.'
  },
  // 5. Compliance & Anti-Abuse
  {
    id: 'prohibited-uses',
    category: 'abuse-compliance',
    qZh: '哪些用途是严禁的？违反可接受使用政策（AUP）会怎样？',
    aZh: '严禁任何钓鱼欺诈、恶意软件/木马分发、僵尸网络 C2、垃圾邮件发送、版权侵权盗版、DDoS 攻击、非法内容或自动化批量抢注行为。一经核实，相关域名将被立即暂停解析，严重者将封禁账户并级联暂停名下全部域名。',
    qEn: 'What activities are strictly prohibited under the Acceptable Use Policy (AUP)?',
    aEn: 'Phishing, malware distribution, botnet C2, spam, piracy/DMCA infringement, DDoS, illegal content, and automated squatting are strictly prohibited. Verified violations result in immediate domain suspension and potential account termination.'
  },
  {
    id: 'how-to-report-abuse',
    category: 'abuse-compliance',
    qZh: '发现恶意钓鱼或滥用域名该如何举报？举报有奖励吗？',
    aZh: '非常欢迎！请点击顶部红色高亮的「反滥用举报」入口（/abuse），填写涉事域名、滥用类型和证据链接即可一键生成规范的举报邮件发送给管理员。经核实并处置后，我们将为举报者发放额外的免费域名注册额度作为公益致谢！',
    qEn: 'How do I report phishing or abuse, and do reporters receive rewards?',
    aEn: 'Click the highlighted Report Abuse button (/abuse) in the header to generate a structured abuse report email directly to our administrator. Verified reports that lead to enforcement are rewarded with bonus free domain quota!'
  },
  {
    id: 'appeal-suspension',
    category: 'abuse-compliance',
    qZh: '如果我的域名被误判暂停了，应该如何申诉？',
    aZh: '如您确信域名符合《可接受使用政策》且属于误判，请使用您注册账户对应的邮箱，通过「联系我们」页面提供的官方管理员邮箱提交书面说明与整改/证明材料，管理员核查后会及时回复处理。',
    qEn: 'How can I appeal if I believe my domain was suspended by mistake?',
    aEn: 'If you believe your domain complies with our Acceptable Use Policy and was suspended in error, email our administrator from your registered account email via the Contact page with clear explanation and remediation evidence for review.'
  }
];

export function getFaqItems(vars: FaqRenderVars): FaqItem[] {
  return RAW_FAQ_ITEMS.map((item) => ({
    ...item,
    qZh: interpolate(item.qZh, vars),
    aZh: interpolate(item.aZh, vars),
    qEn: interpolate(item.qEn, vars),
    aEn: interpolate(item.aEn, vars)
  }));
}
