import type { RuleHandler, RuleOutcome } from '../types'
import {
  getSitemapUrls,
  collectSitemapGroups,
  collectSitemapContentUrls,
  WP_SITEMAP_PATH
} from '../page-set'
import { displayUrl, pagePathShort } from '../../display'
import type { ElementorHiddenItem, SitemapContentCounts, SitemapContentUrls } from '../../types'
import type { ElementorFormInfo, PageSnapshot } from '../types'

function describeContentCounts(counts: SitemapContentCounts): string {
  return `页面 ${counts.pages}、新闻 ${counts.posts}、产品 ${counts.products}`
}

/** sitemap 检查统一输出：只统计页面/新闻/产品，taxonomy、用户等其他 sitemap 不计入 */
function sitemapCountResult(
  counts: SitemapContentCounts,
  locTotal: number,
  sitemaps: string[],
  urls?: SitemapContentUrls
): RuleOutcome {
  if (locTotal === 0) {
    return {
      status: 'fail',
      actual: '0 个 URL',
      expected: 'Sitemap 可访问且非空',
      description: `请求 ${WP_SITEMAP_PATH} 失败，或未提取到有效 URL：${sitemaps.map(displayUrl).join('、')}`
    }
  }
  const relevantTotal = counts.pages + counts.posts + counts.products
  if (relevantTotal === 0) {
    return {
      status: 'fail',
      actual: '未找到页面/新闻/产品',
      expected: 'Sitemap 包含页面/新闻/产品 URL',
      description: `请求 ${WP_SITEMAP_PATH} 成功，但未识别到页面/新闻/产品的 URL：${sitemaps.map(displayUrl).join('、')}`
    }
  }
  return {
    status: 'pass',
    actual: describeContentCounts(counts),
    expected: 'Sitemap 可访问且包含页面/新闻/产品内容',
    description: `已发现 Sitemap：${sitemaps.map(displayUrl).join('、')}；${describeContentCounts(counts)}`,
    data: { sitemaps, counts, ...(urls ? { urls } : {}) }
  }
}

const listIds = (ids: string[]) => (ids.length === 0 ? '' : ids.slice(0, 6).join('、'))

type AnalyticsSnapshot = PageSnapshot['analytics']

/** GA 检测：加载 gtag.js 或观察到 GA 请求才算安装；只有 GTM 容器不算 */
export function evaluateGa(a: AnalyticsSnapshot) {
  return { loaded: a.hasGtagScript || a.hasGaRequest }
}

/** GTM 检测：加载 gtm.js 或观察到 GTM 请求才算安装 */
export function evaluateGtm(a: AnalyticsSnapshot) {
  return { loaded: a.hasGtmScript || a.hasGtmRequest }
}

/** 跨页面汇总表单：同一表单在多个页面复用（侧边询盘等）时只计一次 */
export interface CaptchaFormEntry {
  label: string
  hasCaptcha: boolean
  pages: string[]
}

export function collectCaptchaForms(
  pages: { url: string; forms: ElementorFormInfo[] }[]
): CaptchaFormEntry[] {
  const forms = new Map<string, CaptchaFormEntry>()
  for (const page of pages) {
    page.forms.forEach((f, i) => {
      // 优先使用 Elementor 小部件身份；无身份时退回字段结构，最后一个名额才算独立表单
      const key = f.signature || f.id || f.name || `${page.url}#${i}`
      const existing = forms.get(key)
      if (existing) {
        existing.hasCaptcha = existing.hasCaptcha || f.hasCaptcha
        if (!existing.pages.includes(page.url)) existing.pages.push(page.url)
        return
      }
      forms.set(key, {
        label: f.name || f.id || `第 ${i + 1} 个表单`,
        hasCaptcha: f.hasCaptcha,
        pages: [page.url]
      })
    })
  }
  return Array.from(forms.values())
}

/** 单条 Elementor 隐藏板块的展示文本（规则描述与报告明细表共用） */
export function describeElementorItem(e: ElementorHiddenItem): string {
  const parts = [e.tag]
  if (e.id) parts.push(`#${e.id}`)
  if (e.classes) parts.push(`[${e.classes}]`)
  if (e.text) parts.push(`“${e.text}”`)
  return parts.join(' ')
}

