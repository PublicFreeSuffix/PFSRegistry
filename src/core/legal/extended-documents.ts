import type { LegalSection } from './documents';

export interface ExtendedRawDocSpec {
  docCode: string;
  title: string;
  shortTitle: string;
  subtitle: string;
  sections: LegalSection[];
}

export type ExtendedLegalSlug = 'cookies' | 'whois-policy' | 'dispute-policy' | 'disclaimer';

export const EXTENDED_DOCS_ZH: Record<ExtendedLegalSlug, ExtendedRawDocSpec> = {
  cookies: {
    docCode: 'DOC-CKP-05',
    title: 'Cookie 与本地存储政策',
    shortTitle: 'Cookie 政策',
    subtitle:
      '本政策依据欧盟《通用数据保护条例》（GDPR 第 7 条及序言第 30 条）与《电子隐私指令》（ePrivacy Directive 第 5(3) 条）编制，全面披露 {{brandName}}（{{siteUrl}}）所使用的全部 Cookie 与浏览器本地存储项目。',
    sections: [
      {
        id: 'what-are-cookies',
        heading: '1. 什么是 Cookie 与本地存储',
        paragraphs: [
          'Cookie 是网站在您访问时写入您浏览器的小型文本文件；本地存储（localStorage / sessionStorage）则是浏览器内置的键值对存储机制。{{brandName}} 仅将此类技术用于保障账户登录安全、防跨站请求伪造（CSRF）、记忆界面语言以及在获得您明确同意后保存界面偏好。',
          '我们郑重承诺：{{brandName}} 不部署任何第三方跨站广告追踪 Cookie、不参与数据经纪交易，亦不构建跨站点用户画像。'
        ]
      },
      {
        id: 'categories',
        heading: '2. Cookie 分类与法律依据',
        paragraphs: ['我们将全部 Cookie 与本地存储严格划分为三类：'],
        bullets: [
          '严格必要类（Strictly Necessary）：为提供您主动请求的登录、会话保持、OAuth 安全校验、语言切换及记录您的同意偏好所绝对必需。依据 ePrivacy 指令第 5(3) 条及 GDPR 第 6(1)(b)/(f) 条，该类项目默认启用且无法通过偏好面板关闭。',
          '功能与界面偏好类（Functional & Preferences）：用于保存浅色/深色主题选择及安装/表单临时草稿。依据 GDPR 第 6(1)(a) 条，默认关闭，仅在您点击同意后启用。',
          '统计与诊断类（Analytics & Diagnostics）：默认关闭且当前未加载任何第三方追踪脚本；仅作未来可选匿名性能诊断预留。'
        ]
      },
      {
        id: 'inventory',
        heading: '3. Cookie 与本地存储完整清单',
        paragraphs: ['下表列出 {{siteUrl}} 当前实际使用的全部 Cookie 与浏览器存储项：'],
        table: {
          headers: ['名称', '类别', '用途说明', '有效期与安全属性'],
          rows: [
            [
              'pfs_session',
              '严格必要',
              '加密会话令牌，维持您的登录状态与身份鉴权',
              '最长 30 天 · HttpOnly · SameSite=Lax'
            ],
            [
              'pfs_oauth_state',
              '严格必要',
              'OAuth 登录/验证防跨站请求伪造（CSRF）一次性随机态',
              '10 分钟 · HttpOnly · SameSite=Lax'
            ],
            [
              'pfs_oauth_mode',
              '严格必要',
              '标识当前 OAuth 流程为常规登录或 GitHub 补充验证',
              '10 分钟 · HttpOnly · SameSite=Lax'
            ],
            [
              'pfs_gh_verify_pending',
              '严格必要',
              'HMAC 签名待验证令牌，用于引导完成 GitHub 开发者验证',
              '15 分钟 · HttpOnly · SameSite=Lax'
            ],
            [
              'pfs_ref',
              '严格必要',
              '在注册跳转期间临时暂存邀请码以发放邀请奖励',
              '60 分钟 · HttpOnly · SameSite=Lax'
            ],
            [
              'pfs_locale',
              '严格必要',
              '保存您手动选择的站点显示语言（中/英/日/韩/俄）',
              '1 年 · SameSite=Lax'
            ],
            [
              'pfs_cookie_consent',
              '严格必要',
              '记录您的 GDPR Cookie 同意版本与分类偏好选择',
              '180 天 · SameSite=Lax'
            ],
            [
              'pfs_cookie_consent_v1',
              '严格必要 (LS)',
              '本地存储结构化同意时间戳与版本记录',
              '持久化直至清除浏览器数据'
            ],
            ['theme', '功能偏好 (LS)', '记忆深色/浅色主题模式偏好', '可选 · 持久化直至清除']
          ]
        }
      },
      {
        id: 'manage-withdraw',
        heading: '4. 管理与随时撤回同意（GDPR 第 7(3) 条）',
        paragraphs: [
          '您可以随时点击 {{siteUrl}} 页面底部的“Cookie 设置”链接重新打开偏好管理弹窗，自由修改或撤回对非必要 Cookie 的同意。撤回同意不影响撤回前基于合法同意已进行的处理。',
          '您亦可通过浏览器设置清除或拦截 Cookie；但请注意，拦截严格必要 Cookie 将导致无法完成 OAuth 登录或域名管理操作。'
        ]
      },
      {
        id: 'contact',
        heading: '5. 联系我们',
        paragraphs: [
          '如对本 Cookie 政策有任何疑问，请发送邮件至 {{contactEmail}}，并参阅我们的《隐私协议》（{{siteUrl}}/legal/privacy）。'
        ]
      }
    ]
  },

  'whois-policy': {
    docCode: 'DOC-WHS-06',
    title: 'WHOIS 与 RDAP 数据披露政策',
    shortTitle: 'WHOIS 政策',
    subtitle:
      '本政策规范 {{brandName}}（{{siteUrl}}）及其上游注册局对域名持有者（Holder）联系信息的采集、强制邮箱核验、GDPR 隐私脱敏、公共查询与合规披露机制。',
    sections: [
      {
        id: 'purpose',
        heading: '1. 政策目的与适用范围',
        paragraphs: [
          '准确、可核验的域名持有者（WHOIS Holder）联系信息是维护互联网域名系统（DNS）问责制、快速处置网络钓鱼与恶意滥用、以及通知域名到期与安全事件的基础。本政策适用于通过 {{brandName}} 注册和管理的全部免费子域名。'
        ]
      },
      {
        id: 'accuracy-verification',
        heading: '2. 持有者信息真实性与强制邮箱验证',
        paragraphs: [
          '您在注册子域名或新增/修改 WHOIS 持有者档案时，必须提供真实、准确、最新的姓名、电子邮箱、国家/地区代码、省/州及城市信息（以及可选的地址和 E.164 格式电话）。',
          '强制核验与 WHOIS Hold 机制：新建 WHOIS 联系人或更改联系人电子邮箱后，上游注册局将向该邮箱发送验证链接。若未在规定核验窗口内完成验证，系统将对该联系人名下域名施加 WHOIS Hold（暂停 DNS 解析委派），直至您完成邮箱验证或更换绑定至已验证联系人后自动恢复。',
          '故意提交虚假、伪造、一次性抛弃型或冒用他人的 WHOIS 信息构成严重违约，{{brandName}} 有权立即暂停或永久撤销相关域名。'
        ]
      },
      {
        id: 'redaction-tiered',
        heading: '3. GDPR 隐私脱敏与分级访问机制',
        paragraphs: [
          '为在网络透明度与个人数据保护（GDPR）之间取得合法平衡，{{brandName}} 与上游注册局实行分级披露原则：'
        ],
        bullets: [
          '公共 WHOIS / RDAP 查询层（例如通过 whois9.org 查询）：对外公开域名技术状态（active / suspended / expired）、注册与到期时间、权威 NS 服务器、注册局/子注册局标识及国家/省市等非直接识别字段，默认对自然人的个人姓名、街道地址、电话与原始邮箱予以脱敏保护；',
          '合法权益与执法披露层：仅在收到有权司法/执法机关的合法令状、反滥用安全响应团队（CERT/CSIRT）或附带合法权属证明的知识产权权利人提交的合理合法申请（GDPR 第 6(1)(c)/(f) 条）并经严格审核后，方可在最小必要范围内披露相关联系信息。'
        ]
      },
      {
        id: 'anti-harvesting',
        heading: '4. 严禁批量抓取与滥用 WHOIS 数据',
        paragraphs: [
          '任何个人或组织不得利用自动化脚本高频抓取、索引、转售 WHOIS / RDAP 查询结果，亦不得将获取的任何联系信息用于发送未经请求的商业邮件（Spam）、电话推销或恶意骚扰。'
        ]
      },
      {
        id: 'rectification',
        heading: '5. 更正权与合规联系',
        paragraphs: [
          '您可随时登录 {{siteUrl}} 在“我的域名”面板中更新您的 WHOIS 持有者信息。如第三方需提交合法数据披露申请或指出 WHOIS 信息失实，请致信：{{contactEmail}}。'
        ]
      }
    ]
  },

  'dispute-policy': {
    docCode: 'DOC-DSP-07',
    title: '域名争议解决、商标与版权（DMCA）投诉政策',
    shortTitle: '争议与侵权政策',
    subtitle:
      '本政策制定了 {{brandName}}（{{siteUrl}}）处理子域名恶意抢注争议、商标权属投诉以及版权侵权通知（DMCA Safe Harbor）的标准法律程序。',
    sections: [
      {
        id: 'neutrality',
        heading: '1. 运营方中立原则与权限边界',
        paragraphs: [
          '{{brandName}} 是提供免费子域名委派的技术服务提供者，并非司法裁判机构或 ICANN UDRP 仲裁机构。我们不在无客观证据的情况下介入复杂的商业或民事权属纠纷；但在收到符合本政策格式要求的确凿侵权证明、恶意抢注证据或有权法院裁决时，我们将迅速采取暂停解析、锁定或撤销措施。'
        ]
      },
      {
        id: 'trademark',
        heading: '2. 商标权属与恶意抢注投诉标准',
        paragraphs: [
          '参考国际通行的域名争议解决原则（UDRP 核心要素），权利人如主张某子域名侵犯其合法商标权，向 {{contactEmail}} 提交投诉时须同时提供以下材料：'
        ],
        bullets: [
          '权利人身份证明及合法有效的注册商标证书（含商标号、注册司法辖区及核定类别）；',
          '涉事子域名（FQDN）与该商标完全相同或具有足以导致公众混淆的近似性说明；',
          '恶意注册或恶意使用（Bad Faith）的客观证据（例如：仿冒官方登录页、诱导欺诈、兜售牟利或蓄意阻断权利人正常业务）；',
          '权利人或其授权代理律师签署的真实性声明与赔偿承诺。'
        ]
      },
      {
        id: 'dmca-notice',
        heading: '3. 版权侵权通知（DMCA 避风港程序）',
        paragraphs: [
          '{{brandName}} 尊重知识产权并参照《数字千年版权法》（17 U.S.C. § 512）及适用著作权法设立通知-处置机制。如您认为 {{brandName}} 下属某子域名指向的内容侵犯您的著作权，请发送包含以下要素的书面通知至 {{contactEmail}}：'
        ],
        bullets: [
          '被侵权受保护作品的清晰描述及权属证明；',
          '涉嫌侵权的完整子域名（FQDN）及具体 URL 定位信息；',
          '投诉人的姓名、电子邮箱及有效联系方式；',
          '善意声明：声明您有充分理由相信该使用未经版权所有者、其代理人或法律授权；',
          '伪证罪处罚声明：声明通知中的信息准确无误，且您系版权所有者或获授权代表其行事（附电子或手写签名）。'
        ]
      },
      {
        id: 'counter-notice',
        heading: '4. 域名持有者申诉与反通知（Counter-Notice）',
        paragraphs: [
          '若您的子域名因侵权投诉被暂停，且您有充分法律依据认为系误判或属于合理使用（Fair Use），您可在收到通知后 10 个工作日内通过注册邮箱向 {{contactEmail}} 提交书面反通知，说明事实依据、法律理由并附上证明材料。在符合适用法律且未收到投诉方提起司法诉讼证明的情况下，我们可酌情评估恢复解析。'
        ]
      },
      {
        id: 'repeat-infringer',
        heading: '5. 重复侵权者终止政策',
        paragraphs: [
          '依据避风港合规要求，对多次被核实侵犯第三方商标权或著作权的账户，{{brandName}} 将实施永久封禁并级联暂停其名下全部子域名。'
        ]
      }
    ]
  },

  disclaimer: {
    docCode: 'DOC-DSC-08',
    title: '法律免责声明与服务可用性说明',
    shortTitle: '免责声明',
    subtitle:
      '本声明构成 {{brandName}}（{{siteUrl}}）《用户服务协议》不可分割的风险披露组成部分。请在使用免费子域名服务前仔细阅读。',
    sections: [
      {
        id: 'conduit',
        heading: '1. 技术通道属性与第三方内容免责',
        paragraphs: [
          '{{brandName}} 仅向用户提供子域名名称委派与 DNS NS 记录指向的技术控制面板，不托管、不存储、不制作亦不事先审查用户在第三方服务器、云平台或托管商处部署的网站内容、文件或应用程序。',
          '任何通过 {{brandName}} 下属子域名可访问的页面、观点、商品或服务均由该子域名的独立注册持有者全权负责，不代表 {{brandName}} 的立场或背书。'
        ]
      },
      {
        id: 'no-sla',
        heading: '2. 免费公益服务无 SLA 承诺',
        paragraphs: [
          '鉴于本服务完全免费向公众开放，{{brandName}} 不提供任何商业级别的服务等级协议（SLA）、99.9% 可用性保证或专属技术支持响应承诺。因系统维护、网络波动、DNS 缓存传播延迟、第三方解析商故障或安全处置导致的短暂或持续不可用，{{brandName}} 不承担任何赔偿责任。',
          '特别警示：请勿将免费子域名用于金融清算、医疗急救、关键商业交易或缺乏备用域名的核心生产系统。'
        ]
      },
      {
        id: 'upstream-dependency',
        heading: '3. 上游注册局与母后缀存续风险',
        paragraphs: [
          '本服务所分发的子域名依赖于母域名的持续有效及上游 PFS / BYOS 注册局的正常运行。若因上游政策变更、顶级域注册局规则调整、不可抗力或母域名停运导致特定后缀停止服务，{{brandName}} 将尽合理努力提前公告并协助用户平滑迁移，但不对迁移成本、SEO 权重变化或业务损失承担法律责任。'
        ]
      },
      {
        id: 'external-links',
        heading: '4. 外部链接与第三方服务免责',
        paragraphs: [
          '{{siteUrl}} 页面中可能包含指向第三方网站或工具的外部链接（包括但不限于 whois9.org Whois 查询服务、GitHub/Google OAuth 登录、社区论坛、Telegram 群组及第三方 DNS 服务商）。该等第三方服务由各自独立主体运营并适用其各自的条款与隐私政策，{{brandName}} 对其可用性、安全性及内容不作任何保证。'
        ]
      },
      {
        id: 'no-legal-advice',
        heading: '5. 非专业法律意见声明与联系',
        paragraphs: [
          '本站发布的政策、指南与合规说明仅供阐明 {{brandName}} 运营规则之用，不构成针对您特定情形的律师法律意见或税务/商业建议。如有任何正式法律函件，请致信：{{contactEmail}}。'
        ]
      }
    ]
  }
};

