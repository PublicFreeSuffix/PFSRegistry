# linux.sb OAuth 接入问题报告

**发送对象**：linux.sb（烧饼社区）站长
**报告方**：zone.cf（zone.cf — Free Domain Name For Everyone）开发者
**日期**：2026-12-17
**联系方式**：（请填写你的论坛 ID / 联系方式）

---

## 一、问题概述

我们已按公告（topic/29958）接入 linux.sb OAuth 登录（应用：**LINUX SB**，Client ID：`foa_Kd2VBh2_9OeP46T2ZoU4d2QI`，回调地址 `https://portal.ns.zone.cf/api/auth/callback/linuxsb`）。

浏览器端授权流程完全正常（authorize 跳转、用户确认、携带 code 回调均正常）。但回调后我方服务器请求 `https://linux.sb/forum_oauth_token` 交换 token 时，**持续收到 Cloudflare「error code: 520」**，导致用户登录 100% 失败。

## 二、关键事实：520 与请求内容无关，与请求来源有关

我们的服务部署在 **Cloudflare Workers** 上。经过系统排查（2026-12-17 20:50–21:50 多轮 A/B 实验），发现：

| 实验 | 请求来源 | 结果 |
|---|---|---|
| 正常形态请求（真实参数）→ `/forum_oauth_token` | 普通服务器 | ✅ 返回标准 JSON（如 401 invalid_client） |
| 假密钥 → `/forum_oauth_token` | 普通服务器 | ✅ 返回标准 JSON 401 |
| 真实凭证 → `/forum_oauth_token` | **Cloudflare Workers** | ❌ 520 |
| HTTP Basic 认证方式 → `/forum_oauth_token` | **Cloudflare Workers** | ❌ 520 |
| POST 正文认证方式 → `/forum_oauth_token` | **Cloudflare Workers** | ❌ 520 |
| **不存在的 client_id + 假密钥** → `/forum_oauth_token` | **Cloudflare Workers** | ❌ 520（未到凭证校验层即被拦） |
| 携带 Chrome 浏览器 User-Agent → `/forum_oauth_token` | **Cloudflare Workers** | ❌ 520（排除 UA 拦截） |
| 访问论坛**首页** `https://linux.sb/` | **Cloudflare Workers** | ❌ 520 |
| 访问 `/forum_oauth_discovery` | **Cloudflare Workers** | ❌ 520 |
| 访问 `/forum_oauth_authorize` | **Cloudflare Workers** | ❌ 520 |

**结论**：来自 Cloudflare Workers（Cloudflare ASN 数据中心出口）的一切服务器端请求，在到达应用层之前即被拦截/中断（520）。疑似贵站 WAF / 防火墙规则按来源 ASN 或数据中心 IP 段拦截，或存在 Cloudflare-to-Cloudflare 请求的兼容问题。其他接入方（如 new-api 部署在普通 VPS）不受影响，因此仅 Cloudflare Workers 这类部署形态无法接入。

## 三、已排除的可能原因

1. **PKCE**：已确认贵站 discovery 未声明 PKCE 支持，我方已关闭，关闭后依旧 520
2. **客户端认证方式**：POST 正文 / HTTP Basic 两种方式均测过，均 520
3. **凭证错误**：假数据（不存在的 client_id）同样 520，说明未进入凭证校验环节
4. **User-Agent / Accept 等请求头**：显式携带浏览器 UA 依旧 520
5. **redirect_uri**：已验证 `https://portal.ns.zone.cf/api/auth/callback/linuxsb` 已在应用注册（authorize 正常重定向回该地址）

## 四、对贵站的影响

- 使用 Cloudflare Workers / Pages Functions 等无服务器架构的接入方，**无法完成 OAuth 登录**（token 与 userinfo 都是服务器端请求，均会被拦）
- 我方用户当前登录 LINUXSB 渠道 100% 失败

## 五、请求

恳请检查 linux.sb 的 Cloudflare WAF / 源站防火墙规则：

1. 是否存在拦截数据中心 / 托管 ASN（含 Cloudflare AS13335）的规则，如有请为 OAuth 服务器端调用放行
2. 或确认是否为 Cloudflare-to-Cloudflare 请求的已知兼容问题并调整设置
3. 若贵站有意限制数据中心流量，能否提供推荐的接入方式（如专用接入域名 / 白名单机制）

若需要我方提供更多诊断数据（时间戳、cf-ray、完整请求形态等），随时联系，我方全力配合。

---

**附**：失败记录时间戳（UTC ms）：1797514195220、1797514668065（均为 `/forum_oauth_token` 返回 520）
