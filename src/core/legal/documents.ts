import type { Locale } from '@/core/i18n/types';
import type { PublicSiteConfig } from '@/services/settings';
import { EXTENDED_DOCS_EN, EXTENDED_DOCS_ZH } from './extended-documents';

export type LegalDocSlug =
  | 'terms'
  | 'privacy'
  | 'domain-registration'
  | 'aup'
  | 'cookies'
  | 'whois-policy'
  | 'dispute-policy'
  | 'disclaimer';

export interface LegalVariables {
  brandName: string;
  siteUrl: string;
  contactEmail: string;
  copyrightName: string;
  effectiveDate: string;
}

export interface LegalTable {
  headers: string[];
  rows: string[][];
}

export interface LegalSection {
  id: string;
  heading: string;
  paragraphs: string[];
  bullets?: string[];
  table?: LegalTable;
}

export interface LegalDocument {
  slug: LegalDocSlug;
  docCode: string;
  version: string;
  title: string;
  shortTitle: string;
  subtitle: string;
  effectiveDate: string;
  variables: LegalVariables;
  sections: LegalSection[];
}

export const LEGAL_EFFECTIVE_DATE = '2026-12-17';
export const LEGAL_VERSION = 'v1.1';

export function resolveLegalVariables(
  site: PublicSiteConfig,
  requestOrigin?: string
): LegalVariables {
  const brandName = (site.brandName || 'PFS Registry').trim();
  const rawUrl = (
    site.appPublicUrl ||
    site.homepageUrl ||
    process.env.NEXT_PUBLIC_APP_URL ||
    requestOrigin ||
    'https://example.org'
  )
    .trim()
    .replace(/\/+$/, '');

  let fallbackHost = 'example.org';
  try {
    fallbackHost = new URL(rawUrl).hostname.replace(/^www\./, '') || 'example.org';
  } catch {
    fallbackHost = 'example.org';
  }

  const contactEmail = (site.contactEmail || `legal@${fallbackHost}`).trim();
  const copyrightName = (site.copyrightName || `© ${brandName}`).trim();

  return {
    brandName,
    siteUrl: rawUrl,
    contactEmail,
    copyrightName,
    effectiveDate: LEGAL_EFFECTIVE_DATE
  };
}

function interpolate(text: string, vars: LegalVariables): string {
  return text
    .replace(/\{\{brandName\}\}/g, vars.brandName)
    .replace(/\{\{siteUrl\}\}/g, vars.siteUrl)
    .replace(/\{\{contactEmail\}\}/g, vars.contactEmail)
    .replace(/\{\{copyrightName\}\}/g, vars.copyrightName)
    .replace(/\{\{effectiveDate\}\}/g, vars.effectiveDate);
}

function hydrateSections(sections: LegalSection[], vars: LegalVariables): LegalSection[] {
  return sections.map((sec) => ({
    ...sec,
    heading: interpolate(sec.heading, vars),
    paragraphs: sec.paragraphs.map((p) => interpolate(p, vars)),
    ...(sec.bullets ? { bullets: sec.bullets.map((b) => interpolate(b, vars)) } : {}),
    ...(sec.table
      ? {
          table: {
            headers: sec.table.headers.map((h) => interpolate(h, vars)),
            rows: sec.table.rows.map((row) => row.map((cell) => interpolate(cell, vars)))
          }
        }
      : {})
  }));
}

type CoreLegalSlug = 'terms' | 'privacy' | 'domain-registration' | 'aup';

const CORE_DOC_CODES: Record<CoreLegalSlug, string> = {
  terms: 'DOC-TOS-01',
  privacy: 'DOC-PRV-02',
  'domain-registration': 'DOC-DRA-03',
  aup: 'DOC-AUP-04'
};

interface CoreDocSpec {
  title: string;
  shortTitle: string;
  subtitle: string;
  sections: LegalSection[];
}

