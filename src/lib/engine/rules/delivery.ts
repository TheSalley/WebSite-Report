import type { RuleHandler, RuleOutcome } from '../types'
import { getSitemapUrls, collectSitemapGroups, countSitemapContent, WP_SITEMAP_PATH } from '../page-set'
import { displayUrl, pagePathShort } from '../../display'
import type { ElementorHiddenItem, SitemapContentCounts } from '../../types'

function describeContentCounts(counts: SitemapContentCounts): string {
  return `页面 ${counts.pages}、新闻 ${counts.posts}、产品 ${counts.products}`
}

/** sitemap 检查统一输出：只统计页面/新闻/产品，taxonomy、用户等其他 sitemap 不计入 */
function sitemapCountResult(counts: SitemapContentCounts, locTotal: number, sitemaps: string[]): RuleOutcome {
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
    description: `已发现 Sitemap：${sitemaps.map(displayUrl).join('、')}；${describeContentCounts(counts)}`
  }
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
   * 判定：页面存在 Elementor 表单时，表单内应包含 class 为
   * elementor-field-type-anti_spam_captcha 的字段（Elementor 内置防刷验证码）。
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

    const rows = pages
      .map((p) => {
        const forms = p.snapshot.elementorForms ?? []
        const captchaForms = forms.filter((f) => f.hasCaptcha).length
        const captchaFields = p.snapshot.elementorCaptchaCount ?? 0
        const missing = forms
          .map((f, i) => ({ f, i }))
          .filter(({ f }) => !f.hasCaptcha)
          .map(({ f, i }) => f.name || f.id || `第 ${i + 1} 个表单`)
        return {
          url: pagePathShort(p.url),
          formCount: forms.length,
          captchaForms,
          captchaFields,
          missing
        }
      })
      .filter((r) => r.formCount > 0)

    const data = {
      pages: rows.map((r) => ({
        url: r.url,
        forms: r.formCount,
        captchaForms: r.captchaForms,
        captchaFields: r.captchaFields,
        missing: r.missing.slice(0, 8)
      }))
    }

    if (rows.length === 0) {
      return {
        status: 'pass',
        actual: '未发现 Elementor 表单',
        expected: '含 Elementor 表单的页面应开启人机验证码',
        description: `全部 ${pages.length} 个页面均未发现 Elementor 表单，无需人机验证码`,
        data
      }
    }

    const totalForms = rows.reduce((n, r) => n + r.formCount, 0)
    const totalCaptchaForms = rows.reduce((n, r) => n + r.captchaForms, 0)
    const missingPages = rows.filter((r) => r.missing.length > 0)
    const missingForms = rows.reduce((n, r) => n + r.missing.length, 0)
    if (missingForms === 0) {
      const totalFields = rows.reduce((n, r) => n + r.captchaFields, 0)
      const fieldText = totalFields > 0
        ? `已检测到 ${totalFields} 个 class 为 elementor-field-type-anti_spam_captcha 的元素`
        : '表单已开启人机验证'
      return {
        status: 'pass',
        actual: `${rows.length} 个页面 ${totalForms} 个表单已开启人机验证`,
        expected: 'Elementor 表单包含 elementor-field-type-anti_spam_captcha 字段',
        description: `${rows.length} 个页面共 ${totalForms} 个 Elementor 表单均已开启人机验证码；${fieldText}`,
        data
      }
    }

    const detail = missingPages
      .map((r) => `${r.url}（${r.missing.slice(0, 3).join('、')}${r.missing.length > 3 ? ` 等 ${r.missing.length} 个` : ''}）`)
      .slice(0, 6)
      .join('；')
    return {
      status: 'fail',
      actual: `${totalForms} 个表单中 ${totalForms - totalCaptchaForms} 个未开启人机验证`,
      expected: 'Elementor 表单包含 elementor-field-type-anti_spam_captcha 字段',
      description: `发现未开启人机验证码的 Elementor 表单：${detail}${missingPages.length > 6 ? ' 等' : ''}；请在表单字段中添加「人机验证（Anti-Spam Captcha）」`,
      data
    }
  },

  /** 交付检查：Sitemap（站点级，仅执行一次）——WordPress wp-sitemap.xml 可访问且含有效 URL */
  'delivery.sitemap': async ({ snapshot, pageSet }) => {
    // 优先复用页面枚举阶段已采集的数据（整站检查不重复抓取，避免被源站限流）
    if (pageSet && pageSet.sitemaps) {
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
      return sitemapCountResult(countSitemapContent(groups), locTotal, sitemaps)
    } catch (e) {
      return {
        status: 'fail',
        actual: '检查失败',
        expected: 'sitemap 可访问',
        description: `sitemap 检查异常：${(e as Error).message.slice(0, 80)}`
      }
    }
  }
}