export const deliveryRules: Record<string, RuleHandler> = {
  /** 交付检查（站点级聚合）：全站 H1 标签——每页应恰好 1 个，列出缺失/重复的页面 */
  'delivery.h1.count': async ({ pageSnapshots }) => {
    const pages = pageSnapshots ?? []
    if (pages.length === 0) {
      return {
        status: 'fail',
        actual: '无页面数据',
        expected: '至少 1 个 sitemap 内容页面可检测',
        description: '未采集到任何页面快照（sitemap 无页面/新闻/产品链接或页面加载失败），无法汇总 H1'
      }
    }
    const missing = pages.filter((p) => p.snapshot.h1s.length === 0).map((p) => pagePathShort(p.url))
    const multiple = pages
      .filter((p) => p.snapshot.h1s.length > 1)
      .map((p) => `${pagePathShort(p.url)}（${p.snapshot.h1s.length} 个）`)
    const status = missing.length > 0 ? 'fail' : multiple.length > 0 ? 'warn' : 'pass'
    const list = (arr: string[]) => (arr.length === 0 ? '无' : arr.slice(0, 8).join('、') + (arr.length > 8 ? ` 等 ${arr.length} 个` : ''))
    const detail = missing.length > 0 ? `缺 h1：${list(missing)}` : multiple.length > 0 ? `h1 重复：${list(multiple)}` : `全部 ${pages.length} 页 h1 均唯一`
    return {
      status,
      actual: `${pages.length} 页中 ${missing.length} 页缺 h1、${multiple.length} 页 h1 重复`,
      expected: '每个页面恰好 1 个 h1',
      description: detail,
      // 逐页明细（供报告按页面表格渲染）
      data: { pages: pages.map((p) => ({ url: p.url, h1s: p.snapshot.h1s.slice(0, 8) })) }
    }
  },

  /** 交付检查（站点级聚合）：全站 Elementor 同时隐藏于桌面与移动端的板块（列出页面） */
  'delivery.elementor.hidden-both': async ({ pageSnapshots }) => {
    const pages = pageSnapshots ?? []
    const describe = describeElementorItem
    const found = pages
      .map((p) => ({ url: pagePathShort(p.url), items: p.snapshot.elementorHiddenBoth }))
      .filter((x) => x.items.length > 0)
    const n = found.reduce((sum, x) => sum + x.items.length, 0)
    const detail = found
      .map((x) => {
        const samples = x.items.slice(0, 2).map(describe).join('；')
        return `${x.url}（${samples}${x.items.length > 2 ? ` 等 ${x.items.length} 个` : ''}）`
      })
      .slice(0, 8)
      .join('；')
    return {
      status: n === 0 ? 'pass' : 'fail',
      actual: n === 0 ? '未发现' : `${found.length} 页共 ${n} 个元素`,
      expected: '不存在同时含 elementor-hidden-desktop 与 elementor-hidden-mobile 的元素',
      description:
        n === 0
          ? '全部 sitemap 内容页面均未发现同时隐藏于桌面与移动端的 Elementor 板块'
          : `发现未删除的隐藏板块：${detail}${found.length > 8 ? ' 等' : ''}`,
      // 逐页明细（供报告按页面表格渲染）
      data: { pages: pages.map((p) => ({ url: p.url, items: p.snapshot.elementorHiddenBoth.slice(0, 5) })) }
    }
  },

  /**
   * 交付检查（站点级聚合）：Elementor 表单人机验证码
   * 判定：表单内应包含 class 为 elementor-field-type-anti_spam_captcha 的字段。
   * 侧边询盘等小部件会在多个页面复用，因此按表单身份去重，而不是统计每个页面的表单。
   */
  'delivery.elementor.captcha': async ({ pageSnapshots }) => {
    const pages = pageSnapshots ?? []
    if (pages.length === 0) {
      return {
        status: 'fail',
        actual: '无页面数据',
        expected: '至少 1 个含 Elementor 表单的页面可检测',
        description: '未采集到任何页面快照（sitemap 无内容链接或页面加载失败），无法检查 Elementor 人机验证码'
      }
    }

    const all = collectCaptchaForms(
      pages.map((p) => ({ url: pagePathShort(p.url), forms: p.snapshot.elementorForms ?? [] }))
    )
    const missing = all.filter((f) => !f.hasCaptcha)
    const data = {
      pages: all.map((f) => ({
        url: f.pages[0],
        pages: f.pages,
        form: f.label,
        forms: 1,
        captchaForms: f.hasCaptcha ? 1 : 0,
        captchaFields: f.hasCaptcha ? 1 : 0,
        missing: f.hasCaptcha ? [] : [f.label]
      }))
    }

    if (all.length === 0) {
      return {
        status: 'pass',
        actual: '未发现 Elementor 表单',
        expected: 'Elementor 表单应开启人机验证码',
        description: `全部 ${pages.length} 个页面均未发现 Elementor 表单，无需人机验证码`,
        data
      }
    }

    if (missing.length === 0) {
      return {
        status: 'pass',
        actual: `${all.length} 个表单已开启人机验证`,
        expected: 'Elementor 表单包含 elementor-field-type-anti_spam_captcha 字段',
        description: `共识别 ${all.length} 个 Elementor 表单（多页复用的同一表单按一个计算），均已开启人机验证码`,
        data
      }
    }

    const describe = (f: CaptchaFormEntry) =>
      `${f.label}（出现在 ${f.pages.slice(0, 3).join('、')}${f.pages.length > 3 ? ` 等 ${f.pages.length} 页` : ''}）`
    return {
      status: 'fail',
      actual: `${all.length} 个表单中 ${missing.length} 个未开启人机验证`,
      expected: 'Elementor 表单包含 elementor-field-type-anti_spam_captcha 字段',
      description: `发现未开启人机验证码的 Elementor 表单：${missing.slice(0, 6).map(describe).join('；')}${missing.length > 6 ? ' 等' : ''}；请在表单字段中添加「人机验证（Anti-Spam Captcha）」`,
      data
    }
  },

  /** 交付检查：Sitemap（站点级，仅执行一次）——WordPress wp-sitemap.xml 可访问且含有效 URL */
  'delivery.sitemap': async ({ snapshot, pageSet }) => {
    // 优先复用页面枚举阶段已采集的数据（整站检查不重复抓取，避免被源站限流）
    if (pageSet && pageSet.sitemaps) {
      if (pageSet.contentUrls) {
        const urls = pageSet.contentUrls
        return sitemapCountResult(
          { pages: urls.pages.length, posts: urls.posts.length, products: urls.products.length },
          pageSet.locTotal,
          pageSet.sitemaps,
          urls
        )
      }
      if (pageSet.contentCounts) {
        return sitemapCountResult(pageSet.contentCounts, pageSet.locTotal, pageSet.sitemaps)
      }
      // 兼容旧任务数据：没有分类计数时退回总 URL 数
      if (pageSet.sitemaps.length === 0) {
        return {
          status: 'fail',
          actual: '未发现 sitemap',
          expected: 'Sitemap 可访问且非空',
          description: `请求 ${WP_SITEMAP_PATH} 失败，或未提取到有效 URL`
        }
      }
      if (pageSet.locTotal === 0) {
        return {
          status: 'fail',
          actual: `${pageSet.sitemaps.length} 个 sitemap，0 个 URL`,
          expected: 'sitemap 至少包含 1 个有效 URL',
          description: `请求 ${WP_SITEMAP_PATH} 失败，或未提取到有效 URL：${pageSet.sitemaps.map(displayUrl).join('、')}`
        }
      }
      return {
        status: 'pass',
        actual: `${pageSet.sitemaps.length} 个 sitemap，共 ${pageSet.locTotal} 个 URL`,
        expected: 'Sitemap 可访问且非空',
        description: `已发现 Sitemap：${pageSet.sitemaps.map(displayUrl).join('、')}，共 ${pageSet.locTotal} 个 URL`
      }
    }
    // 回退：无枚举数据（如单页任务）时独立抓取校验
    try {
      const origin = new URL(snapshot.finalUrl).origin
      const sitemaps = getSitemapUrls(origin)
      if (sitemaps.length === 0) {
        return {
          status: 'fail',
          actual: '未发现 sitemap',
          expected: 'Sitemap 可访问且非空',
          description: `请求 ${WP_SITEMAP_PATH} 失败，或未提取到有效 URL`
        }
      }
      const groups = await collectSitemapGroups(sitemaps)
      const locTotal = groups.reduce((n, g) => n + g.locs.length, 0)
      const urls = collectSitemapContentUrls(groups)
      return sitemapCountResult(
        { pages: urls.pages.length, posts: urls.posts.length, products: urls.products.length },
        locTotal,
        sitemaps,
        urls
      )
    } catch (e) {
      return {
        status: 'fail',
        actual: '检查失败',
        expected: 'sitemap 可访问',
        description: `sitemap 检查异常：${(e as Error).message.slice(0, 80)}`
      }
    }
  },

  /**
   * 交付检查：Google Analytics（GA4 / gtag.js）
   * 仅作信息记录：是否检测到与是否安装都不是异常，状态恒为通过。
   * 检测依据为 gtag.js / GA 脚本加载，或发往 Google Analytics 的统计请求。
   */
  'delivery.analytics.ga': async ({ snapshot }) => {
    const a = snapshot.analytics
    if (!a) {
      return {
        status: 'pass',
        actual: '未采集到分析脚本数据',
        expected: '记录页面是否加载 Google Analytics（不作为交付条件）',
        description: '当前任务没有 GA 采集数据，无法判断是否安装；GA 是否安装不作为异常判定'
      }
    }
    const ids = listIds(a.gaIds)
    const { loaded } = evaluateGa(a)
    if (!loaded) {
      return {
        status: 'pass',
        actual: a.gaIds.length > 0 ? `仅发现 GA 标识，未加载脚本${ids ? `：${ids}` : ''}` : '未检测到 GA',
        expected: '记录页面是否加载 Google Analytics（不作为交付条件）',
        description:
          a.gaIds.length > 0
            ? `页面存在 GA 测量 ID${ids ? `（${ids}）` : ''}，但未观察到 gtag.js 或统计请求；未安装 GA 不作为异常`
            : '未检测到 Google Analytics 脚本或统计请求；未安装 GA 不作为异常',
        data: { gaIds: a.gaIds, hasGtagScript: a.hasGtagScript, hasGaRequest: a.hasGaRequest, loaded: false }
      }
    }
    return {
      status: 'pass',
      actual: ids ? `已加载 GA：${ids}` : '已加载 GA',
      expected: '记录页面是否加载 Google Analytics（不作为交付条件）',
      description: `已检测到 Google Analytics 脚本${a.hasGaRequest ? '并观察到统计请求' : ''}${ids ? `；测量 ID：${ids}` : ''}`,
      data: { gaIds: a.gaIds, hasGtagScript: a.hasGtagScript, hasGaRequest: a.hasGaRequest, loaded: true }
    }
  },

  /**
   * 交付检查：Google Tag Manager（GTM）
   * 仅作信息记录：是否检测到与是否安装都不是异常，状态恒为通过。
   * 检测依据为 gtm.js 加载，或发往 GTM 的容器请求。
   */
  'delivery.analytics.gtm': async ({ snapshot }) => {
    const a = snapshot.analytics
    if (!a) {
      return {
        status: 'pass',
        actual: '未采集到标签管理器数据',
        expected: '记录页面是否加载 Google Tag Manager（不作为交付条件）',
        description: '当前任务没有 GTM 采集数据，无法判断是否安装；GTM 是否安装不作为异常判定'
      }
    }
    const ids = listIds(a.gtmIds)
    const { loaded } = evaluateGtm(a)
    if (!loaded) {
      return {
        status: 'pass',
        actual: a.gtmIds.length > 0 ? `仅发现 GTM 容器 ID，未加载脚本${ids ? `：${ids}` : ''}` : '未检测到 GTM',
        expected: '记录页面是否加载 Google Tag Manager（不作为交付条件）',
        description:
          a.gtmIds.length > 0
            ? `页面存在 GTM 容器 ID${ids ? `（${ids}）` : ''}，但未观察到 gtm.js 请求；未安装 GTM 不作为异常`
            : '未检测到 Google Tag Manager 容器；未安装 GTM 不作为异常',
        data: { gtmIds: a.gtmIds, hasGtmScript: a.hasGtmScript, hasGtmRequest: a.hasGtmRequest, loaded: false }
      }
    }
    return {
      status: 'pass',
      actual: ids ? `已加载 GTM：${ids}` : '已加载 GTM',
      expected: '记录页面是否加载 Google Tag Manager（不作为交付条件）',
      description: `已检测到 Google Tag Manager 容器脚本${ids ? `；容器 ID：${ids}` : ''}`,
      data: { gtmIds: a.gtmIds, hasGtmScript: a.hasGtmScript, hasGtmRequest: a.hasGtmRequest, loaded: true }
    }
  }
}