const DOCS_ZH: Record<CoreLegalSlug, CoreDocSpec> = {
  terms: {
    title: '用户服务协议',
    shortTitle: '服务协议',
    subtitle:
      '本协议由 {{brandName}}（网址：{{siteUrl}}）与您就子域名注册与管理控制面板服务的使用订立。访问、登录或使用本服务即表示您已充分阅读并同意受本协议约束。',
    sections: [
      {
        id: 'scope',
        heading: '1. 协议主体、适用范围与生效',
        paragraphs: [
          '本《用户服务协议》（以下简称“本协议”）规范您访问与使用 {{brandName}} 运营的网站（{{siteUrl}}）及其配套的子域名查询、注册、续费、DNS 委派管理与 WHOIS 联系人维护服务（统称“本服务”）。',
          '本协议与《隐私协议》《域名注册协议》及《可接受使用协议（AUP）》共同构成您与 {{brandName}} 之间完整且具有法律约束力的协议体系。如您不同意其中任何条款，请立即停止访问或使用本服务。'
        ]
      },
      {
        id: 'nature',
        heading: '2. 服务性质与免费层级风险披露',
        paragraphs: [
          '{{brandName}} 是一项基于上游 PFS / BYOS（自带后缀）子注册局委派架构提供的免费或社区公益型子域名分发与管理服务。您明确知悉并认可：本服务并非 ICANN 认证的顶级域（gTLD）注册商服务，所分发的子域名依赖于上游注册局、权威 DNS 基础设施及所属母域名的持续有效状态。',
          '鉴于本服务以免费方式提供，{{brandName}} 保留在不另行赔偿的前提下，基于技术维护、安全风控、上游政策变更或运营成本考量，随时调整、限制、暂停或终止全部或部分服务的权利。'
        ]
      },
      {
        id: 'account',
        heading: '3. 账户资格、OAuth 登录与安全责任',
        paragraphs: [
          '您声明并保证您已年满 16 周岁（若您所在司法辖区要求更高的法定完全民事行为能力年龄，则适用该更高标准），具备签署并履行本协议的法律资格。',
          '本服务仅支持经认证的第三方 OAuth 身份提供商（如 GitHub、Google）注册与登录。您须妥善保管关联的第三方账户凭据，并对通过您账户发起的所有查询、注册、NS 变更、WHOIS 修改及邀请行为承担全部法律责任。如发现未经授权的访问，请立即通过 {{contactEmail}} 通知我们。'
        ]
      },
      {
        id: 'quota-invite',
        heading: '4. 域名配额、邀请机制与反女巫（Anti-Sybil）条款',
        paragraphs: [
          '为保障公共资源的公平分配，{{brandName}} 对每个账户实施初始域名配额限制及单后缀注册上限，并可能启用“仅邀请注册”模式及邀请奖励配额。',
          '严禁通过以下方式规避配额限制或滥用邀请机制：'
        ],
        bullets: [
          '使用多个 OAuth 账号、一次性邮箱、自动化脚本或代理集群批量注册（女巫攻击 / Sybil Farming）；',
          '通过虚假自邀、互邀刷量等方式骗取域名注册额度；',
          '出售、出租、质押或有偿转让账户及通过本服务获取的免费子域名额度。',
          '一经核实，{{brandName}} 有权立即撤销不当获取的配额、封禁全部关联账户并级联暂停名下所有子域名解析，且不予恢复。'
        ]
      },
      {
        id: 'ip-content',
        heading: '5. 知识产权与用户内容责任',
        paragraphs: [
          '{{brandName}} 网站界面的设计、商标、徽标、文档及专有代码受著作权法与商标法保护，未经书面许可不得复制、反向工程或用于误导性仿冒。',
          '您对您注册的子域名所指向的网站内容、服务、DNS 记录及关联应用承担独立且完全的法律责任。{{brandName}} 仅为技术性委派控制面板，不审查、不背书亦不对任何第三方承载内容承担连带责任。'
        ]
      },
      {
        id: 'suspension',
        heading: '6. 服务中止、账户封禁与级联处置',
        paragraphs: [
          '若您违反本协议、《域名注册协议》或《可接受使用协议》，或触发上游反滥用情报、司法协助令或 WHOIS 验证超期，{{brandName}} 有权在无需事先通知的情况下采取以下一项或多项措施：'
        ],
        bullets: [
          '暂停单个或多个子域名的 DNS 委派解析（Suspend / Hold）；',
          '封禁您的控制面板账户（封禁后将无法登录，且系统将自动级联暂停您名下全部活跃域名）；',
          '永久撤销并释放违规子域名，并将违规证据及日志依法配合上游注册局或有权执法机构移交。'
        ]
      },
      {
        id: 'disclaimer',
        heading: '7. 无担保声明（“按现状”提供）',
        paragraphs: [
          '在适用法律允许的最大范围内，本服务严格按“现状（AS IS）”和“可用（AS AVAILABLE）”基础提供，不附带任何明示或默示的担保，包括但不限于适销性、特定用途适用性、不侵权、持续可用性、解析零中断、数据绝对不丢失或无错误之保证。',
          '您不应将免费子域名用于对高可用性、金融交易、生命安全或关键生产基础设施具有不可替代依赖的业务场景；由此产生的任何业务中断风险由您自行承担。'
        ]
      },
      {
        id: 'liability',
        heading: '8. 责任限制与赔偿',
        paragraphs: [
          '在法律允许的最大范围内，{{brandName}} 及其运营者、维护者、上游注册局合作伙伴均不对任何间接的、附带的、特殊的、惩罚性的或后果性的损害承担责任（包括但不限于利润损失、商誉受损、数据丢失、SEO 排名下降或业务中断），无论该等损害基于合同、侵权（含过失）还是其他法理，即使事先已被告知可能发生该等损害。',
          '鉴于本服务免费提供，在任何情况下，{{brandName}} 就本协议项下所有索赔承担的累计赔偿总额以适用强制性法律允许的最低限额（最高不超过人民币 100 元或等值 15 美元）为上限。',
          '您同意就因您违反本协议、侵犯第三方权利或利用所注册子域名从事违法行为而导致的任何第三方索赔、行政处罚、诉讼费用及合理律师费，向 {{brandName}} 作出充分赔偿并使其免受损害。'
        ]
      },
      {
        id: 'force-majeure',
        heading: '9. 不可抗力与上游依赖免责',
        paragraphs: [
          '因自然灾害、战争、政府禁令、上游注册局（PFS/BYOS）停服、母域名注册商政策变更、根服务器或公共网络故障、DDoS 攻击等超出合理控制范围的事件导致服务中断或域名失效的，{{brandName}} 不承担违约或赔偿责任。'
        ]
      },
      {
        id: 'amendments',
        heading: '10. 协议修订、通知与可分割性',
        paragraphs: [
          '{{brandName}} 有权根据法律法规变化及业务演进随时修订本协议，并在 {{siteUrl}} 公布修订后的版本与生效日期。重大变更将通过站内提示或电子邮件通知。修订生效后继续使用本服务即视为接受修订。',
          '若本协议的任何条款被有管辖权的法院裁定无效或不可执行，该条款应在法律允许的最大范围内予以缩限解释或分割，其余条款继续保持完全效力。'
        ]
      },
      {
        id: 'contact',
        heading: '11. 法律联系与争议解决',
        paragraphs: [
          '如您对本协议有任何疑问、权利主张或合规通知，请发送邮件至 {{contactEmail}}（官网：{{siteUrl}}）。双方应首先通过友好协商解决争议；协商不成的，应提交 {{brandName}} 运营主体所在地有管辖权的法院或仲裁机构依据适用法律解决。'
        ]
      }
    ]
  },

  privacy: {
    title: '隐私协议',
    shortTitle: '隐私协议',
    subtitle:
      '{{brandName}}（{{siteUrl}}）高度重视您的个人数据保护与 GDPR / 适用隐私法规合规。本政策详细说明我们收集哪些数据、处理目的与法律依据、共享边界及您的权利。',
    sections: [
      {
        id: 'controller',
        heading: '1. 数据控制者与联系渠道',
        paragraphs: [
          '本隐私协议适用于 {{brandName}} 在 {{siteUrl}} 提供的域名注册与管理控制面板服务。{{brandName}} 是您个人数据的数据控制者（Data Controller）。',
          '如您希望行使数据主体权利或就隐私合规事宜联系我们，请致信：{{contactEmail}}。'
        ]
      },
      {
        id: 'data-collected',
        heading: '2. 我们收集的个人数据类别',
        paragraphs: [
          '我们遵循“数据最小化（Data Minimization）”原则，仅收集提供服务与防范滥用所必需的数据：'
        ],
        bullets: [
          'OAuth 身份信息：当您通过 GitHub 或 Google 登录时，我们接收您的第三方账号唯一 ID、电子邮箱地址、显示名称及头像链接（我们绝不获取或存储您的第三方登录密码）。',
          'WHOIS 持有者联系信息：您在注册或更新域名持有者档案时主动提交的姓名、电子邮箱、国家/地区代码、省/州、城市，以及可选的地址、电话（E.164）和传真。',
          '域名与 DNS 配置数据：您注册的子域名、有效期、Nameserver（NS）记录、上游同步状态及系统事件记录。',
          '安全与技术日志：您的真实客户端 IP 地址（兼容 Cloudflare / Nginx 代理识别）、User-Agent、登录时间、审计日志及邮件投递日志，用于频率限制、反欺诈与安全审计。',
          'Cookie 与本地存储：用于维持加密会话（HttpOnly Session）、防 CSRF（OAuth State）、语言偏好与主题设置。详情见下方第 6 条及 Cookie 偏好中心。'
        ]
      },
      {
        id: 'legal-basis',
        heading: '3. 处理目的与合法性基础（GDPR 第 6 条）',
        paragraphs: ['我们仅在具备以下明确合法性基础时处理您的个人数据：'],
        bullets: [
          '履行合同所必需（GDPR Art. 6(1)(b)）：为您创建账户、分配配额、向上游 PFS/BYOS 注册局提交域名注册/续费/NS/WHOIS 变更及发送必要服务通知邮件。',
          '正当利益（GDPR Art. 6(1)(f)）：防止钓鱼、恶意软件、批量女巫注册、DDoS 与账户盗用；维护系统审计日志与网络完整性。',
          '履行法定义务（GDPR Art. 6(1)(c)）：响应有权司法或监管机构的合法调查令、满足域名注册联系人的核验与反滥用合规要求。',
          '您的明确同意（GDPR Art. 6(1)(a)）：仅适用于非必要的偏好或可选 Cookie；您可随时通过页脚“Cookie 设置”撤回同意。'
        ]
      },
      {
        id: 'sharing',
        heading: '4. 数据共享、上游传输与第三方处理者',
        paragraphs: [
          '{{brandName}} 承诺绝不向任何第三方出售（Never Sell）您的个人数据，亦不用于跨站行为广告追踪。我们仅在必要范围内与以下受托方/上游方共享数据：'
        ],
        bullets: [
          '上游 PFS / BYOS 注册局：为完成域名委派与 WHOIS 联系人验证，您的 WHOIS 持有者信息与域名配置将经加密 HTTPS 通道传输至上游注册局，并可能受上游 WHOIS/RDAP 公开或脱敏披露政策约束。',
          'OAuth 身份提供商（GitHub / Google）：仅在您主动发起登录授权时交互。',
          'SMTP 邮件服务商：用于投递注册确认、到期提醒、WHOIS 验证与安全告警邮件。',
          '法定披露：在适用法律强制要求或为保护公共安全、防止重大违法滥用时，依法向有权机构披露必要记录。'
        ]
      },
      {
        id: 'transfers',
        heading: '5. 跨境数据传输',
        paragraphs: [
          '因互联网域名系统（DNS）及上游注册局基础设施的全球分布式特性，您的个人数据可能被传输至您所在国家/地区以外的服务器进行处理。我们将通过 TLS 传输加密、最小化数据字段及严格访问控制确保跨境传输符合适用数据保护标准。'
        ]
      },
      {
        id: 'cookies',
        heading: '6. Cookie 与本地存储政策',
        paragraphs: [
          '本服务将 Cookie 严格划分为“严格必要（Strictly Necessary）”与“可选偏好（Optional Preferences）”。严格必要 Cookie（如登录会话、OAuth 防跨站伪造令牌、语言选择及您的 Cookie 同意记录）是系统安全运行的基础，无法关闭；非必要 Cookie 默认处于关闭状态，仅在您明确点击同意后启用。',
          '您随时可以点击页面底部的“Cookie 设置”重新调整或撤回同意。'
        ]
      },
      {
        id: 'retention',
        heading: '7. 数据留存期限',
        paragraphs: [
          '我们在您账户存续及域名有效期内保留账户与 WHOIS 数据；安全审计日志、反滥用封禁记录及邮件投递日志通常保留 180 天至 24 个月（或依适用法律要求），以防违规账户重复绕过封禁。您申请注销账户后，我们将在核实身份并完成域名释放后的 30 日内删除或匿名化非留存必需的个人数据。'
        ]
      },
      {
        id: 'rights',
        heading: '8. 您的数据主体权利（GDPR / CCPA）',
        paragraphs: ['依据适用隐私法律，您就您的个人数据享有以下权利：'],
        bullets: [
          '访问权（Right of Access）：查询我们所持有的您的个人数据副本；',
          '更正权（Right to Rectification）：随时在控制面板修改不准确的 WHOIS 联系人信息；',
          '删除权 / 被遗忘权（Right to Erasure）：在不再需要履行合同且无反滥用留存义务时请求删除数据；',
          '限制处理权与反对权（Restriction & Objection）：对基于正当利益的处理提出异议；',
          '数据可携权（Data Portability）与撤回同意权（Withdraw Consent）；',
          '投诉权：向您所在地的监管数据保护机构（如欧盟 DPA）提出申诉。'
        ]
      },
      {
        id: 'security',
        heading: '9. 信息安全保护措施',
        paragraphs: [
          '我们采用行业标准的技术与组织安全措施保护您的数据，包括：敏感密钥与凭据使用 AES-256-GCM 静态加密存储；入站 Webhook 采用 HMAC-SHA256 签名与时间窗防重放校验；会话 Cookie 启用 HttpOnly、SameSite 与安全标志；全站接口实施分级速率限制与防注入校验。'
        ]
      },
      {
        id: 'children',
        heading: '10. 未成年人隐私',
        paragraphs: [
          '本服务不面向 16 周岁以下（或当地法律规定的数字同意最低年龄以下）的未成年人。如我们发现无意中收集了未成年人的个人数据，将立即予以删除；监护人亦可随时联系 {{contactEmail}} 申请处理。'
        ]
      },
      {
        id: 'updates',
        heading: '11. 政策更新与联系方式',
        paragraphs: [
          '我们可能随法律法规或技术架构演进更新本隐私协议，更新版本将在 {{siteUrl}}/legal/privacy 公示并标明最新生效日期。任何隐私问题请联系：{{contactEmail}}。'
        ]
      }
    ]
  },

  'domain-registration': {
    title: '域名注册协议',
    shortTitle: '域名协议',
    subtitle:
      '本协议构成您通过 {{brandName}}（{{siteUrl}}）申请、持有、管理及续费子域名的专项法律条款。勾选同意并提交注册即产生法律效力。',
    sections: [
      {
        id: 'delegation-model',
        heading: '1. 子注册局架构与上游委派披露',
        paragraphs: [
          '{{brandName}} 通过对接上游 PFS / BYOS（Bring Your Own Suffix）注册局 API，在其自有或获授权的母后缀下向用户提供免费子域名委派服务。',
          '您充分理解并同意：您获得的是一项受母后缀生命周期、上游 PFS 注册局规则以及本协议约束的可撤销子域名使用许可（Revocable License），而非对母后缀或顶级域的永久所有权或财产权。'
        ]
      },
      {
        id: 'eligibility-term',
        heading: '2. 注册规则、年限与配额限制',
        paragraphs: [
          '子域名标签须符合 RFC 1035 / RFC 1123 规范及对应后缀的长度与保留字策略。单次注册可选年限为 1 至 3 年，且受账户全局配额及单后缀每账户上限约束。',
          '保留字、系统关键前缀、已被他人注册或触发上游反滥用黑名单的标签不予注册。'
        ]
      },
      {
        id: 'whois-accuracy',
        heading: '3. WHOIS 持有者信息真实性与强制邮箱验证',
        paragraphs: [
          '您承诺提交的 WHOIS 持有者（Holder）联系信息（姓名、电子邮箱、国家/地区、省/市等）真实、准确、完整，并在信息变更后及时通过控制面板更新。',
          '重要风险提示：您提交或修改 WHOIS 邮箱后，上游注册局将发送验证邮件。若未在规定期限内完成邮箱验证，上游注册局可能自动对该域名施加 WHOIS Hold（暂停 DNS 解析），直至完成验证后方可恢复。故意提供虚假 WHOIS 信息构成严重违约，{{brandName}} 有权立即暂停或撤销域名。'
        ]
      },
      {
        id: 'dns-ns',
        heading: '4. 域名服务器（NS）配置与解析责任',
        paragraphs: [
          '对于支持自定义外部 NS 的后缀，您须配置 2 至 4 个合法、可解析的权威域名服务器主机名；对于启用托管 DNS 策略的后缀，由系统自动维护权威解析。',
          '您须确保您的 NS 服务器配置正确，避免无效委派（Lame Delegation）或悬空解析（Dangling DNS）引发的子域名接管风险。{{brandName}} 不对您外部 DNS 服务商的故障、解析延迟或配置失误负责。'
        ]
      },
      {
        id: 'renewal-expiry',
        heading: '5. 续费规则、到期与释放',
        paragraphs: [
          '当子域名剩余有效期少于 12 个月时，您可以在控制面板点击续费按钮，每次免费向后延长 12 个月；剩余有效期达到或超过 12 个月时不可提前续费。',
          '虽然我们会在到期前尝试通过电子邮件发送提醒（如到期前 30 天、7 天、1 天），但邮件送达受垃圾邮件过滤及网络环境影响，按时续费始终是您的独立责任。逾期未续费的域名将进入过期/宽限状态，随后由上游注册局自动释放并重新开放给公众注册，{{brandName}} 对此不承担任何数据或业务损失责任。'
        ]
      },
      {
        id: 'suspension-revocation',
        heading: '6. 域名暂停、级联封禁与撤销情形',
        paragraphs: [
          '发生以下任一情形时，{{brandName}} 或上游 PFS 注册局可立即暂停（Suspend）或永久撤销（Revoke/Release）您的子域名：'
        ],
        bullets: [
          '违反《可接受使用协议（AUP）》，涉及钓鱼、恶意软件、垃圾邮件、欺诈、侵权或违法内容；',
          '您的控制面板账户被管理员封禁（将自动级联暂停您名下全部活跃域名）；',
          'WHOIS 联系邮箱未按期验证或查实为虚假联系信息；',
          '收到上游注册局、反滥用情报系统、司法机关或合法商标权利人的有效处置要求；',
          '域名长期处于失效解析、被劫持或对平台信誉/母后缀安全造成危害的状态。'
        ]
      },
      {
        id: 'trademark-dispute',
        heading: '7. 禁止恶意抢注与商标争议处理',
        paragraphs: [
          '您声明并保证您申请注册的子域名不侵犯任何第三方的注册商标、商号、姓名权或其他合法知识产权，不以误导公众或仿冒官方机构为目的。如收到权利人附带权属证明的有效投诉，{{brandName}} 有权在核实后立即暂停解析、撤销或移交该子域名。'
        ]
      },
      {
        id: 'upstream-risk',
        heading: '8. 上游后缀变更与不可抗力风险',
        paragraphs: [
          '若母后缀因上游注册局政策调整、母域名到期未续、不可抗力或运营方终止 BYOS 接入而失效，{{brandName}} 将在合理范围内提前通过站内公告或邮件告知，但不对任何因此引发的迁移成本或业务中断承担赔偿责任。'
        ]
      },
      {
        id: 'non-transferable',
        heading: '9. 禁止有偿转让与商业倒卖',
        paragraphs: [
          '免费子域名仅限注册账户本人合法使用，严禁在第三方交易平台公开叫卖、囤积抢注（Domain Tasting / Squatting）或用于规避黑名单的批量轮换。'
        ]
      },
      {
        id: 'dispute-contact',
        heading: '10. 争议与滥用联络',
        paragraphs: [
          '任何域名权属异议、商标投诉或停用申诉，请附带涉事域名（FQDN）与佐证材料发送至：{{contactEmail}}（官网：{{siteUrl}}）。'
        ]
      }
    ]
  },

  aup: {
    title: '可接受使用协议（AUP）',
    shortTitle: '可接受使用协议',
    subtitle:
      '为维护 {{brandName}}（{{siteUrl}}）、上游母后缀及全体合法用户的网络信誉与解析安全，所有注册域名及账户必须严格遵守本可接受使用协议。',
    sections: [
      {
        id: 'zero-tolerance',
        heading: '1. 零容忍原则',
        paragraphs: [
          '{{brandName}} 对任何威胁互联网安全、侵害公众权益或破坏域名生态信誉的滥用行为实行零容忍政策。一旦触发本协议禁止事项，我们有权在不经事先警告的情况下立即暂停解析并永久封禁账户。'
        ]
      },
      {
        id: 'prohibited-activities',
        heading: '2. 严格禁止的滥用与违法行为',
        paragraphs: ['您不得将通过 {{brandName}} 注册的任何子域名直接或间接用于以下用途：'],
        bullets: [
          '网络钓鱼与凭据窃取（Phishing / Brand Impersonation）：仿冒银行、支付机构、云服务商、社交媒体、政府机构或加密钱包页面诱导用户输入密码、助记词或验证码；',
          '恶意软件与僵尸网络（Malware / C2 / Ransomware）：托管、分发病毒、木马、勒索软件、挖矿脚本，或作为僵尸网络命令与控制（C2）通信节点；',
          '垃圾邮件与欺诈营销（Spam / Phishing Mail）：发送未经请求的商业群发邮件、恶意退信轰炸或将子域名用于垃圾邮件着陆页；',
          '儿童性剥削与极端非法内容（CSAM / Terrorism / Violence）：任何涉及未成年人侵害、人口贩运、恐怖主义宣传或严重暴力违法的内容；',
          '网络攻击与未授权入侵：发起或协助 DDoS 攻击、端口扫描、漏洞利用、撞库攻击或构建开放代理/开放 DNS 反射节点；',
          '金融诈骗与虚假交易：虚假投资盘、杀猪盘、假冒客服、非法赌博或任何违反适用刑法/民法的欺诈活动；',
          '知识产权侵权：大规模分发盗版受保护作品、售假网站或蓄意抢注他人知名商标混淆视听。'
        ]
      },
      {
        id: 'platform-abuse',
        heading: '3. 禁止破坏平台公平性与配额机制',
        paragraphs: ['您不得从事以下破坏控制面板运行秩序的行为：'],
        bullets: [
          '注册多个 OAuth 账号囤积免费域名或刷取邀请奖励配额；',
          '对 {{siteUrl}} 发起高频自动化扫描、暴力请求或绕过速率限制（Rate Limit）；',
          '试图探测、干扰或攻击控制面板服务器、Webhook 接收端或上游 PFS 注册局 API。'
        ]
      },
      {
        id: 'dns-hygiene',
        heading: '4. DNS 与技术卫生要求',
        paragraphs: [
          '您应保持子域名的 NS 与 DNS 记录整洁有效，不得指向失效的第三方云服务（防止悬空 CNAME / NS 接管），不得利用大量随机子域制造 DNS 泛洪查询干扰权威解析节点。'
        ]
      },
      {
        id: 'monitoring',
        heading: '5. 自动化反滥用监测与上游联动',
        paragraphs: [
          '为保护母后缀不被国际反钓鱼联盟（如 PhishTank、Google Safe Browsing、URLhaus、Spamhaus 等）列入全局封锁名单，{{brandName}} 及上游 PFS 注册局均可能部署自动化威胁情报监测。一旦命中高危威胁情报，系统将自动立即下发暂停解析（Suspend）。'
        ]
      },
      {
        id: 'enforcement',
        heading: '6. 违规处置措施',
        paragraphs: [
          '视违规严重程度，{{brandName}} 可独立采取：立即暂停涉事域名解析、封禁账户并级联暂停名下全部域名、永久撤销释放域名、保留相关 IP 与操作审计日志并向执法机关或上游注册局通报。因违规导致的任何停机或数据损失由违规方自行承担。'
        ]
      },
      {
        id: 'reporting',
        heading: '7. 滥用举报方式',
        paragraphs: [
          '如您发现 {{brandName}} 下属任何子域名涉嫌钓鱼、恶意软件、侵权或其他违反本协议的行为，请立即发送邮件至：{{contactEmail}}。',
          '为加快核查处置速度，请在举报邮件中尽量包含：完整涉事域名（FQDN）与 URL、违规行为说明、截图或日志/邮件头等客观证据，以及您的联系方式。我们通常会在收到完整证据后的 24–72 小时内响应（高危钓鱼与恶意软件优先处理）。'
        ]
      },
      {
        id: 'appeals',
        heading: '8. 误报申诉与恢复',
        paragraphs: [
          '如您认为您的域名系因误报被暂停，且已彻底清理潜在风险或修复被入侵站点，请通过注册邮箱致信 {{contactEmail}} 提交申诉并说明整改措施。注：若域名系由上游平台管理员或反滥用情报锁定，最终恢复需经上游复核通过。'
        ]
      }
    ]
  }
};

