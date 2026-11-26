import type { Page, APIRequestContext } from 'playwright'
import type { ElementorHiddenItem, SitemapContentCounts, SitemapContentUrls } from '../types'

/** Elementor 表单及其防刷字段信息（人机验证码检查使用） */
export interface ElementorFormInfo {
  /** 表单 id（Elementor 生成的随机 id，可能为空） */
  id: string
  /** 表单名称（data-name 或 name 属性） */
  name: string
  /** 表单结构签名：字段类型 + 名称，用于识别多页复用的同一个小部件 */
  signature: string
  /** 是否包含 class 为 elementor-field-type-anti_spam_captcha 的字段 */
  hasCaptcha: boolean
  /** 表单内的验证类字段类型（如 anti_spam_captcha、recaptcha_v3） */
  captchaTypes: string[]
}

/** 页面快照：一次浏览器检测采集到的全部原始数据，供所有规则共享 */
export interface PageSnapshot {
  /** 最终 URL（可能经历重定向） */
  finalUrl: string
  /** 页面标题 */
  title: string
  /** 全部 meta 标签（name/content 映射，小写） */
  metas: Record<string, string>
  /** 全部 link 标签（rel -> href 映射） */
  links: Record<string, string>
  /** 全部 og 标签（property -> content） */
  ogTags: Record<string, string>
  /** 页面内 h1 列表 */
  h1s: string[]
  /** Elementor 中同时含 elementor-hidden-desktop 与 elementor-hidden-mobile class 的元素（桌面+移动端同时隐藏） */
  elementorHiddenBoth: ElementorHiddenItem[]
  /** 页面内 Elementor 表单（含每个表单是否启用防刷人机验证码） */
  elementorForms: ElementorFormInfo[]
  /** 页面内 class 为 elementor-field-type-anti_spam_captcha 的元素数量 */
  elementorCaptchaCount: number
  /** 模板签名：过滤实例噪音（page-id/postid/slug 等）后的 body class 集合，用于模板级去重 */
  templateSignature: string
  /** 页面内全部链接 href */
  allHrefs: string[]
  /** 页面可见文本 */
  bodyText: string
  /** 是否设置 viewport meta */
  hasViewport: boolean
  /** 是否存在 Google 翻译插件浮动组件（DOM id: gt_float_wrapper） */
  hasGTranslate: boolean
  /** 页面内检测到的 GA / GTM 标识（脚本 URL、内联片段、dataLayer 数据） */
  analytics: {
    /** Google Analytics 测量 ID（G-XXXX / UA-XXXX / GT-XXXX） */
    gaIds: string[]
    /** Google Tag Manager 容器 ID（GTM-XXXX） */
    gtmIds: string[]
    /** 是否通过 gtag.js 或 GA4 脚本加载 */
    hasGtagScript: boolean
    /** 是否通过 GTM 容器脚本加载 */
    hasGtmScript: boolean
    /** 是否观察到发往 Google Analytics 的统计请求 */
    hasGaRequest: boolean
    /** 是否观察到发往 Google Tag Manager 的请求 */
    hasGtmRequest: boolean
  }
  /** charset 声明值（小写） */
  charset: string
  /** 页面加载性能指标（ms） */
  perf: {
    ttfb: number
    domContentLoaded: number
    load: number
    lcp: number
  }
  /** 网络传输统计 */
  network: {
    totalBytes: number
    requestCount: number
    responseHeaders: Record<string, Record<string, string>>
    mainResponseHeaders: Record<string, string>
    mainStatus: number
    consoleErrors: string[]
    mixedContents: string[]
    requests: { url: string; resourceType: string; status: number; size: number }[]
  }
}

/** 规则执行上下文 */
export interface RuleContext {
  snapshot: PageSnapshot
  /** 页面枚举阶段已采集的站点级数据（站点级规则优先使用，避免重复抓取） */
  pageSet?: {
    sitemaps: string[]
    locTotal: number
    candidateCount: number
    contentCounts?: SitemapContentCounts
    contentUrls?: SitemapContentUrls
  }
  /** 逐页采集成功的快照（页面级规则页面 + H1/隐藏板块补充的内容链接） */
  pageSnapshots?: { url: string; snapshot: PageSnapshot }[]
  /** 规则参数（可配置） */
  params: Record<string, unknown>
  /** 规则名（供截图文件名） */
  ruleKey: string
  /** 页面实例（用于附加请求） */
  page?: Page
  /** API 请求上下文（供 robots/sitemap 等附加请求） */
  request?: APIRequestContext
}

/** 单条规则的执行输出 */
export interface RuleOutcome {
  status: 'pass' | 'warn' | 'fail' | 'verify'
  actual: string
  expected: string
  description: string
  /** 可选：规则采集的原始数据（站点级规则附带，随结果返回任务层持久化） */
  data?: unknown
}

/** 规则处理器签名 */
export type RuleHandler = (ctx: RuleContext) => Promise<RuleOutcome>
