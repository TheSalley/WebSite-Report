import type { Page } from 'playwright'
import type { PageSnapshot } from './types'

/** 采集页面快照：页面已加载完成后提取全部原始数据（不进行导航） */
export async function captureSnapshot(page: Page): Promise<PageSnapshot> {
  const finalUrl = page.url()

  // 等待少量时间让 LCP / 附加资源完成
  await page.waitForTimeout(600)

  // 收集性能指标（通过 performance API）
  const perf = await page
    .evaluate(() => {
      const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
      const lcpEntry = performance
        .getEntriesByType('largest-contentful-paint')
        .pop() as PerformanceEntry | undefined
      return {
        ttfb: nav ? Math.round(nav.responseStart - nav.requestStart) : 0,
        domContentLoaded: nav ? Math.round(nav.domContentLoadedEventEnd - nav.requestStart) : 0,
        load: nav ? Math.round(nav.loadEventEnd - nav.requestStart) : 0,
        lcp: lcpEntry ? Math.round(lcpEntry.startTime) : 0
      }
    })
    .catch(() => ({ ttfb: 0, domContentLoaded: 0, load: 0, lcp: 0 }))

  // 收集 DOM 结构化数据
  const dom = await page
    .evaluate(() => {
      const text = (el: Element | null): string => (el ? el.textContent?.trim() ?? '' : '')

      const metas: Record<string, string> = {}
      document.querySelectorAll('meta').forEach((m) => {
        const name = (m.getAttribute('name') || m.getAttribute('property') || '').toLowerCase()
        const content = m.getAttribute('content') || ''
        if (name && content) metas[name] = content
      })

      const links: Record<string, string> = {}
      document.querySelectorAll('link').forEach((l) => {
        const rel = (l.getAttribute('rel') || '').toLowerCase()
        const href = l.getAttribute('href') || ''
        if (rel && href) links[rel] = href
      })

      const ogTags: Record<string, string> = {}
      document.querySelectorAll('meta[property^="og:"]').forEach((m) => {
        const prop = (m.getAttribute('property') || '').toLowerCase()
        const content = m.getAttribute('content') || ''
        if (prop && content) ogTags[prop] = content
      })

      const h1s = Array.from(document.querySelectorAll('h1')).map((h) => h.textContent?.trim() ?? '')
      const allHrefs = Array.from(document.querySelectorAll('a[href]'))
        .map((a) => a.getAttribute('href') || '')
        .filter((h) => h && !h.startsWith('#') && !h.startsWith('javascript:'))

      const elementorHiddenBoth = Array.from(
        document.querySelectorAll('.elementor-hidden-desktop.elementor-hidden-mobile')
      ).map((el) => ({
        tag: el.tagName.toLowerCase(),
        id: el.id || '',
        classes: Array.from(el.classList)
          .filter((c) => c.startsWith('elementor-'))
          .join(' '),
        text: (el.textContent ?? '').trim().slice(0, 60)
      }))

      // Elementor 表单：记录每个表单是否含 anti_spam_captcha 字段，供交付检查汇总
      const CAPTCHA_CLASS = 'elementor-field-type-anti_spam_captcha'
      const elementorForms = Array.from(document.querySelectorAll('form'))
        .filter((f) => f.classList.contains('elementor-form') || f.querySelector('.elementor-form-fields-wrapper, .elementor-fields-wrapper'))
        .map((f) => {
          const typeOf = (el: Element): string => {
            const found = Array.from(el.classList).find((c) => c.startsWith('elementor-field-type-'))
            return found ? found.slice('elementor-field-type-'.length) : ''
          }
          const fieldRoots = Array.from(
            f.querySelectorAll('.elementor-field-group, .elementor-field')
          ).filter((el) => typeOf(el))
          const fieldNodes = fieldRoots.length > 0 ? fieldRoots : Array.from(f.querySelectorAll('[class]')).filter((el) => typeOf(el))
          // 排除验证类字段：开启/关闭人机验证不应改变表单身份
          const fields = fieldNodes
            .map((el) => ({
              type: typeOf(el),
              name:
                el.querySelector('input, textarea, select')?.getAttribute('name') ||
                el.getAttribute('data-field-id') ||
                el.getAttribute('data-id') ||
                ''
            }))
            .filter((field) => field.type && field.type !== 'anti_spam_captcha' && !/captcha|anti_spam/.test(field.type))
          const allTypes = Array.from(
            new Set(
              Array.from(f.querySelectorAll('[class]')).flatMap((el) =>
                Array.from(el.classList)
                  .filter((c) => c.startsWith('elementor-field-type-'))
                  .map((c) => c.slice('elementor-field-type-'.length))
              )
            )
          )
          const id = f.id || ''
          const name = f.getAttribute('data-name') || f.getAttribute('name') || ''
          const fieldSignature = fields.map((field) => `${field.type}:${field.name}`).join('|')
          return {
            id,
            name,
            // 名称 + 字段结构用于识别多页复用的同一表单（如侧边询盘），避免按页面重复计数
            signature: name ? `name:${name}|fields:${fieldSignature}` : id ? `id:${id}` : `fields:${fieldSignature}`,
            hasCaptcha: allTypes.includes('anti_spam_captcha') || f.querySelector('.' + CAPTCHA_CLASS) !== null,
            captchaTypes: allTypes.filter((t) => /captcha|anti_spam/.test(t))
          }
        })
      const elementorCaptchaCount = document.querySelectorAll('.' + CAPTCHA_CLASS).length
      // GA / GTM：从脚本地址、内联配置与 gtag/dataLayer 中提取标识，供交付检查判定
      const scriptSources = Array.from(document.querySelectorAll('script[src]'))
        .map((s) => s.getAttribute('src') || '')
        .filter(Boolean)
      const inlineScripts = Array.from(document.querySelectorAll('script:not([src])'))
        .map((s) => s.textContent || '')
        .join('\n')
      const html = document.documentElement.outerHTML || ''
      const analyticsText = [scriptSources.join('\n'), inlineScripts, html].join('\n')
      const gaIds = Array.from(
        new Set(
          (analyticsText.match(/\b(?:G|UA|GT)-[A-Z0-9]{4,}\b/g) ?? []).map((id) => id.toUpperCase())
        )
      ).filter((id) => !/^GTM-/.test(id))
      const gtmIds = Array.from(
        new Set((analyticsText.match(/\bGTM-[A-Z0-9]{4,}\b/g) ?? []).map((id) => id.toUpperCase()))
      )
      const gtagSrc = scriptSources.some((src) => /googletagmanager\.com\/gtag\/js|google-analytics\.com\/analytics\.js/i.test(src))
      const gtmSrc = scriptSources.some((src) => /googletagmanager\.com\/gtm\.js/i.test(src))
      const analytics = {
        gaIds,
        gtmIds,
        hasGtagScript: gtagSrc,
        hasGtmScript: gtmSrc,
        hasGaRequest: false,
        hasGtmRequest: false
      }
      const templateClasses = Array.from(document.body.classList)
        .filter((c) => c && !/^(?:(?:postid|attachment|product-id|page|post)-\d+|(?:category|tag|term|tax)-|slug-)/.test(c))
        .sort()
      const templateSignature = templateClasses.length ? templateClasses.join(' ') : 'body'
      return {
        title: document.title,
        metas,
        links,
        ogTags,
        h1s,
        elementorHiddenBoth,
        elementorForms,
        elementorCaptchaCount,
        templateSignature,
        allHrefs,
        bodyText: text(document.body),
        hasViewport: !!document.querySelector('meta[name="viewport"]'),
        hasGTranslate: document.querySelector('.gtranslate_wrapper') !== null,
        analytics,
        charset: (document.characterSet || '').toLowerCase()
      }
    })
    .catch(() => ({
      title: '',
      metas: {},
      links: {},
      ogTags: {},
      h1s: [],
      elementorHiddenBoth: [],
      elementorForms: [],
      elementorCaptchaCount: 0,
      templateSignature: '',
      allHrefs: [],
      bodyText: '',
      hasViewport: false,
      hasGTranslate: false,
      analytics: {
        gaIds: [],
        gtmIds: [],
        hasGtagScript: false,
        hasGtmScript: false,
        hasGaRequest: false,
        hasGtmRequest: false
      },
      charset: ''
    }))

  // 网络数据（由 attachNetworkCollector 填充）
  const network = page.__snapshotNetwork ?? {
    totalBytes: 0,
    requestCount: 0,
    responseHeaders: {},
    mainResponseHeaders: {},
    mainStatus: 0,
    consoleErrors: [],
    mixedContents: [],
    requests: []
  }
  // GA / GTM 也会以网络请求形式出现（如 gtm.js、gtag/js、collect 信标）
  const analyticsRequests = network.requests.filter((req) =>
    /googletagmanager\.com|google-analytics\.com|analytics\.google\.com/i.test(req.url)
  )
  const gaRequests = analyticsRequests.filter(
    (req) => !/googletagmanager\.com\/gtm\.js/i.test(req.url) && !/^https?:\/\/[^/]*googletagmanager\.com\/gtm\//i.test(req.url)
  )
  const gtmRequests = analyticsRequests.filter((req) => /googletagmanager\.com\/gtm\.js/i.test(req.url))
  const analytics = {
    ...dom.analytics,
    hasGaRequest: gaRequests.length > 0,
    hasGtmRequest: gtmRequests.length > 0,
    gaIds: Array.from(
      new Set([
        ...dom.analytics.gaIds,
        ...(gaRequests.flatMap((req) => req.url.match(/\b(?:G|UA|GT)-[A-Z0-9]{4,}\b/g) ?? []) as string[])
      ])
    ).map((id) => id.toUpperCase()),
    gtmIds: Array.from(
      new Set([
        ...dom.analytics.gtmIds,
        ...(gtmRequests.flatMap((req) => req.url.match(/\bGTM-[A-Z0-9]{4,}\b/g) ?? []) as string[])
      ])
    ).map((id) => id.toUpperCase()),
    hasGtmScript:
      dom.analytics.hasGtmScript || gtmRequests.length > 0,
    hasGtagScript:
      dom.analytics.hasGtagScript ||
      gaRequests.some((req) => /googletagmanager\.com\/gtag\/js|google-analytics\.com\/analytics\.js/i.test(req.url))
  }

  return {
    finalUrl,
    title: dom.title,
    metas: dom.metas,
    links: dom.links,
    ogTags: dom.ogTags,
    h1s: dom.h1s,
    elementorHiddenBoth: dom.elementorHiddenBoth,
    elementorForms: dom.elementorForms,
    elementorCaptchaCount: dom.elementorCaptchaCount,
    templateSignature: dom.templateSignature,
    allHrefs: dom.allHrefs,
    bodyText: dom.bodyText,
    hasViewport: dom.hasViewport,
    hasGTranslate: dom.hasGTranslate,
    analytics,
    charset: dom.charset,
    perf,
    network
  }
}