const DOCS_EN: Record<CoreLegalSlug, CoreDocSpec> = {
  terms: {
    title: 'Terms of Service',
    shortTitle: 'Terms of Service',
    subtitle:
      'These Terms of Service govern your access to and use of {{brandName}} ({{siteUrl}}) and its subdomain registration and management services. By accessing or using the Service, you agree to be bound by these Terms.',
    sections: [
      {
        id: 'scope',
        heading: '1. Acceptance & Scope',
        paragraphs: [
          'These Terms of Service (“Terms”) form a legally binding agreement between you and {{brandName}} (“we”, “us”, or “Operator”) regarding your use of the website at {{siteUrl}} and all related domain search, registration, renewal, nameserver delegation, and WHOIS management features (collectively, the “Service”).',
          'These Terms incorporate by reference our Privacy Policy, Domain Registration Agreement, and Acceptable Use Policy (AUP). If you do not agree to all of these documents, do not access or use the Service.'
        ]
      },
      {
        id: 'nature',
        heading: '2. Nature of Service & Free-Tier Risk Disclosure',
        paragraphs: [
          '{{brandName}} operates as a community / free-tier subdomain subregistry integrated with an upstream PFS / BYOS (Bring Your Own Suffix) registry infrastructure. You expressly acknowledge that {{brandName}} is NOT an ICANN-accredited gTLD registrar, and all delegated subdomains depend on the continued availability of the upstream registry, authoritative DNS infrastructure, and parent suffix.',
          'Because the Service is provided free of charge, {{brandName}} reserves the right to modify, restrict, suspend, or discontinue any part of the Service at any time for maintenance, abuse mitigation, upstream policy changes, or operational reasons without liability or compensation.'
        ]
      },
      {
        id: 'account',
        heading: '3. Eligibility, OAuth Accounts & Security',
        paragraphs: [
          'You represent that you are at least 16 years old (or the minimum legal age of digital consent / contractual capacity in your jurisdiction, whichever is higher).',
          'Registration and sign-in are supported exclusively via approved third-party OAuth identity providers (such as GitHub or Google). You are solely responsible for safeguarding your OAuth credentials and for all actions performed under your account. Notify us immediately at {{contactEmail}} if you suspect unauthorized access.'
        ]
      },
      {
        id: 'quota-invite',
        heading: '4. Quotas, Referral Program & Anti-Sybil Rules',
        paragraphs: [
          'To ensure fair access to shared namespace resources, {{brandName}} enforces per-account domain quotas, optional per-suffix caps, and optional invite-only / referral reward rules.',
          'The following conduct is strictly prohibited:'
        ],
        bullets: [
          'Creating multiple OAuth accounts, using automated scripts, or operating proxy farms to bypass quotas (Sybil farming);',
          'Self-referrals or artificial referral loops designed to inflate domain quotas;',
          'Selling, renting, pledging, or commercially brokering accounts or free subdomain allocations.',
          'Violation results in immediate quota revocation, permanent account ban, and automatic cascading suspension of all associated domains.'
        ]
      },
      {
        id: 'ip-content',
        heading: '5. Intellectual Property & User Content Responsibility',
        paragraphs: [
          'All branding, interface designs, documentation, and proprietary code of {{brandName}} remain the intellectual property of their respective owners and may not be copied or impersonated without authorization.',
          'You bear sole and exclusive legal responsibility for all websites, applications, DNS records, and content hosted under or pointed to by your registered subdomains. {{brandName}} acts strictly as a technical delegation control panel and disclaims all liability for third-party content.'
        ]
      },
      {
        id: 'suspension',
        heading: '6. Suspension, Account Ban & Cascading Enforcement',
        paragraphs: [
          'If you breach these Terms, the Domain Registration Agreement, or the Acceptable Use Policy, or upon upstream abuse-intelligence alerts, legal orders, or WHOIS verification expiry, {{brandName}} may immediately and without prior notice:'
        ],
        bullets: [
          'Suspend DNS delegation for one or more subdomains;',
          'Ban your account (blocking sign-in and triggering automatic cascading suspension of all active domains under your account);',
          'Permanently revoke and release offending subdomains and cooperate with upstream registries or competent law enforcement authorities.'
        ]
      },
      {
        id: 'disclaimer',
        heading: '7. Disclaimer of Warranties (“AS IS”)',
        paragraphs: [
          'TO THE MAXIMUM EXTENT PERMITTED BY APPLICABLE LAW, THE SERVICE IS PROVIDED STRICTLY ON AN “AS IS” AND “AS AVAILABLE” BASIS WITHOUT WARRANTIES OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING IMPLIED WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, NON-INFRINGEMENT, UNINTERRUPTED UPTIME, OR ERROR-FREE DNS RESOLUTION.',
          'Do not rely on free subdomains for mission-critical, financial, life-safety, or commercial production workloads where downtime or revocation would cause material harm.'
        ]
      },
      {
        id: 'liability',
        heading: '8. Limitation of Liability & Indemnification',
        paragraphs: [
          'TO THE MAXIMUM EXTENT PERMITTED BY LAW, NEITHER {{brandName}} NOR ITS OPERATORS, MAINTAINERS, OR UPSTREAM REGISTRY PARTNERS SHALL BE LIABLE FOR ANY INDIRECT, INCIDENTAL, SPECIAL, PUNITIVE, OR CONSEQUENTIAL DAMAGES (INCLUDING LOSS OF PROFITS, DATA, GOODWILL, SEO RANKING, OR BUSINESS INTERRUPTION), EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGES.',
          'Because the Service is provided free of charge, our aggregate cumulative liability for any and all claims arising out of or relating to the Service shall not exceed the minimum amount permitted by mandatory law (and in no event more than USD $15).',
          'You agree to indemnify, defend, and hold harmless {{brandName}} from any third-party claims, regulatory penalties, damages, and reasonable legal fees arising from your breach of these Terms, your violation of law, or your use of any registered subdomain.'
        ]
      },
      {
        id: 'force-majeure',
        heading: '9. Force Majeure & Upstream Dependencies',
        paragraphs: [
          '{{brandName}} shall not be liable for any delay or failure resulting from causes beyond its reasonable control, including upstream PFS/BYOS registry outages, parent TLD/registrar policy changes, root DNS disruptions, DDoS attacks, natural disasters, or governmental actions.'
        ]
      },
      {
        id: 'amendments',
        heading: '10. Amendments, Notices & Severability',
        paragraphs: [
          'We may update these Terms from time to time by publishing the revised text and effective date at {{siteUrl}}. Material changes will be announced via website notice or email. Continued use after the effective date constitutes acceptance.',
          'If any provision is held invalid or unenforceable, the remaining provisions shall remain in full force and effect.'
        ]
      },
      {
        id: 'contact',
        heading: '11. Legal Contact & Dispute Resolution',
        paragraphs: [
          'For legal inquiries, formal notices, or dispute correspondence, contact {{contactEmail}} (Website: {{siteUrl}}). Parties shall first attempt good-faith amicable resolution before pursuing formal legal remedies in a competent jurisdiction.'
        ]
      }
    ]
  },

  privacy: {
    title: 'Privacy Policy',
    shortTitle: 'Privacy Policy',
    subtitle:
      '{{brandName}} ({{siteUrl}}) is committed to transparent, GDPR-aligned personal data protection. This Policy explains what data we collect, our lawful bases, sharing boundaries, and your rights.',
    sections: [
      {
        id: 'controller',
        heading: '1. Data Controller & Contact Information',
        paragraphs: [
          '{{brandName}} (accessible at {{siteUrl}}) acts as the Data Controller for personal data processed through this domain registration and management panel.',
          'To exercise your privacy rights or submit a data protection inquiry, contact us at: {{contactEmail}}.'
        ]
      },
      {
        id: 'data-collected',
        heading: '2. Categories of Personal Data We Collect',
        paragraphs: [
          'Following the principle of data minimization, we collect only what is strictly needed to deliver the Service and prevent abuse:'
        ],
        bullets: [
          'OAuth Identity Data: Unique provider account ID, email address, display name, and avatar URL from GitHub or Google (we never receive or store your OAuth provider password).',
          'WHOIS Holder Contact Data: First name, last name, email address, ISO country code, state/province, city, and optional street address, E.164 phone, and fax submitted for domain registration.',
          'Domain & DNS Records: Registered subdomains, expiration timestamps, authoritative nameservers, and sync/status history.',
          'Technical & Security Logs: Real client IP address (resolved accurately behind Cloudflare/Nginx proxies), User-Agent, sign-in timestamps, audit logs, and email delivery logs.',
          'Cookies & Local Storage: Strictly necessary session/CSRF/locale/consent cookies and optional UI preference storage (managed via our Cookie Settings dialog).'
        ]
      },
      {
        id: 'legal-basis',
        heading: '3. Purposes & Lawful Bases (GDPR Art. 6)',
        paragraphs: ['We process personal data solely on the following lawful bases:'],
        bullets: [
          'Performance of a Contract (Art. 6(1)(b)): Authenticating your account, managing domain quotas, provisioning/renewing domains via the upstream PFS/BYOS registry, and sending transactional emails.',
          'Legitimate Interests (Art. 6(1)(f)): Preventing phishing, malware, Sybil account abuse, DDoS, and unauthorized access; maintaining security audit trails.',
          'Legal Obligation (Art. 6(1)(c)): Complying with lawful court/regulatory orders and mandatory WHOIS accuracy / verification requirements.',
          'Consent (Art. 6(1)(a)): Non-essential preference or optional cookies, which remain disabled unless you opt in and may be withdrawn at any time via Cookie Settings.'
        ]
      },
      {
        id: 'sharing',
        heading: '4. Data Sharing & Sub-Processors',
        paragraphs: [
          '{{brandName}} NEVER sells your personal data and does not run cross-site behavioral advertising trackers. We share data only with essential infrastructure partners:'
        ],
        bullets: [
          'Upstream PFS / BYOS Registry: WHOIS holder details and domain configurations are transmitted over HTTPS to fulfill delegation and WHOIS email verification, subject to upstream WHOIS/RDAP disclosure rules.',
          'OAuth Identity Providers (GitHub / Google): Solely during user-initiated OAuth sign-in.',
          'SMTP Email Provider: Solely to deliver transactional registration, expiry reminder, and security notification emails.',
          'Law Enforcement / Abuse Mitigation: Where required by valid legal process or to stop severe active cyberabuse.'
        ]
      },
      {
        id: 'transfers',
        heading: '5. International Data Transfers',
        paragraphs: [
          'Because DNS and upstream registry operations are globally distributed, your data may be processed outside your country of residence. We apply TLS encryption in transit, data minimization, and strict access controls to safeguard international transfers.'
        ]
      },
      {
        id: 'cookies',
        heading: '6. Cookies & Storage Technologies',
        paragraphs: [
          'We separate cookies into Strictly Necessary (session authentication, OAuth CSRF state, language selection, and consent record — always active for core functionality) and Optional Preferences (theme and form drafts — opt-in only).',
          'You may inspect, change, or withdraw your cookie preferences at any time via the “Cookie Settings” link in the website footer.'
        ]
      },
      {
        id: 'retention',
        heading: '7. Data Retention',
        paragraphs: [
          'Account and WHOIS data are retained while your account or domains remain active. Security audit logs, anti-abuse ban records, and email delivery logs are retained for 180 days to 24 months (or as legally required) to prevent repeat abuse. Upon verified account deletion and domain release, non-essential personal data is deleted or anonymized within 30 days.'
        ]
      },
      {
        id: 'rights',
        heading: '8. Your Data Subject Rights (GDPR / CCPA)',
        paragraphs: ['Depending on your jurisdiction, you have the right to:'],
        bullets: [
          'Access a copy of the personal data we hold about you;',
          'Rectify inaccurate WHOIS or profile details directly in the control panel;',
          'Request erasure (“Right to be Forgotten”) where retention is no longer legally required;',
          'Restrict or object to processing based on legitimate interests;',
          'Data portability and the right to withdraw consent at any time without affecting prior lawful processing;',
          'Lodge a complaint with your local Data Protection Authority (DPA).'
        ]
      },
      {
        id: 'security',
        heading: '9. Security Measures',
        paragraphs: [
          'We implement technical and organizational safeguards including AES-256-GCM encryption at rest for secrets/credentials, HMAC-SHA256 webhook signature verification with replay protection, HttpOnly SameSite session cookies, strict Zod schema validation, and per-route rate limiting.'
        ]
      },
      {
        id: 'children',
        heading: '10. Children’s Privacy',
        paragraphs: [
          'The Service is not directed to children under 16 (or the applicable local digital consent age). If we become aware that we have inadvertently collected data from a minor, we will delete it promptly upon notice to {{contactEmail}}.'
        ]
      },
      {
        id: 'updates',
        heading: '11. Policy Updates & Contact',
        paragraphs: [
          'Updates to this Privacy Policy will be posted at {{siteUrl}}/legal/privacy with an updated effective date. Questions or rights requests should be sent to {{contactEmail}}.'
        ]
      }
    ]
  },

  'domain-registration': {
    title: 'Domain Registration Agreement',
    shortTitle: 'Domain Agreement',
    subtitle:
      'This Agreement sets out the specific terms governing the registration, WHOIS accuracy, nameserver delegation, renewal, suspension, and release of subdomains through {{brandName}} ({{siteUrl}}).',
    sections: [
      {
        id: 'delegation-model',
        heading: '1. Subregistry Role & Upstream Delegation Disclosure',
        paragraphs: [
          '{{brandName}} provides free subdomain registrations under its owned or authorized parent suffixes by integrating with the upstream PFS / BYOS registry API.',
          'You acknowledge that a subdomain registration grants you a revocable, non-exclusive license to use the delegated subdomain subject to this Agreement, upstream registry rules, and parent suffix availability — NOT permanent property ownership in the parent domain.'
        ]
      },
      {
        id: 'eligibility-term',
        heading: '2. Registration Eligibility, Term & Quotas',
        paragraphs: [
          'Domain labels must comply with RFC 1035 / RFC 1123 syntax, suffix length rules, and reserved-label lists. Initial registration terms range from 1 to 3 years and are subject to your account quota and any per-suffix user cap.'
        ]
      },
      {
        id: 'whois-accuracy',
        heading: '3. WHOIS Holder Accuracy & Mandatory Email Verification',
        paragraphs: [
          'You warrant that all WHOIS Holder contact details (name, email, country, state/province, city, and optional address/phone) are truthful, accurate, and kept up to date.',
          'IMPORTANT: After creating or updating a WHOIS email address, the upstream registry issues a verification email. Failure to verify within the required window may result in an automatic WHOIS Hold (DNS suspension) until verification is completed. Deliberately false WHOIS data is grounds for immediate suspension or revocation.'
        ]
      },
      {
        id: 'dns-ns',
        heading: '4. Nameservers (NS) & DNS Responsibility',
        paragraphs: [
          'Where external nameservers are permitted, you must supply 2 to 4 valid authoritative nameserver hostnames. Where managed DNS is enforced by the suffix, nameservers are assigned automatically.',
          'You are responsible for maintaining valid DNS zones, avoiding lame delegations, and preventing dangling CNAME/NS subdomain takeovers. {{brandName}} is not responsible for third-party DNS provider outages.'
        ]
      },
      {
        id: 'renewal-expiry',
        heading: '5. Renewal Window, Expiration & Release',
        paragraphs: [
          'Subdomains may be renewed free of charge for +12 months ONLY when remaining validity is strictly less than 12 months. Early renewal when 12 or more months remain is disabled.',
          'While we attempt to send automated expiry reminder emails (e.g., 30, 7, and 1 day before expiration), timely renewal remains solely your responsibility. Unrenewed domains expire and are subsequently released back to the public pool by the upstream registry without liability to {{brandName}}.'
        ]
      },
      {
        id: 'suspension-revocation',
        heading: '6. Suspension, Cascading Ban & Revocation',
        paragraphs: [
          '{{brandName}} or the upstream PFS registry may suspend or revoke a subdomain at any time if:'
        ],
        bullets: [
          'The domain violates our Acceptable Use Policy (phishing, malware, spam, fraud, illegal content);',
          'Your account is banned by an administrator (triggering automatic cascading suspension of all your active domains);',
          'WHOIS contact verification fails or contact data is found to be fraudulent;',
          'Required by upstream abuse-intelligence enforcement, court order, or valid trademark complaint;',
          'The domain threatens parent-suffix reputation or DNS infrastructure stability.'
        ]
      },
      {
        id: 'trademark-dispute',
        heading: '7. Anti-Cybersquatting & Trademark Disputes',
        paragraphs: [
          'You warrant that your registration does not infringe any third-party trademark, trade name, or intellectual property right. Upon receipt of a substantiated rights claim at {{contactEmail}}, we may suspend, revoke, or reassign the disputed subdomain.'
        ]
      },
      {
        id: 'upstream-risk',
        heading: '8. Upstream Suffix Withdrawal or Expiry Risk',
        paragraphs: [
          'If a parent suffix is withdrawn, disabled, or expires upstream, {{brandName}} will make reasonable efforts to notify affected users via website announcement or email, but accepts no liability for migration costs or downtime.'
        ]
      },
      {
        id: 'non-transferable',
        heading: '9. No Commercial Reselling or Squatting',
        paragraphs: [
          'Free subdomains are for legitimate personal, educational, or project use by the registered holder. Commercial reselling, domain squatting, or bulk rotation to evade blocklists is strictly prohibited.'
        ]
      },
      {
        id: 'dispute-contact',
        heading: '10. Disputes & Inquiries',
        paragraphs: [
          'Submit domain disputes, rights complaints, or reinstatement requests to {{contactEmail}} (Website: {{siteUrl}}) with the full FQDN and supporting evidence.'
        ]
      }
    ]
  },

  aup: {
    title: 'Acceptable Use Policy (AUP)',
    shortTitle: 'Acceptable Use Policy',
    subtitle:
      'To protect {{brandName}} ({{siteUrl}}), parent suffixes, and legitimate users from abuse and global blocklisting, all accounts and delegated subdomains must strictly comply with this AUP.',
    sections: [
      {
        id: 'zero-tolerance',
        heading: '1. Zero-Tolerance Standard',
        paragraphs: [
          '{{brandName}} enforces a strict zero-tolerance policy against cyberabuse, illegal activity, and conduct that harms DNS reputation. Violations may result in immediate suspension and permanent account termination without prior warning.'
        ]
      },
      {
        id: 'prohibited-activities',
        heading: '2. Strictly Prohibited Activities',
        paragraphs: [
          'You may NOT use any subdomain registered via {{brandName}} directly or indirectly for:'
        ],
        bullets: [
          'Phishing & Credential Harvesting: Impersonating banks, payment processors, cloud providers, social networks, government agencies, or crypto wallets to steal credentials or funds;',
          'Malware, C2 & Botnets: Hosting, distributing, or controlling viruses, trojans, ransomware, spyware, cryptojackers, or botnet command-and-control infrastructure;',
          'Spam & Unsolicited Bulk Messaging: Operating spam landing pages, mail-relay abuse, or unsolicited commercial email campaigns;',
          'CSAM & Severe Illegal Content: Child sexual abuse material, human exploitation, terrorism promotion, or incitement to violence;',
          'Network Attacks & Unauthorized Access: DDoS attacks, vulnerability scanning, credential stuffing, open proxies, or DNS amplification;',
          'Fraud & Scams: Deceptive investment schemes, counterfeit storefronts, fake tech support, or unlawful gambling;',
          'Intellectual Property Infringement: Piracy distribution, counterfeit goods, or deceptive brand squatting.'
        ]
      },
      {
        id: 'platform-abuse',
        heading: '3. Platform & Quota Integrity',
        paragraphs: ['You must NOT:'],
        bullets: [
          'Create multiple OAuth accounts to hoard free domains or farm invite rewards;',
          'Run automated scrapers, brute-force scripts, or attempt to bypass API rate limits on {{siteUrl}};',
          'Probe, disrupt, or attack the control panel, webhook endpoints, or upstream PFS registry APIs.'
        ]
      },
      {
        id: 'dns-hygiene',
        heading: '4. DNS Hygiene',
        paragraphs: [
          'Maintain clean, valid DNS configurations. Do not leave dangling CNAME/NS records vulnerable to subdomain takeover, and do not generate abusive wildcard/random-subdomain DNS query floods.'
        ]
      },
      {
        id: 'monitoring',
        heading: '5. Automated Abuse Intelligence & Upstream Enforcement',
        paragraphs: [
          'To prevent parent suffixes from being blocklisted by Safe Browsing, PhishTank, URLhaus, or Spamhaus, {{brandName}} and the upstream PFS registry may perform automated threat-intelligence monitoring and immediately suspend flagged domains.'
        ]
      },
      {
        id: 'enforcement',
        heading: '6. Enforcement Actions',
        paragraphs: [
          'Depending on severity, {{brandName}} may immediately suspend offending domains, ban the account (with cascading suspension of all active domains), permanently revoke domains, and preserve/disclose audit logs to upstream registries or law enforcement authorities.'
        ]
      },
      {
        id: 'reporting',
        heading: '7. Abuse Reporting Procedure',
        paragraphs: [
          'To report phishing, malware, copyright infringement, or any AUP violation on a subdomain managed by {{brandName}}, email {{contactEmail}} immediately.',
          'Please include the full offending FQDN/URL, a concise description of the abuse, supporting evidence (screenshots, headers, threat-intel links), and your contact details. High-severity phishing and malware reports are prioritized.'
        ]
      },
      {
        id: 'appeals',
        heading: '8. Appeals & Reinstatement',
        paragraphs: [
          'If you believe a domain was suspended in error and any security issue has been fully remediated, email {{contactEmail}} from your registered account email with remediation details. Note: domains suspended by upstream platform administrators or abuse intelligence require upstream clearance before reactivation.'
        ]
      }
    ]
  }
};

