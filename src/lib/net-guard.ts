import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'

/**
 * 出站地址守卫：拦截指向本机、内网与云元数据的请求（SSRF 防护）。
 *
 * 使用场景：
 * - 用户录入的检测站点地址（写入库前、执行检测前各校验一次）
 * - 服务端主动发起的抓取（sitemap、报告里的 favicon）
 * - Playwright 请求层的兜底阻断
 */
export class UnsafeUrlError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'UnsafeUrlError'
  }
}

/** 明确的内部主机名（不依赖 DNS 就能判断） */
const BLOCKED_HOSTS = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata',
  'metadata.google.internal',
  'instance-data'
])

/** 内网/本地域名后缀 */
const BLOCKED_SUFFIXES = ['.localhost', '.local', '.internal', '.home.arpa', '.lan', '.intranet']

function parseIPv4(ip: string): number[] | null {
  const parts = ip.split('.')
  if (parts.length !== 4) return null
  const nums: number[] = []
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null
    const value = Number(part)
    if (value > 255) return null
    nums.push(value)
  }
  return nums
}

/** 私有/保留的 IPv4 段一律视为不可访问 */
function isBlockedIPv4(ip: string): boolean {
  const p = parseIPv4(ip)
  if (!p) return true
  const [a, b, c] = p
  if (a === 0) return true // 0.0.0.0/8
  if (a === 10) return true // 10.0.0.0/8
  if (a === 127) return true // 环回
  if (a === 100 && b >= 64 && b <= 127) return true // 运营商级 NAT
  if (a === 169 && b === 254) return true // 链路本地（含 169.254.169.254 元数据）
  if (a === 172 && b >= 16 && b <= 31) return true // 172.16.0.0/12
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true // 192.0.0.0/24、TEST-NET-1
  if (a === 192 && b === 88 && c === 99) return true // 6to4 中继
  if (a === 192 && b === 168) return true // 192.168.0.0/16
  if (a === 198 && (b === 18 || b === 19)) return true // 基准测试段
  if (a === 198 && b === 51 && c === 100) return true // TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return true // TEST-NET-3
  if (a >= 224) return true // 组播与保留段
  return false
}

/** IPv6：只放行全球单播 2000::/3，其余（环回、ULA、链路本地、6to4、NAT64 等）全部拒绝 */
function isBlockedIPv6(raw: string): boolean {
  const ip = raw.toLowerCase().replace(/^\[|\]$/g, '')
  if (ip === '::' || ip === '::1') return true
  // 内嵌 IPv4（如 ::ffff:127.0.0.1）按 IPv4 规则判断
  const embedded = ip.match(/(\d{1,3}(?:\.\d{1,3}){3})$/)
  if (embedded) return isBlockedIPv4(embedded[1])
  const headText = ip.split(':')[0]
  if (!headText) return true // 以 :: 开头，视为特殊地址
  const head = parseInt(headText, 16)
  if (Number.isNaN(head)) return true
  if ((head & 0xffc0) === 0xfe80) return true // fe80::/10 链路本地
  if ((head & 0xfe00) === 0xfc00) return true // fc00::/7 唯一本地
  if ((head & 0xff00) === 0xff00) return true // ff00::/8 组播
  if (head === 0x2002) return true // 6to4
  if (head === 0x0064) return true // NAT64 64:ff9b::/96
  return (head & 0xe000) !== 0x2000
}

/**
 * 同步判断主机名是否指向内部资源。
 * 不做 DNS 解析，用于请求层的高频兜底；需要强度更高的校验请用 assertSafeHttpUrl。
 */
export function isBlockedHost(host: string): boolean {
  const h = host.trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '')
  if (!h) return true
  if (BLOCKED_HOSTS.has(h)) return true
  if (BLOCKED_SUFFIXES.some((suffix) => h.endsWith(suffix))) return true
  const kind = isIP(h)
  if (kind === 4) return isBlockedIPv4(h)
  if (kind === 6) return isBlockedIPv6(h)
  // 不含点的主机名基本只能是内网短名
  if (!h.includes('.')) return true
  return false
}

/**
 * 校验并返回 URL：仅允许 http/https，且解析后的所有地址都必须是公网地址。
 * 解析失败、协议不合规、命中内网段都会抛出 UnsafeUrlError。
 */
export async function assertSafeHttpUrl(raw: string): Promise<URL> {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new UnsafeUrlError('网址格式无效')
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new UnsafeUrlError('只允许检测 http/https 网址')
  }
  const host = url.hostname.replace(/^\[|\]$/g, '')
  if (isBlockedHost(host)) {
    throw new UnsafeUrlError(`禁止访问本机、内网或云元数据地址：${url.hostname}`)
  }
  if (isIP(host) === 0) {
    let addresses: { address: string }[]
    try {
      addresses = await lookup(host, { all: true, verbatim: true })
    } catch {
      throw new UnsafeUrlError(`域名无法解析：${host}`)
    }
    if (addresses.length === 0) throw new UnsafeUrlError(`域名无法解析：${host}`)
    for (const item of addresses) {
      const blocked = isIP(item.address) === 6 ? isBlockedIPv6(item.address) : isBlockedIPv4(item.address)
      if (blocked) throw new UnsafeUrlError(`禁止访问本机、内网或云元数据地址：${host}`)
    }
  }
  return url
}

/**
 * 带跳转校验的抓取：每一跳都重新做地址校验，避免公网地址 302 到内网。
 * 其余行为与 fetch 一致。
 */
export async function fetchPublicUrl(raw: string, init: RequestInit = {}, maxRedirects = 3): Promise<Response> {
  let current = raw
  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const url = await assertSafeHttpUrl(current)
    const res = await fetch(url, { ...init, redirect: 'manual' })
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location')
      if (!location) return res
      current = new URL(location, url).toString()
      continue
    }
    return res
  }
  throw new UnsafeUrlError('跳转次数过多，已中止')
}
