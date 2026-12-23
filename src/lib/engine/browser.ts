import { ensurePlaywrightBrowsersPath } from './playwright-path'
import type { Browser, BrowserContext, Page } from 'playwright'
import { isBlockedHost } from '../net-guard'

// 必须在 playwright 模块加载前确定浏览器目录（playwright 在模块加载时读取
// PLAYWRIGHT_BROWSERS_PATH 并固定 registryDirectory），因此这里用动态导入。
ensurePlaywrightBrowsersPath()

let chromium: typeof import('playwright')['chromium'] | null = null

async function getChromium(): Promise<typeof import('playwright')['chromium']> {
  if (!chromium) chromium = (await import('playwright')).chromium
  return chromium
}

let browser: Browser | null = null

/**
 * 获取全局浏览器实例（懒加载，单例复用）。
 * 开发环境自动使用 Playwright 已安装的 Chromium。
 */
export async function getBrowser(): Promise<Browser> {
  if (browser && browser.isConnected()) return browser
  const c = await getChromium()
  browser = await c.launch({
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
      '--disable-extensions',
      '--disable-background-networking',
      '--disable-default-apps',
      '--mute-audio',
      '--no-default-browser-check'
    ]
  })
  return browser
}

export async function closeBrowser(): Promise<void> {
  if (browser) {
    await browser.close().catch(() => undefined)
    browser = null
  }
}

/**
 * 在请求层统一拦截内网目标（SSRF 兜底）。
 *
 * 站点地址在建库和执行前各校验一次，但 sitemap 里可能夹带内网链接、
 * 页面子资源也可能指向内网，所以这里再按主机名兜一层：
 * 命中本机 / 内网 / 云元数据地址的请求直接中止，并且只放行 http(s)。
 */
export async function guardContext(context: BrowserContext): Promise<void> {
  await context.route('**/*', (route) => {
    const target = route.request().url()
    // data/blob/about 是页面内的本地资源，不产生服务端出站请求
    if (/^(data|blob|about):/i.test(target)) return route.continue()
    if (!/^https?:/i.test(target)) return route.abort()
    let host = ''
    try {
      host = new URL(target).hostname
    } catch {
      return route.abort()
    }
    if (isBlockedHost(host)) return route.abort()
    return route.continue()
  })
}

/** 新建一个独立上下文（隔离缓存/存储） */
export async function newPage(): Promise<Page> {
  const b = await getBrowser()
  const context = await b.newContext({ locale: 'zh-CN' })
  await guardContext(context)
  return context.newPage()
}