export function getLegalDocument(
  slug: LegalDocSlug,
  locale: Locale,
  site: PublicSiteConfig,
  requestOrigin?: string
): LegalDocument {
  const vars = resolveLegalVariables(site, requestOrigin);
  const isZh = locale === 'zh-CN';
  const extCatalog = isZh ? EXTENDED_DOCS_ZH : EXTENDED_DOCS_EN;
  const coreCatalog = isZh ? DOCS_ZH : DOCS_EN;

  const isExtended =
    slug === 'cookies' ||
    slug === 'whois-policy' ||
    slug === 'dispute-policy' ||
    slug === 'disclaimer';

  const spec = isExtended ? extCatalog[slug] : coreCatalog[slug];
  const docCode = isExtended ? extCatalog[slug].docCode : CORE_DOC_CODES[slug];

  return {
    slug,
    docCode,
    version: LEGAL_VERSION,
    title: interpolate(spec.title, vars),
    shortTitle: interpolate(spec.shortTitle, vars),
    subtitle: interpolate(spec.subtitle, vars),
    effectiveDate: vars.effectiveDate,
    variables: vars,
    sections: hydrateSections(spec.sections, vars)
  };
}

export function getLegalNavLinks(
  locale: Locale
): Array<{ slug: LegalDocSlug; href: string; label: string }> {
  const isZh = locale === 'zh-CN';
  const core = isZh ? DOCS_ZH : DOCS_EN;
  const ext = isZh ? EXTENDED_DOCS_ZH : EXTENDED_DOCS_EN;
  return [
    { slug: 'terms', href: '/legal/terms', label: core.terms.shortTitle },
    { slug: 'privacy', href: '/legal/privacy', label: core.privacy.shortTitle },
    {
      slug: 'domain-registration',
      href: '/legal/domain-registration',
      label: core['domain-registration'].shortTitle
    },
    { slug: 'aup', href: '/legal/aup', label: core.aup.shortTitle },
    { slug: 'cookies', href: '/legal/cookies', label: ext.cookies.shortTitle },
    { slug: 'whois-policy', href: '/legal/whois-policy', label: ext['whois-policy'].shortTitle },
    {
      slug: 'dispute-policy',
      href: '/legal/dispute-policy',
      label: ext['dispute-policy'].shortTitle
    },
    { slug: 'disclaimer', href: '/legal/disclaimer', label: ext.disclaimer.shortTitle }
  ];
}