export const EXTENDED_DOCS_EN: Record<ExtendedLegalSlug, ExtendedRawDocSpec> = {
  cookies: {
    docCode: 'DOC-CKP-05',
    title: 'Cookie & Local Storage Policy',
    shortTitle: 'Cookie Policy',
    subtitle:
      'Prepared in accordance with GDPR (Art. 7 & Recital 30) and the EU ePrivacy Directive (Art. 5(3)), this Policy provides a complete inventory of all cookies and browser storage used by {{brandName}} ({{siteUrl}}).',
    sections: [
      {
        id: 'what-are-cookies',
        heading: '1. What Are Cookies & Local Storage',
        paragraphs: [
          'Cookies are small text files placed on your device by websites you visit; localStorage and sessionStorage are browser-based key-value storage mechanisms. {{brandName}} uses these technologies strictly to secure authentication sessions, prevent CSRF attacks, remember your language, and—only with your explicit consent—store optional UI preferences.',
          'We NEVER deploy third-party cross-site advertising trackers, behavioral profiling pixels, or data-broker cookies.'
        ]
      },
      {
        id: 'categories',
        heading: '2. Cookie Categories & Lawful Bases',
        paragraphs: [
          'All browser storage on {{siteUrl}} is strictly grouped into three transparent categories:'
        ],
        bullets: [
          'Strictly Necessary: Essential to deliver the login, CSRF protection, language selection, and consent tracking you explicitly request (ePrivacy Art. 5(3) / GDPR Art. 6(1)(b) & (f)). Always active.',
          'Functional & UI Preferences: Remembers dark/light theme and temporary form drafts (GDPR Art. 6(1)(a)). Disabled by default until you opt in.',
          'Analytics & Diagnostics: Disabled by default; no third-party analytics trackers are loaded.'
        ]
      },
      {
        id: 'inventory',
        heading: '3. Complete Cookie & Storage Inventory',
        paragraphs: [
          'The table below enumerates every cookie and local storage entry used by {{siteUrl}}:'
        ],
        table: {
          headers: ['Name', 'Category', 'Purpose', 'Retention & Security'],
          rows: [
            [
              'pfs_session',
              'Strictly Necessary',
              'Encrypted session token maintaining authenticated sign-in state',
              'Up to 30 days · HttpOnly · SameSite=Lax'
            ],
            [
              'pfs_oauth_state',
              'Strictly Necessary',
              'One-time anti-CSRF nonce during OAuth authorization flow',
              '10 mins · HttpOnly · SameSite=Lax'
            ],
            [
              'pfs_oauth_mode',
              'Strictly Necessary',
              'Distinguishes standard OAuth sign-in from GitHub verification flow',
              '10 mins · HttpOnly · SameSite=Lax'
            ],
            [
              'pfs_gh_verify_pending',
              'Strictly Necessary',
              'HMAC-signed pending token while completing GitHub verification',
              '15 mins · HttpOnly · SameSite=Lax'
            ],
            [
              'pfs_ref',
              'Strictly Necessary',
              'Temporarily holds invite referral code during sign-up redirect',
              '60 mins · HttpOnly · SameSite=Lax'
            ],
            [
              'pfs_locale',
              'Strictly Necessary',
              'Stores your selected interface language (en/zh-CN/ja/ko/ru)',
              '1 year · SameSite=Lax'
            ],
            [
              'pfs_cookie_consent',
              'Strictly Necessary',
              'Records your GDPR cookie consent version and category choices',
              '180 days · SameSite=Lax'
            ],
            [
              'pfs_cookie_consent_v1',
              'Strictly Necessary (LS)',
              'Structured consent timestamp and version audit record',
              'Persistent until cleared'
            ],
            [
              'theme',
              'Preferences (LS)',
              'Stores your light/dark color theme choice',
              'Optional · Persistent until cleared'
            ]
          ]
        }
      },
      {
        id: 'manage-withdraw',
        heading: '4. Managing & Withdrawing Consent (GDPR Art. 7(3))',
        paragraphs: [
          'You may open the “Cookie Settings” modal in the footer of {{siteUrl}} at any time to modify or withdraw consent for non-essential cookies. Withdrawal does not affect the lawfulness of prior processing.',
          'You may also clear or block cookies through your browser settings; however, blocking strictly necessary cookies will prevent OAuth sign-in and domain management from functioning.'
        ]
      },
      {
        id: 'contact',
        heading: '5. Contact',
        paragraphs: [
          'Questions about this Cookie Policy may be directed to {{contactEmail}}. Please also review our Privacy Policy at {{siteUrl}}/legal/privacy.'
        ]
      }
    ]
  },

  'whois-policy': {
    docCode: 'DOC-WHS-06',
    title: 'WHOIS & RDAP Data Disclosure Policy',
    shortTitle: 'WHOIS Policy',
    subtitle:
      'This Policy governs the collection, mandatory verification, GDPR redaction, public lookup, and lawful disclosure of domain holder (WHOIS) records managed through {{brandName}} ({{siteUrl}}).',
    sections: [
      {
        id: 'purpose',
        heading: '1. Purpose & Scope',
        paragraphs: [
          'Accurate, verifiable domain holder contact data underpins DNS accountability, rapid abuse mitigation, and reliable delivery of expiration and security notices. This Policy applies to all subdomains registered or managed via {{brandName}}.'
        ]
      },
      {
        id: 'accuracy-verification',
        heading: '2. Holder Accuracy & Mandatory Email Verification',
        paragraphs: [
          'Registrants must provide truthful, accurate, and current holder details (name, email, country code, state/province, city, and optional address/E.164 phone) and update them promptly upon change.',
          'Mandatory Verification & WHOIS Hold: Whenever a new WHOIS contact is created or its email is modified, the upstream registry sends a verification link. Failure to verify within the required window results in an automatic WHOIS Hold (DNS delegation suspension) until verification succeeds or the domain is bound to a verified contact.',
          'Submitting deliberately fabricated, disposable, or impersonated WHOIS records constitutes a material breach and grounds for immediate suspension or revocation.'
        ]
      },
      {
        id: 'redaction-tiered',
        heading: '3. GDPR Redaction & Tiered Disclosure',
        paragraphs: [
          'To balance DNS transparency with personal data protection under GDPR, {{brandName}} and the upstream registry apply tiered data access:'
        ],
        bullets: [
          'Public WHOIS / RDAP Layer (e.g. via whois9.org): Exposes non-personal technical data (domain status, creation/expiry dates, authoritative nameservers, registry metadata, and country/region) while redacting direct personal identifiers of natural persons by default;',
          'Lawful Tiered Disclosure: Full contact records are disclosed solely upon validated, proportionate legal requests from competent judicial/law-enforcement authorities, accredited security response teams (CERT/CSIRT), or substantiated rights holders under GDPR Art. 6(1)(c)/(f).'
        ]
      },
      {
        id: 'anti-harvesting',
        heading: '4. Prohibition on Bulk Harvesting & Spam',
        paragraphs: [
          'Automated scraping, high-volume harvesting, reselling, or use of WHOIS/RDAP output for unsolicited commercial email (spam), telemarketing, or harassment is strictly prohibited.'
        ]
      },
      {
        id: 'rectification',
        heading: '5. Rectification & Disclosure Inquiries',
        paragraphs: [
          'Holders may update their WHOIS details anytime from their dashboard at {{siteUrl}}. Third-party lawful disclosure requests or inaccuracy reports must be emailed to {{contactEmail}}.'
        ]
      }
    ]
  },

  'dispute-policy': {
    docCode: 'DOC-DSP-07',
    title: 'Domain Dispute, Trademark & DMCA Policy',
    shortTitle: 'Dispute & DMCA',
    subtitle:
      'This Policy establishes the formal procedures by which {{brandName}} ({{siteUrl}}) handles subdomain cybersquatting disputes, trademark complaints, and copyright takedown notices (DMCA Safe Harbor).',
    sections: [
      {
        id: 'neutrality',
        heading: '1. Operator Neutrality & Scope',
        paragraphs: [
          '{{brandName}} operates as a neutral technical delegation provider and is not a court of law or ICANN UDRP tribunal. We do not adjudicate complex commercial disputes without clear evidence; however, upon receiving substantiated proof of bad-faith cybersquatting, trademark infringement, copyright infringement, or a binding court order, we act promptly to suspend, lock, or revoke the offending subdomain.'
        ]
      },
      {
        id: 'trademark',
        heading: '2. Trademark & Cybersquatting Complaint Criteria',
        paragraphs: [
          'Guided by internationally recognized UDRP principles, a trademark holder submitting a complaint to {{contactEmail}} must provide:'
        ],
        bullets: [
          'Proof of identity and valid trademark registration (registration number, jurisdiction, and classes);',
          'Identification of the disputed subdomain (FQDN) and explanation of identical or confusingly similar usage;',
          'Objective evidence of bad-faith registration or use (e.g., phishing/impersonation, deception, extortion, or intentional disruption);',
          'A signed good-faith accuracy declaration and indemnification statement by the rights holder or authorized counsel.'
        ]
      },
      {
        id: 'dmca-notice',
        heading: '3. Copyright Takedown Notice (DMCA Safe Harbor)',
        paragraphs: [
          'In alignment with 17 U.S.C. § 512 (DMCA) and applicable copyright laws, copyright owners may submit a written takedown notice to {{contactEmail}} containing:'
        ],
        bullets: [
          'Identification of the copyrighted work claimed to have been infringed;',
          'The exact offending subdomain (FQDN) and URL(s) sufficient to locate the material;',
          'Complainant’s full name, email address, and contact details;',
          'A statement of good-faith belief that the disputed use is not authorized by the copyright owner, its agent, or the law;',
          'A statement under penalty of perjury that the information is accurate and the complainant is authorized to act on behalf of the owner, together with an electronic or physical signature.'
        ]
      },
      {
        id: 'counter-notice',
        heading: '4. Counter-Notice & Reinstatement',
        paragraphs: [
          'If your subdomain was suspended due to a rights complaint and you believe the action was taken in error or qualifies as lawful fair use, you may submit a written counter-notice from your registered account email to {{contactEmail}} within 10 business days with supporting legal/factual grounds.'
        ]
      },
      {
        id: 'repeat-infringer',
        heading: '5. Repeat Infringer Policy',
        paragraphs: [
          'In compliance with safe-harbor standards, {{brandName}} permanently terminates accounts of repeat trademark or copyright infringers and cascades suspension across all their active subdomains.'
        ]
      }
    ]
  },

  disclaimer: {
    docCode: 'DOC-DSC-08',
    title: 'Legal Disclaimer & Service Availability Notice',
    shortTitle: 'Disclaimer',
    subtitle:
      'This Disclaimer forms an integral risk-disclosure supplement to the Terms of Service of {{brandName}} ({{siteUrl}}). Please review it carefully before relying on any free subdomain.',
    sections: [
      {
        id: 'conduit',
        heading: '1. Technical Conduit Safe Harbor & Third-Party Content',
        paragraphs: [
          '{{brandName}} provides technical subdomain delegation and DNS nameserver configuration only. We do not host, store, author, or pre-screen websites, files, or applications operated by users on external servers or cloud platforms.',
          'Each domain holder bears sole legal responsibility for all content and services accessible through their subdomain. Delegation does not imply endorsement by {{brandName}}.'
        ]
      },
      {
        id: 'no-sla',
        heading: '2. No Commercial SLA for Free Public-Benefit Service',
        paragraphs: [
          'Because subdomains are provided free of charge, {{brandName}} makes no Service Level Agreement (SLA), uptime guarantee, or guaranteed support response time. We disclaim all liability for interruptions caused by maintenance, DNS propagation delays, third-party DNS provider outages, or abuse mitigation.',
          'CRITICAL NOTICE: Do not rely solely on free subdomains for financial settlement, medical/life-safety systems, or mission-critical commercial operations without redundant domain failover.'
        ]
      },
      {
        id: 'upstream-dependency',
        heading: '3. Upstream Registry & Parent Suffix Dependency',
        paragraphs: [
          'All delegated subdomains depend on the continued operation of parent suffixes and the upstream PFS / BYOS registry. If a parent suffix is discontinued or affected by upstream policy changes or force majeure, {{brandName}} will use reasonable efforts to provide advance notice, but accepts no liability for migration costs, SEO impact, or downtime.'
        ]
      },
      {
        id: 'external-links',
        heading: '4. External Links & Third-Party Services',
        paragraphs: [
          '{{siteUrl}} may link to independent third-party services (including whois9.org, GitHub/Google OAuth, community forums, Telegram groups, and external DNS providers). {{brandName}} does not control and assumes no responsibility for third-party sites, security, or policies.'
        ]
      },
      {
        id: 'no-legal-advice',
        heading: '5. No Legal Advice & Official Contact',
        paragraphs: [
          'Policies published on {{siteUrl}} define operational rules for {{brandName}} and do not constitute individualized legal, tax, or professional advice. Formal legal notices may be sent to {{contactEmail}}.'
        ]
      }
    ]
  }
};
